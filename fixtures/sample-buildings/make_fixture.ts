/**
 * `node fixtures/sample-buildings/make_fixture.ts` (B1130; ADR 0145 A1, A3, A4, A16): makes the
 * sample buildings project and what the game checks it against.
 *
 * 1. Writes one source file of every format into `sources/`, each with the writers our tests use
 *    (`packages/plugins/structures/test/formats/support/build.ts`) or the formats' own writers: a
 *    Litematica file of three regions (one of negative size, one at 9 bits an entry; CQ1) and its
 *    round trip through `writeLitematic`, a Sponge schematic of each version (3 by `writeSchem`, 2
 *    and 1 by hand, version 1 with the 1.12 names), an MCEdit schematic of numeric ids with the
 *    block entity cases, a vanilla structure file and a model (`hut.obj`, `hut.mtl`). A plan and a
 *    box of a small made-up save (written into a temporary folder, never committed) make two more.
 * 2. Reads each through the app's own copy-building jobs (`app/src/main/copy-building/jobs.ts`),
 *    exactly as the Copy a building dialog does, and makes the elements with `makePieces`.
 * 3. Checks each building against what its source says, block for block, and the legacy and
 *    named ones against the target's facts.
 * 4. Saves the project (`msm.project.json`, `content/`) and lowers it for every built-in target
 *    into `lowered/<target id>/` as a data pack (`pack.mcmeta`, the pieces, the functions).
 * 5. Writes `expectations.json`: for every building and turn, the box the game must build, as the
 *    states a `place template` of the building's pieces gives.
 *
 * `keep`, a dense building of 51,200 blocks (two parts and a last step), is made here and lowered
 * from memory; its pieces' 51,200 entries are not kept in `content/`.
 */
import '../../tools/shared/workspace-hooks.ts';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateRawSync, gzipSync } from 'node:zlib';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const load = (path: string) => import(join(root, path));

const core = await load('packages/core/src/index.ts');
const { default: datapack } = await load('packages/plugins/datapack/src/index.ts');
const { default: structures } = await load('packages/plugins/structures/src/index.ts');
const { builtInTargets } = await load('packages/targets/all/src/index.ts');
const { outputFileBytes } = await load('packages/exporters/src/contents.ts');
const { defaultDataPackMcmeta } = await load('packages/exporters/src/vanilla-packs/index.ts');
const formats = await load('packages/plugins/structures/src/formats/index.ts');
const binary = await load('packages/plugins/structures/src/nbt/binary.ts');
const build = await load('packages/plugins/structures/test/formats/support/build.ts');
const buildings = await load('packages/buildings/src/index.ts');
const { createJobRunner } = await load('app/src/main/copy-building/jobs.ts');
const toolNbt = await load('tools/measure-building-facts/nbt.ts');
const toolRegion = await load('tools/measure-building-facts/region.ts');

type Vec3 = [number, number, number];
type Cells = Map<string, string>;
interface Copied {
  size: Vec3;
  palette: string[];
  blocks: Int32Array;
  blockEntities: { pos: Vec3; nbt: Uint8Array }[];
  entities: { pos: Vec3; nbt: Uint8Array }[];
}
interface Element {
  id: string;
  kind: string;
  data: Record<string, unknown>;
}

const NS = 'msm_sample_buildings';
const PROJECT_NAME = 'Sample Buildings';
const NOW = '2026-12-09T12:00:00.000Z';
const PLUGINS = [datapack, structures];
const bundles = builtInTargets as {
  target: { id: string; dataVersion: number } & Record<string, never>;
}[];
const bundleOf = (id: string) => {
  const found = bundles.find((bundle) => bundle.target.id === id);
  if (found === undefined) throw new Error(`no target ${id}`);
  return found;
};
const PROJECT_TARGET = 'mc-26.3';
const target3 = bundleOf('mc-26.3').target as never as {
  id: string;
  dataVersion: number;
  loadBuildingFacts(): Promise<BuildingFacts>;
};
const target4 = bundleOf('mc-26.4').target as never as typeof target3;
interface BuildingFacts {
  legacyBlocks: {
    table: Record<string, string>;
    blockEntityCases: { ids: number[]; states: Record<string, string> }[];
    blockEntityIds: Record<string, { forms?: Record<string, { from: string; to: string | null }> }>;
  };
  legacyNamedStates: Record<string, string>;
  buildingBlocks: { blocks: string[] };
}
const facts3 = await target3.loadBuildingFacts();
const facts4 = await target4.loadBuildingFacts();
const DATA_VERSION = target3.dataVersion;

// -------------------------------------------------------------------------------------------
// States in full, for comparing: every property, defaults filled in from the target's blocks.
// -------------------------------------------------------------------------------------------

const blockReport = JSON.parse(
  await readFile(join(root, 'packages/targets/mc-26.3/vendor/mcmeta/blocks.json'), 'utf8'),
) as Record<string, [Record<string, string[]>, Record<string, string>]>;

function parseState(state: string): { name: string; properties: Record<string, string> } {
  const open = state.indexOf('[');
  const name = open < 0 ? state : state.slice(0, open);
  const properties: Record<string, string> = {};
  if (open >= 0) {
    for (const pair of state.slice(open + 1, -1).split(',')) {
      if (pair === '') continue;
      const [key, value] = pair.split('=');
      properties[key as string] = value as string;
    }
  }
  return { name: name.includes(':') ? name : `minecraft:${name}`, properties };
}

function full(state: string): string {
  const { name, properties } = parseState(state);
  const report = blockReport[name.replace(/^minecraft:/, '')];
  if (report === undefined) throw new Error(`not a block of 26.3: ${state}`);
  const merged = { ...report[1], ...properties };
  for (const [key, value] of Object.entries(merged)) {
    if (!report[0][key]?.includes(value)) throw new Error(`not a state of 26.3: ${state}`);
  }
  const keys = Object.keys(merged).sort();
  return keys.length === 0
    ? name
    : `${name}[${keys.map((key) => `${key}=${merged[key]}`).join(',')}]`;
}

function cellsOf(blocks: Copied): Cells {
  const out: Cells = new Map();
  for (let at = 0; at < blocks.blocks.length; at += 4) {
    out.set(
      `${blocks.blocks[at]},${blocks.blocks[at + 1]},${blocks.blocks[at + 2]}`,
      full(blocks.palette[blocks.blocks[at + 3] as number] as string),
    );
  }
  return out;
}

function sameCells(name: string, made: Cells, wanted: Cells): void {
  const wrong: string[] = [];
  for (const [at, state] of wanted) {
    const got = made.get(at);
    if (got !== full(state)) wrong.push(`${at}: ${got} for ${full(state)}`);
  }
  for (const at of made.keys())
    if (!wanted.has(at)) wrong.push(`${at}: ${made.get(at)} for nothing`);
  if (wrong.length > 0) {
    throw new Error(
      `${name}: ${wrong.length} blocks differ from the source:\n${wrong.slice(0, 20).join('\n')}`,
    );
  }
}

