/**
 * Saplings grow into trees in Try it (B1172, ADR 0147 D12 as amended by A17): the grower asks the
 * terrain worker for the sapling's tree feature over the area's window and lays the blocks in;
 * no room, a huge mushroom and a vanilla sapling without the Minecraft folder are said. The worker
 * and the client are driven with fakes; one test runs the real engine through the worker host.
 */
import type { OutputFile } from '@msm/plugin-api';
import { GROW_TOOL } from '@msm/sim';
import * as terrain from '@msm/terrain';
import { describe, expect, it } from 'vitest';
import {
  type FeatureAtAnswer,
  type FeatureAtQuery,
  type FeatureAtSpotResult,
  TerrainClient,
  type WorkerInbound,
  type WorkerLike,
  type WorkerOutbound,
} from '../../../src/renderer/src/terrain/client';
import { createTerrainHost } from '../../../src/renderer/src/terrain/worker';
import { TryItArea, toSimFiles } from '../../../src/renderer/src/tryit/session-source';
import {
  FLOOR_SOIL,
  projectWorldgen,
  stateText,
  TreeWindow,
  treeGrowerFor,
} from '../../../src/renderer/src/tryit/trees';
import { demoOutputs, NS, TARGET } from './tryit-fixture';

const json = (path: string, contents: unknown): OutputFile =>
  ({ path, contents, layer: 'datapack' }) as OutputFile;

/** A tree feature of the project, as the lowering writes it. */
const MAPLE = {
  type: 'minecraft:tree',
  trunk_provider: { id: `${NS}:maple_log` },
  foliage_provider: { id: `${NS}:maple_leaves` },
  trunk_placer: {
    type: 'minecraft:straight_trunk_placer',
    base_height: 4,
    height_rand_a: 0,
    height_rand_b: 0,
  },
  foliage_placer: { type: 'minecraft:blob_foliage_placer', radius: 2, offset: 0, height: 3 },
  minimum_size: { type: 'minecraft:two_layers_feature_size' },
  decorators: [],
};

function outputs(): OutputFile[] {
  return [
    ...demoOutputs(),
    json(`msm/${NS}/block/maple_sapling.json`, {
      format: 1,
      type: 'sapling',
      tree: `${NS}:maple_tree`,
    }),
    json(`msm/${NS}/block/maple_log.json`, { format: 1 }),
    json(`msm/${NS}/block/maple_leaves.json`, { format: 1 }),
    json(`data/${NS}/worldgen/feature/maple_tree.json`, MAPLE),
  ];
}

const area = () =>
  new TryItArea({ files: toSimFiles(outputs()), target: TARGET, vanillaData: null });

/** A fake client: answers each query with `answer(query)`, and keeps the queries. */
function fakeClient(answer: (query: FeatureAtQuery) => FeatureAtSpotResult) {
  const asked: FeatureAtQuery[] = [];
  return {
    asked,
    client: {
      featureAt: async (query: FeatureAtQuery): Promise<FeatureAtAnswer> => {
        asked.push(query);
        return { result: answer(query), ms: 1 };
      },
    },
  };
}

/** Waits for the grower's answer. */
function grown(): { onGrown: () => void; done: Promise<void> } {
  let resolve = () => {};
  const done = new Promise<void>((r) => {
    resolve = r;
  });
  return { onGrown: () => resolve(), done };
}

const SPOT = { x: 10, y: 0, z: 10 };

function plantAt(made: TryItArea, name = `${NS}:maple_sapling`): void {
  const state = made.source.catalogue.defaultState(name);
  if (state === null || state === undefined) throw new Error(`no ${name}`);
  made.source.world.set(SPOT, made.source.catalogue.withProperties(state, { stage: '1' }));
}

const texts = (made: TryItArea) => made.source.lines.map((line) => line.text);

