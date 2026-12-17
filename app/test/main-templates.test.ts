/**
 * My templates and the templates catalogue in main (ADR 0161 D3, D4, D5, D8; B1456), against a
 * local HTTPS server standing in for the community repository: a key pair made here signs the
 * index (never the catalogue's key), the test's own resolver lets `plugin.test` reach the server
 * on 127.0.0.1, and the certificate in `fixtures/plugin-broker/` is a test-only one for that name.
 * Templates are made up from MSM's stand-in bytes. Nothing reaches the internet.
 */

import { generateKeyPairSync, sign } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:https';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  elementCounts,
  TEMPLATE_ID_PATTERN,
  TEMPLATE_LIMITS,
  TEMPLATE_VERSION_PATTERN,
  type TemplateCatalogueVersion,
  type TemplateEntry,
  type TemplateIndex,
  type TemplateManifest,
  templateEntries,
} from '@msm/core/template';
import { createZipBytes } from '@msm/exporters';
import { identifyPack } from '@msm/interop';
import { strToU8, zipSync } from 'fflate';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createBringInJobs, refusalOf } from '../src/main/bring-in/jobs';
import { E2E_OPENED_LINKS, e2eOpenExternal, readE2eCatalogue } from '../src/main/e2e-hooks';
import {
  TEMPLATE_CATALOGUE_BASE_URLS,
  TEMPLATE_ENTRIES_MAX,
  TEMPLATE_PACKAGE_MAX_BYTES,
  TEMPLATE_PICTURE_MAX_BYTES,
  TEMPLATE_SHARE_FORM_URL,
  TEMPLATE_UNPACKED_MAX_BYTES,
  templateShareAddress,
} from '../src/main/platform/plugin-catalogue-facts';
import { sha256Hex } from '../src/main/platform/plugin-packages';
import {
  compareTemplateVersions,
  createTemplatesService,
  readTemplatePackage,
  TEMPLATE_CATALOGUE_DIR,
  TEMPLATE_PACKAGE_NAME,
  TEMPLATE_WORDS,
  TEMPLATES_STORE_DIR,
  TemplatePackageError,
  type TemplatesDeps,
  templatePackageBytes,
  zipEntries,
} from '../src/main/platform/templates';
import { TEMPLATE_ID, TEMPLATE_VERSION } from '../src/shared/templates-contract';

const key = readFileSync(new URL('./fixtures/plugin-broker/key.pem', import.meta.url));
const cert = readFileSync(new URL('./fixtures/plugin-broker/cert.pem', import.meta.url));

// --- Keys made here, for this test only --------------------------------------------------------

const pair = generateKeyPairSync('ed25519');
const publicKey = new Uint8Array(
  pair.publicKey.export({ format: 'der', type: 'spki' }).subarray(12),
);
const otherKey = new Uint8Array(
  generateKeyPairSync('ed25519').publicKey.export({ format: 'der', type: 'spki' }).subarray(12),
);
const signed = (bytes: Uint8Array): string =>
  Buffer.from(sign(null, bytes, pair.privateKey)).toString('base64');

// --- The local server ---------------------------------------------------------------------------

let server: Server;
let port = 0;
const files = new Map<string, Uint8Array>();
/** Paths answered with a status instead (429: "wait"). */
const statuses = new Map<string, number>();
const asked: string[] = [];