// -------------------------------------------------------------------------------------------
// Blocks that keep their state where they are put: no gravity, no neighbour shapes, no power.
// -------------------------------------------------------------------------------------------

const LEFT_OUT =
  /^minecraft:(piston|sticky_piston|observer|tnt|redstone_block|redstone_lamp|target|note_block|grass_block|mycelium|podzol|carved_pumpkin|.*_bulb|.*_nylium)$/;
const STABLE = facts3.buildingBlocks.blocks
  .filter((block) => facts4.buildingBlocks.blocks.includes(block) && !LEFT_OUT.test(block))
  .sort();
const hasAxis = (block: string): boolean =>
  blockReport[block.replace(/^minecraft:/, '')]?.[0].axis?.join(',') === 'x,y,z';
const STABLE_STATES = STABLE.flatMap((block) =>
  hasAxis(block) ? [block, `${block}[axis=x]`, `${block}[axis=z]`] : [block],
);

/** The seeded numbers the B1112 spike filled its regions with. */
function sequence(): (n: number) => number {
  let seed = 5;
  return (n) => {
    seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
    return (seed >>> 7) % n;
  };
}

// -------------------------------------------------------------------------------------------
// The sources
// -------------------------------------------------------------------------------------------

const CHEST_N = 'minecraft:chest[facing=north,type=single,waterlogged=false]';
const CHEST_S = 'minecraft:chest[facing=south,type=single,waterlogged=false]';
const sources: Record<string, Uint8Array> = {};
/** What each source file says, block for block, in the building's own box. */
const wanted: Record<string, Cells> = {};

// Litematica: three regions as the B1112 spike's CQ1, with blocks of the game.
{
  const next = sequence();
  const fill = (extent: Vec3, count: number, airShare: number): number[] => {
    const out: number[] = [];
    for (let i = 0; i < extent[0] * extent[1] * extent[2]; i += 1) {
      out.push(next(100) >= airShare ? next(count) + 1 : 0);
    }
    return out;
  };
  const pick = (from: number, count: number) => STABLE_STATES.slice(from, from + count);
  const negativeStates = [...pick(0, 19), CHEST_N];
  const negative = {
    name: 'negative sizes',
    position: [30, 5, 25] as Vec3,
    size: [-7, -3, -9] as Vec3,
    palette: ['minecraft:air', ...negativeStates],
    cells: fill([7, 3, 9], 19, 30),
    tileEntities: [
      binary.parseSnbt(
        '{id:"minecraft:chest",x:2,y:1,z:3,Items:[{Slot:4b,id:"minecraft:gold_ingot",count:7}]}',
      ),
    ],
    entities: [
      binary.parseSnbt(
        '{id:"minecraft:armor_stand",Pos:[-2.5d,-1.0d,-3.5d],Rotation:[0f,0f],UUID:[I;1,2,3,4]}',
      ),
    ],
  };
  negative.cells[(1 * 9 + 3) * 7 + 2] = 20;
  // The armour stand's block (2, 1, 3 from the region's corner at 24, 3, 17) has a block under it.
  negative.cells[(0 * 9 + 4) * 7 + 3] = 1;
  negative.cells[(1 * 9 + 4) * 7 + 3] = 0;
  const main = {
    name: 'main',
    position: [0, 0, 0] as Vec3,
    size: [20, 6, 15] as Vec3,
    palette: ['minecraft:air', ...pick(19, 4)],
    cells: fill([20, 6, 15], 4, 20),
  };
  const big = {
    name: 'big',
    position: [0, 10, 0] as Vec3,
    size: [13, 9, 11] as Vec3,
    palette: ['minecraft:air', ...pick(23, 300)],
    cells: fill([13, 9, 11], 300, 5),
  };
  if (big.palette.length !== 301) throw new Error('fewer than 300 stable states');
  const cells: Cells = new Map();
  const corners: [typeof main, Vec3, Vec3][] = [
    [main, [0, 0, 0], [20, 6, 15]],
    [negative, [24, 3, 17], [7, 3, 9]],
    [big, [0, 10, 0], [13, 9, 11]],
  ];
  for (const [region, min, extent] of corners) {
    for (let y = 0; y < extent[1]; y += 1) {
      for (let z = 0; z < extent[2]; z += 1) {
        for (let x = 0; x < extent[0]; x += 1) {
          const cell = region.cells[(y * extent[2] + z) * extent[0] + x] as number;
          if (cell === 0) continue;
          cells.set(`${x + min[0]},${y + min[1]},${z + min[2]}`, region.palette[cell] as string);
        }
      }
    }
  }
  sources['regions.litematic'] = build.litematicFile([main, negative, big], {
    dataVersion: DATA_VERSION,
    name: 'Three regions',
    author: 'MCSuperMods',
  });
  wanted.regions = cells;
}

// Sponge 3, by the format's own writer: the cottage the server check also writes into a save.
function cottage(): { blocks: Copied; cells: Cells } {
  const cells: Cells = new Map();
  // Walls and a floor at y 0, the room at y 1 to 7, a roof at y 8.
  for (let y = 0; y <= 8; y += 1) {
    for (let z = 0; z <= 11; z += 1) {
      for (let x = 0; x <= 11; x += 1) {
        const edge = x === 0 || x === 11 || z === 0 || z === 11;
        if (y === 8) cells.set(`${x},${y},${z}`, 'minecraft:oak_planks');
        else if (edge) {
          const glass = y === 3 && (x === 5 || z === 5) && !(x === 0 && z === 0);
          cells.set(`${x},${y},${z}`, glass ? 'minecraft:glass' : 'minecraft:stone_bricks');
        } else if (y === 0) cells.set(`${x},${y},${z}`, 'minecraft:oak_planks');
      }
    }
  }
  cells.set('1,7,1', 'minecraft:glowstone');
  cells.set('10,3,6', 'minecraft:glowstone');
  cells.set(
    '6,1,11',
    'minecraft:oak_door[facing=north,half=lower,hinge=left,open=false,powered=false]',
  );
  cells.set(
    '6,2,11',
    'minecraft:oak_door[facing=north,half=upper,hinge=left,open=false,powered=false]',
  );
  cells.set('3,1,3', CHEST_S);
  cells.set('4,1,3', 'minecraft:oak_sign[rotation=8,waterlogged=false]');
  cells.set('7,1,4', 'minecraft:red_bed[facing=south,occupied=false,part=foot]');
  cells.set('7,1,5', 'minecraft:red_bed[facing=south,occupied=false,part=head]');
  cells.set('9,1,9', 'minecraft:bell[attachment=floor,facing=north,powered=false]');
  cells.set('2,1,9', 'minecraft:lantern[hanging=false,waterlogged=false]');
  const palette = [...new Set(cells.values())].sort();
  const sorted = [...cells.entries()]
    .map(([at, state]) => [...at.split(',').map(Number), palette.indexOf(state)] as number[])
    .sort(
      (a, b) =>
        (a[1] as number) - (b[1] as number) ||
        (a[2] as number) - (b[2] as number) ||
        (a[0] as number) - (b[0] as number),
    );
  return {
    blocks: {
      size: [12, 9, 12],
      palette,
      blocks: Int32Array.from(sorted.flat()),
      blockEntities: [
        {
          pos: [3, 1, 3],
          nbt: build.unpacked(
            '{id:"minecraft:chest",Items:[{Slot:0b,id:"minecraft:bread",count:5},{Slot:13b,id:"minecraft:iron_ingot",count:2}]}',
          ),
        },
        {
          pos: [4, 1, 3],
          nbt: build.unpacked(
            '{id:"minecraft:sign",is_waxed:0b,front_text:{has_glowing_text:0b,color:"black",messages:["Home","","",""]},back_text:{has_glowing_text:0b,color:"black",messages:["","","",""]}}',
          ),
        },
      ],
      entities: [],
    },
    cells,
  };
}
{
  const made = cottage();
  const written = formats.writeSchem(
    { ...made.blocks, dataVersion: DATA_VERSION, name: 'Cottage' },
    {
      dataVersion: DATA_VERSION,
    },
  );
  if (written.bytes === undefined) throw new Error(`cottage: ${JSON.stringify(written.problems)}`);
  sources['cottage.schem'] = written.bytes;
  wanted.cottage = made.cells;
}

