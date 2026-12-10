/**
 * Dispense behaviours in the preview (ADR 0149 D4; plan brief B1212): what a dispenser or a dropper
 * does with an item, read from the target's facts (`ItemFacts.dispenseBehaviours`, plugin API
 * 1.49.0) and the project's lowered files: a behaviour is a list of entries the block tries in
 * order, and the first one that can happen does. Pure: {@link readDispenseBook} reads the
 * behaviours, {@link decideDispense} picks the entry that happens with what stands in front, and
 * the dispenser part (`parts/dropper.ts`) carries it out in the world; the dispense behaviour
 * Studio's live view asks the same functions over a few situations.
 *
 * First level (played): dropping the item, shooting it (an arrow as a thing, the rest said),
 * placing its block, lighting a fire or TNT, a lit campfire or candle, spawning lit TNT, filling and
 * emptying vanilla's water and lava buckets, filling a glass bottle from water, and putting the
 * item into the container in front. The types that act on a mob in front (equipping, shearing,
 * brushing) are skipped when nothing stands there and said when something does; every other type
 * is said once, and the dispenser does nothing more (the preview does not guess what would have
 * happened). A target without the facts keeps the older behaviour (an arrow shot, the rest said).
 *
 * @packageDocumentation
 */

import type { DispenseBehaviourFacts, Json, JsonObject } from '@msm/plugin-api';
import type { BlockState, SimFiles } from '../types.js';

/** One entry of a dispense behaviour: its type without `minecraft:` and its settings. */
export interface DispenseEntry {
  readonly type: string;
  readonly settings: JsonObject;
}

/** A behaviour as read: where it came from (for What happened and the live view) and its entries. */
export interface DispenseBehaviourRead {
  /** The behaviour's id, or `undefined` for a list written in the item's own setting. */
  readonly id?: string;
  /** Whether the project wrote it (a behaviour file of its own, or the item's own list). */
  readonly own: boolean;
  readonly entries: readonly DispenseEntry[];
}

/** What a dispenser has for each item. */
export interface DispenseBook {
  /** The behaviour a dispenser uses for `item`. */
  behaviourOf(item: string): DispenseBehaviourRead;
  /** The behaviour a dropper uses for every item, or `undefined` where droppers have none. */
  dropper(): DispenseBehaviourRead | undefined;
  /** The behaviour named `id` (vanilla's or the project's), or `undefined`. */
  named(id: string): DispenseBehaviourRead | undefined;
}

/**
 * What the dispenser part asks of its host (`RedstoneProjectBlocks.dispense`): the project's
 * behaviours and the block an item places.
 */
export interface DispenseHost {
  readonly book: DispenseBook;
  /**
   * The state an item places (its block's default state), `null` when the item places no block,
   * `undefined` when the host cannot tell (Minecraft's block facts not loaded yet).
   */
  blockOf(item: string): BlockState | null | undefined;
}

/** What stands in front of the dispenser, as the decision reads it. */
export interface DispenseFront {
  /** The block in front, or `undefined` for air (or a cell outside the area). */
  readonly block: string | undefined;
  readonly properties: Readonly<Record<string, string>>;
  /** Whether the block in front holds items (a chest, a hopper, a barrel). */
  readonly container: boolean;
  /** Whether a mob or the player stands in front. */
  readonly mob: boolean;
}

/** What the dispenser does, played by the part. */
export type DispenseAct =
  | 'drop'
  | 'shoot_arrow'
  | 'shoot_other'
  | 'place'
  | 'fire'
  | 'light'
  | 'prime_tnt'
  | 'spawn_tnt'
  | 'fill_bucket'
  | 'empty_bucket'
  | 'fill_bottle'
  | 'insert';

/** The entry that happens, one that is only in Minecraft, or none. */
export type DispenseDecision =
  | {
      readonly kind: 'act';
      readonly index: number;
      readonly entry: DispenseEntry;
      readonly act: DispenseAct;
    }
  | { readonly kind: 'said'; readonly index: number; readonly entry: DispenseEntry }
  | { readonly kind: 'nothing' };

