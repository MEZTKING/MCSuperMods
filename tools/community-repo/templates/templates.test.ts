/**
 * The template catalogue's tools against fixture repositories (B1457). Nothing here uses the
 * network, and no key is committed: signing uses keys made at run time. The fixture templates
 * are made from code (`test/fixtures.ts`) with MCSuperMods' own stand-ins; `UPDATE_GOLDENS=1`
 * writes the fixture catalogue and its index again.
 */

import { cp, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  elementCounts,
  readTemplateIndex,
  TEMPLATE_CATALOGUE_KEYS,
  TEMPLATE_LIMITS,
  type TemplateCatalogueEntry,
  TemplateFormatError,
} from '@msm/core/template';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CATALOGUE_PUBLIC_KEY } from '../../../app/src/main/platform/plugin-catalogue-facts.ts';
import { verifyIndexSignature } from '../../../app/src/main/platform/plugin-packages.ts';
import { canonicalJson } from '../plugins/format.ts';
import { generateSigningKeys, PUBLIC_KEY_PATH, signIndex } from '../plugins/sign.ts';
import {
  checkTemplateChange,
  describeTemplate,
  hasTick,
  type ProjectCheck,
  type ProjectChecker,
  type TemplateCheckResult,
  TICK_SENTENCE,
} from './check.ts';
import { main } from './commands.ts';
import {
  licenceOf,
  readTemplateChecked,
  readTemplatePackage,
  SHARE_LABEL,
  sha256Hex,
  templateZipEntries,
} from './format.ts';
import {
  buildTemplateIndex,
  entryPath,
  packagePath,
  picturePath,
  planBedrockCount,
  readRepository,
  readTemplateCatalogue,
  TEMPLATE_CHECKED_PATH,
  TEMPLATE_INDEX_PATH,
  TEMPLATE_RECALLED_PATH,
  templateBedrockCounts,
  templateIndexBytes,
  templateIndexOf,
  versionKey,
  writeTemplateIndex,
} from './index.ts';
import {
  ATTACHMENT_LINK,
  attachmentHostAllowed,
  attachmentLink,
  FORM_IDS,
  FORM_LABELS,
  type IssueEvent,
  issueSections,
  pullRequestAuthor,
  readIssueEvent,
  runIntake,
} from './intake.ts';
import { checkTemplateCheckedFile, recheckTemplates, writeTemplateChecked } from './recheck.ts';
import {
  signTemplateRepository,
  TEMPLATE_SIGNATURE_PATH,
  verifyTemplateRepository,
} from './sign.ts';
import {
  chime,
  type FixtureTemplate,
  flatPicture,
  glowLamp,
  noisyPicture,
  packageOf,
  rubyBlock,
  zipOf,
} from './test/fixtures.ts';
import { readYaml, type Yaml } from './test/yaml.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..', '..');
const FIXTURES = join(HERE, 'test', 'fixtures');
const CATALOGUE = join(FIXTURES, 'catalogue');
const EVENT = join(FIXTURES, 'events', 'issue-opened.json');
const COMMUNITY = join(ROOT, 'community', 'templates');
const PLUGINS_COMMUNITY = join(ROOT, 'community', 'plugins');
const UPDATE = process.env.UPDATE_GOLDENS === '1';
const encoder = new TextEncoder();
const decoder = new TextDecoder();
const TICK_BODY = `- [x] ${TICK_SENTENCE}`;
const LINK = 'https://github.com/user-attachments/files/18000001/ann.glow-lamp-1.0.0.zip';
const NO_LINK = '_No response_';
/** A workflow expression as GitHub writes it. */
const expression = (inner: string): string => ['$', '{{ ', inner, ' }}'].join('');
const ISSUE_URL = 'https://github.com/MEZTKING/MCSuperMods-Community/issues/7';

const temps: string[] = [];
async function temp(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), 'msm-templates-test-'));
  temps.push(root);
  return root;
}
afterAll(async () => {
  for (const root of temps) await rm(root, { recursive: true, force: true });
});

/** A lowering that passes on every target the manifest names, counting its calls. */
function passing(): ProjectChecker & { calls: string[] } {
  const calls: string[] = [];
  const lower = async (pkg: Parameters<ProjectChecker>[0]): Promise<ProjectCheck> => {
    calls.push(`${pkg.manifest.id}@${pkg.manifest.version}`);
    return {
      targets: pkg.manifest.targets.map((target) => ({
        target,
        ok: true,
        errors: [],
        warnings: 0,
      })),
      unknownTargets: [],
      unknownKinds: [],
      pluginKinds: [],
      errors: [],
    };
  };
  return Object.assign(lower, { calls });
}

/** The files a template's version adds, and its entry. */
function versionFiles(
  template: FixtureTemplate,
  options: { owner: string; date: string; changelog: string; before?: TemplateCatalogueEntry },
): { files: Map<string, Uint8Array>; entry: TemplateCatalogueEntry } {
  const bytes = packageOf(template);
  const { version, picture, manifest } = describeTemplate(bytes, {
    changelog: options.changelog,
    date: options.date,
  });
  const entry: TemplateCatalogueEntry = {
    formatVersion: 1,
    id: manifest.id,
    title: manifest.title,
    description: manifest.description,
    category: manifest.category,
    author: manifest.author,
    owner: options.before?.owner ?? options.owner,
    versions: [...(options.before?.versions ?? []), version],
  };
  if (options.before?.talk !== undefined) entry.talk = options.before.talk;
  return {
    entry,
    files: new Map([
      [entryPath(manifest.id), encoder.encode(canonicalJson(entry))],
      [packagePath(manifest.id, manifest.version), bytes],
      [picturePath(manifest.id, manifest.version), picture],
    ]),
  };
}

/** The fixture catalogue's files, as a repository's. */
async function fixtureRepo(): Promise<Map<string, Uint8Array>> {
  return readRepository(CATALOGUE);
}

/** A repository with more files. */
function withFiles(
  base: ReadonlyMap<string, Uint8Array>,
  files: ReadonlyMap<string, Uint8Array>,
): Map<string, Uint8Array> {
  const out = new Map(base);
  for (const [path, bytes] of files) out.set(path, bytes);
  return out;
}

const codes = (result: TemplateCheckResult, severity?: string): string[] =>
  result.findings
    .filter((f) => severity === undefined || f.severity === severity)
    .map((f) => f.code);

// The index counts each version with Export for Bedrock's plan, whose first use loads the
// exporter and a version's Bedrock facts and tables (about 3 s here, then milliseconds a
// version); loaded once before the tests, so no test carries it (B1503).
beforeAll(async () => {
  await planBedrockCount(readTemplatePackage(packageOf(glowLamp())));
}, 30_000);

beforeAll(async () => {
  if (!UPDATE) return;
  const files = new Map<string, Uint8Array>();
  files.set(
    'plugins/maintainers.json',
    encoder.encode(canonicalJson({ formatVersion: 1, maintainers: ['maya'] })),
  );
  files.set(
    'plugins/index.json',
    await readFile(join(PLUGINS_COMMUNITY, 'plugins', 'index.json')).then((b) => new Uint8Array(b)),
  );
  const first = versionFiles(rubyBlock('1.0.0'), {
    owner: 'ann',
    date: '2026-12-01',
    changelog: 'First version.',
  });
  const second = versionFiles(rubyBlock('1.1.0'), {
    owner: 'ann',
    date: '2026-12-08',
    changelog: 'Four redstone make a block.',
    before: { ...first.entry, talk: 'https://github.com/MEZTKING/MCSuperMods-Community/issues/1' },
  });
  for (const [path, bytes] of [...first.files, ...second.files]) files.set(path, bytes);
  const bo = versionFiles(chime(), {
    owner: 'bo',
    date: '2026-12-05',
    changelog: 'First version.',
  });
  for (const [path, bytes] of bo.files) files.set(path, bytes);
  files.set(
    TEMPLATE_RECALLED_PATH,
    encoder.encode(
      canonicalJson({
        formatVersion: 1,
        recalled: [
          {
            date: '2026-12-09',
            id: 'ann.ruby-block',
            note: 'https://github.com/MEZTKING/MCSuperMods-Community/issues/2',
            reason: 'Its block dropped nothing when mined by hand.',
            version: '1.0.0',
          },
        ],
      }),
    ),
  );
  files.set(
    TEMPLATE_CHECKED_PATH,
    encoder.encode(
      canonicalJson({
        formatVersion: 1,
        checked: [
          { id: 'ann.ruby-block', msm: '9.9.0', version: '1.1.0', works: true },
          { id: 'bo.chime', msm: '9.9.0', version: '1.0.0', works: false },
        ],
      }),
    ),
  );
  await rm(CATALOGUE, { recursive: true, force: true });
  for (const [path, bytes] of files) {
    await mkdir(dirname(join(CATALOGUE, path)), { recursive: true });
    await writeFile(join(CATALOGUE, path), bytes);
  }
  await writeTemplateIndex(CATALOGUE);
}, 60_000);

