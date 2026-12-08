/**
 * Item frames and the engine's things in Try it's view (plan brief B1085; ADR 0138 D11, D13 and
 * D17). The engine holds item frames beside the world (`RedstoneEngine.frames`) and runs items,
 * arrows, minecarts, lit TNT, lightning bolts and a killed mob's body (`thingViews`); none of
 * them is a block, so deepslate does not draw them. This file turns them into MSM's own boxes in
 * plain colours, drawn by the redstone pass (`piston-pass.ts`) through the shared batch:
 *
 * - a frame lies flat against the block it hangs on, a wooden border with the item's colour in
 *   the middle and a dark mark at its turn (one of eight, as the comparator reads it); a glow
 *   frame is the same (the engine does not tell them apart);
 * - an item is a small box in a warm colour, an arrow a thin shaft, a minecart a grey tub, a
 *   body a dark slab where the mob fell;
 * - lit TNT flashes white every half second of its fuse, as the game's does;
 * - a bolt is a bright column from the block it strikes up to the top of the area.
 *
 * The item's own picture from the client jar is not drawn here (MSM's look with or without it):
 * the colour is the block's fallback colour where the item is a block, else a plain gold.
 *
 * Part of the lazy `TryItCanvas` chunk.
 */

import type { RedstoneItemFrame, RedstoneThingView, Vec3 } from '@msm/sim';
import { fallbackLook } from '../render/fallback-colours';
import type { PistonBox } from './piston-pass';

type Rgba = readonly [number, number, number, number];

const rgba = (hex: number, a = 1): Rgba => [
  ((hex >> 16) & 255) / 255,
  ((hex >> 8) & 255) / 255,
  (hex & 255) / 255,
  a,
];

/** MSM's own colours for frames and things. */
export const THING_COLOURS = {
  frame: rgba(0x8a6a44),
  frameMark: rgba(0x2a1e12),
  item: rgba(0xe0b040),
  arrow: rgba(0xd8d0c0),
  minecart: rgba(0x6e6e72),
  tnt: rgba(0xd8463a),
  tntFlash: rgba(0xffffff),
  bolt: rgba(0xdde8ff, 0.85),
  body: rgba(0x4a1e1e, 0.8),
} as const;

/** A frame's thickness and border, in blocks. */
const FRAME_DEPTH = 1 / 16;
const FRAME_HALF = 6 / 16;
const ITEM_HALF = 4 / 16;
/** The ticks a flash of lit TNT lasts (the game flashes every 5 ticks of its fuse). */
export const TNT_FLASH_TICKS = 5;
/** How tall a bolt is drawn, in blocks above the block it strikes. */
export const BOLT_HEIGHT = 32;

const FACE_NORMAL: Readonly<Record<RedstoneItemFrame['facing'], Vec3>> = {
  down: { x: 0, y: -1, z: 0 },
  up: { x: 0, y: 1, z: 0 },
  north: { x: 0, y: 0, z: -1 },
  south: { x: 0, y: 0, z: 1 },
  west: { x: -1, y: 0, z: 0 },
  east: { x: 1, y: 0, z: 0 },
};

/** The colour an item is drawn in: its block's fallback colour, else plain gold. */
export function itemColour(item: string | undefined): Rgba {
  if (item === undefined) return THING_COLOURS.item;
  const look = fallbackLook(item);
  const side = look.side;
  return [side[0] / 255, side[1] / 255, side[2] / 255, 1];
}

/** A flat box on the face of the cell `pos` the frame hangs against, `half` blocks each way. */
function plate(frame: RedstoneItemFrame, half: number, from: number, to: number): [Vec3, Vec3] {
  const n = FACE_NORMAL[frame.facing];
  const centre = { x: frame.pos.x + 0.5, y: frame.pos.y + 0.5, z: frame.pos.z + 0.5 };
  // The frame lies against the block behind it: the cell's face opposite its facing.
  const back = { x: centre.x - n.x * 0.5, y: centre.y - n.y * 0.5, z: centre.z - n.z * 0.5 };
  const min = { x: back.x - half, y: back.y - half, z: back.z - half };
  const max = { x: back.x + half, y: back.y + half, z: back.z + half };
  for (const axis of ['x', 'y', 'z'] as const) {
    if (n[axis] === 0) continue;
    const a = back[axis] + n[axis] * from;
    const b = back[axis] + n[axis] * to;
    min[axis] = Math.min(a, b);
    max[axis] = Math.max(a, b);
  }
  return [min, max];
}

/** The two axes a frame lies along (its face's plane), in drawing order. */
function planeAxes(facing: RedstoneItemFrame['facing']): ['x' | 'y' | 'z', 'x' | 'y' | 'z'] {
  if (facing === 'up' || facing === 'down') return ['x', 'z'];
  if (facing === 'north' || facing === 'south') return ['x', 'y'];
  return ['z', 'y'];
}

