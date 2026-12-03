/**
 * Installing plugins from packages, the lock file, the switches and safe mode in the plugin
 * service (ADR 0137 D4, D8, D9; B843), over a temporary MSM home.
 */

import { mkdir, mkdtemp, readFile, rm, stat, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { type Zippable, zipSync } from 'fflate';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PLUGIN_LOCK_FILE } from '../src/main/platform/plugin-lock';
import {
  createPluginsService,
  PLUGINS_DIR,
  type PluginsServiceDeps,
  PREVIOUS_DIR,
  permissionsAdded,
} from '../src/main/platform/plugins';
import type { SafeModeInfo } from '../src/shared/platform';

let home: string;

beforeEach(async () => {
  home = await mkdtemp(join(tmpdir(), 'msm-plugin-install-'));
});
afterEach(async () => {
  await rm(home, { recursive: true, force: true });
});

const text = (value: string) => new TextEncoder().encode(value);

const manifest = (overrides: Record<string, unknown> = {}) => ({
  manifestVersion: 2,
  id: 'sample.tools',
  name: 'Tools',
  version: '1.0.0',
  apiVersion: '^1.31.0',
  main: 'main.js',
  schemas: [],
  capabilities: ['elementKinds'],
  permissions: ['project:read', { code: 'network', hosts: ['api.example.com'] }],
  locales: ['locales/de.json'],
  data: 'data.json',
  ...overrides,
});

/** Writes a package into the home and returns its path. */
async function writePackage(
  overrides: Record<string, unknown> = {},
  files: Zippable = {},
  name = 'tools.msmplugin',
): Promise<string> {
  const bytes = zipSync({
    'msm-plugin.json': text(JSON.stringify(manifest(overrides))),
    'main.js': text(
      `defineMsmPlugin({ version: ${JSON.stringify(overrides.version ?? '1.0.0')} });`,
    ),
    'data.json': text('{}'),
    'locales/de.json': text('{"hello":"Hallo"}'),
    ...files,
  });
  const path = join(home, name);
  await writeFile(path, bytes);
  return path;
}

function service(extra: Partial<PluginsServiceDeps> = {}) {
  return createPluginsService({ msmHome: home, openPath: async () => '', ...extra });
}

async function install(plugins: ReturnType<typeof service>, path: string) {
  const staged = await plugins.stagePackage(path);
  if (!staged.ok) throw new Error(staged.message);
  const result = await plugins.install(staged.staged.stageId);
  if (!result.ok) throw new Error(result.message);
  return staged.staged;
}