// ---- The format ---------------------------------------------------------------------------------

describe('a package', () => {
  it('is read from its zip, and the fixture packages are what the fixtures make, byte for byte', async () => {
    const repo = await fixtureRepo();
    const bytes = repo.get(packagePath('ann.ruby-block', '1.1.0'));
    expect(bytes).toEqual(packageOf(rubyBlock('1.1.0')));
    const pkg = readTemplatePackage(bytes as Uint8Array);
    expect(pkg.manifest.id).toBe('ann.ruby-block');
    expect(pkg.manifest.elements).toEqual({
      'minecraft:model': 1,
      'minecraft:recipe': 1,
      'msm:block': 1,
    });
    expect(pkg.bundle.assets.map((asset) => `${asset.namespace}/${asset.path}`)).toEqual([
      '{{namespace}}/textures/block/{{name}}_block.png',
    ]);
  });

  it('is refused unread above 5 MB, and for more than 2,000 files or 16 MB unpacked', () => {
    expect(() => templateZipEntries(new Uint8Array(TEMPLATE_LIMITS.packageBytes + 1))).toThrow(
      /at most 5 MB/,
    );
    const many: Record<string, string> = {};
    for (let i = 0; i <= TEMPLATE_LIMITS.entries; i++) many[`assets/x/m${i}.json`] = '{}';
    expect(() => templateZipEntries(zipOf(many))).toThrow(/more than 2000 files/);
    const big: Record<string, Uint8Array> = {};
    for (let i = 0; i < 5; i++) big[`assets/x/big${i}.json`] = new Uint8Array(4 * 1024 * 1024);
    expect(() => templateZipEntries(zipOf(big))).toThrow(/16 MB unpacked/);
    expect(() => templateZipEntries(encoder.encode('not a zip at all'))).toThrow(
      TemplateFormatError,
    );
  });

  it('is refused for an entry outside template.json, elements/, assets/ and picture.png', () => {
    const entries = Object.fromEntries(
      templateZipEntries(packageOf(glowLamp())).map((entry) => [entry.path, entry.bytes]),
    );
    expect(() => readTemplatePackage(zipOf({ ...entries, 'run.bat': 'echo hi' }))).toThrow(
      'The file run.bat is not one a template may hold.',
    );
  });

  it('reads a form licence by its id or its short name', () => {
    expect(licenceOf('CC-BY-4.0')).toBe('CC-BY-4.0');
    expect(licenceOf(' cc by 4.0 ')).toBe('CC-BY-4.0');
    expect(licenceOf('CC0')).toBe('CC0-1.0');
    expect(licenceOf('mit')).toBe('MIT');
    expect(licenceOf('GPL-3.0')).toBeNull();
  });

  it('describe makes the version entry and the picture from the package alone', async () => {
    const bytes = packageOf(glowLamp());
    const root = await temp();
    await writeFile(join(root, 'lamp.msmtemplate'), bytes);
    const out: string[] = [];
    const write = process.stdout.write.bind(process.stdout);
    process.stdout.write = ((chunk: string) => {
      out.push(chunk);
      return true;
    }) as typeof process.stdout.write;
    try {
      expect(
        await main(
          [
            'describe',
            'lamp.msmtemplate',
            '--changelog',
            'First version.',
            '--date',
            '2026-12-17',
            '--picture',
            '1.0.0.png',
          ],
          { cwd: root },
        ),
      ).toBe(0);
    } finally {
      process.stdout.write = write;
    }
    const version = JSON.parse(out.join(''));
    expect(version).toMatchObject({
      file: 'ann.glow-lamp/1.0.0.msmtemplate',
      sha256: sha256Hex(bytes),
      size: bytes.byteLength,
      version: '1.0.0',
      licence: 'CC-BY-4.0',
      hasScripts: false,
    });
    const picture = new Uint8Array(await readFile(join(root, '1.0.0.png')));
    expect(sha256Hex(picture)).toBe(version.picture);
  });
});

// ---- The index ------------------------------------------------------------------------------------

