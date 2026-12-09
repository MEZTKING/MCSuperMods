import { readFile } from 'node:fs/promises';
import type { BuildingFacts } from '@msm/plugin-api';
import { beforeAll, describe, expect, it } from 'vitest';
import { type PackedBuildingFacts, unpackBuildingFacts } from '../src/building-facts/index';
import { target, vendored } from '../src/index';

/** mcmeta's block list: `[properties, defaults]` by block id without its namespace. */
type BlockList = Record<string, [Record<string, string[]>, Record<string, string>]>;

/** What the game makes of 84:1, a jukebox with a record: the pair the targets differ at. */
const JUKEBOX_WITH_RECORD = 'minecraft:jukebox[has_record=true,playlist_mode=false]';
const STATUS_KEY = 'status';

let facts: BuildingFacts;
let blocks: BlockList;

beforeAll(async () => {
  const load = target.loadBuildingFacts;
  if (load === undefined) throw new Error('the target has no loadBuildingFacts');
  facts = await load();
  blocks = JSON.parse(await readFile(vendored.mcmetaBlocks, 'utf8')) as BlockList;
});

/** Why `state` is not a full state of the target's block list, or `undefined` when it is one. */
function fault(state: string): string | undefined {
  const match = /^minecraft:([a-z0-9_]+)(?:\[(.+)\])?$/.exec(state);
  const entry = match === null ? undefined : blocks[match[1] as string];
  if (match === null || entry === undefined) return `${state}: no such block`;
  const [allowed] = entry;
  const pairs = (match[2] ?? '').split(',').filter((pair) => pair !== '');
  const keys = pairs.map((pair) => pair.split('=')[0] as string);
  if (keys.join() !== Object.keys(allowed).sort().join()) {
    return `${state}: not every property, sorted`;
  }
  for (const pair of pairs) {
    const [key, value] = pair.split('=') as [string, string];
    if (allowed[key]?.includes(value) !== true) return `${state}: no ${key}=${value}`;
  }
  return undefined;
}

function faults(states: Iterable<string>): string[] {
  return [...new Set(states)].map(fault).filter((found) => found !== undefined);
}

