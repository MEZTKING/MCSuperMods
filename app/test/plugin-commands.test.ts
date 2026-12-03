/**
 * Plugin commands (ADR 0137 D2 `commands` and `shortcuts`, D5, D7; B846): where they appear,
 * the keys they get, running one through the real registry and sandbox (the deadline and Stop
 * leave the plugin on), turning a plugin off, and the changeset seam's direct apply.
 */

import { createMemoryFileSystem } from '@msm/core';
import { describe, expect, it } from 'vitest';
import {
  applyPluginChangeset,
  collectPluginCommands,
  commandForKeys,
  elementMenuCommands,
  type PluginChangesetRequest,
  type PluginCommand,
  type PluginCommandMessage,
  PluginCommandRunner,
  type PluginPointEntry,
  pluginChangeItems,
} from '../src/renderer/src/commands/plugin-commands';
import { builtInPlugins } from '../src/renderer/src/plugins/built-in';
import { memoryStorageBackend } from '../src/renderer/src/plugins/host-services/storage';
import { startPluginRegistry } from '../src/renderer/src/plugins/registry';
import { commandEntries } from '../src/renderer/src/search/sources/commands';
import {
  keysLabel,
  keysOfEvent,
  normaliseKeys,
  shortcutRefusal,
} from '../src/renderer/src/shortcuts';
import type { PluginManifest } from '../src/shared/platform';
import { stubPluginsPlatform, vmWorkers } from './helpers/plugins-fixtures';
import { makePng } from './helpers/synthetic-jar';
import { newSession } from './session-fixture';

const point = (pluginId: string, data: Record<string, unknown>): PluginPointEntry => ({
  pluginId,
  entry: { data },
});

const NAMES = new Map([
  ['tools.one', 'Tool one'],
  ['tools.two', 'Tool two'],
]);