describe('the index', () => {
  it('of the fixture catalogue is byte-stable and is the golden file', async () => {
    const files = await fixtureRepo();
    const first = templateIndexBytes((await templateIndexOf(files)).index);
    expect(
      templateIndexBytes((await templateIndexOf(new Map([...files].reverse()))).index),
    ).toEqual(first);
    expect(first).toEqual(files.get(TEMPLATE_INDEX_PATH));
    const index = JSON.parse(decoder.decode(first));
    expect(index.indexVersion).toBe(1);
    expect(index.templates.map((t: { id: string }) => t.id)).toEqual([
      'ann.ruby-block',
      'bo.chime',
    ]);
    expect(index.templates[0].versions.map((v: { version: string }) => v.version)).toEqual([
      '1.1.0',
      '1.0.0',
    ]);
    expect(index.templates[0].owner).toBeUndefined();
    expect(index.templates[0].talk).toBe(
      'https://github.com/MEZTKING/MCSuperMods-Community/issues/1',
    );
    expect(index.templates[0].versions[0].checked).toEqual({ msm: '9.9.0', works: true });
    expect(index.templates[0].versions[1].checked).toBeUndefined();
    expect(index.templates[1].versions[0].checked).toEqual({ msm: '9.9.0', works: false });
    // Each version counted on Bedrock by Export for Bedrock's plan (ADR 0163 D9).
    expect(
      index.templates.flatMap((t: { versions: { bedrock?: unknown }[] }) =>
        t.versions.map((v) => v.bedrock),
      ),
    ).toEqual([
      { leftOut: 0, total: 3 },
      { leftOut: 0, total: 2 },
      { leftOut: 0, total: 1 },
    ]);
    expect(index.recalled).toEqual([
      expect.objectContaining({ id: 'ann.ruby-block', version: '1.0.0' }),
    ]);
    expect(index.updated).toBe('2026-12-09');
  });

  it("is read back by the app's strict reader, which refuses a field it does not know", async () => {
    const text = decoder.decode((await fixtureRepo()).get(TEMPLATE_INDEX_PATH));
    const json = JSON.parse(text);
    expect(canonicalJson(readTemplateIndex(json))).toBe(text);
    const refused = (change: (value: typeof json) => void): void => {
      const copy = structuredClone(json);
      change(copy);
      expect(() => readTemplateIndex(copy)).toThrow(TemplateFormatError);
    };
    refused((value) => {
      value.more = 1;
    });
    refused((value) => {
      value.templates[0].owner = 'ann';
    });
    refused((value) => {
      value.templates[0].versions[0].checked.when = '2026-12-17';
    });
    refused((value) => {
      value.indexVersion = 2;
    });
  });

  it('refuses a listed version whose package is not the one its entry names', async () => {
    const files = await fixtureRepo();
    files.set(packagePath('bo.chime', '1.0.0'), packageOf(glowLamp()));
    expect(() => readTemplateCatalogue(files)).toThrow(/has the SHA-256/);
    files.delete(picturePath('ann.ruby-block', '1.1.0'));
    files.set(packagePath('bo.chime', '1.0.0'), packageOf(chime()));
    expect(() => readTemplateCatalogue(files)).toThrow(/1\.1\.0\.png is missing/);
  });

  it('leaves out a mark for a version or template no longer listed', async () => {
    const catalogue = readTemplateCatalogue(await fixtureRepo());
    const index = buildTemplateIndex({
      ...catalogue,
      checked: {
        formatVersion: 1,
        checked: [
          { id: 'ann.ruby-block', version: '0.9.0', msm: '9.9.0', works: false },
          { id: 'gone.away', version: '1.0.0', msm: '9.9.0', works: false },
        ],
      },
    });
    expect(index.templates.flatMap((t) => t.versions.map((v) => v.checked))).toEqual([
      undefined,
      undefined,
      undefined,
    ]);
  });

  it("counts a version's things left out on Bedrock with Export for Bedrock's plan", async () => {
    // A template for Java and Bedrock: its block and model both go, nothing is left out.
    const both = glowLamp();
    both.manifest = { ...both.manifest, editions: ['java', 'bedrock'] };
    expect(await planBedrockCount(readTemplatePackage(packageOf(both)))).toEqual({
      leftOut: 0,
      total: 2,
    });
    // A predicate has nothing on Bedrock: one of its three things is left out.
    const java = glowLamp();
    java.bundle = {
      ...java.bundle,
      elements: [
        ...java.bundle.elements,
        {
          id: '{{namespace}}:{{name}}_lit' as (typeof java.bundle.elements)[number]['id'],
          kind: 'minecraft:predicate',
          data: { condition: 'minecraft:random_chance', chance: 0.5 },
        },
      ],
    };
    java.manifest = { ...java.manifest, elements: elementCounts(java.bundle.elements) };
    expect(await planBedrockCount(readTemplatePackage(packageOf(java)))).toEqual({
      leftOut: 1,
      total: 3,
    });
    // No version it names makes Bedrock add-ons: no count.
    const unknown = glowLamp();
    unknown.manifest = { ...unknown.manifest, targets: ['mc-99.0'] };
    expect(await planBedrockCount(readTemplatePackage(packageOf(unknown)))).toBeNull();
  });

  it("writes the builder's count, never an entry's own, and none where the plan gave none", async () => {
    const files = await fixtureRepo();
    const catalogue = readTemplateCatalogue(files);
    const asked: string[] = [];
    const counts = await templateBedrockCounts(files, catalogue, async (pkg) => {
      asked.push(versionKey(pkg.manifest.id, pkg.manifest.version));
      if (pkg.manifest.id === 'bo.chime') throw new Error('The plan failed.');
      return pkg.manifest.version === '1.0.0' ? null : { leftOut: 2, total: 3 };
    });
    expect(asked.sort()).toEqual([
      'ann.ruby-block@1.0.0',
      'ann.ruby-block@1.1.0',
      'bo.chime@1.0.0',
    ]);
    expect([...counts]).toEqual([['ann.ruby-block@1.1.0', { leftOut: 2, total: 3 }]]);
    const entries = catalogue.entries.map((entry) => ({
      ...entry,
      versions: entry.versions.map((version) => ({
        ...version,
        bedrock: { leftOut: 0, total: version.version === '1.1.0' ? 3 : 2 },
      })),
    }));
    const index = buildTemplateIndex({ ...catalogue, entries, bedrock: counts });
    expect(index.indexVersion).toBe(1);
    expect(index.templates[0]?.versions.map((v) => v.bedrock)).toEqual([
      { leftOut: 2, total: 3 },
      undefined,
    ]);
    expect('bedrock' in (index.templates[0]?.versions[1] ?? {})).toBe(false);
    expect(index.templates[1]?.versions[0]?.bedrock).toBeUndefined();
    expect(readTemplateIndex(JSON.parse(JSON.stringify(index)))).toEqual(index);
  });

  it('is written, then up to date; a stale index is refused by --check', async () => {
    const root = await temp();
    await cp(CATALOGUE, root, { recursive: true });
    expect(await main(['index', '--repo', root, '--check'])).toBe(0);
    await writeFile(
      join(root, TEMPLATE_INDEX_PATH),
      '{"indexVersion":1,"recalled":[],"templates":[],"updated":null}\n',
    );
    expect(await main(['index', '--repo', root, '--check'])).toBe(1);
    expect((await writeTemplateIndex(root)).upToDate).toBe(false);
    expect(await main(['index', '--repo', root, '--check'])).toBe(0);
  });

  it('the empty index for the community repository is the index of no templates', async () => {
    const empty = new Uint8Array(await readFile(join(COMMUNITY, 'templates', 'index.json')));
    expect(empty).toEqual(
      templateIndexBytes(
        buildTemplateIndex({ entries: [], recalled: { formatVersion: 1, recalled: [] } }),
      ),
    );
    const root = await temp();
    await cp(COMMUNITY, root, { recursive: true });
    expect((await writeTemplateIndex(root, { check: true })).upToDate).toBe(true);
    expect(checkTemplateCheckedFile(await readRepository(root, 'templates'))).toEqual([]);
  });

  it('the community repository gets JSON schemas with the same fields as the readers', async () => {
    const read = async (name: string) =>
      JSON.parse(await readFile(join(COMMUNITY, 'templates', name), 'utf8'));
    const entry = await read('template-entry.schema.json');
    const index = await read('index.schema.json');
    const keys = (schema: { properties: Record<string, unknown> }) =>
      Object.keys(schema.properties).sort();
    expect(keys(entry)).toEqual([...TEMPLATE_CATALOGUE_KEYS.entry].sort());
    expect(keys(entry.$defs.version)).toEqual([...TEMPLATE_CATALOGUE_KEYS.version].sort());
    expect(keys(entry.$defs.checked)).toEqual([...TEMPLATE_CATALOGUE_KEYS.checked].sort());
    expect(keys(entry.$defs.bedrock)).toEqual([...TEMPLATE_CATALOGUE_KEYS.bedrock].sort());
    expect(index.$defs.bedrock).toEqual(entry.$defs.bedrock);
    expect(keys(index)).toEqual([...TEMPLATE_CATALOGUE_KEYS.index].sort());
    expect(keys(index.$defs.template)).toEqual([...TEMPLATE_CATALOGUE_KEYS.indexEntry].sort());
    expect(keys(index.$defs.recalled)).toEqual([...TEMPLATE_CATALOGUE_KEYS.recall].sort());
    expect(index.$defs.version).toEqual(entry.$defs.version);
    expect(entry.$defs.version.required).not.toContain('checked');
    expect(entry.$defs.version.required).not.toContain('bedrock');
  });
});

// ---- Signing --------------------------------------------------------------------------------------

