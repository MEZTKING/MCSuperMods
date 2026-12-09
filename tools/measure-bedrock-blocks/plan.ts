/**
 * The every-state world's plan for the measuring tool: every state of the target's block list
 * at a place of its own, the strip of every biome, and the functions and console commands
 * that make the server build both.
 *
 * Only erasable TypeScript syntax (run under plain `node`).
 */
import { type BlockList, formatState } from '../measure-building-facts/states.ts';

/** Places a row and rows a layer; one free block between neighbours, three between layers. */
const GRID = 48;
const STEP = 2;
const LAYER_STEP = 4;
const BASE_Y = 200;
/** The commands a function holds at most: well under the game's limit for one call. */
const FUNCTION_LINES = 4096;
/** One biome a cell of 4 by 4 by 4, 24 cells a row, beside the blocks. */
const BIOME_ROW = 24;
const BIOME_Z = 100;

export interface Place {
  /** The state with every property, sorted by name: what `setblock` is given. */
  full: string;
  /** The state in the facts' form: properties at the block's default left out. */
  state: string;
  x: number;
  y: number;
  z: number;
}

/**
 * Every state of a block in the tables' order: the properties sorted by name, each property's
 * values in the block list's order, the last property changing fastest.
 */
export function statesOf(
  properties: Readonly<Record<string, readonly string[]>>,
): Record<string, string>[] {
  let states: Record<string, string>[] = [{}];
  for (const key of Object.keys(properties).sort()) {
    const next: Record<string, string>[] = [];
    for (const state of states) {
      for (const value of properties[key] as readonly string[])
        next.push({ ...state, [key]: value });
    }
    states = next;
  }
  return states;
}

/** A state in the facts' form: the properties that are not at the block's default. */
export function minimalState(
  name: string,
  properties: Readonly<Record<string, string>>,
  defaults: Readonly<Record<string, string>>,
): string {
  const kept: Record<string, string> = {};
  for (const [key, value] of Object.entries(properties)) {
    if (defaults[key] !== value) kept[key] = value;
  }
  return formatState(name, kept);
}

/** Every state of the block list, blocks sorted by name, each at its own place. */
export function places(blocks: BlockList): Place[] {
  const out: Place[] = [];
  for (const id of Object.keys(blocks).sort()) {
    const [properties, defaults] = blocks[id] as BlockList[string];
    const name = `minecraft:${id}`;
    for (const state of statesOf(properties)) {
      const i = out.length;
      const inLayer = i % (GRID * GRID);
      out.push({
        full: formatState(name, state),
        state: minimalState(name, state, defaults),
        x: (inLayer % GRID) * STEP,
        y: BASE_Y + Math.floor(i / (GRID * GRID)) * LAYER_STEP,
        z: Math.floor(inLayer / GRID) * STEP,
      });
    }
  }
  return out;
}

/** The corner of a biome's cell; its middle is one block in on every axis. */
export function biomeCell(i: number): { x: number; y: number; z: number } {
  return { x: (i % BIOME_ROW) * 4, y: BASE_Y, z: BIOME_Z + Math.floor(i / BIOME_ROW) * 4 };
}

export interface Plan {
  /** The functions by file name without its ending. */
  functions: Record<string, string>;
  /** Console commands before the functions: no random ticks, the area kept loaded, time stopped. */
  setup: string[];
  /** One `fillbiome` a biome. */
  biomeCommands: string[];
  /** The highest block the plan touches. */
  top: number;
}

/** The functions and commands that build the plan's world. `biomes` are namespaced ids. */
export function plan(placed: readonly Place[], biomes: readonly string[]): Plan {
  const functions: Record<string, string> = {};
  for (let at = 0; at < placed.length; at += FUNCTION_LINES) {
    const lines = placed
      .slice(at, at + FUNCTION_LINES)
      .map(({ full, x, y, z }) => `setblock ${x} ${y} ${z} ${full} strict`);
    functions[`place_${at / FUNCTION_LINES}`] = `${lines.join('\n')}\n`;
  }
  const lastBiome = biomeCell(Math.max(0, biomes.length - 1));
  const maxX = Math.max(GRID * STEP - 1, BIOME_ROW * 4 - 1);
  const maxZ = Math.max(GRID * STEP - 1, lastBiome.z + 3);
  return {
    functions,
    setup: ['gamerule random_tick_speed 0', `forceload add 0 0 ${maxX} ${maxZ}`, 'tick freeze'],
    biomeCommands: biomes.map((name, i) => {
      const { x, y, z } = biomeCell(i);
      return `fillbiome ${x} ${y} ${z} ${x + 3} ${y + 3} ${z + 3} ${name}`;
    }),
    top: placed.reduce((top, place) => Math.max(top, place.y), BASE_Y + 3),
  };
}
