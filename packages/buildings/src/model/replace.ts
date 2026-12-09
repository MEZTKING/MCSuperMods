/**
 * The review step's **Blocks that change** (ADR 0145 D7, A4): every block state of a copy checked
 * against the target, and what MSM uses for the ones the target does not have. In order:
 *
 * 1. the target's renames (old names the game itself renames on loading);
 * 2. numeric ids of legacy files were turned into states by the reader through the target's table;
 *    a pair the table lacks arrives as `msm:legacy/<id>_<data>` and goes on to steps 3 and 4;
 * 3. a block of the same shape family (`_stairs`, `_slab`, `_wall` and the rest) with the nearest
 *    colour, keeping the states that family has;
 * 4. otherwise the nearest full block by colour.
 *
 * A state of a block the target has is checked too (A4): a property the block lacks is dropped, a
 * value it lacks becomes the block's default, and both are counted with the reason `bad_state`.
 * Nothing is replaced silently: every change is a line of `replaced` with its reason.
 */
import { colourDistance, type Rgb } from '../colours/lab';
import { type BlockColourTable, blockColour } from '../colours/table';
import { blockIndexAt, formatState, parseState, type StateParts } from './blocks';
import type { CopiedBlocks, Replaced, ReplacedReason } from './types';

/**
 * The target's block states as its vendored data holds them: for each block, its properties with
 * their values, and its default state's values. Minecraft's blocks are keyed without `minecraft:`;
 * a block of another namespace (the project's own) by its whole id.
 */
export type TargetBlockStates = Readonly<
  Record<
    string,
    readonly [
      properties: Readonly<Record<string, readonly string[]>>,
      defaults: Readonly<Record<string, string>>,
    ]
  >
>;

/** One rename of the target's building facts (`BuildingFacts.renames`). */
export interface BlockRename {
  /** The old name, with its namespace. */
  from: string;
  /** Today's name (or state), or `null` for a block that is gone. */
  to: string | null;
  /** The last data version at which the old name had the old meaning. */
  lastDataVersion: number;
}

/** The parts of a target's building facts the replacements take. */
export interface ReplaceFacts {
  /** `BuildingFacts.renames`. */
  renames?: readonly BlockRename[];
  /**
   * The full blocks step 4 may choose from (the target's building blocks), with their namespace,
   * in the facts' order. The first is used when nothing tells two apart.
   */
  fullBlocks?: readonly string[];
}

/** What {@link replaceBlocks} takes besides the copy. */
export interface ReplaceOptions {
  /** The target's block states. */
  blockStates: TargetBlockStates;
  /** The target's building facts. */
  facts?: ReplaceFacts;
  /** The block colour table, when Minecraft's files are there; without it names decide. */
  colours?: BlockColourTable;
  /** Colours of source blocks the table does not have (another mod's, a newer game's), by name. */
  sourceColours?: Readonly<Record<string, Rgb>>;
  /** The user's **Use instead…** choices: a source block's name to the block (or state) to use. */
  choices?: Readonly<Record<string, string>>;
}

/** What {@link replaceBlocks} answers. */
export interface ReplaceResult {
  /** The copy with every state one the target has. */
  blocks: CopiedBlocks;
  /** Every change with its count and reason, the largest count first. */
  replaced: Replaced[];
  /** Block entities left out because their block became another block. */
  droppedBlockEntities: number;
}

/** What a block with no stand-in at all becomes: nothing. */
export const NOTHING = 'minecraft:air';

/** The prefix of a legacy pair the target's table does not know, as the reader names it. */
export const UNKNOWN_LEGACY_PREFIX = 'msm:legacy/';

/**
 * The shape families of D7 step 3, by the end of a block's name. A block belongs to the longest
 * ending that fits (`oak_wall_sign` is a wall sign, not a sign).
 */