describe('installing a package', () => {
  it('shows what it asks for before anything is written', async () => {
    const plugins = service();
    const staged = await plugins.stagePackage(await writePackage());
    expect(staged.ok).toBe(true);
    if (!staged.ok) return;
    expect(staged.staged.permissions).toEqual([
      'project:read',
      { code: 'network', hosts: ['api.example.com'] },
    ]);
    expect(staged.staged.newPermissions).toEqual(staged.staged.permissions);
    expect(staged.staged.replaces).toBeNull();
    await expect(stat(join(home, PLUGINS_DIR))).rejects.toThrow();
    await plugins.discardStaged(staged.staged.stageId);
    await expect(plugins.install(staged.staged.stageId)).resolves.toMatchObject({ ok: false });
  });

  it('installs, pins and serves it with its granted permissions, data and locales', async () => {
    const plugins = service();
    await install(plugins, await writePackage());
    const lock = JSON.parse(await readFile(join(home, PLUGIN_LOCK_FILE), 'utf8'));
    expect(Object.keys(lock.plugins)).toEqual(['sample.tools']);
    expect(Object.keys(lock.plugins['sample.tools'].files).sort()).toEqual([
      'data.json',
      'locales/de.json',
      'main.js',
      'msm-plugin.json',
    ]);
    const [entry] = await plugins.list();
    expect(entry?.manifest?.id).toBe('sample.tools');
    const bundle = await plugins.read('sample.tools');
    expect(bundle.granted).toEqual([
      'project:read',
      { code: 'network', hosts: ['api.example.com'] },
    ]);
    expect(bundle.data).toBe('{}');
    expect(bundle.locales).toEqual({ 'locales/de.json': '{"hello":"Hallo"}' });
    const state = await plugins.state();
    expect(state.plugins[0]).toMatchObject({
      id: 'sample.tools',
      source: 'file',
      pinned: true,
      status: 'on',
      previousVersion: null,
    });
  });

  it('catches a file changed since install at the next start', async () => {
    await install(service(), await writePackage());
    await writeFile(join(home, PLUGINS_DIR, 'sample.tools', 'main.js'), 'stealFromYou();');
    const plugins = service();
    const [entry] = await plugins.list();
    expect(entry?.manifest).toBeNull();
    expect(entry?.problems[0]?.code).toBe('plugin.changed-since-install');
    await expect(plugins.read('sample.tools')).rejects.toThrow(/^plugin\.changed-since-install: /);
    expect((await plugins.state()).plugins[0]?.status).toBe('changed');
  });

  it('catches a change of the same size, and a file added', async () => {
    await install(service(), await writePackage());
    const main = join(home, PLUGINS_DIR, 'sample.tools', 'main.js');
    const before = await readFile(main, 'utf8');
    await writeFile(main, before.replace('1.0.0', '6.6.6'));
    expect((await service().state()).plugins[0]?.status).toBe('changed');
    await writeFile(main, before);
    await writeFile(join(home, PLUGINS_DIR, 'sample.tools', 'extra.js'), 'x');
    expect((await service().state()).plugins[0]?.status).toBe('changed');
  });

  it('keeps a plugin whose file times changed but not its contents, and records the times', async () => {
    await install(service(), await writePackage());
    const main = join(home, PLUGINS_DIR, 'sample.tools', 'main.js');
    await utimes(main, new Date(2030, 1, 1), new Date(2030, 1, 1));
    const plugins = service();
    expect((await plugins.state()).plugins[0]?.status).toBe('on');
    // The times are written after the scan, without holding it up.
    const { mtimeMs } = await stat(main);
    await vi.waitFor(async () => {
      const lock = JSON.parse(await readFile(join(home, PLUGIN_LOCK_FILE), 'utf8'));
      expect(lock.plugins['sample.tools'].files['main.js'].mtimeMs).toBe(mtimeMs);
    });
  });

  it('keeps the version before on an update and goes back to it', async () => {
    const plugins = service();
    await install(plugins, await writePackage());
    const staged = await plugins.stagePackage(
      await writePackage(
        {
          version: '2.0.0',
          permissions: [
            'project:read',
            'storage',
            { code: 'network', hosts: ['api.example.com', 'cdn.example.com'] },
          ],
        },
        {},
        'tools-2.msmplugin',
      ),
    );
    expect(staged.ok).toBe(true);
    if (!staged.ok) return;
    expect(staged.staged.replaces).toEqual({
      version: '1.0.0',
      granted: ['project:read', { code: 'network', hosts: ['api.example.com'] }],
    });
    expect(staged.staged.newPermissions).toEqual([
      'storage',
      { code: 'network', hosts: ['cdn.example.com'] },
    ]);
    await expect(plugins.install(staged.staged.stageId)).resolves.toMatchObject({
      ok: true,
      version: '2.0.0',
    });
    await stat(join(home, PLUGINS_DIR, PREVIOUS_DIR, 'sample.tools', 'main.js'));
    let state = await plugins.state();
    expect(state.plugins[0]).toMatchObject({ status: 'on', previousVersion: '1.0.0' });
    expect((await plugins.read('sample.tools')).main).toContain('2.0.0');

    await expect(plugins.restorePrevious('sample.tools')).resolves.toMatchObject({
      ok: true,
      version: '1.0.0',
    });
    state = await plugins.state();
    expect(state.plugins[0]).toMatchObject({
      status: 'on',
      manifest: { version: '1.0.0' },
      previousVersion: '2.0.0',
      granted: ['project:read', { code: 'network', hosts: ['api.example.com'] }],
    });
    expect((await plugins.read('sample.tools')).main).toContain('1.0.0');
  });

  it('removes a package and the version before', async () => {
    const plugins = service();
    await install(plugins, await writePackage());
    await install(plugins, await writePackage({ version: '2.0.0' }, {}, 'two.msmplugin'));
    await plugins.setEnabled('sample.tools', false);
    await expect(plugins.remove('sample.tools')).resolves.toMatchObject({ ok: true });
    await expect(stat(join(home, PLUGINS_DIR, 'sample.tools'))).rejects.toThrow();
    await expect(stat(join(home, PLUGINS_DIR, PREVIOUS_DIR, 'sample.tools'))).rejects.toThrow();
    const state = await plugins.state();
    expect(state.plugins).toEqual([]);
    const switches = JSON.parse(await readFile(join(home, 'plugin-switches.json'), 'utf8'));
    expect(switches.off).toEqual([]);
  });

  it('refuses when a folder copied by hand holds the same plugin', async () => {
    const folder = join(home, PLUGINS_DIR, 'tools-by-hand');
    await mkdir(folder, { recursive: true });
    await writeFile(
      join(folder, 'msm-plugin.json'),
      JSON.stringify(manifest({ data: undefined, locales: undefined })),
    );
    await writeFile(join(folder, 'main.js'), 'x');
    const plugins = service();
    const staged = await plugins.stagePackage(await writePackage());
    if (!staged.ok) throw new Error(staged.message);
    await expect(plugins.install(staged.staged.stageId)).resolves.toMatchObject({
      ok: false,
      message: expect.stringContaining('tools-by-hand'),
    });
  });

  it('refuses a file that is not a package', async () => {
    const path = join(home, 'notes.txt');
    await writeFile(path, 'x');
    await expect(service().stagePackage(path)).resolves.toMatchObject({
      ok: false,
      code: 'plugin.package-invalid',
    });
    await expect(service().stagePackage('relative.msmplugin')).resolves.toMatchObject({
      ok: false,
    });
  });

  it('checks a package picked with the dialog', async () => {
    const path = await writePackage();
    await expect(
      service({ pickPackageFile: async () => path }).pickPackage(),
    ).resolves.toMatchObject({ ok: true });
    await expect(service({ pickPackageFile: async () => null }).pickPackage()).resolves.toBeNull();
  });
});