/** Sponge's index of a position: x, then z, then y. */
function spongeData(size: Vec3, cells: Cells, palette: string[]): number[] {
  const out: number[] = [];
  for (let y = 0; y < size[1]; y += 1) {
    for (let z = 0; z < size[2]; z += 1) {
      for (let x = 0; x < size[0]; x += 1) {
        out.push(palette.indexOf(cells.get(`${x},${y},${z}`) ?? 'minecraft:air'));
      }
    }
  }
  return out;
}
const spongePalette = (palette: string[]) =>
  build.compound(Object.fromEntries(palette.map((state, index) => [state, build.int(index)])));

// Sponge 2, by hand: a small tower with a chest.
{
  const cells: Cells = new Map();
  const size: Vec3 = [5, 9, 5];
  for (let y = 0; y < 8; y += 1) {
    for (let z = 0; z < 5; z += 1) {
      for (let x = 0; x < 5; x += 1) {
        const corner = (x === 0 || x === 4) && (z === 0 || z === 4);
        const edge = x === 0 || x === 4 || z === 0 || z === 4;
        if (corner) cells.set(`${x},${y},${z}`, 'minecraft:spruce_log');
        else if (edge)
          cells.set(
            `${x},${y},${z}`,
            y % 4 === 2 ? 'minecraft:mossy_cobblestone' : 'minecraft:cobblestone',
          );
        else if (y === 0 || y === 4) cells.set(`${x},${y},${z}`, 'minecraft:spruce_planks');
      }
    }
  }
  for (const [x, z] of [
    [0, 2],
    [2, 0],
    [4, 2],
    [2, 4],
  ] as const)
    cells.set(`${x},6,${z}`, 'minecraft:glass');
  for (let z = 0; z < 5; z += 1) {
    for (let x = 0; x < 5; x += 1) {
      if ((x + z) % 2 === 0) cells.set(`${x},8,${z}`, 'minecraft:stone_bricks');
    }
  }
  cells.set('2,5,2', CHEST_S);
  cells.set('1,1,1', 'minecraft:oak_log[axis=x]');
  cells.set('3,1,3', 'minecraft:oak_log[axis=z]');
  const palette = ['minecraft:air', ...[...new Set(cells.values())].sort()];
  const root = build.compound({
    Version: build.int(2),
    DataVersion: build.int(DATA_VERSION),
    Width: build.short(size[0]),
    Height: build.short(size[1]),
    Length: build.short(size[2]),
    Offset: build.ints([0, 0, 0]),
    PaletteMax: build.int(palette.length),
    Palette: spongePalette(palette),
    BlockData: build.bytes(build.varints(spongeData(size, cells, palette))),
    BlockEntities: build.list([
      binary.parseSnbt(
        '{Pos:[I;2,5,2],Id:"minecraft:chest",Items:[{Slot:0b,id:"minecraft:arrow",count:16},{Slot:1b,id:"minecraft:bow",count:1}]}',
      ),
    ]),
  });
  sources['tower.schem'] = binary.writeNbt(root, 'gzip', 'Schematic');
  wanted.tower = cells;
}

// Sponge 1, by hand, naming blocks as 1.12 did: the facts' named states, spot-checked.
const namedChecks: { name: string; state: string }[] = [];
{
  const keys = Object.keys(facts3.legacyNamedStates)
    .filter((key) => {
      const state = facts3.legacyNamedStates[key] as string;
      const name = parseState(state).name;
      return (
        facts4.legacyNamedStates[key] === state &&
        !key.includes('lit_') &&
        (STABLE.includes(name) || /_(stairs|slab)$/.test(name))
      );
    })
    .sort();
  const chosen = keys
    .filter((_, index) => index % Math.max(1, Math.floor(keys.length / 36)) === 0)
    .slice(0, 36);
  const cells: Cells = new Map();
  const size: Vec3 = [11, 1, 11];
  const palette = ['minecraft:air', ...chosen];
  chosen.forEach((key, index) => {
    const x = (index % 6) * 2;
    const z = Math.floor(index / 6) * 2;
    cells.set(`${x},0,${z}`, key);
    namedChecks.push({ name: key, state: facts3.legacyNamedStates[key] as string });
  });
  const root = build.compound({
    Version: build.int(1),
    Width: build.short(size[0]),
    Height: build.short(size[1]),
    Length: build.short(size[2]),
    Offset: build.ints([0, 0, 0]),
    PaletteMax: build.int(palette.length),
    Palette: spongePalette(palette),
    BlockData: build.bytes(build.varints(spongeData(size, cells, palette))),
    TileEntities: build.list([]),
  });
  sources['named.schem'] = binary.writeNbt(root, 'gzip', 'Schematic');
  wanted.named = new Map(
    [...cells].map(([at, key]) => [at, facts3.legacyNamedStates[key] as string]),
  );
}

