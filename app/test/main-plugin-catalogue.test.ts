/**
 * The plugin catalogue in main (ADR 0137 D8, D9; B858) against a local HTTPS server standing
 * in for the community repository: a fixture Ed25519 key pair signs the index, the test's own
 * resolver lets `plugin.test` reach the server on 127.0.0.1 as if it were a public address, and
 * the certificate in `fixtures/plugin-broker/` is a test-only one for that name. Nothing reaches
 * the internet.
 */

import { generateKeyPairSync, sign } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { createServer, type Server } from 'node:https';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { zipSync } from 'fflate';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  CATALOGUE_DIR,
  CATALOGUE_WORDS,
  checkIndex,
  createPluginCatalogue,
  doesNotWorkWords,
  type PluginCatalogueDeps,
} from '../src/main/platform/plugin-catalogue';
import {
  CATALOGUE_PUBLIC_KEY,
  cataloguePublicKey,
} from '../src/main/platform/plugin-catalogue-facts';
import { PLUGIN_LOCK_FILE } from '../src/main/platform/plugin-lock';
import { sha256Hex } from '../src/main/platform/plugin-packages';
import { createPluginsService, PLUGINS_DIR, PREVIOUS_DIR } from '../src/main/platform/plugins';
import type { CatalogueIndex, CatalogueVersion } from '../src/shared/platform';

const key = readFileSync(new URL('./fixtures/plugin-broker/key.pem', import.meta.url));
const cert = readFileSync(new URL('./fixtures/plugin-broker/cert.pem', import.meta.url));

// --- The fixture key pair -----------------------------------------------------------------------

const pair = generateKeyPairSync('ed25519');
/** The raw 32 bytes of the public key (the last 32 of its SPKI form). */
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
/** What the server answers, by path. */
const files = new Map<string, Uint8Array>();
/** The paths asked for, in order. */
const asked: string[] = [];
let online = true;