/** The types the preview plays (ADR 0149 D4's first level). */
export const PLAYED_DISPENSE_TYPES: readonly string[] = Object.freeze([
  'drop_item',
  'shoot_projectile',
  'place_block',
  'ignite',
  'spawn_tnt',
  'fill_bucket',
  'empty_bucket',
  'fill_bottle',
  'insert_into_container',
]);

/** The types that act on a mob or player in front: skipped when nothing stands there. */
export const MOB_DISPENSE_TYPES: readonly string[] = Object.freeze([
  'equip',
  'equip_chest',
  'equip_sulfur_cube',
  'shear',
  'brush_armadillo',
]);

/** Each type in words, for What happened and the Studio (an unknown type is named as written). */
export const DISPENSE_TYPE_WORDS: Readonly<Record<string, string>> = Object.freeze({
  brush_armadillo: 'brushes the armadillo in front for a scute',
  charge_respawn_anchor: 'charges the respawn anchor in front',
  convert_to_mud: 'turns the dirt in front into mud',
  drop_item: 'drops the item',
  empty_bucket: 'pours out the bucket in front',
  equip: 'puts the item on the mob or player in front',
  equip_chest: 'puts the chest on the donkey, mule or llama in front',
  equip_sulfur_cube: 'puts the block into the sulfur cube in front',
  fill_bottle: 'fills the bottle from the water or hive in front',
  fill_bucket: 'scoops up the water or lava in front',
  grow_plant: 'makes the plant in front grow, as bone meal does',
  ignite: 'sets fire in front, or lights TNT, a campfire or a candle there',
  insert_into_container: 'puts the item into the chest or other container in front',
  place_armor_stand: 'places an armour stand in front',
  place_block: 'places the item’s block in front',
  place_boat: 'places the boat on the water in front',
  place_minecart: 'places the minecart on the rail in front',
  shear: 'shears the sheep, or harvests the hive, in front',
  shoot_projectile: 'shoots the item out',
  spawn_golem_from_carved_pumpkin: 'finishes an iron or snow golem in front',
  spawn_mob: 'makes the spawn egg’s mob appear in front',
  spawn_tnt: 'places lit TNT in front',
  spawn_wither_from_wither_skeleton_skull: 'finishes a Wither in front',
  transform_block: 'changes the block in front, as honeycomb waxes copper',
});

/** A type in words. */
export function dispenseTypeWords(type: string): string {
  const bare = unprefixed(type);
  return DISPENSE_TYPE_WORDS[bare] ?? `does “${bare.replace(/_/g, ' ')}”`;
}

const isRecord = (value: Json | undefined): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const unprefixed = (id: string): string =>
  id.startsWith('minecraft:') ? id.slice('minecraft:'.length) : id;

const namespaced = (id: string): string => (id.includes(':') ? id : `minecraft:${id}`);

/** The entries of a behaviour file or setting (`[{ type, ...settings }]`). */
export function dispenseEntries(value: Json | undefined): DispenseEntry[] {
  if (!Array.isArray(value)) return [];
  const out: DispenseEntry[] = [];
  for (const entry of value) {
    if (!isRecord(entry) || typeof entry.type !== 'string') continue;
    const { type, ...settings } = entry;
    out.push({ type: unprefixed(type), settings });
  }
  return out;
}

function readJson(files: SimFiles, path: string): Json | undefined {
  const raw = files.get(path);
  if (raw === undefined) return undefined;
  try {
    return JSON.parse(typeof raw === 'string' ? raw : new TextDecoder().decode(raw)) as Json;
  } catch {
    return undefined;
  }
}

/**
 * A project block's item settings (`item` of `msm/<ns>/block/<name>.json`) for the item `id`: the
 * block of the same id whose item keeps it, or a block whose item names `id` (B1214: a block's item
 * sets **When a dispenser uses it** there, as the runtime reads it).
 */
function blockItemOf(files: SimFiles, id: string): Json | undefined {
  const colon = id.indexOf(':');
  const own = readJson(files, `msm/${id.slice(0, colon)}/block/${id.slice(colon + 1)}.json`);
  if (isRecord(own) && isRecord(own.item) && (own.item.id ?? id) === id) return own.item;
  for (const path of files.keys()) {
    const match = /^msm\/([a-z0-9_.-]+)\/block\/(.+)\.json$/.exec(path);
    if (match === null || `${match[1]}:${match[2]}` === id) continue;
    const block = readJson(files, path);
    if (isRecord(block) && isRecord(block.item) && block.item.id === id) return block.item;
  }
  return undefined;
}