describe('the building facts', () => {
  it('load once, through a hook that copies of the target do not carry', async () => {
    expect(await target.loadBuildingFacts?.()).toBe(facts);
    expect(Object.keys(target)).not.toContain('loadBuildingFacts');
    const { migrateFrom: _migrate, javaProject: _java, loadJavaProject: _load, ...rest } = target;
    expect(() => structuredClone(rest)).not.toThrow();
  });

  it('names a state of the target for every id and data pair', () => {
    const { table } = facts.legacyBlocks;
    expect(Object.keys(table)).toHaveLength(4096);
    for (let id = 0; id < 256; id++) {
      for (let data = 0; data < 16; data++) expect(table[`${id}:${data}`]).toBeDefined();
    }
    expect(faults(Object.values(table))).toEqual([]);
    expect(table['0:0']).toBe('minecraft:air');
    expect(table['1:1']).toBe('minecraft:granite');
    expect(table['17:6']).toBe('minecraft:birch_log[axis=x]');
    expect(table['255:0']).toBe('minecraft:structure_block[mode=save]');
    const blocksNamed = Object.values(table).filter((state) => state !== 'minecraft:air');
    expect(blocksNamed).toHaveLength(4032);
    expect(new Set(Object.values(table)).size).toBe(1581);
  });

  it('gives the jukebox with a record as this target has it', () => {
    expect(facts.legacyBlocks.table['84:1']).toBe(JUKEBOX_WITH_RECORD);
  });

  it('names a state of the target for every block entity case', () => {
    const cases = facts.legacyBlocks.blockEntityCases;
    for (const rule of cases) expect(faults(Object.values(rule.states))).toEqual([]);
    const byId = (id: number) => {
      const rule = cases.find((candidate) => candidate.ids.includes(id));
      if (rule === undefined) throw new Error(`no case for ${id}`);
      return rule;
    };
    expect(cases.flatMap((rule) => rule.ids).sort((a, b) => a - b)).toEqual([
      25, 26, 140, 144, 176, 177,
    ]);
    const bed = byId(26);
    expect(bed.fields).toEqual(['color']);
    expect(Object.keys(bed.states)).toHaveLength(256);
    expect(bed.states['0|14']).toBe('minecraft:red_bed[facing=south,occupied=false,part=foot]');
    expect(bed.states['8|0']).toBe('minecraft:white_bed[facing=south,occupied=false,part=head]');
    expect(bed.states['3|11']).toBe(
      facts.legacyBlocks.table['26:3']?.replace('red_bed', 'blue_bed'),
    );
    const skull = byId(144);
    expect(skull.fields).toEqual(['SkullType']);
    expect(skull.properties).toEqual({ Rot: 'rotation' });
    expect(Object.keys(skull.states)).toHaveLength(30);
    expect(skull.states['1|1']).toBe('minecraft:wither_skeleton_skull[powered=false,rotation=0]');
    expect(skull.states['3|5']).toBe('minecraft:dragon_wall_head[facing=south,powered=false]');
    const pot = byId(140);
    expect(pot.fields).toEqual(['Item', 'Data']);
    expect(Object.keys(pot.states)).toHaveLength(21);
    expect(pot.states['*|minecraft:red_flower,2']).toBe('minecraft:potted_allium');
    expect(pot.states['*|minecraft:sapling,5']).toBe('minecraft:potted_dark_oak_sapling');
    expect(byId(176).fields).toEqual(['Base']);
    expect(byId(176).states['4|1']).toBe('minecraft:red_banner[rotation=4]');
    expect(byId(177).states['5|15']).toBe('minecraft:white_wall_banner[facing=east]');
    const note = byId(25);
    expect(note.fields).toEqual(['note', 'powered']);
    expect(note.states['*|24,1']).toBe(
      'minecraft:note_block[instrument=harp,note=24,powered=true]',
    );
    expect(note.states['*|7,']).toBe(note.states['*|7,0']);
  });

  it('names the old block entity ids, with and without a namespace', () => {
    const ids = facts.legacyBlocks.blockEntityIds;
    expect(Object.keys(ids)).toHaveLength(48);
    expect(ids.Chest?.id).toBe('minecraft:chest');
    expect(ids.Chest?.fields).toBeUndefined();
    expect(ids.MobSpawner?.id).toBe('minecraft:mob_spawner');
    expect(ids.Trap?.id).toBe('minecraft:dispenser');
    expect(ids['minecraft:noteblock']).toMatchObject({
      id: null,
      fields: { note: null, powered: null },
    });
    expect(ids.FlowerPot?.id).toBeNull();
    expect(ids.Skull?.fields).toEqual({ Rot: null, SkullType: null });
    expect(ids['minecraft:banner']?.fields).toEqual({ Base: null });
    expect(ids['minecraft:furnace']?.forms.CookTime?.to).toBe('{cooking_time_spent:50}');
    expect(ids.Sign?.forms.Text2?.to).toContain('front_text');
    const states = Object.values(ids).flatMap((entry) =>
      Object.values(entry.forms).flatMap((field) =>
        field.state === undefined ? [] : [field.state],
      ),
    );
    expect(states.length).toBeGreaterThan(0);
    expect(faults(states)).toEqual([]);
  });

  it('names a state of the target for every old named state', () => {
    const named = facts.legacyNamedStates;
    expect(Object.keys(named)).toHaveLength(5485);
    expect(faults(Object.values(named))).toEqual([]);
    expect(named['minecraft:log[axis=x,variant=birch]']).toBe('minecraft:birch_log[axis=x]');
    expect(named['minecraft:stone[variant=granite]']).toBe('minecraft:granite');
    expect(named['minecraft:stone_slab[half=top,variant=stone]']).toBe(
      'minecraft:smooth_stone_slab[type=top,waterlogged=false]',
    );
    expect(named['minecraft:air']).toBe('minecraft:air');
  });

  it("has the renames the game makes, each to a block of the target, with the name's last data version", () => {
    for (const { from, to } of facts.renames) {
      expect(from).toMatch(/^minecraft:/);
      if (to !== null) expect(blocks[to.slice('minecraft:'.length)], to).toBeDefined();
    }
    expect([...facts.renames].sort((a, b) => (a.from < b.from ? -1 : 1))).toEqual(facts.renames);
    const expected: [string, string, number][] = [
      ['grass_path', 'dirt_path', 2586],
      ['grass', 'short_grass', 3578],
      ['chain', 'iron_chain', 4440],
      ['sign', 'oak_sign', 1631],
      ['wall_sign', 'oak_wall_sign', 1631],
      ['stone_slab', 'smooth_stone_slab', 1631],
    ];
    for (const [from, to, lastDataVersion] of expected) {
      expect(facts.renames).toContainEqual({
        from: `minecraft:${from}`,
        to: `minecraft:${to}`,
        lastDataVersion,
      });
    }
    for (const { lastDataVersion } of facts.renames) {
      expect(lastDataVersion).toBeLessThan(target.dataVersion);
    }
  });

  it('describes the save format', () => {
    const { save } = facts;
    expect(save.statusKey).toBe(STATUS_KEY);
    expect(save.fullStatus).toBe('minecraft:full');
    expect(save.heightmaps).toEqual([
      'MOTION_BLOCKING',
      'MOTION_BLOCKING_NO_LEAVES',
      'OCEAN_FLOOR',
      'WORLD_SURFACE',
    ]);
    expect(save.oldestDataVersion).toBe(2844);
    expect(save.folders.current['minecraft:the_nether']).toEqual({
      region: 'dimensions/minecraft/the_nether/region',
      entities: 'dimensions/minecraft/the_nether/entities',
      poi: 'dimensions/minecraft/the_nether/poi',
    });
    expect(save.folders.older['minecraft:overworld']?.region).toBe('region');
    expect(save.folders.older['minecraft:the_end']?.poi).toBe('DIM1/poi');
    expect(save.folders.bukkit['minecraft:the_nether']).toEqual({
      worldSuffix: '_nether',
      region: 'DIM-1/region',
      entities: 'DIM-1/entities',
      poi: 'DIM-1/poi',
    });
    for (const layout of Object.values(save.folders)) {
      expect(Object.keys(layout).sort()).toEqual([
        'minecraft:overworld',
        'minecraft:the_end',
        'minecraft:the_nether',
      ]);
    }
    expect(save.write).toEqual({
      removedFromEverySection: ['BlockLight', 'SkyLight'],
      removedFromChunk: ['Heightmaps'],
      chunkBytes: { isLightOn: 0 },
      poiSectionsKey: 'Sections',
      poiSectionBytes: { Valid: 0 },
      blockEntitiesKey: 'block_entities',
      entitiesKey: 'Entities',
      blockEntity: { emptyCompounds: ['components'], bytes: { keepPacked: 0 } },
    });
  });

  it('describes place template, with turns and mirrors about the origin', () => {
    const { placeTemplate } = facts;
    expect(placeTemplate.maxChunksPerForceload).toBe(256);
    expect(placeTemplate.entriesPerPart).toBe(50_000);
    expect(placeTemplate.needsLoadedChunks).toBe(true);
    const moved = (map: { x: readonly [number, number]; z: readonly [number, number] }) => [
      map.x[0] * 2 + map.x[1] * 5,
      map.z[0] * 2 + map.z[1] * 5,
    ];
    // (x, z) = (2, 5)
    expect(moved(placeTemplate.rotations.clockwise_90)).toEqual([-5, 2]);
    expect(moved(placeTemplate.rotations['180'])).toEqual([-2, -5]);
    expect(moved(placeTemplate.rotations.counterclockwise_90)).toEqual([5, -2]);
    expect(moved(placeTemplate.mirrors.left_right)).toEqual([2, -5]);
    expect(moved(placeTemplate.mirrors.front_back)).toEqual([-2, 5]);
  });

  it('gives the same place template facts as plain target facts (plugin API 1.45.0)', () => {
    // A building's lowering reads `target.placeTemplate`: it sees no hook, and a copy of the
    // target's facts must still carry them.
    expect(target.placeTemplate).toEqual(facts.placeTemplate);
    expect(Object.keys(target)).toContain('placeTemplate');
    expect(structuredClone(target.placeTemplate)).toEqual(facts.placeTemplate);
  });

  it('sorts every full block into the building blocks or a reason', () => {
    const { blocks: allowed, leftOut } = facts.buildingBlocks;
    expect([...allowed].sort()).toEqual(allowed);
    for (const name of [...allowed, ...Object.keys(leftOut)]) {
      expect(blocks[name.slice('minecraft:'.length)], name).toBeDefined();
    }
    expect(allowed.filter((name) => name in leftOut)).toEqual([]);
    expect(allowed).toContain('minecraft:stone');
    expect(allowed).toContain('minecraft:white_concrete');
    expect(allowed).toContain('minecraft:oak_planks');
    expect(allowed).not.toContain('minecraft:glass');
    expect(leftOut['minecraft:sand']).toBe('falls');
    expect(leftOut['minecraft:white_concrete_powder']).toBe('falls');
    expect(leftOut['minecraft:glowstone']).toBe('glows');
    expect(leftOut['minecraft:furnace']).toBe('block_entity');
    expect(leftOut['minecraft:bedrock']).toBe('not_obtainable');
    expect(leftOut['minecraft:copper_block']).toBe('burns_out');
    expect(leftOut['minecraft:fire_coral_block']).toBe('burns_out');
    expect(leftOut['minecraft:waxed_copper_block']).toBeUndefined();
  });
});