beforeAll(async () => {
  server = createServer({ key, cert }, (request, response) => {
    const path = new URL(request.url ?? '/', 'https://x').pathname;
    asked.push(path);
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

const base = () => `https://plugin.test:${port}/plugins/`;

let home: string;
beforeEach(async () => {
  home = await mkdtemp(join(tmpdir(), 'msm-plugin-catalogue-'));
  files.clear();
  asked.length = 0;
  online = true;
});
afterEach(async () => {
  await rm(home, { recursive: true, force: true });
});

const text = (value: string) => new TextEncoder().encode(value);

// --- Packages and the index ---------------------------------------------------------------------

/** A package of `demo.glow` at `version` asking for `permissions`. */
function packageOf(version: string, permissions: unknown[] = ['storage']): Uint8Array {
  return zipSync({
    'msm-plugin.json': text(
      JSON.stringify({
        manifestVersion: 2,
        id: 'demo.glow',
        name: 'Glow counter',
        version,
        apiVersion: '^1.31.0',
        main: 'main.js',
        schemas: [],
        capabilities: ['elementKinds'],
        permissions,
      }),
    ),
    'main.js': text(`defineMsmPlugin({ version: ${JSON.stringify(version)} });`),
  });
}

/** A listed version of a package served at `/packages/<file>`. */
function listed(
  version: string,
  bytes: Uint8Array,
  overrides: Partial<CatalogueVersion> = {},
): CatalogueVersion {
  const path = `/packages/demo.glow-${version}.msmplugin`;
  files.set(path, bytes);
  return {
    version,
    url: `https://plugin.test:${port}${path}`,
    sha256: sha256Hex(bytes),
    size: bytes.byteLength,
    api: '^1.31.0',
    permissions: ['storage'],
    capabilities: ['elementKinds'],
    experimental: [],
    livePreview: true,
    changelog: `Version ${version}.`,
    date: '2026-12-01',
    ...overrides,
  };
}

function indexOf(
  versions: CatalogueVersion[],
  extra: Partial<CatalogueIndex> = {},
): CatalogueIndex {
  return {
    indexVersion: 1,
    plugins: [
      {
        id: 'demo.glow',
        name: 'Glow counter',
        sentence: 'Remembers how many times you made something glow.',
        author: 'Ann',
        source: 'https://github.com/ann/demo.glow',
        licence: 'MIT',
        pictures: ['demo.glow/pictures/card.png'],
        versions,
      },
    ],
    recalled: [],
    updated: '2026-12-01',
    ...extra,
  };
}

/** Publishes an index, signed by the fixture key unless `signature` is given. */
function publish(index: CatalogueIndex | string, signature?: string): Uint8Array {
  const bytes = text(typeof index === 'string' ? index : `${JSON.stringify(index, null, 2)}\n`);
  files.set('/plugins/index.json', bytes);
  files.set('/plugins/index.json.sig', text(`${signature ?? signed(bytes)}\n`));
  return bytes;
}

// --- The services -------------------------------------------------------------------------------

function services(extra: Partial<PluginCatalogueDeps> = {}) {
  let clock = new Date('2026-12-03T10:00:00Z');
  const plugins = createPluginsService({
    msmHome: home,
    openPath: async () => '',
    recalls: () => catalogue.recalls(),
  });
  const catalogue = createPluginCatalogue({
    msmHome: home,
    publicKey,
    installer: () => plugins,
    indexUrl: `${base()}index.json`,
    signatureUrl: `${base()}index.json.sig`,
    baseUrl: base(),
    hosts: ['plugin.test'],
    resolve: async (hostname) => {
      if (!online) {
        const error = new Error(`getaddrinfo ENOTFOUND ${hostname}`) as NodeJS.ErrnoException;
        error.code = 'ENOTFOUND';
        throw error;
      }
      return [{ address: '127.0.0.1', family: 4 }];
    },
    isForbiddenAddress: (_address, hostname) => hostname !== 'plugin.test',
    ca: cert,
    now: () => clock,
    ...extra,
  });
  return {
    plugins,
    catalogue,
    later(hours: number) {
      clock = new Date(clock.getTime() + hours * 3_600_000);
    },
  };
}

/** Stages a listed version and installs it (the user's click). */
async function add(
  catalogue: ReturnType<typeof services>['catalogue'],
  plugins: ReturnType<typeof services>['plugins'],
  version: string,
) {
  const staged = await catalogue.stage('demo.glow', version);
  if (!staged.ok) throw new Error(staged.message);
  const result = await plugins.install(staged.staged.stageId);
  if (!result.ok) throw new Error(result.message);
  return staged.staged;
}

const lockOf = async () => JSON.parse(await readFile(join(home, PLUGIN_LOCK_FILE), 'utf8'));

// --- The tests ----------------------------------------------------------------------------------

describe('the facts', () => {
  it('ships no key until the user makes one (HANDOFF 36), and reads a real one', () => {
    expect(cataloguePublicKey(CATALOGUE_PUBLIC_KEY)).toBeNull();
    expect(cataloguePublicKey(Buffer.from(publicKey).toString('base64'))).toEqual(publicKey);
    expect(cataloguePublicKey('abc')).toBeNull();
  });
});

describe('reading the index', () => {
  it('says the catalogue is not open yet without a key, and asks nothing', async () => {
    publish(indexOf([listed('1.0.0', packageOf('1.0.0'))]));
    const { catalogue } = services({ publicKey: null });
    const view = await catalogue.view('open');
    expect(view).toMatchObject({ open: false, state: 'not-open', index: null });
    expect(view.message).toBe(CATALOGUE_WORDS.notOpen);
    expect(asked).toEqual([]);
    await expect(catalogue.stage('demo.glow', '1.0.0')).resolves.toMatchObject({ ok: false });
  });

  it('reads, checks and keeps a signed index', async () => {
    publish(indexOf([listed('1.0.0', packageOf('1.0.0'))]));
    const { catalogue } = services();
    const view = await catalogue.view('open');
    expect(view).toMatchObject({ open: true, state: 'ok', message: null });
    expect(view.index?.plugins[0]?.id).toBe('demo.glow');
    expect(asked).toEqual(['/plugins/index.json', '/plugins/index.json.sig']);
    await stat(join(home, CATALOGUE_DIR, 'index.json'));
    // A new start reads the kept one, checked again, without asking.
    asked.length = 0;
    const again = await services().catalogue.view('never');
    expect(again).toMatchObject({ state: 'ok' });
    expect(again.index?.plugins).toHaveLength(1);
    expect(asked).toEqual([]);
  });

  it('asks nothing with refresh "never", even when a read is due (B1453: search)', async () => {
    publish(indexOf([listed('1.0.0', packageOf('1.0.0'))]));
    const { catalogue } = services();
    const view = await catalogue.view('never');
    expect(view).toMatchObject({ open: true, state: 'not-checked', index: null });
    expect(asked).toEqual([]);
  });

  it('never uses a tampered index: "being updated" over the one it had (B1456, D-m), refused with none', async () => {
    const good = indexOf([listed('1.0.0', packageOf('1.0.0'))]);
    // The same signature over changed bytes: one plugin's package swapped for another.
    const signature = signed(text(`${JSON.stringify(good, null, 2)}\n`));
    const tampered = indexOf([
      listed('1.0.0', packageOf('1.0.0'), { url: `https://plugin.test:${port}/evil.msmplugin` }),
    ]);
    publish(tampered, signature);
    const { catalogue, later } = services();
    const fresh = await catalogue.view('open');
    expect(fresh).toMatchObject({
      state: 'refused',
      message: CATALOGUE_WORDS.refused,
      index: null,
    });

    publish(good);
    later(1);
    expect((await catalogue.view('open')).state).toBe('ok');
    publish(tampered, signature);
    later(1);
    const view = await catalogue.view('open');
    // A signature that does not match may be the host's cache between two versions (ADR 0161
    // D1 as found): the kept index is shown and the fresh one is not used.
    expect(view.state).toBe('updating');
    expect(view.message).toBe(CATALOGUE_WORDS.updating);
    expect(view.index?.plugins[0]?.versions[0]?.url).not.toContain('evil');
  });

  it('refuses an index signed by another key, an unknown version, an unsigned one and an older one', async () => {
    const empty: CatalogueIndex = { indexVersion: 1, plugins: [], recalled: [], updated: null };
    const bytes = text(JSON.stringify(empty));
    expect(checkIndex(bytes, signed(bytes), publicKey)).toMatchObject({ ok: true });
    expect(checkIndex(bytes, signed(bytes), otherKey)).toEqual({ ok: false, reason: 'signature' });
    expect(checkIndex(bytes, '', publicKey)).toEqual({ ok: false, reason: 'signature' });
    const v2 = text(JSON.stringify({ ...empty, indexVersion: 2 }));
    expect(checkIndex(v2, signed(v2), publicKey)).toEqual({ ok: false, reason: 'version' });
    const extra = text(JSON.stringify({ ...empty, surprise: true }));
    expect(checkIndex(extra, signed(extra), publicKey)).toEqual({ ok: false, reason: 'shape' });

    publish(indexOf([listed('1.0.0', packageOf('1.0.0'))], { updated: '2026-12-02' }));
    const { catalogue, later } = services();
    expect((await catalogue.view('open')).state).toBe('ok');
    publish({ ...empty, updated: '2026-11-01' });
    later(1);
    const view = await catalogue.view('open');
    expect(view).toMatchObject({ state: 'refused', message: CATALOGUE_WORDS.older });
    expect(view.index?.plugins).toHaveLength(1);
  });

  it('reads the B857 fixture index the catalogue tool writes', () => {
    const bytes = readFileSync(
      new URL(
        '../../tools/community-repo/plugins/test/fixtures/catalogue/plugins/index.json',
        import.meta.url,
      ),
    );
    const check = checkIndex(new Uint8Array(bytes), signed(new Uint8Array(bytes)), publicKey);
    expect(check.ok).toBe(true);
  });

  it('looks by itself at most once a day, and only while its switch is on', async () => {
    publish(indexOf([listed('1.0.0', packageOf('1.0.0'))]));
    const { catalogue, later } = services();
    expect((await catalogue.view('auto')).state).toBe('ok');
    expect(asked).toHaveLength(2);
    later(23);
    await catalogue.view('auto');
    expect(asked).toHaveLength(2);
    later(2);
    await catalogue.view('auto');
    expect(asked).toHaveLength(4);
    await catalogue.setLookForUpdates(false);
    later(48);
    const view = await catalogue.view('auto');
    expect(view.lookForUpdates).toBe(false);
    expect(asked).toHaveLength(4);
    // Opening Get more still reads it.
    await catalogue.view('open');
    expect(asked).toHaveLength(6);
  });

  it('says "You are offline" in Get more, and Yours still works', async () => {
    const plugins0 = services();
    publish(indexOf([listed('1.0.0', packageOf('1.0.0'))]));
    await plugins0.catalogue.view('open');
    await add(plugins0.catalogue, plugins0.plugins, '1.0.0');
    online = false;
    const { catalogue, plugins, later } = services();
    later(1);
    const view = await catalogue.view('open');
    expect(view.state).toBe('offline');
    expect(view.message).toMatch(/^You are offline\./);
    const state = await plugins.state();
    expect(state.plugins[0]).toMatchObject({ id: 'demo.glow', status: 'on' });
    expect((await plugins.read('demo.glow')).main).toContain('1.0.0');
    await expect(catalogue.stage('demo.glow', '1.0.0')).resolves.toMatchObject({
      ok: false,
      message: CATALOGUE_WORDS.offline,
    });
  });

  it('serves a listed picture as a PNG and nothing else', async () => {
    const png = new Uint8Array([
      0x89,
      0x50,
      0x4e,
      0x47,
      0x0d,
      0x0a,
      0x1a,
      0x0a,
      ...new Array(30).fill(1),
    ]);
    files.set('/plugins/demo.glow/pictures/card.png', png);
    publish(indexOf([listed('1.0.0', packageOf('1.0.0'))]));
    const { catalogue } = services();
    await catalogue.view('open');
    expect(await catalogue.picture('demo.glow', 'demo.glow/pictures/card.png')).toBe(
      Buffer.from(png).toString('base64'),
    );
    expect(await catalogue.picture('demo.glow', 'demo.glow/pictures/other.png')).toBeNull();
    expect(await catalogue.picture('bo.tidy', 'demo.glow/pictures/card.png')).toBeNull();
  });
});

describe('adding and updating from the catalogue', () => {
  it('stages a listed version as checked, and installs it only on the click', async () => {
    publish(indexOf([listed('1.0.0', packageOf('1.0.0'))]));
    const { catalogue, plugins } = services();
    await catalogue.view('open');
    const staged = await catalogue.stage('demo.glow', '1.0.0');
    expect(staged).toMatchObject({ ok: true, staged: { source: 'catalogue' } });
    await expect(stat(join(home, PLUGINS_DIR, 'demo.glow'))).rejects.toThrow();
    if (!staged.ok) return;
    await plugins.install(staged.staged.stageId);
    const lock = await lockOf();
    expect(lock.plugins['demo.glow']).toMatchObject({
      source: 'catalogue',
      sourceUrl: `https://plugin.test:${port}/packages/demo.glow-1.0.0.msmplugin`,
      version: '1.0.0',
    });
  });

  it('refuses a package whose hash is not the one the catalogue checked', async () => {
    const real = packageOf('1.0.0');
    const version = listed('1.0.0', real);
    // Someone swaps the file behind the listed URL.
    const swapped = packageOf('6.6.6', ['project:read', 'project:write']);
    files.set('/packages/demo.glow-1.0.0.msmplugin', swapped);
    publish(indexOf([{ ...version, size: swapped.byteLength }]));
    const { catalogue, plugins } = services();
    await catalogue.view('open');
    await expect(catalogue.stage('demo.glow', '1.0.0')).resolves.toMatchObject({
      ok: false,
      code: 'plugin.package-invalid',
      message: CATALOGUE_WORDS.wrongFile,
    });
    expect((await plugins.state()).plugins).toEqual([]);
    await expect(stat(join(home, PLUGINS_DIR, 'demo.glow'))).rejects.toThrow();
  });

  it('refuses a package of another size before reading it', async () => {
    const real = packageOf('1.0.0');
    const version = listed('1.0.0', real);
    publish(indexOf([{ ...version, size: real.byteLength + 1 }]));
    const { catalogue, plugins } = services();
    await catalogue.view('open');
    await expect(catalogue.stage('demo.glow', '1.0.0')).resolves.toMatchObject({
      ok: false,
      message: CATALOGUE_WORDS.wrongFile,
    });
    expect((await plugins.state()).plugins).toEqual([]);
  });

  it('does not offer a version that needs a newer MCSuperMods', async () => {
    publish(indexOf([listed('2.0.0', packageOf('2.0.0'), { api: '^9.0.0' })]));
    const { catalogue } = services();
    await catalogue.view('open');
    await expect(catalogue.stage('demo.glow', '2.0.0')).resolves.toMatchObject({
      ok: false,
      code: 'plugin.api-incompatible',
      message: CATALOGUE_WORDS.needsNewer,
    });
  });

  it("does not offer a version the catalogue's re-check marked, and offers one marked as working (B1455)", async () => {
    publish(
      indexOf([
        listed('1.1.0', packageOf('1.1.0'), { checked: { msm: '9.9.0', works: false } }),
        listed('1.0.0', packageOf('1.0.0'), { checked: { msm: '9.9.0', works: true } }),
      ]),
    );
    const { catalogue } = services();
    expect((await catalogue.view('open')).state).toBe('ok');
    await expect(catalogue.stage('demo.glow', '1.1.0')).resolves.toMatchObject({
      ok: false,
      message: 'Does not work with MCSuperMods 9.9.0 yet.',
    });
    expect(asked).not.toContain('/packages/demo.glow-1.1.0.msmplugin');
    await expect(catalogue.stage('demo.glow', '1.0.0')).resolves.toMatchObject({ ok: true });
    // Get more's card says the same words (plugins-recheck-mark.test.tsx pins its copy).
    expect(doesNotWorkWords('9.9.0')).toBe('Does not work with MCSuperMods 9.9.0 yet.');
  });

  it("reads the re-check's mark and still refuses a field it does not know (B1455)", () => {
    const check = (index: unknown) => {
      const bytes = text(JSON.stringify(index));
      return checkIndex(bytes, signed(bytes), publicKey);
    };
    const marked = indexOf([
      listed('1.0.0', packageOf('1.0.0'), { checked: { msm: '9.9.0', works: false } }),
    ]);
    const answer = check(marked);
    expect(answer.ok && answer.index.plugins[0]?.versions[0]?.checked).toEqual({
      msm: '9.9.0',
      works: false,
    });
    const first = (index: CatalogueIndex) =>
      index.plugins[0]?.versions[0] as unknown as Record<string, unknown>;
    const extra = structuredClone(marked);
    (first(extra).checked as Record<string, unknown>).when = '2026-12-17';
    expect(check(extra)).toEqual({ ok: false, reason: 'shape' });
    const unknown = structuredClone(marked);
    first(unknown).note = 'x';
    expect(check(unknown)).toEqual({ ok: false, reason: 'shape' });
    const notSemver = structuredClone(marked);
    first(notSemver).checked = { msm: 'soon', works: false };
    expect(check(notSemver)).toEqual({ ok: false, reason: 'shape' });
    expect(check({ ...marked, more: 1 })).toEqual({ ok: false, reason: 'shape' });
  });

  it('keeps an update that asks for more uninstalled until the user agrees', async () => {
    const v1 = listed('1.0.0', packageOf('1.0.0'));
    publish(indexOf([v1]));
    const { catalogue, plugins, later } = services();
    await catalogue.view('open');
    await add(catalogue, plugins, '1.0.0');
    const more = ['storage', { code: 'network', hosts: ['api.example.com'] }];
    const v11 = listed('1.1.0', packageOf('1.1.0', more), {
      permissions: more as CatalogueVersion['permissions'],
      date: '2026-12-02',
    });
    publish(indexOf([v11, v1], { updated: '2026-12-02' }));
    later(25);
    await catalogue.view('auto');
    const staged = await catalogue.stage('demo.glow', '1.1.0');
    expect(staged.ok).toBe(true);
    if (!staged.ok) return;
    expect(staged.staged.replaces).toEqual({ version: '1.0.0', granted: ['storage'] });
    expect(staged.staged.newPermissions).toEqual([{ code: 'network', hosts: ['api.example.com'] }]);
    // Not agreed yet: the version before is what is installed and what runs.
    expect((await lockOf()).plugins['demo.glow'].version).toBe('1.0.0');
    expect((await plugins.read('demo.glow')).main).toContain('1.0.0');
    expect((await plugins.read('demo.glow')).granted).toEqual(['storage']);
    // "Not now": still the version before.
    await plugins.discardStaged(staged.staged.stageId);
    await expect(plugins.install(staged.staged.stageId)).resolves.toMatchObject({ ok: false });
    expect((await lockOf()).plugins['demo.glow'].version).toBe('1.0.0');
    // Agreed: installed, with the new permission granted.
    const again = await catalogue.stage('demo.glow', '1.1.0');
    if (!again.ok) throw new Error(again.message);
    await plugins.install(again.staged.stageId);
    expect((await plugins.read('demo.glow')).granted).toEqual(more);
  });

  it('goes back to the version before: its files and its lock entry', async () => {
    const v1 = listed('1.0.0', packageOf('1.0.0'));
    publish(indexOf([v1]));
    const { catalogue, plugins, later } = services();
    await catalogue.view('open');
    await add(catalogue, plugins, '1.0.0');
    const lockBefore = (await lockOf()).plugins['demo.glow'];
    const v11 = listed('1.1.0', packageOf('1.1.0'), { date: '2026-12-02' });
    publish(indexOf([v11, v1], { updated: '2026-12-02' }));
    later(1);
    await catalogue.view('open');
    await add(catalogue, plugins, '1.1.0');
    expect((await plugins.state()).plugins[0]).toMatchObject({ previousVersion: '1.0.0' });
    expect((await plugins.read('demo.glow')).main).toContain('1.1.0');

    await expect(plugins.restorePrevious('demo.glow')).resolves.toMatchObject({
      ok: true,
      version: '1.0.0',
    });
    expect((await plugins.read('demo.glow')).main).toContain('1.0.0');
    const main = await readFile(join(home, PLUGINS_DIR, 'demo.glow', 'main.js'), 'utf8');
    expect(main).toContain('"1.0.0"');
    const entry = (await lockOf()).plugins['demo.glow'];
    expect(entry).toMatchObject({
      version: '1.0.0',
      packageSha256: lockBefore.packageSha256,
      source: 'catalogue',
      sourceUrl: lockBefore.sourceUrl,
      permissions: lockBefore.permissions,
    });
    expect(Object.keys(entry.files).sort()).toEqual(Object.keys(lockBefore.files).sort());
    expect(entry.previous.version).toBe('1.1.0');
    await stat(join(home, PLUGINS_DIR, PREVIOUS_DIR, 'demo.glow', 'main.js'));
    expect((await plugins.state()).plugins[0]).toMatchObject({
      status: 'on',
      previousVersion: '1.1.0',
    });
  });
});

describe('recall', () => {
  it('turns a recalled version off at the next check, with its reason, and removes nothing', async () => {
    const v1 = listed('1.0.0', packageOf('1.0.0'));
    publish(indexOf([v1]));
    const { catalogue, plugins, later } = services();
    await catalogue.view('open');
    await add(catalogue, plugins, '1.0.0');
    expect((await plugins.state()).plugins[0]?.status).toBe('on');

    const note = 'https://github.com/MEZTKING/MCSuperMods-Community/issues/1';
    publish(
      indexOf([v1], {
        recalled: [
          {
            id: 'demo.glow',
            version: '1.0.0',
            reason: 'It counted twice.',
            date: '2026-12-02',
            note,
          },
        ],
        updated: '2026-12-02',
      }),
    );
    // Until the next check, nothing changes.
    expect((await plugins.state()).plugins[0]?.status).toBe('on');
    later(25);
    await catalogue.view('auto');
    const state = await plugins.state();
    expect(state.plugins[0]).toMatchObject({
      id: 'demo.glow',
      status: 'recalled',
      recall: { reason: 'It counted twice.', note, date: '2026-12-02' },
    });
    expect(state.plugins[0]?.problems[0]?.code).toBe('plugin.recalled');
    // It does not start, and nothing of it was removed.
    const [entry] = await plugins.list();
    expect(entry?.manifest).toBeNull();
    await expect(plugins.read('demo.glow')).rejects.toThrow(/^plugin\.recalled: /);
    await stat(join(home, PLUGINS_DIR, 'demo.glow', 'main.js'));
    expect((await lockOf()).plugins['demo.glow'].version).toBe('1.0.0');
    // Not offered again either.
    await expect(catalogue.stage('demo.glow', '1.0.0')).resolves.toMatchObject({
      ok: false,
      code: 'plugin.recalled',
    });
  });
});

describe('a link', () => {
  it('downloads an https: package and stages it as not checked', async () => {
    files.set('/elsewhere/glow.msmplugin', packageOf('1.0.0'));
    const { catalogue, plugins } = services({ publicKey: null });
    const staged = await catalogue.stageLink(
      `https://plugin.test:${port}/elsewhere/glow.msmplugin`,
    );
    expect(staged).toMatchObject({
      ok: true,
      staged: { source: 'link', fileName: 'glow.msmplugin' },
    });
    if (!staged.ok) return;
    await plugins.install(staged.staged.stageId);
    expect((await lockOf()).plugins['demo.glow']).toMatchObject({ source: 'link' });
  });

  it('refuses what is not https:, an address literal and a private address', async () => {
    const { catalogue } = services();
    await expect(catalogue.stageLink('http://plugin.test/a.msmplugin')).resolves.toMatchObject({
      ok: false,
      message: 'Only https: addresses can be used.',
    });
    await expect(catalogue.stageLink(`https://127.0.0.1:${port}/a`)).resolves.toMatchObject({
      ok: false,
    });
    await expect(
      catalogue.stageLink(`https://other.test:${port}/elsewhere/glow.msmplugin`),
    ).resolves.toMatchObject({ ok: false, message: expect.stringMatching(/inside this computer/) });
  });
});