describe('collecting plugin commands', () => {
  it('places each command and names its plugin', () => {
    const { commands, notes } = collectPluginCommands({
      commands: [
        point('tools.one', { id: 'tools.one.palette', title: 'Only in the palette' }),
        point('tools.one', {
          id: 'tools.one.everywhere',
          title: 'Everywhere',
          words: ['all over'],
          description: 'Shows up in every place.',
          placement: ['palette', 'menu:help', 'menu:export', 'toolbar-more', 'element-menu'],
          kinds: ['minecraft:function'],
        }),
        point('tools.two', {
          id: 'tools.two.odd',
          title: 'Odd places',
          placement: ['menu:view', 'side-panel'],
        }),
      ],
      shortcuts: [],
      names: NAMES,
    });
    expect(commands.map((command) => [command.id, command.pluginName])).toEqual([
      ['tools.one.palette', 'Tool one'],
      ['tools.one.everywhere', 'Tool one'],
      ['tools.two.odd', 'Tool two'],
    ]);
    const everywhere = commands[1] as PluginCommand;
    expect(everywhere).toMatchObject({
      menus: ['help', 'export'],
      toolbarMore: true,
      elementKinds: ['minecraft:function'],
      words: ['all over'],
      description: 'Shows up in every place.',
    });
    expect(commands[0]).toMatchObject({ menus: [], toolbarMore: false, elementKinds: [] });
    expect(elementMenuCommands(commands, 'minecraft:function').map((c) => c.id)).toEqual([
      'tools.one.everywhere',
    ]);
    expect(elementMenuCommands(commands, 'msm:block')).toEqual([]);
    // An unknown menu or place is dropped, said on the card, and the command stays in the palette.
    expect(commands[2]).toMatchObject({ menus: [], toolbarMore: false });
    expect(notes.map((note) => [note.pluginId, note.code])).toEqual([
      ['tools.two', 'plugin.capability-unsupported'],
      ['tools.two', 'plugin.capability-unsupported'],
    ]);
    expect(notes[0]?.message).toContain('a menu called view');
  });

  it('keeps at most 50 commands a plugin', () => {
    const many = Array.from({ length: 55 }, (_, index) =>
      point('tools.one', { id: `tools.one.c${index}`, title: `Command ${index}` }),
    );
    const { commands, notes } = collectPluginCommands({
      commands: [...many, point('tools.two', { id: 'tools.two.x', title: 'Other' })],
      shortcuts: [],
      names: NAMES,
    });
    expect(commands.filter((command) => command.pluginId === 'tools.one')).toHaveLength(50);
    expect(commands.some((command) => command.id === 'tools.two.x')).toBe(true);
    expect(notes).toEqual([
      expect.objectContaining({ pluginId: 'tools.one', code: 'plugin.too-large' }),
    ]);
  });

  it('gives keys only when the app, the reserved list, the user and earlier plugins leave them', () => {
    const { commands, notes } = collectPluginCommands({
      commands: [
        point('tools.one', { id: 'tools.one.a', title: 'A' }),
        point('tools.one', { id: 'tools.one.b', title: 'B' }),
        point('tools.one', { id: 'tools.one.c', title: 'C' }),
        point('tools.one', { id: 'tools.one.d', title: 'D' }),
        point('tools.one', { id: 'tools.one.e', title: 'E' }),
        point('tools.two', { id: 'tools.two.a', title: 'Two A' }),
      ],
      shortcuts: [
        point('tools.one', { command: 'tools.one.a', keys: 'mod+shift+h' }),
        point('tools.one', { command: 'tools.one.b', keys: 'Mod+C' }),
        point('tools.one', { command: 'tools.one.c', keys: 'Ctrl+S' }),
        point('tools.one', { command: 'tools.one.d', keys: 'G' }),
        point('tools.one', { command: 'tools.one.e', keys: 'Mod+Alt+J' }),
        // Another plugin's command, and the same keys as tools.one.a.
        point('tools.one', { command: 'tools.two.a', keys: 'Mod+Shift+L' }),
        point('tools.two', { command: 'tools.two.a', keys: 'Cmd+Shift+H' }),
      ],
      names: NAMES,
      userKeys: { 'Mod+Alt+J': 'Jump' },
      modKey: 'Ctrl',
    });
    expect(commands.filter((command) => command.keys !== undefined)).toEqual([
      expect.objectContaining({ id: 'tools.one.a', keys: 'Mod+Shift+H' }),
    ]);
    expect(notes.map((note) => note.message)).toEqual([
      'Its command B asks for Ctrl+C, but it is kept for copy; it has no key.',
      'Its command C asks for Ctrl+S, but the app uses it for Save; it has no key.',
      'Its command D asks for G, but it would take a key used for typing; it has no key.',
      'Its command E asks for Ctrl+Alt+J, but you chose it for Jump; it has no key.',
      'It asks for Mod+Shift+L for a command it does not have (tools.two.a); no key is given.',
      'Its command Two A asks for Ctrl+Shift+H, but Tool one has it already; it has no key.',
    ]);
    expect(notes.every((note) => note.code === 'plugin.refused')).toBe(true);
    const press = { ctrlKey: true, metaKey: false, shiftKey: true, altKey: false };
    expect(
      commandForKeys(
        commands,
        keysOfEvent({ ...press, key: 'H', code: 'KeyH', defaultPrevented: false }),
      )?.id,
    ).toBe('tools.one.a');
    expect(
      commandForKeys(
        commands,
        keysOfEvent({ ...press, key: 'J', code: 'KeyJ', defaultPrevented: false }),
      ),
    ).toBeUndefined();
  });
});

describe('the search door rows', () => {
  it('finds a plugin command by its title and words, named as the plugin’s', () => {
    const entries = commandEntries({ plugins: [] }, [
      { id: 'save', title: 'Save' },
      {
        id: 'tools.board.hello',
        title: 'Say hello…',
        sentence: 'Says hello.',
        words: ['greet', 'wave'],
        plugin: 'tools.board',
      },
    ]);
    expect(entries[1]).toMatchObject({
      id: 'command:tools.board.hello',
      title: 'Say hello',
      plugin: 'tools.board',
      available: true,
    });
    expect(JSON.stringify(entries[1])).toContain('wave');
    expect(entries[0]?.plugin).toBeUndefined();
  });
});

