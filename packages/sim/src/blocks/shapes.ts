/**
 * The boxes of each block type, as the player collides with them and points at them (ADR 0085
 * D5: `msm:shape` boxes for walking and picking). `msm:shape` boxes turn with the block's axis
 * or facing as the runtime turns them (ADR 0067 D3). The type shapes are MSM's own reading of
 * the game's visible outlines and walls, in pixels; where they matter for a scenario, the
 * parity fixture checks them (ADR 0085 D10).
 */
import type { BlockState, Box, Vec3 } from '../types.js';
import {
  clockwise,
  counterClockwise,
  HORIZONTALS,
  type Horizontal,
  isHorizontal,
  opposite,
} from './directions.js';
import { isType2, type Types2Facts } from './types2/facts.js';
import { types2Collision, types2Outline } from './types2/shapes.js';
import { isType3, type Types3Facts } from './types3/facts.js';
import { types3Collision, types3Outline } from './types3/shapes.js';

/** A box in pixels, 0 to 16 inside the block. */
export type PixelBox = readonly [number, number, number, number, number, number];

/** The full cube, in block units. */
export const FULL_CUBE: Box = Object.freeze([0, 0, 0, 1, 1, 1]) as Box;

/** No boxes. */
export const NO_BOXES: readonly Box[] = Object.freeze([]);

/** A pixel box as a block-unit box, each axis ordered. */
export function toBox(box: PixelBox): Box {
  const [x1, y1, z1, x2, y2, z2] = box;
  return Object.freeze([
    Math.min(x1, x2) / 16,
    Math.min(y1, y2) / 16,
    Math.min(z1, z2) / 16,
    Math.max(x1, x2) / 16,
    Math.max(y1, y2) / 16,
    Math.max(z1, z2) / 16,
  ]) as Box;
}

/** A quarter turn about Y as a model's `y: 90` (north to east), in pixels. */
export function turnY(b: PixelBox): PixelBox {
  return [16 - b[5], b[1], b[0], 16 - b[2], b[4], b[3]];
}

/** A quarter turn about X as a model's `x: 90` (north to down, up to north), in pixels. */
export function turnX(b: PixelBox): PixelBox {
  return [b[0], b[2], 16 - b[4], b[3], b[5], 16 - b[1]];
}

const repeat = (turn: (b: PixelBox) => PixelBox, times: number) => (b: PixelBox) => {
  let out = b;
  for (let i = 0; i < times; i += 1) out = turn(out);
  return out;
};

/** Boxes written for axis `y` turned to `axis`, as the pillar block state turns its model. */
export function pillarTurn(axis: string): (b: PixelBox) => PixelBox {
  if (axis === 'z') return turnX;
  if (axis === 'x') return (b) => turnY(turnX(b));
  return (b) => b;
}

/** Boxes written facing north turned to `facing`, as the facing block states turn their model. */
export function facingTurn(facing: string): (b: PixelBox) => PixelBox {
  switch (facing) {
    case 'east':
      return turnY;
    case 'south':
      return repeat(turnY, 2);
    case 'west':
      return repeat(turnY, 3);
    case 'down':
      return turnX;
    case 'up':
      return repeat(turnX, 3);
    default:
      return (b) => b;
  }
}

/** Boxes written for a block facing north (or the north side), turned to a horizontal side. */
const onSide = (side: Horizontal, box: PixelBox): PixelBox => facingTurn(side)(box);

const boxes = (...pixels: PixelBox[]): readonly Box[] => Object.freeze(pixels.map(toBox));

const prop = (state: BlockState, name: string): string | undefined => state.properties[name];

/** The side a horizontal state property names, or north. */
const horizontalOf = (state: BlockState, name = 'facing'): Horizontal => {
  const value = prop(state, name);
  return value !== undefined && isHorizontal(value) ? value : 'north';
};