// MCEdit: numeric ids and data values, and the block entity cases, through the facts.
const legacyChecks: { pair: string; state: string; tile?: string }[] = [];
{
  const table = facts3.legacyBlocks.table;
  const pairs = Object.keys(table)
    .filter((pair) => {
      const state = table[pair] as string;
      const name = parseState(state).name;
      // A lit state goes out on a random tick (lit redstone ore), so the game test could not hold it.
      return (
        facts4.legacyBlocks.table[pair] === state &&
        !state.includes('lit=true') &&
        (STABLE.includes(name) || /_(stairs|slab)$/.test(name))
      );
    })
    .sort((a, b) => {
      const [ai, ad] = a.split(':').map(Number);
      const [bi, bd] = b.split(':').map(Number);
      return (ai as number) - (bi as number) || (ad as number) - (bd as number);
    });
  const chosen = pairs
    .filter((_, index) => index % Math.max(1, Math.floor(pairs.length / 40)) === 0)
    .slice(0, 40);
  const size: Vec3 = [16, 3, 16];
  const ids: number[] = new Array(size[0] * size[1] * size[2]).fill(0);
  const data: number[] = new Array(ids.length).fill(0);
  const cells: Cells = new Map();
  const put = (x: number, y: number, z: number, id: number, value: number, state: string) => {
    const index = (y * size[2] + z) * size[0] + x;
    ids[index] = id;
    data[index] = value;
    cells.set(`${x},${y},${z}`, state);
  };
  chosen.forEach((pair, index) => {
    const [id, value] = pair.split(':').map(Number) as [number, number];
    const x = (index % 8) * 2;
    const z = Math.floor(index / 8) * 2;
    put(x, 0, z, id, value, table[pair] as string);
    legacyChecks.push({ pair, state: table[pair] as string });
  });
  const cases = facts3.legacyBlocks.blockEntityCases;
  const caseState = (id: number, key: string): string => {
    const found = cases.find((entry) => entry.ids.includes(id));
    const state = found?.states[key];
    if (
      state === undefined ||
      facts4.legacyBlocks.blockEntityCases.find((entry) => entry.ids.includes(id))?.states[key] !==
        state
    ) {
      throw new Error(`no case ${id} ${key} the same on both targets`);
    }
    return state;
  };
  const tiles: string[] = [];
  // A red bed (colour 14), both halves.
  put(1, 2, 12, 26, 0, caseState(26, '0|14'));
  put(1, 2, 13, 26, 8, caseState(26, '8|14'));
  tiles.push(
    '{id:"minecraft:bed",x:1,y:2,z:12,color:14}',
    '{id:"minecraft:bed",x:1,y:2,z:13,color:14}',
  );
  // A wither skeleton skull (type 1) turned to 4.
  const skull = caseState(144, '1|1').replace('rotation=0', 'rotation=4');
  put(4, 2, 12, 144, 1, skull);
  tiles.push('{id:"minecraft:skull",x:4,y:2,z:12,SkullType:1b,Rot:4b}');
  // A flower pot with a red flower of data 2.
  put(6, 2, 12, 140, 0, caseState(140, '*|minecraft:red_flower,2'));
  tiles.push('{id:"minecraft:flower_pot",x:6,y:2,z:12,Item:"minecraft:red_flower",Data:2}');
  // A standing banner of base 1, on a block.
  put(8, 1, 12, 1, 0, table['1:0'] as string);
  put(8, 2, 12, 176, 0, caseState(176, '0|1'));
  tiles.push('{id:"minecraft:banner",x:8,y:2,z:12,Base:1}');
  // A note block on note 12, with nothing under it.
  put(10, 2, 12, 25, 0, caseState(25, '*|12,0'));
  tiles.push('{id:"minecraft:noteblock",x:10,y:2,z:12,note:12b,powered:0b}');
  // A chest whose items are the facts' measured form.
  const chestForm = facts3.legacyBlocks.blockEntityIds['minecraft:chest']?.forms?.Items;
  if (chestForm === undefined || chestForm.to === null) throw new Error('no chest items form');
  put(12, 2, 12, 54, 2, table['54:2'] as string);
  tiles.push(`{id:"minecraft:chest",x:12,y:2,z:12,Items:${chestForm.from}}`);
  legacyChecks.push(
    { pair: '26:0 color 14', state: caseState(26, '0|14') },
    { pair: '26:8 color 14', state: caseState(26, '8|14') },
    { pair: '144:1 SkullType 1 Rot 4', state: skull },
    { pair: '140:0 red_flower 2', state: caseState(140, '*|minecraft:red_flower,2') },
    { pair: '176:0 Base 1', state: caseState(176, '0|1') },
    { pair: '25:0 note 12', state: caseState(25, '*|12,0') },
    { pair: '54:2 Items', state: table['54:2'] as string, tile: chestForm.to },
  );
  const rootTag = build.compound({
    Width: build.short(size[0]),
    Height: build.short(size[1]),
    Length: build.short(size[2]),
    Materials: build.text('Alpha'),
    Blocks: build.bytes(ids.map((id) => id & 0xff)),
    Data: build.bytes(data),
    TileEntities: build.list(tiles.map((tile) => binary.parseSnbt(tile))),
    Entities: build.list([]),
  });
  sources['legacy.schematic'] = binary.writeNbt(rootTag, 'gzip', 'Schematic');
  wanted.legacy = cells;
}

// A vanilla structure file: logs turned every way and slabs.
{
  const cells: Cells = new Map();
  for (let z = 0; z < 5; z += 1) {
    for (let x = 0; x < 5; x += 1) {
      const edge = x === 0 || x === 4 || z === 0 || z === 4;
      if (edge)
        cells.set(`${x},0,${z}`, 'minecraft:smooth_stone_slab[type=double,waterlogged=false]');
      cells.set(`${x},4,${z}`, 'minecraft:oak_slab[type=bottom,waterlogged=false]');
    }
  }
  for (const [x, z] of [
    [0, 0],
    [0, 4],
    [4, 0],
    [4, 4],
  ] as const) {
    for (let y = 1; y < 4; y += 1) cells.set(`${x},${y},${z}`, 'minecraft:spruce_log[axis=y]');
  }
  for (let x = 1; x < 4; x += 1) cells.set(`${x},3,0`, 'minecraft:birch_log[axis=x]');
  for (let z = 1; z < 4; z += 1) cells.set(`0,3,${z}`, 'minecraft:stripped_oak_log[axis=z]');
  cells.set('2,1,2', 'minecraft:spruce_slab[type=top,waterlogged=false]');
  const palette = [...new Set(cells.values())].sort();
  const blocks = [...cells.entries()].map(([at, state]) =>
    build.compound({
      pos: build.list(at.split(',').map((value) => build.int(Number(value)))),
      state: build.int(palette.indexOf(state)),
    }),
  );
  const rootTag = build.compound({
    DataVersion: build.int(DATA_VERSION),
    size: build.list([build.int(5), build.int(5), build.int(5)]),
    palette: build.list(palette.map((state) => build.stateCompound(state, 'id'))),
    blocks: build.list(blocks),
    entities: build.list([]),
  });
  sources['well.nbt'] = binary.writeNbt(rootTag, 'gzip');
  wanted.well = cells;
}