export const SHAPE_FAMILIES: readonly string[] = Object.freeze(
  [
    '_stairs',
    '_slab',
    '_wall',
    '_fence',
    '_fence_gate',
    '_planks',
    '_log',
    '_wood',
    '_stem',
    '_hyphae',
    '_leaves',
    '_sapling',
    '_pane',
    '_door',
    '_trapdoor',
    '_button',
    '_pressure_plate',
    '_carpet',
    '_wool',
    '_bed',
    '_banner',
    '_wall_banner',
    '_sign',
    '_wall_sign',
    '_hanging_sign',
    '_wall_hanging_sign',
    '_concrete',
    '_concrete_powder',
    '_terracotta',
    '_glazed_terracotta',
    '_glass',
    '_stained_glass',
    '_stained_glass_pane',
    '_candle',
    '_candle_cake',
    '_shulker_box',
    '_bricks',
    '_tiles',
    '_pillar',
    '_ore',
    '_torch',
    '_wall_torch',
    '_lantern',
    '_chain',
    '_bars',
    '_grate',
    '_bulb',
    '_shelf',
    '_head',
    '_wall_head',
    '_skull',
    '_wall_skull',
    '_coral',
    '_coral_block',
    '_coral_fan',
    '_coral_wall_fan',
    '_rail',
  ].sort((a, b) => b.length - a.length || (a < b ? -1 : 1)),
);

/** The shape family of a block's name without its namespace, or `undefined`. */
export function shapeFamily(shortName: string): string | undefined {
  for (const family of SHAPE_FAMILIES) {
    if (shortName.endsWith(family) || shortName === family.slice(1)) return family;
  }
  return undefined;
}

const shortOf = (name: string): string => name.slice(name.indexOf(':') + 1);
const namespaceOf = (name: string): string => name.slice(0, Math.max(0, name.indexOf(':')));

interface Lookup {
  states: TargetBlockStates;
  has(name: string): boolean;
  of(name: string): TargetBlockStates[string] | undefined;
}

function lookupOf(states: TargetBlockStates): Lookup {
  const of = (name: string): TargetBlockStates[string] | undefined => {
    if (name.startsWith('minecraft:')) {
      const short = name.slice(10);
      if (Object.hasOwn(states, short)) return states[short];
    }
    return Object.hasOwn(states, name) ? states[name] : undefined;
  };
  return { states, of, has: (name) => of(name) !== undefined };
}

/** The words of a name that tell blocks of one family apart. */
function words(shortName: string, family: string | undefined): string[] {
  const stem =
    family !== undefined && shortName.endsWith(family)
      ? shortName.slice(0, shortName.length - family.length)
      : shortName;
  return stem.split(/[_/]/).filter((word) => word !== '');
}

function likeness(a: readonly string[], b: readonly string[]): number {
  if (a.length === 0 && b.length === 0) return 0;
  const set = new Set(b);
  let shared = 0;
  for (const word of new Set(a)) if (set.has(word)) shared += 1;
  return shared / (new Set([...a, ...b]).size || 1);
}

interface Chooser {
  /** The stand-in for a block the target lacks, or `undefined` when there is none. */
  standIn(name: string): string | undefined;
}

function chooserOf(lookup: Lookup, options: ReplaceOptions): Chooser {
  const families = new Map<string, string[]>();
  for (const key of Object.keys(lookup.states).sort()) {
    if (key.includes(':')) continue;
    const family = shapeFamily(key);
    if (family === undefined) continue;
    let list = families.get(family);
    if (list === undefined) {
      list = [];
      families.set(family, list);
    }
    list.push(`minecraft:${key}`);
  }
  const fullBlocks = (options.facts?.fullBlocks ?? []).filter((name) => lookup.has(name));
  const table = options.colours;
  const colourOf = (name: string): Rgb | undefined => {
    const given = options.sourceColours?.[name];
    if (given !== undefined) return given;
    return table === undefined ? undefined : blockColour(table, name)?.side;
  };
  const distance = (colour: Rgb, candidate: string): number | undefined => {
    if (table === undefined) return undefined;
    const known = blockColour(table, candidate);
    if (known === undefined) return undefined;
    return (colourDistance(colour, known.side) + colourDistance(colour, known.top)) / 2;
  };
  const pick = (
    name: string,
    candidates: readonly string[],
    family: string | undefined,
    needsLikeness: boolean,
  ): string | undefined => {
    if (candidates.length === 0) return undefined;
    const colour = colourOf(name);
    if (colour !== undefined) {
      let best: string | undefined;
      let least = Infinity;
      for (const candidate of candidates) {
        const far = distance(colour, candidate);
        if (far !== undefined && far < least) {
          least = far;
          best = candidate;
        }
      }
      if (best !== undefined) return best;
    }
    const own = words(shortOf(name), family);
    let best: string | undefined;
    let most = -1;
    let fewest = Infinity;
    for (const candidate of candidates) {
      const theirs = words(shortOf(candidate), family);
      const like = likeness(own, theirs);
      if (like > most || (like === most && theirs.length < fewest)) {
        most = like;
        fewest = theirs.length;
        best = candidate;
      }
    }
    if (needsLikeness && most <= 0) return candidates[0];
    return best;
  };
  const cache = new Map<string, string | undefined>();
  return {
    standIn(name) {
      if (cache.has(name)) return cache.get(name);
      const short = shortOf(name);
      const family = name.startsWith(UNKNOWN_LEGACY_PREFIX) ? undefined : shapeFamily(short);
      let found =
        family === undefined ? undefined : pick(name, families.get(family) ?? [], family, false);
      if (found === undefined) found = pick(name, fullBlocks, undefined, true);
      cache.set(name, found);
      return found;
    },
  };
}

