/**
 * A conversion's report in plain words (ADR 0146 D6, A3, A6): what both worlds hold, which
 * blocks go by another name or became another block, what was left out, and the lines that
 * are true of every run. Also the lines of the dialog's panel **What will not come along**,
 * said before a run.
 *
 * Every number is MSM's own count of both worlds. The converter's console only names kinds it
 * had no counterpart for, once each and whether or not the world holds one, so a kind it names
 * counts for nothing unless the source's counts hold it.
 *
 * The text names blocks, biomes and mobs as the game shows them: from the facts' names when
 * they have one, else worked out from the id. Nothing here names a version.
 *
 * @packageDocumentation
 */

import { type BlockNameTable, COUNT_AIR, NO_BLOCK_NAMES, type WorldCounts } from './counts';
import type { MappingRows, WorldEdition } from './mapping';

/** One of the two worlds of a conversion. */
export interface ReportWorld {
  /** The world's name. */
  name: string;
  edition: WorldEdition;
  /** The version as a dialog shows it (the facts' format name). */
  version: string;
  /** A source the converter reads as an older format: its biome borders come out approximate. */
  biomesApproximate?: boolean;
  /** A result whose game makes the biomes again from the seed: biomes are not compared. */
  remakesBiomes?: boolean;
}

/** What a conversion is going to do, or did. */
export interface ReportPlan {
  source: ReportWorld;
  result: ReportWorld;
  /** The converter's runs; none when the game's own upgrade does the whole conversion. */
  runs: readonly unknown[];
  /** Whether one player is carried: the local player, or the one the user chose. */
  carriesPlayer?: boolean;
  /** Whether MSM copies the data packs across (a Java world to a Java world). */
  copiesDatapacks?: boolean;
}

/** What the report takes from the target's conversion facts, and the names it shows. */
export interface ReportFacts {
  /** The facts' `leftOut`. */
  leftOut: {
    player: readonly string[];
    blockEntity: readonly string[];
    never: readonly string[];
    carriedEntities: readonly string[];
    becomeAir: readonly string[];
  };
  /** The facts' `standIns`. */
  standIns: { blocks: Readonly<Record<string, { to: string }>>; unknownBlock: string };
  /** The facts' `bedrock.biomesWithoutId` and the Java biome its `fallbackBiome` comes back as. */
  biomesWithoutId?: readonly string[];
  fallbackBiome?: string;
  /** Block names between the editions, from the measured tables. */
  names?: BlockNameTable;
  /** The name the game shows for an id (a block, biome, entity or block entity), where known. */
  shown?: Readonly<Record<string, string>>;
}

/** A line of a group; `detail` lists what it adds up. */
export interface ReportLine {
  text: string;
  count?: number;
  detail?: ReportLine[];
}

/** A count on both sides. */
export interface ReportCount {
  label: string;
  source: number;
  result: number;
}

/** The report as data, for the dialog. The text says the same. */
export interface ReportSummary {
  from: string;
  to: string;
  backup: string | null;
  /** How far the counts reach, in a sentence. */
  method: string;
  /** The counts of each dimension either world has. */
  dimensions: { dimension: string; name: string; counts: ReportCount[] }[];
  /** The counts of the whole world: players and maps. */
  world: ReportCount[];
  /** The same block under Bedrock's name. */
  sameBlock: ReportLine[];
  /** Became another block. */
  becameAnother: ReportLine[];
  /** Biomes that are not in the new world. */
  biomes: ReportLine[];
  /** Left out. */
  leftOut: ReportLine[];
  /** The lines true of every such run. */
  notes: string[];
}

/** A line of the panel What will not come along. */
export interface WillNotComeLine {
  key:
    | 'entities'
    | 'players'
    | 'player'
    | 'maps'
    | 'datapacks'
    | 'scoreboard'
    | 'structures'
    | 'insides'
    | 'never'
    | 'biomes_approximate'
    | 'biomes_remade';
  text: string;
  count?: number;
}

/** The report file's name in the result's folder. */
export const REPORT_FILE = 'MSM conversion report.txt';

/** The group titles, as the dialog shows them. */
export const REPORT_TITLES = {
  sameBlock: 'The same block under Bedrock’s name',
  becameAnother: 'Became another block',
  biomes: 'Biomes that changed',
  leftOut: 'Left out',
  notes: 'Good to know',
} as const;