// A model: a box hut with a pitched roof, white walls and a red roof.
{
  const v = [
    [0, 0, 0],
    [8, 0, 0],
    [8, 0, 6],
    [0, 0, 6],
    [0, 4, 0],
    [8, 4, 0],
    [8, 4, 6],
    [0, 4, 6],
    [0, 7, 3],
    [8, 7, 3],
  ];
  const obj = [
    '# A hut for the sample buildings fixture (B1130).',
    'mtllib hut.mtl',
    ...v.map((p) => `v ${p.join(' ')}`),
    'usemtl walls',
    'f 1 2 6 5',
    'f 2 3 7 6',
    'f 3 4 8 7',
    'f 4 1 5 8',
    'f 1 4 3 2',
    'f 6 7 10',
    'f 8 5 9',
    'usemtl roof',
    'f 5 6 10 9',
    'f 7 8 9 10',
    '',
  ];
  sources['hut.obj'] = new TextEncoder().encode(obj.join('\n'));
  sources['hut.mtl'] = new TextEncoder().encode(
    ['newmtl walls', 'Kd 0.92 0.92 0.90', '', 'newmtl roof', 'Kd 0.62 0.12 0.10', ''].join('\n'),
  );
}

// A plan: a small gabled cottage of named blocks.
const PLAN = {
  version: 1,
  name: 'Gabled cottage',
  masses: [
    {
      footprint: { shape: 'rectangle', width: 9, depth: 6 },
      floors: 1,
      floorHeight: 4,
      walls: { block: 'minecraft:white_concrete' },
      roof: {
        shape: 'gable',
        pitch: 45,
        overhang: 1,
        material: { block: 'minecraft:deepslate_tiles' },
      },
      windows: [{ sides: ['front', 'back'], count: 2 }],
      doors: [{ side: 'front' }],
    },
  ],
};
sources['cottage-plan.json'] = new TextEncoder().encode(`${JSON.stringify(PLAN, null, 2)}\n`);

// A small save of the target's format, made here: a shed with a chest, an item frame and an
// armour stand, for the world box.
const SHED = { from: [1, -61, 1] as Vec3, to: [9, -55, 8] as Vec3 };
async function makeSave(dir: string): Promise<Cells> {
  const t = toolNbt;
  const cells: Cells = new Map();
  for (let y = -64; y <= -61; y += 1) {
    for (let z = 0; z < 16; z += 1) {
      for (let x = 0; x < 16; x += 1)
        cells.set(`${x},${y},${z}`, y === -64 ? 'minecraft:bedrock' : 'minecraft:stone');
    }
  }
  for (let y = -60; y <= -56; y += 1) {
    for (let z = 2; z <= 7; z += 1) {
      for (let x = 2; x <= 8; x += 1) {
        const edge = x === 2 || x === 8 || z === 2 || z === 7;
        if (y === -56)
          cells.set(`${x},${y},${z}`, 'minecraft:oak_slab[type=bottom,waterlogged=false]');
        else if (edge && !(x === 5 && z === 7 && y < -58))
          cells.set(`${x},${y},${z}`, 'minecraft:oak_planks');
      }
    }
  }
  cells.set('4,-60,4', CHEST_S);
  const sections: unknown[] = [];
  for (let sy = -4; sy <= 19; sy += 1) {
    const states: string[] = [];
    for (let y = 0; y < 16; y += 1) {
      for (let z = 0; z < 16; z += 1) {
        for (let x = 0; x < 16; x += 1)
          states.push(cells.get(`${x},${sy * 16 + y},${z}`) ?? 'minecraft:air');
      }
    }
    const palette = [...new Set(states)];
    const blockStates: Record<string, unknown> = {
      palette: t.list(
        palette.map((state) => {
          const parsed = parseState(state);
          const properties = Object.entries(parsed.properties);
          return t.compound({
            Name: t.string(parsed.name),
            Properties:
              properties.length === 0
                ? undefined
                : t.compound(
                    Object.fromEntries(properties.map(([key, value]) => [key, t.string(value)])),
                  ),
          });
        }),
      ),
    };
    if (palette.length > 1) {
      const bits = Math.max(4, Math.ceil(Math.log2(palette.length)));
      const perLong = Math.floor(64 / bits);
      const longs = new BigInt64Array(Math.ceil(4096 / perLong));
      states.forEach((state, index) => {
        const long = Math.floor(index / perLong);
        const shift = BigInt((index % perLong) * bits);
        longs[long] = BigInt.asIntN(
          64,
          (longs[long] as bigint) | (BigInt(palette.indexOf(state)) << shift),
        );
      });
      blockStates.data = t.longArray(longs);
    }
    sections.push(
      t.compound({
        Y: t.byte(sy),
        block_states: t.compound(blockStates),
        biomes: t.compound({ palette: t.list([t.string('minecraft:plains')]) }),
      }),
    );
  }
  const chest = t.compound({
    id: t.string('minecraft:chest'),
    x: t.int(4),
    y: t.int(-60),
    z: t.int(4),
    keepPacked: t.byte(0),
    components: t.compound({}),
    Items: t.list([
      t.compound({ Slot: t.byte(0), id: t.string('minecraft:coal'), count: t.int(12) }),
      t.compound({ Slot: t.byte(1), id: t.string('minecraft:torch'), count: t.int(4) }),
    ]),
  });
  const chunk = t.compound({
    DataVersion: t.int(DATA_VERSION),
    xPos: t.int(0),
    zPos: t.int(0),
    yPos: t.int(-4),
    Status: t.string('minecraft:full'),
    LastUpdate: t.long(0n),
    InhabitedTime: t.long(0n),
    isLightOn: t.byte(0),
    sections: t.list(sections),
    block_entities: t.list([chest]),
    block_ticks: t.list([]),
    fluid_ticks: t.list([]),
    PostProcessing: t.list([]),
    structures: t.compound({ References: t.compound({}), starts: t.compound({}) }),
  });
  const floatList = (values: number[]) => ({
    type: 9,
    elementType: 5,
    value: values.map((value) => ({ type: 5, value })),
  });
  const entities = t.compound({
    DataVersion: t.int(DATA_VERSION),
    Position: t.intArray([0, 0]),
    Entities: t.list([
      t.compound({
        id: t.string('minecraft:item_frame'),
        Pos: t.list([t.double(5.5), t.double(-57.5), t.double(2.96875)]),
        Motion: t.list([t.double(0), t.double(0), t.double(0)]),
        Rotation: floatList([180, 0]),
        UUID: t.intArray([11, 22, 33, 44]),
        Facing: t.byte(2),
        block_pos: t.intArray([5, -58, 3]),
        Item: t.compound({ id: t.string('minecraft:clock'), count: t.int(1) }),
      }),
      t.compound({
        id: t.string('minecraft:armor_stand'),
        Pos: t.list([t.double(6.5), t.double(-60), t.double(5.5)]),
        Motion: t.list([t.double(0), t.double(0), t.double(0)]),
        Rotation: floatList([90, 0]),
        UUID: t.intArray([55, 66, 77, 88]),
      }),
    ]),
  });
  // The frame hangs on the inside of the north wall (z 2), facing north into the room's wall.
  const overworld = join(dir, 'dimensions', 'minecraft', 'overworld');
  for (const [folder, rootTag] of [
    ['region', chunk],
    ['entities', entities],
  ] as const) {
    await mkdir(join(overworld, folder), { recursive: true });
    await writeFile(
      join(overworld, folder, 'r.0.0.mca'),
      toolRegion.buildRegion([{ cx: 0, cz: 0, root: rootTag }]),
    );
  }
  const level = t.compound({
    Data: t.compound({
      LevelName: t.string('Shed'),
      DataVersion: t.int(DATA_VERSION),
      Version: t.compound({ Id: t.int(DATA_VERSION), Name: t.string('26.3'), Snapshot: t.byte(0) }),
    }),
  });
  await writeFile(join(dir, 'level.dat'), gzipSync(t.writeNbt(level)));
  const box: Cells = new Map();
  for (const [at, state] of cells) {
    const [x, y, z] = at.split(',').map(Number) as Vec3;
    if (
      x < SHED.from[0] ||
      x > SHED.to[0] ||
      y < SHED.from[1] ||
      y > SHED.to[1] ||
      z < SHED.from[2] ||
      z > SHED.to[2]
    )
      continue;
    box.set(`${x - SHED.from[0]},${y - SHED.from[1]},${z - SHED.from[2]}`, state);
  }
  return box;
}