/** Slabs: the half, or the full cube for a double slab. */
function slabBoxes(state: BlockState): readonly Box[] {
  const type = prop(state, 'type');
  if (type === 'double') return [FULL_CUBE];
  return type === 'top' ? boxes([0, 8, 0, 16, 16, 16]) : boxes([0, 0, 0, 16, 8, 16]);
}

/** One eighth of a cube in the upper or lower layer, at the corner of two horizontal sides. */
function quarter(layer: 'upper' | 'lower', a: Horizontal, b: Horizontal): PixelBox {
  const xs: [number, number] =
    a === 'east' || b === 'east' ? [8, 16] : a === 'west' || b === 'west' ? [0, 8] : [0, 16];
  const zs: [number, number] =
    a === 'south' || b === 'south' ? [8, 16] : a === 'north' || b === 'north' ? [0, 8] : [0, 16];
  const ys: [number, number] = layer === 'upper' ? [8, 16] : [0, 8];
  return [xs[0], ys[0], zs[0], xs[1], ys[1], zs[1]];
}

/** Stairs: the half slab plus the steps of their shape (straight, inner or outer corners). */
function stairsBoxes(state: BlockState): readonly Box[] {
  const facing = horizontalOf(state);
  const top = prop(state, 'half') === 'top';
  const base: PixelBox = top ? [0, 8, 0, 16, 16, 16] : [0, 0, 0, 16, 8, 16];
  const layer = top ? 'lower' : 'upper';
  const back = facing;
  const front = opposite(facing);
  const left = counterClockwise(facing);
  const right = clockwise(facing);
  const shape = prop(state, 'shape') ?? 'straight';
  const steps: PixelBox[] = [];
  switch (shape) {
    case 'outer_left':
      steps.push(quarter(layer, back, left));
      break;
    case 'outer_right':
      steps.push(quarter(layer, back, right));
      break;
    case 'inner_left':
      steps.push(quarter(layer, back, back), quarter(layer, front, left));
      break;
    case 'inner_right':
      steps.push(quarter(layer, back, back), quarter(layer, front, right));
      break;
    default:
      steps.push(quarter(layer, back, back));
  }
  return boxes(base, ...steps);
}

/** A post and arms towards each connected side, as fences, walls and panes have. */
function crossBoxes(
  state: BlockState,
  post: PixelBox,
  arm: (side: Horizontal, value: string) => PixelBox | undefined,
): readonly Box[] {
  const out: PixelBox[] = [post];
  for (const side of HORIZONTALS) {
    const value = prop(state, side);
    if (value === undefined) continue;
    const box = arm(side, value);
    if (box !== undefined) out.push(box);
  }
  return boxes(...out);
}

/** Fences: a 4-pixel post and 2-pixel arms; walls one and a half blocks high. */
function fenceBoxes(state: BlockState, height: number): readonly Box[] {
  return crossBoxes(state, [6, 0, 6, 10, height, 10], (side, value) =>
    value === 'true' ? onSide(side, [7, 0, 0, 9, height, 6]) : undefined,
  );
}

/** Walls: an 8-pixel post when `up`, and 6-pixel sides, low or tall. */
function wallBoxes(state: BlockState, collision: boolean): readonly Box[] {
  const tall = collision ? 24 : 16;
  const low = collision ? 24 : 14;
  const post: PixelBox = [4, 0, 4, 12, prop(state, 'up') === 'false' ? 0 : tall, 12];
  const out = crossBoxes(state, post, (side, value) => {
    if (value === 'none') return undefined;
    return onSide(side, [5, 0, 0, 11, value === 'tall' ? tall : low, 8]);
  });
  return out.filter((box) => box[4] > box[1]);
}

/** Panes: a 2-pixel post and arms. */
function paneBoxes(state: BlockState): readonly Box[] {
  return crossBoxes(state, [7, 0, 7, 9, 16, 9], (side, value) =>
    value === 'true' ? onSide(side, [7, 0, 0, 9, 16, 7]) : undefined,
  );
}

