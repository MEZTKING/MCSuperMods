/**
 * The model of **What this mod does** (ADR 0151 D8, default 9; B1248): for any mod, brought in or
 * made in MCSuperMods, what it adds and what it changes, in plain words and groups, every line
 * naming the element (by id and kind, ADR 0156) or the file it opens. Built from the expanded
 * project (so what the Rules and the other expanders make shows too, each opening the element
 * that made it), the saved project, the session's changes to Minecraft (ADR 0150 D8) and, for a
 * brought-in mod, its source records (`settings['msm.source']`) and its files kept as is.
 *
 * The groups:
 * - **Adds**: the things of the mod's own namespaces by kind, each named from the mod's own
 *   language files (else its `display_name`, else its id in words) with its picture; a block's
 *   block state and item definition of one name are one thing that opens both.
 * - **Changes Minecraft's**: every element and file in `minecraft`, with how it changes
 *   Minecraft's (the session's classification) for **Compare with Minecraft's**.
 * - **Changes for other mods**: the files in another mod's namespace, by namespace.
 * - **Recipes and drops**: recipes and loot tables in sentences.
 * - **World generation**: the world generation files, with the biomes for the map.
 * - **Pictures, sounds and words**: pictures, sound events and language files.
 * - **Kept as is**: the files a brought-in pack kept (`kept/<layer>/<path>`) with their reasons.
 * - **Credit and licence**: the source records.
 *
 * Pure and linear in the project's size (maps, never a search per element), so 8,000 elements
 * build in well under the 2 seconds of ADR 0151 D17. No id appears in a name or sentence (ADR
 * 0130); ids stay in the refs for More options and the tests.
 *
 * @packageDocumentation
 */

import type { Element, ElementRef, Json, JsonObject, Project } from '@msm/core';
import { sourceRecordsOf } from '../bring-in/add-to-mod';
import { isRootNotice, keptReason, keptReasonOfFolder, kindWordsOf } from '../bring-in/reasons';
import type { SourceRecord } from '../bring-in/source-record';
import { idWords, recipeResult, stationWords } from '../components/recipe-grid/recipe-words';
import type { MinecraftHow } from '../minecraft-files/catalogue';
import type { MinecraftChangeRecord } from '../minecraft-files/classify';
import { displayNameOf, wordsOfId } from '../session/plain-problems';

/** A project file the page opens in its view: `assets/<namespace>/<path>`. */
export interface AssetRef {
  readonly namespace: string;
  readonly path: string;
}

/** One line of the page. */
export interface ModLine {
  /** A key unique on the page (test ids and React keys). */
  readonly key: string;
  /** The thing's name in words. */
  readonly name: string;
  /** What it is, in words ("Block", "Recipe"). */
  readonly what: string;
  /** The elements the line opens, the main one first (two for a block's state and item look). */
  readonly open: readonly ElementRef[];
  /** The file the line shows, for a picture, a sound file or a kept file. */
  readonly asset?: AssetRef;
  /** The thing's picture, a project path (`assets/<ns>/textures/….png`). */
  readonly picture?: string;
  /** A sentence about it (a recipe, a drop, a reason, a change). */
  readonly sentence?: string;
  /** A note under the sentence (how the game takes the change, B1247). */
  readonly note?: string;
  /** For a change to Minecraft's: the session's record of it (Compare reads it). */
  readonly change?: MinecraftChangeRecord;
  /** For a sound event: its id, for Play. */
  readonly soundEvent?: string;
  /** Made by another element (an expander, such as the Rules): `open` names that element. */
  readonly madeBy?: string;
  /** A kept file that **Make it editable** can make an element of. */
  readonly editable?: boolean;
}

/** A group of lines with its heading. */
export interface ModGroup {
  readonly key: string;
  readonly label: string;
  readonly lines: readonly ModLine[];
}

/** The page's model. */
export interface WhatsInModModel {
  /** The mod's name. */
  readonly name: string;
  /** One sentence of what it does, at the top. */
  readonly summary: string;
  /** How many elements and files the model was built from. */
  readonly size: number;
  readonly adds: readonly ModGroup[];
  readonly addsCount: number;
  readonly changesMinecraft: readonly ModLine[];
  /** Whether the session read the user's own Minecraft (so Compare can show Minecraft's file). */
  readonly minecraftListed: boolean;
  /** The other mods' namespaces, each a group named in words. */
  readonly otherMods: readonly ModGroup[];
  readonly recipes: readonly ModLine[];
  readonly drops: readonly ModLine[];
  readonly worldgen: readonly ModGroup[];
  /** The biomes of the mod (its own, then Minecraft's it changes) for the map. */
  readonly biomes: readonly ElementRef[];
  readonly pictures: readonly ModLine[];
  readonly sounds: readonly ModLine[];
  /** Sound files (`.ogg`) the mod holds. */
  readonly soundFiles: number;
  readonly words: readonly ModLine[];
  readonly kept: readonly ModLine[];
  /** Where it came from (D13); empty for a mod made here. */
  readonly sources: readonly SourceRecord[];
}