// keep: a dense box of 40 by 32 by 40, every position a block: 51,200 entries, two parts.
function keep(): { blocks: Copied; cells: Cells } {
  const size: Vec3 = [40, 32, 40];
  const palette = STABLE_STATES.slice(0, 40);
  const data: number[] = [];
  const cells: Cells = new Map();
  for (let y = 0; y < size[1]; y += 1) {
    for (let z = 0; z < size[2]; z += 1) {
      for (let x = 0; x < size[0]; x += 1) {
        const index = (x * 7 + y * 13 + z * 3) % palette.length;
        data.push(x, y, z, index);
        cells.set(`${x},${y},${z}`, palette[index] as string);
      }
    }
  }
  return {
    blocks: { size, palette, blocks: Int32Array.from(data), blockEntities: [], entities: [] },
    cells,
  };
}
{
  const made = keep();
  const written = formats.writeSchem(
    { ...made.blocks, dataVersion: DATA_VERSION, name: 'Keep' },
    {
      dataVersion: DATA_VERSION,
    },
  );
  if (written.bytes === undefined) throw new Error('keep');
  // Not kept in sources/: made again here every time.
  wanted.keep = made.cells;
  (globalThis as { keepBytes?: Uint8Array }).keepBytes = written.bytes;
}

// -------------------------------------------------------------------------------------------
// Through the app's copy-building jobs
// -------------------------------------------------------------------------------------------

const scratch = await mkdtemp(join(tmpdir(), 'msm-sample-buildings-'));
const runner = createJobRunner();
let jobNumber = 0;
const files = (names: string[]) => ({
  files: names.map((name) => ({ name, bytes: sources[name] as Uint8Array })),
});
async function job(
  request: Record<string, unknown>,
  colours: unknown = null,
): Promise<Record<string, unknown>> {
  jobNumber += 1;
  const out = await runner.run(
    { kind: 'job', job: jobNumber, targetId: PROJECT_TARGET, colours, request },
    {
      ask: async (need: { need: string; names?: string[] }) => {
        if (need.need === 'files') return files(need.names ?? []);
        if (need.need === 'pictures') return { pictures: [] };
        return { ok: true };
      },
    },
  );
  return out.result as Record<string, unknown>;
}

/** The building and pieces of a copy the runner holds, as `makePieces` gives them. */
async function makePieces(
  copy: string,
  id: string,
): Promise<{ building: Element; pieces: Element[]; problems: unknown[] }> {
  const pieces: Element[] = [];
  let building: Element | undefined;
  let problems: unknown[] = [];
  let from = 0;
  for (;;) {
    const answer = await job({ type: 'makePieces', copy, id, from });
    if (answer.ok !== true) throw new Error(`${id}: ${JSON.stringify(answer)}`);
    const decode = (bytes: Uint8Array) => JSON.parse(new TextDecoder().decode(bytes));
    if (answer.building !== null) building = decode(answer.building as Uint8Array);
    if (from === 0) problems = answer.problems as unknown[];
    for (const bytes of answer.pieces as Uint8Array[]) pieces.push(decode(bytes));
    if (answer.next === null) break;
    from = answer.next as number;
  }
  if (building === undefined) throw new Error(`${id}: no building`);
  return { building, pieces, problems };
}

const made: { name: string; building: Element; pieces: Element[]; problems: unknown[] }[] = [];
const report: Record<string, unknown> = {};

async function fromFile(name: string, file: string, bytes = sources[file] as Uint8Array) {
  const read = await job({ type: 'readFile', copyId: name, file: { name: file, bytes } });
  if (read.ok !== true) throw new Error(`${file}: ${JSON.stringify(read.problems)}`);
  const pieces = await makePieces(name, `${NS}:${name}`);
  made.push({ name, ...pieces });
  report[name] = { source: file, problems: (read.copy as { problems: unknown[] }).problems };
}

// The CQ1 round trip: read, written again by writeLitematic, read again the same.
{
  const first = formats.readLitematic(sources['regions.litematic']);
  if (first.blocks === undefined) throw new Error(JSON.stringify(first.problems));
  const written = formats.writeLitematic(first.blocks, { dataVersion: DATA_VERSION, timestamp: 0 });
  if (written.bytes === undefined) throw new Error(JSON.stringify(written.problems));
  sources['regions-roundtrip.litematic'] = written.bytes;
  const second = formats.readLitematic(written.bytes);
  if (second.blocks === undefined) throw new Error(JSON.stringify(second.problems));
  sameCells('the round trip', cellsOf(second.blocks), new Map([...cellsOf(first.blocks)]));
  const nbtOf = (list: { pos: number[]; nbt: Uint8Array }[]) =>
    list
      .map((entry) => `${entry.pos.join(',')} ${binary.printSnbt(binary.readNbt(entry.nbt).root)}`)
      .sort();
  for (const key of ['blockEntities', 'entities'] as const) {
    if (JSON.stringify(nbtOf(first.blocks[key])) !== JSON.stringify(nbtOf(second.blocks[key]))) {
      throw new Error(`the round trip changed the ${key}`);
    }
  }
}
await fromFile('regions', 'regions-roundtrip.litematic');
await fromFile('cottage', 'cottage.schem');
await fromFile('tower', 'tower.schem');
await fromFile('named', 'named.schem');
await fromFile('legacy', 'legacy.schematic');
await fromFile('well', 'well.nbt');
await fromFile('keep', 'keep.schem', (globalThis as { keepBytes?: Uint8Array }).keepBytes);

