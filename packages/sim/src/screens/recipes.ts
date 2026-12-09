/**
 * The recipes Try it's working screens run (B1165, ADR 0147 D3 and A7): the project's recipe
 * files (`data/<ns>/recipe/**.json` of the lowered project) and vanilla's, read once per target
 * from the user's own jar through `minecraft:dataFiles` (never bundled) and handed in by the view.
 *
 * - Crafting runs `crafting_shaped`, `crafting_shapeless`, `crafting_transmute`, `crafting_dye`
 *   and `crafting_imbue`, each from the fields its file holds; a field the reader does not know
 *   makes that one recipe said by name. **Project recipes are matched before vanilla's**, as B1156
 *   saw (2 by 2 stone gave the sample mod's `ruby_bricks`, not stone bricks; the reason is not
 *   observable, ADR 0147 A7 and A20).
 * - Furnaces run `smelting`, smokers `smoking`, blast furnaces `blasting`, each by its recipe's
 *   `cookingtime`; a project machine (ADR 0075) runs the types it lists (its own id by default)
 *   at its own times.
 * - `crafting_special_*` and `crafting_decorated_pot` are made in the game's own code and are said;
 *   `stonecutting`, `smithing_*`, `campfire_cooking` and `brewing` have no working screen in this
 *   batch and are said with their block.
 */
import type { Json, JsonObject } from '@msm/plugin-api';
import { readJsonFile } from '../blocks/catalogue.js';
import type { ItemStack } from '../events/actions.js';
import type { SimFiles } from '../types.js';
import { type Ingredient, readIngredient, withNamespace } from './ingredients.js';

/** A recipe's result: an item, a count and its components. */
export interface RecipeResult {
  /** The item; absent for a transmute recipe that keeps the input's item. */
  readonly id?: string;
  readonly count: number;
  readonly components?: JsonObject;
}

/** A shaped recipe: a pattern of ingredients, matched anywhere in the grid and mirrored. */
export interface ShapedRecipe {
  readonly kind: 'shaped';
  readonly width: number;
  readonly height: number;
  /** Row by row; `null` for a space. */
  readonly cells: readonly (Ingredient | null)[];
  readonly result: RecipeResult;
}

/** A shapeless recipe: its ingredients in any order and place. */
export interface ShapelessRecipe {
  readonly kind: 'shapeless';
  readonly ingredients: readonly Ingredient[];
  readonly result: RecipeResult;
}

/** One input and some of one material; the result keeps the input's components. */
export interface TransmuteRecipe {
  readonly kind: 'transmute';
  readonly input: Ingredient;
  readonly material: Ingredient;
  readonly materialMin: number;
  readonly materialMax: number;
  /** Whether the result gains one for each material (map cloning). */
  readonly addMaterialCount: boolean;
  readonly result: RecipeResult;
}

/** A dyeable item and one or more dyes: the item coloured by the dyes. */
export interface DyeRecipe {
  readonly kind: 'dye';
  readonly target: Ingredient;
  readonly dye: Ingredient;
  readonly result: RecipeResult;
}

/** A source in the middle of a 3 by 3 grid and its material around it (tipped arrows). */
export interface ImbueRecipe {
  readonly kind: 'imbue';
  readonly source: Ingredient;
  readonly material: Ingredient;
  readonly result: RecipeResult;
}

/** A crafting table recipe the preview runs. */
export type CraftingRecipe =
  | ShapedRecipe
  | ShapelessRecipe
  | TransmuteRecipe
  | DyeRecipe
  | ImbueRecipe;

/** A furnace's or a machine's recipe: one ingredient (some of it) to a result over time. */
export interface CookingRecipe {
  readonly kind: 'cooking';
  readonly ingredient: Ingredient;
  /** How many of the ingredient one result takes (a machine's `count`; 1 for vanilla's). */
  readonly count: number;
  readonly result: RecipeResult;
  /** Ticks at speed 1: `cookingtime`, a machine recipe's `time`, or absent (the machine's default). */
  readonly time?: number;
}

/** One recipe file as the preview reads it. */
export interface RecipeEntry {
  readonly id: string;
  /** The recipe type (`minecraft:crafting_shaped`, a machine's id). */
  readonly type: string;
  readonly origin: 'project' | 'vanilla';
  /** What runs; absent for a recipe that is said. */
  readonly recipe?: CraftingRecipe | CookingRecipe;
  /** Why it is said instead of run, in words. */
  readonly said?: string;
  /** The item ids its fields name, for saying a special recipe that would match a grid. */
  readonly names?: readonly string[];
}