/** Whether a vanilla item id matches a facts pattern list (`VanillaDispenseBehaviourFacts.items`). */
export function itemMatches(patterns: readonly string[], item: string): boolean {
  let matched = false;
  for (const pattern of patterns) {
    if (pattern.startsWith('!')) {
      if (pattern.slice(1) === item) matched = false;
    } else if (pattern.startsWith('*')) {
      if (item.endsWith(pattern.slice(1))) matched = true;
    } else if (pattern === item) matched = true;
  }
  return matched;
}

/**
 * The dispense behaviours of a project on a target: the project's behaviour files (they replace
 * vanilla's of the same id), its items' **When a dispenser uses it** settings, and vanilla's.
 * `undefined` facts give `undefined`: the target has no dispense behaviours.
 *
 * @param files - The project's lowered files.
 * @param facts - The target's `items.dispenseBehaviours`.
 * @param folder - The target's `folders.dataSince.dispense_behavior`.
 */
export function readDispenseBook(
  files: SimFiles,
  facts: DispenseBehaviourFacts | undefined,
  folder: string | undefined,
): DispenseBook | undefined {
  if (facts === undefined || folder === undefined) return undefined;
  const pattern = new RegExp(`^data/([a-z0-9_.-]+)/${folder}/(.+)\\.json$`);
  const own = new Map<string, DispenseEntry[]>();
  for (const path of files.keys()) {
    const match = pattern.exec(path);
    if (match === null) continue;
    own.set(`${match[1]}:${match[2]}`, dispenseEntries(readJson(files, path)));
  }
  const vanilla = new Map(
    facts.vanilla.map((one) => [
      `minecraft:${one.id}`,
      one.types.map((type) => ({ type, settings: {} })) as DispenseEntry[],
    ]),
  );
  const named = (id: string): DispenseBehaviourRead | undefined => {
    const full = namespaced(id);
    const project = own.get(full);
    if (project !== undefined) return { id: full, own: true, entries: project };
    const entries = vanilla.get(full);
    return entries === undefined ? undefined : { id: full, own: false, entries };
  };
  const fallback = (): DispenseBehaviourRead =>
    named(facts.fallback) ?? { id: `minecraft:${facts.fallback}`, own: false, entries: [] };
  const component = facts.component;
  return {
    named,
    dropper: () => (facts.dropper === undefined ? undefined : named(facts.dropper)),
    behaviourOf(item) {
      const colon = item.indexOf(':');
      if (colon > 0 && !item.startsWith('minecraft:')) {
        const definition =
          readJson(files, `msm/${item.slice(0, colon)}/item/${item.slice(colon + 1)}.json`) ??
          blockItemOf(files, item);
        const passthrough = isRecord(definition)
          ? (definition.components as Json | undefined)
          : undefined;
        const set = isRecord(passthrough) ? passthrough['msm:components'] : undefined;
        const value = isRecord(set) ? (set[`minecraft:${component}`] ?? set[component]) : undefined;
        if (typeof value === 'string') return named(value) ?? fallback();
        if (Array.isArray(value)) return { own: true, entries: dispenseEntries(value) };
        return fallback();
      }
      const bare = unprefixed(item);
      const behaviour = facts.vanilla.find(
        (one) => one.id !== facts.fallback && itemMatches(one.items, bare),
      );
      return (behaviour === undefined ? undefined : named(behaviour.id)) ?? fallback();
    },
  };
}

/** The arrows a dispenser shoots as a thing the engine runs (`things.ts`). */
const ARROWS: ReadonlySet<string> = new Set([
  'minecraft:arrow',
  'minecraft:spectral_arrow',
  'minecraft:tipped_arrow',
]);

/** Blocks a dispenser can place into, and the air a fire is lit in. */
const AIRS: ReadonlySet<string> = new Set([
  'minecraft:air',
  'minecraft:cave_air',
  'minecraft:void_air',
]);
const WATER = 'minecraft:water';
const LAVA = 'minecraft:lava';
const isSource = (front: DispenseFront): boolean => (front.properties.level ?? '0') === '0';
const isAir = (front: DispenseFront): boolean => front.block === undefined || AIRS.has(front.block);
/** Blocks with a `lit` property a fire charge or flint lights (campfires and candles). */
const lightable = (front: DispenseFront): boolean =>
  front.block !== undefined &&
  front.properties.lit === 'false' &&
  front.properties.waterlogged !== 'true' &&
  /(campfire|candle)$/.test(front.block);