// The model, voxelised with colours of a small made-up table (the real one needs the user's jar).
{
  const tableFile = join(scratch, 'colours.json');
  const table: [string, number[], number[]][] = [
    ['minecraft:black_concrete', [20, 21, 25], [20, 21, 25]],
    ['minecraft:oak_planks', [162, 130, 78], [162, 130, 78]],
    ['minecraft:red_concrete', [142, 32, 32], [142, 32, 32]],
    ['minecraft:stone_bricks', [122, 121, 122], [122, 121, 122]],
    ['minecraft:white_concrete', [207, 213, 214], [207, 213, 214]],
  ];
  await writeFile(
    tableFile,
    JSON.stringify({
      schema: 1,
      jarSha1: 'sample-buildings',
      blocks: table.map((entry) => entry[0]),
      side: Buffer.from(table.flatMap((entry) => entry[1])).toString('base64'),
      top: Buffer.from(table.flatMap((entry) => entry[2])).toString('base64'),
    }),
  );
  const colours = { cacheDir: scratch, tableFile, jarSha1: 'sample-buildings' };
  const answer = await job(
    {
      type: 'voxelise',
      copyId: 'hut',
      model: { name: 'hut.obj', bytes: sources['hut.obj'] },
      settings: { size: 12, fill: 'hollow', blocks: table.map((entry) => entry[0]) },
    },
    colours,
  );
  if (answer.ok !== true) throw new Error(`hut: ${JSON.stringify(answer)}`);
  made.push({ name: 'hut', ...(await makePieces('hut', `${NS}:hut`)) });
  report.hut = { source: 'hut.obj', triangles: answer.triangles };
}

// The plan.
{
  const answer = await job({ type: 'buildPlan', copyId: 'plan', plan: PLAN });
  if (answer.ok !== true) throw new Error(`plan: ${JSON.stringify(answer)}`);
  made.push({ name: 'plan', ...(await makePieces('plan', `${NS}:plan`)) });
  report.plan = { source: 'cottage-plan.json' };
}

// The world box.
{
  const world = join(scratch, 'Shed');
  wanted.shed = await makeSave(world);
  const answer = await job({
    type: 'readWorldBox',
    as: 'copy',
    id: 'shed',
    world: { dir: world, beside: [] },
    worldName: 'Shed',
    dimension: 'minecraft:overworld',
    from: SHED.from,
    to: SHED.to,
  });
  if (answer.ok !== true) throw new Error(`shed: ${JSON.stringify(answer)}`);
  made.push({ name: 'shed', ...(await makePieces('shed', `${NS}:shed`)) });
  report.shed = { source: 'a made-up save', report: answer.report };
}
await rm(scratch, { recursive: true, force: true });

// -------------------------------------------------------------------------------------------
// Every building is its source
// -------------------------------------------------------------------------------------------

function joined(entry: (typeof made)[number]): Copied {
  const byId = new Map(entry.pieces.map((piece) => [piece.id, piece.data]));
  const out = buildings.joinBuilding(entry.building.data, (id: string) => byId.get(id));
  if (out.missing.length > 0) throw new Error(`${entry.name}: missing ${out.missing}`);
  return out.blocks as Copied;
}
for (const entry of made) {
  const blocks = joined(entry);
  const cells = cellsOf(blocks);
  if (wanted[entry.name] !== undefined) sameCells(entry.name, cells, wanted[entry.name] as Cells);
  else if (cells.size === 0) throw new Error(`${entry.name}: no blocks`);
}
// The legacy and named states, spot-checked against the facts of both targets.
for (const check of [
  ...legacyChecks,
  ...namedChecks.map((entry) => ({ pair: entry.name, state: entry.state })),
]) {
  full(check.state);
}
{
  const legacy = joined(made.find((entry) => entry.name === 'legacy') as (typeof made)[number]);
  const chest = legacy.blockEntities.find((entry) => entry.pos.join(',') === '12,2,12');
  const items =
    chest === undefined ? '' : binary.printSnbt(binary.readNbt(chest.nbt).root.get('Items'));
  const form = legacyChecks.find((check) => check.tile !== undefined)?.tile as string;
  const formItems = binary.printSnbt(binary.parseSnbt(form).get('Items'));
  // The reader keeps a 1.12 chest's items in their 1.12 form; the facts' measured form is the
  // game's own conversion. Reported, not worked around: the game check leaves these items out.
  report.legacyChestItems = { read: items, facts: formItems, same: items === formItems };
}

// -------------------------------------------------------------------------------------------
// The project, saved and lowered
// -------------------------------------------------------------------------------------------

function registry() {
  const out = new core.ElementKindRegistry();
  for (const plugin of PLUGINS) core.registerPlugin(out, plugin);
  return out;
}
function project(withKeep: boolean) {
  const out = core.createEmptyProject(PROJECT_NAME, {
    targets: [PROJECT_TARGET],
    plugins: PLUGINS.map((plugin) => plugin.id),
  });
  out.namespaces.push({
    name: NS,
    assets: [],
    elements: made
      .filter((entry) => withKeep || entry.name !== 'keep')
      .flatMap((entry) => [entry.building, ...entry.pieces])
      .map((element) => core.createElement({ ...element, now: () => NOW })),
  });
  return out;
}
{
  const fs = core.createMemoryFileSystem();
  await core.saveProject(fs, project(false), registry());
  await rm(join(here, 'content'), { recursive: true, force: true });
  for (const [path, bytes] of Object.entries(fs.snapshot() as Record<string, Uint8Array>)) {
    const out = join(here, ...path.split('/'));
    await mkdir(dirname(out), { recursive: true });
    await writeFile(out, bytes);
  }
}
const lowered: Record<string, string[]> = {};
await rm(join(here, 'lowered'), { recursive: true, force: true });
for (const bundle of bundles) {
  const target = bundle.target;
  const expansion = await core.expandProject(project(true), PLUGINS, target);
  if (expansion.problems.length > 0) throw new Error(JSON.stringify(expansion.problems));
  const kinds = registry();
  const outRoot = join(here, 'lowered', target.id);
  const paths: string[] = [];
  for (const namespace of expansion.project.namespaces) {
    for (const element of namespace.elements) {
      const kind = kinds.get(element.kind);
      if (kind === undefined) throw new Error(`no kind ${element.kind}`);
      for (const file of await kind.lower({ ...element, namespace: namespace.name }, target)) {
        const path = join(outRoot, ...file.path.split('/'));
        await mkdir(dirname(path), { recursive: true });
        await writeFile(path, outputFileBytes(file));
        paths.push(file.path);
      }
    }
  }
  await writeFile(
    join(outRoot, 'pack.mcmeta'),
    `${JSON.stringify(defaultDataPackMcmeta(PROJECT_NAME, target), null, 2)}\n`,
  );
  lowered[target.id] = paths.sort();
}