describe('signing', () => {
  it("signs the templates' index with the plugins' key file, so that main verifies it", async () => {
    const root = await temp();
    await cp(CATALOGUE, root, { recursive: true });
    const keys = generateSigningKeys();
    await mkdir(join(root, 'plugins'), { recursive: true });
    await writeFile(join(root, PUBLIC_KEY_PATH), `${keys.publicKey}\n`);
    expect((await verifyTemplateRepository(root)).problems.join(' ')).toMatch(/not signed/);
    const signature = await signTemplateRepository(root, keys.privateKey);
    expect(signature).toHaveLength(88);
    expect(await readFile(join(root, TEMPLATE_SIGNATURE_PATH), 'utf8')).toBe(signature);
    expect(await verifyTemplateRepository(root)).toEqual({ ok: true, problems: [] });
    const index = new Uint8Array(await readFile(join(root, TEMPLATE_INDEX_PATH)));
    expect(verifyIndexSignature(index, signature, Buffer.from(keys.publicKey, 'base64'))).toBe(
      true,
    );
    // Another key's signature, and an index changed after signing, are refused.
    await writeFile(
      join(root, TEMPLATE_SIGNATURE_PATH),
      signIndex(index, generateSigningKeys().privateKey),
    );
    expect((await verifyTemplateRepository(root)).problems.join(' ')).toMatch(
      /not a good signature/,
    );
    await writeFile(join(root, TEMPLATE_SIGNATURE_PATH), signature);
    await writeFile(
      join(root, TEMPLATE_INDEX_PATH),
      decoder.decode(index).replace('Chime', 'Chimes'),
    );
    const verdict = await verifyTemplateRepository(root);
    expect(verdict.problems.join(' ')).toMatch(/not what the catalogue's files give/);
    expect(verdict.problems.join(' ')).toMatch(/not a good signature/);
  });

  it('refuses to sign with a key that is not the published one, or an out-of-date index', async () => {
    const root = await temp();
    await cp(CATALOGUE, root, { recursive: true });
    const keys = generateSigningKeys();
    await mkdir(join(root, 'plugins'), { recursive: true });
    await writeFile(join(root, PUBLIC_KEY_PATH), keys.publicKey);
    await expect(signTemplateRepository(root, generateSigningKeys().privateKey)).rejects.toThrow(
      /not the one whose public key/,
    );
    await writeFile(join(root, TEMPLATE_INDEX_PATH), '{}\n');
    await expect(signTemplateRepository(root, keys.privateKey)).rejects.toThrow(/out of date/);
  });
});

// ---- The check --------------------------------------------------------------------------------------

describe('the check', () => {
  const lampHead = async (template = glowLamp(), owner = 'ann') => {
    const base = await fixtureRepo();
    const { files } = versionFiles(template, {
      owner,
      date: '2026-12-17',
      changelog: 'First version.',
    });
    return { base, head: withFiles(base, files) };
  };

  it('a later template from a known maker, without scripts, goes in by itself (lowered for real)', async () => {
    const { base, head } = await lampHead();
    const result = await checkTemplateChange({ base, head, author: 'ann', body: TICK_BODY });
    expect(result.findings.filter((f) => f.severity !== 'note')).toEqual([]);
    expect(result.verdict).toBe('auto');
    const project = result.templates[0]?.versions[0]?.project;
    expect(project?.targets.map((t) => [t.target, t.ok])).toEqual([
      ['mc-26.3', true],
      ['mc-26.4', true],
    ]);
    expect(result.summary).toContain('Goes in by itself');
    expect(result.summary).toContain('**Works on:** Java; checked on mc-26.3, mc-26.4');
    // The merge job reads the files only and reaches the same verdict.
    const filesOnly = await checkTemplateChange({
      base,
      head,
      author: 'ann',
      body: TICK_BODY,
      filesOnly: true,
    });
    expect(filesOnly.verdict).toBe('auto');
    expect(filesOnly.projectChecked).toBe(false);
  }, 60_000);

  it('a first template from a new maker waits for a maintainer', async () => {
    const lamp = glowLamp();
    lamp.manifest = { ...lamp.manifest, id: 'cy.glow-lamp', author: 'Cy' };
    const { base, head } = await lampHead(lamp, 'cy');
    const result = await checkTemplateChange({
      base,
      head,
      author: 'cy',
      body: TICK_BODY,
      lower: passing(),
    });
    expect(result.verdict).toBe('review');
    expect(codes(result, 'review')).toEqual(['template.new-maker']);
  });

  it('a template with scripts waits for a maintainer, even from a known maker', async () => {
    const base = await fixtureRepo();
    const two = chime();
    two.manifest = { ...two.manifest, id: 'bo.chime-two' };
    const { files } = versionFiles(two, {
      owner: 'bo',
      date: '2026-12-17',
      changelog: 'First version.',
    });
    const result = await checkTemplateChange({
      base,
      head: withFiles(base, files),
      author: 'bo',
      body: TICK_BODY,
      lower: passing(),
    });
    expect(result.verdict).toBe('review');
    expect(codes(result, 'review')).toEqual(['template.has-scripts']);
    expect(result.summary).toContain('- Has scripts');
  });

  it('a package above 1 MB waits for a maintainer, even from a known maker', async () => {
    const lamp = glowLamp();
    lamp.bundle = {
      ...lamp.bundle,
      assets: [
        {
          ...(lamp.bundle.assets[0] as (typeof lamp.bundle.assets)[number]),
          bytes: noisyPicture(1_200_000),
        },
      ],
    };
    const { base, head } = await lampHead(lamp);
    const result = await checkTemplateChange({
      base,
      head,
      author: 'ann',
      body: TICK_BODY,
      lower: passing(),
    });
    expect(result.verdict).toBe('review');
    expect(codes(result, 'review')).toEqual(['template.large']);
    expect(result.findings[0]?.message).toMatch(
      /^The template is 1\.\d MB, more than 1 MB; a maintainer looks/,
    );
  });

  it('refuses a template that does not lower, with the words of the error (lowered for real)', async () => {
    const lamp = glowLamp();
    (lamp.bundle.elements[0]?.data as Record<string, unknown>).sound_type = 42;
    const { base, head } = await lampHead(lamp);
    const result = await checkTemplateChange({ base, head, author: 'ann', body: TICK_BODY });
    expect(result.verdict).toBe('refused');
    const failed = result.findings.filter((f) => f.code === 'template.check-failed');
    expect(
      failed.some((f) =>
        f.message.startsWith('On mc-26.3: community_check:sample_lamp: No union member matched'),
      ),
    ).toBe(true);
    expect(result.summary).toContain('On mc-26.4: ');
  }, 60_000);

  it('refuses a new version without the maker’s tick', async () => {
    const { base, head } = await lampHead();
    for (const body of [null, '', `- [ ] ${TICK_SENTENCE}`]) {
      const result = await checkTemplateChange({
        base,
        head,
        author: 'ann',
        body,
        lower: passing(),
      });
      expect(codes(result, 'error')).toEqual(['template.no-tick']);
      expect(result.findings[0]?.message).toBe(
        `The maker has not ticked "${TICK_SENTENCE}". A template may hold only pictures and sounds its maker made.`,
      );
    }
    expect(hasTick(`- [X] The pictures and sounds are my own, not Minecraft’s`)).toBe(true);
  });

  it('refuses a listed version changed, the index by hand, and a file beside the entry', async () => {
    const base = await fixtureRepo();
    const head = new Map(base);
    const entry = JSON.parse(decoder.decode(base.get(entryPath('bo.chime'))));
    entry.versions[0].changelog = 'Rewritten.';
    head.set(entryPath('bo.chime'), encoder.encode(canonicalJson(entry)));
    head.set(TEMPLATE_INDEX_PATH, encoder.encode('{}'));
    head.set('templates/bo.chime/notes.txt', encoder.encode('hello'));
    const result = await checkTemplateChange({
      base,
      head,
      author: 'bo',
      body: TICK_BODY,
      lower: passing(),
    });
    expect(result.verdict).toBe('refused');
    expect(codes(result, 'error').sort()).toEqual([
      'template.file-not-allowed',
      'template.index-by-hand',
      'template.version-changed',
    ]);
  });

  it('refuses another account changing a template, or taking its maker’s id', async () => {
    const base = await fixtureRepo();
    const { entry } = versionFiles(rubyBlock('1.1.0'), {
      owner: 'ann',
      date: '2026-12-08',
      changelog: 'x',
    });
    const changed = await checkTemplateChange({
      base,
      head: withFiles(
        base,
        new Map([
          [
            entryPath('ann.ruby-block'),
            encoder.encode(canonicalJson({ ...entry, title: 'Mine now' })),
          ],
        ]),
      ),
      author: 'mallory',
      body: TICK_BODY,
      lower: passing(),
    });
    expect(codes(changed, 'error')).toContain('template.not-owner');
    const squat = glowLamp();
    const { files } = versionFiles(squat, {
      owner: 'mallory',
      date: '2026-12-17',
      changelog: 'First version.',
    });
    const taken = await checkTemplateChange({
      base,
      head: withFiles(base, files),
      author: 'mallory',
      body: TICK_BODY,
      lower: passing(),
    });
    expect(codes(taken, 'error')).toEqual(['template.id-taken']);
    expect(taken.findings[0]?.message).toBe(
      'Ids starting ann. belong to ann, who listed ann.ruby-block first; choose an id of your own.',
    );
  });

  it('refuses an entry that is not what its template says, and a picture that is not its own', async () => {
    const base = await fixtureRepo();
    const { files, entry } = versionFiles(glowLamp(), {
      owner: 'ann',
      date: '2026-12-17',
      changelog: 'First version.',
    });
    // Another picture beside the entry, named by its own hash: the files agree, the package not.
    const other = flatPicture(1, 2, 3, 8);
    const wrong = {
      ...entry,
      title: 'Lamp',
      versions: [{ ...entry.versions[0], hasScripts: true, picture: sha256Hex(other) }],
    };
    files.set(entryPath('ann.glow-lamp'), encoder.encode(canonicalJson(wrong)));
    files.set(picturePath('ann.glow-lamp', '1.0.0'), other);
    const result = await checkTemplateChange({
      base,
      head: withFiles(base, files),
      author: 'ann',
      body: TICK_BODY,
      lower: passing(),
    });
    expect(result.findings.filter((f) => f.severity === 'error').map((f) => f.message)).toEqual([
      "The entry's hasScripts is not what template.json says.",
      "The entry's title is not what the newest version's template.json says.",
      'The picture.png inside the template is not ann.glow-lamp/1.0.0.png.',
    ]);
  });

  it('refuses an entry that writes its own Bedrock count, which only the index writes', async () => {
    const base = await fixtureRepo();
    const { files, entry } = versionFiles(glowLamp(), {
      owner: 'ann',
      date: '2026-12-17',
      changelog: 'First version.',
    });
    const counted = {
      ...entry,
      versions: [{ ...entry.versions[0], bedrock: { leftOut: 0, total: 2 } }],
    };
    files.set(entryPath('ann.glow-lamp'), encoder.encode(canonicalJson(counted)));
    const result = await checkTemplateChange({
      base,
      head: withFiles(base, files),
      author: 'ann',
      body: TICK_BODY,
      lower: passing(),
    });
    expect(result.findings.filter((f) => f.severity === 'error').map((f) => f.message)).toEqual([
      `"bedrock" is written by the catalogue's index only; leave it out of template-entry.json.`,
    ]);
  });

  it('refuses a template that needs a plugin the catalogue does not list, or a kind nobody adds', async () => {
    const lamp = glowLamp();
    lamp.manifest = { ...lamp.manifest, plugins: { 'demo.glow': '^1.0.0' } };
    const { base, head } = await lampHead(lamp);
    const result = await checkTemplateChange({
      base,
      head,
      author: 'ann',
      body: TICK_BODY,
      lower: passing(),
    });
    expect(codes(result, 'error')).toEqual(['template.plugin-unlisted']);
    const listed = await readFile(
      join(ROOT, 'tools/community-repo/plugins/test/fixtures/catalogue/plugins/index.json'),
    );
    const ok = await checkTemplateChange({
      base,
      head: withFiles(head, new Map([['plugins/index.json', new Uint8Array(listed)]])),
      author: 'ann',
      body: TICK_BODY,
      lower: passing(),
    });
    expect(codes(ok, 'error')).toEqual([]);
    const unknown = glowLamp();
    unknown.bundle.elements.push({
      id: '{{namespace}}:{{name}}_thing' as never,
      kind: 'demo:thing',
      data: {},
    });
    unknown.manifest = {
      ...unknown.manifest,
      elements: { ...unknown.manifest.elements, 'demo:thing': 1 },
    };
    const second = await lampHead(unknown);
    const refused = await checkTemplateChange({ ...second, author: 'ann', body: TICK_BODY });
    expect(codes(refused, 'error')).toEqual(['template.kind-unknown']);
  }, 60_000);

  it('lets only a maintainer recall a version', async () => {
    const base = await fixtureRepo();
    const recalled = encoder.encode(
      canonicalJson({
        formatVersion: 1,
        recalled: [
          {
            date: '2026-12-17',
            id: 'bo.chime',
            reason: 'It says the wrong thing.',
            version: '1.0.0',
          },
        ],
      }),
    );
    const head = withFiles(base, new Map([[TEMPLATE_RECALLED_PATH, recalled]]));
    const bo = await checkTemplateChange({
      base,
      head,
      author: 'bo',
      body: null,
      lower: passing(),
    });
    expect(codes(bo, 'error')).toEqual(['template.maintainers-only']);
    const maya = await checkTemplateChange({
      base,
      head,
      author: 'maya',
      body: null,
      lower: passing(),
    });
    expect(maya.verdict).toBe('review');
  });
});

// ---- The intake ------------------------------------------------------------------------------------

describe('the intake', () => {
  const event = async (body?: (text: string) => string, user = 'ann'): Promise<IssueEvent> => {
    const json = JSON.parse(await readFile(EVENT, 'utf8'));
    if (body !== undefined) json.issue.body = body(json.issue.body);
    json.issue.user.login = user;
    return readIssueEvent(json);
  };
  const FINAL =
    'https://objects.githubusercontent.com/github-production-repository-file/1/ann.glow-lamp-1.0.0.zip';

  it('reads the documented issue event and the form’s answers', async () => {
    const issue = await event();
    expect(issue.issue.labels.map((l) => l.name)).toEqual([SHARE_LABEL]);
    const sections = issueSections(issue.issue.body);
    expect(sections.get(FORM_LABELS.licence)).toBe('CC-BY-4.0');
    expect(sections.get(FORM_LABELS.changes)).toBe('');
    expect(attachmentLink(issue.issue.body)).toEqual({ url: LINK });
    expect(ATTACHMENT_LINK.test(LINK)).toBe(true);
  });

  it('turns an issue from a known maker into an auto pull request: its branch, files and words', async () => {
    const result = await runIntake({
      event: await event(),
      base: await fixtureRepo(),
      package: packageOf(glowLamp()),
      finalUrl: FINAL,
      lower: passing(),
    });
    expect(result.verdict).toBe('auto');
    expect(result.branch).toBe('template/ann.glow-lamp-1.0.0');
    expect([...result.files.keys()].sort()).toEqual([
      'templates/ann.glow-lamp/1.0.0.msmtemplate',
      'templates/ann.glow-lamp/1.0.0.png',
      'templates/ann.glow-lamp/template-entry.json',
    ]);
    const entry = JSON.parse(decoder.decode(result.files.get(entryPath('ann.glow-lamp'))));
    expect(entry).toMatchObject({ owner: 'ann', talk: ISSUE_URL, title: 'Glow lamp' });
    expect(entry.versions[0]).toMatchObject({ changelog: 'First version.', date: '2026-12-17' });
    expect(result.comment.split('\n')[0]).toBe(
      '**Thank you: your template goes in by itself** once its check is green. Get more shows it within a day.',
    );
    // The pull request carries the tick and the maker for the merge job.
    expect(hasTick(result.pullRequestBody ?? '')).toBe(true);
    expect(
      pullRequestAuthor({ user: { login: 'github-actions[bot]' }, body: result.pullRequestBody })
        .author,
    ).toBe('ann');
    expect(result.pullRequestBody).toContain('Closes #7.');
  });

  it('a first template from a new maker opens a pull request for a maintainer', async () => {
    const lamp = glowLamp();
    lamp.manifest = { ...lamp.manifest, id: 'cy.glow-lamp', author: 'Cy' };
    const result = await runIntake({
      event: await event(undefined, 'cy'),
      base: await fixtureRepo(),
      package: packageOf(lamp),
      finalUrl: FINAL,
      lower: passing(),
    });
    expect(result.verdict).toBe('review');
    expect(result.comment).toContain(
      '**Thank you: your template waits for a maintainer.** The checks found nothing wrong; a maintainer looks at it because:\n\n- cy.glow-lamp is the first template from cy; a maintainer looks at it.',
    );
    expect(result.files.size).toBe(3);
  });

  it('refuses, with words for the issue, a template that does not lower', async () => {
    const result = await runIntake({
      event: await event(),
      base: await fixtureRepo(),
      package: packageOf(glowLamp()),
      finalUrl: FINAL,
      lower: async (pkg) => ({
        ...(await passing()(pkg)),
        errors: [
          'The element {{namespace}}:x: "id" becomes community_check:x, which another of its things has.',
        ],
      }),
    });
    expect(result.verdict).toBe('refused');
    expect(result.files.size).toBe(0);
    expect(result.branch).toBeUndefined();
    expect(result.comment).toContain(
      '**MCSuperMods could not take this template.**\n\n- The element',
    );
  });

  it('refuses an issue without the link, with a link to another site, or with two files', async () => {
    const base = await fixtureRepo();
    const words = async (body: (text: string) => string): Promise<string> =>
      (await runIntake({ event: await event(body), base, package: null, finalUrl: null })).comment;
    expect(await words((text) => text.replace(/\[ann[^\n]*\)/, NO_LINK))).toContain(
      'The issue has no file under "The template file". Drag the file MCSuperMods just saved into the form and press Submit.',
    );
    expect(
      await words((text) => text.replace(LINK, 'https://evil.example.org/files/1/ann.zip')),
    ).toContain(
      'must be a .zip attached to this issue on GitHub (dragged into the form), not a link to another site.',
    );
    expect(
      await words((text) =>
        text.replace(`(${LINK})`, `(${LINK}) and [b.zip](${LINK.replace('18000001', '18000002')})`),
      ),
    ).toContain(
      'There is more than one file under "The template file"; share one template at a time.',
    );
    // A link elsewhere in the issue is never read.
    expect(
      attachmentLink(`### In one sentence\n\n${LINK}\n\n### The template file\n\n_No response_`),
    ).toEqual({
      refusal: expect.stringContaining('has no file under'),
    });
  });

  it('refuses a download that failed or ended off GitHub, and a licence that differs from the file', async () => {
    const base = await fixtureRepo();
    const pkg = packageOf(glowLamp());
    const failed = await runIntake({ event: await event(), base, package: null, finalUrl: null });
    expect(failed.comment).toContain(
      `The file at ${LINK} could not be downloaded, or is larger than 5 MB.`,
    );
    const moved = await runIntake({
      event: await event(),
      base,
      package: pkg,
      finalUrl: 'https://evil.example.org/x.zip',
    });
    expect(moved.comment).toContain('which is not where GitHub keeps attached files.');
    expect(attachmentHostAllowed(FINAL)).toBe(true);
    expect(attachmentHostAllowed('http://objects.githubusercontent.com/x.zip')).toBe(false);
    const licence = await runIntake({
      event: await event((text) => text.replace('CC-BY-4.0', 'MIT')),
      base,
      package: pkg,
      finalUrl: FINAL,
      lower: passing(),
    });
    expect(licence.verdict).toBe('refused');
    expect(licence.comment).toContain(
      "The licence on the form is MIT, but the template file says CC-BY-4.0. The template file's licence is the one that counts",
    );
    const words = await runIntake({
      event: await event((text) => text.replace('CC-BY-4.0', 'CC BY 4.0')),
      base,
      package: pkg,
      finalUrl: FINAL,
      lower: passing(),
    });
    expect(words.verdict).toBe('auto');
  });

  it('refuses an issue without the form’s label, and keeps a pull request’s maker honest', async () => {
    const issue = await event();
    issue.issue.labels = [];
    expect(
      (await runIntake({ event: issue, base: await fixtureRepo(), package: null, finalUrl: null }))
        .comment,
    ).toContain('This issue was not made with the form "Share a template".');
    expect(
      pullRequestAuthor({ user: { login: 'bo' }, body: '<!-- msm-template-author: ann -->' })
        .author,
    ).toBe('bo');
    expect(() =>
      pullRequestAuthor({ user: { login: 'github-actions[bot]' }, body: 'no marker' }),
    ).toThrow(/names no maker/);
  });
});

// ---- The re-check and recalls ------------------------------------------------------------------

describe('the re-check', () => {
  it('marks each template’s newest version not recalled, once, and the file is checked before it is committed', async () => {
    const root = await temp();
    await cp(CATALOGUE, root, { recursive: true });
    const lower = passing();
    const failing: ProjectChecker = async (pkg) =>
      pkg.manifest.id === 'bo.chime'
        ? { ...(await lower(pkg)), errors: ['It no longer lowers.'] }
        : lower(pkg);
    const { checked, results } = await recheckTemplates({
      files: await readRepository(root, 'templates'),
      msm: '9.9.1',
      lower: failing,
    });
    expect(checked.checked).toEqual([
      { id: 'ann.ruby-block', msm: '9.9.1', version: '1.1.0', works: true },
      { id: 'bo.chime', msm: '9.9.1', version: '1.0.0', works: false },
    ]);
    expect(results[1]?.problems).toEqual(['It no longer lowers.']);
    expect(await writeTemplateChecked(root, checked)).toBe(true);
    expect(await writeTemplateChecked(root, checked)).toBe(false);
    expect(checkTemplateCheckedFile(await readRepository(root, 'templates'))).toEqual([]);
    await writeFile(
      join(root, TEMPLATE_CHECKED_PATH),
      canonicalJson({
        formatVersion: 1,
        checked: [{ id: 'gone.away', msm: '9.9.1', version: '1.0.0', works: true }],
      }),
    );
    expect(checkTemplateCheckedFile(await readRepository(root, 'templates'))).toEqual([
      'templates/checked.json marks gone.away 1.0.0, which is not listed.',
    ]);
    expect(() => readTemplateChecked({ formatVersion: 1, checked: [], extra: true })).toThrow(
      /extra/,
    );
    // A version that is not one (an unexpanded workflow value) is a wrong command line.
    expect(
      await main(['recheck', '--repo', root, '--msm', expression('needs.recheck.outputs.msm')]),
    ).toBe(2);
  });

  it('recalls a version with the recall command, and refuses one that is not listed', async () => {
    const root = await temp();
    await cp(CATALOGUE, root, { recursive: true });
    const args = [
      'recall',
      '--repo',
      root,
      '--id',
      'bo.chime',
      '--version',
      '1.0.0',
      '--reason',
      'It says the wrong thing.',
      '--date',
      '2026-12-17',
    ];
    expect(await main(args)).toBe(0);
    const recalled = JSON.parse(await readFile(join(root, TEMPLATE_RECALLED_PATH), 'utf8'));
    expect(recalled.recalled.map((line: { id: string }) => line.id)).toEqual([
      'ann.ruby-block',
      'bo.chime',
    ]);
    expect(await main(args)).toBe(1);
    expect(
      await main([
        'recall',
        '--repo',
        root,
        '--id',
        'bo.chime',
        '--version',
        '2.0.0',
        '--reason',
        'x',
      ]),
    ).toBe(1);
    expect(await main(['index', '--repo', root])).toBe(0);
    const index = JSON.parse(await readFile(join(root, TEMPLATE_INDEX_PATH), 'utf8'));
    expect(index.recalled).toHaveLength(2);
    expect(await main(['recall', '--repo', root])).toBe(2);
  });
});

// ---- The community repository's files and workflows ----------------------------------------------

async function list(dir: string, prefix = ''): Promise<string[]> {
  const out: string[] = [];
  for (const item of await readdir(dir, { withFileTypes: true })) {
    const path = `${prefix}${item.name}`;
    if (item.isDirectory()) out.push(...(await list(join(dir, item.name), `${path}/`)));
    else out.push(path);
  }
  return out.sort();
}

type Workflow = {
  on: Record<string, Yaml>;
  permissions?: Record<string, string>;
  concurrency?: { group: string; 'cancel-in-progress': boolean };
  jobs: Record<
    string,
    {
      permissions?: Record<string, string>;
      concurrency?: { group: string };
      env?: Record<string, string>;
      steps: {
        name?: string;
        uses?: string;
        run?: string;
        env?: Record<string, string>;
        with?: Record<string, string>;
      }[];
    }
  >;
};

async function workflow(dir: string, name: string): Promise<Workflow> {
  return readYaml(
    await readFile(join(dir, '.github', 'workflows', name), 'utf8'),
  ) as unknown as Workflow;
}

/** Splits a shell command into words, expanding `$VAR`, `${VAR}` and `$(...)` from the maps. */
function shellWords(
  command: string,
  env: Record<string, string>,
  subs: Record<string, string>,
): string[] {
  const words: string[] = [];
  let word: string | null = null;
  let quote: '"' | "'" | null = null;
  const push = (text: string): void => {
    word = (word ?? '') + text;
  };
  for (let i = 0; i < command.length; i++) {
    const c = command[i] as string;
    if (quote === "'") {
      if (c === "'") quote = null;
      else push(c);
      continue;
    }
    if (c === '$') {
      if (command[i + 1] === '(') {
        const end = command.indexOf(')', i);
        const inner = command.slice(i + 2, end);
        if (!(inner in subs)) throw new Error(`No value for $(${inner}).`);
        push(subs[inner] as string);
        i = end;
        continue;
      }
      const name = /^\{?([A-Z_][A-Z0-9_]*)\}?/.exec(command.slice(i + 1));
      if (name === null) throw new Error(`Cannot read ${command.slice(i)}.`);
      if (!((name[1] as string) in env)) throw new Error(`No value for $${name[1]}.`);
      push(env[name[1] as string] as string);
      i += name[0].length;
      continue;
    }
    if (quote === '"') {
      if (c === '"') quote = null;
      else push(c);
      continue;
    }
    if (c === '"' || c === "'") {
      quote = c;
      push('');
    } else if (c === ' ' || c === '\n') {
      if (word !== null) words.push(word);
      word = null;
    } else push(c);
  }
  if (word !== null) words.push(word);
  return words;
}

/** Every call of the templates' tools in a workflow's run steps, as words after `cli.ts`. */
function toolCalls(
  flow: Workflow,
  env: Record<string, string>,
  subs: Record<string, string>,
): { job: string; args: string[] }[] {
  const out: { job: string; args: string[] }[] = [];
  for (const [job, body] of Object.entries(flow.jobs)) {
    for (const step of body.steps) {
      if (step.run === undefined) continue;
      const text = step.run.replace(/\\\n\s*/g, ' ');
      for (const match of text.matchAll(
        /node msm\/tools\/community-repo\/templates\/cli\.ts ([^\n|;]*)/g,
      )) {
        out.push({
          job,
          args: shellWords(
            (match[1] as string).trim(),
            { ...(body.env ?? {}), ...(step.env ?? {}), ...env },
            subs,
          ),
        });
      }
    }
  }
  return out;
}

describe('the community repository files', () => {
  it('hold the issue form, the workflows, the template, the guide and the empty catalogue', async () => {
    expect(await list(COMMUNITY)).toEqual([
      '.github/ISSUE_TEMPLATE/share-a-template.yml',
      '.github/PULL_REQUEST_TEMPLATE/template.md',
      '.github/workflows/template-intake.yml',
      '.github/workflows/templates-check.yml',
      '.github/workflows/templates-index.yml',
      '.github/workflows/templates-merge.yml',
      'CONTRIBUTING-templates.md',
      'templates/checked.json',
      'templates/index.json',
      'templates/index.schema.json',
      'templates/recalled.json',
      'templates/template-entry.schema.json',
    ]);
    const catalogue = readTemplateCatalogue(await readRepository(COMMUNITY));
    expect(catalogue.entries).toEqual([]);
    expect(catalogue.recalled.recalled).toEqual([]);
    expect(catalogue.checked.checked).toEqual([]);
    const codeowners = await readFile(join(PLUGINS_COMMUNITY, '.github', 'CODEOWNERS'), 'utf8');
    expect(codeowners).toContain('/templates/recalled.json @MEZTKING');
  });

  it('the issue form uploads one .zip and its ids and labels are the ones the intake reads', async () => {
    const form = readYaml(
      await readFile(join(COMMUNITY, '.github', 'ISSUE_TEMPLATE', 'share-a-template.yml'), 'utf8'),
    ) as {
      name: string;
      labels: string[];
      body: {
        type: string;
        id?: string;
        attributes: { label?: string; options?: { label: string; required: boolean }[] };
        validations?: Record<string, Yaml>;
      }[];
    };
    expect(form.name).toBe('Share a template');
    expect(form.labels).toEqual([SHARE_LABEL]);
    const fields = Object.fromEntries(
      form.body.filter((f) => f.id !== undefined).map((f) => [f.id, f]),
    );
    for (const key of Object.keys(FORM_IDS) as (keyof typeof FORM_IDS)[]) {
      expect(fields[FORM_IDS[key]]?.attributes.label).toBe(FORM_LABELS[key]);
    }
    expect(fields[FORM_IDS.upload]).toMatchObject({
      type: 'upload',
      validations: { required: true, accept: '.zip' },
    });
    // Only text fields fill from the address: the sentence and the licence are inputs.
    expect(fields[FORM_IDS.description]?.type).toBe('input');
    expect(fields[FORM_IDS.licence]?.type).toBe('input');
    expect(fields[FORM_IDS.own]?.attributes.options).toEqual([
      { label: TICK_SENTENCE, required: true },
    ]);
    expect(form.body[0]?.type).toBe('markdown');
    expect(JSON.stringify(form.body[0])).toContain(
      'Drag the file MCSuperMods just saved into the form and press Submit.',
    );
  });

  it('only the two index workflows read the secret, in their Sign step; none uses pull_request_target', async () => {
    const readers: string[] = [];
    for (const dir of [COMMUNITY, PLUGINS_COMMUNITY]) {
      for (const name of await readdir(join(dir, '.github', 'workflows'))) {
        const text = await readFile(join(dir, '.github', 'workflows', name), 'utf8');
        expect(text, name).not.toContain('pull_request_target');
        expect(readYaml(text), name).toBeTruthy();
        if (!text.includes('secrets.')) continue;
        readers.push(name);
        const flow = readYaml(text) as unknown as Workflow;
        const steps = Object.values(flow.jobs).flatMap((job) => job.steps);
        const holders = steps.filter((step) => JSON.stringify(step).includes('secrets.'));
        expect(
          holders.map((step) => step.name),
          name,
        ).toEqual(['Sign it']);
        expect(Object.keys(flow.on).sort(), name).toEqual([
          'push',
          'schedule',
          'workflow_dispatch',
        ]);
      }
    }
    expect(readers.sort()).toEqual(['plugins-index.yml', 'templates-index.yml']);
  });

  it("each workflow asks for the permissions ADR 0161 D6 names, and the index joins the plugins' group", async () => {
    const check = await workflow(COMMUNITY, 'templates-check.yml');
    expect(check.permissions).toEqual({ contents: 'read' });
    expect(Object.keys(check.on).sort()).toEqual(['pull_request', 'workflow_dispatch']);
    const merge = await workflow(COMMUNITY, 'templates-merge.yml');
    expect(merge.permissions).toEqual({
      actions: 'write',
      contents: 'write',
      issues: 'write',
      'pull-requests': 'write',
    });
    expect(merge.on).toEqual({
      workflow_run: { workflows: ['Template check'], types: ['completed'] },
    });
    const index = await workflow(COMMUNITY, 'templates-index.yml');
    expect(index.permissions).toEqual({ contents: 'write' });
    expect(index.concurrency).toEqual({ group: 'catalogue-index', 'cancel-in-progress': false });
    const steps = index.jobs.index?.steps ?? [];
    expect(steps[0]?.with?.ref).toBe(
      expression("github.event.repository.default_branch || 'main'"),
    );
    expect(JSON.stringify(steps)).not.toMatch(/git pull|--rebase|--force|push -f/);
    const intake = await workflow(COMMUNITY, 'template-intake.yml');
    expect(intake.on).toEqual({ issues: { types: ['opened', 'edited'] } });
    expect(intake.permissions).toEqual({ contents: 'read' });
    expect(intake.jobs.check?.permissions).toEqual({ contents: 'read' });
    for (const step of intake.jobs.check?.steps ?? []) {
      if (step.uses?.startsWith('actions/checkout'))
        expect(step.with?.['persist-credentials']).toBe(false);
    }
    expect(intake.jobs.answer?.permissions).toEqual({
      actions: 'write',
      contents: 'write',
      issues: 'write',
      'pull-requests': 'write',
    });
    // The job that writes runs no MCSuperMods tool and nothing from the issue.
    expect(JSON.stringify(intake.jobs.answer)).not.toMatch(/cli\.ts|pnpm|node /);
    expect(JSON.stringify(intake.jobs.answer)).toContain('templates-check.yml/dispatches');
    const recheck = await workflow(PLUGINS_COMMUNITY, 'plugins-recheck.yml');
    expect(recheck.jobs.templates?.permissions).toEqual({ contents: 'read' });
    expect(JSON.stringify(recheck.jobs.commit)).toContain('templates-index.yml/dispatches');
  });

  it("runs every call of the templates' tools in the workflows on the fixtures", async () => {
    const work = await temp();
    const keys = generateSigningKeys();
    const output = join(work, 'github-output');
    const eventPath = join(work, 'event.json');
    await writeFile(eventPath, await readFile(EVENT));
    await cp(CATALOGUE, join(work, 'base'), { recursive: true });
    await cp(CATALOGUE, join(work, 'community'), { recursive: true });
    await writeFile(join(work, 'community', PUBLIC_KEY_PATH), keys.publicKey);
    const { files } = versionFiles(glowLamp(), {
      owner: 'ann',
      date: '2026-12-17',
      changelog: 'First version.',
    });
    await cp(CATALOGUE, join(work, 'head'), { recursive: true });
    for (const [path, bytes] of files) {
      await mkdir(dirname(join(work, 'head', path)), { recursive: true });
      await writeFile(join(work, 'head', path), bytes);
    }
    await writeFile(
      join(work, 'pr.json'),
      JSON.stringify({ user: { login: 'ann' }, body: TICK_BODY }),
    );
    await writeFile(join(work, 'template.zip'), packageOf(glowLamp()));
    const env = {
      GITHUB_OUTPUT: output,
      GITHUB_EVENT_PATH: eventPath,
      MSM: '9.9.0',
      MSM_CATALOGUE_SIGNING_KEY: keys.privateKey,
    };
    const subs = {
      'cat final-url.txt 2>/dev/null':
        'https://objects.githubusercontent.com/x/ann.glow-lamp-1.0.0.zip',
    };
    const lower = passing();
    const ran: string[] = [];
    const run = async (flow: Workflow, name: string) => {
      for (const call of toolCalls(flow, env, subs)) {
        process.env.MSM_CATALOGUE_SIGNING_KEY = keys.privateKey;
        const code = await main(call.args, { cwd: work, lower });
        delete process.env.MSM_CATALOGUE_SIGNING_KEY;
        ran.push(`${name} ${call.job}: ${call.args[0]} ${code}`);
      }
    };
    await run(await workflow(COMMUNITY, 'templates-check.yml'), 'check');
    await run(await workflow(COMMUNITY, 'templates-merge.yml'), 'merge');
    await run(await workflow(COMMUNITY, 'templates-index.yml'), 'index');
    await run(await workflow(COMMUNITY, 'template-intake.yml'), 'intake');
    await run(await workflow(PLUGINS_COMMUNITY, 'plugins-recheck.yml'), 'recheck');
    expect(ran).toEqual([
      'check check: check 0',
      'merge decide: check 0',
      'index index: index 0',
      'index index: sign 0',
      'index index: verify 0',
      'intake check: intake-link 0',
      'intake check: intake 0',
      'recheck templates: recheck 0',
      'recheck commit: checked 0',
    ]);
    const outputs = await readFile(output, 'utf8');
    expect(outputs).toContain('verdict=auto\n');
    expect(outputs).toContain(`url=${LINK}\n`);
    expect(outputs).toContain('branch=template/ann.glow-lamp-1.0.0\n');
    expect(await list(join(work, 'out'))).toEqual([
      'comment.md',
      'files/templates/ann.glow-lamp/1.0.0.msmtemplate',
      'files/templates/ann.glow-lamp/1.0.0.png',
      'files/templates/ann.glow-lamp/template-entry.json',
      'pr.md',
    ]);
  }, 60_000);
});

// ---- The key ---------------------------------------------------------------------------------------

describe('the key', () => {
  /** Every file under a folder, skipping node_modules. */
  async function walk(dir: string): Promise<string[]> {
    const out: string[] = [];
    let items: import('node:fs').Dirent[];
    try {
      items = await readdir(dir, { withFileTypes: true });
    } catch {
      return out;
    }
    for (const item of items) {
      if (item.name === 'node_modules') continue;
      const path = join(dir, item.name);
      if (item.isDirectory()) out.push(...(await walk(path)));
      else out.push(path);
    }
    return out;
  }

  const rawOfPem = (pem: string): string => {
    const der = Buffer.from(pem.replace(/-----[A-Z ]+-----/g, '').replace(/\s+/g, ''), 'base64');
    return der.subarray(12).toString('base64');
  };

  it('every committed test key is listed in test-keys.json with the files that hold it', async () => {
    const list = JSON.parse(
      await readFile(join(ROOT, 'tools', 'community-repo', 'test-keys.json'), 'utf8'),
    ) as {
      formatVersion: 1;
      keys: { publicKey: string; files: string[]; name: string; note: string }[];
    };
    expect(list.formatVersion).toBe(1);
    const listed = new Map<string, string>();
    for (const key of list.keys) {
      expect(Buffer.from(key.publicKey, 'base64').byteLength, key.name).toBe(32);
      expect(key.note).toMatch(/test|throwaway/i);
      for (const file of key.files) {
        const text = await readFile(join(ROOT, file), 'utf8');
        const holds = text.includes('BEGIN PUBLIC KEY')
          ? rawOfPem(text) === key.publicKey
          : text.includes(
              key.publicKey.replace(/=+$/, '').replaceAll('+', '-').replaceAll('/', '_'),
            ) || text.includes(key.publicKey);
        expect(holds, file).toBe(true);
        listed.set(file, key.publicKey);
      }
    }
    const roots = [
      'app/test/fixtures',
      'app/e2e/assets',
      'tools/community-repo',
      'docs/reference/spikes',
    ];
    for (const root of roots) {
      for (const file of await walk(join(ROOT, root))) {
        const path = relative(ROOT, file).split(sep).join('/');
        if (!/\.(pem|pub|json|txt|key)$/.test(path)) continue;
        if (path.includes('/test/fixtures/catalogue/') && !path.endsWith('.pem')) continue;
        const text = await readFile(file, 'utf8');
        if (!text.includes('BEGIN PUBLIC KEY')) continue;
        expect(listed.has(path), `${path} holds a public key not in test-keys.json`).toBe(true);
      }
    }
  });

  it('no catalogue-key.pub is under community/ while the app ships no key, and it is the same key once it does', async () => {
    const pubs = (await walk(join(ROOT, 'community'))).filter((file) =>
      file.endsWith('catalogue-key.pub'),
    );
    if (CATALOGUE_PUBLIC_KEY === '') {
      expect(pubs).toEqual([]);
    } else {
      expect(pubs.map((file) => relative(ROOT, file).split(sep).join('/'))).toEqual([
        'community/plugins/plugins/catalogue-key.pub',
      ]);
      expect((await readFile(pubs[0] as string, 'utf8')).trim()).toBe(CATALOGUE_PUBLIC_KEY);
    }
  });
});
