/**
 * A made-up target for the plan tests: enough blocks for every rule of the generator, with rough
 * colours typed by hand for the tests (not measured from a jar, not copied from any table). The
 * app makes the real table from the user's own Minecraft files.
 */
import {
  type BlockColourTable,
  blockColour,
  blockColourTableOf,
  type CopiedBlocks,
  type Rgb,
  type TargetBlockStates,
} from '../../src';
import { blockFamilies } from '../../src/plan';

const BOOL = ['true', 'false'];
const SIDES = ['north', 'south', 'west', 'east'];
const PLAIN: TargetBlockStates[string] = [{}, {}];
const STAIRS: TargetBlockStates[string] = [
  {
    facing: SIDES,
    half: ['top', 'bottom'],
    shape: ['straight', 'inner_left', 'inner_right', 'outer_left', 'outer_right'],
    waterlogged: BOOL,
  },
  { facing: 'north', half: 'bottom', shape: 'straight', waterlogged: 'false' },
];
const SLAB: TargetBlockStates[string] = [
  { type: ['top', 'bottom', 'double'], waterlogged: BOOL },
  { type: 'bottom', waterlogged: 'false' },
];
const DOOR: TargetBlockStates[string] = [
  { facing: SIDES, half: ['upper', 'lower'], hinge: ['left', 'right'], open: BOOL, powered: BOOL },
  { facing: 'north', half: 'lower', hinge: 'left', open: 'false', powered: 'false' },
];
const LOG: TargetBlockStates[string] = [{ axis: ['x', 'y', 'z'] }, { axis: 'y' }];

/** Woods: planks with stairs, a slab, a door and a log. */
const WOODS: Record<string, string> = {
  oak: '#a2834f',
  spruce: '#735531',
  birch: '#c0af79',
  jungle: '#a07350',
  acacia: '#a85a32',
  dark_oak: '#432b14',
  mangrove: '#763631',
  cherry: '#e2b2ac',
  bamboo: '#c2ad50',
};

/** Full blocks with stairs and a slab: the stem of the stairs' name, the full block, a colour. */
const FAMILIES: readonly (readonly [stem: string, full: string, colour: string])[] = [
  ['stone', 'stone', '#7e7e7e'],
  ['cobblestone', 'cobblestone', '#7a7a7a'],
  ['stone_brick', 'stone_bricks', '#787878'],
  ['mossy_stone_brick', 'mossy_stone_bricks', '#737960'],
  ['andesite', 'andesite', '#888888'],
  ['polished_andesite', 'polished_andesite', '#848685'],
  ['diorite', 'diorite', '#bdbcbd'],
  ['polished_diorite', 'polished_diorite', '#c0c0c1'],
  ['granite', 'granite', '#95675a'],
  ['polished_granite', 'polished_granite', '#9a6a59'],
  ['sandstone', 'sandstone', '#d8cb9b'],
  ['smooth_sandstone', 'smooth_sandstone', '#dfd4a5'],
  ['red_sandstone', 'red_sandstone', '#ba6621'],
  ['brick', 'bricks', '#966153'],
  ['mud_brick', 'mud_bricks', '#89684f'],
  ['cobbled_deepslate', 'cobbled_deepslate', '#4d4d50'],
  ['deepslate_brick', 'deepslate_bricks', '#464646'],
  ['deepslate_tile', 'deepslate_tiles', '#363637'],
  ['blackstone', 'blackstone', '#2a2429'],
  ['polished_blackstone_brick', 'polished_blackstone_bricks', '#302a31'],
  ['nether_brick', 'nether_bricks', '#2c1519'],
  ['red_nether_brick', 'red_nether_bricks', '#451a1e'],
  ['quartz', 'quartz_block', '#ece6df'],
  ['purpur', 'purpur_block', '#a97da9'],
  ['prismarine', 'prismarine', '#639c97'],
  ['dark_prismarine', 'dark_prismarine', '#335b4c'],
  ['end_stone_brick', 'end_stone_bricks', '#dadda0'],
  ['tuff_brick', 'tuff_bricks', '#62675f'],
];

const DYES: Record<string, readonly [concrete: string, terracotta: string, wool: string]> = {
  white: ['#cfd5d6', '#d1b2a1', '#e9ecec'],
  orange: ['#e06101', '#a15325', '#f07613'],
  magenta: ['#a9309f', '#95586c', '#bd44b3'],
  light_blue: ['#2489c7', '#716c8a', '#3aafd9'],
  yellow: ['#f1af15', '#ba8523', '#f8c527'],
  lime: ['#5ea918', '#677535', '#70b919'],
  pink: ['#d6658f', '#a14e4e', '#ed8dac'],
  gray: ['#36393d', '#392a23', '#3e4447'],
  light_gray: ['#7d7d73', '#876a61', '#8e8e86'],
  cyan: ['#157788', '#565b5b', '#158991'],
  purple: ['#64209c', '#764656', '#792aac'],
  blue: ['#2d2f8f', '#4a3b5b', '#35399d'],
  brown: ['#603c20', '#4d3323', '#724728'],
  green: ['#495b24', '#4c532a', '#546d1b'],
  red: ['#8e2121', '#8f3d2e', '#a02722'],
  black: ['#080a0f', '#251610', '#141519'],
};

/** Full blocks with neither stairs nor a slab of their own. */
const OTHERS: Record<string, string> = {
  terracotta: '#985e44',
  calcite: '#dfe0dc',
  smooth_stone: '#9e9e9e',
  dripstone_block: '#866b5c',
};