/** The buckets the preview pours or fills, vanilla's own. */
export const DISPENSE_BUCKETS = Object.freeze({
  empty: 'minecraft:bucket',
  water: 'minecraft:water_bucket',
  lava: 'minecraft:lava_bucket',
  bottle: 'minecraft:glass_bottle',
  waterBottle: 'minecraft:potion',
});

/** Whether one entry can happen, and as what (`null`: it cannot; `'said'`: only in Minecraft). */
function entryAct(
  entry: DispenseEntry,
  item: string,
  front: DispenseFront,
  block: BlockState | null | undefined,
): DispenseAct | 'said' | null {
  switch (entry.type) {
    case 'drop_item':
      return 'drop';
    case 'shoot_projectile':
      if (ARROWS.has(item)) return 'shoot_arrow';
      // Only a projectile item is shot: the game keeps a plain project item in the block (B1214's
      // parity case), and the preview cannot tell a project throwable from one, so it is said.
      return item.startsWith('minecraft:') ? 'shoot_other' : 'said';
    case 'place_block':
      if (block === null) return null;
      return isAir(front) || front.block === WATER || front.block === LAVA ? 'place' : null;
    case 'ignite':
      if (front.block === 'minecraft:tnt') return 'prime_tnt';
      if (lightable(front)) return 'light';
      return isAir(front) ? 'fire' : null;
    case 'spawn_tnt':
      return 'spawn_tnt';
    case 'fill_bucket':
      return (front.block === WATER || front.block === LAVA) && isSource(front)
        ? 'fill_bucket'
        : null;
    case 'empty_bucket':
      // Only a bucket pours: the game passes over an item that is none (B1214's parity case);
      // a bucket the preview does not pour (powder snow, a fish, a project fluid's) is said.
      if (item !== DISPENSE_BUCKETS.water && item !== DISPENSE_BUCKETS.lava) {
        return item.endsWith('_bucket') ? 'said' : null;
      }
      return isAir(front) || ((front.block === WATER || front.block === LAVA) && !isSource(front))
        ? 'empty_bucket'
        : null;
    case 'fill_bottle':
      if (front.block === 'minecraft:beehive' || front.block === 'minecraft:bee_nest')
        return 'said';
      return front.block === WATER ? 'fill_bottle' : null;
    case 'insert_into_container':
      return front.container ? 'insert' : null;
    default:
      if (MOB_DISPENSE_TYPES.includes(entry.type)) return front.mob ? 'said' : null;
      return 'said';
  }
}

/**
 * The entry of `behaviour` that happens for `item` with `front` before the block: the first that
 * can, or the first said one (the preview stops there), or nothing. `block` is what the item
 * places (`DispenseHost.blockOf`): `null` for an item that places none, so placing is passed over;
 * `undefined` when not known (placing is taken to work).
 */
export function decideDispense(
  behaviour: DispenseBehaviourRead,
  item: string,
  front: DispenseFront,
  block?: BlockState | null,
): DispenseDecision {
  for (const [index, entry] of behaviour.entries.entries()) {
    const act = entryAct(entry, item, front, block);
    if (act === null) continue;
    if (act === 'said') return { kind: 'said', index, entry };
    return { kind: 'act', index, entry, act };
  }
  return { kind: 'nothing' };
}

/** A setting of an entry as a number, or `fallback`. */
export function entryNumber(entry: DispenseEntry, key: string, fallback: number): number {
  const value = entry.settings[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** An entry's `offset` (three numbers), or none. */
export function entryOffset(entry: DispenseEntry): readonly [number, number, number] {
  const value = entry.settings.offset;
  if (!Array.isArray(value) || value.length !== 3) return [0, 0, 0];
  const [x, y, z] = value.map((part) => (typeof part === 'number' ? part : 0));
  return [x ?? 0, y ?? 0, z ?? 0];
}
