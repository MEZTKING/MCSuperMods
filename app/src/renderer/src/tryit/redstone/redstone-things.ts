/**
 * Redstone in Try it (plan brief B904, ADR 0138): the picker's **Redstone** group (the vanilla
 * parts the signal engine runs, with or without the client jar, F7), each part's state in plain
 * words for the readout and the side panel ("Repeater, set to 2, waits 4 game ticks, locked"),
 * and the "Only in Minecraft" lines of the B900 spike's "say it" parts, said once when such a part
 * first stands in the area. Redstone part 2 (B1085) adds obsidian and honey to the group, the
 * words for a part powered from the block above it and for a piston's push, and trims the "Only
 * in Minecraft" lines to what the engine still does not run. The Redstone follow-ups (B1091, ADR
 * 0138 D20 as amended) add the item frame and the glow item frame: items, not blocks, hung by hand
 * on a face once Minecraft's measured block facts are in, and read by a comparator behind.
 *
 * Which blocks are parts and which family each is come from the target's `TargetFacts.redstone`
 * (the golden rule: version facts only in `packages/targets`); this file holds only the order
 * the picker lists them in and the words.
 *
 * Part of the lazy Try it chunk.
 */

import type { RedstoneFacts, RedstonePartFamily, ShapeBox } from '@msm/plugin-api';
import { type BlockState, frameBoxInCell, type RedstoneItemFrame } from '@msm/sim';
import type { TryItThing } from '../hotbar';

/** The picker group's heading. */
export const REDSTONE_GROUP_TITLE = 'Redstone';
/** The line under it. */
export const REDSTONE_GROUP_NOTE =
  'These work here as in Minecraft. Use them by hand or power them, and watch the signal travel.';
/** The side panel's toggle that shows the numbers over dust (on by default, F7). */
export const SIGNAL_STRENGTH_LABEL = 'Signal strength';
/** The clock's step button (it existed as "Step"; B904 says how far it goes). */
export const STEP_ONE_TICK_LABEL = 'Step one tick';

/**
 * The parts the picker offers, in its order (ids without `minecraft:`): sources, wire and
 * diodes, then what they move, light and open, then the rest, and the item frames last (B1091).
 * Only those the target's facts list are shown.
 */
export const REDSTONE_PICKER_ORDER: readonly string[] = [
  'lever',
  'stone_button',
  'oak_button',
  'stone_pressure_plate',
  'oak_pressure_plate',
  'light_weighted_pressure_plate',
  'heavy_weighted_pressure_plate',
  'redstone_wire',
  'redstone_torch',
  'redstone_block',
  'repeater',
  'comparator',
  'observer',
  'piston',
  'sticky_piston',
  'slime_block',
  'honey_block',
  'obsidian',
  'redstone_lamp',
  'copper_bulb',
  'iron_door',
  'oak_door',
  'iron_trapdoor',
  'oak_trapdoor',
  'oak_fence_gate',
  'note_block',
  'hopper',
  'dropper',
  'dispenser',
  'trapped_chest',
  'daylight_detector',
  'target',
  'tripwire_hook',
  'tripwire',
  'lightning_rod',
  'powered_rail',
  'tnt',
  'bell',
  'item_frame',
  'glow_item_frame',
];

/**
 * Items the Redstone group offers after the blocks (B1091): hung on a face by hand, then filled,
 * turned, emptied and taken down there, a comparator behind the block reading them. They are
 * offered whenever the target has redstone facts.
 */
export const REDSTONE_PICKER_ITEMS: readonly string[] = ['item_frame', 'glow_item_frame'];

/**
 * Blocks the picker offers beside the parts though no part family names them: what the
 * showroom's contraptions are built of (B1085: obsidian, the wall a flying machine stops at). They
 * are offered whenever the target has redstone facts.
 */
export const REDSTONE_PICKER_BLOCKS: ReadonlySet<string> = new Set(['obsidian']);

/** Names that are not the id in words (the game's own item names). */
const NAMES: Readonly<Record<string, string>> = {
  redstone_wire: 'Redstone Dust',
  repeater: 'Redstone Repeater',
  comparator: 'Redstone Comparator',
  redstone_block: 'Block of Redstone',
  redstone_wall_torch: 'Redstone Torch',
  tripwire: 'String (tripwire)',
  tnt: 'TNT',
};