describe('folders copied by hand', () => {
  it('still load, unpinned and granted nothing', async () => {
    const folder = join(home, PLUGINS_DIR, 'tools');
    await mkdir(join(folder, 'locales'), { recursive: true });
    await writeFile(join(folder, 'msm-plugin.json'), JSON.stringify(manifest()));
    await writeFile(join(folder, 'main.js'), 'x');
    await writeFile(join(folder, 'data.json'), '{}');
    await writeFile(join(folder, 'locales', 'de.json'), '{}');
    const plugins = service();
    const bundle = await plugins.read('sample.tools');
    expect(bundle.granted).toEqual([]);
    expect((await plugins.state()).plugins[0]).toMatchObject({
      source: 'folder',
      pinned: false,
      status: 'on',
      granted: [],
    });
    // A change to a folder copied by hand is not a change since install.
    await writeFile(join(folder, 'main.js'), 'y');
    expect((await plugins.state()).plugins[0]?.status).toBe('on');
  });
});

describe('the switches', () => {
  it('turns one plugin off, all plugins off, and one off for a mod', async () => {
    const plugins = service();
    await install(plugins, await writePackage());
    let state = await plugins.setEnabled('sample.tools', false);
    expect(state.plugins[0]?.status).toBe('off');
    expect((await plugins.list())[0]?.problems[0]?.code).toBe('plugin.off');
    await expect(plugins.read('sample.tools')).rejects.toThrow(/^plugin\.off: /);
    state = await plugins.setEnabled('sample.tools', true);
    expect(state.plugins[0]?.status).toBe('on');
    state = await plugins.setAllOff(true);
    expect(state).toMatchObject({ allOff: true, plugins: [{ status: 'all-off' }] });
    state = await service().setAllOff(false);
    expect(state.plugins[0]?.status).toBe('on');
    state = await plugins.setOffForProject('sample.tools', '/mods/ruby', true);
    expect(state.plugins[0]).toMatchObject({ status: 'on', offForProjects: ['/mods/ruby'] });
    state = await plugins.setOffForProject('sample.tools', '/mods/ruby', false);
    expect(state.plugins[0]?.offForProjects).toEqual([]);
  });
});

