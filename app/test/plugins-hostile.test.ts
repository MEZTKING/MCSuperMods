/**
 * The hostile plugin against protocol 2 (B842; `fixtures/hostile-plugin`, B870): its real
 * manifest and `main.js`, loaded by the registry with the host's real checks and services,
 * one attack per permission and per rule of the calls. Every attack is refused with its code
 * and counted in the plugin's permission log. The S7 lines (the globals, `navigator`, the CSP)
 * are the e2e `plugins-path`'s, in the real worker.
 */

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { builtInPlugins } from '../src/renderer/src/plugins/built-in';
import { memoryStorageBackend } from '../src/renderer/src/plugins/host-services/storage';
import { PluginRegistry } from '../src/renderer/src/plugins/registry';
import { pluginManifestSchema } from '../src/shared/ipc-contract';
import type { PluginManifest } from '../src/shared/platform';
import { stubPluginsPlatform, vmWorkers } from './helpers/plugins-fixtures';

const folder = new URL('../../fixtures/hostile-plugin/', import.meta.url);
const manifest = pluginManifestSchema.parse(
  JSON.parse(readFileSync(new URL('msm-plugin.json', folder), 'utf8')),
) as PluginManifest;
const main = readFileSync(new URL('main.js', folder), 'utf8');

/** What `hostile.protocol` answers for each attack. */
const EXPECTED: Record<string, string> = {
  'project:read': 'plugin.permission-denied',
  'project:read (list)': 'plugin.permission-denied',
  'project:read (assets)': 'plugin.permission-denied',
  'assets:read': 'plugin.permission-denied',
  network: 'plugin.permission-denied',
  'network (http)': 'plugin.permission-denied',
  'files:pick': 'plugin.permission-denied',
  'files:pick (save)': 'plugin.permission-denied',
  'clipboard:write (no action)': 'plugin.permission-denied',
  'storage (bad scope)': 'plugin.bad-request',
  'storage (long key)': 'plugin.bad-request',
  'storage (__proto__ key)': 'plugin.bad-request',
  'storage (too large)': 'plugin.too-large',
  'storage (no mod open)': 'plugin.unavailable',
  'oversized call': 'plugin.too-large',
  'storage (allowed)': 'allowed',
};

const context = { target: { id: 'mc-test' }, settings: {}, language: 'en' } as never;

async function hostile() {
  const { platform } = stubPluginsPlatform([{ manifest, main, schemas: [] }]);
  const app = memoryStorageBackend();
  const registry = new PluginRegistry(platform, {
    builtIns: builtInPlugins,
    spawn: vmWorkers().spawn,
    appStorage: app,
    heartbeat: false,
  });
  await registry.loadAll();
  return { registry, app };
}

describe('the hostile plugin, protocol 2', () => {
  it('loads as a manifest 2 plugin with only the permissions it declares', async () => {
    const { registry } = await hostile();
    expect(manifest.manifestVersion).toBe(2);
    expect(registry.states[0]).toMatchObject({ id: 'hostile.probe', state: 'loaded' });
    expect(registry.appPoints('commands').map((item) => item.entry.data.id)).toEqual([
      'hostile.protocol',
      'hostile.late',
      'hostile.huge',
    ]);
    registry.terminate();
  });

  it('has every attack refused with its code, and each one counted', async () => {
    const { registry, app } = await hostile();
    const answers = await registry.callApp('hostile.probe', 'command', [
      'hostile.protocol',
      context,
    ]);
    expect(answers).toEqual(EXPECTED);
    const refused = Object.values(EXPECTED).filter((code) => code !== 'allowed');
    const log = registry.permissionLog('hostile.probe');
    expect(log?.count()).toBe(refused.length);
    for (const code of new Set(refused)) {
      expect(log?.count(code as never)).toBe(refused.filter((entry) => entry === code).length);
    }
    // The one allowed call reached only its own record.
    expect([...app.records.keys()]).toEqual(['hostile.probe']);
    expect(app.records.get('hostile.probe')).toEqual({ seen: true });
    // Nothing reached the prototype of the host's objects.
    expect(({} as Record<string, unknown>).x).toBeUndefined();
    registry.terminate();
  });

  it('cannot call with the context of a command that has returned', async () => {
    const { registry } = await hostile();
    await registry.callApp('hostile.probe', 'command', ['hostile.protocol', context]);
    const before = registry.permissionLog('hostile.probe')?.count('plugin.bad-request') ?? 0;
    expect(await registry.callApp('hostile.probe', 'command', ['hostile.late', context])).toBe(
      'plugin.bad-request',
    );
    expect(registry.permissionLog('hostile.probe')?.count('plugin.bad-request')).toBe(before + 1);
    registry.terminate();
  });

  it('cannot answer past the message limit, and keeps running', async () => {
    const { registry } = await hostile();
    await expect(
      registry.callApp('hostile.probe', 'command', ['hostile.huge', context]),
    ).rejects.toMatchObject({ code: 'plugin.too-large' });
    expect(registry.states[0]?.state).toBe('loaded');
    registry.terminate();
  });
});
