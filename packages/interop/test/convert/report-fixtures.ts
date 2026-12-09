/**
 * Test only: the pairs of worlds the report's golden files are made from (B1144). Each world is
 * written here (a Java save through `count-fixtures.ts`, a Bedrock database through the Bedrock
 * reader's test writers) and counted by the real counters, so a report is made of real counts.
 * Tables, names and facts are made up or the tests' own.
 */

import { countBedrockWorld } from '../../src/bedrock/count';
import { countJavaWorld } from '../../src/convert/count-java';
import {
  type BedrockCountTables,
  type BlockNameTable,
  bedrockWorldCounts,
  blockNameTable,
  type WorldCounts,
} from '../../src/convert/counts';
import type { ReportFacts } from '../../src/convert/report';
import { TEST_FACTS } from '../bedrock/facts';
import { openDb } from '../bedrock/helpers';
import {
  actor,
  actorId,
  block,
  blockEntity,
  encodeData3d,
  encodeSubChunk,
  fill,
  levelDat,
  WorldWrites,
  worldFiles,
} from '../bedrock/world-writer';
import type { StoredSpec } from '../world/encoder';
import {
  type ChunkSpec,
  countFacts,
  type EntitySpec,
  entityChunkBytes,
  JavaWorld,
  land,
  type SectionSpec,
  scoreboardDat,
  stored,
} from './count-fixtures';

const OVER = 'dimensions/minecraft/overworld';

/** A small measured table in the shape a target's facts give it. */
export const TABLES = {
  toBedrock: {
    'minecraft:bricks': { name: 'minecraft:brick_block' },
    'minecraft:repeater[facing=south,powered=false]': { name: 'minecraft:unpowered_repeater' },
    'minecraft:repeater[facing=south,powered=true]': { name: 'minecraft:powered_repeater' },
    'minecraft:kelp': { name: 'minecraft:kelp' },
    'minecraft:kelp_plant': { name: 'minecraft:kelp' },
    'minecraft:stone': { name: 'minecraft:stone' },
  },
  toJava: {
    'minecraft:brick_block': 'minecraft:bricks',
    'minecraft:unpowered_repeater[direction=0]': 'minecraft:repeater[facing=south,powered=false]',
    'minecraft:powered_repeater[direction=0]': 'minecraft:repeater[facing=south,powered=true]',
    'minecraft:kelp[kelp_age=0]': 'minecraft:kelp',
    'minecraft:kelp[kelp_age=15]': 'minecraft:kelp_plant',
    'minecraft:stone': 'minecraft:stone',
  },
};

export const NAMES: BlockNameTable = blockNameTable(TABLES);

export const BEDROCK_TABLES: BedrockCountTables = {
  overworld: 'minecraft:overworld',
  dimensions: { 'minecraft:the_nether': 1, 'minecraft:the_end': 2 },
  sections: {
    'minecraft:overworld': { count: 24 },
    'minecraft:the_nether': { count: 16 },
    'minecraft:the_end': { count: 16 },
  },
  biomeIds: { 'minecraft:plains': 1, 'minecraft:forest': 4 },
  names: NAMES,
  countedAsAir: ['minecraft:cave_air', 'minecraft:void_air'],
};

/** Report facts in the shape a target's facts give them. */
export const REPORT_FACTS: ReportFacts = {
  leftOut: {
    player: [
      'other_players',
      'ender_chest',
      'spawn_point',
      'experience',
      'effects',
      'health_and_hunger',
      'map_numbers',
    ],
    blockEntity: [
      'hive_bees',
      'vault_key_item',
      'spawner_weighted_list',
      'custom_data',
      'commands_not_translated',
    ],
    never: [
      'entities',
      'scoreboard',
      'boss_bars',
      'raids',
      'data_packs',
      'structure_knowledge',
      'pending_ticks',
      'map_scale',
    ],
    carriedEntities: ['minecraft:glow_item_frame', 'minecraft:item_frame', 'minecraft:painting'],
    becomeAir: ['minecraft:cave_air', 'minecraft:test_block', 'minecraft:void_air'],
  },
  standIns: {
    blocks: { 'minecraft:snow_bricks': { to: 'minecraft:quartz_bricks' } },
    unknownBlock: 'minecraft:stone',
  },
  biomesWithoutId: ['minecraft:the_void'],
  fallbackBiome: 'minecraft:plains',
  names: NAMES,
  // A name the game shows that the id alone does not give.
  shown: { 'minecraft:tnt': 'TNT' },
};

async function javaCounts(world: JavaWorld, facts = countFacts()): Promise<WorldCounts> {
  const result = await countJavaWorld(world, facts);
  if (!result.ok) throw new Error(`${result.code}: ${result.message}`);
  return result.counts;
}

