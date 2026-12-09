/**
 * The 1.12.2 world of the measuring tool (the method of the B1112 spike, CQ2): chunks in the
 * layout the game wrote before 1.13 (`Level.Sections[]` with numeric `Blocks` and `Data`), which
 * the target's server upgrades with `--forceUpgrade`.
 *
 * - **Pairs:** every numeric id and data value, 0:0 to 255:15, each alone on a dirt floor.
 * - **Cases:** the blocks whose kind a block entity decides (beds, skulls, flower pots, banners,
 *   note blocks), one block and its block entity for each value.
 * - **Block entities:** every old block entity id on the block it belongs to, once bare and once
 *   for each field probed, so the difference between the two shows what the field became. These
 *   chunks are loaded by the running server, which drops a block entity the block does not have
 *   and saves the rest in today's form.
 *
 * What goes in here is chosen by the tool (the questions); the facts hold only what came back.
 *
 * Only erasable TypeScript syntax and `node:` imports (run under plain `node`).
 */
import {
  byte,
  byteArray,
  type CompoundTag,
  compound,
  int,
  intArray,
  list,
  long,
  short,
  string,
  type Tag,
} from './nbt.ts';

/** The data version of 1.12.2, the last release with numeric block ids. */
export const LAST_NUMERIC_DATA_VERSION = 1343;

/** The layer the probes stand on, and the dirt floor one below. */
export const LEGACY_Y = 100;
const DIRT = 3;

/** One block of a legacy chunk, with the block entity at its place when it has one. */
export interface LegacyBlock {
  /** Chunk-local x and z, 0 to 15. */
  x: number;
  z: number;
  id: number;
  data: number;
  /** The block entity's members without `x`, `y` and `z`. */
  blockEntity?: Record<string, Tag>;
}

/**
 * A chunk as 1.12.2 saved it, holding `blocks` at {@link LEGACY_Y} over dirt. `dataVersion`
 * `null` writes none, as worlds from before 1.9 have it.
 */
export function legacyChunk(
  cx: number,
  cz: number,
  blocks: readonly LegacyBlock[],
  dataVersion: number | null,
): CompoundTag {
  const ids = new Uint8Array(4096);
  const data = new Uint8Array(2048);
  const blockEntities: Tag[] = [];
  const put = (x: number, y: number, z: number, id: number, value: number): void => {
    const index = ((y & 15) << 8) | (z << 4) | x;
    ids[index] = id;
    const packed = data[index >> 1] as number;
    data[index >> 1] = index & 1 ? (packed & 0x0f) | (value << 4) : (packed & 0xf0) | value;
  };
  for (const block of blocks) {
    put(block.x, LEGACY_Y, block.z, block.id, block.data);
    put(block.x, LEGACY_Y - 1, block.z, DIRT, 0);
    if (block.blockEntity !== undefined) {
      blockEntities.push(
        compound({
          ...block.blockEntity,
          x: int(cx * 16 + block.x),
          y: int(LEGACY_Y),
          z: int(cz * 16 + block.z),
        }),
      );
    }
  }
  const section = compound({
    Y: byte(LEGACY_Y >> 4),
    Blocks: byteArray(ids),
    Data: byteArray(data),
    BlockLight: byteArray(new Uint8Array(2048)),
    SkyLight: byteArray(new Uint8Array(2048).fill(255)),
  });
  return compound({
    DataVersion: dataVersion === null ? undefined : int(dataVersion),
    Level: compound({
      xPos: int(cx),
      zPos: int(cz),
      LastUpdate: long(0n),
      InhabitedTime: long(0n),
      LightPopulated: byte(1),
      TerrainPopulated: byte(1),
      V: byte(1),
      Biomes: byteArray(new Uint8Array(256).fill(1)),
      HeightMap: intArray(new Array<number>(256).fill(LEGACY_Y + 1)),
      Sections: list([section]),
      Entities: list([]),
      TileEntities: list(blockEntities),
    }),
  });
}

/** A probe's place in the world and the key its answer is filed under. */
export interface Placed {
  key: string;
  x: number;
  y: number;
  z: number;
}

/**
 * Lays `probes` out 64 a chunk (every second block of every second row, so no probe touches
 * another), in a row of chunks starting at (`cx`, `cz`) and `width` chunks wide. Each probe gives
 * the blocks of its cell: the first at the cell itself, any others at offsets inside the cell's
 * free row (z + 1).
 */