// -------------------------------------------------------------------------------------------
// What the game must build
// -------------------------------------------------------------------------------------------

// A cell is an index into its turn's palette: 0 not checked, 1 air, 2 and on the building's states.
const TURNS = [0, 1, 2, 3] as const;
const turnName = ['', '/turned_90', '/turned_180', '/turned_270'];
/**
 * What the game builds differently from the building, measured on both targets (B1130 finding F3): the plan's window
 * panes next to the eaves' stairs, which the plan writes joined only along the wall, are joined to the stairs by the
 * shape updates of `place template` (a non-strict place). Given for the building as it is made; each turn's are
 * turned with the building. The game check takes these states at these places and no other.
 */
const PANE = (side: 'north' | 'south') =>
  `minecraft:glass_pane[east=true,${side === 'north' ? 'north=true,south=false' : 'north=false,south=true'},waterlogged=false,west=true]`;
const KNOWN: Record<string, { at: Vec3; building: string; game: string }[]> = {
  plan: (
    [
      [3, 3, 1, 'north'],
      [7, 3, 1, 'north'],
      [3, 3, 6, 'south'],
      [7, 3, 6, 'south'],
    ] as const
  ).map(([x, y, z, side]) => ({
    at: [x, y, z] as Vec3,
    building: 'minecraft:glass_pane[east=true,north=false,south=false,waterlogged=false,west=true]',
    game: PANE(side),
  })),
};
const KNOWN_WHY =
  'F3: the game joins these panes to the eaves (shape updates of a non-strict place template)';

/** The known differences of a building after a turn, as places in the turned box and the game's states. */
function knownOf(name: string, blocks: Copied, turns: 0 | 1 | 2 | 3) {
  const known = KNOWN[name] ?? [];
  if (known.length === 0) return [];
  const cells = cellsOf(blocks);
  for (const entry of known) {
    if (cells.get(entry.at.join(',')) !== full(entry.building)) {
      throw new Error(
        `${name} at ${entry.at}: the building no longer has ${entry.building}; measure F3 again`,
      );
    }
  }
  const game: Copied = {
    size: blocks.size,
    palette: known.map((entry) => entry.game),
    blocks: Int32Array.from(known.flatMap((entry, index) => [...entry.at, index])),
    blockEntities: [],
    entities: [],
  };
  const turned = buildings.turnBlocks(game, { turns }) as Copied;
  const out: { pos: number[]; state: string; why: string }[] = [];
  for (let i = 0; i < turned.blocks.length; i += 4) {
    out.push({
      pos: [
        turned.blocks[i] as number,
        turned.blocks[i + 1] as number,
        turned.blocks[i + 2] as number,
      ],
      state: turned.palette[turned.blocks[i + 3] as number] as string,
      why: KNOWN_WHY,
    });
  }
  return out;
}

const expectations = made.map((entry) => {
  const blocks = joined(entry);
  const data = entry.building.data as {
    origin: Vec3;
    size: Vec3;
    pieces: unknown[];
    generated_entries?: number[];
  };
  const functions = (lowered[PROJECT_TARGET] as string[]).filter((path) =>
    path.match(new RegExp(`/build/${entry.name}(/|\\.mcfunction$)`)),
  );
  // The steps after the entry are the parts and the last step (B1130b: the entry places nothing).
  const parts =
    functions.filter((path) => /\/part_\d+\.mcfunction$/.test(path) && !path.includes('/turned_'))
      .length - 1;
  return {
    name: entry.name,
    building: entry.building.id,
    size: data.size,
    origin: data.origin,
    pieces: data.pieces.length,
    parts,
    turns: TURNS.map((turns) => {
      const turned = buildings.turnBlocks(blocks, { turns }) as Copied;
      const at = buildings.turnBlockPos(data.origin, data.size, { turns }) as Vec3;
      const [sx, sy, sz] = turned.size;
      const palette = ['', 'minecraft:air', ...turned.palette];
      const cells = new Uint16Array(sx * sy * sz).fill(1);
      for (let i = 0; i < turned.blocks.length; i += 4) {
        const [x, y, z, s] = [
          turned.blocks[i],
          turned.blocks[i + 1],
          turned.blocks[i + 2],
          turned.blocks[i + 3],
        ] as number[];
        cells[(x as number) + sx * ((z as number) + sz * (y as number))] = (s as number) + 2;
      }
      const blockEntities = turned.blockEntities.map((entity) => {
        const tag = binary.readNbt(entity.nbt).root;
        const items = tag.get('Items');
        const counts: Record<string, number> = {};
        if (items?.isList()) {
          items.forEach(
            (item: {
              get(key: string): { getAsString(): string; getAsNumber(): number } | undefined;
            }) => {
              const id = item.get('id')?.getAsString() as string;
              counts[id] = (counts[id] ?? 0) + (item.get('count')?.getAsNumber() ?? 1);
            },
          );
        }
        // A 1.12 item (`Count`, `Damage`) is not checked: see legacyChestItems in the output.
        const old = items?.isList() === true && items.length > 0 && !items.get(0).has('count');
        return { pos: entity.pos, id: tag.getString('id'), items: old ? null : counts };
      });
      const entities: Record<string, number> = {};
      for (const entity of turned.entities) {
        const id = binary.readNbt(entity.nbt).root.getString('id');
        entities[id] = (entities[id] ?? 0) + 1;
      }
      return {
        function: `${NS}:build/${entry.name}${turnName[turns]}`,
        from: [-at[0], -at[1], -at[2]],
        size: [sx, sy, sz],
        palette,
        cells: deflateRawSync(Buffer.from(cells.buffer)).toString('base64'),
        blockEntities,
        entities,
        known: knownOf(entry.name, blocks, turns),
      };
    }),
  };
});
await mkdir(join(here, 'sources'), { recursive: true });
for (const [name, bytes] of Object.entries(sources))
  await writeFile(join(here, 'sources', name), bytes);
await writeFile(
  join(here, 'expectations.json'),
  `${JSON.stringify({ namespace: NS, projectTarget: PROJECT_TARGET, buildings: expectations }, null, 1)}\n`,
);
console.log(
  JSON.stringify(
    {
      buildings: made.map((entry) => ({
        name: entry.name,
        size: (entry.building.data as { size: Vec3 }).size,
        pieces: entry.pieces.length,
        blocks: joined(entry).blocks.length / 4,
        problems: (entry.problems as { code: string }[]).map((problem) => problem.code),
      })),
      lowered: Object.fromEntries(Object.entries(lowered).map(([id, paths]) => [id, paths.length])),
      legacyPairs: legacyChecks.length,
      namedStates: namedChecks.length,
      report,
    },
    null,
    1,
  ),
);
