/**
 * The plugin registry (ADR 0137 D7, B842; spike B840 S9): plugins started after the window,
 * loaded, stopped and started again with a mod open, a manifest 1 and a manifest 2 plugin side
 * by side, and the session taking each change without a restart.
 */

import { createMemoryFileSystem, type Problem } from '@msm/core';
import { describe, expect, it } from 'vitest';
import { builtInPlugins } from '../src/renderer/src/plugins/built-in';
import { loadExternalPlugins } from '../src/renderer/src/plugins/external-plugins';
import { memoryStorageBackend } from '../src/renderer/src/plugins/host-services/storage';
import { PluginRegistry, startPluginRegistry } from '../src/renderer/src/plugins/registry';
import type { WorkerLike } from '../src/renderer/src/plugins/sandbox/host';
import type { ProjectSession } from '../src/renderer/src/session/project-session';
import type { PluginManifest } from '../src/shared/platform';
import { sampleManifest, stubPluginsPlatform, vmWorkers } from './helpers/plugins-fixtures';
import { newSession } from './session-fixture';

const codes = (problems: readonly Problem[]) => problems.map((problem) => problem.code);

/** A manifest 2 plugin: a kind of its own, a command, words, a data file, the store. */
const V2_MANIFEST = {
  manifestVersion: 2,
  id: 'notes.board',
  name: 'Notes board',
  version: '2.0.0',
  apiVersion: '^1.31.0',
  main: 'main.js',
  schemas: [],
  capabilities: ['commands', 'themes', 'homeRows'],
  experimental: ['commands', 'themes', 'homeRows'],
  permissions: ['project:read', 'storage'],
  locales: ['locales/de.json'],
  data: 'data.json',
} as unknown as PluginManifest;

const V2_BUNDLE = `
defineMsmPlugin({
  id: 'notes.board',
  apiVersion: '^1.31.0',
  contributes: {
    commands: [
      { id: 'notes.count', title: 'Count', async run(ctx) {
        const info = await ctx.project.info();
        await ctx.storage.set('last', info.elementCount);
        return { count: info.elementCount, stored: await ctx.storage.get('last'), word: ctx.text('Notes') };
      } },
      { id: 'notes.assets', title: 'Assets', async run(ctx) {
        try { await ctx.assets.read('demo', 'a.png'); return 'read'; } catch (error) { return error.code; }
      } },
    ],
    homeRows: [{ title: 'From code', cards: [] }],
  },
});
`;

const V2_DATA = JSON.stringify({
  themes: [
    {
      id: 'notes.paper',
      name: 'Paper',
      light: { background: '#ffffff' },
      dark: { background: '#000000' },
    },
  ],
  homeRows: [{ title: 'Notes', cards: [] }],
  menus: [],
});

const recent = {
  root: '/projects/demo',
  name: 'demo',
  openedAt: '2026-01-01T00:00:00.000Z',
  exists: true,
};

async function setUp() {
  const workers = vmWorkers();
  const { platform } = stubPluginsPlatform([
    { manifest: sampleManifest() },
    {
      manifest: V2_MANIFEST,
      main: V2_BUNDLE,
      schemas: [],
      locales: { 'locales/de.json': JSON.stringify({ Notes: 'Notizen' }) },
      data: V2_DATA,
    },
  ]);
  // A mod saved with the plugin, opened before the plugins start (as at app start).
  const fs = createMemoryFileSystem();
  const before = await loadExternalPlugins(platform, {
    builtIns: builtInPlugins,
    spawn: workers.spawn,
  });
  const first = newSession(
    fs,
    {},
    {
      externalPlugins: before.plugins,
      externalPluginStatus: before,
      externalSymbols: before.symbols,
    },
  );
  await first.session.newProject();
  first.session.addElement({ id: 'demo:hello', kind: 'sample:greeting', data: { message: 'Hi' } });
  await first.session.save();
  before.terminate();
  const { session } = newSession(fs, { recent: [recent] });
  expect(await session.openRecent('/projects/demo')).toEqual({ ok: true });
  expect(codes(session.snapshot.problems)).toContain('element.unknown-kind');
  const applied: number[] = [];
  const registry = await startPluginRegistry(platform, {
    builtIns: builtInPlugins,
    spawn: workers.spawn,
    session,
    appStorage: memoryStorageBackend(),
    heartbeat: false,
    apply: (set) => {
      applied.push(set.version);
      (session as ProjectSession).setExternalPlugins({
        plugins: set.plugins,
        symbols: set.symbols,
        status: set,
      });
    },
  });
  return { registry, session, workers, applied };
}