const rgb = (hex: string): Rgb => {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

function make(): {
  states: TargetBlockStates;
  colours: BlockColourTable;
  building: string[];
} {
  const states: Record<string, TargetBlockStates[string]> = {};
  const colours = new Map<string, { side: Rgb }>();
  const building: string[] = [];
  const full = (name: string, hex: string): void => {
    states[name] = PLAIN;
    colours.set(`minecraft:${name}`, { side: rgb(hex) });
    building.push(`minecraft:${name}`);
  };
  for (const [stem, hex] of Object.entries(WOODS)) {
    full(`${stem}_planks`, hex);
    states[`${stem}_stairs`] = STAIRS;
    states[`${stem}_slab`] = SLAB;
    states[`${stem}_door`] = DOOR;
    states[stem === 'bamboo' ? 'bamboo_block' : `${stem}_log`] = LOG;
  }
  for (const [stem, name, hex] of FAMILIES) {
    full(name, hex);
    states[`${stem}_stairs`] = STAIRS;
    states[`${stem}_slab`] = SLAB;
  }
  for (const [dye, [concrete, terracotta, wool]] of Object.entries(DYES)) {
    full(`${dye}_concrete`, concrete);
    full(`${dye}_terracotta`, terracotta);
    full(`${dye}_wool`, wool);
  }
  for (const [name, hex] of Object.entries(OTHERS)) full(name, hex);
  // A slab without stairs is no family.
  states.smooth_stone_slab = SLAB;
  // The plant: `bamboo_stairs` are made of `bamboo_planks`, not of this.
  states.bamboo = [
    { age: ['0', '1'], leaves: ['none', 'small', 'large'], stage: ['0', '1'] },
    { age: '0', leaves: 'none', stage: '0' },
  ];
  states.glass = PLAIN;
  colours.set('minecraft:glass', { side: rgb('#c8eef6') });
  states.glass_pane = [
    { east: BOOL, north: BOOL, south: BOOL, waterlogged: BOOL, west: BOOL },
    { east: 'false', north: 'false', south: 'false', waterlogged: 'false', west: 'false' },
  ];
  states.ladder = [
    { facing: SIDES, waterlogged: BOOL },
    { facing: 'north', waterlogged: 'false' },
  ];
  return { states, colours: blockColourTableOf(colours), building: building.sort() };
}

const made = make();

/** The made-up target's block states. */
export const STATES: TargetBlockStates = made.states;
/** Its colour table. */
export const COLOURS: BlockColourTable = made.colours;
/** Its building blocks, as the facts give them. */
export const BUILDING_BLOCKS: { blocks: readonly string[] } = { blocks: made.building };
/** A colour table without a block: Minecraft's files are not there. */
export const NO_COLOURS: BlockColourTable = blockColourTableOf([]);

/** A fingerprint of a building's blocks and palette (FNV-1a, 32 bits). */
export function fingerprint(blocks: CopiedBlocks): string {
  let hash = 0x811c9dc5;
  const mix = (byte: number): void => {
    hash ^= byte & 255;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  };
  for (const value of blocks.size) mix(value);
  for (let i = 0; i < blocks.blocks.length; i += 1) {
    const value = blocks.blocks[i] as number;
    mix(value);
    mix(value >> 8);
    mix(value >> 16);
  }
  for (const state of blocks.palette) {
    for (let i = 0; i < state.length; i += 1) mix(state.charCodeAt(i));
    mix(0);
  }
  return hash.toString(16).padStart(8, '0');
}

/** The state at a place of a building, or `undefined` for air. */
export function at(blocks: CopiedBlocks, x: number, y: number, z: number): string | undefined {
  const data = blocks.blocks;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i] === x && data[i + 1] === y && data[i + 2] === z) {
      return blocks.palette[data[i + 3] as number];
    }
  }
  return undefined;
}

/** How many blocks of a building have a state that passes a test. */
export function countOf(blocks: CopiedBlocks, test: (state: string) => boolean): number {
  const wanted = blocks.palette.map(test);
  let count = 0;
  for (let i = 3; i < blocks.blocks.length; i += 4) {
    if (wanted[blocks.blocks[i] as number] === true) count += 1;
  }
  return count;
}

const FAMILY_FULL = new Map<string, string>();
for (const family of blockFamilies(STATES)) {
  FAMILY_FULL.set(family.stairs, family.full);
  FAMILY_FULL.set(family.slab, family.full);
}

/** A block's colours for a picture: the table's, a family's full block for stairs and slabs. */
export function pictureColour(name: string): {
  top: readonly [number, number, number];
  side: readonly [number, number, number];
} {
  const known = blockColour(COLOURS, FAMILY_FULL.get(name) ?? name);
  if (known !== undefined) return known;
  const flat = (colour: readonly [number, number, number]) => ({ top: colour, side: colour });
  if (name.endsWith('_pane')) return flat([150, 200, 225]);
  if (name.endsWith('_door')) {
    const planks = blockColour(COLOURS, name.replace(/_door$/, '_planks'))?.side ?? [120, 90, 50];
    return flat([planks[0] * 0.6, planks[1] * 0.6, planks[2] * 0.6]);
  }
  if (name.endsWith('_log')) return flat([107, 82, 51]);
  return flat([255, 0, 255]);
}
