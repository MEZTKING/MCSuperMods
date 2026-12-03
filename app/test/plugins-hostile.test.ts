/**
 * The hostile plugin against protocol 2 (B842; `fixtures/hostile-plugin`, B870): its real
 * manifest and `main.js`, loaded by the registry with the host's real checks and services,
 * one attack per permission and per rule of the calls. Every attack is refused with its code
 * and counted in the plugin's permission log. The S7 lines (the globals, `navigator`, the CSP)
 * are the e2e `plugins-path`'s, in the real worker.
 */

import { readFileSync } from 'node:fs';
import { createMemoryFileSystem } from '@msm/core';
import type { Changeset, ViewUpdate } from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import { applyPluginChange } from '../src/renderer/src/changeset/plugin-changeset';
import { builtInPlugins } from '../src/renderer/src/plugins/built-in';
import { memoryStorageBackend } from '../src/renderer/src/plugins/host-services/storage';
import { PluginRegistry } from '../src/renderer/src/plugins/registry';
import { ViewSession } from '../src/renderer/src/plugins/sandbox/view-tree';
import { pluginManifestSchema } from '../src/shared/ipc-contract';
import type { PluginManifest } from '../src/shared/platform';
import { stubPluginsPlatform, vmWorkers } from './helpers/plugins-fixtures';
import { newSession } from './session-fixture';

const folder = new URL('../../fixtures/hostile-plugin/', import.meta.url);
const manifest = pluginManifestSchema.parse(
  JSON.parse(readFileSync(new URL('msm-plugin.json', folder), 'utf8')),
) as PluginManifest;
const main = readFileSync(new URL('main.js', folder), 'utf8');

/**
 * What each attack is answered with: the refusal table shared with `@msm/plugin-kit`'s test host
 * (B844), whose `test/hostile.test.ts` expects the same answers from the same plugin.
 */
const REFUSALS = JSON.parse(readFileSync(new URL('refusals.json', folder), 'utf8')) as {
  'hostile.protocol': Record<string, string>;
  'hostile.late': string;
  'hostile.huge': string;
  changesets: Record<string, string>;
  'changesets in the app': Record<string, string>;
  views: Record<string, string>;
  'view changesets': Record<string, string>;
  'app requests': Record<string, string>;
  dialogs: Record<string, string>;
};

/** What `hostile.protocol` answers for each attack. */
const EXPECTED: Record<string, string> = REFUSALS['hostile.protocol'];

const context = { target: { id: 'mc-test' }, settings: {}, language: 'en' } as never;

async function hostile(loaded: PluginManifest = manifest) {
  const { platform } = stubPluginsPlatform([{ manifest: loaded, main, schemas: [] }]);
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
      'hostile.change',
      'hostile.change-outside',
      'hostile.change-many',
      'hostile.change-other-plugin',
      'hostile.dialog',
      'hostile.dialog-foreign',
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
      REFUSALS['hostile.late'],
    );
    expect(registry.permissionLog('hostile.probe')?.count('plugin.bad-request')).toBe(before + 1);
    registry.terminate();
  });

  it('is not asked to run an AI tool, since it was not granted ai:tools (B854)', async () => {
    const { registry } = await hostile();
    await expect(
      registry.callApp('hostile.probe', 'aiTool', ['anything', {}, context]),
    ).rejects.toMatchObject({ code: REFUSALS['app requests']['aiTool (no ai:tools)'] });
    expect(registry.permissionLog('hostile.probe')?.count('plugin.permission-denied')).toBe(1);
    expect(registry.states[0]?.state).toBe('loaded');
    registry.terminate();
  });

  it('cannot answer past the message limit, and keeps running', async () => {
    const { registry } = await hostile();
    await expect(
      registry.callApp('hostile.probe', 'command', ['hostile.huge', context]),
    ).rejects.toMatchObject({ code: REFUSALS['hostile.huge'] });
    expect(registry.states[0]?.state).toBe('loaded');
    registry.terminate();
  });
});