/** What {@link whatsInModModel} reads. */
export interface WhatsInModInput {
  /** The expanded project (`session.expandedProject().project`), or the saved one. */
  readonly project: Project;
  /** The saved project: an element only in the expanded one opens the element that made it. */
  readonly saved?: Project;
  /** The expansion's origins (`ExpandProjectResult.origins`). */
  readonly origins?: ReadonlyMap<
    string,
    { readonly elementId: string; readonly elementKind?: string }
  >;
  /** The session's changes to Minecraft (`snapshot.minecraftChanges.records`). */
  readonly minecraftChanges?: readonly MinecraftChangeRecord[];
  readonly minecraftListed?: boolean;
  /**
   * Whether a kept file at its pack path (`data/…`, `assets/…`) would be an element (**Make it
   * editable**), from the bring-in places; without it no kept file is offered.
   */
  readonly editable?: (packPath: string, layer: 'datapack' | 'resourcepack') => boolean;
}

const MINECRAFT = 'minecraft';
const KEPT_PREFIX = 'kept/';

const BLOCK_STATE = 'minecraft:block_definition';
const ITEM_LOOK = 'minecraft:item_definition';
const MODEL = 'minecraft:model';
const LANG = 'minecraft:lang';
const SOUNDS = 'minecraft:sounds';
const RECIPE = 'minecraft:recipe';
const LOOT = 'minecraft:loot_table';
const LOOT_ADDITION = 'msm:loot_addition';
const BIOME = 'minecraft:worldgen/biome';

/** Kinds that hold the files behind other things: never a thing of their own in **Adds**. */
const BEHIND: ReadonlySet<string> = new Set([
  MODEL,
  LANG,
  SOUNDS,
  'minecraft:atlas',
  'minecraft:pack_mcmeta',
  'msm:mod',
]);

/** Kinds whose files the game merges with other packs' (lists and words): no namespace of their own. */
function isShared(kind: string): boolean {
  return kind.startsWith('minecraft:tag/') || kind === LANG || kind === SOUNDS;
}

/** Whether a kind is world generation (the map and the next-start note). */
export function isWorldgenKind(kind: string): boolean {
  return (
    kind.startsWith('minecraft:worldgen/') ||
    kind.startsWith('minecraft:tag/worldgen/') ||
    kind === 'minecraft:dimension' ||
    kind === 'minecraft:dimension_type' ||
    kind === 'msm:world_design' ||
    kind === 'msm:biome_addition'
  );
}

/**
 * How the game takes a changed block state (B1247 G2): variant by variant, so a file that lists
 * only some variants leaves the others as they were.
 */
export const BLOCK_STATE_NOTE =
  'The game takes a block state variant by variant: any variant this file leaves out stays as it was.';

/**
 * When a change to world generation reaches the game (B1247 G1, B1223 S9): a new world, or the
 * next start of a world, and only for land not made yet.
 */
export const WORLDGEN_NOTE =
  'The game uses this for a new world, or for a world the next time it starts, and only for land not made yet.';

/** The note of a changed file of `kind`, or `undefined`. */
export function changeNoteOf(kind: string | undefined): string | undefined {
  if (kind === BLOCK_STATE) return BLOCK_STATE_NOTE;
  if (kind !== undefined && isWorldgenKind(kind)) return WORLDGEN_NOTE;
  return undefined;
}

const namespaceOf = (id: string): string => (id.includes(':') ? id.slice(0, id.indexOf(':')) : '');
const pathOf = (id: string): string => (id.includes(':') ? id.slice(id.indexOf(':') + 1) : id);
const full = (id: string): string => (id.includes(':') ? id : `minecraft:${id}`);

function isObject(value: Json | undefined): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const capital = (text: string): string =>
  text === '' ? text : `${text.charAt(0).toUpperCase()}${text.slice(1)}`;

/** A count with its noun: `1 thing`, `12 things`. */
export function countWords(count: number, one: string, many = `${one}s`): string {
  return `${count.toLocaleString('en-GB')} ${count === 1 ? one : many}`;
}

/** Joins words as a list: `a`, `a and b`, `a, b and c`. */
export function listWords(words: readonly string[], last = 'and'): string {
  if (words.length <= 1) return words[0] ?? '';
  return `${words.slice(0, -1).join(', ')} ${last} ${words[words.length - 1]}`;
}

/** Language codes in words; any other is its code. */
const LANGUAGES: Readonly<Record<string, string>> = {
  en_us: 'English (US)',
  en_gb: 'English (UK)',
  de_de: 'German',
  fr_fr: 'French',
  es_es: 'Spanish',
  es_mx: 'Spanish (Mexico)',
  it_it: 'Italian',
  ja_jp: 'Japanese',
  ko_kr: 'Korean',
  nl_nl: 'Dutch',
  pl_pl: 'Polish',
  pt_br: 'Portuguese (Brazil)',
  pt_pt: 'Portuguese',
  ru_ru: 'Russian',
  sv_se: 'Swedish',
  tr_tr: 'Turkish',
  uk_ua: 'Ukrainian',
  zh_cn: 'Chinese (Simplified)',
  zh_tw: 'Chinese (Traditional)',
};

