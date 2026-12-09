/**
 * The light layouts B1156 measured on the game (TQ3, `docs/reference/spikes/b1156/results/<target>/
 * light.json`, read-only): each layout's blocks, built in open air, and the block and sky light
 * the game gave in a slice through it (rows y 7 to -13, columns x -8 to 8, at z 0), after the light
 * engine had settled. This reader lays a layout in a `SimWorld` for the engine.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { type BlockPos, type BlockState, SimWorld } from '../../src/index.js';
import { REPO_ROOT } from '../lower-fixture.js';

/** The spike's results for a target id (its folder under the spike's `results/`). */
export interface SpikeLight {
  readonly builds: Readonly<Record<string, readonly string[]>>;
  readonly reads: Readonly<Record<string, readonly string[] | Readonly<Record<string, string>>>>;
}

export function readSpikeLight(targetId: string): SpikeLight {
  const path = join(REPO_ROOT, 'docs/reference/spikes/b1156/results', targetId, 'light.json');
  return JSON.parse(readFileSync(path, 'utf8')) as SpikeLight;
}

/** The slice's rows, top first, and columns. */
export const SLICE_TOP = 7;
export const SLICE_BOTTOM = -13;
export const SLICE_X = 8;

/** How far the test world reaches around a layout's origin (the spike cleared 10 around it). */
const REACH_XZ = 12;
const BELOW = 14;
const ABOVE = 12;

/** A state from the game's text, `Block{minecraft:stone_slab}[type=bottom,waterlogged=false]`. */
export function stateFromGame(text: string): BlockState {
  const match = /^Block\{([^}]+)\}(?:\[(.*)\])?$/.exec(text);
  if (match === null) throw new Error(`Not a block state: ${text}`);
  const properties: Record<string, string> = {};
  for (const pair of (match[2] ?? '').split(',').filter((p) => p !== '')) {
    const [name, value] = pair.split('=') as [string, string];
    properties[name] = value;
  }
  return { name: match[1] as string, properties };
}

/** A world holding one layout, and the cell of a layout position. */
export interface LayoutWorld {
  readonly world: SimWorld;
  cell(x: number, y: number, z: number): BlockPos;
}

export function layoutWorld(builds: readonly string[]): LayoutWorld {
  const world = new SimWorld(REACH_XZ * 2 + 1, BELOW + ABOVE + 1, REACH_XZ * 2 + 1);
  const cell = (x: number, y: number, z: number): BlockPos => ({
    x: x + REACH_XZ,
    y: y + BELOW,
    z: z + REACH_XZ,
  });
  for (const line of builds) {
    const [x, y, z, state] = line.split(' ', 4) as [string, string, string, string];
    const air = state === 'Block{minecraft:air}';
    world.set(cell(Number(x), Number(y), Number(z)), air ? null : stateFromGame(state));
  }
  return { world, cell };
}

/** The slice as the spike wrote it, from light readers. */
export function sliceOf(
  layout: LayoutWorld,
  block: (pos: BlockPos) => number,
  sky: (pos: BlockPos) => number,
): string[] {
  const rows: string[] = [];
  for (let y = SLICE_TOP; y >= SLICE_BOTTOM; y -= 1) {
    const cells: string[] = [];
    for (let x = -SLICE_X; x <= SLICE_X; x += 1) {
      const pos = layout.cell(x, y, 0);
      cells.push(`${block(pos)}/${sky(pos)}`);
    }
    rows.push(`y${y >= 0 ? '+' : ''}${y}: ${cells.join(' ')}`);
  }
  return rows;
}

/** The cells where two slices differ, as `x,y: game a, ours b`. */
export function sliceDifferences(game: readonly string[], ours: readonly string[]): string[] {
  const out: string[] = [];
  game.forEach((row, r) => {
    const want = row.split(': ')[1]?.split(' ') ?? [];
    const got = ours[r]?.split(': ')[1]?.split(' ') ?? [];
    want.forEach((cell, c) => {
      if (got[c] !== cell)
        out.push(`${c - SLICE_X},${SLICE_TOP - r}: game ${cell}, ours ${got[c]}`);
    });
  });
  return out;
}