// ---------------------------------------------------------------------------------------------
// Words
// ---------------------------------------------------------------------------------------------

const DIMENSIONS: Readonly<Record<string, string>> = {
  'minecraft:overworld': 'The Overworld',
  'minecraft:the_nether': 'The Nether',
  'minecraft:the_end': 'The End',
};

const PLAYER_WORDS: Readonly<Record<string, string>> = {
  ender_chest: 'the ender chest',
  spawn_point: 'the spawn point',
  experience: 'experience',
  effects: 'effects',
  health_and_hunger: 'health, hunger',
  map_numbers: 'the picture of a filled map held in the inventory',
};

const INSIDE_WORDS: Readonly<Record<string, string>> = {
  hive_bees: 'bees in a hive',
  vault_key_item: 'a vault’s key',
  spawner_weighted_list: 'a spawner’s list of mobs',
  crossbow_loaded_arrow: 'a loaded crossbow’s arrow',
  loot_table_seed: 'a loot table’s seed',
  furnace_recipes_used: 'a furnace’s stored experience',
  custom_data: 'custom data',
  firework_star_colour: 'a firework star’s colour, which can change',
};

const NEVER_WORDS: Readonly<Record<string, string>> = {
  boss_bars: 'boss bars',
  scheduled_functions: 'scheduled functions',
  force_loaded_chunks: 'force-loaded chunks',
  raids: 'raids',
  dragon_fight: 'the dragon fight’s state',
  advancements_and_statistics: 'advancements and statistics',
  pending_ticks:
    'blocks waiting for their next update (flowing water stops until something touches it)',
  inhabited_time: 'how long players have spent in each chunk',
};

// Said elsewhere, each with its own line.
const OWN_LINE = new Set([
  'entities',
  'scoreboard',
  'data_packs',
  'structure_knowledge',
  'map_scale',
  'map_marks',
  'other_players',
  'commands_not_translated',
]);

// The blocks whose presence earns the redstone line.
const REDSTONE = /:(redstone_wire|repeater|comparator|piston|sticky_piston|observer)$/;

const EDITION: Readonly<Record<WorldEdition, string>> = { java: 'Java', bedrock: 'Bedrock' };