function javaWorld(
  chunks: [number, number, ChunkSpec][],
  entities: EntitySpec[],
  extras: (world: JavaWorld) => void = () => {},
): JavaWorld {
  const world = new JavaWorld();
  world.addChunks(`${OVER}/region`, new Map(chunks.map(([x, z, spec]) => stored(x, z, spec))));
  if (entities.length > 0) {
    world.addChunks(
      `${OVER}/entities`,
      new Map<string, StoredSpec>([['0,0', { nbt: entityChunkBytes(entities) }]]),
    );
  }
  extras(world);
  return world;
}

// A section of exhibits: `counts` blocks of each state along the bottom rows, air above.
function exhibits(states: [string, number][], biomes = ['minecraft:plains']): SectionSpec {
  const palette = ['minecraft:air', ...states.map(([state]) => state)];
  const at: number[] = [];
  states.forEach(([, n], i) => {
    for (let k = 0; k < n; k += 1) at.push(i + 1);
  });
  return {
    y: 5,
    palette,
    blocks: (x, y, z) => at[(y << 8) | (z << 4) | x] ?? 0,
    biomes,
    biomeAt: (i) => (i % 8 === 0 ? 1 : 0),
  };
}

/** A Java world with blocks of two mods, redstone, kelp, a void biome, mobs and a server's players. */
export async function javaTown(): Promise<WorldCounts> {
  const chunk: ChunkSpec = {
    blockEntities: ['minecraft:chest', 'minecraft:sign'],
    starts: { 'minecraft:village_plains': true },
    sections: land([
      exhibits(
        [
          ['my_mod:ruby_bricks', 16],
          ['other_mod:gizmo[lit=true]', 4],
          ['minecraft:repeater[facing=south,powered=false]', 2],
          ['minecraft:kelp', 3],
          ['minecraft:kelp_plant', 5],
          ['minecraft:test_block', 1],
          ['minecraft:tnt', 2],
        ],
        ['minecraft:plains', 'minecraft:the_void'],
      ),
    ]),
  };
  const world = javaWorld(
    [
      [0, 0, chunk],
      [1, 0, chunk],
      [2, 0, { status: 'minecraft:noise', sections: land() }],
    ],
    [
      { id: 'minecraft:cow' },
      { id: 'minecraft:cow' },
      { id: 'minecraft:horse', passengers: [{ id: 'minecraft:zombie' }] },
      { id: 'minecraft:painting' },
      { id: 'minecraft:item_frame' },
    ],
    (w) =>
      w
        .set('players/data/0a0b0c0d-0000-4000-8000-000000000001.dat')
        .set('players/data/0a0b0c0d-0000-4000-8000-000000000002.dat')
        .set('data/minecraft/maps/0.dat')
        .set('data/minecraft/scoreboard.dat', scoreboardDat(2))
        .set('datapacks/town_rules/pack.mcmeta'),
  );
  return javaCounts(world);
}

/** The Bedrock world a converter makes of {@link javaTown}, or a world someone built in Bedrock. */
export async function bedrockTown(cows = 0): Promise<WorldCounts> {
  const w = new WorldWrites();
  const one = (name: string) => [{ palette: [block(name)], indices: new Uint16Array(4096) }];
  const exhibit: [string, number][] = [
    ['minecraft:brick_block', 16],
    ['minecraft:stone', 4],
    ['minecraft:unpowered_repeater', 2],
    ['minecraft:kelp', 8],
  ];
  const at: number[] = [];
  exhibit.forEach(([, n], i) => {
    for (let k = 0; k < n; k += 1) at.push(i + 1);
  });
  const sections = [];
  for (let i = 0; i < 24; i += 1) sections.push({ palette: [1] });
  for (const x of [0, 1]) {
    w.chunk({
      x,
      z: 0,
      version: 42,
      subChunks: {
        [-4]: encodeSubChunk({
          version: 9,
          yIndex: -4,
          layers: [
            {
              palette: [block('minecraft:bedrock'), block('minecraft:deepslate')],
              indices: fill((_x, y) => (y === 0 ? 0 : 1)),
            },
          ],
        }),
        [-3]: encodeSubChunk({ version: 9, yIndex: -3, layers: one('minecraft:stone') }),
        3: encodeSubChunk({
          version: 9,
          yIndex: 3,
          layers: [
            {
              palette: [
                block('minecraft:stone'),
                block('minecraft:dirt'),
                block('minecraft:grass_block'),
                block('minecraft:air'),
              ],
              indices: fill((bx, y, bz) =>
                y < 8 ? (bx === 3 && bz === 3 ? 3 : 0) : y < 11 ? 1 : y === 11 ? 2 : 3,
              ),
            },
          ],
        }),
        5: encodeSubChunk({
          version: 9,
          yIndex: 5,
          layers: [
            {
              palette: [block('minecraft:air'), ...exhibit.map(([name]) => block(name))],
              indices: fill((bx, y, bz) => at[(y << 8) | (bz << 4) | bx] ?? 0),
            },
          ],
        }),
      },
      data3d: encodeData3d(sections),
      blockEntities: [blockEntity('Chest', 1, 70, 1), blockEntity('Sign', 2, 70, 1)],
      ...(x === 0
        ? {
            blockEntities: [
              blockEntity('Chest', 1, 70, 1),
              blockEntity('Sign', 2, 70, 1),
              blockEntity('ItemFrame', 3, 70, 1),
            ],
            actors: [
              { id: actorId(1), nbt: actor('minecraft:painting', 1n) },
              ...Array.from({ length: cows }, (_unused, i) => ({
                id: actorId(10 + i),
                nbt: actor('minecraft:cow', BigInt(10 + i)),
              })),
            ],
          }
        : {}),
    });
  }
  w.text('~local_player');
  w.text('map_0');
  const files = worldFiles(levelDat({ name: 'Old Town' }), {
    tables: [{ number: 5, level: 2, writes: w.writes, compression: 4 }],
  });
  const counted = await countBedrockWorld(await openDb(files), TEST_FACTS, {
    skipUnfinished: true,
  });
  if (!counted.ok) throw new Error(counted.error.message);
  return bedrockWorldCounts(counted.value, BEDROCK_TABLES);
}