describe('unpackBuildingFacts', () => {
  it('fills in defaults, sums the differences and multiplies the properties out', () => {
    const packed: PackedBuildingFacts = {
      stateBlocks: 'air lamp slab',
      stateSets: ['', '|lit=true', 'type=top|type=top,wet=true'],
      stateSetOf: [0, 1, 2],
      stateDefaults: ['', 'lit=false', 'type=bottom,wet=false'],
      stateDefaultOf: [0, 1, 2],
      // 0 air, 1 lamp, 2 lit lamp, 3 top slab, 4 wet top slab
      table: [0, 2, -1, 3, ...new Array<number>(26 * 16 - 4).fill(0), -3, 0, -1],
      cases: {
        bed: ['0\n1', [3, 0]],
        skull: ['', []],
        flowerPot: ['', []],
        banner: ['', []],
        note: ['', []],
      },
      named: [
        ['old_air', []],
        [
          'old_slab',
          [
            ['half', 'bottom', 'top'],
            ['wet', 'false', 'true'],
          ],
        ],
      ],
      namedStates: [0, 0, 0, 3, 1],
      renames: [
        ['gone', null, 10],
        ['path', 'slab', 20],
      ],
      blockEntityIds: { Lamp: { id: null, forms: {} } },
      save: ['Status', 'full', ['A'], 'somewhere/overworld/region'],
      blocks: 'lamp slab',
      leftOut: { falls: 'air', glows: 'lamp' },
    };
    const facts = unpackBuildingFacts(packed);
    const { table, blockEntityCases } = facts.legacyBlocks;
    expect([table['0:0'], table['0:1'], table['0:2'], table['0:3']]).toEqual([
      'minecraft:air',
      'minecraft:lamp[lit=true]',
      'minecraft:lamp[lit=false]',
      'minecraft:slab[type=top,wet=true]',
    ]);
    // The "bed" at 26:0 and 26:1 is a lamp; 26:2 is air and gets no case.
    expect([table['26:0'], table['26:1'], table['26:2']]).toEqual([
      'minecraft:lamp[lit=false]',
      'minecraft:lamp[lit=false]',
      'minecraft:air',
    ]);
    expect(blockEntityCases[0]).toEqual({
      ids: [26],
      fields: ['color'],
      states: {
        '0|0': 'minecraft:slab[lit=false]',
        '0|1': 'minecraft:slab[lit=false]',
        '1|0': 'minecraft:slab[lit=false]',
        '1|1': 'minecraft:slab[lit=false]',
      },
    });
    expect(blockEntityCases[1]).toEqual({
      ids: [144],
      fields: ['SkullType'],
      states: {},
      properties: { Rot: 'rotation' },
    });
    expect(facts.legacyNamedStates).toEqual({
      'minecraft:old_air': 'minecraft:air',
      'minecraft:old_slab[half=bottom,wet=false]': 'minecraft:air',
      'minecraft:old_slab[half=bottom,wet=true]': 'minecraft:air',
      'minecraft:old_slab[half=top,wet=false]': 'minecraft:slab[type=top,wet=false]',
      'minecraft:old_slab[half=top,wet=true]': 'minecraft:slab[type=top,wet=true]',
    });
    expect(facts.renames).toEqual([
      { from: 'minecraft:gone', to: null, lastDataVersion: 10 },
      { from: 'minecraft:path', to: 'minecraft:slab', lastDataVersion: 20 },
    ]);
    expect(facts.buildingBlocks).toEqual({
      blocks: ['minecraft:lamp', 'minecraft:slab'],
      leftOut: { 'minecraft:air': 'falls', 'minecraft:lamp': 'glows' },
    });
    expect(facts.regionFolder).toBe('somewhere/overworld/region');
  });
});