describe('keys as names', () => {
  it('writes keys one way and reads key presses the same way', () => {
    expect(normaliseKeys('shift+ctrl+k')).toBe('Mod+Shift+K');
    expect(normaliseKeys('Alt+F7')).toBe('Alt+F7');
    expect(normaliseKeys('Mod++')).toBe('Mod+Plus');
    expect(normaliseKeys('Mod+Hyper+K')).toBeNull();
    expect(normaliseKeys('Mod+Shift+')).toBeNull();
    const base = { ctrlKey: false, metaKey: true, shiftKey: true, altKey: false };
    expect(keysOfEvent({ ...base, key: '!', code: 'Digit1', defaultPrevented: false })).toBe(
      'Mod+Shift+1',
    );
    expect(keysOfEvent({ ...base, key: 'Shift', code: 'ShiftLeft', defaultPrevented: false })).toBe(
      null,
    );
    expect(keysLabel('Mod+Shift+H', 'Cmd')).toBe('Cmd+Shift+H');
  });

  it('refuses the reserved keys, the app’s own and plain typing keys', () => {
    for (const keys of ['Mod+V', 'Mod+Shift+P', 'F5', 'Escape', 'Shift+A', 'Mod+0']) {
      expect(shortcutRefusal(keys), keys).not.toBeNull();
    }
    for (const keys of ['Mod+Shift+H', 'Alt+G', 'F8', 'Shift+F9']) {
      expect(shortcutRefusal(keys), keys).toBeNull();
    }
  });
});

// Running through the registry -----------------------------------------------------------------

const MANIFEST = {
  manifestVersion: 2,
  id: 'tools.board',
  name: 'Board tools',
  version: '1.0.0',
  apiVersion: '^1.31.0',
  main: 'main.js',
  schemas: [],
  capabilities: ['commands', 'shortcuts'],
  experimental: ['commands', 'shortcuts'],
  permissions: ['project:read', 'project:write'],
  data: 'data.json',
} as unknown as PluginManifest;

const BUNDLE = `
defineMsmPlugin({
  id: 'tools.board',
  apiVersion: '^1.31.0',
  contributes: {
    commands: [
      { id: 'tools.board.hello', title: 'Say hello', placement: ['toolbar-more', 'menu:help'],
        run() { return null; } },
      { id: 'tools.board.never', title: 'Never ends', run() { return new Promise(() => {}); } },
      { id: 'tools.board.mark', title: 'Mark it', placement: ['element-menu'],
        kinds: ['minecraft:function'],
        run(ctx) {
          return { changeset: { title: 'Mark ' + ctx.elementId, changes: [
            { op: 'set', elementId: ctx.elementId, path: ['lines', 1], value: 'say marked' },
          ] } };
        } },
    ],
  },
});
`;

const DATA = JSON.stringify({
  shortcuts: [
    { command: 'tools.board.hello', keys: 'Mod+Shift+H' },
    { command: 'tools.board.never', keys: 'Mod+C' },
  ],
});

async function setUp(options: { deadlineMs?: number; stopShownMs?: number } = {}) {
  const workers = vmWorkers();
  const { platform } = stubPluginsPlatform([
    { manifest: MANIFEST, main: BUNDLE, schemas: [], data: DATA },
  ]);
  const { session } = newSession(createMemoryFileSystem());
  await session.newProject();
  session.addElement({
    id: 'demo:greet',
    kind: 'minecraft:function',
    data: { lines: ['say hi'] },
  });
  const registry = await startPluginRegistry(platform, {
    builtIns: builtInPlugins,
    spawn: workers.spawn,
    appStorage: memoryStorageBackend(),
    heartbeat: false,
  });
  const said: PluginCommandMessage[] = [];
  const changes: PluginChangesetRequest[] = [];
  const runner = new PluginCommandRunner({
    caller: registry,
    context: () => ({ target: session.target, settings: {}, language: 'en-GB' }),
    applyChangeset: async (request) => {
      changes.push(request);
      return applyPluginChangeset(
        {
          snapshot: session.snapshot,
          knownKind: (kind) => session.registry.get(kind) !== undefined,
          applyChangeset: (items, label, apply) => session.applyChangeset(items, label, apply),
        },
        request,
        true,
      );
    },
    say: (message) => said.push(message),
    ...options,
  });
  const list = () =>
    collectPluginCommands({
      commands: registry.appPoints('commands'),
      shortcuts: registry.appPoints('shortcuts'),
      names: new Map(registry.states.map((state) => [state.id, state.name])),
    });
  const command = (id: string): PluginCommand => {
    const found = list().commands.find((entry) => entry.id === id);
    if (found === undefined) throw new Error(`No ${id}`);
    return found;
  };
  return { registry, session, runner, said, changes, list, command };
}

