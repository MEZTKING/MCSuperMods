/**
 * Bedrock extras (ADR 0160 D4, B1433): Bedrock components and values a project adds to one
 * block's, item's, mob's, recipe's, loot table's or function's Bedrock file (`msm:bedrock_extras`;
 * recipes, loot tables and functions since B1446). The kind's lowering gives one
 * file whose JSON is `{ for, file, merge }` and whose path is never written; the assembler finds
 * the element `for` names among those that go, merges `merge` into its file of type `file`, and
 * checks the components' names (and, for blocks and items, their first-level fields) against the
 * facts' `components`: a name the facts do not list is a warning, the value going as written.
 *
 * MSM keeps writing the file's `format_version` and its identifier: a change to either is named
 * and not used. Everything else merges object by object, anything that is not an object taking
 * the place of what MSM wrote.
 *
 * Since B1446:
 *
 * - A **recipe**'s body may be written under any `minecraft:recipe_*` key (or `minecraft:recipe`):
 *   it merges into the body of the recipe's own Bedrock type, in every file the recipe goes as.
 *   `tags` (the stations, checked against the facts' station tags; an unknown one is a table of
 *   your own and a warning), `priority` (a whole number, else not used) and `unlock` (its
 *   `context` checked against the facts) are checked. A cooking station the lowering left out
 *   because Minecraft's own recipes cook the input there (FX15) is never added back.
 * - In a **loot table** and **spawn rules**, a list of objects merges item by item at its place
 *   (`{}` keeps MSM's item there), so a condition or a function can be added to MSM's own; the
 *   loot functions and conditions are checked against the facts' Bedrock names, the spawn
 *   conditions against the facts' condition names, an unknown one a warning.
 * - A **function** takes no fields: its extras' `append` lines are added at the end of its
 *   `.mcfunction` file as written, their commands checked against the facts' command roots.
 *
 * Owner: B1433; recipes, loot tables, spawn conditions and functions B1446.
 */

import type {
  BedrockAddonFacts,
  BedrockComponentShape,
  BedrockPack,
  Json,
  JsonObject,
} from '@msm/plugin-api';
import { type OwnLine, pointerToken } from './own-files';

/** The kind of Bedrock extras. @experimental */
export const BEDROCK_EXTRAS_KIND = 'msm:bedrock_extras';

/** Which of an element's Bedrock files extras go into. @experimental */
export type BedrockExtrasFile =
  | 'block'
  | 'item'
  | 'entity'
  | 'spawn_rules'
  | 'client_entity'
  | 'recipe'
  | 'loot_table'
  | 'function';

/** An extras element's data, as its lowering passes it. @experimental */
export interface BedrockExtras {
  for: string;
  file: string;
  merge: Json;
  /** A function's lines to add at its end (B1446); `undefined` when the element has none. */
  append?: Json;
}

/**
 * The kind whose Bedrock file each file type of B1446 is: the extras add only to an element of
 * that kind. The older types go by the folder of the file alone, as before. @experimental
 */
export const EXTRAS_FILE_KINDS: Readonly<Record<string, string>> = {
  recipe: 'minecraft:recipe',
  loot_table: 'minecraft:loot_table',
  function: 'minecraft:function',
};

const isObject = (value: Json | undefined): value is JsonObject =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

/** Reads the data an extras element's lowering passes, or `undefined` when it is not that. */
export function readExtras(json: Json | undefined): BedrockExtras | undefined {
  if (!isObject(json)) return undefined;
  const extras: BedrockExtras = {
    for: typeof json.for === 'string' ? json.for : '',
    file: typeof json.file === 'string' ? json.file : '',
    merge: json.merge ?? null,
  };
  if (json.append !== undefined) extras.append = json.append;
  return extras;
}