/** The slot picture where the block's own picture is not named by its id. */
const PICTURES: Readonly<Record<string, string>> = {
  redstone_wire: 'item/redstone',
  repeater: 'item/repeater',
  comparator: 'item/comparator',
  iron_door: 'item/iron_door',
  oak_door: 'item/oak_door',
  hopper: 'item/hopper',
  tripwire: 'item/string',
  stone_button: 'block/stone',
  oak_button: 'block/oak_planks',
  stone_pressure_plate: 'block/stone',
  oak_pressure_plate: 'block/oak_planks',
  light_weighted_pressure_plate: 'block/gold_block',
  heavy_weighted_pressure_plate: 'block/iron_block',
  oak_fence_gate: 'block/oak_planks',
  piston: 'block/piston_top',
  sticky_piston: 'block/piston_top_sticky',
  observer: 'block/observer_front',
  dropper: 'block/dropper_front',
  dispenser: 'block/dispenser_front',
  daylight_detector: 'block/daylight_detector_top',
  target: 'block/target_side',
  tnt: 'block/tnt_side',
  trapped_chest: 'block/oak_planks',
  bell: 'item/bell',
};

/** A part's name in words. */
export function partName(id: string): string {
  const path = id.startsWith('minecraft:') ? id.slice('minecraft:'.length) : id;
  const own = NAMES[path];
  if (own !== undefined) return own;
  return path
    .split('_')
    .filter((word) => word !== '')
    .map((word) => (word[0] ?? '').toUpperCase() + word.slice(1))
    .join(' ');
}

const familiesByFacts = new WeakMap<RedstoneFacts, ReadonlyMap<string, RedstonePartFamily>>();

/** The family of every block the facts list, by full id. */
export function familiesOf(
  facts: RedstoneFacts | undefined,
): ReadonlyMap<string, RedstonePartFamily> {
  if (facts === undefined) return new Map();
  const known = familiesByFacts.get(facts);
  if (known !== undefined) return known;
  const out = new Map<string, RedstonePartFamily>();
  familiesByFacts.set(facts, out);
  for (const [family, part] of Object.entries(facts.parts) as [
    RedstonePartFamily,
    RedstoneFacts['parts'][RedstonePartFamily],
  ][]) {
    for (const block of part.blocks) out.set(`minecraft:${block}`, family);
  }
  return out;
}

/** One part as the picker offers it (an item frame as an item, with its item picture). */
export function redstoneThing(id: string): TryItThing {
  const path = id.slice('minecraft:'.length);
  if (REDSTONE_PICKER_ITEMS.includes(path)) {
    return { id, name: partName(id), kind: 'item', texture: `minecraft:item/${path}` };
  }
  return {
    id,
    name: partName(id),
    kind: 'redstone',
    texture: `minecraft:${PICTURES[path] ?? `block/${path}`}`,
  };
}

/** Whether the picker offers `path` (an id without `minecraft:`) for these facts. */
function offered(facts: RedstoneFacts | undefined, path: string): boolean {
  if (facts === undefined) return false;
  return (
    REDSTONE_PICKER_BLOCKS.has(path) ||
    REDSTONE_PICKER_ITEMS.includes(path) ||
    familiesOf(facts).has(`minecraft:${path}`)
  );
}

/** The picker's Redstone group: the parts the target's facts list, in the picker's order. */
export function redstoneThings(facts: RedstoneFacts | undefined): TryItThing[] {
  return REDSTONE_PICKER_ORDER.filter((path) => offered(facts, path))
    .map((path) => `minecraft:${path}`)
    .map(redstoneThing);
}

/**
 * A pointed item frame's outline (B1091): its measured box (`PreviewFacts.frames.box`, turned to
 * its face) in its own cell, in blocks, as the view outlines a block.
 */
export function frameOutline(
  frame: RedstoneItemFrame,
  box: ShapeBox,
): { pos: RedstoneItemFrame['pos']; boxes: [number, number, number, number, number, number][] } {
  const px = frameBoxInCell(box, frame.facing);
  return {
    pos: frame.pos,
    boxes: [[px[0] / 16, px[1] / 16, px[2] / 16, px[3] / 16, px[4] / 16, px[5] / 16]],
  };
}