/** A language file's language in words. */
export function languageWords(code: string): string {
  return LANGUAGES[code.toLowerCase()] ?? code;
}

/** The language key prefixes a thing of a kind is named by, in order. */
function langPrefixes(kind: string): readonly string[] {
  switch (kind) {
    case 'msm:block':
    case BLOCK_STATE:
    case 'msm:fluid':
      return ['block', 'item'];
    case 'msm:item':
    case ITEM_LOOK:
    case 'msm:potion':
      return ['item', 'block'];
    case 'msm:entity':
    case 'msm:vehicle':
      return ['entity'];
    case 'msm:effect':
      return ['effect'];
    case BIOME:
      return ['biome'];
    case 'minecraft:enchantment':
      return ['enchantment'];
    case 'minecraft:jukebox_song':
      return ['jukebox_song'];
    case 'minecraft:painting_variant':
      return ['painting'];
    default:
      return [];
  }
}

/** Reads the mod's language: `en_us` first, then the other languages, by namespace order. */
function languageOf(project: Project): Map<string, string> {
  const english: JsonObject[] = [];
  const others: JsonObject[] = [];
  for (const namespace of project.namespaces) {
    for (const element of namespace.elements) {
      if (element.kind !== LANG || !isObject(element.data)) continue;
      (pathOf(element.id).toLowerCase() === 'en_us' ? english : others).push(element.data);
    }
  }
  const out = new Map<string, string>();
  for (const table of [...others, ...english]) {
    for (const [key, value] of Object.entries(table)) {
      if (typeof value === 'string' && value.trim() !== '') out.set(key, value.trim());
    }
  }
  return out;
}

/** A text component's words, a `translate` read through the mod's language. */
function componentWords(
  value: Json | undefined,
  lang: ReadonlyMap<string, string>,
): string | undefined {
  if (typeof value === 'string') return value.trim() === '' ? undefined : value.trim();
  if (Array.isArray(value)) return componentWords(value[0], lang);
  if (!isObject(value)) return undefined;
  if (typeof value.translate === 'string') {
    const found = lang.get(value.translate);
    if (found !== undefined) return found;
    return typeof value.fallback === 'string' ? value.fallback : undefined;
  }
  return typeof value.text === 'string' && value.text.trim() !== '' ? value.text.trim() : undefined;
}

/** The name of a thing: its language line, its own name in its data, else its id in words. */
function nameOf(element: Element, lang: ReadonlyMap<string, string>): string {
  const key = `${namespaceOf(element.id)}.${pathOf(element.id).replaceAll('/', '.')}`;
  for (const prefix of langPrefixes(element.kind)) {
    const found = lang.get(`${prefix}.${key}`) ?? lang.get(`${prefix}.${key}.title`);
    if (found !== undefined) return found;
  }
  if (isObject(element.data)) {
    for (const field of ['display_name', 'name', 'title', 'description']) {
      const words = componentWords(element.data[field], lang);
      if (words !== undefined) return words;
    }
  }
  return displayNameOf(element);
}

/** The name of an item or block id for a sentence: the mod's own language, else its id in words. */
function thingWords(id: string, lang: ReadonlyMap<string, string>): string {
  if (id.startsWith('#')) return idWords(id);
  const key = `${namespaceOf(full(id))}.${pathOf(id).replaceAll('/', '.')}`;
  return (
    lang.get(`item.${key}`) ?? lang.get(`block.${key}`) ?? lang.get(`entity.${key}`) ?? idWords(id)
  );
}

/** Every asset path of the project, by namespace. */
function assetSets(project: Project): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  for (const namespace of project.namespaces) {
    out.set(namespace.name, new Set(namespace.assets.map((asset) => asset.path)));
  }
  return out;
}

/** The first model id a block state or item definition names. */
function firstModel(value: Json | undefined): string | undefined {
  if (typeof value === 'string') return undefined;
  if (Array.isArray(value)) {
    for (const each of value) {
      const found = firstModel(each);
      if (found !== undefined) return found;
    }
    return undefined;
  }
  if (!isObject(value)) return undefined;
  if (typeof value.model === 'string') return value.model;
  for (const key of ['model', 'variants', 'multipart', 'apply', 'cases', 'fallback', 'on_true']) {
    const found = firstModel(value[key]);
    if (found !== undefined) return found;
  }
  for (const each of Object.values(value)) {
    if (typeof each === 'object') {
      const found = firstModel(each);
      if (found !== undefined) return found;
    }
  }
  return undefined;
}