function renamed(
  name: string,
  dataVersion: number | undefined,
  byFrom: ReadonlyMap<string, readonly BlockRename[]>,
  lookup: Lookup,
): { to: StateParts | null; changed: boolean } {
  let current: StateParts = { name, properties: {} };
  let version = dataVersion;
  let changed = false;
  for (let hop = 0; hop < 16; hop += 1) {
    const list = byFrom.get(current.name);
    if (list === undefined) break;
    let next: BlockRename | undefined;
    if (version === undefined) {
      // A file that does not say how old it is: an old name only when the target lacks the name.
      if (!lookup.has(current.name)) next = list[list.length - 1];
    } else {
      const at = version;
      next = list.find((rename) => at <= rename.lastDataVersion);
    }
    if (next === undefined) break;
    changed = true;
    if (next.to === null) return { to: null, changed };
    const to = parseState(next.to);
    current = { name: to.name, properties: { ...current.properties, ...to.properties } };
    if (version !== undefined) version = next.lastDataVersion + 1;
    else if (lookup.has(current.name)) break;
  }
  return { to: current, changed };
}

/**
 * Checks every block state of a copy against the target and replaces what the target lacks.
 *
 * @param blocks - The copy as its source gave it; not changed.
 * @param options - The target's block states and facts, the colour table, the user's choices.
 * @returns The copy the target can place, and every change with its count and reason.
 */
