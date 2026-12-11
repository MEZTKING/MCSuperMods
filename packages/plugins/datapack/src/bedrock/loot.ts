/**
 * `minecraft:loot_table` to a Bedrock loot table, pool by pool (ADR 0155 D6, A3, A6).
 *
 * - The file is `loot_tables/<ns>/<Java path>.json`, the Java path unchanged: the path a block's
 *   and a mob's `minecraft:loot` names (B1305, B1308).
 * - A pool goes when every function and condition in it has a twin in the facts' `loot` maps
 *   and its values have a Bedrock form; otherwise the pool is left out whole, never changed
 *   (`apply_bonus` among them, EL18). A condition the facts list as `dropped`
 *   (`survives_explosion`) is dropped and named, the pool kept: vetoable default 11 (A6),
 *   {@link DROP_LISTED_CONDITIONS}.
 * - Java's modifiers of a pool or of the whole table go on each of the pool's entries, since a
 *   Bedrock pool has no functions of its own.
 * - A vanilla item goes by its name with a `set_data` function first, so an item Bedrock names
 *   by a name and a number keeps its number (A4); a project item by its identifier.
 * - Field names and the entry types follow Bedrock's vanilla loot tables; `match_tool`'s `item`
 *   at the condition's top level (verify at implementation: the schemas package nests it).
 */
import {
  type BedrockLeftOut,
  type BedrockLeftOutReason,
  type BedrockLowerContext,
  type BedrockLowering,
  bedrockRef,
  type Element,
  type Json,
  type JsonObject,
} from '@msm/plugin-api';
import { isRecord, splitId, withNamespace } from './recipes';

/**
 * Vetoable default 11 (A6): a condition the facts list as dropped goes away, named, and its pool
 * stays. `false` treats it as a condition without a twin, which leaves its pool out.
 */
export const DROP_LISTED_CONDITIONS = true;

/** Bedrock's function that sets an item's data value (the schemas package's loot function). */
const SET_DATA = 'set_data';

/** Why a pool cannot go. */
interface Miss {
  reason: BedrockLeftOutReason;
  words: string;
}

/** What a pool's translation is given and gathers. */
interface Run {
  context: BedrockLowerContext;
  /** Whether a dropped condition was met. */
  dropped: boolean;
}

/** Thrown inside a pool's translation; caught at the pool. */
class Missing extends Error {
  readonly miss: Miss;
  constructor(reason: BedrockLeftOutReason, words: string) {
    super(words);
    this.miss = { reason, words };
  }
}

const miss = (reason: BedrockLeftOutReason, words: string): never => {
  throw new Missing(reason, words);
};

/** A Java name without `minecraft:`, with spaces for underscores, for the sentences. */
const spoken = (id: string): string => splitId(id).path.replaceAll('_', ' ');

/** A list of Java's single-or-list values. */
const listOf = (value: Json | undefined): Json[] =>
  value === undefined ? [] : Array.isArray(value) ? value : [value];

/** A number provider with a Bedrock form: a number, or a uniform range as `{ min, max }`. */
function amount(value: Json | undefined, whole: boolean, what: string): Json {
  const ok = (n: Json | undefined): n is number =>
    typeof n === 'number' && (!whole || Number.isInteger(n));
  if (ok(value)) return value;
  if (isRecord(value)) {
    const type = withNamespace(typeof value.type === 'string' ? value.type : 'uniform');
    if (type === 'minecraft:constant' && ok(value.value)) return value.value;
    if (type === 'minecraft:uniform' && ok(value.min) && ok(value.max)) {
      return { min: value.min, max: value.max };
    }
  }
  return miss('no-twin', `Its ${what} is worked out in a way Bedrock cannot write.`);
}

/** Plain words of a Java text, or a miss for formatting Bedrock's loot does not show. */
function plain(value: Json | undefined): string {
  if (typeof value === 'string') return value;
  if (isRecord(value) && typeof value.text === 'string') {
    if (Object.keys(value).every((key) => key === 'text' || key === 'type')) return value.text;
  }
  return miss('formatting', 'Its name or lore has formatting Bedrock loot tables cannot write.');
}

/** A Java type of a function or condition (`type` now, or the older field). */
function typeOf(value: JsonObject, older: string): string {
  const type = value.type ?? value[older];
  return withNamespace(typeof type === 'string' ? type : '');
}