/** Fence gates: across the facing, one and a half blocks high to walk into, lowered in a wall. */
function gateBoxes(state: BlockState, collision: boolean): readonly Box[] {
  if (collision && prop(state, 'open') === 'true') return NO_BOXES;
  const facing = horizontalOf(state);
  const height = collision ? 24 : prop(state, 'in_wall') === 'true' ? 13 : 16;
  const alongX = facing === 'north' || facing === 'south';
  return boxes(alongX ? [0, 0, 6, 16, height, 10] : [6, 0, 0, 10, height, 16]);
}

/** A 3-pixel panel against one side. */
const panel = (side: Horizontal): PixelBox => onSide(side, [0, 0, 0, 16, 16, 3]);

/**
 * Doors: a 3-pixel panel on the side nearest the player who placed it; open, it swings to the
 * hinge side (counter-clockwise of the facing for a left hinge, clockwise for a right one).
 */
function doorBoxes(state: BlockState): readonly Box[] {
  const facing = horizontalOf(state);
  if (prop(state, 'open') !== 'true') return boxes(panel(opposite(facing)));
  const hingeRight = prop(state, 'hinge') === 'right';
  return boxes(panel(hingeRight ? clockwise(facing) : counterClockwise(facing)));
}

/** Trapdoors: a 3-pixel slab in their half, or, open, a panel against the block they hang on. */
function trapdoorBoxes(state: BlockState): readonly Box[] {
  if (prop(state, 'open') === 'true') return boxes(panel(opposite(horizontalOf(state))));
  return prop(state, 'half') === 'top'
    ? boxes([0, 13, 0, 16, 16, 16])
    : boxes([0, 0, 0, 16, 3, 16]);
}

/** Buttons: 6 by 4 pixels, 2 deep (1 when pressed), on a floor, ceiling or wall. */
function buttonBoxes(state: BlockState): readonly Box[] {
  const facing = horizontalOf(state);
  const depth = prop(state, 'powered') === 'true' ? 1 : 2;
  const face = prop(state, 'face') ?? 'wall';
  if (face === 'wall') {
    // On the side opposite its facing, against the block it is pressed into.
    return boxes(onSide(opposite(facing), [5, 6, 0, 11, 10, depth]));
  }
  const alongX = facing === 'north' || facing === 'south';
  const [x1, x2, z1, z2] = alongX ? [5, 11, 6, 10] : [6, 10, 5, 11];
  return face === 'ceiling'
    ? boxes([x1, 16 - depth, z1, x2, 16, z2])
    : boxes([x1, 0, z1, x2, depth, z2]);
}

/** Pressure plates: one pixel high, half a pixel when pressed. */
function plateBoxes(state: BlockState): readonly Box[] {
  const pressed = prop(state, 'powered') === 'true' || Number(prop(state, 'power') ?? '0') > 0;
  return boxes([1, 0, 1, 15, pressed ? 0.5 : 1, 15]);
}

/** Portals: a 4-pixel sheet across the axis. */
function portalBoxes(state: BlockState): readonly Box[] {
  return prop(state, 'axis') === 'z' ? boxes([6, 0, 0, 10, 16, 16]) : boxes([0, 0, 6, 16, 16, 10]);
}

// Vanilla redstone parts (B910's finding). Try it keeps them as props, but a player walks over dust and
// onto plates, and points past a lever at the block behind it, as in the game. Since B1161 a part
// takes the measured shapes of the facts (ADR 0147 A1); these boxes, in pixels, written facing
// north and turned to the state's facing, are only for an area without the facts. The ones the
// sweep found wrong (piston heads, wall levers, the hopper's outline, hung bells) are corrected to
// the sweep's; shelves and copper golem statues stay whole blocks here.