/** The Java world a converter makes of {@link bedrockTown}. */
export async function javaFromBedrock(): Promise<WorldCounts> {
  const chunk: ChunkSpec = {
    light: true,
    blockEntities: ['minecraft:chest', 'minecraft:sign'],
    sections: land(
      [
        exhibits([
          ['minecraft:bricks', 16],
          ['minecraft:stone', 4],
          ['minecraft:repeater[facing=south,powered=false]', 2],
          ['minecraft:kelp', 3],
          ['minecraft:kelp_plant', 5],
          ['minecraft:tnt', 2],
        ]),
      ],
      ['minecraft:plains'],
    ),
  };
  const world = javaWorld(
    [
      [0, 0, chunk],
      [1, 0, chunk],
    ],
    [{ id: 'minecraft:painting' }, { id: 'minecraft:item_frame' }],
    (w) =>
      w
        .set('players/data/00000000-0000-0000-0000-000000000000.dat')
        .set('data/minecraft/maps/0.dat'),
  );
  return javaCounts(world);
}

const NEWER_FACTS = countFacts({ statusKeys: ['status', 'Status'], biomeStorage: 'blocks' });

/** A world of the newer target: its own status key, a biome entry a block, a block the older one lacks. */
export async function newerJava(): Promise<WorldCounts> {
  const chunk: ChunkSpec = {
    statusKey: 'status',
    biomeBlocks: true,
    blockEntities: ['minecraft:chest', 'minecraft:beehive', 'minecraft:test_instance_block'],
    starts: { 'minecraft:igloo': true },
    sections: land(
      [
        {
          ...exhibits([
            ['minecraft:snow_bricks', 20],
            ['minecraft:oak_planks', 30],
          ]),
          biomes: ['minecraft:snowy_plains', 'minecraft:ice_caves'],
          biomeAt: (i) => (i % 16 < 2 ? 1 : 0),
        },
      ],
      ['minecraft:snowy_plains'],
    ),
  };
  const world = javaWorld(
    [
      [0, 0, chunk],
      [0, 1, chunk],
      [
        0,
        2,
        { statusKey: 'status', status: 'minecraft:carvers', biomeBlocks: true, sections: land() },
      ],
    ],
    [
      { id: 'minecraft:villager' },
      { id: 'minecraft:villager' },
      { id: 'minecraft:armor_stand' },
      { id: 'minecraft:painting' },
      { id: 'minecraft:item_frame' },
      { id: 'minecraft:item_frame' },
    ],
    (w) =>
      w
        .set('players/data/0a0b0c0d-0000-4000-8000-000000000001.dat')
        .set('datapacks/snow_games.zip'),
  );
  return javaCounts(world, NEWER_FACTS);
}

/** The older target's world a converter makes of {@link newerJava}. */
export async function olderJava(): Promise<WorldCounts> {
  const chunk: ChunkSpec = {
    light: true,
    blockEntities: ['minecraft:chest', 'minecraft:beehive'],
    sections: land(
      [
        {
          ...exhibits([
            ['minecraft:quartz_bricks', 20],
            ['minecraft:oak_planks', 30],
          ]),
          biomes: ['minecraft:snowy_plains', 'minecraft:plains'],
          biomeAt: (i) => (i % 16 === 0 ? 1 : 0),
        },
      ],
      ['minecraft:snowy_plains'],
    ),
  };
  const world = javaWorld(
    [
      [0, 0, chunk],
      [0, 1, chunk],
    ],
    [{ id: 'minecraft:painting' }, { id: 'minecraft:item_frame' }, { id: 'minecraft:item_frame' }],
    (w) =>
      w
        .set('players/data/00000000-0000-0000-0000-000000000000.dat')
        .set('datapacks/snow_games.zip'),
  );
  return javaCounts(world);
}