/** The Bedrock conditions of Java's `condition` (or older `conditions`); dropped ones gone. */
function conditionsOf(holder: JsonObject, run: Run): JsonObject[] {
  const out: JsonObject[] = [];
  for (const one of [...listOf(holder.condition), ...listOf(holder.conditions)]) {
    if (!isRecord(one))
      miss('no-twin', 'It uses a saved predicate, which Bedrock has no twin for.');
    const condition = one as JsonObject;
    const type = typeOf(condition, 'condition');
    const loot = run.context.facts.loot;
    if (DROP_LISTED_CONDITIONS && loot.dropped.includes(type)) {
      run.dropped = true;
      continue;
    }
    const twin = loot.conditions[type];
    const none = () => miss('no-twin', `Bedrock has no twin for Java's ${spoken(type)} check.`);
    if (twin === undefined) none();
    const out1: JsonObject = { condition: twin as string };
    if (type === 'minecraft:killed_by_player') {
      if (condition.inverse === true) none();
    } else if (type === 'minecraft:random_chance') {
      out1.chance = amount(condition.chance, false, 'chance') as number;
      if (typeof out1.chance !== 'number') none();
    } else if (type === 'minecraft:random_chance_with_enchanted_bonus') {
      // Bedrock: chance + level × multiplier; Java: the unenchanted chance, then a linear value.
      const base = condition.unenchanted_chance;
      const bonus = condition.enchanted_chance;
      const linear = isRecord(bonus) ? bonus : {};
      const first = typeof bonus === 'number' ? bonus : linear.base;
      const step = typeof bonus === 'number' ? 0 : linear.per_level_above_first;
      if (
        withNamespace(String(condition.enchantment)) !== 'minecraft:looting' ||
        typeof base !== 'number' ||
        typeof first !== 'number' ||
        typeof step !== 'number' ||
        (typeof bonus !== 'number' && withNamespace(String(linear.type)) !== 'minecraft:linear') ||
        Math.abs(first - base - step) > 1e-9
      ) {
        none();
      }
      out1.chance = base as number;
      out1.looting_multiplier = step as number;
    } else if (type === 'minecraft:match_tool') {
      const predicate = isRecord(condition.predicate) ? condition.predicate : {};
      const items = predicate.items;
      if (
        typeof items !== 'string' ||
        items.startsWith('#') ||
        Object.keys(predicate).length !== 1
      ) {
        miss(
          'no-twin',
          'Its tool check asks more than one plain item, which Bedrock cannot check.',
        );
      }
      out1.item = bedrockRef('item', withNamespace(items as string));
    } else none();
    out.push(out1);
  }
  return out;
}

/** The Bedrock functions of Java's `modifier` (or older `functions`). */
function functionsOf(holder: JsonObject, run: Run): JsonObject[] {
  const loot = run.context.facts.loot;
  return [...listOf(holder.modifier), ...listOf(holder.functions)].map((one): JsonObject => {
    if (!isRecord(one)) {
      return miss('no-twin', 'It uses a saved item modifier, which Bedrock has no twin for.');
    }
    const type = typeOf(one, 'function');
    const twin = loot.functions[type];
    const none = () => miss('no-twin', `Bedrock has no twin for Java's ${spoken(type)} function.`);
    if (twin === undefined) none();
    const out: JsonObject = { function: twin as string };
    const noOptions = () => {
      if (one.options !== undefined || one.add === true || one.entity !== undefined) none();
    };
    switch (type) {
      case 'minecraft:set_count':
        noOptions();
        out.count = amount(one.count, true, 'count');
        break;
      case 'minecraft:set_damage':
        noOptions();
        out.damage = amount(one.damage, false, 'damage');
        break;
      case 'minecraft:set_name':
        noOptions();
        out.name = plain(one.name);
        break;
      case 'minecraft:set_lore':
        noOptions();
        if (one.mode !== undefined && one.mode !== 'replace_all') none();
        out.lore = listOf(one.lore).map(plain);
        break;
      case 'minecraft:enchant_randomly':
        noOptions();
        break;
      case 'minecraft:enchant_with_levels':
        noOptions();
        out.levels = amount(one.levels, true, 'enchanting level');
        if (one.treasure === true) out.treasure = true;
        break;
      case 'minecraft:enchanted_count_increase':
        if (
          withNamespace(String(one.enchantment)) !== 'minecraft:looting' ||
          one.limit !== undefined
        ) {
          none();
        }
        out.count = amount(one.count, false, 'count');
        break;
      case 'minecraft:explosion_decay':
      case 'minecraft:furnace_smelt':
        break;
      case 'minecraft:set_potion':
        miss('not-checked', "MSM has not checked Bedrock's names for potions yet.");
        break;
      default:
        none();
    }
    const conditions = conditionsOf(one, run);
    if (conditions.length > 0) out.conditions = conditions;
    return out;
  });
}

