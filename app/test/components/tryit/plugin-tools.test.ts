/**
 * Try it tools from plugins (ADR 0137 D2 `tryItTools`, B856): a running plugin's tools are
 * collected with their plugin's name and picture; using one through the real registry and
 * sandbox asks the plugin's `use(hit, context)` with what the player points at and does the
 * actions in Try it's area, every line in What happened naming the plugin; an unknown action,
 * a bad argument or more than 64 actions refuse the whole use.
 */

import type { OutputFile } from '@msm/plugin-api';
import { holderOf, PLAYER, type PointedAt, SIM_TOOLS } from '@msm/sim';
import { afterEach, describe, expect, it } from 'vitest';
import { builtInPlugins } from '../../../src/renderer/src/plugins/built-in';
import { memoryStorageBackend } from '../../../src/renderer/src/plugins/host-services/storage';
import { startPluginRegistry } from '../../../src/renderer/src/plugins/registry';
import {
  checkTryItActions,
  collectTryItTools,
  type TryItToolHost,
  TryItToolUser,
  tryItHitOf,
} from '../../../src/renderer/src/tryit/plugin-tools';
import { TryItArea, toSimFiles } from '../../../src/renderer/src/tryit/session-source';
import { useTryItStore } from '../../../src/renderer/src/tryit/tryit-store';
import type { PluginManifest } from '../../../src/shared/platform';
import { stubPluginsPlatform, vmWorkers } from '../../helpers/plugins-fixtures';
import { demoOutputs, NS, TARGET } from './tryit-fixture';

afterEach(() => {
  useTryItStore.getState().close();
});

// Collecting and checking -----------------------------------------------------------------------

const fakeHost = (
  entries: { pluginId: string; data: Record<string, unknown> }[],
  pictures: Record<string, Record<string, string>> = {},
): TryItToolHost => ({
  subscribe: () => () => {},
  states: [
    { id: 'tools.one', name: 'Tool one' },
    { id: 'tools.two', name: 'Tool two' },
  ],
  appPoints: () => entries.map(({ pluginId, data }) => ({ pluginId, entry: { data } })),
  pictures: (pluginId) => pictures[pluginId] ?? {},
  callApp: async () => [],
  userAction: () => 'action-1',
});

describe('collecting Try it tools', () => {
  it('names each tool with its plugin and finds its picture, else a stand-in', () => {
    const tools = collectTryItTools(
      fakeHost(
        [
          {
            pluginId: 'tools.one',
            data: { id: 'tools.one.tower', name: 'Tower', picture: 'tower.png' },
          },
          {
            pluginId: 'tools.one',
            data: { id: 'tools.one.none', name: 'No picture', picture: 'gone.png' },
          },
          { pluginId: 'tools.two', data: { id: 'tools.two.wave', name: 'Wave' } },
          // No name, or an id given twice: left out.
          { pluginId: 'tools.two', data: { id: 'tools.two.nameless' } },
          { pluginId: 'tools.two', data: { id: 'tools.one.tower', name: 'Again' } },
        ],
        { 'tools.one': { 'tower.png': 'iVBORw0KGgo=' } },
      ),
    );
    expect(tools.map((tool) => [tool.id, tool.name, tool.pluginName])).toEqual([
      ['tools.one.tower', 'Tower', 'Tool one'],
      ['tools.one.none', 'No picture', 'Tool one'],
      ['tools.two.wave', 'Wave', 'Tool two'],
    ]);
    expect(tools[0]?.picture).toBe('data:image/png;base64,iVBORw0KGgo=');
    expect(tools[1]?.picture).toBeUndefined();
  });
});

describe('checking a tool’s answer', () => {
  it('takes every action of the simulator’s list', () => {
    const actions = [
      { type: 'place_block', x: 1, y: 0, z: 1, block: 'minecraft:oak_log[axis=x]' },
      { type: 'break_block', x: 1, y: 0, z: 1, drop: false },
      { type: 'summon', x: 1, y: 0, z: 1, entity: 'demo:golem', data: { Tags: ['a'] } },
      { type: 'run_function', function: 'demo:greet' },
      { type: 'lightning', x: 1, y: 0, z: 1 },
      { type: 'say', text: 'Hello' },
    ];
    expect(checkTryItActions(actions)).toEqual({ ok: true, actions });
  });

  it('refuses an unknown action, bad arguments, a non-list and more than 64 actions', () => {
    const refused = (value: unknown) => checkTryItActions(value);
    expect(refused([{ type: 'say', text: 'Hi' }, { type: 'fly' }])).toMatchObject({
      ok: false,
      code: 'plugin.bad-request',
      reason: 'asked for "fly" (action 2), which Try it cannot do',
    });
    for (const bad of [
      { type: 'place_block', x: 1.5, y: 0, z: 1, block: 'stone' },
      { type: 'place_block', x: 1, y: 0, z: 1, block: 'stone run say hi' },
      { type: 'place_block', x: 1, y: 0, z: 1, block: 'chest{Items:[]}' },
      { type: 'summon', x: 1, y: 0, z: 1, entity: 'pig\nsay hi' },
      { type: 'summon', x: 1, y: 0, z: 1, entity: 'pig', data: { a: null } },
      { type: 'run_function', function: 'greet' },
      { type: 'say', text: 'x'.repeat(257) },
      { type: 'say', text: '   ' },
      { type: 'break_block', x: 1, y: 0, z: 1, drop: 'yes' },
      { type: 'lightning', x: 1, y: 0 },
      'say hi',
    ]) {
      expect(refused([bad]), JSON.stringify(bad)).toMatchObject({
        ok: false,
        code: 'plugin.bad-request',
      });
    }
    expect(refused({ type: 'say', text: 'Hi' })).toMatchObject({
      ok: false,
      code: 'plugin.bad-request',
    });
    const many = Array.from({ length: 65 }, () => ({ type: 'say', text: 'Hi' }));
    expect(refused(many)).toMatchObject({ ok: false, code: 'plugin.too-large' });
    expect(refused(many.slice(0, 64))).toMatchObject({ ok: true });
  });

  it('uses the Lightning tool the simulator lists', () => {
    expect(SIM_TOOLS.some((tool) => tool.id === 'lightning')).toBe(true);
  });
});

