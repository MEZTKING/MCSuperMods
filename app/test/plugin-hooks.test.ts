/**
 * Hooks and export steps of third-party plugins (ADR 0137 D2 `hooks` and `exportSteps`, D7;
 * B855): notifications never delay opening or saving, `beforeExport` errors block with the
 * plugin's name, `game:hooks` is checked by the host, steps change only their own kinds' files
 * and pass the gate, slow hooks and steps leave a line in the log, suggestions reach Things to
 * fix and go when the plugin stops or the mod changes.
 */

import { createMemoryFileSystem, utf8 } from '@msm/core';
import type { AppPointName, HookEvent, PluginPermissionCode, Target } from '@msm/plugin-api';
import { unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { PluginSuggestions } from '../src/renderer/src/changeset/plugin-changeset';
import {
  connectPluginHooks,
  type HookRegistry,
  PluginHooks,
} from '../src/renderer/src/plugins/hooks';
import type { AppPointEntry } from '../src/renderer/src/plugins/registry';
import { newSession } from './session-fixture';

const PLUGIN = 'lang.helper';
const NAME = 'Lang helper';
const MODEL_ID = 'demo:block/ruby';
const MODEL_PATH = 'assets/demo/models/block/ruby.json';
const MODEL = { parent: 'minecraft:block/cube_all', textures: { all: 'minecraft:block/stone' } };

interface Call {
  method: 'hook' | 'exportStep';
  id: string;
  event: unknown;
  deadlineMs: number | undefined;
  keepOnDeadline: boolean | undefined;
}

/** A registry with one running plugin; `answer` gives each request's answer. */
function fakeRegistry(options: {
  hooks?: { id: string; on: string; kinds?: string[] }[];
  steps?: { id: string; kinds: string[] }[];
  granted?: PluginPermissionCode[];
  owns?: string[];
  answer?(call: Call): Promise<unknown>;
}) {
  const calls: Call[] = [];
  const listeners = new Set<() => void>();
  let state = 'loaded';
  const registry: HookRegistry & { stop(): void; calls: Call[] } = {
    calls,
    appPoints(point: AppPointName): AppPointEntry[] {
      if (state !== 'loaded') return [];
      const list = point === 'hooks' ? (options.hooks ?? []) : (options.steps ?? []);
      return list.map((data) => ({
        pluginId: PLUGIN,
        entry: { data: data as Record<string, unknown>, functions: ['run'] },
      }));
    },
    callApp(_pluginId, method, args, callOptions) {
      const call: Call = {
        method,
        id: args[0] as string,
        event: args[1],
        deadlineMs: callOptions.deadlineMs,
        keepOnDeadline: callOptions.hooks?.keepOnDeadline,
      };
      calls.push(call);
      return options.answer?.(call) ?? Promise.resolve(null);
    },
    mayUse: (_pluginId, code) => (options.granted ?? []).includes(code),
    ownsKind: (_pluginId, kind) => (options.owns ?? []).includes(kind),
    get states() {
      return [{ id: PLUGIN, name: NAME, state }];
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    stop() {
      state = 'failed';
      for (const listener of listeners) listener();
    },
  };
  return registry;
}

const never = (): Promise<unknown> => new Promise(() => {});
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function openProject() {
  const fs = createMemoryFileSystem();
  const made = newSession(fs);
  expect(await made.session.newProject()).toEqual({ ok: true });
  made.session.addElement({ id: MODEL_ID, kind: 'minecraft:model', data: MODEL });
  await made.session.save();
  await made.session.flushValidation();
  return made;
}

function modelOf(zip: Uint8Array | undefined): unknown {
  const entry = unzipSync(zip as Uint8Array)[MODEL_PATH];
  return JSON.parse(utf8.decode(entry as Uint8Array));
}

describe('plugin hooks (B855)', () => {
  it('saving takes no longer with a hook that never returns', async () => {
    const { session } = await openProject();
    session.setElementValue(MODEL_ID, '/ambientocclusion', false);
    // Without hooks.
    let started = performance.now();
    await session.save();
    const plain = performance.now() - started;

    const registry = fakeRegistry({
      hooks: [
        { id: 'lang.on-save', on: 'saved' },
        { id: 'lang.on-open', on: 'opened' },
      ],
      answer: never,
    });
    // A deadline far longer than any save: a save that waited would show it.
    connectPluginHooks(registry, session, undefined, { hookDeadlineMs: 60_000 });
    session.setElementValue(MODEL_ID, '/ambientocclusion', true);
    started = performance.now();
    await session.save();
    const hooked = performance.now() - started;
    expect(registry.calls.map((call) => call.id)).toEqual(['lang.on-save']);
    expect(session.snapshot.dirty).toBe(false);
    expect(hooked).toBeLessThan(plain + 1000);
    // The host drops the request at the deadline and keeps the plugin running.
    expect(registry.calls[0]?.keepOnDeadline).toBe(true);
    expect(registry.calls[0]?.deadlineMs).toBe(60_000);
  });

  it('skips a slow hook with a line in the log, without waiting for it on open', async () => {
    const { session } = await openProject();
    const registry = fakeRegistry({ hooks: [{ id: 'lang.on-open', on: 'opened' }], answer: never });
    const hooks = connectPluginHooks(registry, session, undefined, { hookDeadlineMs: 20 });
    // Opening never waits: the notification is sent and the call returns at once.
    hooks.notify({ hook: 'opened' });
    expect(hooks.log.lines).toEqual([]);
    await sleep(60);
    expect(hooks.log.lines).toEqual([
      expect.objectContaining({
        pluginId: PLUGIN,
        pluginName: NAME,
        id: 'lang.on-open',
        on: 'opened',
        outcome: 'skipped',
        line: 'Its opened hook lang.on-open was skipped: it did not answer within 0.02 s.',
      }),
    ]);
  });

  it('an error from beforeExport blocks the export, with the plugin’s name', async () => {
    const { session, calls } = await openProject();
    const registry = fakeRegistry({
      hooks: [{ id: 'lang.check', on: 'beforeExport' }],
      granted: ['game:hooks'],
      answer: async (call) =>
        call.method === 'hook'
          ? {
              problems: [
                {
                  severity: 'error',
                  code: 'lang.missing',
                  message: 'The German words are missing.',
                },
                { severity: 'warning', code: 'lang.short', message: 'Two words are short.' },
                { severity: 'loud', message: 'Not a problem.' },
              ],
            }
          : null,
    });
    connectPluginHooks(registry, session);
    const result = await session.exportPack('resource', 'zip');
    expect(result.ok).toBe(false);
    expect(result.problems).toContainEqual(
      expect.objectContaining({
        severity: 'error',
        code: 'lang.missing',
        message: 'Lang helper: The German words are missing.',
      }),
    );
    expect(registry.calls[0]?.event).toEqual({ hook: 'beforeExport', exporterId: 'vanilla-packs' });
    expect(registry.calls[0]?.deadlineMs).toBe(2000);
    // Nothing was asked or written.
    expect(calls.saved).toEqual([]);
    // `exported` was not asked for; it is the only other hook a plugin could have here.
    expect(registry.calls.map((call) => (call.event as HookEvent).hook)).toEqual(['beforeExport']);
  });

  it('runs no game hook without game:hooks, checked by the host', async () => {
    const { session } = await openProject();
    const registry = fakeRegistry({
      hooks: [
        { id: 'lang.check', on: 'beforeExport' },
        { id: 'lang.done', on: 'exported' },
        { id: 'lang.play', on: 'beforePlay' },
      ],
      steps: [{ id: 'lang.step', kinds: ['minecraft:model'] }],
      owns: ['minecraft:model'],
      answer: async () => ({ problems: [{ severity: 'error', message: 'Stop.' }] }),
    });
    connectPluginHooks(registry, session);
    expect((await session.exportPack('resource', 'zip')).ok).toBe(true);
    expect(await session.pluginBeforePlay()).toEqual([]);
    expect(registry.calls).toEqual([]);
  });

  it('beforePlay may return problems, and Play’s other hooks are sent', async () => {
    const { session } = await openProject();
    const registry = fakeRegistry({
      hooks: [
        { id: 'lang.play', on: 'beforePlay' },
        { id: 'lang.started', on: 'playStarted' },
        { id: 'lang.done', on: 'exported' },
      ],
      granted: ['game:hooks'],
      answer: async (call) =>
        call.id === 'lang.play'
          ? { problems: [{ severity: 'error', code: 'lang.no', message: 'Not yet.' }] }
          : null,
    });
    connectPluginHooks(registry, session);
    expect(await session.pluginBeforePlay()).toEqual([
      { severity: 'error', code: 'lang.no', message: 'Lang helper: Not yet.' },
    ]);
    await session.recordPlayed('play');
    await session.recordPlayed('reload');
    await session.exportPack('resource', 'zip');
    expect(registry.calls.map((call) => call.event)).toEqual([
      { hook: 'beforePlay' },
      { hook: 'playStarted' },
      { hook: 'exported', exporterId: 'vanilla-packs', ok: true },
    ]);
  });

  it('a step cannot alter a vanilla pack file of another kind', async () => {
    const { session, calls } = await openProject();
    const registry = fakeRegistry({
      // It names the built-in model kind, which it does not own.
      steps: [{ id: 'lang.step', kinds: ['minecraft:model'] }],
      granted: ['game:hooks'],
      answer: async (call) => {
        const input = call.event as { ownFiles: string[]; files: { path: string }[] };
        expect(input.ownFiles).toEqual([]);
        expect(input.files.map((file) => file.path)).toContain(MODEL_PATH);
        return {
          replace: [
            {
              path: MODEL_PATH,
              layer: 'resourcepack',
              contents: { parent: 'minecraft:block/dirt' },
            },
          ],
        };
      },
    });
    connectPluginHooks(registry, session);
    const result = await session.exportPack('resource', 'zip');
    expect(result.ok).toBe(true);
    expect(result.problems).toContainEqual(
      expect.objectContaining({
        severity: 'warning',
        code: 'export.step-refused',
        message: expect.stringContaining('Lang helper'),
      }),
    );
    expect(registry.calls[0]?.deadlineMs).toBe(30_000);
    expect(modelOf(calls.saved[0]?.data)).toEqual(MODEL);
  });

  it('a step’s bad file is caught by the gate', async () => {
    const { session, calls } = await openProject();
    const registry = fakeRegistry({
      steps: [{ id: 'lang.step', kinds: ['minecraft:model'] }],
      granted: ['game:hooks'],
      // As if it owned the model kind: its own file, replaced with one the schema refuses.
      owns: ['minecraft:model'],
      answer: async (call) => {
        expect((call.event as { ownFiles: string[] }).ownFiles).toEqual([MODEL_PATH]);
        return {
          replace: [{ path: MODEL_PATH, layer: 'resourcepack', contents: { parent: 5 } }],
          problems: [{ severity: 'info', code: 'lang.note', message: 'Changed the model.' }],
        };
      },
    });
    connectPluginHooks(registry, session);
    const result = await session.exportPack('resource', 'zip');
    expect(result.ok).toBe(false);
    expect(
      result.problems.filter((problem) => problem.severity === 'error').map((p) => p.file),
    ).toContain(MODEL_PATH);
    expect(result.problems).toContainEqual(
      expect.objectContaining({ code: 'lang.note', message: 'Lang helper: Changed the model.' }),
    );
    expect(calls.saved).toEqual([]);
  });

  it('a step that does not answer in time is skipped with a line, and the export goes on', async () => {
    const { session, calls } = await openProject();
    const registry = fakeRegistry({
      steps: [{ id: 'lang.step', kinds: [] }],
      granted: ['game:hooks'],
      answer: never,
    });
    const hooks = connectPluginHooks(registry, session, undefined, { stepDeadlineMs: 20 });
    const result = await session.exportPack('resource', 'zip');
    expect(result.ok).toBe(true);
    expect(result.problems).toContainEqual(
      expect.objectContaining({ severity: 'warning', code: 'export.step-failed' }),
    );
    expect(hooks.log.lines).toEqual([
      expect.objectContaining({ id: 'lang.step', on: 'exportStep', outcome: 'skipped' }),
    ]);
    expect(modelOf(calls.saved[0]?.data)).toEqual(MODEL);
  });

  it('sends elementChanged 500 ms after the last edit, only for the kinds it names', async () => {
    const { session } = await openProject();
    const registry = fakeRegistry({
      hooks: [
        { id: 'lang.models', on: 'elementChanged', kinds: ['minecraft:model'] },
        { id: 'lang.sounds', on: 'elementChanged', kinds: ['minecraft:sound_event'] },
      ],
    });
    connectPluginHooks(registry, session, undefined, { debounceMs: 40 });
    session.setElementValue(MODEL_ID, '/ambientocclusion', false);
    await sleep(15);
    session.addElement({ id: 'demo:block/opal', kind: 'minecraft:model', data: MODEL });
    session.addElement({ id: 'demo:fn', kind: 'minecraft:function' });
    await sleep(25);
    expect(registry.calls).toEqual([]);
    await sleep(40);
    expect(registry.calls.map((call) => [call.id, call.event])).toEqual([
      [
        'lang.models',
        { hook: 'elementChanged', elementIds: ['demo:block/opal', 'demo:block/ruby'] },
      ],
    ]);
  });

  it('sends nothing without an open mod, and gives a hook 2 s by default', async () => {
    const registry = fakeRegistry({ hooks: [{ id: 'lang.on-save', on: 'saved' }] });
    let target: Target | undefined;
    const hooks = new PluginHooks(registry, { target: () => target });
    hooks.notify({ hook: 'saved' });
    await sleep(0);
    expect(registry.calls).toEqual([]);
    target = (await openProject()).session.target;
    hooks.notify({ hook: 'saved' });
    await sleep(0);
    expect(registry.calls.map((call) => call.deadlineMs)).toEqual([2000]);
  });

  it('puts suggestions in Things to fix, and takes them away when the plugin stops or the mod changes', async () => {
    const { session } = await openProject();
    const suggestions = new PluginSuggestions();
    const changeset = { title: 'Add words', changes: [] };
    const registry = fakeRegistry({
      hooks: [{ id: 'lang.on-save', on: 'saved' }],
      answer: async () => ({
        suggestions: [{ sentence: 'Add the German words.', changeset }, { sentence: 3 }],
      }),
    });
    connectPluginHooks(registry, session, suggestions);
    session.setElementValue(MODEL_ID, '/ambientocclusion', false);
    await session.save();
    await sleep(0);
    expect(suggestions.list).toEqual([
      expect.objectContaining({
        pluginId: PLUGIN,
        pluginName: NAME,
        sentence: 'Add the German words.',
        changeset,
      }),
    ]);
    registry.stop();
    expect(suggestions.list).toEqual([]);

    // Another mod opened: every suggestion goes.
    suggestions.add(PLUGIN, NAME, [{ sentence: 'Again.', changeset }]);
    expect(suggestions.list).toHaveLength(1);
    expect(await session.newProject()).toEqual({ ok: true });
    expect(suggestions.list).toEqual([]);
  });
});
