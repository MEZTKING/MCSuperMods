/**
 * Moving pistons in Try it's view (plan brief B904, the B900 spike's R24; B1085 adds item frames
 * and the engine's things through `things-pass.ts`): while a piston moves,
 * the game holds `moving_piston` where its blocks go, and that block has no model; the game
 * draws the moving blocks by code. Here the engine's `movingPistons()` (where each block comes
 * from and goes, and how far it is at the end of the tick) is drawn as MSM's own boxes in each
 * block's plain colour, slid between the ticks with the clock's `alpha`, with the piston's head
 * and arm, and the base itself while it pulls back (its place holds a `moving_piston` too).
 *
 * Drawn after the vehicles with the depth buffer kept, through the shared `QuadBatch`. Part of
 * the lazy `TryItCanvas` chunk.
 */

import type {
  BlockPos,
  BlockState,
  MovingPiston,
  RedstoneItemFrame,
  RedstoneThingView,
  Vec3,
} from '@msm/sim';
import { fallbackLook } from '../render/fallback-colours';
import { FLOATS_PER_VERTEX, type QuadBatch } from '../render/particles';
import { sceneBoxes } from './things-pass';

/** One box to draw: its corners in blocks and its colour (0..1). */
export interface PistonBox {
  readonly min: Vec3;
  readonly max: Vec3;
  readonly rgba: readonly [number, number, number, number];
}

/** What the pass reads each frame. */
export interface PistonDrawSource {
  /** The pistons moving now (`RedstoneEngine.movingPistons`). */
  pistons(): readonly MovingPiston[];
  /** A block of the area, to read a piston's facing. */
  get(pos: BlockPos): BlockState | null;
  /** How many game ticks a piston takes to move (`timing.pistonMove`). */
  readonly ticks: number;
  /** The item frames to draw (`RedstoneEngine.frames`, B1085); absent: none. */
  frames?(): readonly RedstoneItemFrame[];
  /** The things the engine runs (`RedstoneEngine.thingViews`, B1085); absent: none. */
  things?(): readonly RedstoneThingView[];
}

const DIRS: Readonly<Record<string, Vec3>> = {
  down: { x: 0, y: -1, z: 0 },
  up: { x: 0, y: 1, z: 0 },
  north: { x: 0, y: 0, z: -1 },
  south: { x: 0, y: 0, z: 1 },
  west: { x: -1, y: 0, z: 0 },
  east: { x: 1, y: 0, z: 0 },
};

const HEAD = 4 / 16;
const ARM = 4 / 16;
/** MSM's own piston colours (the same as `render/redstone-looks.ts`). */
const PISTON_SIDE: readonly [number, number, number, number] = [
  0x8a / 255,
  0x8a / 255,
  0x86 / 255,
  1,
];
const ARM_COLOUR: readonly [number, number, number, number] = [
  0x8a / 255,
  0x6a / 255,
  0x44 / 255,
  1,
];

/** How far a move is at this frame: the engine's progress, eased back by the part of a tick left. */
export function framedProgress(piston: MovingPiston, alpha: number, ticks: number): number {
  const a = Math.min(1, Math.max(0, alpha));
  return Math.min(1, Math.max(0, piston.progress - (1 - a) / Math.max(1, ticks)));
}

/**
 * MSM's own colours of the blocks the plain fallback does not name and a moving structure is
 * often made of (B1085: slime and honey slide as one, a flying machine stops at obsidian).
 */
export const MOVING_COLOURS: Readonly<Record<string, readonly [number, number, number, number]>> = {
  'minecraft:slime_block': [0x7c / 255, 0xc8 / 255, 0x6a / 255, 1],
  'minecraft:honey_block': [0xf0 / 255, 0xa8 / 255, 0x30 / 255, 1],
  'minecraft:obsidian': [0x2a / 255, 0x1f / 255, 0x3d / 255, 1],
};

function colourOf(state: BlockState): readonly [number, number, number, number] {
  const own = MOVING_COLOURS[state.name];
  if (own !== undefined) return own;
  const side = fallbackLook(state.name).side;
  return [side[0] / 255, side[1] / 255, side[2] / 255, 1];
}

/** A box of `size` blocks on each axis but `along`, `thick` blocks thick at `at` on that axis. */
function slab(
  pos: Vec3,
  dir: Vec3,
  from: number,
  to: number,
  margin: number,
): { min: Vec3; max: Vec3 } {
  const axis = dir.x !== 0 ? 'x' : dir.y !== 0 ? 'y' : 'z';
  const sign = dir[axis];
  const lo = sign > 0 ? from : 1 - to;
  const hi = sign > 0 ? to : 1 - from;
  const min = { x: pos.x + margin, y: pos.y + margin, z: pos.z + margin };
  const max = { x: pos.x + 1 - margin, y: pos.y + 1 - margin, z: pos.z + 1 - margin };
  min[axis] = pos[axis] + lo;
  max[axis] = pos[axis] + hi;
  return { min, max };
}