/** Redstone dust: a one-pixel dot with arms to its connected sides and up the wall of an `up` side. */
function dustBoxes(state: BlockState): readonly Box[] {
  const out: PixelBox[] = [[3, 0, 3, 13, 1, 13]];
  for (const side of HORIZONTALS) {
    const value = prop(state, side);
    if (value === 'side' || value === 'up') out.push(onSide(side, [3, 0, 0, 13, 1, 3]));
    if (value === 'up') out.push(onSide(side, [3, 0, 0, 13, 16, 1]));
  }
  return boxes(...out);
}

/** Torches: a stick in the middle of the floor, or leaning out from the wall it faces away from. */
function torchBoxes(state: BlockState, wall: boolean): readonly Box[] {
  if (!wall) return boxes([6, 0, 6, 10, 10, 10]);
  // Facing north, it hangs on the block to its south.
  return boxes(onSide(horizontalOf(state), [5.5, 3, 11, 10.5, 13, 16]));
}

/** Levers: a 6 by 8 base, 6 pixels out, on a floor, ceiling or wall (the handle has no box). */
function leverBoxes(state: BlockState): readonly Box[] {
  const facing = horizontalOf(state);
  const face = prop(state, 'face') ?? 'wall';
  // On a wall facing north, the base lies against the block to its south (the sweep's box).
  if (face === 'wall') return boxes(onSide(facing, [5, 4, 10, 11, 12, 16]));
  const alongZ = facing === 'north' || facing === 'south';
  const [x1, x2, z1, z2] = alongZ ? [5, 11, 4, 12] : [4, 12, 5, 11];
  return face === 'ceiling' ? boxes([x1, 10, z1, x2, 16, z2]) : boxes([x1, 0, z1, x2, 6, z2]);
}

/** Pistons: a full block, or, extended, the base without the head's four pixels. */
function pistonBoxes(state: BlockState): readonly Box[] {
  if (prop(state, 'extended') !== 'true') return [FULL_CUBE];
  return boxes(facingTurn(prop(state, 'facing') ?? 'north')([0, 0, 4, 16, 16, 16]));
}

/** A piston head: the 4-pixel plate and the 4-pixel arm back through its block and beyond. */
function pistonHeadBoxes(state: BlockState): readonly Box[] {
  const turn = facingTurn(prop(state, 'facing') ?? 'north');
  // The arm reaches 4 pixels into the piston's block, not when short (the sweep's, A1).
  const armEnd = prop(state, 'short') === 'true' ? 16 : 20;
  return boxes(turn([0, 0, 0, 16, 16, 4]), turn([6, 6, 4, 10, 10, armEnd]));
}

/**
 * Hoppers: the bowl, the middle and the spout towards the facing; the bowl hollow to walk in and
 * to point into (the sweep's outline is the collision, A1).
 */
function hopperBoxes(state: BlockState): readonly Box[] {
  const facing = prop(state, 'facing') ?? 'down';
  const spout: PixelBox =
    facing === 'down' ? [6, 0, 6, 10, 4, 10] : facingTurn(facing)([6, 4, 0, 10, 8, 4]);
  const middle: PixelBox = [4, 4, 4, 12, 10, 12];
  return boxes(
    [0, 10, 0, 16, 11, 16],
    [0, 11, 0, 2, 16, 16],
    [14, 11, 0, 16, 16, 16],
    [2, 11, 0, 14, 16, 2],
    [2, 11, 14, 14, 16, 16],
    middle,
    spout,
  );
}

/** Tripwire string: low and thin when hooked up, a half block to point at when loose. */
function tripwireBoxes(state: BlockState): readonly Box[] {
  return prop(state, 'attached') === 'true'
    ? boxes([0, 1, 0, 16, 2.5, 16])
    : boxes([0, 0, 0, 16, 8, 16]);
}

/** Rails: two pixels flat, half a block on a slope. */
function railBoxes(state: BlockState): readonly Box[] {
  const shape = prop(state, 'shape') ?? '';
  return boxes([0, 0, 0, 16, shape.startsWith('ascending') ? 8 : 2, 16]);
}