describe('running a plugin command', () => {
  it('lists the commands from the registry with their places and keys', async () => {
    const { registry, list } = await setUp();
    const { commands, notes } = list();
    expect(commands.map((entry) => [entry.id, entry.keys])).toEqual([
      ['tools.board.hello', 'Mod+Shift+H'],
      ['tools.board.never', undefined],
      ['tools.board.mark', undefined],
    ]);
    expect(commands[0]).toMatchObject({ toolbarMore: true, menus: ['help'] });
    expect(notes.map((note) => note.message)).toEqual([
      'Its command Never ends asks for Ctrl+C, but it is kept for copy; it has no key.',
    ]);
    registry.terminate();
  });

  it('runs a command and says nothing when it returns nothing', async () => {
    const { registry, runner, said, command } = await setUp();
    expect(await runner.run(command('tools.board.hello'))).toBe('done');
    expect(said).toEqual([]);
    expect(runner.running).toBeNull();
    registry.terminate();
  });

  it('stops a command that never returns and keeps the plugin on', async () => {
    const { registry, runner, said, command } = await setUp({ deadlineMs: 60 });
    expect(await runner.run(command('tools.board.never'))).toBe('too-slow');
    expect(said.at(-1)?.text).toContain('was stopped. Board tools is still on.');
    expect(registry.states[0]).toMatchObject({ state: 'loaded' });
    expect(registry.states[0]?.stopped).toBeUndefined();
    expect(await runner.run(command('tools.board.hello'))).toBe('done');
    registry.terminate();
  });

  it('shows Working… Stop after a while, and Stop leaves the plugin on', async () => {
    const { registry, runner, said, command } = await setUp({ stopShownMs: 20 });
    const seen: boolean[] = [];
    runner.subscribe(() => {
      if (runner.running !== null) seen.push(runner.running.showStop);
    });
    const run = runner.run(command('tools.board.never'));
    expect(runner.running?.showStop).toBe(false);
    // A second command waits for the first.
    expect(await runner.run(command('tools.board.hello'))).toBe('busy');
    await new Promise((resolve) => setTimeout(resolve, 40));
    expect(runner.running?.showStop).toBe(true);
    runner.running?.stop();
    expect(await run).toBe('stopped');
    expect(seen).toEqual([false, true]);
    expect(said.at(-1)?.text).toBe('Board tools: Never ends was stopped. Board tools is still on.');
    expect(registry.states[0]?.state).toBe('loaded');
    expect(await runner.run(command('tools.board.hello'))).toBe('done');
    registry.terminate();
  });

  it('runs on the element of its menu, and its change is one undo step', async () => {
    const { registry, session, runner, said, changes, command } = await setUp();
    expect(await runner.run(command('tools.board.mark'), 'demo:greet')).toBe('changed');
    expect(changes[0]?.changeset.title).toBe('Mark demo:greet');
    const greet = session.snapshot.project?.namespaces[0]?.elements.find(
      (element) => element.id === 'demo:greet',
    );
    expect(greet?.data).toEqual({ lines: ['say hi', 'say marked'] });
    expect(session.snapshot.undoLabel).toBe('Board tools: Mark demo:greet');
    expect(said.at(-1)).toEqual({
      kind: 'info',
      text: 'Board tools: Mark demo:greet.',
      undo: true,
    });
    session.undo();
    expect(
      session.snapshot.project?.namespaces[0]?.elements.find(
        (element) => element.id === 'demo:greet',
      )?.data,
    ).toEqual({ lines: ['say hi'] });
    registry.terminate();
  });

  it('takes the commands away at once when the plugin is turned off', async () => {
    const { registry, runner, list, command } = await setUp();
    const hello = command('tools.board.hello');
    await registry.unload('tools.board');
    expect(list().commands).toEqual([]);
    expect(await runner.run(hello)).toBe('failed');
    registry.terminate();
  });
});