/** All the recipes of an area, project first. */
export interface RecipeBook {
  /** Crafting table recipes the preview runs, project first, then vanilla's, each by id. */
  readonly crafting: readonly RecipeEntry[];
  /** Crafting recipes made in the game's own code (said when a grid could be one). */
  readonly special: readonly RecipeEntry[];
  /** Cooking recipes by type (`minecraft:smelting`, a machine's id), project first. */
  readonly cooking: ReadonlyMap<string, readonly RecipeEntry[]>;
  /** Recipes said rather than run, by id, with why. */
  readonly said: ReadonlyMap<string, string>;
  /** How many vanilla recipe files were read (0 before they arrive). */
  readonly vanillaCount: number;
}

/** The crafting types the matcher runs. */
export const CRAFTING_TYPES: readonly string[] = Object.freeze([
  'minecraft:crafting_shaped',
  'minecraft:crafting_shapeless',
  'minecraft:crafting_transmute',
  'minecraft:crafting_dye',
  'minecraft:crafting_imbue',
]);

/** The vanilla cooking types of the three vanilla cookers. */
export const COOKING_TYPES: readonly string[] = Object.freeze([
  'minecraft:smelting',
  'minecraft:blasting',
  'minecraft:smoking',
]);

/** Said for a recipe made in the game's own code. */
export const SPECIAL_WORDS = "Made in Minecraft's own code: only in Minecraft";

/** The block each type without a working screen belongs to, for the words. */
const SAID_WITH_BLOCK: Readonly<Record<string, string>> = {
  'minecraft:stonecutting': 'the stonecutter',
  'minecraft:smithing_transform': 'the smithing table',
  'minecraft:smithing_trim': 'the smithing table',
  'minecraft:campfire_cooking': 'the campfire',
  'minecraft:brewing': 'the brewing stand',
};

/** The fields each run type may hold; any other makes the recipe said. */
const KNOWN_FIELDS: Readonly<Record<string, readonly string[]>> = {
  'minecraft:crafting_shaped': [
    'category',
    'group',
    'key',
    'pattern',
    'result',
    'show_notification',
  ],
  'minecraft:crafting_shapeless': ['category', 'group', 'ingredients', 'result'],
  'minecraft:crafting_transmute': [
    'category',
    'group',
    'input',
    'material',
    'material_count',
    'add_material_count_to_result',
    'result',
  ],
  'minecraft:crafting_dye': ['category', 'group', 'dye', 'target', 'result'],
  'minecraft:crafting_imbue': ['category', 'group', 'material', 'source', 'result'],
  cooking: ['category', 'group', 'cookingtime', 'experience', 'ingredient', 'result'],
  machine: ['ingredient', 'count', 'result', 'time', 'experience'],
};

const isRecord = (value: Json | undefined): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const RECIPE_PATH = /^data\/([a-z0-9_.-]+)\/recipe\/(.+)\.json$/;

/** A result as a file writes it: `{id, count?, components?}`, or an item id. */
export function readResult(json: Json | undefined, allowNoId = false): RecipeResult | undefined {
  if (typeof json === 'string' && json !== '') return { id: withNamespace(json), count: 1 };
  if (!isRecord(json)) return undefined;
  const count =
    typeof json.count === 'number' && Number.isInteger(json.count) && json.count > 0
      ? json.count
      : 1;
  const components = isRecord(json.components) ? { components: json.components } : {};
  if (typeof json.id === 'string' && json.id !== '') {
    return { id: withNamespace(json.id), count, ...components };
  }
  return allowNoId ? { count, ...components } : undefined;
}

/** The rows of a shaped pattern without their empty edges (the game shrinks a pattern too). */
function trimPattern(pattern: readonly string[]): string[] {
  let rows = [...pattern];
  while (rows.length > 0 && (rows[0] as string).trim() === '') rows = rows.slice(1);
  while (rows.length > 0 && (rows[rows.length - 1] as string).trim() === '')
    rows = rows.slice(0, -1);
  if (rows.length === 0) return rows;
  const width = Math.max(...rows.map((row) => row.length));
  rows = rows.map((row) => row.padEnd(width, ' '));
  let left = 0;
  while (left < width && rows.every((row) => row[left] === ' ')) left += 1;
  let right = width;
  while (right > left && rows.every((row) => row[right - 1] === ' ')) right -= 1;
  return rows.map((row) => row.slice(left, right));
}