/** One Java entry as a Bedrock entry, with the modifiers of its pool and table after its own. */
function entryOf(entry: Json, outer: readonly JsonObject[], run: Run): JsonObject {
  if (!isRecord(entry)) return miss('no-twin', 'One of its entries is not written out.');
  const type = typeOf(entry, 'type');
  const out: JsonObject = {};
  const functions = functionsOf(entry, run);
  if (type === 'minecraft:item') {
    const name = withNamespace(typeof entry.name === 'string' ? entry.name : '');
    out.type = 'item';
    if (splitId(name).namespace === 'minecraft') {
      out.name = bedrockRef('item', name, 'name_with_data');
      functions.unshift({ function: SET_DATA, data: bedrockRef('item', name, 'data') });
    } else out.name = bedrockRef('item', name);
  } else if (type === 'minecraft:empty') {
    out.type = 'empty';
  } else if (type === 'minecraft:loot_table' && typeof entry.value === 'string') {
    const table = withNamespace(entry.value);
    if (run.context.projectElement('minecraft:loot_table', table) === undefined) {
      miss(
        splitId(table).namespace === 'minecraft' ? 'not-checked' : 'missing-name',
        `It draws from the loot table ${table}, which MSM cannot name on Bedrock.`,
      );
    }
    out.type = 'loot_table';
    out.name = lootPath(run.context, table);
  } else {
    miss('no-twin', `Bedrock has no twin for Java's ${spoken(type)} entries.`);
  }
  if (typeof entry.weight === 'number' && entry.weight !== 1) out.weight = entry.weight;
  if (typeof entry.quality === 'number' && entry.quality !== 0) {
    miss('no-twin', 'An entry of it counts luck, which Bedrock loot has no field for.');
  }
  const conditions = conditionsOf(entry, run);
  if (conditions.length > 0) out.conditions = conditions;
  const all = [...functions, ...outer];
  if (all.length > 0) out.functions = all;
  return out;
}

/** A pool as a Bedrock pool. */
function poolOf(pool: JsonObject, table: readonly JsonObject[], run: Run): JsonObject {
  const out: JsonObject = { rolls: amount(pool.rolls ?? 1, true, 'number of rolls') };
  if (pool.bonus_rolls !== undefined && pool.bonus_rolls !== 0) {
    out.bonus_rolls = amount(pool.bonus_rolls, false, 'bonus rolls');
  }
  const conditions = conditionsOf(pool, run);
  if (conditions.length > 0) out.conditions = conditions;
  const outer = [...functionsOf(pool, run), ...table];
  out.entries = listOf(pool.entries).map((entry) => entryOf(entry, outer, run));
  return out;
}

/** The Bedrock path of a loot table: `loot_tables/<ns>/<Java path>.json`. */
export function lootPath(context: BedrockLowerContext, id: string): string {
  const { namespace, path } = splitId(id);
  return `${context.facts.paths.behaviour.lootTables}/${namespace}/${path}.json`;
}

/** The loot table's part of the add-on. */
export function lowerLootTable(element: Element, context: BedrockLowerContext): BedrockLowering {
  const data = isRecord(element.data) ? element.data : {};
  const ref = { id: element.id, kind: element.kind };
  const leftOut: BedrockLeftOut[] = [];
  const pools: JsonObject[] = [];
  let table: JsonObject[] = [];
  let tableMiss: Miss | undefined;
  const tableRun: Run = { context, dropped: false };
  try {
    table = functionsOf(data, tableRun);
  } catch (error) {
    if (!(error instanceof Missing)) throw error;
    tableMiss = error.miss;
  }
  listOf(data.pools).forEach((pool, index) => {
    const part = `pool ${index + 1}`;
    const run: Run = { context, dropped: false };
    try {
      if (tableMiss !== undefined) throw new Missing(tableMiss.reason, tableMiss.words);
      pools.push(poolOf(isRecord(pool) ? pool : {}, table, run));
      if (run.dropped) {
        leftOut.push({
          element: ref,
          part,
          reason: 'no-twin',
          words:
            "Its check that the drop survives an explosion is dropped: Bedrock's own rule decides what an explosion drops.",
        });
      }
    } catch (error) {
      if (!(error instanceof Missing)) throw error;
      leftOut.push({ element: ref, part, reason: error.miss.reason, words: error.miss.words });
    }
  });
  return {
    files: [
      { pack: 'behaviour', path: lootPath(context, element.id), contents: { json: { pools } } },
    ],
    entries: [],
    leftOut,
  };
}