describe('the changeset seam (B847: checked whole, then applied or shown first)', () => {
  const request = (changes: PluginChangesetRequest['changeset']['changes']) => ({
    command: {
      pluginId: 'tools.board',
      pluginName: 'Board tools',
      id: 'tools.board.x',
      title: 'X',
      words: [],
      menus: [],
      toolbarMore: false,
      elementKinds: [],
    },
    changeset: { title: 'Do it', changes },
  });

  async function session() {
    const made = newSession(createMemoryFileSystem()).session;
    await made.newProject();
    made.addElement({ id: 'demo:greet', kind: 'minecraft:function', data: { lines: ['say hi'] } });
    return {
      made,
      host: {
        snapshot: made.snapshot,
        knownKind: (kind: string) => made.registry.get(kind) !== undefined,
        applyChangeset: made.applyChangeset.bind(made),
      },
    };
  }

  it('refuses a plugin the user did not let change mods', async () => {
    const { made, host } = await session();
    const before = made.snapshot.project;
    const answer = await applyPluginChangeset(
      host,
      request([{ op: 'remove', elementId: 'demo:greet' }]),
      false,
    );
    expect(answer.kind).toBe('error');
    expect(answer.text).toContain('it was not allowed to');
    expect(made.snapshot.project).toBe(before);
  });

  it('refuses the whole change when one part does not fit', async () => {
    const { made, host } = await session();
    const before = made.snapshot.project;
    const answer = await applyPluginChangeset(
      host,
      request([
        { op: 'add', id: 'demo:new', kind: 'minecraft:function', data: { lines: [] } },
        { op: 'add', id: 'demo:odd', kind: 'tools:nothing', data: {} },
      ]),
      true,
    );
    expect(answer).toEqual({
      kind: 'error',
      code: 'plugin.refused',
      text: 'Board tools could not change your mod. MCSuperMods does not know tools:nothing. Nothing was changed.',
    });
    expect(made.snapshot.project).toBe(before);
  });

  it('turns adds, sets, renames and removals into session items', () => {
    const project = {
      name: 'demo',
      namespaces: [
        {
          name: 'demo',
          assets: [{ path: 'textures/a.png', mediaType: 'image/png' }],
          elements: [
            {
              id: 'demo:greet',
              kind: 'minecraft:function',
              formatVersion: 1,
              data: { lines: ['say hi'] },
              meta: { createdAt: '2026-01-01T00:00:00.000Z' },
            },
          ],
        },
      ],
    } as never;
    const bytes = makePng();
    const planned = pluginChangeItems(
      project,
      'tools.board',
      {
        title: 'Many',
        changes: [
          { op: 'set', elementId: 'demo:greet', path: ['extra', 'deep'], value: 1 },
          { op: 'unset', elementId: 'demo:greet', path: ['lines', 0] },
          { op: 'rename', elementId: 'demo:greet', to: 'demo:hello' },
          { op: 'add', id: 'demo:more', kind: 'minecraft:function', data: { lines: [] } },
          { op: 'remove', elementId: 'demo:more' },
          {
            op: 'write-asset',
            namespace: 'demo',
            path: 'textures/a.png',
            mediaType: 'image/png',
            bytes,
          },
          {
            op: 'write-asset',
            namespace: 'demo',
            path: 'textures/b.png',
            mediaType: 'image/png',
            bytes,
          },
        ],
      },
      () => true,
    );
    expect(planned.ok).toBe(true);
    if (!planned.ok) return;
    expect(planned.items.map((item) => item.op)).toEqual([
      'update',
      'update',
      'rename',
      'create',
      'delete',
      'asset',
    ]);
    expect(planned.items[0]?.after).toEqual({ lines: ['say hi'], extra: { deep: 1 } });
    expect(planned.items[1]?.before).toEqual({ lines: ['say hi'], extra: { deep: 1 } });
    expect(planned.items[1]?.after).toEqual({ lines: [], extra: { deep: 1 } });
    expect(planned.items[2]).toMatchObject({ from: 'demo:greet', to: 'demo:hello' });
    expect(planned.writes).toEqual([{ namespace: 'demo', path: 'textures/a.png', bytes }]);
    expect(
      pluginChangeItems(
        project,
        'tools.board',
        {
          title: 'Bag',
          changes: [{ op: 'remove-asset', namespace: 'demo', path: 'textures/a.png' }],
        },
        () => true,
      ).ok,
    ).toBe(false);
  });
});