/** The picture of a thing, as a project path, when the mod holds it. */
function pictureFinder(
  models: ReadonlyMap<string, Json>,
  assets: ReadonlyMap<string, ReadonlySet<string>>,
): (elements: readonly Element[]) => string | undefined {
  const has = (namespace: string, path: string): boolean =>
    assets.get(namespace)?.has(path) === true;
  const ofTexture = (texture: string): string | undefined => {
    const id = full(texture);
    const path = `textures/${pathOf(id)}.png`;
    return has(namespaceOf(id), path) ? `assets/${namespaceOf(id)}/${path}` : undefined;
  };
  const ofModel = (modelId: string): string | undefined => {
    const seen = new Set<string>();
    let id: string | undefined = full(modelId);
    while (id !== undefined && !seen.has(id)) {
      seen.add(id);
      const data = models.get(id);
      if (!isObject(data)) return undefined;
      if (isObject(data.textures)) {
        const textures = data.textures;
        for (const key of [
          'layer0',
          'all',
          'side',
          'top',
          'texture',
          'particle',
          ...Object.keys(textures),
        ]) {
          const value = textures[key];
          if (typeof value === 'string' && !value.startsWith('#')) {
            const found = ofTexture(value);
            if (found !== undefined) return found;
          }
        }
      }
      id = typeof data.parent === 'string' ? full(data.parent) : undefined;
    }
    return undefined;
  };
  return (elements) => {
    for (const element of elements) {
      const model =
        element.kind === BLOCK_STATE || element.kind === ITEM_LOOK
          ? firstModel(element.data)
          : undefined;
      const found = model === undefined ? undefined : ofModel(model);
      if (found !== undefined) return found;
    }
    const first = elements[0];
    if (first === undefined) return undefined;
    const namespace = namespaceOf(first.id);
    const path = pathOf(first.id);
    for (const folder of ['item', 'block', 'entity', 'mob_effect', 'painting', 'particle']) {
      const candidate = `textures/${folder}/${path}.png`;
      if (has(namespace, candidate)) return `assets/${namespace}/${candidate}`;
    }
    return undefined;
  };
}

/** Headings nicer than the kind's own words, by kind. */
const HEADINGS: Readonly<Record<string, string>> = {
  'msm:effect': 'Status effects',
  'msm:entity': 'Mobs',
  'msm:fluid': 'Liquids',
  'msm:villager_profession': 'Village jobs',
  'msm:key_bind': 'Key binds',
  'msm:hud': 'On-screen displays',
  'msm:rules': 'Rule books',
  'minecraft:painting_variant': 'Paintings',
  'minecraft:jukebox_song': 'Songs',
  'minecraft:instrument': 'Horn sounds',
  'minecraft:structure_template': 'Buildings',
  'minecraft:worldgen/template_pool': 'Building pools',
  'minecraft:worldgen/processor_list': 'Block changers',
  'minecraft:worldgen/world_preset': 'World types',
  'msm:bedrock_file': 'Bedrock files of your own',
  'msm:bedrock_extras': 'Bedrock extras',
};

/**
 * A kind's heading: the table's, else its words in the plural ("Placed features", "Lists of
 * items"). The element list's headings live in its first-paint module, which this lazy page does
 * not import (a shared module is split out of the first paint).
 */
export function kindHeading(kind: string): string {
  const own = HEADINGS[kind];
  if (own !== undefined) return own;
  const words = kindWordsOf(kind);
  if (words.startsWith('list of ')) return capital(`lists of ${words.slice('list of '.length)}`);
  return capital(words.endsWith('s') ? words : `${words}s`);
}

/** A thing's group in **Adds**: its key, heading and its kind in words. */
function addsGroupOf(kind: string): { key: string; label: string; what: string } {
  if (kind === BLOCK_STATE || kind === 'msm:block')
    return { key: 'blocks', label: 'Blocks', what: 'Block' };
  if (kind === ITEM_LOOK || kind === 'msm:item')
    return { key: 'items', label: 'Items', what: 'Item' };
  if (kind === 'msm:entity') return { key: 'mobs', label: 'Mobs', what: 'Mob' };
  return { key: kind, label: kindHeading(kind), what: capital(kindWordsOf(kind)) };
}

// Recipes and drops ------------------------------------------------------------------------------

/** The ids an ingredient names (an id, a `#tag`, a list, an `{ item }` or `{ tag }`). */
function ingredientIds(value: Json | undefined): string[] {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value.flatMap((each) => ingredientIds(each)).slice(0, 1);
  if (!isObject(value)) return [];
  if (typeof value.item === 'string') return [value.item];
  if (typeof value.tag === 'string') return [`#${value.tag}`];
  if (typeof value.id === 'string') return [value.id];
  return [];
}

/** What a recipe takes, counted (`2 Sticks`): shaped by its pattern, else its ingredients. */
function recipeInputs(recipe: JsonObject, lang: ReadonlyMap<string, string>): string[] {
  const counts = new Map<string, number>();
  const add = (ids: readonly string[], times = 1): void => {
    const id = ids[0];
    if (id !== undefined) counts.set(id, (counts.get(id) ?? 0) + times);
  };
  if (Array.isArray(recipe.pattern) && isObject(recipe.key)) {
    const key = recipe.key;
    for (const row of recipe.pattern) {
      if (typeof row !== 'string') continue;
      for (const symbol of row) if (symbol !== ' ') add(ingredientIds(key[symbol]));
    }
  } else if (Array.isArray(recipe.ingredients)) {
    for (const each of recipe.ingredients) add(ingredientIds(each));
  } else {
    for (const field of ['ingredient', 'base', 'addition', 'template', 'input']) {
      if (recipe[field] !== undefined) add(ingredientIds(recipe[field]));
    }
  }
  return [...counts].map(([id, count]) => `${count} ${thingWords(id, lang)}`);
}