/** The boxes of one moving piston at progress `p` (see the file's comment). */
export function pistonBoxes(
  piston: MovingPiston,
  p: number,
  facing: string | undefined,
): PistonBox[] {
  const out: PistonBox[] = [];
  for (const block of piston.blocks) {
    const at = {
      x: block.from.x + (block.to.x - block.from.x) * p,
      y: block.from.y + (block.to.y - block.from.y) * p,
      z: block.from.z + (block.to.z - block.from.z) * p,
    };
    out.push({
      min: at,
      max: { x: at.x + 1, y: at.y + 1, z: at.z + 1 },
      rgba: colourOf(block.state),
    });
  }
  const dir = facing === undefined ? undefined : DIRS[facing];
  if (dir === undefined) return out;
  // How far the head stands out of the base: 0 (in) to 1 (out).
  const out01 = piston.extending ? p : 1 - p;
  const base = piston.piston;
  if (!piston.extending) {
    // The base's own place holds a moving piston while it pulls back: draw the base.
    const back = slab(base, dir, 0, 1 - HEAD, 0);
    out.push({ ...back, rgba: PISTON_SIDE });
  }
  const head = slab(base, dir, 1 - HEAD + out01, 1 + out01, 0);
  out.push({ ...head, rgba: PISTON_SIDE });
  if (out01 > 0) {
    const arm = slab(base, dir, 1 - HEAD, 1 - HEAD + out01, (1 - ARM) / 2);
    out.push({ ...arm, rgba: ARM_COLOUR });
  }
  return out;
}

const SHADE = { up: 1, down: 0.5, x: 0.8, z: 0.65 } as const;

/** Writes one box's 36 vertices; returns the next offset. */
export function writeBox(out: Float32Array, offset: number, box: PistonBox): number {
  const { min: a, max: b, rgba } = box;
  const v = (x: number, y: number, z: number): Vec3 => ({ x, y, z });
  const faces: [number, Vec3[]][] = [
    [SHADE.up, [v(a.x, b.y, a.z), v(a.x, b.y, b.z), v(b.x, b.y, b.z), v(b.x, b.y, a.z)]],
    [SHADE.down, [v(a.x, a.y, a.z), v(b.x, a.y, a.z), v(b.x, a.y, b.z), v(a.x, a.y, b.z)]],
    [SHADE.x, [v(a.x, a.y, a.z), v(a.x, a.y, b.z), v(a.x, b.y, b.z), v(a.x, b.y, a.z)]],
    [SHADE.x, [v(b.x, a.y, a.z), v(b.x, b.y, a.z), v(b.x, b.y, b.z), v(b.x, a.y, b.z)]],
    [SHADE.z, [v(a.x, a.y, a.z), v(a.x, b.y, a.z), v(b.x, b.y, a.z), v(b.x, a.y, a.z)]],
    [SHADE.z, [v(a.x, a.y, b.z), v(b.x, a.y, b.z), v(b.x, b.y, b.z), v(a.x, b.y, b.z)]],
  ];
  let at = offset;
  for (const [shade, corners] of faces) {
    for (const index of [0, 1, 2, 0, 2, 3]) {
      const c = corners[index] as Vec3;
      out[at] = c.x;
      out[at + 1] = c.y;
      out[at + 2] = c.z;
      out[at + 3] = 0.5;
      out[at + 4] = 0.5;
      out[at + 5] = rgba[0] * shade;
      out[at + 6] = rgba[1] * shade;
      out[at + 7] = rgba[2] * shade;
      out[at + 8] = rgba[3];
      at += FLOATS_PER_VERTEX;
    }
  }
  return at;
}

/** Draws the moving pistons (see the file's comment). */
export class PistonPass {
  private vertices = new Float32Array(0);
  private readonly batch: Pick<QuadBatch, 'white' | 'draw'>;

  constructor(batch: Pick<QuadBatch, 'white' | 'draw'>) {
    this.batch = batch;
  }

  /** Draws every moving piston, item frame and thing; returns how many boxes. */
  draw(source: PistonDrawSource, clip: ArrayLike<number>, alpha: number): number {
    const moving = source.pistons();
    const frames = source.frames?.() ?? [];
    const things = source.things?.() ?? [];
    if (moving.length === 0 && frames.length === 0 && things.length === 0) return 0;
    const boxes: PistonBox[] = sceneBoxes(frames, things);
    for (const piston of moving) {
      const p = framedProgress(piston, alpha, source.ticks);
      boxes.push(...pistonBoxes(piston, p, source.get(piston.piston)?.properties.facing));
    }
    if (boxes.length === 0) return 0;
    const needed = boxes.length * 36 * FLOATS_PER_VERTEX;
    if (this.vertices.length < needed) this.vertices = new Float32Array(needed);
    let offset = 0;
    for (const box of boxes) offset = writeBox(this.vertices, offset, box);
    this.batch.draw(clip, this.vertices.subarray(0, offset), [
      {
        texture: this.batch.white,
        first: 0,
        count: offset / FLOATS_PER_VERTEX,
        cutout: 0.1,
        depthWrite: true,
      },
    ]);
    return boxes.length;
  }
}