function readShaped(json: JsonObject): ShapedRecipe | undefined {
  if (!Array.isArray(json.pattern) || !isRecord(json.key)) return undefined;
  if (!json.pattern.every((row) => typeof row === 'string')) return undefined;
  const rows = trimPattern(json.pattern as string[]);
  const result = readResult(json.result);
  if (rows.length === 0 || result === undefined) return undefined;
  const key = new Map<string, Ingredient>();
  for (const [symbol, value] of Object.entries(json.key)) {
    const ingredient = readIngredient(value);
    if (ingredient === undefined) return undefined;
    key.set(symbol, ingredient);
  }
  const cells: (Ingredient | null)[] = [];
  for (const row of rows) {
    for (const symbol of row) {
      if (symbol === ' ') cells.push(null);
      else {
        const ingredient = key.get(symbol);
        if (ingredient === undefined) return undefined;
        cells.push(ingredient);
      }
    }
  }
  return { kind: 'shaped', width: (rows[0] as string).length, height: rows.length, cells, result };
}

function readShapeless(json: JsonObject): ShapelessRecipe | undefined {
  if (!Array.isArray(json.ingredients) || json.ingredients.length === 0) return undefined;
  const ingredients: Ingredient[] = [];
  for (const value of json.ingredients) {
    const ingredient = readIngredient(value);
    if (ingredient === undefined) return undefined;
    ingredients.push(ingredient);
  }
  const result = readResult(json.result);
  return result === undefined ? undefined : { kind: 'shapeless', ingredients, result };
}

function readTransmute(json: JsonObject): TransmuteRecipe | undefined {
  const input = readIngredient(json.input);
  const material = readIngredient(json.material);
  const result = readResult(json.result, true);
  if (input === undefined || material === undefined || result === undefined) return undefined;
  let materialMin = 1;
  let materialMax = 1;
  const count = json.material_count;
  if (typeof count === 'number' && Number.isInteger(count) && count > 0) {
    materialMin = count;
    materialMax = count;
  } else if (isRecord(count)) {
    if (typeof count.min === 'number') materialMin = Math.max(1, Math.floor(count.min));
    if (typeof count.max === 'number') materialMax = Math.max(materialMin, Math.floor(count.max));
  } else if (count !== undefined) {
    return undefined;
  }
  return {
    kind: 'transmute',
    input,
    material,
    materialMin,
    materialMax,
    addMaterialCount: json.add_material_count_to_result === true,
    result,
  };
}

function readCooking(json: JsonObject, machine: boolean): CookingRecipe | undefined {
  const ingredient = readIngredient(json.ingredient);
  const result = readResult(json.result);
  if (ingredient === undefined || result === undefined) return undefined;
  const timeField = machine ? json.time : json.cookingtime;
  const time =
    typeof timeField === 'number' && timeField > 0
      ? { time: Math.floor(timeField) }
      : machine
        ? {}
        : { time: 200 };
  const count =
    machine && typeof json.count === 'number' && Number.isInteger(json.count) && json.count > 0
      ? json.count
      : 1;
  return { kind: 'cooking', ingredient, count, result, ...time };
}

/** The item ids a special recipe's fields name, for saying it when a grid could be one. */
function namesOf(json: JsonObject): string[] {
  const out: string[] = [];
  for (const [field, value] of Object.entries(json)) {
    if (field === 'type' || field === 'result') continue;
    const ingredient = readIngredient(value);
    if (ingredient !== undefined)
      out.push(...ingredient.items, ...ingredient.tags.map((t) => `#${t}`));
  }
  return out;
}

/**
 * Reads one recipe file. `machineTypes` are the project machines' own recipe types (their ids):
 * a file of one of them is a machine recipe.
 */
export function readRecipe(
  id: string,
  json: Json | undefined,
  origin: 'project' | 'vanilla',
  machineTypes: ReadonlySet<string>,
): RecipeEntry | undefined {
  if (!isRecord(json) || typeof json.type !== 'string') return undefined;
  const type = withNamespace(json.type);
  const base = { id, type, origin } as const;
  const unknownField = (known: readonly string[]): string | undefined =>
    Object.keys(json).find((field) => field !== 'type' && !known.includes(field));
  if (
    type.startsWith('minecraft:crafting_special_') ||
    type === 'minecraft:crafting_decorated_pot'
  ) {
    return { ...base, said: SPECIAL_WORDS, names: namesOf(json) };
  }
  const withBlock = SAID_WITH_BLOCK[type];
  if (withBlock !== undefined) {
    return { ...base, said: `made at ${withBlock}, which has no working screen in the preview` };
  }
  const isMachine = machineTypes.has(type);
  const kind = CRAFTING_TYPES.includes(type)
    ? type
    : COOKING_TYPES.includes(type)
      ? 'cooking'
      : isMachine
        ? 'machine'
        : undefined;
  if (kind === undefined) {
    return { ...base, said: `a recipe type the preview does not know (${type})` };
  }
  const unknown = unknownField(KNOWN_FIELDS[kind] ?? []);
  if (unknown !== undefined) {
    return { ...base, said: `it has a field the preview does not read ("${unknown}")` };
  }
  let recipe: CraftingRecipe | CookingRecipe | undefined;
  switch (kind) {
    case 'minecraft:crafting_shaped':
      recipe = readShaped(json);
      break;
    case 'minecraft:crafting_shapeless':
      recipe = readShapeless(json);
      break;
    case 'minecraft:crafting_transmute':
      recipe = readTransmute(json);
      break;
    case 'minecraft:crafting_dye': {
      const target = readIngredient(json.target);
      const dye = readIngredient(json.dye);
      const result = readResult(json.result);
      if (target !== undefined && dye !== undefined && result !== undefined) {
        recipe = { kind: 'dye', target, dye, result };
      }
      break;
    }
    case 'minecraft:crafting_imbue': {
      const source = readIngredient(json.source);
      const material = readIngredient(json.material);
      const result = readResult(json.result);
      if (source !== undefined && material !== undefined && result !== undefined) {
        recipe = { kind: 'imbue', source, material, result };
      }
      break;
    }
    default:
      recipe = readCooking(json, kind === 'machine');
  }
  if (recipe === undefined) {
    return {
      ...base,
      said: 'its ingredients or result are written in a form the preview does not read',
    };
  }
  return { ...base, recipe };
}