/** A recipe in a sentence ("4 Amber planks from 1 Amber log, at a crafting table."). */
export function recipeSentence(
  recipe: Json | undefined,
  lang: ReadonlyMap<string, string> = new Map(),
): string {
  if (!isObject(recipe)) return 'A recipe MCSuperMods cannot read.';
  const station = stationWords(recipe.type).toLowerCase();
  const type = typeof recipe.type === 'string' ? recipe.type : '';
  if (type.includes('crafting_special_') || type.includes('crafting_decorated_pot')) {
    return 'A recipe Minecraft works out in its own code.';
  }
  const result = recipeResult(recipe);
  const makes =
    result.id === undefined ? 'Something' : `${result.count} ${thingWords(result.id, lang)}`;
  const inputs = recipeInputs(recipe, lang);
  const at = station === 'recipe' ? '' : `, at a ${station}`;
  return inputs.length === 0 ? `${makes}${at}.` : `${makes} from ${listWords(inputs)}${at}.`;
}

/** A number provider in words: `2`, `0 to 2`. */
function amountWords(value: Json | undefined): string | undefined {
  if (typeof value === 'number') return `${value}`;
  if (!isObject(value)) return undefined;
  if (typeof value.min === 'number' && typeof value.max === 'number') {
    return value.min === value.max ? `${value.min}` : `${value.min} to ${value.max}`;
  }
  return 'some';
}

/** The things one loot entry gives, in words, or `undefined` for none. */
function entryWords(entry: Json, lang: ReadonlyMap<string, string>): string | undefined {
  if (!isObject(entry)) return undefined;
  const type = typeof entry.type === 'string' ? pathOf(entry.type) : 'item';
  if (Array.isArray(entry.children)) {
    const words = entry.children.flatMap((child) => entryWords(child, lang) ?? []);
    return words.length === 0 ? undefined : listWords(words, 'or');
  }
  if (type === 'empty') return 'nothing';
  const name =
    typeof entry.name === 'string'
      ? entry.name
      : typeof entry.value === 'string'
        ? entry.value
        : undefined;
  if (name === undefined) return undefined;
  if (type === 'loot_table') return `what ${idWords(name)} gives`;
  const thing = type === 'tag' ? idWords(`#${name}`) : thingWords(name, lang);
  const functions = Array.isArray(entry.functions) ? entry.functions : [];
  for (const fn of functions) {
    if (isObject(fn) && typeof fn.function === 'string' && pathOf(fn.function) === 'set_count') {
      const amount = amountWords(fn.count);
      if (amount !== undefined) return `${amount} ${thing}`;
    }
  }
  return thing;
}

/** What a loot table is for, as the start of its sentence. */
function tableSubjectWords(id: string, lang: ReadonlyMap<string, string>): string {
  const path = pathOf(id);
  const namespace = namespaceOf(id);
  const last = (prefix: string): string => path.slice(prefix.length);
  if (path.startsWith('blocks/')) {
    const block = `${namespace}:${last('blocks/')}`;
    return `${thingWords(block, lang)} drops`;
  }
  if (path.startsWith('entities/')) {
    const key = `entity.${namespace}.${last('entities/').replaceAll('/', '.')}`;
    return `A ${(lang.get(key) ?? idWords(`${namespace}:${last('entities/')}`)).toLowerCase()} drops`;
  }
  if (path.startsWith('chests/')) return `The ${idWords(id).toLowerCase()} chest holds`;
  return `${idWords(id)} gives`;
}

/** A loot table in a sentence ("A zombie drops 0 to 2 Rotten flesh."). */
export function dropSentence(
  id: string,
  table: Json | undefined,
  lang: ReadonlyMap<string, string> = new Map(),
): string {
  const start = tableSubjectWords(id, lang);
  const pools = isObject(table) && Array.isArray(table.pools) ? table.pools : [];
  const words: string[] = [];
  for (const pool of pools) {
    if (!isObject(pool) || !Array.isArray(pool.entries)) continue;
    const entries = pool.entries.flatMap((entry) => entryWords(entry, lang) ?? []);
    if (entries.length > 0)
      words.push(
        listWords(entries.slice(0, 4), 'or') +
          (entries.length > 4 ? ` or ${entries.length - 4} more` : ''),
      );
  }
  if (words.length === 0) return `${start} nothing.`;
  const shown = words.slice(0, 3);
  return `${start} ${listWords(shown)}${words.length > 3 ? `, and more` : ''}.`;
}

// The model ---------------------------------------------------------------------------------------