export function layOut(
  probes: readonly {
    key: string;
    blocks: readonly (Omit<LegacyBlock, 'x' | 'z'> & { dz?: number })[];
  }[],
  cx: number,
  cz: number,
  width: number,
  dataVersion: number | null,
): { chunks: { cx: number; cz: number; root: CompoundTag }[]; placed: Placed[] } {
  const chunks: { cx: number; cz: number; root: CompoundTag }[] = [];
  const placed: Placed[] = [];
  for (let first = 0; first < probes.length; first += 64) {
    const n = first / 64;
    const chunkX = cx + (n % width);
    const chunkZ = cz + Math.floor(n / width);
    const blocks: LegacyBlock[] = [];
    probes.slice(first, first + 64).forEach((probe, cell) => {
      const x = (cell % 8) * 2;
      const z = Math.floor(cell / 8) * 2;
      for (const block of probe.blocks) blocks.push({ ...block, x, z: z + (block.dz ?? 0) });
      placed.push({ key: probe.key, x: chunkX * 16 + x, y: LEGACY_Y, z: chunkZ * 16 + z });
    });
    chunks.push({ cx: chunkX, cz: chunkZ, root: legacyChunk(chunkX, chunkZ, blocks, dataVersion) });
  }
  return { chunks, placed };
}

// The questions ----------------------------------------------------------------------------------

type Probe = Parameters<typeof layOut>[0][number];

/** Every id and data pair, keyed `"<id>:<data>"`. */
export function pairProbes(): Probe[] {
  const probes: Probe[] = [];
  for (let pair = 0; pair < 4096; pair++) {
    probes.push({ key: `${pair >> 4}:${pair & 15}`, blocks: [{ id: pair >> 4, data: pair & 15 }] });
  }
  return probes;
}

const BED = 26;
const NOTE_BLOCK = 25;
const FLOWER_POT = 140;
const SKULL = 144;
const STANDING_BANNER = 176;
const WALL_BANNER = 177;

/**
 * The blocks a block entity decides, in the 1.12.2 form (ids from 1.11 on). Keys:
 * `bed:<color>`, `skull:<data>:<SkullType>:<Rot>`, `banner:standing:<Base>`, `banner:wall:<Base>`,
 * `note:<note>:<powered>` and `pot:<Item>:<Data>`. `itemNames` are the 1.12 block names a pot is
 * asked about (the game's own list, from `Flattening.java`).
 */
export function caseProbes(itemNames: readonly string[]): Probe[] {
  const probes: Probe[] = [];
  for (let color = 0; color < 16; color++) {
    const blockEntity = { id: string('minecraft:bed'), color: int(color) };
    probes.push({
      key: `bed:${color}`,
      // A whole bed facing south: the foot, and the head one block further.
      blocks: [
        { id: BED, data: 0, blockEntity },
        { id: BED, data: 8, dz: 1, blockEntity },
      ],
    });
  }
  for (let type = 0; type < 6; type++) {
    for (let data = 1; data <= 5; data++) {
      for (let rot = 0; rot < (data === 1 ? 16 : 1); rot++) {
        probes.push({
          key: `skull:${data}:${type}:${rot}`,
          blocks: [
            {
              id: SKULL,
              data,
              blockEntity: { id: string('minecraft:skull'), SkullType: byte(type), Rot: byte(rot) },
            },
          ],
        });
      }
    }
  }
  for (let base = 0; base < 16; base++) {
    const blockEntity = { id: string('minecraft:banner'), Base: int(base) };
    probes.push({
      key: `banner:standing:${base}`,
      blocks: [{ id: STANDING_BANNER, data: 0, blockEntity }],
    });
    probes.push({
      key: `banner:wall:${base}`,
      blocks: [{ id: WALL_BANNER, data: 2, blockEntity }],
    });
  }
  for (let note = 0; note <= 24; note++) {
    for (const powered of [0, 1]) {
      probes.push({
        key: `note:${note}:${powered}`,
        blocks: [
          {
            id: NOTE_BLOCK,
            data: 0,
            blockEntity: {
              id: string('minecraft:noteblock'),
              note: byte(note),
              powered: byte(powered),
            },
          },
        ],
      });
    }
  }
  for (const name of itemNames) {
    for (let data = 0; data < 16; data++) {
      probes.push({
        key: `pot:${name}:${data}`,
        blocks: [
          {
            id: FLOWER_POT,
            data: 0,
            blockEntity: {
              id: string('minecraft:flower_pot'),
              Item: string(name),
              Data: int(data),
            },
          },
        ],
      });
    }
  }
  return probes;
}

