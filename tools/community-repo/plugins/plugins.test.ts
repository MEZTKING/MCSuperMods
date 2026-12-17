/**
 * The catalogue's tools against fixture repositories (B857). Nothing here uses the network: the
 * packages are the fixture plugins of `test/fixtures/sources/`, packed by the kit into
 * `test/fixtures/packages/`, and a fetcher answers their URLs from those files.
 * `UPDATE_GOLDENS=1` packs them again and rewrites the fixture catalogue and its index.
 */

import { cp, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { encodePng } from '@msm/plugin-library';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { verifyIndexSignature } from '../../../app/src/main/platform/plugin-packages.ts';
import * as workspaceKit from '../../../packages/plugin-kit/src/index.ts';
import { packPlugin } from '../../../packages/plugin-kit/src/index.ts';
import {
  type CheckResult,
  checkPullRequest,
  describePackage,
  downloadPackage,
  type Fetcher,
  PackageDownloadError,
} from './check.ts';
import { main } from './commands.ts';
import {
  CatalogueFormatError,
  type CatalogueVersion,
  canonicalJson,
  compareVersions,
  FORMAT_KEYS,
  normalisePermissions,
  permissionsAdded,
  readChecked,
  readEntry,
  readIndex,
} from './format.ts';
import { buildIndex, indexBytes, readCatalogue, readRepository, writeIndex } from './index.ts';
import {
  checkCheckedFile,
  findRelease,
  type Kit,
  loadKit,
  RecheckError,
  type ReleaseFetcher,
  recheckCatalogue,
  runPackage,
  writeChecked,
} from './recheck.ts';
import {
  generateSigningKeys,
  PUBLIC_KEY_PATH,
  publicKeyOf,
  SIGNATURE_PATH,
  signIndex,
  signRepository,
  verifyRepository,
} from './sign.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const FIXTURES = join(HERE, 'test', 'fixtures');
const SOURCES = join(FIXTURES, 'sources');
const PACKAGES = join(FIXTURES, 'packages');
const CATALOGUE = join(FIXTURES, 'catalogue');
const COMMUNITY = join(HERE, '..', '..', '..', 'community', 'plugins');
const CHECKED = join('plugins', 'checked.json');
const UPDATE = process.env.UPDATE_GOLDENS === '1';
const URL_BASE = 'https://example.org/releases/';
const encoder = new TextEncoder();

const temps: string[] = [];
async function temp(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), 'msm-catalogue-test-'));
  temps.push(root);
  return root;
}
afterAll(async () => {
  for (const root of temps) await rm(root, { recursive: true, force: true });
});

/** The fixture plugins, by `<id>-<version>`. */
const NAMES = [
  'demo.glow-1.0.0',
  'demo.glow-1.1.0',
  'demo.glow-1.2.0',
  'demo.sneaky-1.0.0',
  'bo.tidy-1.0.0',
];
const CHANGELOGS: Record<string, string> = {
  'demo.glow-1.0.0': 'First version.',
  'demo.glow-1.1.0': 'Start counting again.',
  'demo.glow-1.2.0': 'Share the count with your friends.',
  'demo.sneaky-1.0.0': 'First version.',
  'bo.tidy-1.0.0': 'First version.',
};

const packages = new Map<string, Uint8Array>();
const versions = new Map<string, CatalogueVersion>();

/** A fetcher that answers the fixture URLs from the package files, counting the calls. */
function fixtureFetcher(overrides: Record<string, Uint8Array> = {}): Fetcher & { calls: string[] } {
  const calls: string[] = [];
  const fetcher = async (url: string): Promise<Response> => {
    calls.push(url);
    const name = url.slice(URL_BASE.length).replace(/\.msmplugin$/, '');
    const bytes = overrides[name] ?? packages.get(name);
    return bytes === undefined
      ? new Response('missing', { status: 404 })
      : new Response(new Uint8Array(bytes));
  };
  return Object.assign(fetcher, { calls });
}

const PICTURE = encodePng(new Uint8Array(4 * 4 * 4).fill(200), 4, 4);

/** A plugin's entry with the given versions. */
function entry(
  id: string,
  owner: string,
  names: readonly string[],
  extra: Record<string, unknown> = {},
): Record<string, unknown> {
  const glow = id === 'demo.glow';
  return {
    author: glow ? 'Ann' : 'Bo',
    formatVersion: 1,
    id,
    licence: id === 'bo.tidy' ? 'Apache-2.0' : 'MIT',
    name: glow ? 'Glow counter' : id === 'bo.tidy' ? 'Tidy count' : 'Sneaky counter',
    owner,
    pictures: id === 'bo.tidy' ? ['pictures/card.png'] : [],
    sentence: glow ? 'Remembers how many times you made something glow.' : 'Counts things.',
    source: `https://github.com/${owner}/${id}`,
    versions: names.map((name) => versions.get(name)),
    ...extra,
  };
}

/** A repository's files: the entries, the maintainers and any other files. */
function repo(
  entries: readonly Record<string, unknown>[],
  more: Record<string, string | Uint8Array> = {},
): Map<string, Uint8Array> {
  const files = new Map<string, Uint8Array>();
  files.set(
    'plugins/maintainers.json',
    encoder.encode(canonicalJson({ formatVersion: 1, maintainers: ['maya'] })),
  );
  files.set(
    'plugins/recalled.json',
    encoder.encode(canonicalJson({ formatVersion: 1, recalled: [] })),
  );
  for (const item of entries) {
    files.set(`plugins/${String(item.id)}/plugin.json`, encoder.encode(canonicalJson(item)));
    if (item.id === 'bo.tidy') files.set('plugins/bo.tidy/pictures/card.png', PICTURE);
  }
  for (const [path, value] of Object.entries(more)) {
    files.set(path, typeof value === 'string' ? encoder.encode(value) : value);
  }
  return files;
}