/** The mod's own namespaces: those with more than shared lists and words, or with files. */
function ownNamespaces(project: Project): Set<string> {
  const own = new Set<string>();
  for (const namespace of project.namespaces) {
    if (namespace.name === MINECRAFT) continue;
    const hasOwn =
      namespace.elements.some((element) => !isShared(element.kind)) ||
      namespace.assets.some((asset) => !asset.path.startsWith(KEPT_PREFIX));
    if (hasOwn) own.add(namespace.name);
  }
  // A mod of nothing but lists: its first namespace is its own.
  if (own.size === 0) {
    const first = project.namespaces.find((namespace) => namespace.name !== MINECRAFT);
    if (first !== undefined) own.add(first.name);
  }
  return own;
}

/** The element a generated element opens: the one that made it. */
function originFinder(
  input: WhatsInModInput,
): (element: Element) => { ref: ElementRef; madeBy: boolean } {
  const saved = new Set<string>();
  if (input.saved !== undefined) {
    for (const namespace of input.saved.namespaces) {
      for (const element of namespace.elements) saved.add(`${element.kind} ${element.id}`);
    }
  }
  const origins = new Map<string, ElementRef>();
  const kinds = new Map<string, string>();
  if (input.saved !== undefined) {
    for (const namespace of input.saved.namespaces) {
      for (const element of namespace.elements) {
        if (!kinds.has(element.id)) kinds.set(element.id, element.kind);
      }
    }
  }
  for (const [key, origin] of input.origins ?? []) {
    const at = key.indexOf('#');
    const element = at < 0 ? key : key.slice(0, at);
    if (origins.has(element)) continue;
    const kind = origin.elementKind ?? kinds.get(origin.elementId);
    if (kind !== undefined) origins.set(element, { id: origin.elementId, kind });
  }
  return (element) => {
    const own = { id: element.id, kind: element.kind };
    if (input.saved === undefined || saved.has(`${element.kind} ${element.id}`)) {
      return { ref: own, madeBy: false };
    }
    const origin = origins.get(`${element.kind} ${element.id}`) ?? origins.get(element.id);
    return origin === undefined ? { ref: own, madeBy: false } : { ref: origin, madeBy: true };
  };
}

/** The words of how a change changes Minecraft's. */
export function howWords(how: MinecraftHow | undefined): string {
  switch (how) {
    case 'adds-to':
      return 'Adds to Minecraft’s list.';
    case 'by-key':
      return 'Changes some of Minecraft’s lines.';
    case 'replaces':
      return 'Used in place of Minecraft’s.';
    default:
      return 'A file in Minecraft’s own folder that Minecraft does not have.';
  }
}

/** The words of a picture's path (`textures/block/ruby_ore.png` is "Ruby ore"). */
function fileWords(path: string): string {
  const name = path.slice(path.lastIndexOf('/') + 1).replace(/\.[^.]+$/, '');
  return wordsOfId(name);
}

/** The reason a kept file is kept, from its pack path (B1242's words). */
function keptWords(packPath: string, isMod: boolean): string {
  const parts = packPath.split('/');
  if (parts.length === 1) {
    return isRootNotice(packPath) ? keptReason('root-file').words : keptReason('not-read').words;
  }
  if ((parts[0] === 'assets' || parts[0] === 'data') && parts.length >= 3) {
    const folder = parts.length > 3 ? (parts[2] ?? '') : '';
    return keptReasonOfFolder(parts[1] ?? '', folder, parts[parts.length - 1] ?? '', isMod).words;
  }
  return keptReason('not-read').words;
}

/** Words for a Bedrock file kept as it is (`kept/bedrock/<pack>/<path>`, ADR 0160 D4). */
export const KEPT_BEDROCK_WORDS = 'A Bedrock file: it goes into your add-on exactly as it is.';

/** Words for a kept file MSM could make an element of (D6, or a template read when opened). */
export const KEPT_EDITABLE_WORDS =
  'Kept as it was brought in: MCSuperMods thinks something in it is wrong, or reads it only when you make it editable.';