/** One old block entity: its two old ids, the block it sits on, and the fields asked about. */
export interface BlockEntityProbe {
  /** The id before 1.11 (`Chest`); `null` for a block entity 1.11 or 1.12 added. */
  oldId: string | null;
  /** The id of 1.11 and 1.12 (`minecraft:chest`). */
  id: string;
  block: number;
  data: number;
  /** A second block of the same kind one block further (a bed's head). */
  second?: number;
  /** Fields as 1.12 wrote them. */
  fields: Record<string, Tag>;
  /** Fields as worlds from before 1.11 wrote them, where they differ (replaces `fields`). */
  oldFields?: Record<string, Tag>;
}

const item = (slot: number, id: string, count: number, damage: number): Tag =>
  compound({ Slot: byte(slot), id: string(id), Count: byte(count), Damage: short(damage) });
const ITEMS = list([item(0, 'minecraft:wool', 5, 14), item(1, 'minecraft:diamond', 2, 0)]);
/** Items as worlds from before 1.8 held them: a numeric id. */
const OLD_ITEMS = list([
  compound({ Slot: byte(0), id: short(264), Count: byte(3), Damage: short(0) }),
  item(1, 'minecraft:wool', 1, 11),
]);

/** The block entities of 1.12.2 and the fields a building is likely to carry. */
export const BLOCK_ENTITY_PROBES: readonly BlockEntityProbe[] = [
  { oldId: 'Airportal', id: 'minecraft:end_portal', block: 119, data: 0, fields: {} },
  {
    oldId: 'Banner',
    id: 'minecraft:banner',
    block: STANDING_BANNER,
    data: 0,
    fields: {
      Base: int(1),
      Patterns: list([compound({ Pattern: string('bri'), Color: int(15) })]),
      CustomName: string('Flag'),
    },
  },
  {
    oldId: 'Beacon',
    id: 'minecraft:beacon',
    block: 138,
    data: 0,
    fields: { Primary: int(1), Secondary: int(10), Lock: string('key') },
  },
  {
    oldId: 'Cauldron',
    id: 'minecraft:brewing_stand',
    block: 117,
    data: 0,
    fields: { Items: ITEMS, BrewTime: short(100), Fuel: byte(5), CustomName: string('Brews') },
    oldFields: { Items: OLD_ITEMS, BrewTime: short(100) },
  },
  {
    oldId: 'Chest',
    id: 'minecraft:chest',
    block: 54,
    data: 3,
    fields: {
      Items: ITEMS,
      CustomName: string('Stores'),
      Lock: string('key'),
      LootTable: string('minecraft:chests/simple_dungeon'),
    },
    oldFields: { Items: OLD_ITEMS, CustomName: string('Stores'), Lock: string('key') },
  },
  {
    oldId: 'Comparator',
    id: 'minecraft:comparator',
    block: 149,
    data: 0,
    fields: { OutputSignal: int(7) },
  },
  {
    oldId: 'Control',
    id: 'minecraft:command_block',
    block: 137,
    data: 0,
    fields: {
      Command: string('say hello'),
      CustomName: string('Greeter'),
      TrackOutput: byte(0),
      auto: byte(1),
      powered: byte(1),
    },
    oldFields: {
      Command: string('say hello'),
      CustomName: string('Greeter'),
      TrackOutput: byte(0),
    },
  },
  { oldId: 'DLDetector', id: 'minecraft:daylight_detector', block: 151, data: 0, fields: {} },
  {
    oldId: 'Dropper',
    id: 'minecraft:dropper',
    block: 158,
    data: 3,
    fields: { Items: ITEMS, CustomName: string('Drops') },
    oldFields: { Items: OLD_ITEMS },
  },
  {
    oldId: 'EnchantTable',
    id: 'minecraft:enchanting_table',
    block: 116,
    data: 0,
    fields: { CustomName: string('Spells') },
  },
  {
    oldId: 'EndGateway',
    id: 'minecraft:end_gateway',
    block: 209,
    data: 0,
    fields: {
      Age: long(300n),
      ExactTeleport: byte(1),
      ExitPortal: compound({ X: int(1), Y: int(70), Z: int(3) }),
    },
  },
  { oldId: 'EnderChest', id: 'minecraft:ender_chest', block: 130, data: 3, fields: {} },
  {
    oldId: 'FlowerPot',
    id: 'minecraft:flower_pot',
    block: FLOWER_POT,
    data: 0,
    fields: { Item: string('minecraft:red_flower'), Data: int(2) },
    oldFields: { Item: int(38), Data: int(2) },
  },
  {
    oldId: 'Furnace',
    id: 'minecraft:furnace',
    block: 61,
    data: 3,
    fields: {
      Items: ITEMS,
      BurnTime: short(100),
      CookTime: short(50),
      CookTimeTotal: short(200),
      CustomName: string('Oven'),
    },
    oldFields: { Items: OLD_ITEMS, BurnTime: short(100), CookTime: short(50) },
  },
  {
    oldId: 'Hopper',
    id: 'minecraft:hopper',
    block: 154,
    data: 0,
    fields: { Items: ITEMS, TransferCooldown: int(3), CustomName: string('Funnel') },
    oldFields: { Items: OLD_ITEMS, TransferCooldown: int(3) },
  },
  {
    oldId: 'MobSpawner',
    id: 'minecraft:mob_spawner',
    block: 52,
    data: 0,
    fields: {
      SpawnData: compound({ id: string('minecraft:zombie') }),
      Delay: short(20),
      MinSpawnDelay: short(200),
      MaxSpawnDelay: short(800),
      SpawnCount: short(4),
      MaxNearbyEntities: short(6),
      RequiredPlayerRange: short(16),
      SpawnRange: short(4),
    },
    oldFields: { EntityId: string('Zombie'), Delay: short(20) },
  },
  {
    oldId: 'Music',
    id: 'minecraft:noteblock',
    block: NOTE_BLOCK,
    data: 0,
    fields: { note: byte(12), powered: byte(1) },
    oldFields: { note: byte(12) },
  },
  {
    oldId: 'Piston',
    id: 'minecraft:piston',
    block: 36,
    data: 1,
    fields: {
      blockId: int(1),
      blockData: int(1),
      facing: int(1),
      progress: { type: 5, value: 0.5 },
      extending: byte(1),
    },
  },
  {
    oldId: 'RecordPlayer',
    id: 'minecraft:jukebox',
    block: 84,
    data: 1,
    fields: {
      RecordItem: compound({ id: string('minecraft:record_13'), Count: byte(1), Damage: short(0) }),
    },
    oldFields: { Record: int(2256) },
  },
  {
    oldId: 'Sign',
    id: 'minecraft:sign',
    block: 63,
    data: 8,
    fields: {
      Text1: string('{"text":"One"}'),
      Text2: string('{"text":"Two"}'),
      Text3: string('{"text":"Three"}'),
      Text4: string('{"text":"Four"}'),
    },
    oldFields: {
      Text1: string('One'),
      Text2: string('Two'),
      Text3: string('Three'),
      Text4: string('Four'),
    },
  },
  {
    oldId: 'Skull',
    id: 'minecraft:skull',
    block: SKULL,
    data: 1,
    fields: { SkullType: byte(1), Rot: byte(4) },
  },
  {
    oldId: 'Structure',
    id: 'minecraft:structure_block',
    block: 255,
    data: 0,
    fields: { name: string('minecraft:house'), author: string('builder'), mode: string('LOAD') },
  },
  {
    oldId: 'Trap',
    id: 'minecraft:dispenser',
    block: 23,
    data: 3,
    fields: { Items: ITEMS, CustomName: string('Shoots') },
    oldFields: { Items: OLD_ITEMS },
  },
  { oldId: null, id: 'minecraft:bed', block: BED, data: 0, second: 8, fields: { color: int(14) } },
  {
    oldId: null,
    id: 'minecraft:shulker_box',
    block: 219,
    data: 1,
    fields: { Items: ITEMS, CustomName: string('Box') },
  },
];

/**
 * The block entity probes of one era as layout probes: for each block entity one bare sample
 * (`<id>`) and one for each field (`<id>|<field>`). `old` picks the ids and fields from before
 * 1.11.
 */
export function blockEntityProbes(old: boolean): Probe[] {
  const probes: Probe[] = [];
  for (const probe of BLOCK_ENTITY_PROBES) {
    const id = old ? probe.oldId : probe.id;
    if (id === null) continue;
    const fields = old ? (probe.oldFields ?? probe.fields) : probe.fields;
    const sample = (key: string, members: Record<string, Tag>): Probe => {
      const blockEntity = { id: string(id), ...members };
      const blocks: Probe['blocks'][number][] = [
        { id: probe.block, data: probe.data, blockEntity },
      ];
      if (probe.second !== undefined) {
        blocks.push({ id: probe.block, data: probe.second, dz: 1, blockEntity });
      }
      return { key, blocks };
    };
    probes.push(sample(id, {}));
    for (const [field, value] of Object.entries(fields)) {
      probes.push(sample(`${id}|${field}`, { [field]: value }));
    }
  }
  return probes;
}