beforeAll(async () => {
  server = createServer({ key, cert }, (request, response) => {
    const path = new URL(request.url ?? '/', 'https://x').pathname;
    asked.push(path);
    const status = statuses.get(path);
    if (status !== undefined) {
      response.writeHead(status);
      response.end();
      return;
    }
    const body = files.get(path);
    if (body === undefined) {
      response.writeHead(404);
      response.end();
      return;
    }
    response.writeHead(200, { 'content-type': 'application/octet-stream' });
    response.end(Buffer.from(body));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  port = (server.address() as AddressInfo).port;
});
afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

const base = () => `https://plugin.test:${port}/templates/`;

let home: string;
let out: string;
beforeEach(async () => {
  home = await mkdtemp(join(tmpdir(), 'msm-templates-'));
  out = await mkdtemp(join(tmpdir(), 'msm-templates-out-'));
  files.clear();
  statuses.clear();
  asked.length = 0;
});
afterEach(async () => {
  await rm(home, { recursive: true, force: true });
  await rm(out, { recursive: true, force: true });
});

// --- Made-up templates --------------------------------------------------------------------------

const text = (value: string) => new TextEncoder().encode(value);

/** A stand-in PNG: the signature and a few bytes. */
function pngBytes(fill = 1, size = 48): Uint8Array {
  const bytes = new Uint8Array(size).fill(fill);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return bytes;
}

/** The entries of a made-up template: a block and its item, a picture and a card picture. */
function entriesOf(version = '1.0.0', id = 'ann.ruby-tools', fill = 1): TemplateEntry[] {
  const elements = [
    {
      id: '{{namespace}}:{{name}}_block' as never,
      kind: 'msm:block',
      data: { display_name: '{{Name}} Block', model: '{{namespace}}:block/{{name}}_block' },
    },
    {
      id: '{{namespace}}:{{name}}' as never,
      kind: 'msm:item',
      data: { display_name: '{{Name}}', texture: '{{namespace}}:item/{{name}}' },
    },
  ];
  const manifest: TemplateManifest = {
    formatVersion: 1,
    id,
    title: 'Ruby tools',
    description: 'A ruby block with its item.',
    category: 'Blocks',
    version,
    author: 'Ann',
    licence: 'CC-BY-4.0',
    madeWith: '9.9.0',
    targets: ['mc-99.0'],
    editions: ['java'],
    plugins: {},
    elements: elementCounts(elements),
    hasScripts: false,
  };
  return templateEntries(
    {
      elements,
      assets: [
        { namespace: '{{namespace}}', path: 'textures/item/{{name}}.png', bytes: pngBytes(fill) },
      ],
    },
    manifest,
    pngBytes(fill + 1),
  );
}

/** A listed version of a package served at `templates/<id>/<version>.msmtemplate`. */
function listed(
  bytes: Uint8Array,
  version = '1.0.0',
  overrides: Partial<TemplateCatalogueVersion> = {},
  picture: Uint8Array = pngBytes(9),
): TemplateCatalogueVersion {
  const id = 'ann.ruby-tools';
  files.set(`/templates/${id}/${version}.msmtemplate`, bytes);
  files.set(`/templates/${id}/${version}.png`, picture);
  return {
    version,
    file: `${id}/${version}.msmtemplate`,
    sha256: sha256Hex(bytes),
    size: bytes.byteLength,
    date: '2026-12-10',
    madeWith: '9.9.0',
    targets: ['mc-99.0'],
    editions: ['java'],
    plugins: {},
    elements: { 'msm:block': 1, 'msm:item': 1 },
    hasScripts: false,
    licence: 'CC-BY-4.0',
    changelog: `Version ${version}.`,
    picture: sha256Hex(picture),
    ...overrides,
  };
}

function indexOf(
  versions: TemplateCatalogueVersion[],
  extra: Partial<TemplateIndex> = {},
): TemplateIndex {
  return {
    indexVersion: 1,
    templates: [
      {
        id: 'ann.ruby-tools',
        title: 'Ruby tools',
        description: 'A ruby block with its item.',
        category: 'Blocks',
        author: 'Ann',
        versions,
      },
    ],
    recalled: [],
    updated: '2026-12-10',
    ...extra,
  };
}

/** Publishes an index, signed by the key made here unless `signature` is given. */
function publish(index: TemplateIndex, signature?: string): void {
  const bytes = text(`${JSON.stringify(index, null, 2)}\n`);
  files.set('/templates/index.json', bytes);
  files.set('/templates/index.json.sig', text(`${signature ?? signed(bytes)}\n`));
}

// --- The service --------------------------------------------------------------------------------

function service(extra: Partial<TemplatesDeps> = {}) {
  let clock = new Date('2026-12-17T10:00:00Z');
  const opened: string[] = [];
  const saved: { title: string; defaultName: string }[] = [];
  let pick: string[] = [];
  const templates = createTemplatesService({
    msmHome: home,
    publicKey,
    baseUrls: [base()],
    hosts: ['plugin.test'],
    resolve: async () => [{ address: '127.0.0.1', family: 4 }],
    isForbiddenAddress: (_address, hostname) => hostname !== 'plugin.test',
    ca: cert,
    now: () => clock,
    openFiles: async () => pick,
    saveFilePath: async (opts) => {
      saved.push({ title: opts.title, defaultName: opts.defaultName });
      return join(out, opts.defaultName);
    },
    openExternal: async (url) => {
      opened.push(url);
    },
    ...extra,
  });
  return {
    templates,
    opened,
    saved,
    pickFiles(paths: string[]) {
      pick = paths;
    },
    later(hours: number) {
      clock = new Date(clock.getTime() + hours * 3_600_000);
    },
  };
}

// --- The tests ----------------------------------------------------------------------------------

describe('the facts', () => {
  it('hold the format’s limits and patterns, and one ordered host for templates', () => {
    expect(TEMPLATE_PACKAGE_MAX_BYTES).toBe(TEMPLATE_LIMITS.packageBytes);
    expect(TEMPLATE_UNPACKED_MAX_BYTES).toBe(TEMPLATE_LIMITS.unpackedBytes);
    expect(TEMPLATE_ENTRIES_MAX).toBe(TEMPLATE_LIMITS.entries);
    expect(TEMPLATE_PICTURE_MAX_BYTES).toBe(TEMPLATE_LIMITS.pictureBytes);
    expect(TEMPLATE_ID.source).toBe(TEMPLATE_ID_PATTERN.source);
    expect(TEMPLATE_VERSION.source).toBe(TEMPLATE_VERSION_PATTERN.source);
    expect(TEMPLATE_CATALOGUE_BASE_URLS).toEqual([
      'https://raw.githubusercontent.com/MEZTKING/MCSuperMods-Community/main/templates/',
    ]);
  });

  it('builds Share a template’s address from the facts, under 1,000 characters', () => {
    const address = new URL(
      templateShareAddress({
        title: 'R'.repeat(80),
        description: 'A sentence & more, with “quotes”.'.padEnd(200, '.'),
        licence: 'CC-BY-4.0',
      }),
    );
    expect(`${address.origin}${address.pathname}`).toBe(TEMPLATE_SHARE_FORM_URL);
    expect(address.searchParams.get('template')).toBe('share-a-template.yml');
    expect(address.searchParams.get('title')).toBe('R'.repeat(80));
    expect(address.searchParams.get('description')).toMatch(/^A sentence & more, with “quotes”\./);
    expect(address.searchParams.get('licence')).toBe('CC-BY-4.0');
    expect(address.searchParams.has('labels')).toBe(false);
    expect(address.href.length).toBeLessThan(1000);
  });

  it('orders versions as semver does', () => {
    expect(compareTemplateVersions('1.10.0', '1.9.0')).toBe(1);
    expect(compareTemplateVersions('1.0.0-alpha', '1.0.0')).toBe(-1);
    expect(compareTemplateVersions('1.0.0-alpha.2', '1.0.0-alpha.10')).toBe(-1);
    expect(compareTemplateVersions('2.0.0', '2.0.0')).toBe(0);
  });
});

describe('packages', () => {
  it('zips the same entries to the same bytes, and reads them back', async () => {
    const one = templatePackageBytes(entriesOf());
    const two = templatePackageBytes([...entriesOf()].reverse());
    expect(sha256Hex(one)).toBe(sha256Hex(two));
    const read = await readTemplatePackage(one);
    expect(read.package.manifest.id).toBe('ann.ruby-tools');
    expect(read.entries.map((entry) => entry.path).sort()).toEqual(
      entriesOf()
        .map((entry) => entry.path)
        .sort(),
    );
  });

  it('writes the same bytes as the exporters’ deterministic zip writer', () => {
    const entries = entriesOf();
    expect(zipEntries(entries)).toEqual(
      createZipBytes(entries.map((entry) => ({ path: entry.path, data: entry.bytes }))),
    );
  });

  it('refuses a package over 5 MB, 2,000 entries or 16 MB unpacked, and one that is not a zip', async () => {
    await expect(
      readTemplatePackage(new Uint8Array(TEMPLATE_PACKAGE_MAX_BYTES + 1)),
    ).rejects.toThrow(TEMPLATE_WORDS.tooLarge);
    const many: Record<string, Uint8Array> = {};
    for (let at = 0; at <= TEMPLATE_ENTRIES_MAX; at += 1) many[`assets/a/f${at}.json`] = text('{}');
    await expect(readTemplatePackage(zipSync(many))).rejects.toThrow(TEMPLATE_WORDS.tooManyFiles);
    const big = zipSync({
      'template.json': text('{}'),
      'assets/a/textures/big.png': new Uint8Array(TEMPLATE_UNPACKED_MAX_BYTES + 1),
    });
    expect(big.byteLength).toBeLessThan(TEMPLATE_PACKAGE_MAX_BYTES);
    await expect(readTemplatePackage(big)).rejects.toThrow(TEMPLATE_WORDS.tooLargeUnpacked);
    await expect(readTemplatePackage(text('MSM made-up words, not a zip.'))).rejects.toThrow(
      TemplatePackageError,
    );
    // A zip with a file a template may not hold is refused in words naming it.
    const stray = zipSync({
      ...Object.fromEntries(entriesOf().map((entry) => [entry.path, entry.bytes])),
      'run.js': text('1'),
    });
    await expect(readTemplatePackage(stray)).rejects.toThrow(/run\.js/);
  });
});

describe('My templates', () => {
  it('keeps a template made here with its SHA-256, lists it, reads it back and removes it', async () => {
    const { templates } = service();
    const saved = await templates.save({ entries: entriesOf() });
    if (!saved.ok) throw new Error(saved.message);
    const bytes = new Uint8Array(
      await readFile(
        join(home, TEMPLATES_STORE_DIR, 'ann.ruby-tools', '1.0.0', TEMPLATE_PACKAGE_NAME),
      ),
    );
    expect(saved.record).toMatchObject({
      id: 'ann.ruby-tools',
      version: '1.0.0',
      source: 'made-here',
      from: null,
      sha256: sha256Hex(bytes),
      size: bytes.byteLength,
      hasPicture: true,
    });
    const record = JSON.parse(
      await readFile(
        join(home, TEMPLATES_STORE_DIR, 'ann.ruby-tools', '1.0.0', 'record.json'),
        'utf8',
      ),
    );
    expect(record.sha256).toBe(sha256Hex(bytes));
    expect(Object.keys(record)).toEqual([...Object.keys(record)].sort());

    const list = await templates.list();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ id: 'ann.ruby-tools', recall: null });
    expect(await templates.picture({ id: 'ann.ruby-tools', version: '1.0.0' })).toBe(
      Buffer.from(pngBytes(2)).toString('base64'),
    );
    const read = await templates.read({ id: 'ann.ruby-tools', version: '1.0.0' });
    if (!read.ok) throw new Error(read.message);
    expect(sha256Hex(templatePackageBytes(read.entries))).toBe(record.sha256);

    // Saved again unchanged: the same bytes; changed under the same version: asked first.
    expect((await templates.save({ entries: entriesOf() })).ok).toBe(true);
    expect(
      await templates.save({ entries: entriesOf('1.0.0', 'ann.ruby-tools', 5) }),
    ).toMatchObject({ ok: false, code: 'exists' });
    expect(
      (await templates.save({ entries: entriesOf('1.0.0', 'ann.ruby-tools', 5), replace: true }))
        .ok,
    ).toBe(true);

    await templates.remove({ id: 'ann.ruby-tools', version: '1.0.0' });
    expect(await templates.list()).toEqual([]);
    await expect(stat(join(home, TEMPLATES_STORE_DIR, 'ann.ruby-tools'))).rejects.toThrow();
    expect(asked).toEqual([]);
  });

  it('refuses a damaged package in the store, and entries that are not a template', async () => {
    const { templates } = service();
    await templates.save({ entries: entriesOf() });
    const path = join(home, TEMPLATES_STORE_DIR, 'ann.ruby-tools', '1.0.0', TEMPLATE_PACKAGE_NAME);
    const bytes = new Uint8Array(await readFile(path));
    const at = bytes.byteLength - 30;
    bytes[at] = (bytes[at] ?? 0) ^ 0xff;
    await writeFile(path, bytes);
    expect(await templates.read({ id: 'ann.ruby-tools', version: '1.0.0' })).toEqual({
      ok: false,
      code: 'refused',
      message: TEMPLATE_WORDS.changed,
    });
    const notOne = await templates.save({
      entries: [{ path: 'template.json', bytes: text('{"formatVersion":1}') }],
    });
    expect(notOne).toMatchObject({ ok: false, code: 'refused' });
    expect(await templates.read({ id: 'ann.nothing', version: '1.0.0' })).toMatchObject({
      ok: false,
      code: 'not-found',
    });
  });

  it('opens a .msmtemplate or a template .zip from a file, Not checked, and keeps it on Keep it', async () => {
    const { templates, pickFiles } = service();
    const path = join(out, 'from-a-friend.zip');
    await writeFile(path, templatePackageBytes(entriesOf()));
    pickFiles([path]);
    const opened = await templates.openFile({});
    if (!opened.ok) throw new Error(opened.message);
    expect(opened.opened).toMatchObject({
      fileName: 'from-a-friend.zip',
      source: 'file',
      kept: false,
      picture: Buffer.from(pngBytes(2)).toString('base64'),
    });
    const entries = await templates.openedEntries({ handle: opened.opened.handle });
    expect(entries.ok && entries.entries.length).toBe(entriesOf().length);
    const kept = await templates.keep({ handle: opened.opened.handle });
    expect(kept).toMatchObject({ ok: true, record: { source: 'file', from: 'from-a-friend.zip' } });
    expect(await templates.openFile({ path })).toMatchObject({ ok: true, opened: { kept: true } });
    pickFiles([]);
    expect(await templates.openFile({})).toMatchObject({ ok: false, code: 'cancelled' });
    const large = join(out, 'large.msmtemplate');
    await writeFile(large, new Uint8Array(TEMPLATE_PACKAGE_MAX_BYTES + 1));
    expect(await templates.openFile({ path: large })).toEqual({
      ok: false,
      code: 'refused',
      message: TEMPLATE_WORDS.tooLarge,
    });
    expect(await templates.keep({ handle: 'gone' })).toMatchObject({
      ok: false,
      code: 'not-found',
    });
  });

  it('saves a copy as a file, and shares it as a .zip with the form’s address and no request', async () => {
    const { templates, opened, saved } = service();
    await templates.save({ entries: entriesOf() });
    const ref = { id: 'ann.ruby-tools', version: '1.0.0' };
    const kept = await readFile(
      join(home, TEMPLATES_STORE_DIR, 'ann.ruby-tools', '1.0.0', TEMPLATE_PACKAGE_NAME),
    );
    const copy = await templates.saveAsFile(ref);
    expect(copy).toEqual({ ok: true, path: join(out, 'ann.ruby-tools-1.0.0.msmtemplate') });
    expect(await readFile(join(out, 'ann.ruby-tools-1.0.0.msmtemplate'))).toEqual(kept);

    const shared = await templates.share(ref);
    if (!shared.ok) throw new Error(shared.message);
    expect(shared.path).toBe(join(out, 'ann.ruby-tools-1.0.0.zip'));
    expect(await readFile(shared.path)).toEqual(kept);
    expect(shared.address).toBe(
      templateShareAddress({
        title: 'Ruby tools',
        description: 'A ruby block with its item.',
        licence: 'CC-BY-4.0',
      }),
    );
    expect(opened).toEqual([shared.address]);
    expect(saved.map((one) => one.defaultName)).toEqual([
      'ann.ruby-tools-1.0.0.msmtemplate',
      'ann.ruby-tools-1.0.0.zip',
    ]);
    // Nothing was asked of any server: MCSuperMods holds no token and sends nothing (D5).
    expect(asked).toEqual([]);
  });
});