/** The model of **What this mod does** for a project. */
export function whatsInModModel(input: WhatsInModInput): WhatsInModModel {
  const { project } = input;
  const lang = languageOf(project);
  const own = ownNamespaces(project);
  const assets = assetSets(project);
  const models = new Map<string, Json>();
  for (const namespace of project.namespaces) {
    for (const element of namespace.elements) {
      if (element.kind === MODEL) models.set(element.id, element.data);
    }
  }
  const pictureOf = pictureFinder(models, assets);
  const originOf = originFinder(input);
  const sources = sourceRecordsOf(project.settings);
  const isMod = sources.some((record) => record.kind.endsWith('-mod'));
  const records = new Map<string, MinecraftChangeRecord>();
  for (const record of input.minecraftChanges ?? []) {
    if (record.element !== undefined) {
      records.set(`${record.kind ?? ''} ${record.element}`, record);
      if (!records.has(` ${record.element}`)) records.set(` ${record.element}`, record);
    } else if (record.asset !== undefined) records.set(`asset ${record.asset}`, record);
  }
  const recordOf = (element: Element): MinecraftChangeRecord | undefined =>
    records.get(`${element.kind} ${element.id}`) ?? records.get(` ${element.id}`);

  const lineOf = (element: Element, extra: Partial<ModLine> = {}): ModLine => {
    const { ref, madeBy } = originOf(element);
    return {
      key: `${element.kind} ${element.id}`,
      name: nameOf(element, lang),
      what: capital(kindWordsOf(element.kind)),
      open: [ref],
      ...(madeBy ? { madeBy: ref.id } : {}),
      ...extra,
    };
  };

  // Adds: things keyed by id within a group, so a block state and an item look of one name meet.
  const addsGroups = new Map<
    string,
    { label: string; things: Map<string, Element[]>; what: string }
  >();
  const changesMinecraft: ModLine[] = [];
  const otherMods = new Map<string, ModLine[]>();
  const recipes: ModLine[] = [];
  const drops: ModLine[] = [];
  const worldgen = new Map<string, ModLine[]>();
  const biomes: ElementRef[] = [];
  const minecraftBiomes: ElementRef[] = [];
  const sounds: ModLine[] = [];
  const words: ModLine[] = [];
  let size = 0;

  for (const namespace of project.namespaces) {
    const name = namespace.name;
    for (const element of namespace.elements) {
      size += 1;
      const kind = element.kind;
      if (name === MINECRAFT) {
        const change = recordOf(element);
        const note = changeNoteOf(kind);
        changesMinecraft.push(
          lineOf(element, {
            sentence: howWords(change?.how),
            ...(note === undefined ? {} : { note }),
            ...(change === undefined ? {} : { change }),
          }),
        );
        if (kind === BIOME) minecraftBiomes.push({ id: element.id, kind });
        continue;
      }
      if (!own.has(name)) {
        const note = changeNoteOf(kind);
        const list = otherMods.get(name) ?? [];
        list.push(lineOf(element, note === undefined ? {} : { note }));
        otherMods.set(name, list);
        continue;
      }
      if (kind === RECIPE) {
        recipes.push(lineOf(element, { sentence: recipeSentence(element.data, lang) }));
        continue;
      }
      if (kind === LOOT) {
        drops.push(lineOf(element, { sentence: dropSentence(element.id, element.data, lang) }));
        continue;
      }
      if (kind === LOOT_ADDITION) {
        drops.push(lineOf(element, { sentence: 'Adds drops to tables that are already there.' }));
        continue;
      }
      if (kind === LANG) {
        const lines = isObject(element.data) ? Object.keys(element.data).length : 0;
        words.push(
          lineOf(element, {
            name: languageWords(pathOf(element.id)),
            what: 'Words',
            sentence: `${countWords(lines, 'line')} of words.`,
          }),
        );
        continue;
      }
      if (kind === SOUNDS) {
        if (isObject(element.data)) {
          for (const event of Object.keys(element.data)) {
            const id = `${name}:${event}`;
            sounds.push({
              ...lineOf(element, {
                name: capital(event.replace(/[._/]+/g, ' ').trim()),
                what: 'Sound',
              }),
              key: `sound ${element.id} ${event}`,
              soundEvent: id,
            });
          }
        }
        continue;
      }
      if (isWorldgenKind(kind)) {
        const label = kindHeading(kind);
        const list = worldgen.get(label) ?? [];
        list.push(lineOf(element));
        worldgen.set(label, list);
        if (kind === BIOME) biomes.push({ id: element.id, kind });
        // Biomes, structures and dimensions are things the mod adds, too.
        if (
          kind !== BIOME &&
          kind !== 'minecraft:worldgen/structure' &&
          kind !== 'minecraft:dimension'
        ) {
          continue;
        }
      }
      if (BEHIND.has(kind)) continue;
      const group = addsGroupOf(kind);
      const held = addsGroups.get(group.key) ?? {
        label: group.label,
        things: new Map(),
        what: group.what,
      };
      const list = held.things.get(element.id) ?? [];
      list.push(element);
      held.things.set(element.id, list);
      addsGroups.set(group.key, held);
    }
  }

  // An item look whose block has a block state is the block's: one thing, both opened.
  const blocks = addsGroups.get('blocks');
  const items = addsGroups.get('items');
  if (blocks !== undefined && items !== undefined) {
    for (const [id, list] of items.things) {
      const block = blocks.things.get(id);
      if (block !== undefined && list.every((element) => element.kind === ITEM_LOOK)) {
        block.push(...list);
        items.things.delete(id);
      }
    }
    if (items.things.size === 0) addsGroups.delete('items');
  }

  const order = (key: string): number => {
    const index = ['blocks', 'items', 'mobs'].indexOf(key);
    return index < 0 ? 3 : index;
  };
  let addsCount = 0;
  const adds: ModGroup[] = [...addsGroups]
    .sort((a, b) => order(a[0]) - order(b[0]) || a[1].label.localeCompare(b[1].label))
    .map(([key, group]) => {
      const lines = [...group.things.values()].map((list): ModLine => {
        // The thing of the mod's own kind first (an MSM block before its files), then by kind.
        const sorted = [...list].sort(
          (a, b) =>
            Number(a.kind.startsWith('minecraft:')) - Number(b.kind.startsWith('minecraft:')) ||
            (a.kind === BLOCK_STATE
              ? -1
              : b.kind === BLOCK_STATE
                ? 1
                : a.kind.localeCompare(b.kind)),
        );
        const main = sorted[0] as Element;
        const line = lineOf(main, { what: group.what });
        const picture = pictureOf(sorted);
        const open = [...line.open];
        for (const other of sorted.slice(1)) open.push(originOf(other).ref);
        return {
          ...line,
          key: `adds ${main.kind} ${main.id}`,
          open,
          ...(picture === undefined ? {} : { picture }),
        };
      });
      lines.sort((a, b) => a.name.localeCompare(b.name));
      addsCount += lines.length;
      return { key, label: group.label, lines };
    });

  // The assets: pictures, sound files, kept files and Minecraft's own.
  const pictures: ModLine[] = [];
  const kept: ModLine[] = [];
  let soundFiles = 0;
  for (const namespace of project.namespaces) {
    for (const asset of namespace.assets) {
      size += 1;
      const ref = { namespace: namespace.name, path: asset.path };
      if (asset.path.startsWith(KEPT_PREFIX)) {
        const rest = asset.path.slice(KEPT_PREFIX.length);
        const slash = rest.indexOf('/');
        const layer = rest.slice(0, slash);
        const packPath = rest.slice(slash + 1);
        const editable =
          slash > 0 &&
          (layer === 'datapack' || layer === 'resourcepack') &&
          input.editable?.(packPath, layer) === true;
        kept.push({
          key: `kept ${namespace.name} ${asset.path}`,
          name: packPath.slice(packPath.lastIndexOf('/') + 1),
          what: 'Kept file',
          open: [],
          asset: ref,
          sentence: editable
            ? KEPT_EDITABLE_WORDS
            : layer === 'bedrock'
              ? KEPT_BEDROCK_WORDS
              : keptWords(packPath, isMod),
          ...(editable ? { editable } : {}),
        });
        continue;
      }
      if (namespace.name === MINECRAFT) {
        const change = records.get(`asset ${asset.path}`);
        if (asset.path.endsWith('.mcmeta') && change === undefined) continue;
        changesMinecraft.push({
          key: `asset minecraft ${asset.path}`,
          name: fileWords(asset.path),
          what: asset.path.endsWith('.png')
            ? 'Picture'
            : asset.path.endsWith('.ogg')
              ? 'Sound'
              : 'File',
          open: [],
          asset: ref,
          ...(asset.path.endsWith('.png') ? { picture: `assets/${MINECRAFT}/${asset.path}` } : {}),
          sentence: howWords(change?.how),
          ...(change === undefined ? {} : { change }),
        });
        continue;
      }
      if (asset.path.endsWith('.ogg')) {
        soundFiles += 1;
        continue;
      }
      if (asset.path.startsWith('textures/') && asset.path.endsWith('.png')) {
        pictures.push({
          key: `picture ${namespace.name} ${asset.path}`,
          name: fileWords(asset.path),
          what: 'Picture',
          open: [],
          asset: ref,
          picture: `assets/${namespace.name}/${asset.path}`,
        });
      }
    }
  }

  const byName = (a: ModLine, b: ModLine): number => a.name.localeCompare(b.name);
  const worldgenGroups = [...worldgen]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([label, lines]) => ({ key: label, label, lines: lines.sort(byName) }));
  const other = [...otherMods]
    .sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))
    .map(([namespace, lines]) => ({
      key: namespace,
      label: `The mod “${namespace}”`,
      lines: lines.sort(byName),
    }));

  const summaryParts: string[] = [];
  if (addsCount > 0) summaryParts.push(`adds ${countWords(addsCount, 'thing')}`);
  if (recipes.length > 0) summaryParts.push(`has ${countWords(recipes.length, 'recipe')}`);
  if (changesMinecraft.length > 0) {
    summaryParts.push(`changes ${countWords(changesMinecraft.length, 'file')} of Minecraft’s`);
  }
  if (other.length > 0)
    summaryParts.push(`changes things of ${countWords(other.length, 'other mod')}`);
  if (kept.length > 0)
    summaryParts.push(
      `keeps ${countWords(kept.length, 'file')} as ${kept.length === 1 ? 'it is' : 'they are'}`,
    );
  const summary =
    summaryParts.length === 0 ? 'Nothing in it yet.' : `It ${listWords(summaryParts)}.`;

  return {
    name: project.name,
    summary,
    size,
    adds,
    addsCount,
    changesMinecraft: changesMinecraft.sort(byName),
    minecraftListed: input.minecraftListed === true,
    otherMods: other,
    recipes: recipes.sort(byName),
    drops: drops.sort(byName),
    worldgen: worldgenGroups,
    biomes: [...biomes, ...minecraftBiomes],
    pictures: pictures.sort(byName),
    sounds: sounds.sort(byName),
    soundFiles,
    words: words.sort(byName),
    kept: kept.sort(byName),
    sources,
  };
}