/** The boxes of one item frame (see the file's comment). */
export function frameBoxes(frame: RedstoneItemFrame): PistonBox[] {
  const [bMin, bMax] = plate(frame, FRAME_HALF, 0, FRAME_DEPTH);
  const out: PistonBox[] = [{ min: bMin, max: bMax, rgba: THING_COLOURS.frame }];
  if (frame.item === undefined) return out;
  const [iMin, iMax] = plate(frame, ITEM_HALF, FRAME_DEPTH, FRAME_DEPTH * 2);
  out.push({ min: iMin, max: iMax, rgba: itemColour(frame.item) });
  // The turn's mark: a small square at one of eight places round the item.
  const [u, v] = planeAxes(frame.facing);
  const angle = ((frame.rotation % 8) * Math.PI) / 4;
  const r = ITEM_HALF * 0.7;
  const centre = { x: (iMin.x + iMax.x) / 2, y: (iMin.y + iMax.y) / 2, z: (iMin.z + iMax.z) / 2 };
  const at = { ...centre };
  at[u] += Math.sin(angle) * r;
  at[v] += Math.cos(angle) * r;
  const mark = 1 / 32;
  const mMin = { x: at.x - mark, y: at.y - mark, z: at.z - mark };
  const mMax = { x: at.x + mark, y: at.y + mark, z: at.z + mark };
  const n = FACE_NORMAL[frame.facing];
  for (const axis of ['x', 'y', 'z'] as const) {
    if (n[axis] === 0) continue;
    mMin[axis] = Math.min(iMin[axis], iMax[axis]) - (n[axis] < 0 ? 1 / 64 : 0);
    mMax[axis] = Math.max(iMin[axis], iMax[axis]) + (n[axis] > 0 ? 1 / 64 : 0);
  }
  out.push({ min: mMin, max: mMax, rgba: THING_COLOURS.frameMark });
  return out;
}

/** Whether lit TNT with `fuseLeft` ticks to go shows its white flash. */
export function tntFlashing(fuseLeft: number | undefined): boolean {
  if (fuseLeft === undefined) return false;
  return Math.floor(fuseLeft / TNT_FLASH_TICKS) % 2 === 0;
}

/** The boxes of one thing the engine runs (see the file's comment). */
export function thingBoxes(thing: RedstoneThingView, top = BOLT_HEIGHT): PistonBox[] {
  const [x0, y0, z0, x1, y1, z1] = thing.box;
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  switch (thing.kind) {
    case 'tnt':
      return [
        {
          min: { x: x0, y: y0, z: z0 },
          max: { x: x1, y: y1, z: z1 },
          rgba: tntFlashing(thing.fuseLeft) ? THING_COLOURS.tntFlash : THING_COLOURS.tnt,
        },
      ];
    case 'lightning_bolt': {
      const half = 0.12;
      return [
        {
          min: { x: cx - half, y: y0, z: cz - half },
          max: { x: cx + half, y: Math.max(y1, y0 + top), z: cz + half },
          rgba: THING_COLOURS.bolt,
        },
      ];
    }
    case 'arrow': {
      const half = 0.04;
      return [
        {
          min: { x: cx - half, y: y0, z: cz - half },
          max: { x: cx + half, y: Math.max(y1, y0 + 0.5), z: cz + half },
          rgba: THING_COLOURS.arrow,
        },
      ];
    }
    case 'minecart':
      return [
        {
          min: { x: x0, y: y0, z: z0 },
          max: { x: x1, y: Math.min(y1, y0 + 0.6), z: z1 },
          rgba: THING_COLOURS.minecart,
        },
      ];
    case 'body':
      return [
        {
          min: { x: x0, y: y0, z: z0 },
          max: { x: x1, y: y0 + 0.2, z: z1 },
          rgba: THING_COLOURS.body,
        },
      ];
    default: {
      const half = 0.125;
      return [
        {
          min: { x: cx - half, y: y0, z: cz - half },
          max: { x: cx + half, y: y0 + 2 * half, z: cz + half },
          rgba: THING_COLOURS.item,
        },
      ];
    }
  }
}

/** Every frame's and thing's boxes, in that order. */
export function sceneBoxes(
  frames: readonly RedstoneItemFrame[],
  things: readonly RedstoneThingView[],
  top = BOLT_HEIGHT,
): PistonBox[] {
  const out: PistonBox[] = [];
  for (const frame of frames) out.push(...frameBoxes(frame));
  for (const thing of things) out.push(...thingBoxes(thing, top));
  return out;
}