/** The pack and folder of each file type extras may name. @experimental */
export function extrasFolder(
  file: string,
  facts: BedrockAddonFacts,
): { pack: BedrockPack; folder: string } | undefined {
  const b = facts.paths.behaviour;
  const folders: Readonly<Record<string, { pack: BedrockPack; folder: string }>> = {
    block: { pack: 'behaviour', folder: b.blocks },
    item: { pack: 'behaviour', folder: b.items },
    entity: { pack: 'behaviour', folder: b.entities },
    spawn_rules: { pack: 'behaviour', folder: b.spawnRules },
    client_entity: { pack: 'resources', folder: facts.paths.resources.clientEntities },
    recipe: { pack: 'behaviour', folder: b.recipes },
    loot_table: { pack: 'behaviour', folder: b.lootTables },
    function: { pack: 'behaviour', folder: b.functions },
  };
  return Object.hasOwn(folders, file) ? folders[file] : undefined;
}

/** A file type in words. */
export const EXTRAS_FILE_WORDS: Readonly<Record<string, string>> = {
  block: 'block file',
  item: 'item file',
  entity: 'mob file',
  spawn_rules: 'spawn rules',
  client_entity: 'look on Bedrock',
  recipe: 'recipe',
  loot_table: 'loot table',
  function: 'function',
};

/** The thing of each file type of B1446, to start a sentence. */
export const EXTRAS_THING_WORDS: Readonly<Record<string, string>> = {
  recipe: 'This recipe',
  loot_table: 'This loot table',
  function: 'This function',
};

/** The document key whose components the facts list, by file type. */
const COMPONENT_ROOTS: Readonly<Record<string, 'blocks' | 'items' | 'entities'>> = {
  'minecraft:block': 'blocks',
  'minecraft:item': 'items',
  'minecraft:entity': 'entities',
};

const PREFIX = 'minecraft:';

/** Checks one `components` object of the merge against the facts. */
function checkComponents(
  components: Json | undefined,
  list: 'blocks' | 'items' | 'entities',
  facts: BedrockAddonFacts,
  at: string,
  lines: OwnLine[],
): void {
  const known = facts.components;
  if (known === undefined || !isObject(components)) return;
  for (const [key, value] of Object.entries(components)) {
    if (!key.startsWith(PREFIX)) continue;
    const name = key.slice(PREFIX.length);
    const where = `${at}/${pointerToken(key)}`;
    if (list === 'entities') {
      if (!known.entities.includes(name)) lines.push(unknownComponent(key, where));
      continue;
    }
    const shapes: Readonly<Record<string, BedrockComponentShape>> = known[list];
    if (!Object.hasOwn(shapes, name)) {
      lines.push(unknownComponent(key, where));
      continue;
    }
    const fields = (shapes[name] as BedrockComponentShape).fields;
    if (fields === undefined || !isObject(value)) continue;
    for (const field of Object.keys(value)) {
      if (Object.hasOwn(fields, field)) continue;
      lines.push({
        part: `the field ${field} of the component ${key}`,
        reason: 'not-checked',
        words:
          "Bedrock's list of this component's fields does not name it, so it goes as you wrote it.",
        at: `${where}/${pointerToken(field)}`,
      });
    }
  }
}

function unknownComponent(key: string, at: string): OwnLine {
  return {
    part: `the component ${key}`,
    reason: 'not-checked',
    words: "Bedrock's list of components does not name it, so it goes as you wrote it.",
    at,
  };
}

/** The component names of a merge: its `components`, a block's permutations, a mob's groups. */
function checkDocument(merge: JsonObject, facts: BedrockAddonFacts, lines: OwnLine[]): void {
  for (const [root, list] of Object.entries(COMPONENT_ROOTS)) {
    const body = merge[root];
    if (!isObject(body)) continue;
    const at = `/merge/${pointerToken(root)}`;
    checkComponents(body.components, list, facts, `${at}/components`, lines);
    const permutations = body.permutations;
    if (Array.isArray(permutations)) {
      permutations.forEach((permutation, index) => {
        if (isObject(permutation)) {
          checkComponents(
            permutation.components,
            list,
            facts,
            `${at}/permutations/${index}/components`,
            lines,
          );
        }
      });
    }
    const groups = body.component_groups;
    if (isObject(groups)) {
      for (const [group, components] of Object.entries(groups)) {
        checkComponents(
          components,
          list,
          facts,
          `${at}/component_groups/${pointerToken(group)}`,
          lines,
        );
      }
    }
  }
}