describe('the templates catalogue', () => {
  it('asks nothing and says not open yet without a key', async () => {
    publish(indexOf([listed(templatePackageBytes(entriesOf()))]));
    const { templates } = service({ publicKey: null });
    expect(await templates.catalogue({ refresh: 'open' })).toEqual({
      open: false,
      state: 'not-open',
      message: TEMPLATE_WORDS.notOpen,
      checkedAt: null,
      index: null,
      updates: [],
    });
    expect(await templates.fromCatalogue({ id: 'ann.ruby-tools', version: '1.0.0' })).toMatchObject(
      { ok: false, code: 'not-open' },
    );
    expect(await templates.cataloguePicture({ id: 'ann.ruby-tools', version: '1.0.0' })).toBeNull();
    expect(asked).toEqual([]);
  });

  it('reads and keeps a signed index, and refuses one signed by another key', async () => {
    publish(indexOf([listed(templatePackageBytes(entriesOf()))]));
    const { templates } = service();
    const view = await templates.catalogue({ refresh: 'open' });
    expect(view).toMatchObject({ open: true, state: 'ok', message: null });
    expect(view.index?.templates[0]?.id).toBe('ann.ruby-tools');
    expect(asked).toEqual(['/templates/index.json', '/templates/index.json.sig']);
    await stat(join(home, TEMPLATE_CATALOGUE_DIR, 'index.json'));
    asked.length = 0;
    const again = await service().templates.catalogue({ refresh: 'never' });
    expect(again.state).toBe('ok');
    expect(asked).toEqual([]);

    const otherHome = await mkdtemp(join(tmpdir(), 'msm-templates-other-'));
    try {
      const other = createTemplatesService({
        ...{
          msmHome: otherHome,
          publicKey: otherKey,
          baseUrls: [base()],
          hosts: ['plugin.test'],
          resolve: async () => [{ address: '127.0.0.1', family: 4 }],
          isForbiddenAddress: (_address: string, hostname: string) => hostname !== 'plugin.test',
          ca: cert,
          openFiles: async () => [],
          saveFilePath: async () => null,
          openExternal: async () => {},
        },
      });
      expect(await other.catalogue({ refresh: 'open' })).toMatchObject({
        state: 'refused',
        message: TEMPLATE_WORDS.refused,
        index: null,
      });
    } finally {
      await rm(otherHome, { recursive: true, force: true });
    }
  });

  it('reads a mismatched signature as "being updated" over a kept index, and as refused without one', async () => {
    const good = indexOf([listed(templatePackageBytes(entriesOf()))]);
    const goodBytes = text(`${JSON.stringify(good, null, 2)}\n`);
    const newer = indexOf([listed(templatePackageBytes(entriesOf('1.1.0')), '1.1.0')], {
      updated: '2026-12-12',
    });
    // The host's cache pairs the newer index with the older signature.
    publish(newer, signed(goodBytes));
    const { templates, later } = service();
    expect(await templates.catalogue({ refresh: 'open' })).toMatchObject({
      state: 'refused',
      message: TEMPLATE_WORDS.refused,
      index: null,
    });
    publish(good);
    later(1);
    expect((await templates.catalogue({ refresh: 'open' })).state).toBe('ok');
    publish(newer, signed(goodBytes));
    later(1);
    const view = await templates.catalogue({ refresh: 'open' });
    expect(view).toMatchObject({
      state: 'updating',
      message: 'The catalogue is being updated; try again in a few minutes.',
    });
    expect(view.index?.templates[0]?.versions.map((version) => version.version)).toEqual(['1.0.0']);
    // Once the cache catches up, the newer index is read.
    publish(newer);
    later(1);
    expect((await templates.catalogue({ refresh: 'open' })).index?.updated).toBe('2026-12-12');
  });

  it('reads a 429 as offline and shows the kept index', async () => {
    publish(indexOf([listed(templatePackageBytes(entriesOf()))]));
    const { templates, later } = service();
    await templates.catalogue({ refresh: 'open' });
    statuses.set('/templates/index.json', 429);
    later(1);
    const view = await templates.catalogue({ refresh: 'open' });
    expect(view).toMatchObject({ state: 'offline', message: TEMPLATE_WORDS.offline });
    expect(view.index?.templates).toHaveLength(1);
  });

  it('reads the hosts in order, passing over one that cannot be reached', async () => {
    publish(indexOf([listed(templatePackageBytes(entriesOf()))]));
    const { templates } = service({
      baseUrls: [`https://down.test:${port}/templates/`, base()],
      hosts: ['plugin.test', 'down.test'],
      resolve: async (hostname) => {
        if (hostname === 'down.test') {
          const error = new Error(`getaddrinfo ENOTFOUND ${hostname}`) as NodeJS.ErrnoException;
          error.code = 'ENOTFOUND';
          throw error;
        }
        return [{ address: '127.0.0.1', family: 4 }];
      },
    });
    expect((await templates.catalogue({ refresh: 'open' })).state).toBe('ok');
  });

  it('looks by itself at most once a day, only while Look for plugin updates is on', async () => {
    publish(indexOf([listed(templatePackageBytes(entriesOf()))]));
    let on = false;
    const { templates, later } = service({ lookForUpdates: async () => on });
    expect((await templates.catalogue({ refresh: 'auto' })).state).toBe('not-checked');
    expect(asked).toEqual([]);
    on = true;
    expect((await templates.catalogue({ refresh: 'auto' })).state).toBe('ok');
    later(23);
    await templates.catalogue({ refresh: 'auto' });
    expect(asked).toHaveLength(2);
    later(2);
    await templates.catalogue({ refresh: 'auto' });
    expect(asked).toHaveLength(4);
  });

  it('downloads a listed version pinned by its SHA-256, opens it and keeps it on the press', async () => {
    const bytes = templatePackageBytes(entriesOf());
    publish(indexOf([listed(bytes)]));
    const { templates } = service();
    await templates.catalogue({ refresh: 'open' });
    asked.length = 0;
    const got = await templates.fromCatalogue({ id: 'ann.ruby-tools', version: '1.0.0' });
    if (!got.ok) throw new Error(got.message);
    expect(asked).toEqual(['/templates/ann.ruby-tools/1.0.0.msmtemplate']);
    expect(got.opened).toMatchObject({
      source: 'catalogue',
      sha256: sha256Hex(bytes),
      kept: false,
    });
    expect(await templates.list()).toEqual([]);
    const kept = await templates.keep({ handle: got.opened.handle });
    expect(kept).toMatchObject({
      ok: true,
      record: { source: 'catalogue', from: `${base()}ann.ruby-tools/1.0.0.msmtemplate` },
    });
  });

  it('refuses a package whose bytes are not the ones the index names', async () => {
    const bytes = templatePackageBytes(entriesOf());
    const other = templatePackageBytes(entriesOf('1.0.0', 'ann.ruby-tools', 6));
    const version = listed(bytes);
    files.set('/templates/ann.ruby-tools/1.0.0.msmtemplate', other);
    publish(indexOf([{ ...version, size: other.byteLength }]));
    const { templates } = service();
    await templates.catalogue({ refresh: 'open' });
    expect(await templates.fromCatalogue({ id: 'ann.ruby-tools', version: '1.0.0' })).toEqual({
      ok: false,
      code: 'wrong-file',
      message: TEMPLATE_WORDS.wrongFile,
    });
    expect(await templates.fromCatalogue({ id: 'ann.ruby-tools', version: '9.0.0' })).toMatchObject(
      { ok: false, code: 'not-listed' },
    );
  });

  it('downloads a card picture once and keeps it by the SHA-256 its entry names', async () => {
    const bytes = templatePackageBytes(entriesOf());
    publish(indexOf([listed(bytes), listed(bytes, '1.0.1', {}, pngBytes(11))]));
    files.set('/templates/ann.ruby-tools/1.0.1.png', pngBytes(12));
    const { templates } = service();
    await templates.catalogue({ refresh: 'open' });
    asked.length = 0;
    const ref = { id: 'ann.ruby-tools', version: '1.0.0' };
    expect(await templates.cataloguePicture(ref)).toBe(Buffer.from(pngBytes(9)).toString('base64'));
    expect(await templates.cataloguePicture(ref)).toBe(Buffer.from(pngBytes(9)).toString('base64'));
    expect(asked).toEqual(['/templates/ann.ruby-tools/1.0.0.png']);
    await stat(join(home, TEMPLATE_CATALOGUE_DIR, 'pictures', `${sha256Hex(pngBytes(9))}.png`));
    // A picture that is not the one the index names is not shown.
    expect(await templates.cataloguePicture({ ...ref, version: '1.0.1' })).toBeNull();
  });

  it('turns a recalled version off with its reason, and offers updates without adding them', async () => {
    const one = templatePackageBytes(entriesOf());
    publish(indexOf([listed(one)]));
    const { templates, later } = service();
    await templates.catalogue({ refresh: 'open' });
    const got = await templates.fromCatalogue({ id: 'ann.ruby-tools', version: '1.0.0' });
    if (!got.ok) throw new Error(got.message);
    await templates.keep({ handle: got.opened.handle });

    const newer = templatePackageBytes(entriesOf('1.1.0'));
    const marked = templatePackageBytes(entriesOf('1.2.0'));
    publish(
      indexOf(
        [
          listed(marked, '1.2.0', { checked: { msm: '9.9.0', works: false } }),
          listed(newer, '1.1.0', { changelog: 'Rubies glow.' }),
          listed(one),
        ],
        { updated: '2026-12-11' },
      ),
    );
    later(1);
    const view = await templates.catalogue({ refresh: 'open' });
    // The newest offered is 1.1.0: 1.2.0 does not work with the newest MCSuperMods.
    expect(view.updates).toEqual([
      { id: 'ann.ruby-tools', from: '1.0.0', to: '1.1.0', changelog: 'Rubies glow.' },
    ]);
    expect((await templates.list()).map((item) => item.version)).toEqual(['1.0.0']);
    expect(await templates.fromCatalogue({ id: 'ann.ruby-tools', version: '1.2.0' })).toEqual({
      ok: false,
      code: 'does-not-work',
      message: 'Does not work with MCSuperMods 9.9.0 yet.',
    });

    publish(
      indexOf([listed(newer, '1.1.0'), listed(one)], {
        updated: '2026-12-12',
        recalled: [
          {
            id: 'ann.ruby-tools',
            version: '1.0.0',
            reason: 'Its block breaks saves.',
            date: '2026-12-12',
          },
        ],
      }),
    );
    later(1);
    await templates.catalogue({ refresh: 'open' });
    const [item] = await templates.list();
    expect(item?.recall).toEqual({
      reason: 'Its block breaks saves.',
      date: '2026-12-12',
      note: null,
    });
    const refused = {
      ok: false,
      code: 'recalled',
      message: 'MCSuperMods turned this version off: Its block breaks saves.',
    };
    expect(await templates.read({ id: 'ann.ruby-tools', version: '1.0.0' })).toEqual(refused);
    expect(await templates.fromCatalogue({ id: 'ann.ruby-tools', version: '1.0.0' })).toEqual(
      refused,
    );
  });
});