describe('the hostile plugin’s changesets (B847)', () => {
  /** What the host answers a changeset command with: `allowed`, or the refusal's code. */
  async function outcome(
    registry: PluginRegistry,
    command: string,
    withAction: boolean,
  ): Promise<{ code: string; value: unknown }> {
    try {
      const value = await registry.callApp('hostile.probe', 'command', [
        command,
        withAction ? ({ ...(context as object), action: registry.userAction() } as never) : context,
      ]);
      return { code: 'allowed', value };
    } catch (error) {
      return { code: String((error as { code?: unknown }).code), value: null };
    }
  }

  it('has each changeset refused by the host with the table’s code, and counted', async () => {
    const { registry } = await hostile();
    const table = REFUSALS.changesets;
    expect((await outcome(registry, 'hostile.change', false)).code).toBe(
      table['hostile.change (no action)'],
    );
    expect((await outcome(registry, 'hostile.change', true)).code).toBe('allowed');
    for (const command of [
      'hostile.change-outside',
      'hostile.change-many',
      'hostile.change-other-plugin',
    ]) {
      expect((await outcome(registry, command, true)).code, command).toBe(table[command]);
    }
    const log = registry.permissionLog('hostile.probe');
    expect(log?.count('plugin.change-not-asked')).toBe(1);
    expect(log?.count('plugin.bad-request')).toBe(1);
    // Ten thousand changes are past the 256 KB an answer may carry: refused before they are read.
    // The plugin is still on after every refusal.
    expect(registry.states[0]?.state).toBe('loaded');
    registry.terminate();
  });

  it('cannot change a mod when the user did not let it', async () => {
    const without = {
      ...manifest,
      permissions: (manifest as { permissions?: string[] }).permissions?.filter(
        (permission) => permission !== 'project:write',
      ),
    } as PluginManifest;
    const { registry } = await hostile(without);
    expect((await outcome(registry, 'hostile.change', true)).code).toBe(
      REFUSALS.changesets['hostile.change (not allowed)'],
    );
    registry.terminate();
  });

  it('cannot write over the things of another plugin’s kind', async () => {
    const { registry } = await hostile();
    const answer = await outcome(registry, 'hostile.change-other-plugin', true);
    const changeset = (answer.value as { changeset: Changeset }).changeset;
    const { session } = newSession(createMemoryFileSystem());
    await session.newProject();
    session.addElement({ id: 'demo:board', kind: 'minecraft:function', data: { lines: [] } });
    const before = session.snapshot.project;
    const words = await applyPluginChange(
      {
        get snapshot() {
          return session.snapshot;
        },
        knownKind: () => true,
        kindOwner: (kind) =>
          kind.startsWith('tools:')
            ? { pluginId: 'tools.board', pluginName: 'Board tools' }
            : undefined,
        applyChangeset: (items, label, options) => session.applyChangeset(items, label, options),
        review: async () => true,
      },
      { pluginId: 'hostile.probe', pluginName: 'Hostile probe', changeset },
    );
    expect(words.code).toBe(REFUSALS['changesets in the app']['hostile.change-other-plugin']);
    expect(words.text).toContain('belong to Board tools');
    expect(session.snapshot.project).toBe(before);
    registry.terminate();
  });
});

describe('the hostile plugin’s views (B851)', () => {
  it('has each tree refused by the host or the view session with the table’s code', async () => {
    const { registry } = await hostile();
    expect(registry.appPoints('views').map((item) => item.entry.data.id)).toEqual(
      Object.keys(REFUSALS.views).concat('hostile.view-change', 'hostile.dialog'),
    );
    for (const [viewId, expected] of Object.entries(REFUSALS.views)) {
      let outcome: string;
      try {
        const update = await registry.callApp('hostile.probe', 'render', [
          viewId,
          `copy-${viewId}`,
          { place: 'panel', state: null, values: {} },
          context,
        ]);
        // The view kit takes each answer through a view session, which checks the node types.
        const tree = new ViewSession().apply(update as ViewUpdate);
        outcome = JSON.stringify(tree).includes('<script>') ? 'shown as text' : 'allowed';
      } catch (error) {
        outcome = String((error as { code?: unknown }).code);
      }
      expect(outcome, viewId).toBe(expected);
    }
    expect(registry.states[0]?.state).toBe('loaded');
    registry.terminate();
  });
});

describe('the hostile plugin’s windows (B852)', () => {
  it('cannot open a window when nobody asked it to', async () => {
    const { registry } = await hostile();
    const table = REFUSALS.dialogs;
    const run = async (withAction: boolean) => {
      try {
        return await registry.callApp('hostile.probe', 'command', [
          'hostile.dialog',
          withAction
            ? ({ ...(context as object), action: registry.userAction() } as never)
            : context,
        ]);
      } catch (error) {
        return String((error as { code?: unknown }).code);
      }
    };
    expect(await run(false)).toBe(table['hostile.dialog (no action)']);
    // With the user's action the answer goes on to the app, which decides what opens.
    expect(await run(true)).toEqual({ openView: 'hostile.dialog' });
    expect(registry.permissionLog('hostile.probe')?.count('plugin.change-not-asked')).toBe(1);
    expect(registry.states[0]?.state).toBe('loaded');
    registry.terminate();
  });
});