/** Whether a pointer inside the file is one MSM keeps writing: the format and the identifier. */
function kept(path: readonly string[]): boolean {
  if (path.length === 1 && path[0] === 'format_version') return true;
  return (
    path.length === 3 &&
    (path[0] as string).startsWith(PREFIX) &&
    path[1] === 'description' &&
    path[2] === 'identifier'
  );
}

function mergeInto(
  target: Json | undefined,
  merge: Json,
  path: string[],
  lines: OwnLine[],
  byItem = false,
): Json {
  if (byItem && Array.isArray(merge) && Array.isArray(target)) {
    // A loot table's and spawn rules' lists merge item by item (B1446): `{}` keeps MSM's item.
    const out: Json[] = [...target];
    merge.forEach((value, index) => {
      out[index] =
        index < target.length && isObject(value) && isObject(target[index])
          ? mergeInto(target[index], value, [...path, String(index)], lines, byItem)
          : value;
    });
    return out;
  }
  if (!isObject(merge)) return merge;
  const base: JsonObject = isObject(target) ? target : {};
  const out: JsonObject = { ...base };
  for (const [key, value] of Object.entries(merge)) {
    const inner = [...path, key];
    if (kept(inner)) {
      lines.push({
        part: `its change to ${inner.join('.')}`,
        reason: 'identifier-clash',
        words:
          'MCSuperMods writes the name and the format version itself, so this change is not used.',
        at: `/merge/${inner.map(pointerToken).join('/')}`,
      });
      continue;
    }
    out[key] = mergeInto(base[key], value, inner, lines, byItem);
  }
  return out;
}

/** Options of {@link mergeExtras} (B1446). @experimental */
export interface MergeExtrasOptions {
  /** The file type; the older types when absent. */
  file?: string;
  /**
   * A recipe the lowering kept from some cooking stations because Minecraft's own recipes cook
   * its input there (FX15): a cooking station its file lacks is not added back.
   */
  stationsLeftOut?: boolean;
}

const bare = (name: string): string => (name.startsWith(PREFIX) ? name.slice(PREFIX.length) : name);

/** A recipe body's key: `minecraft:recipe` or `minecraft:recipe_<type>`. */
const isRecipeRoot = (key: string): boolean =>
  key === 'minecraft:recipe' || key.startsWith('minecraft:recipe_');

/** Every station tag of the facts' recipe types, and those of the cooking ones. */
function stationTags(facts: BedrockAddonFacts, definition?: string): Set<string> {
  const tags = new Set<string>();
  for (const type of Object.values(facts.recipes.types)) {
    if (definition === undefined || type.definition === definition) {
      for (const tag of type.tags) tags.add(tag);
    }
  }
  return tags;
}

/** The checks of a recipe body's Bedrock-only fields; a priority that is not whole is dropped. */
function checkRecipe(body: JsonObject, facts: BedrockAddonFacts, at: string, lines: OwnLine[]) {
  const tags = body.tags;
  if (tags !== undefined) {
    const known = stationTags(facts);
    if (!Array.isArray(tags) || tags.some((tag) => typeof tag !== 'string')) {
      lines.push({
        part: 'where it is made',
        reason: 'not-checked',
        words: 'Bedrock takes a list of station names here, so this is not used.',
        at: `${at}/tags`,
      });
      delete body.tags;
    } else {
      tags.forEach((tag, index) => {
        if (known.has(tag as string)) return;
        lines.push({
          part: `the station ${tag as string}`,
          reason: 'not-checked',
          words:
            "Minecraft's own stations do not include it, so it goes as you wrote it, for a crafting table of your own with this tag.",
          at: `${at}/tags/${index}`,
        });
      });
    }
  }
  const priority = body.priority;
  if (priority !== undefined && !(typeof priority === 'number' && Number.isInteger(priority))) {
    lines.push({
      part: 'its priority',
      reason: 'not-checked',
      words: 'Bedrock takes a whole number for a recipe’s priority, so this is not used.',
      at: `${at}/priority`,
    });
    delete body.priority;
  }
  const unlock = body.unlock;
  if (isObject(unlock) && typeof unlock.context === 'string') {
    if (!facts.recipes.unlockContexts.includes(unlock.context)) {
      lines.push({
        part: `the unlock context ${unlock.context}`,
        reason: 'not-checked',
        words: "Bedrock's list of unlock contexts does not name it, so it goes as you wrote it.",
        at: `${at}/unlock/context`,
      });
    }
  }
}

