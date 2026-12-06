/**
 * Redstone in Try it (plan brief B904, ADR 0138): the picker's **Redstone** group (the vanilla
 * parts the signal engine runs, with or without the client jar, F7), each part's state in plain
 * words for the readout and the side panel ("Repeater, set to 2, waits 4 game ticks, locked"),
 * and the "Only in Minecraft" lines of the B900 spike's "say it" parts, said once when such a part
 * first stands in the area.
 *
 * Which blocks are parts and which family each is come from the target's `TargetFacts.redstone`
 * (the golden rule: version facts only in `packages/targets`); this file holds only the order
 * the picker lists them in and the words.
 *
 * Part of the lazy Try it chunk.
 */

import type { RedstoneFacts, RedstonePartFamily } from '@msm/plugin-api';
import type { BlockState } from '@msm/sim';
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
 * diodes, then what they move, light and open, then the rest. Only those the target's facts list
 * are shown.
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
];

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

/** The family of every block the facts list, by full id. */
export function familiesOf(
  facts: RedstoneFacts | undefined,
): ReadonlyMap<string, RedstonePartFamily> {
  const out = new Map<string, RedstonePartFamily>();
  if (facts === undefined) return out;
  for (const [family, part] of Object.entries(facts.parts) as [
    RedstonePartFamily,
    RedstoneFacts['parts'][RedstonePartFamily],
  ][]) {
    for (const block of part.blocks) out.set(`minecraft:${block}`, family);
  }
  return out;
}

/** One part as the picker offers it. */
export function redstoneThing(id: string): TryItThing {
  const path = id.slice('minecraft:'.length);
  return {
    id,
    name: partName(id),
    kind: 'redstone',
    texture: `minecraft:${PICTURES[path] ?? `block/${path}`}`,
  };
}

/** The picker's Redstone group: the parts the target's facts list, in the picker's order. */
export function redstoneThings(facts: RedstoneFacts | undefined): TryItThing[] {
  const families = familiesOf(facts);
  return REDSTONE_PICKER_ORDER.map((path) => `minecraft:${path}`)
    .filter((id) => families.has(id))
    .map(redstoneThing);
}

/** Whether an id is offered in the Redstone group. */
export function isRedstoneThing(facts: RedstoneFacts | undefined, id: string): boolean {
  if (!id.startsWith('minecraft:')) return false;
  return REDSTONE_PICKER_ORDER.includes(id.slice('minecraft:'.length)) && familiesOf(facts).has(id);
}

// ---- Words -------------------------------------------------------------------------------------

/** What the readout and the side panel need to say a part. */
export interface PartReading {
  /** The part's own strength (dust's power, a comparator's output). */
  readonly strength: number;
  /** The strongest signal reaching it. */
  readonly signal: number;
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
  const signal = reading.signal > 0 ? `gets a signal of ${reading.signal}` : 'gets no signal';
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
      }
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
 * The spike's "say it" parts (B900): what each does only in Minecraft, said once when a part of
 * the family first stands in the area. Where the engine says the same thing when the part acts,
 * the words are the engine's own, so What happened shows it once.
 */
export const ONLY_IN_MINECRAFT_LINES: Readonly<Partial<Record<RedstonePartFamily, string>>> = {
  plate:
    'items and arrows lying on a pressure plate press it only in Minecraft (they are things, not blocks)',
  button:
    'an arrow holding a wooden button down happens only in Minecraft (it is a thing, not a block)',
  target: 'a target block hit by an arrow or a thrown thing gives its signal only in Minecraft',
  lightning_rod: 'lightning striking a lightning rod happens only in Minecraft',
  rail: 'a minecart on a detector rail happens only in Minecraft',
  crafter: "a crafter's crafting happens only in Minecraft",
  bell: 'a bell rung by a signal is heard only in Minecraft; the preview says it rings',
  tnt: 'lit TNT and its explosion happen only in Minecraft',
  sculk_sensor: 'a sculk sensor hearing a vibration happens only in Minecraft',
  torch:
    'a burnt-out redstone torch smoking and the exact time it stays dark are only in Minecraft (the preview keeps it dark until something next to it changes)',
};