/** Bells: the frame on the floor, or the bell hung from a ceiling or one or two walls. */
function bellBoxes(state: BlockState): readonly Box[] {
  const facing = horizontalOf(state);
  const alongZ = facing === 'north' || facing === 'south';
  // A hung bell: its rim, its body and what holds it (the sweep's three boxes, A1).
  const bell: PixelBox[] = [
    [4, 4, 4, 12, 6, 12],
    [5, 6, 5, 11, 13, 11],
  ];
  switch (prop(state, 'attachment')) {
    case 'ceiling':
      return boxes(...bell, [7, 13, 7, 9, 16, 9]);
    case 'single_wall':
      return boxes(...bell, onSide(facing, [7, 13, 0, 9, 15, 13]));
    case 'double_wall':
      return boxes(...bell, alongZ ? [7, 13, 0, 9, 15, 16] : [0, 13, 7, 16, 15, 9]);
    default:
      return boxes(alongZ ? [0, 0, 4, 16, 16, 12] : [4, 0, 0, 12, 16, 16]);
  }
}

/** The outline of a vanilla redstone part in a state (B910's finding). */
function partOutline(part: VanillaPartShape, state: BlockState): readonly Box[] {
  switch (part.family) {
    case 'dust':
      return dustBoxes(state);
    case 'torch':
      return torchBoxes(state, part.block === 'redstone_wall_torch');
    case 'repeater':
    case 'comparator':
      return boxes([0, 0, 0, 16, 2, 16]);
    case 'piston':
      if (part.block === 'piston_head') return pistonHeadBoxes(state);
      if (part.block === 'moving_piston') return NO_BOXES;
      return pistonBoxes(state);
    case 'lever':
      return leverBoxes(state);
    case 'button':
      return buttonBoxes(state);
    case 'plate':
      return plateBoxes(state);
    case 'door':
      return doorBoxes(state);
    case 'trapdoor':
      return trapdoorBoxes(state);
    case 'fence_gate':
      return gateBoxes(state, false);
    case 'hopper':
      return hopperBoxes(state);
    case 'daylight_detector':
      return boxes([0, 0, 0, 16, 6, 16]);
    case 'trapped_chest':
      return chestBoxes(state);
    case 'tripwire':
      if (part.block === 'tripwire_hook') {
        // Facing north, it hangs on the block to its south.
        return boxes(onSide(horizontalOf(state), [5, 0, 10, 11, 10, 16]));
      }
      return tripwireBoxes(state);
    case 'lightning_rod':
      return boxes(facingTurn(prop(state, 'facing') ?? 'up')([6, 6, 0, 10, 10, 16]));
    case 'rail':
      return railBoxes(state);
    case 'sculk_sensor':
      return boxes([0, 0, 0, 16, 8, 16]);
    case 'bell':
      return bellBoxes(state);
    default:
      return [FULL_CUBE];
  }
}

/** The boxes a vanilla redstone part stops the player with (B910's finding). */
function partCollision(part: VanillaPartShape, state: BlockState): readonly Box[] {
  switch (part.family) {
    case 'dust':
    case 'torch':
    case 'lever':
    case 'button':
    case 'plate':
    case 'rail':
    case 'tripwire':
      return NO_BOXES;
    case 'piston':
      // A moving piston's block is held by its moving blocks, which the preview does not collide.
      return part.block === 'moving_piston' ? NO_BOXES : partOutline(part, state);
    case 'fence_gate':
      return gateBoxes(state, true);
    case 'sticky':
      // Honey is a pixel smaller on each side and the top, so things sink in and slide down it.
      return part.block === 'honey_block' ? boxes([1, 0, 1, 15, 15, 15]) : [FULL_CUBE];
    default:
      return partOutline(part, state);
  }
}