/** The loot functions and conditions of a loot table's merge, checked against the facts. */
function checkLoot(merge: JsonObject, facts: BedrockAddonFacts, lines: OwnLine[]): void {
  const functions = new Set(Object.values(facts.loot.functions).map(bare));
  const conditions = new Set(Object.values(facts.loot.conditions).map(bare));
  const walk = (value: Json | undefined, at: string, key?: string): void => {
    if (Array.isArray(value)) {
      value.forEach((item, index) => {
        walk(item, `${at}/${index}`, key);
      });
      return;
    }
    if (!isObject(value)) return;
    if (key === 'functions' && typeof value.function === 'string') {
      if (!functions.has(bare(value.function))) {
        lines.push(unknownLoot('loot function', value.function, `${at}/function`));
      }
    }
    if (key === 'conditions' && typeof value.condition === 'string') {
      if (!conditions.has(bare(value.condition))) {
        lines.push(unknownLoot('loot condition', value.condition, `${at}/condition`));
      }
    }
    for (const [inner, child] of Object.entries(value)) {
      walk(child, `${at}/${pointerToken(inner)}`, inner);
    }
  };
  walk(merge, '/merge');
}

function unknownLoot(what: string, name: string, at: string): OwnLine {
  return {
    part: `the ${what} ${name}`,
    reason: 'not-checked',
    words: `MCSuperMods knows Bedrock's ${what}s that Java has too, and not this one, so it goes as you wrote it.`,
    at,
  };
}

/** The conditions of a spawn rules merge, checked against the facts' condition names. */
function checkSpawnRules(merge: JsonObject, facts: BedrockAddonFacts, lines: OwnLine[]): void {
  const body = merge['minecraft:spawn_rules'];
  if (!isObject(body) || !Array.isArray(body.conditions)) return;
  const known = new Set(Object.values(facts.spawnRules.conditions));
  body.conditions.forEach((condition, index) => {
    if (!isObject(condition)) return;
    for (const key of Object.keys(condition)) {
      if (!key.startsWith(PREFIX) || known.has(key)) continue;
      lines.push({
        part: `the spawn condition ${key}`,
        reason: 'not-checked',
        words: "Bedrock's list of spawn conditions does not name it, so it goes as you wrote it.",
        at: `/merge/minecraft:spawn_rules/conditions/${index}/${pointerToken(key)}`,
      });
    }
  });
}

/**
 * Merges extras into the JSON of their element's file and checks their components (a recipe's,
 * loot table's or spawn rules' own fields by `options.file`, B1446).
 *
 * @param target - The file MSM wrote for the element.
 * @param merge - The extras' `merge`, an object.
 * @param facts - The add-on facts.
 * @param options - The file type and, for a recipe, whether stations were left out.
 * @returns The merged file and the lines for the extras element (each with its field).
 * @experimental
 */
export function mergeExtras(
  target: Json,
  merge: JsonObject,
  facts: BedrockAddonFacts,
  options: MergeExtrasOptions = {},
): { json: Json; lines: OwnLine[] } {
  const lines: OwnLine[] = [];
  if (options.file === 'recipe') return mergeRecipe(target, merge, facts, options, lines);
  checkDocument(merge, facts, lines);
  if (options.file === 'loot_table') checkLoot(merge, facts, lines);
  if (options.file === 'spawn_rules') checkSpawnRules(merge, facts, lines);
  const byItem = options.file === 'loot_table' || options.file === 'spawn_rules';
  const json = mergeInto(target, merge, [], lines, byItem);
  return { json, lines };
}