describe('a template zip in Bring in', () => {
  it('is named a template and handed over with its path, not refused as unknown', async () => {
    const paths = entriesOf().map((entry) => entry.path);
    expect(identifyPack(paths).kind).toBe('msm-template');
    expect(identifyPack(['template.json']).kind).toBe('unknown');
    expect(identifyPack(['pack.mcmeta', 'template.json', 'elements/a/b.json']).kind).not.toBe(
      'msm-template',
    );
    expect(refusalOf('msm-template')).toBe(
      'This is a template made with MCSuperMods. It opens with Open a template….',
    );
    const path = join(out, 'ann.ruby-tools-1.0.0.zip');
    await writeFile(path, templatePackageBytes(entriesOf()));
    const jobs = createBringInJobs();
    try {
      const answer = await jobs.run({ type: 'open', path, name: 'ann.ruby-tools-1.0.0.zip' });
      expect(answer).toMatchObject({ ok: false, kind: 'msm-template', path });
      expect(jobs.handles()).toEqual([]);
    } finally {
      await jobs.closeAll();
    }
    // A pack's zip still opens in Bring in.
    const pack = join(out, 'pack.zip');
    await writeFile(
      pack,
      zipSync({
        'pack.mcmeta': strToU8('{"pack":{"pack_format":94,"description":"MSM made-up"}}'),
        'data/msm/recipe/a.json': strToU8('{}'),
      }),
    );
    const other = createBringInJobs();
    try {
      expect(await other.run({ type: 'open', path: pack, name: 'pack.zip' })).toMatchObject({
        ok: true,
      });
    } finally {
      await other.closeAll();
    }
  });
});