/** Whether an id is offered in the Redstone group. */
export function isRedstoneThing(facts: RedstoneFacts | undefined, id: string): boolean {
  if (!id.startsWith('minecraft:')) return false;
  const path = id.slice('minecraft:'.length);
  return REDSTONE_PICKER_ORDER.includes(path) && offered(facts, path);
}

// ---- Words -------------------------------------------------------------------------------------

/** What a piston's push would do now (B1085): the blocks it carries, or why it cannot move. */
export type PushReading =
  | { readonly carries: number }
  | { readonly stopped: 'too_many'; readonly limit: number }
  | { readonly stopped: 'edge' }
  | {
      readonly stopped: 'will_not_move';
      /** The block in the way, in words ("Obsidian", "Oak Sign"). */
      readonly by?: string;
      /** True when that block stands on the face the push moves into (a sign, a part). */
      readonly onFace?: boolean;
    };

/** What the readout and the side panel need to say a part. */
export interface PartReading {
  /** The part's own strength (dust's power, a comparator's output). */
  readonly strength: number;
  /** The strongest signal reaching it. */
  readonly signal: number;
  /**
   * True for a piston, dropper or dispenser that gets no signal itself but would from the block
   * above it (quasi-connectivity, ADR 0138 D7): what it acts on at its next update.
   */
  readonly fromAbove?: boolean;
  /** A retracted piston's push now (B1085). */
  readonly push?: PushReading;
}

/** "Powered from the block above it", the readout's words for quasi-connectivity (D7). */
export const FROM_ABOVE_WORDS = 'powered from the block above it';

/** The words the area's edge stops a push or a flow with (RL14). */
export const KEEPS_GOING_WORDS = 'Keeps going in Minecraft';

/** A push in words ("carries 7 blocks", "a sign on the face it pushes stops it"). */
export function pushWords(push: PushReading): string | undefined {
  if ('carries' in push) {
    if (push.carries === 0) return undefined;
    return `carries ${push.carries} block${push.carries === 1 ? '' : 's'}`;
  }
  switch (push.stopped) {
    case 'too_many':
      return `cannot move: more than ${push.limit} blocks to push`;
    case 'edge':
      return `stops at the edge of the area (${KEEPS_GOING_WORDS})`;
    default:
      if (push.by === undefined) return 'cannot move: a block in the way will not move';
      return push.onFace === true
        ? `cannot move: the ${push.by.toLowerCase()} on the face it pushes stops it`
        : `cannot move: the ${push.by.toLowerCase()} in the way will not move`;
  }
}

const yes = (state: BlockState, property: string): boolean => state.properties[property] === 'true';

/** Game ticks a repeater set to `delay` waits, from the facts. */
function repeaterTicks(facts: RedstoneFacts, delay: string): number | undefined {
  return (facts.timing.repeater as Readonly<Record<string, number>>)[delay];
}

/**
 * A part in plain words, as the readout says it (`Repeater, set to 3, waits 6 game ticks,
 * locked`), or `undefined` for a block that is no part.
 */