describe('the tree grower', () => {
  it('asks for the sapling’s tree over the area’s window and lays the blocks in', async () => {
    const made = area();
    plantAt(made);
    const { asked, client } = fakeClient((query) => ({
      placed: true,
      outcome: 'placed',
      changes: [0, 1, 2, 3].map((dy) => ({
        x: query.request.spot[0],
        y: query.request.spot[1] + dy,
        z: query.request.spot[2],
        state: `${NS}:maple_log`,
      })),
      notes: [],
    }));
    const wait = grown();
    made.source.setTreeGrower(treeGrowerFor(made, { client, onGrown: wait.onGrown }));
    made.source.act({ type: 'tool', tool: GROW_TOOL, pos: SPOT });
    await wait.done;
    const query = asked[0] as FeatureAtQuery;
    expect(query.request.feature).toBe(`${NS}:maple_tree`);
    expect(query.request.spot).toEqual([10, 0, 10]);
    expect(query.request.floor).toBe(FLOOR_SOIL);
    expect(query.project['worldgen/feature']?.[`${NS}:maple_tree`]).toEqual(MAPLE);
    const window = query.request.window;
    const at = (10 * window.sizeX + 10) as number;
    expect(window.palette[window.blocks[at] as number]).toContain(`${NS}:maple_sapling`);
    for (let dy = 0; dy < 4; dy += 1) {
      expect(made.source.world.get({ ...SPOT, y: dy })?.name).toBe(`${NS}:maple_log`);
    }
    expect(texts(made).some((text) => text.includes('grew into a tree (about right'))).toBe(true);
    made.dispose();
  });

  it('keeps the window in step with the area after the first Grow', async () => {
    const made = area();
    plantAt(made);
    const { asked, client } = fakeClient(() => ({
      placed: false,
      outcome: 'no_room',
      changes: [],
      notes: [],
    }));
    let waiting = grown();
    made.source.setTreeGrower(treeGrowerFor(made, { client, onGrown: () => waiting.onGrown() }));
    made.source.act({ type: 'tool', tool: GROW_TOOL, pos: SPOT });
    await waiting.done;
    expect(texts(made).at(-1)).toContain('has no room or no soil to grow into a tree here');
    // A block placed after the first Grow is in the next window.
    const ruby = made.source.catalogue.defaultState(`${NS}:ruby_block`);
    made.source.world.set({ x: 10, y: 3, z: 10 }, ruby ?? null);
    waiting = grown();
    made.source.act({ type: 'tool', tool: GROW_TOOL, pos: SPOT });
    await waiting.done;
    const window = (asked[1] as FeatureAtQuery).request.window;
    const index = (3 * window.sizeZ + 10) * window.sizeX + 10;
    expect(window.palette[window.blocks[index] as number]).toBe(`${NS}:ruby_block`);
    expect(asked[0]?.request.window.blocks[index]).toBe(0);
    made.dispose();
  });

  it('says a huge mushroom grows only in Minecraft, and leaves the sapling', async () => {
    const made = area();
    plantAt(made);
    const { client } = fakeClient(() => ({
      placed: false,
      outcome: 'not_drawn',
      changes: [],
      notes: [
        {
          kind: 'feature',
          type: 'minecraft:huge_red_mushroom',
          where: 'demo:maple_tree',
          drawnInstead: 'Huge mushrooms and fungi grow only in Minecraft.',
        },
      ],
    }));
    const wait = grown();
    made.source.setTreeGrower(treeGrowerFor(made, { client, onGrown: wait.onGrown }));
    made.source.act({ type: 'tool', tool: GROW_TOOL, pos: SPOT });
    await wait.done;
    const last = made.source.lines.at(-1);
    expect(last?.onlyInMinecraft).toBe(true);
    expect(last?.text).toContain('huge mushroom or fungus');
    expect(made.source.world.get(SPOT)?.name).toBe(`${NS}:maple_sapling`);
    made.dispose();
  });

  it('grows a vanilla sapling only with the Minecraft folder', async () => {
    const without = area();
    plantAt(without, 'minecraft:oak_sapling');
    const none = fakeClient(() => ({ placed: false, outcome: 'no_room', changes: [], notes: [] }));
    let wait = grown();
    without.source.setTreeGrower(
      treeGrowerFor(without, {
        client: none.client,
        readVanilla: async () => null,
        onGrown: wait.onGrown,
      }),
    );
    without.source.act({ type: 'tool', tool: GROW_TOOL, pos: SPOT });
    await wait.done;
    expect(none.asked).toHaveLength(0);
    expect(without.source.lines.at(-1)?.onlyInMinecraft).toBe(true);
    expect(without.source.lines.at(-1)?.text).toContain('set up the Minecraft folder');
    without.dispose();

    const made = area();
    plantAt(made, 'minecraft:oak_sapling');
    const { asked, client } = fakeClient(() => ({
      placed: false,
      outcome: 'no_room',
      changes: [],
      notes: [],
    }));
    wait = grown();
    const vanilla = { 'worldgen/feature': { 'minecraft:oak': MAPLE } };
    made.source.setTreeGrower(
      treeGrowerFor(made, {
        client,
        readVanilla: async (version) => ({
          version,
          files: vanilla,
          fileCount: 1,
          resolvedBiomeLists: null,
        }),
        onGrown: wait.onGrown,
      }),
    );
    made.source.act({ type: 'tool', tool: GROW_TOOL, pos: SPOT });
    await wait.done;
    expect(asked[0]?.request.feature).toBe('minecraft:oak');
    expect(asked[0]?.vanilla).toBe(vanilla);
    expect(asked[0]?.vanillaKey).toBe(`trees:${TARGET.mcVersion}`);
    made.dispose();
  });

  it('does not take a block with no tree to ask for', () => {
    const made = area();
    const grower = treeGrowerFor(made, { client: fakeClient(() => ({}) as never).client });
    expect(grower(SPOT, undefined)).toBe(false);
    made.source.world.set(SPOT, made.source.catalogue.defaultState(`${NS}:ruby_block`) ?? null);
    expect(grower(SPOT, undefined)).toBe(false);
    made.dispose();
  });

  it('reads the project’s worldgen files once per set of files', () => {
    const files = toSimFiles(outputs());
    const one = projectWorldgen(files, TARGET);
    expect(Object.keys(one.map['worldgen/feature'] ?? {})).toEqual([`${NS}:maple_tree`]);
    expect(projectWorldgen(files, TARGET)).toBe(one);
  });

  it('writes block states as the engine reads them', () => {
    expect(stateText(null)).toBe('minecraft:air');
    expect(stateText({ name: 'minecraft:oak_log', properties: { axis: 'y' } })).toBe(
      'minecraft:oak_log[axis=y]',
    );
    expect(
      stateText({
        name: 'minecraft:oak_leaves',
        properties: { persistent: 'false', distance: '7' },
      }),
    ).toBe('minecraft:oak_leaves[distance=7,persistent=false]');
  });
});