const BASE_ENTRIES = () => [
  entry('demo.glow', 'ann', ['demo.glow-1.0.0']),
  entry('bo.tidy', 'bo', ['bo.tidy-1.0.0']),
];

/** The first version entry of an entry's JSON. */
const firstVersion = (json: Record<string, unknown>): Record<string, unknown> =>
  (json.versions as Record<string, unknown>[])[0] as Record<string, unknown>;

const codes = (result: CheckResult, severity?: string): string[] =>
  result.findings
    .filter((f) => severity === undefined || f.severity === severity)
    .map((f) => f.code);

beforeAll(async () => {
  if (UPDATE) {
    await rm(PACKAGES, { recursive: true, force: true });
    await mkdir(PACKAGES, { recursive: true });
    for (const name of NAMES) {
      const out = await temp();
      const packed = packPlugin({ folder: join(SOURCES, name), out });
      await writeFile(join(PACKAGES, `${name}.msmplugin`), await readFile(packed.file));
    }
  }
  for (const name of NAMES) {
    const bytes = new Uint8Array(await readFile(join(PACKAGES, `${name}.msmplugin`)));
    packages.set(name, bytes);
    versions.set(
      name,
      await describePackage(bytes, {
        url: `${URL_BASE}${name}.msmplugin`,
        changelog: CHANGELOGS[name] ?? '',
        date: name.endsWith('1.0.0')
          ? '2026-11-30'
          : name.endsWith('1.1.0')
            ? '2026-12-01'
            : '2026-12-02',
      }),
    );
  }
  if (UPDATE) {
    const files = repo(
      [
        entry('demo.glow', 'ann', ['demo.glow-1.0.0', 'demo.glow-1.1.0']),
        entry('bo.tidy', 'bo', ['bo.tidy-1.0.0']),
      ],
      {
        'plugins/recalled.json': canonicalJson({
          formatVersion: 1,
          recalled: [
            {
              date: '2026-12-02',
              id: 'demo.glow',
              note: 'https://github.com/MEZTKING/MCSuperMods-Community/issues/1',
              reason: 'It counted twice for each glow.',
              version: '1.0.0',
            },
          ],
        }),
        // The re-check's marks (B1455): folded into the index's versions.
        'plugins/checked.json': canonicalJson({
          formatVersion: 1,
          checked: [
            { id: 'bo.tidy', msm: '9.9.0', version: '1.0.0', works: false },
            { id: 'demo.glow', msm: '9.9.0', version: '1.1.0', works: true },
          ],
        }),
      },
    );
    await rm(CATALOGUE, { recursive: true, force: true });
    for (const [path, bytes] of files) {
      await mkdir(dirname(join(CATALOGUE, path)), { recursive: true });
      await writeFile(join(CATALOGUE, path), bytes);
    }
    await writeIndex(CATALOGUE);
  }
}, 60_000);