/** A recipe's merge: its body under the file's own type, checked, cooking stations kept out. */
function mergeRecipe(
  target: Json,
  merge: JsonObject,
  facts: BedrockAddonFacts,
  options: MergeExtrasOptions,
  lines: OwnLine[],
): { json: Json; lines: OwnLine[] } {
  const own = isObject(target) ? Object.keys(target).find(isRecipeRoot) : undefined;
  const moved: JsonObject = {};
  for (const [key, value] of Object.entries(merge)) {
    if (!isRecipeRoot(key) || !isObject(value)) {
      moved[key] = value;
      continue;
    }
    const body = { ...value };
    checkRecipe(body, facts, `/merge/${pointerToken(key)}`, lines);
    const root = own ?? key;
    moved[root] = isObject(moved[root]) ? { ...(moved[root] as JsonObject), ...body } : body;
  }
  const json = mergeInto(target, moved, [], lines);
  if (own === undefined || !isObject(json) || !isObject(target)) return { json, lines };
  const body = json[own];
  const before = target[own];
  if (options.stationsLeftOut === true && isObject(body) && Array.isArray(body.tags)) {
    const cooking = stationTags(facts, own);
    const had = new Set(isObject(before) && Array.isArray(before.tags) ? before.tags : []);
    const kept = body.tags.filter((tag) => {
      if (typeof tag !== 'string' || had.has(tag) || !cooking.has(tag)) return true;
      lines.push({
        part: `the station ${tag}`,
        reason: 'minecraft-content',
        words:
          "Minecraft's own recipes already cook this there, and Bedrock keeps one recipe for each thing a station cooks, so it is not added.",
        at: `/merge/${pointerToken(own)}/tags`,
      });
      return false;
    });
    json[own] = { ...body, tags: kept };
  }
  return { json, lines };
}

/**
 * A function's extras lines added at the end of its `.mcfunction` text (B1446), as written: each
 * string a line (one holding line breaks is several), empty ones skipped, each command checked
 * against the facts' command roots (an unknown one a warning); a leading `/` is dropped, as a
 * Bedrock function's lines take none.
 *
 * @param text - The function's text as the add-on holds it.
 * @param append - The extras' `append`.
 * @param facts - The add-on facts.
 * @experimental
 */
export function appendLines(
  text: string,
  append: Json | undefined,
  facts: BedrockAddonFacts,
): { text: string; lines: OwnLine[] } {
  const lines: OwnLine[] = [];
  if (append === undefined) return { text, lines };
  if (!Array.isArray(append)) {
    lines.push({
      part: 'its lines',
      reason: 'not-checked',
      words: 'The lines to add are not a list of lines, so none is added.',
      at: '/append',
    });
    return { text, lines };
  }
  const roots = new Set(facts.commands.roots);
  let out = text === '' || text.endsWith('\n') ? text : `${text}\n`;
  append.forEach((value, index) => {
    if (typeof value !== 'string') {
      lines.push({
        part: `line ${index + 1} of its lines`,
        reason: 'not-checked',
        words: 'It is not text, so it is not added.',
        at: `/append/${index}`,
      });
      return;
    }
    for (const line of value.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (trimmed === '') continue;
      // A function's lines take no leading slash on Bedrock.
      const command = trimmed.startsWith('/') ? trimmed.slice(1) : trimmed;
      out += `${command}\n`;
      if (command.startsWith('#')) continue;
      const root = command.split(/\s/)[0] ?? '';
      if (!roots.has(root)) {
        lines.push({
          part: `the command ${root} in line ${index + 1} of its lines`,
          reason: 'not-checked',
          words: "Bedrock's list of commands does not name it, so it goes as you wrote it.",
          at: `/append/${index}`,
        });
      }
    }
  });
  return { text: out, lines };
}