// A session: the real registry, sandbox and area ------------------------------------------------

const MANIFEST = {
  manifestVersion: 2,
  id: 'tools.board',
  name: 'Board tools',
  version: '1.0.0',
  apiVersion: '^1.31.0',
  main: 'main.js',
  schemas: [],
  capabilities: ['tryItTools'],
  experimental: ['tryItTools'],
  permissions: [],
} as unknown as PluginManifest;

const BUNDLE = `
defineMsmPlugin({
  id: 'tools.board',
  apiVersion: '^1.31.0',
  contributes: {
    tryItTools: [
      { id: 'tools.board.tower', name: 'Tower', picture: 'tower.png',
        use(hit, ctx) {
          if (hit.block === undefined) return [{ type: 'say', text: 'Point at a block.' }];
          const { x, y, z } = hit.block;
          return [
            { type: 'place_block', x, y: y + 1, z, block: '${NS}:ruby_block' },
            { type: 'place_block', x, y: y + 2, z, block: '${NS}:ruby_block' },
            { type: 'say', text: 'A tower on ' + hit.block.id + ' (' + ctx.language + ')' },
          ];
        } },
      { id: 'tools.board.clear', name: 'Clear', use(hit) {
          return [{ type: 'break_block', x: hit.block.x, y: hit.block.y, z: hit.block.z, drop: false }];
        } },
      { id: 'tools.board.mob', name: 'Mob', use(hit) {
          return [{ type: 'summon', x: hit.block.x, y: hit.block.y + 1, z: hit.block.z, entity: '${NS}:golem' }];
        } },
      { id: 'tools.board.fly', name: 'Fly', use() {
          return [{ type: 'say', text: 'Up we go' }, { type: 'fly' }];
        } },
      { id: 'tools.board.many', name: 'Many', use() {
          return Array.from({ length: 65 }, () => ({ type: 'say', text: 'Hi' }));
        } },
      { id: 'tools.board.slow', name: 'Slow', use() { return new Promise(() => {}); } },
      { id: 'tools.board.fn', name: 'Greet', use() {
          return [{ type: 'run_function', function: '${NS}:greet' }];
        } },
      { id: 'tools.board.bolt', name: 'Bolt', use(hit) {
          return [{ type: 'lightning', x: hit.block.x, y: hit.block.y, z: hit.block.z }];
        } },
    ],
  },
});
`;

/** `demo:greet`, which tags the player. */
function greetFunction(): OutputFile {
  return {
    path: `data/${NS}/${TARGET.folders.data.function as string}/greet.mcfunction`,
    contents: new TextEncoder().encode('tag @s add greeted\n'),
    layer: 'datapack',
  } as OutputFile;
}

async function setUp() {
  const workers = vmWorkers();
  const { platform } = stubPluginsPlatform([{ manifest: MANIFEST, main: BUNDLE, schemas: [] }]);
  const registry = await startPluginRegistry(platform, {
    builtIns: builtInPlugins,
    spawn: workers.spawn,
    appStorage: memoryStorageBackend(),
    heartbeat: false,
  });
  const area = new TryItArea({
    files: toSimFiles([...demoOutputs(), greetFunction()]),
    target: TARGET,
    vanillaData: null,
  });
  const source = area.source;
  source.functions.runLine(`setblock 3 0 3 ${NS}:ruby_block`, { quiet: true });
  const user = new TryItToolUser(registry);
  const tools = collectTryItTools(registry);
  const at: PointedAt = {
    kind: 'block',
    block: {
      pos: { x: 3, y: 0, z: 3 },
      face: 'up',
      hit: { x: 0.5, y: 1, z: 0.5 },
      point: { x: 3.5, y: 1, z: 3.5 },
      distance: 2,
      box: 0,
    },
  };
  const use = (id: string) => {
    const tool = tools.find((candidate) => candidate.id === id);
    if (tool === undefined) throw new Error(`No tool ${id}`);
    return user.use({
      tool,
      at,
      source: () => source,
      context: { target: TARGET, settings: {}, language: 'en-GB' },
    });
  };
  const lines = () => area.whatHappened.map((line) => line.text);
  return { registry, area, source, tools, use, lines };
}