describe('a feature at a spot through the worker', () => {
  it('the client sends vanilla’s files once and the request, and takes the answer', async () => {
    const sent: WorkerInbound[] = [];
    const worker: WorkerLike = {
      postMessage(message) {
        sent.push(message);
        if (message.type !== 'featureAt') return;
        queueMicrotask(() =>
          worker.onmessage?.({
            data: {
              type: 'featureAt',
              token: message.token,
              result: { placed: false, outcome: 'no_room', changes: [], notes: [] },
              ms: 2,
            },
          }),
        );
      },
      onmessage: null,
      terminate() {},
    };
    const client = new TerrainClient({ createWorker: () => worker });
    const query: FeatureAtQuery = {
      request: {
        feature: 'minecraft:oak',
        spot: [1, 1, 1],
        window: {
          x0: 0,
          y0: 0,
          z0: 0,
          sizeX: 1,
          sizeY: 1,
          sizeZ: 1,
          palette: [],
          blocks: new Uint16Array(1),
        },
        seed: 0,
      },
      project: {},
      filesHash: 'h',
      vanilla: { 'worldgen/feature': {} },
      vanillaKey: 'trees:v',
    };
    const first = await client.featureAt(query);
    await client.featureAt(query);
    expect(first).toEqual({
      result: { placed: false, outcome: 'no_room', changes: [], notes: [] },
      ms: 2,
    });
    expect(sent.map((m) => m.type)).toEqual(['vanilla', 'featureAt', 'featureAt']);
    client.dispose();
    expect(await client.featureAt(query)).toBeNull();
  });

  it('the worker places the feature with the engine, keeping the files per hash', () => {
    const out: WorkerOutbound[] = [];
    const runs: (() => void)[] = [];
    const seen: unknown[] = [];
    const host = createTerrainHost(
      {
        ...terrain,
        placeFeatureAt: (request) => {
          seen.push(request.files);
          return terrain.placeFeatureAt(request);
        },
      },
      (message) => out.push(message),
      (run) => runs.push(run),
    );
    const blocks = new Uint16Array(16 * 16 * 16);
    for (let i = 0; i < 256; i += 1) blocks[i] = 1;
    const message = (token: number): WorkerInbound => ({
      type: 'featureAt',
      token,
      request: {
        feature: `${NS}:maple_tree`,
        spot: [8, 1, 8],
        window: {
          x0: 0,
          y0: 0,
          z0: 0,
          sizeX: 16,
          sizeY: 16,
          sizeZ: 16,
          palette: ['minecraft:air', 'minecraft:grass_block'],
          blocks,
        },
        seed: 0,
      },
      project: { 'worldgen/feature': { [`${NS}:maple_tree`]: MAPLE } },
      filesHash: 'p1',
      vanillaKey: null,
    });
    host.receive(message(1));
    host.receive(message(2));
    while (runs.length > 0) runs.shift()?.();
    expect(out.map((m) => m.type)).toEqual(['featureAt', 'featureAt']);
    const answer = out[0] as Extract<WorkerOutbound, { type: 'featureAt' }>;
    expect(answer.result?.placed).toBe(true);
    expect(answer.result?.changes.some((c) => c.state === `${NS}:maple_log`)).toBe(true);
    expect(seen[1]).toBe(seen[0]);
  });

  it('says so when vanilla’s files were not sent', () => {
    const out: WorkerOutbound[] = [];
    const host = createTerrainHost(
      terrain,
      (message) => out.push(message),
      (run) => run(),
    );
    host.receive({
      type: 'featureAt',
      token: 3,
      request: {
        feature: 'minecraft:oak',
        spot: [0, 0, 0],
        window: {
          x0: 0,
          y0: 0,
          z0: 0,
          sizeX: 1,
          sizeY: 1,
          sizeZ: 1,
          palette: [],
          blocks: new Uint16Array(1),
        },
        seed: 0,
      },
      project: {},
      filesHash: 'p',
      vanillaKey: 'missing',
    });
    const answer = out[0] as Extract<WorkerOutbound, { type: 'featureAt' }>;
    expect(answer.result).toBeNull();
    expect(answer.message).toContain('vanilla files');
  });

  it('grows the project’s tree end to end with the real engine, the window built once', async () => {
    const made = area();
    plantAt(made);
    const host = createTerrainHost(
      terrain,
      (message) => queueMicrotask(() => worker.onmessage?.({ data: message })),
      (run) => queueMicrotask(run),
    );
    const worker: WorkerLike = {
      postMessage: (message) => host.receive(message),
      onmessage: null,
      terminate() {},
    };
    const client = new TerrainClient({ createWorker: () => worker });
    const wait = grown();
    made.source.setTreeGrower(treeGrowerFor(made, { client, onGrown: wait.onGrown }));
    made.source.act({ type: 'tool', tool: GROW_TOOL, pos: SPOT });
    await wait.done;
    expect(made.source.world.get(SPOT)?.name).toBe(`${NS}:maple_log`);
    expect(made.source.world.get({ ...SPOT, y: 3 })?.name).toBe(`${NS}:maple_log`);
    let leaves = 0;
    for (const { state } of made.source.world.blocks()) {
      if (state.name === `${NS}:maple_leaves`) leaves += 1;
    }
    expect(leaves).toBeGreaterThan(10);
    // The window of the area (48 by 32 by 48) is built in one walk.
    const started = performance.now();
    const window = new TreeWindow(made.source.world);
    const ms = performance.now() - started;
    window.stop();
    if (process.env.TREES_SPEED === '1') console.log(`window built in ${ms.toFixed(1)} ms`);
    expect(window.palette.length).toBeGreaterThan(2);
    client.dispose();
    made.dispose();
  });
});