function number(n: number): string {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

function list(words: readonly string[]): string {
  if (words.length <= 1) return words[0] ?? '';
  return `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
}

function wordsOf(keys: readonly string[], table: Readonly<Record<string, string>>): string[] {
  return keys
    .filter((key) => !OWN_LINE.has(key))
    .map((key) => table[key] ?? key.split('_').join(' '));
}

/**
 * The name the game shows for an id: the facts' when they have one, else the id's words with
 * capitals (`minecraft:oak_stairs` and `OakStairs` are both Oak Stairs), with the words of the
 * namespace after anything that is not the game's own.
 */
export function shownName(id: string, shown: ReportFacts['shown'] = undefined): string {
  const known = shown?.[id];
  if (known !== undefined) return known;
  const bracket = id.indexOf('[');
  const bare = bracket === -1 ? id : id.slice(0, bracket);
  const colon = bare.indexOf(':');
  const namespace = colon === -1 ? '' : bare.slice(0, colon);
  const path = colon === -1 ? bare : bare.slice(colon + 1);
  const words = (text: string): string =>
    text
      .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
      .split(/[_/.\s-]+/)
      .filter((word) => word !== '')
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
      .join(' ');
  const name = words(path) || 'Something without a name';
  if (namespace === '' || namespace === 'minecraft') return name;
  return `${name} (${namespace === 'bedrock' ? 'Bedrock' : `from ${words(namespace)}`})`;
}

// ---------------------------------------------------------------------------------------------
// Sums
// ---------------------------------------------------------------------------------------------

type Tally = Map<string, number>;

function total(
  counts: WorldCounts,
  pick: (dimension: WorldCounts['dimensions'][number]) => Readonly<Record<string, number>>,
): Tally {
  const out: Tally = new Map();
  for (const dimension of counts.dimensions) {
    for (const [key, n] of Object.entries(pick(dimension))) out.set(key, (out.get(key) ?? 0) + n);
  }
  return out;
}

function sum(tally: Iterable<number>): number {
  let out = 0;
  for (const n of tally) out += n;
  return out;
}

function entitiesOf(counts: WorldCounts): Tally {
  const out = total(counts, (dimension) => dimension.entities);
  for (const [key, n] of Object.entries(counts.otherEntities))
    out.set(key, (out.get(key) ?? 0) + n);
  return out;
}

// The entities of the source that a run through the converter does not carry, by kind.
function entitiesLeftOut(
  source: WorldCounts,
  result: WorldCounts | null,
  facts: ReportFacts,
): Tally {
  const carried = new Set(facts.leftOut.carriedEntities);
  const there = result === null ? new Map<string, number>() : entitiesOf(result);
  const sameEdition = result !== null && result.edition === source.edition;
  const out: Tally = new Map();
  for (const [kind, n] of entitiesOf(source)) {
    // A carried kind may be kept as something else in the other edition: never called lost there.
    if (carried.has(kind) && !sameEdition) continue;
    const lost = n - (there.get(kind) ?? 0);
    if (lost > 0) out.set(kind, lost);
  }
  return out;
}

function byText(a: ReportLine, b: ReportLine): number {
  return a.text < b.text ? -1 : a.text > b.text ? 1 : 0;
}

function kindLines(tally: Tally, shown: ReportFacts['shown']): ReportLine[] {
  const merged: Tally = new Map();
  for (const [kind, n] of tally) {
    const name = shownName(kind, shown);
    merged.set(name, (merged.get(name) ?? 0) + n);
  }
  return [...merged].map(([text, count]) => ({ text, count })).sort(byText);
}

// ---------------------------------------------------------------------------------------------
// The lines true of every such run
// ---------------------------------------------------------------------------------------------

function fixedLines(
  source: WorldCounts,
  result: WorldCounts | null,
  plan: ReportPlan,
  facts: ReportFacts,
): WillNotComeLine[] {
  const lines: WillNotComeLine[] = [];
  const throughConverter = plan.runs.length > 0;
  if (throughConverter) {
    const entities = sum(entitiesLeftOut(source, result, facts).values());
    if (entities > 0) {
      const carried = list(facts.leftOut.carriedEntities.map((id) => shownName(id, facts.shown)));
      lines.push({
        key: 'entities',
        count: entities,
        text: `Mobs and other entities are not carried: ${number(entities)} in this world. Only these are: ${carried}.`,
      });
    }
    const carriedPlayers = plan.carriesPlayer === true ? 1 : 0;
    if (source.players > carriedPlayers) {
      const others = source.players - carriedPlayers;
      lines.push({
        key: 'players',
        count: others,
        text:
          carriedPlayers === 1
            ? `Only one player is carried. ${number(others)} other ${others === 1 ? 'player’s things stay' : 'players’ things stay'} behind.`
            : `No player is carried: ${number(others)} ${others === 1 ? 'player’s things stay' : 'players’ things stay'} behind.`,
      });
    }
    if (carriedPlayers === 1) {
      lines.push({
        key: 'player',
        text: `The player keeps position, inventory, armour and off hand, but not ${list(wordsOf(facts.leftOut.player, PLAYER_WORDS))}.`,
      });
    }
    if (source.maps > 0) {
      lines.push({
        key: 'maps',
        count: source.maps,
        text: 'Maps keep their picture but not their zoom or the frames marked on them. A map may draw itself again at another zoom as its holder walks.',
      });
    }
    if (source.has.datapacks) {
      lines.push({
        key: 'datapacks',
        text:
          plan.copiesDatapacks === true
            ? 'The data packs are copied across as they are. An older game may refuse a newer pack.'
            : 'The world’s data packs are not carried.',
      });
    }
    if (source.has.scoreboard) {
      lines.push({
        key: 'scoreboard',
        text: 'The scoreboard (objectives, teams and scores) is not carried, so a game built on it does not survive as a game.',
      });
    }
    if (source.has.structureStarts || source.edition === 'bedrock') {
      lines.push({
        key: 'structures',
        text: 'Buildings are there as blocks, but the game forgets they are structures: the mobs a structure spawns, finding it with a command and maps that point at it are gone. New land still gets structures.',
      });
    }
    if (sum(total(source, (dimension) => dimension.blockEntities).values()) > 0) {
      lines.push({
        key: 'insides',
        text: `Chests and other containers keep their items. Lost inside blocks: ${list(wordsOf(facts.leftOut.blockEntity, INSIDE_WORDS))}. Command blocks keep their text; the commands are not translated.`,
      });
    }
    const never = wordsOf(facts.leftOut.never, NEVER_WORDS);
    if (never.length > 0) lines.push({ key: 'never', text: `Also not carried: ${list(never)}.` });
  }
  if (plan.source.biomesApproximate === true && throughConverter) {
    lines.push({
      key: 'biomes_approximate',
      text: `This world is read as an older version than ${plan.source.version}, so biome borders are approximate and its newest blocks become the nearest older ones.`,
    });
  }
  if (plan.result.remakesBiomes === true) {
    lines.push({
      key: 'biomes_remade',
      text: `${plan.result.version} makes every biome again from the world’s seed when it loads a chunk, so biomes that were edited or came from another edition are not kept. MSM does not compare biomes here.`,
    });
  }
  return lines;
}

/**
 * The lines of the dialog's panel **What will not come along**, built before a run from the
 * source's counts and the plan: mobs and other entities first, with their count. Empty for a
 * conversion the game's own upgrade does alone, which keeps everything (but its biomes line).
 */
export function whatWillNotComeAlong(
  sourceCounts: WorldCounts,
  plan: ReportPlan,
  facts: ReportFacts,
): WillNotComeLine[] {
  return fixedLines(sourceCounts, null, plan, facts);
}

// ---------------------------------------------------------------------------------------------
// The report
// ---------------------------------------------------------------------------------------------

/** What {@link conversionReport} is given. */
export interface ConversionReportInput extends ReportPlan {
  /** The backup's file name, when one was made. */
  backup?: string;
  sourceCounts: WorldCounts;
  resultCounts: WorldCounts;
  /** The rows of the mapping MSM handed the converter, in Java's words. */
  mappingRows?: MappingRows;
  /** What the converter's console named as having no counterpart, by the facts' kinds. */
  missingKinds?: Readonly<Record<string, readonly string[]>>;
  facts: ReportFacts;
  /** The sample the counts were taken over; the source's own when left out. */
  sampled?: { chunks: number; of: number } | null;
}

// The id a console name stands for: without its state or data, lower-case, namespaced.
function consoleId(name: string): string {
  const bracket = name.indexOf('[');
  const bare = (bracket === -1 ? name : name.slice(0, bracket)).trim().toLowerCase();
  return bare.includes(':') ? bare : `minecraft:${bare}`;
}

function blockLines(
  input: ConversionReportInput,
): Pick<ReportSummary, 'sameBlock' | 'becameAnother'> {
  const { facts, sourceCounts, resultCounts } = input;
  const { shown } = facts;
  const names = facts.names ?? NO_BLOCK_NAMES;
  const source = total(sourceCounts, (dimension) => dimension.blocks);
  const result = total(resultCounts, (dimension) => dimension.blocks);
  const name = (id: string): string => shownName(id, shown);

  const sameBlock: ReportLine[] = [];
  const bedrockSide =
    sourceCounts.edition === resultCounts.edition
      ? null
      : sourceCounts.edition === 'bedrock'
        ? sourceCounts
        : resultCounts;
  // The Bedrock names counted under each Java name.
  const calledInBedrock = new Map<string, Map<string, number>>();
  for (const dimension of bedrockSide?.dimensions ?? []) {
    for (const [java, called] of Object.entries(dimension.bedrockNames)) {
      let under = calledInBedrock.get(java);
      if (under === undefined) {
        under = new Map();
        calledInBedrock.set(java, under);
      }
      for (const [bedrock, n] of Object.entries(called))
        under.set(bedrock, (under.get(bedrock) ?? 0) + n);
    }
  }
  for (const [java, called] of calledInBedrock) {
    for (const [bedrock, n] of called) {
      if (name(java) === name(bedrock)) continue;
      sameBlock.push({ text: `${name(java)} is called ${name(bedrock)} in Bedrock`, count: n });
    }
  }

  const rows = new Map<string, Set<string>>();
  for (const row of input.mappingRows?.blocks ?? []) {
    let to = rows.get(row.from);
    if (to === undefined) {
      to = new Set();
      rows.set(row.from, to);
    }
    to.add(row.to);
  }
  const missing = new Set((input.missingKinds?.block ?? []).map(consoleId));
  const gain = (id: string): number => (result.get(id) ?? 0) - (source.get(id) ?? 0);
  const throughBedrock = input.source.edition === 'bedrock' || input.result.edition === 'bedrock';
  const toEdition = EDITION[input.result.edition];

  // What a block that is short in the new world may have become, from the name table.
  const candidates = (id: string): string[] => {
    const out = new Set<string>();
    if (resultCounts.edition === 'bedrock') {
      for (const bedrock of names.toBedrock[id] ?? []) out.add(names.toJava[bedrock] ?? bedrock);
    } else if (sourceCounts.edition === 'bedrock') {
      const called = new Set([id, ...(calledInBedrock.get(id)?.keys() ?? [])]);
      for (const [java, bedrock] of Object.entries(names.toBedrock)) {
        if (bedrock.some((one) => called.has(one))) out.add(java);
      }
    }
    out.delete(id);
    return [...out].filter((other) => gain(other) > 0).sort();
  };

  const becameAnother: ReportLine[] = [];
  const explained = new Set<string>();
  for (const [id, had] of source) {
    if (id === COUNT_AIR) continue;
    const lost = had - (result.get(id) ?? 0);
    if (lost <= 0) continue;
    const colon = id.indexOf(':');
    const foreign = colon !== -1 && id.slice(0, colon) !== 'minecraft';
    const row = rows.get(id);
    const standIn = facts.standIns.blocks[id]?.to;
    let became: string[] = [];
    if (row !== undefined) became = [...row].sort();
    else if (standIn !== undefined) became = [standIn];
    else if (foreign && input.runs.length > 0) became = [facts.standIns.unknownBlock];
    else if (throughBedrock && facts.leftOut.becomeAir.includes(id)) became = [COUNT_AIR];
    else became = candidates(id);
    if (became.length > 0) {
      for (const to of became) explained.add(to);
      becameAnother.push({
        text: `${name(id)} became ${became.map(name).join(' or ')}`,
        count: lost,
      });
    } else if (missing.has(id)) {
      becameAnother.push({
        text: `${name(id)} has no counterpart in ${toEdition} and was left out`,
        count: lost,
      });
    } else {
      becameAnother.push({
        text: `${name(id)}: fewer in the new world (MSM cannot tell what took their place)`,
        count: lost,
      });
    }
  }
  for (const [id, has] of result) {
    if (id === COUNT_AIR || explained.has(id)) continue;
    const more = has - (source.get(id) ?? 0);
    if (more > 0) becameAnother.push({ text: `${name(id)}: more in the new world`, count: more });
  }
  return { sameBlock: sameBlock.sort(byText), becameAnother: becameAnother.sort(byText) };
}

function leftOutLines(
  input: ConversionReportInput,
  fixed: readonly WillNotComeLine[],
): ReportLine[] {
  const { facts, sourceCounts, resultCounts } = input;
  const lines: ReportLine[] = [];
  if (input.runs.length > 0) {
    const entities = entitiesLeftOut(sourceCounts, resultCounts, facts);
    if (entities.size > 0) {
      lines.push({
        text: 'Mobs and other entities',
        count: sum(entities.values()),
        detail: kindLines(entities, facts.shown),
      });
    }
  }
  const players = fixed.find((line) => line.key === 'players');
  if (players !== undefined)
    lines.push({ text: 'Players whose things stayed behind', count: players.count ?? 0 });
  if (sourceCounts.edition === resultCounts.edition) {
    // Within an edition a block entity keeps its id, so a kind that is short is a loss.
    const there = total(resultCounts, (dimension) => dimension.blockEntities);
    const lost: Tally = new Map();
    for (const [kind, n] of total(sourceCounts, (dimension) => dimension.blockEntities)) {
      const short = n - (there.get(kind) ?? 0);
      if (short > 0) lost.set(kind, short);
    }
    if (lost.size > 0) {
      lines.push({
        text: 'Blocks that hold something (chests, signs and the like)',
        count: sum(lost.values()),
        detail: kindLines(lost, facts.shown),
      });
    }
  }
  // What the console named counts only where the source holds it. A block name the source's
  // blocks do not have is an item (the converter words an item as a block).
  const blocks = total(sourceCounts, (dimension) => dimension.blocks);
  const sampled = (input.sampled ?? sourceCounts.sampled) !== null;
  const items = [...new Set((input.missingKinds?.block ?? []).map(consoleId))]
    .filter((id) => !blocks.has(id))
    .map((id) => shownName(id, facts.shown))
    .sort();
  if (items.length > 0) {
    lines.push({
      text: `${sampled ? 'Blocks or items' : 'Items'} with no counterpart in ${EDITION[input.result.edition]}, left out of chests and inventories: ${list(items)}`,
    });
  }
  const held = total(sourceCounts, (dimension) => dimension.blockEntities);
  const heldIds = new Map([...held.keys()].map((id) => [consoleId(id).replace(/_/g, ''), id]));
  const kinds = [
    ...new Set(
      (input.missingKinds?.blockEntity ?? []).map((kind) =>
        heldIds.get(consoleId(kind).replace(/_/g, '')),
      ),
    ),
  ]
    .filter((id): id is string => id !== undefined)
    .map((id) => shownName(id, facts.shown))
    .sort();
  if (kinds.length > 0) {
    lines.push({
      text: `The converter had no counterpart in ${EDITION[input.result.edition]} for what these blocks hold: ${list(kinds)}`,
    });
  }
  for (const key of ['datapacks', 'scoreboard', 'structures'] as const) {
    const line = fixed.find((one) => one.key === key);
    if (line !== undefined && !(key === 'datapacks' && input.copiesDatapacks === true)) {
      lines.push({ text: line.text });
    }
  }
  return lines;
}

function biomeLines(input: ConversionReportInput): ReportLine[] {
  if (input.result.remakesBiomes === true) return [];
  const { facts } = input;
  const there = total(input.resultCounts, (dimension) => dimension.biomes);
  const without = new Set(facts.biomesWithoutId ?? []);
  const throughBedrock = input.source.edition === 'bedrock' || input.result.edition === 'bedrock';
  const lines: ReportLine[] = [];
  for (const [biome, n] of total(input.sourceCounts, (dimension) => dimension.biomes)) {
    if (n === 0 || (there.get(biome) ?? 0) > 0) continue;
    const name = shownName(biome, facts.shown);
    lines.push({
      text:
        throughBedrock && without.has(biome) && facts.fallbackBiome !== undefined
          ? `${name} has no Bedrock biome and became ${shownName(facts.fallbackBiome, facts.shown)}`
          : `${name} is not in the new world`,
    });
  }
  return lines.sort(byText);
}

function countsOf(input: ConversionReportInput): Pick<ReportSummary, 'dimensions' | 'world'> {
  const { sourceCounts, resultCounts } = input;
  const ids = [...sourceCounts.dimensions, ...resultCounts.dimensions].map((one) => one.dimension);
  const dimensions = [...new Set(ids)].map((id) => {
    const source = sourceCounts.dimensions.find((one) => one.dimension === id);
    const result = resultCounts.dimensions.find((one) => one.dimension === id);
    const both = (
      label: string,
      pick: (one: WorldCounts['dimensions'][number]) => number,
    ): ReportCount => ({
      label,
      source: source === undefined ? 0 : pick(source),
      result: result === undefined ? 0 : pick(result),
    });
    const blocks = (one: WorldCounts['dimensions'][number]): number =>
      sum(Object.values(one.blocks)) - (one.blocks[COUNT_AIR] ?? 0);
    return {
      dimension: id,
      name: DIMENSIONS[id] ?? shownName(id, input.facts.shown),
      counts: [
        both('Chunks', (one) => one.chunks),
        both('Blocks, not counting air', blocks),
        both('Blocks that hold something (chests, signs and the like)', (one) =>
          sum(Object.values(one.blockEntities)),
        ),
        both('Mobs and other entities', (one) => sum(Object.values(one.entities))),
      ],
    };
  });
  return {
    dimensions: dimensions.filter((one) =>
      one.counts.some((count) => count.source + count.result > 0),
    ),
    world: [
      { label: 'Players', source: sourceCounts.players, result: resultCounts.players },
      { label: 'Maps', source: sourceCounts.maps, result: resultCounts.maps },
    ],
  };
}

function render(summary: ReportSummary): string {
  const out: string[] = ['MSM conversion report', '', `From: ${summary.from}`, `To: ${summary.to}`];
  if (summary.backup !== null) out.push(`Backup of the old world: ${summary.backup}`);
  out.push('', summary.method);
  const count = (one: ReportCount): string =>
    `  ${one.label}: ${number(one.source)} in the old world, ${number(one.result)} in the new one`;
  for (const dimension of summary.dimensions) {
    out.push('', dimension.name, ...dimension.counts.map(count));
  }
  out.push('', 'The whole world', ...summary.world.map(count));
  const group = (title: string, lines: readonly ReportLine[]): void => {
    if (lines.length === 0) return;
    out.push('', title);
    for (const line of lines) {
      out.push(`  ${line.text}${line.count === undefined ? '' : `: ${number(line.count)}`}`);
      for (const detail of line.detail ?? []) {
        out.push(
          `    ${detail.text}${detail.count === undefined ? '' : `: ${number(detail.count)}`}`,
        );
      }
    }
  };
  group(REPORT_TITLES.sameBlock, summary.sameBlock);
  group(REPORT_TITLES.becameAnother, summary.becameAnother);
  group(REPORT_TITLES.biomes, summary.biomes);
  group(REPORT_TITLES.leftOut, summary.leftOut);
  group(
    REPORT_TITLES.notes,
    summary.notes.map((text) => ({ text })),
  );
  return `${out.join('\n')}\n`;
}

/**
 * The report of a finished conversion: the plain text written into the result as
 * {@link REPORT_FILE} and the same as data for the dialog. Lines are sorted by their words, so
 * the same worlds always give the same report.
 */
export function conversionReport(input: ConversionReportInput): {
  text: string;
  summary: ReportSummary;
} {
  const { facts, sourceCounts, resultCounts } = input;
  const fixed = fixedLines(sourceCounts, resultCounts, input, facts);
  const sampled = input.sampled === undefined ? sourceCounts.sampled : input.sampled;
  const notes: string[] = [];
  const blocks = total(sourceCounts, (dimension) => dimension.blocks);
  if (
    input.source.edition !== input.result.edition &&
    [...blocks.keys()].some((id) => REDSTONE.test(id))
  ) {
    notes.push(
      'Redstone works differently in Java and Bedrock (timings and piston rules differ), so a contraption may not work in the new world.',
    );
  }
  if (input.source.edition !== input.result.edition && input.runs.length > 0) {
    notes.push(
      'Java and Bedrock keep different blocks as blocks that hold something (Bedrock also counts beds, cauldrons, flower pots and note blocks), so those two counts need not match.',
    );
  }
  for (const line of fixed) {
    if (
      !['entities', 'players', 'scoreboard', 'structures'].includes(line.key) &&
      !(line.key === 'datapacks' && input.copiesDatapacks !== true)
    ) {
      notes.push(line.text);
    }
  }
  const short = (side: WorldCounts): number => sum(side.dimensions.map((one) => one.unreadChunks));
  const unread = short(sourceCounts) + short(resultCounts);
  if (unread > 0) {
    notes.push(
      `MSM could not read the blocks of ${number(unread)} ${unread === 1 ? 'chunk' : 'chunks'} (damaged, or saved by a much older version), so they are not in the block counts.`,
    );
  }
  const summary: ReportSummary = {
    from: `${input.source.name} (${input.source.version})`,
    to: `${input.result.name} (${input.result.version})`,
    backup: input.backup ?? null,
    method:
      sampled === null
        ? 'MSM counted every finished chunk of both worlds with its own readers.'
        : `MSM counted both worlds with its own readers. Blocks, biomes and blocks that hold something were compared over ${number(sampled.chunks)} of ${number(sampled.of)} chunks; chunks, entities, players and maps cover the whole world.`,
    ...countsOf(input),
    ...blockLines(input),
    biomes: biomeLines(input),
    leftOut: leftOutLines(input, fixed),
    notes,
  };
  return { text: render(summary), summary };
}