/** What the type shapes need to know about a block beyond its state. */
export interface ShapeFacts {
  /** The block type. */
  readonly type: string;
  /** `msm:shape` boxes in pixels, when the block has the component. */
  readonly shapeBoxes?: readonly PixelBox[];
  /** False when `msm:shape` makes the block walk-through. */
  readonly shapeCollision?: boolean;
  /** A crop's outline height per age, in pixels. */
  readonly stageHeights?: readonly number[];
  /** The facts of the twenty types of vanilla parity 2 (B463). */
  readonly types2?: Types2Facts;
  /** The facts of the five types of vanilla parity 3 (B519). */
  readonly types3?: Types3Facts;
  /** A double chest (B519): the chest's own shape, joined to its other half. */
  readonly storage?: { readonly double: boolean };
  /** A vanilla redstone part's family and block id without `minecraft:` (B910's finding). */
  readonly vanillaPart?: VanillaPartShape;
}

/** Which vanilla redstone part a prop is, for its shape (B910's finding). */
export interface VanillaPartShape {
  /** The family in `TargetFacts.redstone.parts` (`dust`, `lever`, `plate`...). */
  readonly family: string;
  /** The block id without `minecraft:`. */
  readonly block: string;
}

/**
 * A double chest's box (B513: vanilla's chest shape), reaching to the side of its other half: a
 * `left` half's other half is clockwise of its facing, a `right` half's counter-clockwise.
 */
export function chestBoxes(state: BlockState): readonly Box[] {
  const type = prop(state, 'type') ?? 'single';
  const facing = prop(state, 'facing') ?? 'north';
  const box: [number, number, number, number, number, number] = [1, 0, 1, 15, 14, 15];
  if ((type === 'left' || type === 'right') && isHorizontal(facing)) {
    const side = type === 'left' ? clockwise(facing) : counterClockwise(facing);
    if (side === 'north') box[2] = 0;
    if (side === 'south') box[5] = 16;
    if (side === 'west') box[0] = 0;
    if (side === 'east') box[3] = 16;
  }
  return boxes(box);
}

/** The `msm:shape` boxes turned to the state's axis or facing (ADR 0067 D3). */
function msmShapeBoxes(facts: ShapeFacts, state: BlockState): readonly Box[] {
  const pixels = facts.shapeBoxes ?? [];
  let turn = (b: PixelBox) => b;
  if (facts.type === 'pillar') turn = pillarTurn(prop(state, 'axis') ?? 'y');
  if (facts.type === 'horizontal' || facts.type === 'directional') {
    turn = facingTurn(prop(state, 'facing') ?? 'north');
  }
  return boxes(...pixels.map(turn));
}

/** The outline of a block of a type in a state. */
export function outlineBoxes(facts: ShapeFacts, state: BlockState): readonly Box[] {
  if (facts.vanillaPart !== undefined) return partOutline(facts.vanillaPart, state);
  if (facts.shapeBoxes !== undefined) return msmShapeBoxes(facts, state);
  if (isType2(facts.type)) return types2Outline(facts.type, facts.types2, state);
  if (isType3(facts.type)) return types3Outline(facts.type, facts.types3, state);
  if (facts.storage?.double === true) return chestBoxes(state);
  switch (facts.type) {
    case 'slab':
      return slabBoxes(state);
    case 'stairs':
      return stairsBoxes(state);
    case 'fence':
      return fenceBoxes(state, 16);
    case 'wall':
      return wallBoxes(state, false);
    case 'pane':
      return paneBoxes(state);
    case 'fence_gate':
      return gateBoxes(state, false);
    case 'door':
      return doorBoxes(state);
    case 'trapdoor':
      return trapdoorBoxes(state);
    case 'button':
      return buttonBoxes(state);
    case 'pressure_plate':
      return plateBoxes(state);
    case 'crop': {
      const age = Number(prop(state, 'age') ?? '0');
      const height = facts.stageHeights?.[age] ?? 16;
      return boxes([0, 0, 0, 16, height, 16]);
    }
    case 'sapling':
      return boxes([2, 0, 2, 14, 12, 14]);
    case 'portal':
      return portalBoxes(state);
    default:
      return [FULL_CUBE];
  }
}