describe('safe mode in the service', () => {
  it('lists every plugin off while safe mode is on, and back on when the user leaves it', async () => {
    let info: SafeModeInfo = { on: true, reason: 'failed-starts' };
    let stopped = true;
    const plugins = service({
      safeMode: {
        info: () => info,
        leave: () => {
          info = { on: false, reason: null };
          return info;
        },
      },
      stoppedTwice: () => stopped,
      turnBackOnAfterStops: () => {
        stopped = false;
      },
    });
    await install(plugins, await writePackage());
    expect((await plugins.list())[0]?.problems[0]?.code).toBe('plugin.safe-mode');
    await expect(plugins.read('sample.tools')).rejects.toThrow(/^plugin\.safe-mode: /);
    await expect(plugins.safeMode()).resolves.toEqual({ on: true, reason: 'failed-starts' });
    await expect(plugins.leaveSafeMode()).resolves.toEqual({ on: false, reason: null });
    expect(stopped).toBe(false);
    expect((await plugins.list())[0]?.manifest?.id).toBe('sample.tools');
  });

  it('says when the window stopped twice in this run', async () => {
    const plugins = service({ stoppedTwice: () => true });
    await install(plugins, await writePackage());
    await expect(plugins.safeMode()).resolves.toEqual({ on: true, reason: 'stopped-twice' });
    expect((await plugins.state()).plugins[0]?.status).toBe('off-for-this-run');
  });
});

describe('the broker through the service', () => {
  it('lets only a running plugin with the network permission reach its hosts', async () => {
    const plugins = service({
      broker: { resolve: async () => [{ address: '10.0.0.1', family: 4 }] },
    });
    await install(plugins, await writePackage());
    await expect(
      plugins.fetch('sample.tools', { url: 'https://cdn.example.com/x' }),
    ).resolves.toMatchObject({ ok: false, reason: 'host-not-approved' });
    // An approved host that resolves to a private address never gets a connection.
    await expect(
      plugins.fetch('sample.tools', { url: 'https://api.example.com/x' }),
    ).resolves.toMatchObject({ ok: false, reason: 'private-address' });
    await plugins.setEnabled('sample.tools', false);
    await expect(
      plugins.fetch('sample.tools', { url: 'https://api.example.com/x' }),
    ).resolves.toMatchObject({ ok: false, reason: 'plugin-off' });
  });
});

describe('permissionsAdded', () => {
  it('names new codes and new hosts only', () => {
    expect(permissionsAdded(['storage', 'project:read'], ['project:read'])).toEqual(['storage']);
    expect(
      permissionsAdded(
        [{ code: 'network', hosts: ['a.example.com', 'b.example.com'] }],
        [{ code: 'network', hosts: ['a.example.com'] }],
      ),
    ).toEqual([{ code: 'network', hosts: ['b.example.com'] }]);
    expect(permissionsAdded(['storage'], ['storage', 'ai:tools'])).toEqual([]);
  });
});
