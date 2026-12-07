/**
 * Dev mode in main (ADR 0137 D11, B859): a folder outside the plugins folder loaded, listed,
 * read and switched like an installed plugin, but never in the lock file; its permissions asked
 * once each; its watch folding a burst of events into one notice; Remove forgetting it without
 * touching its files.
 */

import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  importedApiNames,
  joinPermissions,
  PLUGIN_DEV_FILE,
  type PluginsWithDev,
  type WatchDirectory,
  withinAsked,
  withPluginDev,
} from '../src/main/platform/plugin-dev';
import { PLUGIN_LOCK_FILE } from '../src/main/platform/plugin-lock';
import { createPluginsService, PLUGINS_DIR } from '../src/main/platform/plugins';
import type { DevPluginChange } from '../src/shared/platform';

let home: string;
let work: string;

beforeEach(async () => {
  home = await mkdtemp(join(tmpdir(), 'msm-dev-home-'));
  work = await mkdtemp(join(tmpdir(), 'msm-dev-work-'));
});
afterEach(async () => {
  await rm(home, { recursive: true, force: true });
  await rm(work, { recursive: true, force: true });
});

const manifest = (overrides: Record<string, unknown> = {}) => ({
  manifestVersion: 2,
  id: 'maker.notes',
  name: 'Notes',
  version: '0.1.0',
  apiVersion: '^1.31.0',
  main: 'dist/main.js',
  schemas: [],
  capabilities: ['commands'],
  experimental: ['commands'],
  permissions: ['storage'],
  ...overrides,
});

async function writeFolder(dir: string, files: Record<string, string>): Promise<string> {
  await mkdir(dir, { recursive: true });
  for (const [name, contents] of Object.entries(files)) {
    await mkdir(join(dir, name, '..'), { recursive: true });
    await writeFile(join(dir, name), contents);
  }
  return dir;
}

const devFolder = (overrides: Record<string, unknown> = {}) =>
  writeFolder(join(work, 'notes'), {
    'msm-plugin.json': JSON.stringify(manifest(overrides)),
    'dist/main.js': 'defineMsmPlugin({ id: "maker.notes", contributes: {} });',
    'src/index.ts':
      "import { type ViewNode, type Plugin } from '@msm/plugin-api';\nexport type { AppContributions } from '@msm/plugin-api';\n",
  });

/** A watch the test drives: `fire(dir, name)` stands for the system's event. */
function fakeWatch() {
  const watched = new Map<string, ((filename: string | null) => void)[]>();
  const watch: WatchDirectory = (dir, listener) => {
    const list = watched.get(dir) ?? [];
    list.push(listener);
    watched.set(dir, list);
    return {
      close() {
        watched.set(
          dir,
          (watched.get(dir) ?? []).filter((item) => item !== listener),
        );
      },
    };
  };
  const fire = (dir: string, name: string | null): void => {
    for (const listener of watched.get(dir) ?? []) listener(name);
  };
  return { watch, fire, watched };
}

function service(watch?: WatchDirectory, pick: string | null = null): PluginsWithDev {
  const base = createPluginsService({ msmHome: home, openPath: async () => '' });
  return withPluginDev(base, {
    msmHome: home,
    pickFolder: async () => pick,
    ...(watch === undefined ? {} : { watch }),
    debounceMs: 20,
    maxWaitMs: 200,
  });
}