export function partWords(
  facts: RedstoneFacts | undefined,
  state: BlockState,
  reading: PartReading,
): string | undefined {
  if (facts === undefined) return undefined;
  const family = familiesOf(facts).get(state.name);
  if (family === undefined) return undefined;
  const name = partName(state.name);
  const words: string[] = [name];
  const p = state.properties;
  const signal =
    reading.signal > 0
      ? `gets a signal of ${reading.signal}`
      : reading.fromAbove === true
        ? FROM_ABOVE_WORDS
        : 'gets no signal';
  switch (family) {
    case 'dust':
      words.push(`signal ${reading.strength}`);
      break;
    case 'lever':
      words.push(yes(state, 'powered') ? 'on' : 'off');
      break;
    case 'button':
      words.push(yes(state, 'powered') ? 'pressed' : 'not pressed');
      break;
    case 'plate':
      if (p.power !== undefined) words.push(`gives ${p.power}`);
      else words.push(yes(state, 'powered') ? 'pressed' : 'not pressed');
      break;
    case 'torch':
      words.push(yes(state, 'lit') ? 'lit' : 'out');
      break;
    case 'repeater': {
      const delay = p.delay ?? '1';
      const ticks = repeaterTicks(facts, delay);
      words.push(`set to ${delay}`);
      if (ticks !== undefined) words.push(`waits ${ticks} game ticks`);
      if (yes(state, 'locked')) words.push('locked');
      words.push(yes(state, 'powered') ? 'on' : 'off');
      break;
    }
    case 'comparator':
      words.push(p.mode === 'subtract' ? 'subtracts' : 'compares');
      words.push(`gives ${reading.strength}`);
      break;
    case 'observer':
      words.push(`watches ${p.facing ?? 'north'}`);
      if (yes(state, 'powered')) words.push('pulsing');
      break;
    case 'piston':
      if (state.name === 'minecraft:moving_piston') words.push('moving');
      else if (state.name !== 'minecraft:piston_head') {
        words.push(yes(state, 'extended') ? 'pushed out' : 'pulled in');
        words.push(signal);
        const push = reading.push === undefined ? undefined : pushWords(reading.push);
        if (push !== undefined && !yes(state, 'extended')) words.push(push);
      }
      break;
    case 'sticky':
      words.push('takes the blocks touching it along when a piston moves it');
      break;
    case 'lamp':
    case 'copper_bulb':
      words.push(yes(state, 'lit') ? 'lit' : 'off');
      words.push(signal);
      break;
    case 'door':
    case 'trapdoor':
    case 'fence_gate':
      words.push(yes(state, 'open') ? 'open' : 'shut');
      words.push(signal);
      break;
    case 'note_block':
      words.push(`note ${p.note ?? '0'}`);
      break;
    case 'hopper':
      words.push(p.enabled === 'false' ? 'locked by a signal' : 'moving items');
      break;
    case 'dropper':
    case 'dispenser':
      words.push(`facing ${p.facing ?? 'north'}`);
      words.push(signal);
      break;
    case 'daylight_detector':
      words.push(yes(state, 'inverted') ? 'by night' : 'by day');
      words.push(`gives ${p.power ?? reading.strength}`);
      break;
    case 'trapped_chest':
      words.push(reading.strength > 0 ? `open, gives ${reading.strength}` : 'shut');
      break;
    case 'tripwire':
      words.push(yes(state, 'powered') ? 'tripped' : 'ready');
      break;
    case 'redstone_block':
      words.push(`always gives ${facts.dust.max}`);
      break;
    case 'target':
      words.push(`gives ${p.power ?? reading.strength}`);
      break;
    default:
      if (p.powered !== undefined) words.push(yes(state, 'powered') ? 'powered' : 'not powered');
      else words.push(signal);
      break;
  }
  return words.join(', ');
}

// ---- Only in Minecraft --------------------------------------------------------------------------

/**
 * What each part family does only in Minecraft, said once when a part of the family first stands
 * in the area by the player's hand. Since redstone part 2 (ADR 0138 D13, D14; B1084) items,
 * arrows, minecarts, lit TNT, lightning and vibrations run here, so only what the engine still
 * says is left: the lines follow its own (`PART_COVERAGE`), in plain words.
 */
export const ONLY_IN_MINECRAFT_LINES: Readonly<Partial<Record<RedstonePartFamily, string>>> = {
  plate:
    "things thrown sideways or pushed onto a pressure plate, and a mob's drops, press it only in Minecraft (items, arrows and bodies falling onto it press it here)",
  button:
    'an arrow flying sideways into a button happens only in Minecraft (an arrow falling into a wooden button holds it down here)',
  target:
    'arrows flying sideways and thrown things hitting a target block happen only in Minecraft',
  lightning_rod:
    'lightning from a storm happens only in Minecraft (a bolt summoned over a lightning rod powers it here)',
  rail: 'a minecart rolling along its rails happens only in Minecraft (one standing on a detector rail powers it here)',
  crafter: "a crafter's crafting happens only in Minecraft",
  bell: 'a bell rung by a signal is heard only in Minecraft; the preview says it rings',
  tnt: 'the blocks lit TNT breaks and the things it throws happen only in Minecraft (it is lit and explodes here)',
  sculk_sensor:
    'sculk shriekers, catalysts and the warden happen only in Minecraft (sensors hear players, mobs, things and blocks here)',
};