export function replaceBlocks(blocks: CopiedBlocks, options: ReplaceOptions): ReplaceResult {
  const lookup = lookupOf(options.blockStates);
  const chooser = chooserOf(lookup, options);
  const byFrom = new Map<string, BlockRename[]>();
  for (const rename of options.facts?.renames ?? []) {
    let list = byFrom.get(rename.from);
    if (list === undefined) {
      list = [];
      byFrom.set(rename.from, list);
    }
    list.push(rename);
  }
  for (const list of byFrom.values()) list.sort((a, b) => a.lastDataVersion - b.lastDataVersion);

  const data = blocks.blocks;
  const counts = new Int32Array(blocks.palette.length);
  for (let at = 3; at < data.length; at += 4) {
    const index = data[at] as number;
    counts[index] = (counts[index] as number) + 1;
  }

  const palette: string[] = [];
  const paletteIndex = new Map<string, number>();
  /** The new palette index of each old one; -1 for a block that becomes nothing. */
  const remap = new Int32Array(blocks.palette.length).fill(-1);
  /** Old palette entries whose block became another block (its block entity goes). */
  const otherBlock = new Uint8Array(blocks.palette.length);
  const lines = new Map<string, Replaced>();
  const note = (from: string, to: string, count: number, why: ReplacedReason): void => {
    const key = `${why}\n${from}\n${to}`;
    const line = lines.get(key);
    if (line === undefined) lines.set(key, { from, to, count, why });
    else line.count += count;
  };

  blocks.palette.forEach((state, index) => {
    const count = counts[index] as number;
    if (count === 0) return;
    const source = parseState(state);
    let name = source.name;
    let properties = source.properties;
    let why: ReplacedReason | undefined;

    const choice = options.choices?.[source.name];
    const chosen = choice === undefined ? undefined : parseState(choice);
    if (chosen !== undefined && lookup.has(chosen.name)) {
      name = chosen.name;
      properties = { ...properties, ...chosen.properties };
      why = 'chosen';
    } else {
      const result = renamed(name, blocks.dataVersion, byFrom, lookup);
      if (result.changed && result.to !== null && lookup.has(result.to.name)) {
        name = result.to.name;
        properties = { ...properties, ...result.to.properties };
        why = 'renamed';
      } else if (result.changed || !lookup.has(name)) {
        why = source.name.startsWith(UNKNOWN_LEGACY_PREFIX)
          ? 'legacy'
          : namespaceOf(source.name) === 'minecraft'
            ? 'not_in_target'
            : 'other_mod';
        const standIn = chooser.standIn(source.name);
        if (standIn === undefined) {
          note(source.name, NOTHING, count, why);
          otherBlock[index] = 1;
          return;
        }
        name = standIn;
      }
    }

    // The state check (A4): only properties and values the target's block has.
    const [allowed, defaults] = lookup.of(name) as TargetBlockStates[string];
    const fixed: Record<string, string> = {};
    let bad = false;
    for (const key of Object.keys(properties)) {
      if (!Object.hasOwn(allowed, key)) bad = true;
    }
    for (const key of Object.keys(allowed)) {
      const value = properties[key];
      if (value !== undefined && (allowed[key] as readonly string[]).includes(value)) {
        fixed[key] = value;
        continue;
      }
      if (value !== undefined) bad = true;
      const fallback = defaults[key] ?? (allowed[key] as readonly string[])[0];
      if (fallback !== undefined) fixed[key] = fallback;
    }
    const result = formatState(name, fixed);
    if (why !== undefined) {
      note(source.name, name, count, why);
      if (why !== 'renamed') otherBlock[index] = 1;
    } else if (bad) {
      note(formatState(source.name, source.properties), result, count, 'bad_state');
    }
    let to = paletteIndex.get(result);
    if (to === undefined) {
      to = palette.length;
      palette.push(result);
      paletteIndex.set(result, to);
    }
    remap[index] = to;
  });

  let kept = 0;
  for (let at = 3; at < data.length; at += 4)
    if ((remap[data[at] as number] as number) >= 0) kept += 1;
  const out = new Int32Array(kept * 4);
  let to = 0;
  for (let at = 0; at + 3 < data.length; at += 4) {
    const index = remap[data[at + 3] as number] as number;
    if (index < 0) continue;
    out[to] = data[at] as number;
    out[to + 1] = data[at + 1] as number;
    out[to + 2] = data[at + 2] as number;
    out[to + 3] = index;
    to += 4;
  }

  // A block entity stays only with the block it belongs to.
  const gone = otherBlock.includes(1);
  let droppedBlockEntities = 0;
  const blockEntities = !gone
    ? blocks.blockEntities
    : blocks.blockEntities.filter((entity) => {
        const at = blockIndexAt(data, entity.pos[0], entity.pos[1], entity.pos[2]);
        if (at < 0 || otherBlock[data[at * 4 + 3] as number] === 0) return true;
        droppedBlockEntities += 1;
        return false;
      });

  const result: CopiedBlocks = {
    size: [blocks.size[0], blocks.size[1], blocks.size[2]],
    palette,
    blocks: out,
    blockEntities: blockEntities.map((entity) => ({
      pos: [entity.pos[0], entity.pos[1], entity.pos[2]],
      nbt: entity.nbt,
    })),
    entities: blocks.entities.map((entity) => ({
      pos: [entity.pos[0], entity.pos[1], entity.pos[2]],
      nbt: entity.nbt,
    })),
  };
  if (blocks.dataVersion !== undefined) result.dataVersion = blocks.dataVersion;
  if (blocks.name !== undefined) result.name = blocks.name;
  if (blocks.author !== undefined) result.author = blocks.author;
  const replaced = [...lines.values()].sort(
    (a, b) =>
      b.count - a.count ||
      (a.from < b.from ? -1 : a.from > b.from ? 1 : 0) ||
      (a.why < b.why ? -1 : a.why > b.why ? 1 : 0),
  );
  return { blocks: result, replaced, droppedBlockEntities };
}