/** The boxes a block of a type in a state stops the player with. */
export function collisionBoxes(facts: ShapeFacts, state: BlockState): readonly Box[] {
  if (facts.vanillaPart !== undefined) return partCollision(facts.vanillaPart, state);
  if (facts.shapeBoxes !== undefined) {
    return facts.shapeCollision === false ? NO_BOXES : msmShapeBoxes(facts, state);
  }
  if (isType2(facts.type)) return types2Collision(facts.type, facts.types2, state);
  if (isType3(facts.type)) return types3Collision(facts.type, facts.types3, state);
  switch (facts.type) {
    case 'fence':
      return fenceBoxes(state, 24);
    case 'wall':
      return wallBoxes(state, true);
    case 'fence_gate':
      return gateBoxes(state, true);
    case 'button':
    case 'pressure_plate':
    case 'crop':
    case 'sapling':
    case 'portal':
      return NO_BOXES;
    default:
      return outlineBoxes(facts, state);
  }
}

/** Whether boxes cover the whole top face of the block (something can stand on it). */
export function coversTop(list: readonly Box[]): boolean {
  return list.some((b) => b[0] <= 0 && b[2] <= 0 && b[3] >= 1 && b[5] >= 1 && b[4] >= 1);
}

/** Whether boxes reach the top in the middle of the block (a plate can rest on a post). */
export function supportsCentre(list: readonly Box[]): boolean {
  return list.some((b) => b[0] <= 0.5 && b[3] >= 0.5 && b[2] <= 0.5 && b[5] >= 0.5 && b[4] >= 1);
}

/** Whether boxes are exactly the full cube. */
export function isFullCube(list: readonly Box[]): boolean {
  if (list.length !== 1) return false;
  const [b] = list as [Box];
  return b[0] <= 0 && b[1] <= 0 && b[2] <= 0 && b[3] >= 1 && b[4] >= 1 && b[5] >= 1;
}

/**
 * What moving things need of a cell beyond its boxes (B1161, ADR 0147 D2, A1, A5): the walking
 * surface, the fluid, scaffolding's collision by who collides and an offset plant's offset. The
 * catalogue hangs them on the very boxes it gives (`BlockShapes.collision` and `outline`), so the
 * player, the mobs and the pointing ray read them through the shapes they already ask, whoever
 * hands those shapes on.
 */
export interface CellMovement {
  /** The block's friction, speed and jump factor, when they differ from 0.6, 1 and 1. */
  readonly surface?: Readonly<{ friction: number; speedFactor: number; jumpFactor: number }>;
  /** The fluid in the cell: water (water, bubble columns, waterlogged blocks) or lava. */
  readonly fluid?: 'water' | 'lava';
  /** Scaffolding's collision for who collides (A1), in place of the boxes. */
  readonly byEntity?: (who: 'above' | 'sneakingAbove' | 'belowOrInside') => readonly Box[];
  /** An offset plant's offset at a cell (TL17); the boxes it hangs on move by it. */
  readonly offset?: (x: number, y: number, z: number) => Vec3;
}

const MOVEMENT = new WeakMap<readonly Box[], CellMovement>();

/** A frozen copy of `list` that carries `movement` ({@link movementOf}). */
export function withMovement(list: readonly Box[], movement: CellMovement): readonly Box[] {
  const copy = Object.freeze([...list]);
  MOVEMENT.set(copy, Object.freeze(movement));
  return copy;
}

/** What a list of boxes from the catalogue carries for moving things, if anything. */
export function movementOf(list: readonly Box[]): CellMovement | undefined {
  return MOVEMENT.get(list);
}

/** Boxes moved by an offset, in blocks. */
export function shiftedBoxes(list: readonly Box[], by: Vec3): readonly Box[] {
  if (by.x === 0 && by.y === 0 && by.z === 0) return list;
  return list.map(
    (b) => [b[0] + by.x, b[1] + by.y, b[2] + by.z, b[3] + by.x, b[4] + by.y, b[5] + by.z] as Box,
  );
}