describe('the e2e seam', () => {
  it('reads the templates folder of MSM_E2E_CATALOGUE, and writes opened links to a file', async () => {
    const json = {
      baseUrl: 'https://plugin.test:4443/plugins/',
      hosts: ['plugin.test'],
      publicKey: Buffer.alloc(32, 7).toString('base64'),
      caFile: '/e2e/cert.pem',
    };
    const filesOf: Record<string, string> = { '/e2e/cert.pem': 'CERT' };
    const read = (path: string): string => {
      const value = filesOf[path];
      if (value === undefined) throw new Error(`No file ${path}`);
      return value;
    };
    const env = { MSM_E2E_PROJECT_DIR: '/e2e/p', MSM_E2E_CATALOGUE: '/e2e/c.json' };
    filesOf['/e2e/c.json'] = JSON.stringify(json);
    expect(readE2eCatalogue(env, read)?.templatesBaseUrl).toBeNull();
    filesOf['/e2e/c.json'] = JSON.stringify({
      ...json,
      templatesBaseUrl: 'https://plugin.test:4443/templates/',
    });
    expect(readE2eCatalogue(env, read)?.templatesBaseUrl).toBe(
      'https://plugin.test:4443/templates/',
    );
    for (const templatesBaseUrl of [
      'http://plugin.test/templates/',
      'https://example.com/templates/',
      'https://plugin.test:4443/templates',
    ]) {
      filesOf['/e2e/c.json'] = JSON.stringify({ ...json, templatesBaseUrl });
      expect(() => readE2eCatalogue(env, read)).toThrow(/templatesBaseUrl/);
    }

    expect(e2eOpenExternal({})).toBeNull();
    const open = e2eOpenExternal({ MSM_E2E_PROJECT_DIR: '/e2e/p', MSM_E2E_OUT_DIR: out });
    await open?.('https://github.com/x/issues/new?template=share-a-template.yml');
    await open?.('https://github.com/x/issues/new?title=Two');
    expect(await readFile(join(out, E2E_OPENED_LINKS), 'utf8')).toBe(
      'https://github.com/x/issues/new?template=share-a-template.yml\nhttps://github.com/x/issues/new?title=Two\n',
    );
  });
});