describe('using a plugin’s Try it tool', () => {
  it('shows the tools with the plugin’s name (a stand-in for a picture the host did not read)', async () => {
    const { registry, tools, area } = await setUp();
    expect(tools.map((tool) => [tool.id, tool.pluginName])).toContainEqual([
      'tools.board.tower',
      'Board tools',
    ]);
    expect(tools[0]?.picture).toBeUndefined();
    area.dispose();
    registry.terminate();
  });

  it('does the actions in the area and names the plugin in What happened', async () => {
    const { registry, area, source, use, lines } = await setUp();
    expect(await use('tools.board.tower')).toBe('done');
    expect(source.world.get({ x: 3, y: 1, z: 3 })?.name).toBe(`${NS}:ruby_block`);
    expect(source.world.get({ x: 3, y: 2, z: 3 })?.name).toBe(`${NS}:ruby_block`);
    expect(lines()).toContain(`Board tools: A tower on ${NS}:ruby_block (en-GB)`);
    expect(
      lines().filter((line) => line.startsWith('Board tools: Changed the block')),
    ).toHaveLength(2);
    expect(await use('tools.board.clear')).toBe('done');
    expect(source.world.get({ x: 3, y: 0, z: 3 })).toBeNull();
    area.dispose();
    registry.terminate();
  });

  it('summons a project mob and strikes lightning, naming the plugin', async () => {
    const { registry, area, source, use, lines } = await setUp();
    expect(await use('tools.board.mob')).toBe('done');
    expect(source.entities.count).toBe(1);
    expect(lines().some((line) => line.startsWith('Board tools: Summoned new'))).toBe(true);
    expect(await use('tools.board.bolt')).toBe('done');
    expect(lines()).toContain('Board tools strikes lightning at 3, 0, 3.');
    expect(lines()).toContain('Lightning struck Ruby Block.');
    expect(await use('tools.board.fn')).toBe('done');
    expect(lines()).toContain(`Board tools runs the function ${NS}:greet.`);
    expect(lines()).toContain(`Ran 1 command from function ${NS}:greet.`);
    expect(source.functions.state.tags.get(holderOf(PLAYER))?.has('greeted')).toBe(true);
    area.dispose();
    registry.terminate();
  });

  it('refuses an unknown action or more than 64, doing nothing of it', async () => {
    const { registry, area, use, lines } = await setUp();
    expect(await use('tools.board.fly')).toBe('refused');
    expect(lines()).toContain(
      'Board tools: Fly asked for "fly" (action 2), which Try it cannot do; nothing was done.',
    );
    // The line before the unknown action was not said either.
    expect(lines()).not.toContain('Board tools: Up we go');
    expect(await use('tools.board.many')).toBe('refused');
    expect(lines()).toContain(
      'Board tools: Many asked for 65 actions at once; at most 64 are allowed; nothing was done.',
    );
    expect(lines()).not.toContain('Board tools: Hi');
    area.dispose();
    registry.terminate();
  });

  it('says so when a tool does not answer in time, and takes one use at a time', async () => {
    const { registry, area, use, lines } = await setUp();
    const slow = use('tools.board.slow');
    expect(await use('tools.board.tower')).toBe('busy');
    expect(lines()).toContain('Board tools: Slow is still working.');
    expect(await slow).toBe('failed');
    expect(lines()).toContain('Board tools: Slow took too long to answer; nothing was done.');
    area.dispose();
    registry.terminate();
  }, 10_000);

  it('gives the plugin what the player points at', () => {
    const area = new TryItArea({
      files: toSimFiles(demoOutputs()),
      target: TARGET,
      vanillaData: null,
    });
    area.source.functions.runLine(`setblock 2 0 2 ${NS}:ruby_block`, { quiet: true });
    const hit = tryItHitOf(area.source, {
      kind: 'block',
      block: {
        pos: { x: 2, y: 0, z: 2 },
        face: 'north',
        hit: { x: 0.5, y: 0.5, z: 0 },
        point: { x: 2.5, y: 0.5, z: 2 },
        distance: 2,
        box: 0,
      },
    });
    expect(hit.block).toEqual({ x: 2, y: 0, z: 2, id: `${NS}:ruby_block`, face: 'north' });
    expect(Number.isInteger(hit.player.x)).toBe(true);
    // The grid's floor is no block.
    const floor = tryItHitOf(area.source, {
      kind: 'block',
      block: {
        pos: { x: 2, y: -1, z: 2 },
        face: 'up',
        hit: { x: 0.5, y: 1, z: 0.5 },
        point: { x: 2.5, y: 0, z: 2.5 },
        distance: 2,
        box: 0,
      },
    });
    expect(floor.block).toBeUndefined();
    area.dispose();
  });
});