/** The project machines' own recipe types: each `msm:machine` block's id. */
export function machineTypesOf(files: SimFiles): Set<string> {
  const out = new Set<string>();
  for (const path of files.keys()) {
    const match = /^msm\/([a-z0-9_.-]+)\/block\/(.+)\.json$/.exec(path);
    if (match === null) continue;
    const definition = readJsonFile(files, path);
    const components =
      isRecord(definition) && isRecord(definition.components) ? definition.components : {};
    const machine = components['msm:machine'];
    if (!isRecord(machine)) continue;
    out.add(`${match[1]}:${match[2]}`);
    if (Array.isArray(machine.recipe_types)) {
      for (const type of machine.recipe_types)
        if (typeof type === 'string') out.add(withNamespace(type));
    }
  }
  for (const type of COOKING_TYPES) out.delete(type);
  out.delete('minecraft:campfire_cooking');
  return out;
}

/**
 * Builds the book from the project's lowered files and vanilla's recipe files (id to JSON, as
 * `VanillaDataReader.folder('recipe')` answers; `undefined` before they arrive).
 */
export function buildRecipeBook(
  files: SimFiles,
  vanilla?: Readonly<Record<string, Json>>,
): RecipeBook {
  const machineTypes = machineTypesOf(files);
  const project: RecipeEntry[] = [];
  for (const path of [...files.keys()].sort()) {
    const match = RECIPE_PATH.exec(path);
    if (match === null) continue;
    const entry = readRecipe(
      `${match[1]}:${match[2]}`,
      readJsonFile(files, path),
      'project',
      machineTypes,
    );
    if (entry !== undefined) project.push(entry);
  }
  const fromJar: RecipeEntry[] = [];
  const projectIds = new Set(project.map((entry) => entry.id));
  for (const id of Object.keys(vanilla ?? {}).sort()) {
    // A project file of the same id replaces vanilla's, as a data pack does.
    if (projectIds.has(withNamespace(id))) continue;
    const entry = readRecipe(withNamespace(id), vanilla?.[id], 'vanilla', machineTypes);
    if (entry !== undefined) fromJar.push(entry);
  }
  const all = [...project, ...fromJar];
  const crafting: RecipeEntry[] = [];
  const special: RecipeEntry[] = [];
  const cooking = new Map<string, RecipeEntry[]>();
  const said = new Map<string, string>();
  for (const entry of all) {
    if (entry.said !== undefined) said.set(entry.id, entry.said);
    if (entry.said === SPECIAL_WORDS) special.push(entry);
    const recipe = entry.recipe;
    if (recipe === undefined) continue;
    if (recipe.kind === 'cooking') {
      const list = cooking.get(entry.type) ?? [];
      list.push(entry);
      cooking.set(entry.type, list);
    } else {
      crafting.push(entry);
    }
  }
  return {
    crafting,
    special,
    cooking,
    said,
    vanillaCount: Object.keys(vanilla ?? {}).length,
  };
}

/**
 * A stack made from a result: its item (else `from`'s), its count plus `extra`, and its
 * components over `from`'s when `from` is given (a transmute keeps the input's components).
 */
export function stackOf(result: RecipeResult, from?: ItemStack, extra = 0): ItemStack {
  const id = result.id ?? from?.id ?? 'minecraft:air';
  const components = { ...(from?.components ?? {}), ...(result.components ?? {}) };
  return {
    id,
    count: result.count + extra,
    ...(Object.keys(components).length === 0 ? {} : { components }),
  };
}