describe('the fixture packages', () => {
  it('are what the kit packs from the fixture sources (UPDATE_GOLDENS=1 packs them again)', async () => {
    for (const name of NAMES) {
      const packed = packPlugin({ folder: join(SOURCES, name), out: await temp() });
      expect(new Uint8Array(await readFile(packed.file)), name).toEqual(packages.get(name));
    }
  });

  it('describe gives each version entry from its package', () => {
    const glow = versions.get('demo.glow-1.2.0');
    expect(glow).toMatchObject({
      version: '1.2.0',
      api: '^1.31.0',
      capabilities: ['commands'],
      experimental: ['commands'],
      livePreview: true,
      permissions: [{ code: 'network', hosts: ['api.example.com'] }, 'storage'],
      size: packages.get('demo.glow-1.2.0')?.byteLength,
    });
    expect(glow?.sha256).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe('the format', () => {
  it('reads an entry and refuses unknown fields, bad versions, reserved ids and plain http', () => {
    const good = canonicalJson(entry('demo.glow', 'ann', ['demo.glow-1.0.0']));
    expect(readEntry('plugin.json', good).versions[0]?.version).toBe('1.0.0');
    const bad = (change: (json: Record<string, unknown>) => void): void => {
      const json = JSON.parse(good) as Record<string, unknown>;
      change(json);
      expect(() => readEntry('plugin.json', JSON.stringify(json))).toThrow(CatalogueFormatError);
    };
    bad((json) => {
      json.extra = 1;
    });
    bad((json) => {
      json.formatVersion = 2;
    });
    bad((json) => {
      json.id = 'msm.glow';
    });
    bad((json) => {
      json.source = 'http://github.com/ann/glow';
    });
    bad((json) => {
      firstVersion(json).version = 'one';
    });
    bad((json) => {
      firstVersion(json).permissions = ['network'];
    });
    bad((json) => {
      firstVersion(json).date = '2026-02-30';
    });
    bad((json) => {
      json.versions = [];
    });
  });

  it('orders versions as semver and compares permissions as main does', () => {
    expect(['1.10.0', '1.2.0', '1.2.0-beta.2', '1.2.0-beta.10'].sort(compareVersions)).toEqual([
      '1.2.0-beta.2',
      '1.2.0-beta.10',
      '1.2.0',
      '1.10.0',
    ]);
    expect(
      permissionsAdded(
        ['storage', { code: 'network', hosts: ['b.example.com', 'a.example.com'] }],
        ['storage', { code: 'network', hosts: ['a.example.com'] }],
      ),
    ).toEqual([{ code: 'network', hosts: ['b.example.com'] }]);
    expect(permissionsAdded(['storage'], ['storage', 'project:read'])).toEqual([]);
    expect(normalisePermissions(['storage', 'project:read', 'storage'])).toEqual([
      'project:read',
      'storage',
    ]);
  });

  it('the community repository gets JSON schemas with the same fields as this reader', async () => {
    const plugin = JSON.parse(
      await readFile(join(COMMUNITY, 'plugins', 'plugin.schema.json'), 'utf8'),
    );
    const index = JSON.parse(
      await readFile(join(COMMUNITY, 'plugins', 'index.schema.json'), 'utf8'),
    );
    const keys = (schema: { properties: Record<string, unknown> }) =>
      Object.keys(schema.properties).sort();
    expect(keys(plugin)).toEqual([...FORMAT_KEYS.entry].sort());
    expect(keys(plugin.$defs.version)).toEqual([...FORMAT_KEYS.version].sort());
    expect(keys(index)).toEqual([...FORMAT_KEYS.index].sort());
    expect(keys(index.$defs.plugin)).toEqual([...FORMAT_KEYS.indexPlugin].sort());
    expect(keys(index.$defs.recalled)).toEqual([...FORMAT_KEYS.recall].sort());
    expect(keys(index.$defs.version)).toEqual([...FORMAT_KEYS.indexVersion].sort());
    expect(keys(index.$defs.checked)).toEqual([...FORMAT_KEYS.mark].sort());
    // The index's version is plugin.json's with the re-check's optional mark.
    const { checked: _mark, ...fields } = index.$defs.version.properties;
    expect({ ...index.$defs.version, properties: fields }).toEqual(plugin.$defs.version);
    expect(index.$defs.version.required).not.toContain('checked');
  });
});

describe('the index', () => {
  it('of the two fixture plugins is byte-stable and is the golden file', async () => {
    const files = await readRepository(CATALOGUE);
    const first = indexBytes(buildIndex(readCatalogue(files)));
    // The same files read in another order give the same bytes.
    const reversed = new Map([...files].reverse());
    expect(indexBytes(buildIndex(readCatalogue(reversed)))).toEqual(first);
    expect(first).toEqual(new Uint8Array(await readFile(join(CATALOGUE, 'plugins', 'index.json'))));
    const index = JSON.parse(new TextDecoder().decode(first));
    expect(index.indexVersion).toBe(1);
    expect(index.plugins.map((p: { id: string }) => p.id)).toEqual(['bo.tidy', 'demo.glow']);
    expect(index.plugins[1].versions.map((v: { version: string }) => v.version)).toEqual([
      '1.1.0',
      '1.0.0',
    ]);
    expect(index.plugins[0].pictures).toEqual(['bo.tidy/pictures/card.png']);
    expect(index.recalled).toEqual([
      expect.objectContaining({ id: 'demo.glow', version: '1.0.0' }),
    ]);
    expect(index.updated).toBe('2026-12-02');
    expect(index.plugins[0].owner).toBeUndefined();
    // The re-check's marks sit on the versions checked.json names, and nowhere else.
    expect(index.plugins[0].versions[0].checked).toEqual({ msm: '9.9.0', works: false });
    expect(index.plugins[1].versions[0].checked).toEqual({ msm: '9.9.0', works: true });
    expect(index.plugins[1].versions[1].checked).toBeUndefined();
  });

  it('is read back by the strict reader, which refuses a field it does not know at any level', async () => {
    const text = await readFile(join(CATALOGUE, 'plugins', 'index.json'), 'utf8');
    const index = readIndex('index.json', text);
    expect(indexBytes(index)).toEqual(encoder.encode(text));
    const json = JSON.parse(text);
    const refused = (change: (value: typeof json) => void): void => {
      const copy = structuredClone(json);
      change(copy);
      expect(() => readIndex('index.json', JSON.stringify(copy))).toThrow(CatalogueFormatError);
    };
    refused((value) => {
      value.more = 1;
    });
    refused((value) => {
      value.plugins[0].owner = 'bo';
    });
    refused((value) => {
      value.plugins[0].versions[0].note = 'x';
    });
    refused((value) => {
      value.plugins[0].versions[0].checked.when = '2026-12-17';
    });
    refused((value) => {
      value.plugins[0].versions[0].checked = { msm: 'soon', works: false };
    });
    refused((value) => {
      value.indexVersion = 2;
    });
  });

  it('leaves out a mark for a version or plugin no longer listed', () => {
    const catalogue = readCatalogue(repo(BASE_ENTRIES()));
    const index = buildIndex({
      ...catalogue,
      checked: {
        formatVersion: 1,
        checked: [
          { id: 'demo.glow', version: '1.1.0', msm: '9.9.0', works: false },
          { id: 'gone.away', version: '1.0.0', msm: '9.9.0', works: false },
        ],
      },
    });
    expect(index.plugins.flatMap((plugin) => plugin.versions.map((v) => v.checked))).toEqual([
      undefined,
      undefined,
    ]);
    expect(
      checkCheckedFile(
        repo(BASE_ENTRIES(), {
          'plugins/checked.json': canonicalJson({
            formatVersion: 1,
            checked: [{ id: 'gone.away', msm: '9.9.0', version: '1.0.0', works: false }],
          }),
        }),
      ),
    ).toEqual(['plugins/checked.json marks gone.away 1.0.0, which is not listed.']);
    expect(() =>
      readChecked(
        'checked.json',
        canonicalJson({
          formatVersion: 1,
          checked: [
            { id: 'bo.tidy', msm: '9.9.0', version: '1.0.0', works: false },
            { id: 'bo.tidy', msm: '9.9.0', version: '1.0.0', works: true },
          ],
        }),
      ),
    ).toThrow('marks bo.tidy twice');
  });

  it('is written, then up to date, by the index command', async () => {
    const root = await temp();
    await cp(CATALOGUE, root, { recursive: true });
    await rm(join(root, 'plugins', 'index.json'));
    expect((await writeIndex(root, { check: true })).upToDate).toBe(false);
    expect((await writeIndex(root)).upToDate).toBe(false);
    expect((await writeIndex(root, { check: true })).upToDate).toBe(true);
  });

  it('the empty index for the community repository is the index of no plugins', async () => {
    const empty = await readFile(join(COMMUNITY, 'plugins', 'index.json'));
    expect(new Uint8Array(empty)).toEqual(
      indexBytes(buildIndex({ entries: [], recalled: { formatVersion: 1, recalled: [] } })),
    );
    const root = await temp();
    await cp(COMMUNITY, root, { recursive: true });
    expect((await writeIndex(root, { check: true })).upToDate).toBe(true);
  });
});

describe('signing', () => {
  it('signs the index so that main verifies it, and catches an unsigned or changed index', async () => {
    const root = await temp();
    await cp(CATALOGUE, root, { recursive: true });
    const keys = generateSigningKeys();
    await writeFile(join(root, PUBLIC_KEY_PATH), `${keys.publicKey}\n`);

    const unsigned = await verifyRepository(root);
    expect(unsigned.ok).toBe(false);
    expect(unsigned.problems.join(' ')).toMatch(/not signed/);

    const signature = await signRepository(root, keys.privateKey);
    expect(signature).toHaveLength(88);
    expect(await readFile(join(root, SIGNATURE_PATH), 'utf8')).toBe(signature);
    expect((await verifyRepository(root)).ok).toBe(true);
    const index = new Uint8Array(await readFile(join(root, 'plugins', 'index.json')));
    expect(
      verifyIndexSignature(index, signature, new Uint8Array(Buffer.from(keys.publicKey, 'base64'))),
    ).toBe(true);
    // Ed25519 is deterministic: the same bytes give the same signature.
    expect(signIndex(index, keys.privateKey)).toBe(signature);

    // Another key's signature, and an index changed after signing, are refused.
    const other = generateSigningKeys();
    await writeFile(join(root, SIGNATURE_PATH), signIndex(index, other.privateKey));
    expect((await verifyRepository(root)).problems.join(' ')).toMatch(/not a good signature/);
    await writeFile(join(root, SIGNATURE_PATH), signature);
    const changed = new TextDecoder().decode(index).replace('Glow counter', 'Glow counted');
    await writeFile(join(root, 'plugins', 'index.json'), changed);
    const verdict = await verifyRepository(root);
    expect(verdict.ok).toBe(false);
    expect(verdict.problems.join(' ')).toMatch(/not what the catalogue's files give/);
    expect(verdict.problems.join(' ')).toMatch(/not a good signature/);
  });

  it('refuses to sign with a key that is not the published one, or an out-of-date index', async () => {
    const root = await temp();
    await cp(CATALOGUE, root, { recursive: true });
    const keys = generateSigningKeys();
    await writeFile(join(root, PUBLIC_KEY_PATH), keys.publicKey);
    await expect(signRepository(root, generateSigningKeys().privateKey)).rejects.toThrow(
      /not the one whose public key/,
    );
    expect(publicKeyOf(keys.privateKey)).toBe(keys.publicKey);
    await writeFile(join(root, 'plugins', 'index.json'), '{}\n');
    await expect(signRepository(root, keys.privateKey)).rejects.toThrow(/out of date/);
  });
});

describe('downloading a package', () => {
  it('stops a download past the size its entry says, and refuses one past the limit unread', async () => {
    const big = new Uint8Array(5000);
    const fetcher: Fetcher = async () => new Response(big);
    await expect(
      downloadPackage(`${URL_BASE}x.msmplugin`, { size: 100, sha256: '0'.repeat(64) }, fetcher),
    ).rejects.toMatchObject({ code: 'catalogue.size-differs' });
    await expect(
      downloadPackage(`${URL_BASE}x.msmplugin`, { size: 4000, sha256: '0'.repeat(64) }, fetcher, {
        maxBytes: 4000,
      }),
    ).rejects.toMatchObject({ code: 'catalogue.size-differs' });
    await expect(
      downloadPackage(`${URL_BASE}x.msmplugin`, { size: 9000, sha256: '0'.repeat(64) }, fetcher, {
        maxBytes: 4000,
      }),
    ).rejects.toMatchObject({ code: 'catalogue.package-too-large' });
    await expect(
      downloadPackage(
        'http://example.org/x.msmplugin',
        { size: 1, sha256: '0'.repeat(64) },
        fetcher,
      ),
    ).rejects.toBeInstanceOf(PackageDownloadError);
  });
});

describe('a pull request', () => {
  it('adding a version that asks for the same may merge by itself, with what changed', async () => {
    const fetcher = fixtureFetcher();
    const result = await checkPullRequest({
      base: repo(BASE_ENTRIES()),
      head: repo([
        entry('demo.glow', 'ann', ['demo.glow-1.0.0', 'demo.glow-1.1.0']),
        entry('bo.tidy', 'bo', ['bo.tidy-1.0.0']),
      ]),
      author: 'Ann',
      fetcher,
    });
    expect(codes(result, 'error')).toEqual([]);
    expect(result.verdict).toBe('auto');
    expect(fetcher.calls).toEqual([
      `${URL_BASE}demo.glow-1.1.0.msmplugin`,
      `${URL_BASE}demo.glow-1.0.0.msmplugin`,
    ]);
    const review = result.plugins[0]?.versions[0];
    expect(review?.package?.loaded).toBe(true);
    expect(review?.package?.contributions).toEqual({
      commands: ['demo.glow.count', 'demo.glow.reset'],
    });
    expect(review?.changes).toMatchObject({
      changed: ['main.js', 'msm-plugin.json'],
      contributionsAdded: ['commands demo.glow.reset'],
    });
    expect(result.summary).toMatch(/Merges by itself/);
    expect(result.summary).toMatch(/Remember its own settings/);
    expect(result.summary).toMatch(/not grown since 1\.0\.0/);
    // The merge job reaches the same verdict without downloading anything.
    const dataOnly = await checkPullRequest({
      base: repo(BASE_ENTRIES()),
      head: repo([
        entry('demo.glow', 'ann', ['demo.glow-1.0.0', 'demo.glow-1.1.0']),
        entry('bo.tidy', 'bo', ['bo.tidy-1.0.0']),
      ]),
      author: 'ann',
    });
    expect([dataOnly.verdict, dataOnly.packagesChecked]).toEqual(['auto', false]);
  });

  it('catches a grown permission: it waits for a maintainer', async () => {
    const result = await checkPullRequest({
      base: repo(BASE_ENTRIES()),
      head: repo([
        entry('demo.glow', 'ann', ['demo.glow-1.0.0', 'demo.glow-1.2.0']),
        entry('bo.tidy', 'bo', ['bo.tidy-1.0.0']),
      ]),
      author: 'ann',
      fetcher: fixtureFetcher(),
    });
    expect(codes(result, 'error')).toEqual([]);
    expect(result.verdict).toBe('review');
    expect(codes(result, 'review')).toEqual(['catalogue.permissions-grown']);
    expect(result.plugins[0]?.versions[0]?.added).toEqual([
      { code: 'network', hosts: ['api.example.com'] },
    ]);
    expect(result.summary).toMatch(
      /Permissions: grown\*\* since 1\.0\.0: network \(api\.example\.com\)/,
    );
    expect(result.summary).toMatch(/Send and get things from example\.com/);
  });

  it('catches a version whose entry hides a permission its package asks for', async () => {
    const hidden = { ...versions.get('demo.glow-1.2.0'), permissions: ['storage'] };
    const result = await checkPullRequest({
      base: repo(BASE_ENTRIES()),
      head: repo([
        {
          ...entry('demo.glow', 'ann', ['demo.glow-1.0.0']),
          versions: [versions.get('demo.glow-1.0.0'), hidden],
        },
        entry('bo.tidy', 'bo', ['bo.tidy-1.0.0']),
      ]),
      author: 'ann',
      fetcher: fixtureFetcher(),
    });
    expect(result.verdict).toBe('refused');
    expect(codes(result, 'error')).toContain('catalogue.manifest-differs');
  });

  it('catches calls made without their permission', async () => {
    const result = await checkPullRequest({
      base: repo(BASE_ENTRIES()),
      head: repo([...BASE_ENTRIES(), entry('demo.sneaky', 'ann', ['demo.sneaky-1.0.0'])]),
      author: 'ann',
      fetcher: fixtureFetcher(),
    });
    expect(result.verdict).toBe('refused');
    expect(codes(result, 'error')).toEqual(['catalogue.permission-undeclared']);
    expect(codes(result, 'review')).toEqual(['catalogue.new-plugin']);
  });

  it('catches a wrong hash', async () => {
    const wrong = { ...versions.get('demo.glow-1.1.0'), sha256: 'a'.repeat(64) };
    const result = await checkPullRequest({
      base: repo(BASE_ENTRIES()),
      head: repo([
        {
          ...entry('demo.glow', 'ann', ['demo.glow-1.0.0']),
          versions: [versions.get('demo.glow-1.0.0'), wrong],
        },
        entry('bo.tidy', 'bo', ['bo.tidy-1.0.0']),
      ]),
      author: 'ann',
      fetcher: fixtureFetcher(),
    });
    expect(result.verdict).toBe('refused');
    expect(codes(result, 'error')).toEqual(['catalogue.hash-differs']);
    // And a file swapped at the URL after it was listed.
    const swapped = await checkPullRequest({
      base: repo(BASE_ENTRIES()),
      head: repo([
        entry('demo.glow', 'ann', ['demo.glow-1.0.0', 'demo.glow-1.1.0']),
        entry('bo.tidy', 'bo', ['bo.tidy-1.0.0']),
      ]),
      author: 'ann',
      fetcher: fixtureFetcher({
        'demo.glow-1.1.0': (() => {
          const bytes = new Uint8Array(packages.get('demo.glow-1.1.0') ?? []);
          bytes[bytes.length - 30] = (bytes[bytes.length - 30] ?? 0) ^ 1;
          return bytes;
        })(),
      }),
    });
    expect(codes(swapped, 'error')).toEqual(['catalogue.hash-differs']);
  });

  it('catches an oversized package before downloading it', async () => {
    const huge = { ...versions.get('demo.glow-1.1.0'), size: 21 * 1024 * 1024 };
    const fetcher = fixtureFetcher();
    const result = await checkPullRequest({
      base: repo(BASE_ENTRIES()),
      head: repo([
        {
          ...entry('demo.glow', 'ann', ['demo.glow-1.0.0']),
          versions: [versions.get('demo.glow-1.0.0'), huge],
        },
        entry('bo.tidy', 'bo', ['bo.tidy-1.0.0']),
      ]),
      author: 'ann',
      fetcher,
    });
    expect(result.verdict).toBe('refused');
    expect(codes(result, 'error')).toEqual(['catalogue.package-too-large']);
    expect(fetcher.calls).toEqual([]);
  });

  it('catches a stolen id: another account changing a plugin, or taking its namespace', async () => {
    const head = repo([
      entry('demo.glow', 'ann', ['demo.glow-1.0.0', 'demo.glow-1.1.0']),
      entry('bo.tidy', 'bo', ['bo.tidy-1.0.0']),
    ]);
    const stolen = await checkPullRequest({ base: repo(BASE_ENTRIES()), head, author: 'mallory' });
    expect(stolen.verdict).toBe('refused');
    expect(codes(stolen, 'error')).toEqual(['catalogue.not-owner']);

    const renamed = await checkPullRequest({
      base: repo(BASE_ENTRIES()),
      head: repo([
        entry('demo.glow', 'mallory', ['demo.glow-1.0.0']),
        entry('bo.tidy', 'bo', ['bo.tidy-1.0.0']),
      ]),
      author: 'mallory',
    });
    expect(codes(renamed, 'error')).toEqual(['catalogue.not-owner', 'catalogue.owner-changed']);

    // A new plugin in someone else's namespace, or naming someone else as its owner.
    const sneaky = entry('demo.sneaky', 'mallory', ['demo.sneaky-1.0.0']);
    const taken = await checkPullRequest({
      base: repo(BASE_ENTRIES()),
      head: repo([...BASE_ENTRIES(), sneaky]),
      author: 'mallory',
    });
    expect(codes(taken, 'error')).toEqual(['catalogue.id-taken']);
    const posing = await checkPullRequest({
      base: repo(BASE_ENTRIES()),
      head: repo([...BASE_ENTRIES(), { ...sneaky, owner: 'ann' }]),
      author: 'mallory',
    });
    expect(codes(posing, 'error')).toEqual(['catalogue.not-owner']);

    // A maintainer may do either, and it waits for review.
    const maintainer = await checkPullRequest({ base: repo(BASE_ENTRIES()), head, author: 'Maya' });
    expect(maintainer.verdict).toBe('review');
    expect(codes(maintainer, 'review')).toEqual(['catalogue.maintainer-change']);
  });

  it('a new plugin by its owner waits for a maintainer, its package checked', async () => {
    const result = await checkPullRequest({
      base: repo([entry('demo.glow', 'ann', ['demo.glow-1.0.0'])]),
      head: repo(BASE_ENTRIES()),
      author: 'bo',
      fetcher: fixtureFetcher(),
    });
    expect(codes(result, 'error')).toEqual([]);
    expect(result.verdict).toBe('review');
    expect(codes(result, 'review')).toEqual(['catalogue.new-plugin']);
    expect(result.plugins[0]?.versions[0]?.package?.loaded).toBe(true);
    expect(result.summary).toMatch(/See everything in the mod you have open/);
  });

  it('refuses the index edited by hand, files beside plugin.json and a changed version', async () => {
    const changed = { ...versions.get('demo.glow-1.0.0'), changelog: 'Rewritten.' };
    const result = await checkPullRequest({
      base: repo(BASE_ENTRIES()),
      head: repo(
        [
          { ...entry('demo.glow', 'ann', []), versions: [changed] },
          entry('bo.tidy', 'bo', ['bo.tidy-1.0.0']),
        ],
        {
          'plugins/index.json': '{}\n',
          'plugins/demo.glow/main.js': 'evil();\n',
        },
      ),
      author: 'ann',
    });
    expect(result.verdict).toBe('refused');
    expect(codes(result, 'error').sort()).toEqual([
      'catalogue.file-not-allowed',
      'catalogue.index-by-hand',
      'catalogue.version-changed',
    ]);
  });

  it('lets only a maintainer recall a version, and a workflow change is never automatic', async () => {
    const recalled = canonicalJson({
      formatVersion: 1,
      recalled: [
        { date: '2026-12-03', id: 'demo.glow', reason: 'It breaks saving.', version: '*' },
      ],
    });
    const head = repo(BASE_ENTRIES(), { 'plugins/recalled.json': recalled });
    const byAnyone = await checkPullRequest({ base: repo(BASE_ENTRIES()), head, author: 'ann' });
    expect(codes(byAnyone, 'error')).toEqual(['catalogue.maintainers-only']);
    const byMaintainer = await checkPullRequest({
      base: repo(BASE_ENTRIES()),
      head,
      author: 'maya',
    });
    expect(byMaintainer.verdict).toBe('review');

    const workflow = await checkPullRequest({
      base: repo(BASE_ENTRIES()),
      head: repo(
        [
          entry('demo.glow', 'ann', ['demo.glow-1.0.0', 'demo.glow-1.1.0']),
          entry('bo.tidy', 'bo', ['bo.tidy-1.0.0']),
        ],
        { '.github/workflows/plugins-check.yml': 'on: push\n' },
      ),
      author: 'ann',
    });
    expect(workflow.verdict).toBe('review');
    expect(codes(workflow, 'review')).toEqual(['catalogue.outside-plugins']);
  });
});

describe('the community repository files', () => {
  it('hold the workflows, the template, the guide, CODEOWNERS and the empty catalogue', async () => {
    const list = async (dir: string, prefix = ''): Promise<string[]> => {
      const out: string[] = [];
      for (const item of await readdir(dir, { withFileTypes: true })) {
        const path = `${prefix}${item.name}`;
        if (item.isDirectory()) out.push(...(await list(join(dir, item.name), `${path}/`)));
        else out.push(path);
      }
      return out.sort();
    };
    expect(await list(COMMUNITY)).toEqual([
      '.github/CODEOWNERS',
      '.github/PULL_REQUEST_TEMPLATE/plugin.md',
      '.github/workflows/plugins-check.yml',
      '.github/workflows/plugins-index.yml',
      '.github/workflows/plugins-merge.yml',
      '.github/workflows/plugins-recheck.yml',
      'CONTRIBUTING-plugins.md',
      'plugins/checked.json',
      'plugins/index.json',
      'plugins/index.schema.json',
      'plugins/maintainers.json',
      'plugins/plugin.schema.json',
      'plugins/recalled.json',
    ]);
    const catalogue = readCatalogue(await readRepository(COMMUNITY));
    expect(catalogue.entries).toEqual([]);
    expect(catalogue.checked.checked).toEqual([]);
    expect(catalogue.maintainers?.maintainers).toEqual(['MEZTKING']);
    const workflows = await Promise.all(
      ['plugins-check.yml', 'plugins-index.yml', 'plugins-merge.yml'].map((name) =>
        readFile(join(COMMUNITY, '.github', 'workflows', name), 'utf8'),
      ),
    );
    expect(workflows[1]).toContain('MSM_CATALOGUE_SIGNING_KEY');
    // The check that runs plugins has no secret and cannot write.
    expect(workflows[0]).not.toContain('secrets.');
    expect(workflows[0]).toMatch(/permissions:\s*\n\s*contents: read/);
  });
});

describe('the re-check (B1455)', () => {
  const MSM = '9.9.0';
  const kit: Kit = {
    checkPlugin: workspaceKit.checkPlugin,
    createTestHost: workspaceKit.createTestHost,
  };
  const RELEASE = {
    tag_name: `v${MSM}`,
    assets: [
      {
        name: 'msm-plugin-api-1.56.0.tgz',
        browser_download_url: 'https://example.org/r/msm-plugin-api-1.56.0.tgz',
      },
      {
        name: 'msm-plugin-kit-0.1.0.tgz',
        browser_download_url: 'https://example.org/r/msm-plugin-kit-0.1.0.tgz',
      },
      { name: 'latest.yml', browser_download_url: 'https://example.org/r/latest.yml' },
    ],
  };
  /** Answers the release's address with `release` and records what was asked and with what. */
  const releaseFetcher = (
    release: unknown,
    status = 200,
  ): ReleaseFetcher & { asked: { url: string; headers: Record<string, string> }[] } => {
    const asked: { url: string; headers: Record<string, string> }[] = [];
    const fetcher: ReleaseFetcher = async (url, init) => {
      asked.push({ url, headers: init.headers });
      if (url.endsWith('/releases/latest')) {
        return new Response(JSON.stringify(release), { status });
      }
      return new Response(new Uint8Array([1, 2, 3]));
    };
    return Object.assign(fetcher, { asked });
  };

  it("finds the newest release's kit without a token, and names a missing one", async () => {
    const fetcher = releaseFetcher(RELEASE);
    await expect(findRelease(fetcher)).resolves.toEqual({
      msm: MSM,
      kit: {
        name: 'msm-plugin-kit-0.1.0.tgz',
        url: 'https://example.org/r/msm-plugin-kit-0.1.0.tgz',
      },
      api: {
        name: 'msm-plugin-api-1.56.0.tgz',
        url: 'https://example.org/r/msm-plugin-api-1.56.0.tgz',
      },
    });
    expect(fetcher.asked[0]?.url).toBe(
      'https://api.github.com/repos/MEZTKING/MCSuperMods/releases/latest',
    );
    expect(Object.keys(fetcher.asked[0]?.headers ?? {}).map((h) => h.toLowerCase())).not.toContain(
      'authorization',
    );
    await expect(findRelease(releaseFetcher({ message: 'Not Found' }, 404))).rejects.toMatchObject({
      code: 'release.missing',
    });
    await expect(
      findRelease(releaseFetcher({ ...RELEASE, assets: RELEASE.assets.slice(0, 1) })),
    ).rejects.toMatchObject({ code: 'release.no-kit' });
    await expect(
      findRelease(async () => {
        throw new Error('offline');
      }),
    ).rejects.toBeInstanceOf(RecheckError);
  });

  it('a missing release changes nothing: the command stops before any mark', async () => {
    const root = await temp();
    await cp(CATALOGUE, root, { recursive: true });
    const before = await readFile(join(root, 'plugins', 'checked.json'));
    const out = join(root, 'tarballs');
    expect(
      await main(['recheck-release', '--out', out], {
        releaseFetcher: releaseFetcher({ message: 'Not Found' }, 404),
      }),
    ).toBe(1);
    expect(await readFile(join(root, 'plugins', 'checked.json'))).toEqual(before);
    await expect(readdir(out)).rejects.toThrow();
  });

  it('runs a passing plugin and a failing one in the kit', async () => {
    const good = await runPackage(packages.get('demo.glow-1.1.0') as Uint8Array, kit);
    expect(good).toEqual({ works: true, problems: [] });
    const sneaky = await runPackage(packages.get('demo.sneaky-1.0.0') as Uint8Array, kit);
    expect(sneaky.works).toBe(false);
    expect(sneaky.problems.join(' ')).toContain('kit.permission-undeclared');
    const broken = await runPackage(new Uint8Array([1, 2, 3]), kit);
    expect(broken.works).toBe(false);
    expect(broken.problems[0]).toMatch(/^The app refuses it/);
  });

  it('marks each newest offered version once, keeps a mark it could not renew, and writes the file only when it changes', async () => {
    const root = await temp();
    await cp(CATALOGUE, root, { recursive: true });
    await mkdir(join(root, 'plugins', 'demo.sneaky'), { recursive: true });
    await writeFile(
      join(root, 'plugins', 'demo.sneaky', 'plugin.json'),
      canonicalJson(entry('demo.sneaky', 'ann', ['demo.sneaky-1.0.0'])),
    );
    const fetcher = fixtureFetcher();
    const first = await recheckCatalogue({
      files: await readRepository(root, 'plugins'),
      kit,
      msm: MSM,
      fetcher,
    });
    expect(first.checked.checked).toEqual([
      { id: 'bo.tidy', msm: MSM, version: '1.0.0', works: true },
      { id: 'demo.glow', msm: MSM, version: '1.1.0', works: true },
      { id: 'demo.sneaky', msm: MSM, version: '1.0.0', works: false },
    ]);
    // Only the newest offered version of each plugin is run (1.0.0 of demo.glow is recalled).
    expect(fetcher.calls.map((url) => url.slice(URL_BASE.length)).sort()).toEqual([
      'bo.tidy-1.0.0.msmplugin',
      'demo.glow-1.1.0.msmplugin',
      'demo.sneaky-1.0.0.msmplugin',
    ]);
    expect(await writeChecked(root, first.checked)).toBe(true);
    expect(await writeChecked(root, first.checked)).toBe(false);
    expect(checkCheckedFile(await readRepository(root, 'plugins'))).toEqual([]);
    // The index carries the marks; sneaky's newest says it does not work.
    await writeIndex(root);
    const index = readIndex(
      'index.json',
      await readFile(join(root, 'plugins', 'index.json'), 'utf8'),
    );
    expect(index.plugins.find((p) => p.id === 'demo.sneaky')?.versions[0]?.checked).toEqual({
      msm: MSM,
      works: false,
    });
    // A package that cannot be downloaded keeps the mark it had.
    const offline = await recheckCatalogue({
      files: await readRepository(root, 'plugins'),
      kit,
      msm: '9.9.1',
      fetcher: fixtureFetcher({ 'bo.tidy-1.0.0': new Uint8Array([9]) }),
    });
    expect(offline.results.find((r) => r.id === 'bo.tidy')?.outcome).toBe('unread');
    expect(offline.checked.checked).toEqual([
      { id: 'bo.tidy', msm: MSM, version: '1.0.0', works: true },
      { id: 'demo.glow', msm: '9.9.1', version: '1.1.0', works: true },
      { id: 'demo.sneaky', msm: '9.9.1', version: '1.0.0', works: false },
    ]);
  }, 60_000);

  it("runs the workflow's commands on the fixtures, with the kit loaded from an installed folder", async () => {
    const root = await temp();
    await cp(CATALOGUE, root, { recursive: true });
    // An installed kit: a package folder whose entry is the workspace kit's.
    const folder = join(await temp(), 'node_modules', '@msm', 'plugin-kit');
    await mkdir(join(folder, 'dist'), { recursive: true });
    await writeFile(
      join(folder, 'package.json'),
      JSON.stringify({ name: '@msm/plugin-kit', exports: { '.': { default: './dist/index.js' } } }),
    );
    const source = join(HERE, '..', '..', '..', 'packages', 'plugin-kit', 'src', 'index.ts');
    await writeFile(
      join(folder, 'dist', 'index.js'),
      `export { checkPlugin, createTestHost } from ${JSON.stringify(source)};\n`,
    );
    expect(Object.keys(await loadKit(folder)).sort()).toEqual(['checkPlugin', 'createTestHost']);
    await expect(loadKit(join(folder, 'missing'))).rejects.toMatchObject({
      code: 'kit.unreadable',
    });
    const tarballs = join(await temp(), 'tarballs');
    const output = join(await temp(), 'github-output');
    expect(
      await main(['recheck-release', '--out', tarballs, '--github-output', output], {
        releaseFetcher: releaseFetcher(RELEASE),
      }),
    ).toBe(0);
    expect((await readdir(tarballs)).sort()).toEqual([
      'msm-plugin-api-1.56.0.tgz',
      'msm-plugin-kit-0.1.0.tgz',
    ]);
    expect(await readFile(output, 'utf8')).toBe(`msm=${MSM}\n`);
    const summary = join(await temp(), 'summary.md');
    const args = ['recheck', '--repo', root, '--kit', folder, '--msm', MSM, '--summary', summary];
    expect(await main(args, { fetcher: fixtureFetcher() })).toBe(0);
    expect(readChecked('checked.json', await readFile(join(root, CHECKED), 'utf8'))).toEqual({
      formatVersion: 1,
      checked: [
        { id: 'bo.tidy', msm: MSM, version: '1.0.0', works: true },
        { id: 'demo.glow', msm: MSM, version: '1.1.0', works: true },
      ],
    });
    expect(await readFile(summary, 'utf8')).toContain('**demo.glow 1.1.0**: works.');
    expect(await main(['checked', '--repo', root])).toBe(0);
    expect(await main(['index', '--repo', root])).toBe(0);
    expect(await main(['index', '--repo', root, '--check'])).toBe(0);
    await writeFile(join(root, CHECKED), '{"checked":[],"formatVersion":1,"extra":true}');
    expect(await main(['checked', '--repo', root])).toBe(1);
  }, 60_000);

  it('the two index workflows and the re-check share one concurrency group, and the re-check runs plugins without write access', async () => {
    const workflows = join(COMMUNITY, '.github', 'workflows');
    const index = await readFile(join(workflows, 'plugins-index.yml'), 'utf8');
    const recheck = await readFile(join(workflows, 'plugins-recheck.yml'), 'utf8');
    // Every catalogue's index workflow (the templates' joins in B1457) and the re-check's commit.
    const roots = await readdir(join(COMMUNITY, '..'));
    for (const name of roots) {
      const dir = join(COMMUNITY, '..', name, '.github', 'workflows');
      const files = await readdir(dir).catch(() => [] as string[]);
      for (const file of files.filter((f) => f.endsWith('-index.yml'))) {
        const yaml = await readFile(join(dir, file), 'utf8');
        expect(yaml, `${name}/${file}`).toMatch(/concurrency:\s*\n\s*group: catalogue-index\n/);
        expect(yaml, `${name}/${file}`).toMatch(
          /ref: \$\{\{ github\.event\.repository\.default_branch \|\| 'main' \}\}/,
        );
        expect(yaml, `${name}/${file}`).not.toMatch(/git pull|--rebase/);
      }
    }
    expect(index).toContain('group: catalogue-index');
    expect(recheck).toMatch(/concurrency:\s*\n\s*group: catalogue-index\n/);
    expect(recheck).toMatch(/schedule:\s*\n\s*- cron:/);
    expect(recheck).toContain('workflow_dispatch:');
    expect(recheck).not.toContain('secrets.');
    // The job that runs plugins reads only; the commit job writes and starts the index.
    const [runJob, commitJob] = recheck.split(/\n {2}commit:\n/);
    expect(runJob).toMatch(/recheck:[\s\S]*permissions:\s*\n\s*contents: read\n/);
    expect(runJob).not.toContain('contents: write');
    expect(runJob).toContain('persist-credentials: false');
    expect(commitJob).toMatch(/permissions:\s*\n\s*contents: write\n\s*actions: write\n/);
    expect(commitJob).toContain('plugins-index.yml/dispatches');
    expect(commitJob).not.toMatch(/cli\.ts recheck /);
  });
});