const tick = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe('withPluginDev', () => {
  it('loads a folder the user picked, lists and reads it, and keeps it out of the lock file', async () => {
    const folder = await devFolder();
    const plugins = service(fakeWatch().watch, folder);
    const added = await plugins.devAdd();
    expect(added).toMatchObject({ ok: true, plugin: { id: 'maker.notes', path: folder } });
    if (added === null || !added.ok) throw new Error('not added');
    // Asked for storage: not granted until the question is answered.
    expect(added.plugin.newPermissions).toEqual(['storage']);
    expect(added.plugin.granted).toEqual([]);
    expect(added.plugin.apiNames).toEqual(['AppContributions', 'Plugin', 'ViewNode']);

    const listed = await plugins.list();
    expect(listed.map((entry) => [entry.id, entry.folder, entry.manifest?.id])).toEqual([
      ['maker.notes', 'notes', 'maker.notes'],
    ]);
    const bundle = await plugins.read('maker.notes');
    expect(bundle.main).toContain('defineMsmPlugin');
    expect(bundle.granted).toEqual([]);

    const overview = await plugins.state();
    expect(overview.plugins).toMatchObject([
      { id: 'maker.notes', source: 'dev', pinned: false, status: 'on', packageSha256: null },
    ]);
    // The lock file is not written; the dev folders have a file of their own.
    expect(existsSync(join(home, PLUGIN_LOCK_FILE))).toBe(false);
    const kept = JSON.parse(await readFile(join(home, PLUGIN_DEV_FILE), 'utf8'));
    expect(kept.folders.map((item: { path: string }) => item.path)).toEqual([folder]);
    plugins.closeDev();
  });

  it('asks once for each permission: a new one after a change, not the ones answered', async () => {
    const folder = await devFolder();
    const plugins = service(fakeWatch().watch);
    await plugins.devAddPath(folder);
    let [plugin] = await plugins.devAnswer('maker.notes', ['storage'], true);
    expect(plugin?.granted).toEqual(['storage']);
    expect(plugin?.newPermissions).toEqual([]);
    expect((await plugins.read('maker.notes')).granted).toEqual(['storage']);

    // The manifest now asks for the project and a site too.
    await writeFile(
      join(folder, 'msm-plugin.json'),
      JSON.stringify(
        manifest({
          permissions: ['storage', 'project:read', { code: 'network', hosts: ['api.example.com'] }],
        }),
      ),
    );
    [plugin] = await plugins.devList();
    expect(plugin?.newPermissions).toEqual([
      'project:read',
      { code: 'network', hosts: ['api.example.com'] },
    ]);
    // "Not now" answers them too: they are not asked again, and not granted.
    [plugin] = await plugins.devAnswer('maker.notes', plugin?.newPermissions ?? [], false);
    expect(plugin?.newPermissions).toEqual([]);
    expect(plugin?.granted).toEqual(['storage']);
    // A permission the manifest does not ask for cannot be granted through the answer.
    [plugin] = await plugins.devAnswer('maker.notes', ['clipboard:write'], true);
    expect(plugin?.granted).toEqual(['storage']);
    plugins.closeDev();
  });

  it('folds a burst of file events (one save reported several times) into one notice', async () => {
    const folder = await devFolder();
    const fake = fakeWatch();
    const plugins = service(fake.watch);
    await plugins.devAddPath(folder);
    const changes: DevPluginChange[] = [];
    plugins.onDevChange((change) => changes.push(change));
    // The bundle's folder and the top folder are watched, not the sources.
    expect([...fake.watched.keys()].sort()).toEqual([folder, join(folder, 'dist')].sort());
    for (let i = 0; i < 4; i += 1) fake.fire(join(folder, 'dist'), 'main.js');
    fake.fire(join(folder, 'src'), 'index.ts');
    fake.fire(join(folder, 'dist'), 'main.js.map');
    // The notice follows the debounce and a reload of the folder from disk, which a loaded
    // machine can take past any fixed wait (B1009b: red once in the whole suite): wait for it.
    await vi.waitFor(() => expect(changes.length).toBeGreaterThan(0), { timeout: 5000 });
    await tick(80);
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({
      id: 'maker.notes',
      events: 4,
      plugin: { id: 'maker.notes' },
    });
    expect(changes[0]?.plugin.apiNames).toContain('ViewNode');
    // A file event with no name counts too.
    fake.fire(folder, null);
    await vi.waitFor(() => expect(changes.length).toBeGreaterThan(1), { timeout: 5000 });
    expect(changes).toHaveLength(2);
    plugins.closeDev();
  });

  it('refuses the plugins folder, a folder without a manifest and a second copy of an id', async () => {
    const plugins = service(fakeWatch().watch);
    const inside = await writeFolder(join(home, PLUGINS_DIR, 'x'), {
      'msm-plugin.json': JSON.stringify(manifest({ id: 'other.x' })),
    });
    expect(await plugins.devAddPath(inside)).toMatchObject({ ok: false, code: 'plugin.refused' });
    const empty = await writeFolder(join(work, 'empty'), { 'readme.txt': 'hi' });
    expect(await plugins.devAddPath(empty)).toMatchObject({
      ok: false,
      code: 'plugin.manifest-invalid',
    });
    // An installed plugin of the same id.
    await writeFolder(join(home, PLUGINS_DIR, 'notes-installed'), {
      'msm-plugin.json': JSON.stringify(manifest({ main: 'main.js' })),
      'main.js': '',
    });
    const folder = await devFolder();
    expect(await plugins.devAddPath(folder)).toMatchObject({ ok: false, code: 'plugin.refused' });
    plugins.closeDev();
  });

  it('switches a dev plugin off and on, and Remove forgets the folder but keeps its files', async () => {
    const folder = await devFolder();
    const plugins = service(fakeWatch().watch);
    await plugins.devAddPath(folder);
    let overview = await plugins.setEnabled('maker.notes', false);
    expect(overview.plugins[0]?.status).toBe('off');
    expect((await plugins.list())[0]?.manifest).toBeNull();
    await expect(plugins.read('maker.notes')).rejects.toThrow(/plugin\.off/);
    overview = await plugins.setEnabled('maker.notes', true);
    expect(overview.plugins[0]?.status).toBe('on');
    overview = await plugins.setOffForProject('maker.notes', '/mods/a', true);
    expect(overview.plugins[0]?.offForProjects).toEqual(['/mods/a']);
    expect(await plugins.restorePrevious('maker.notes')).toMatchObject({ ok: false });

    expect(await plugins.remove('maker.notes')).toEqual({
      ok: true,
      id: 'maker.notes',
      version: null,
    });
    expect(await plugins.devList()).toEqual([]);
    expect(existsSync(join(folder, 'dist', 'main.js'))).toBe(true);
    // Kept across starts of the app: a new service reads the file.
    await plugins.devAddPath(folder);
    const again = service(fakeWatch().watch);
    expect((await again.devList()).map((plugin) => plugin.path)).toEqual([folder]);
    plugins.closeDev();
    again.closeDev();
  });
});

describe('the helpers', () => {
  it('read the API names a source imports', () => {
    expect(
      importedApiNames(
        "import { a, type B as C } from '@msm/plugin-api';\nimport { D } from 'other';\nexport { E } from \"@msm/plugin-api\";",
      ),
    ).toEqual(['B', 'E', 'a']);
  });

  it('join permissions and cut them to what is asked', () => {
    expect(
      joinPermissions(
        ['storage', { code: 'network', hosts: ['a.example'] }],
        ['storage', { code: 'network', hosts: ['b.example'] }],
      ),
    ).toEqual(['storage', { code: 'network', hosts: ['a.example', 'b.example'] }]);
    expect(
      withinAsked(
        ['storage', 'clipboard:write', { code: 'network', hosts: ['a.example', 'b.example'] }],
        ['storage', { code: 'network', hosts: ['b.example'] }],
      ),
    ).toEqual(['storage', { code: 'network', hosts: ['b.example'] }]);
  });
});