describe('PluginRegistry', () => {
  it('loads a manifest 1 and a manifest 2 plugin side by side after the session opened', async () => {
    const { registry, session, applied } = await setUp();
    expect(registry.states.map((state) => [state.id, state.state])).toEqual([
      ['sample.greetings', 'loaded'],
      ['notes.board', 'loaded'],
    ]);
    expect(applied.length).toBeGreaterThan(0);
    // The element of the plugin's kind was opened before the plugin came: no longer unknown.
    await session.flushValidation();
    expect(codes(session.snapshot.problems)).not.toContain('element.unknown-kind');
    expect(session.registry.get('sample:greeting')?.folder).toBe('greeting');
    expect(session.library.templates.map((template) => template.id)).toContain('sample-greeting');
    // Tier 1 from the data file, then the description's other entries.
    expect(registry.appPoints('themes').map((item) => item.entry.data.id)).toEqual(['notes.paper']);
    expect(registry.appPoints('homeRows').map((item) => item.entry.data.title)).toEqual([
      'Notes',
      'From code',
    ]);
    expect(registry.states[1]?.problems.map((problem) => problem.code)).toContain(
      'plugin.capability-unsupported',
    );
    // A manifest 2 command, with its words and its permissions.
    const answer = (await registry.callApp('notes.board', 'command', [
      'notes.count',
      { target: session.target, settings: {}, language: 'de' } as never,
    ])) as { count: number; stored: number; word: string };
    const count = (session.snapshot.project?.namespaces ?? []).reduce(
      (sum, namespace) => sum + namespace.elements.length,
      0,
    );
    expect(count).toBeGreaterThan(0);
    expect(answer).toEqual({ count, stored: count, word: 'Notizen' });
    expect(
      await registry.callApp('notes.board', 'command', [
        'notes.assets',
        { target: session.target, settings: {}, language: 'en' } as never,
      ]),
    ).toBe('plugin.permission-denied');
    expect(registry.permissionLog('notes.board')?.count('plugin.permission-denied')).toBe(1);
    // A manifest 1 plugin has no app points.
    expect(registry.appPoints('commands').map((item) => item.pluginId)).toEqual([
      'notes.board',
      'notes.board',
    ]);
    registry.terminate();
  });

  it('stops a plugin with a mod open: its kinds stay, unavailable, and it says why', async () => {
    const { registry, session } = await setUp();
    await registry.unload('sample.greetings');
    const state = registry.states[0];
    expect(state?.state).toBe('failed');
    expect(state?.stopped?.reason).toBe('off');
    expect(session.registry.get('sample:greeting')).toBeDefined();
    await session.flushValidation();
    expect(codes(session.snapshot.problems)).toContain('plugin.unavailable');
    const result = await session.exportPack('data', 'zip');
    expect(result.ok).toBe(false);
    // The other plugin keeps running.
    expect(registry.states[1]?.state).toBe('loaded');
    registry.terminate();
  });

  it('starts a plugin again: the kinds registered the first time reach the new worker', async () => {
    const { registry, session, workers } = await setUp();
    const spawned = workers.spawned();
    const state = await registry.reload('sample.greetings');
    expect(state?.state).toBe('loaded');
    expect(state?.stopped).toBeUndefined();
    expect(workers.spawned()).toBe(spawned + 1);
    await session.flushValidation();
    expect(codes(session.snapshot.problems)).not.toContain('plugin.unavailable');
    const result = await session.exportPack('data', 'zip');
    expect(result.problems.filter((problem) => problem.severity === 'error')).toEqual([]);
    expect(result.ok).toBe(true);
    registry.terminate();
  });

  it('turns a plugin off for the session when it is busy, with a reason Settings can show', async () => {
    const workers = vmWorkers();
    // A worker whose plugin keeps it working: the heartbeat's answers never come back.
    const spawn = (source: string, name?: string): WorkerLike => {
      const inner = workers.spawn(source, name);
      return {
        postMessage: (message, transfer) => inner.postMessage(message, transfer),
        addEventListener: ((type: 'message' | 'error', listener: (event: never) => void) => {
          inner.addEventListener(type as 'message', (event) => {
            const data = (event as { data?: { type?: string } }).data;
            if (data?.type !== 'pong') listener(event as never);
          });
        }) as WorkerLike['addEventListener'],
        terminate: () => inner.terminate(),
      };
    };
    const { platform } = stubPluginsPlatform([{ manifest: sampleManifest() }]);
    const registry = new PluginRegistry(platform, {
      builtIns: builtInPlugins,
      spawn,
      heartbeat: { intervalMs: 5, answerMs: 10 },
    });
    await registry.loadAll();
    expect(registry.states[0]?.state).toBe('loaded');
    await new Promise<void>((resolve) => {
      const stop = registry.subscribe(() => {
        if (registry.states[0]?.state === 'failed') {
          stop();
          resolve();
        }
      });
    });
    expect(registry.states[0]?.stopped).toEqual({
      reason: 'busy',
      message: expect.stringContaining('This plugin is busy'),
    });
    // Its facade stays: its kinds are unavailable, not unknown.
    expect(registry.plugins.map((plugin) => plugin.id)).toEqual(['sample.greetings']);
    registry.terminate();
  });

  it('grants only what main says the user granted, and follows the plugins off for a mod', async () => {
    const { platform } = stubPluginsPlatform([
      { manifest: sampleManifest() },
      { manifest: V2_MANIFEST, main: V2_BUNDLE, schemas: [], data: V2_DATA },
    ]);
    const service = platform.plugins as NonNullable<typeof platform.plugins>;
    const read = service.read;
    let started = 0;
    const plugins = {
      ...service,
      // Granted at install: the store, not the project (B843's lock file).
      read: async (id: string) => ({ ...(await read(id)), granted: ['storage' as const] }),
      state: async () =>
        ({
          safeMode: { on: false, reason: null },
          allOff: false,
          plugins: [{ id: 'sample.greetings', offForProjects: ['/projects/other'] }],
        }) as never,
      started: () => {
        started += 1;
      },
    };
    const fs = createMemoryFileSystem();
    const { session } = newSession(fs);
    await session.newProject();
    const registry = await startPluginRegistry(
      { plugins },
      {
        builtIns: builtInPlugins,
        spawn: vmWorkers().spawn,
        session,
        appStorage: memoryStorageBackend(),
        heartbeat: false,
      },
    );
    expect(started).toBe(1);
    expect(
      await registry
        .callApp('notes.board', 'command', [
          'notes.count',
          { target: session.target, settings: {}, language: 'en' } as never,
        ])
        .catch((error: { code?: string }) => error.code),
    ).toBe('plugin.crashed');
    expect(registry.permissionLog('notes.board')?.count('plugin.permission-denied')).toBe(1);
    // Another mod, which the sample plugin is off for, then back.
    await registry.setProject('/projects/other');
    expect(registry.states[0]).toMatchObject({
      id: 'sample.greetings',
      state: 'failed',
      stopped: { reason: 'off' },
    });
    expect(registry.states[1]?.state).toBe('loaded');
    await registry.setProject('/projects/demo');
    expect(registry.states[0]?.state).toBe('loaded');
    expect(registry.states[0]?.stopped).toBeUndefined();
    registry.terminate();
  });

  it('refuses a plugin whose data file is not JSON, before it is admitted', async () => {
    const { platform } = stubPluginsPlatform([
      { manifest: V2_MANIFEST, main: V2_BUNDLE, schemas: [], data: '{ not json' },
    ]);
    const registry = new PluginRegistry(platform, {
      builtIns: builtInPlugins,
      spawn: vmWorkers().spawn,
      heartbeat: false,
    });
    await registry.loadAll();
    expect(registry.states[0]?.state).toBe('refused');
    expect(registry.states[0]?.problems.map((problem) => problem.code)).toContain(
      'plugin.manifest-invalid',
    );
    expect(registry.plugins).toEqual([]);
  });
});
