/**
 * What a recipe's picture needs to know beyond its grid (B1228b): how a recipe type is laid out,
 * the parts of a type MSM draws by its fields, the sentence for a special recipe and the cooking
 * time and experience in words. Which types exist is the target's (its `recipe_serializer`
 * registry, `RecipeLiveView`); the rules here are by the shape of a type's name and data, so a
 * type a new version adds draws by its fields without a line here.
 *
 * @packageDocumentation
 */

import type { Json } from '@msm/core';

type JsonObject = { [key: string]: Json };

const isObject = (value: Json | undefined): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** How a recipe is drawn. */
export type RecipeLayoutName =
  | 'shaped'
  | 'shapeless'
  | 'smithing'
  | 'single'
  | 'fields'
  | 'special';

/** A type without `minecraft:` (`crafting_shaped`), or `''` for none. */
export function bareRecipeType(type: Json | undefined): string {
  if (typeof type !== 'string') return '';
  return type.startsWith('minecraft:') ? type.slice('minecraft:'.length) : type;
}

/** A special crafting type: one the game makes in its own code (`crafting_special_*`). */
export function isSpecialRecipeType(type: Json | undefined): boolean {
  return bareRecipeType(type).startsWith('crafting_special_');
}

/**
 * The layout of a recipe: the crafting grid for shaped and shapeless ones, the three smithing
 * slots, one input for a type with one `ingredient` (the cooking types, the stonecutter), the
 * sentence for a special one, and every ingredient field in turn for any other type.
 */
export function recipeLayoutName(recipe: Json | undefined): RecipeLayoutName {
  const data = isObject(recipe) ? recipe : {};
  const type = bareRecipeType(data.type);
  if (type === 'crafting_shaped') return 'shaped';
  if (type === 'crafting_shapeless') return 'shapeless';
  if (isSpecialRecipeType(type)) return 'special';
  if (type.startsWith('smithing')) return 'smithing';
  if (Object.hasOwn(data, 'ingredient') && ingredientFields(data).length <= 1) return 'single';
  return 'fields';
}

/**
 * Fields that never hold something put into the recipe though they may be ids or lists of them
 * (numbers, flags and objects are never taken for one).
 */
const NOT_INGREDIENTS: ReadonlySet<string> = new Set([
  'type',
  'group',
  'category',
  'result',
  'output',
  'pattern',
  'ingredients',
]);

/** Whether a value reads as an ingredient: an id, a `#tag`, or a list of ids. */
function looksLikeIngredient(value: Json): boolean {
  if (typeof value === 'string') return value.trim() !== '';
  if (Array.isArray(value)) return value.length > 0 && value.every((v) => typeof v === 'string');
  return false;
}

/** One part of a recipe drawn as a slot: its field and the field's name in words. */
export interface RecipeField {
  readonly key: string;
  readonly label: string;
  readonly value: Json;
}

/** `material_count` to `Material count`. */
export function fieldWords(key: string): string {
  const words = key.replaceAll('_', ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** The fields of a recipe that hold things put in, in the order written. */
export function ingredientFields(recipe: Json | undefined): RecipeField[] {
  if (!isObject(recipe)) return [];
  const out: RecipeField[] = [];
  for (const [key, value] of Object.entries(recipe)) {
    if (NOT_INGREDIENTS.has(key) || !looksLikeIngredient(value)) continue;
    out.push({ key, label: fieldWords(key), value });
  }
  return out;
}

/** What a recipe makes: its `result` (or `output`) as an id and a count. */
export function recipeResult(recipe: Json | undefined): { id: string | undefined; count: number } {
  const data = isObject(recipe) ? recipe : {};
  const result = data.result ?? data.output;
  const topCount = typeof data.count === 'number' ? data.count : 1;
  if (typeof result === 'string') return { id: result, count: topCount };
  if (isObject(result)) {
    const id =
      typeof result.id === 'string'
        ? result.id
        : typeof result.item === 'string'
          ? result.item
          : undefined;
    const count = typeof result.count === 'number' ? result.count : topCount;
    return { id, count };
  }
  return { id: undefined, count: 1 };
}

/** The sentence for a special recipe (shown in place of a grid). */
export const SPECIAL_RECIPE_WORDS =
  'Minecraft works this recipe out in its own code, so it has no grid: this file turns it on and says which things count.';

/** The station a recipe is made at, in words. */
const STATIONS: Readonly<Record<string, string>> = {
  smelting: 'Furnace',
  blasting: 'Blast furnace',
  smoking: 'Smoker',
  campfire_cooking: 'Campfire',
  stonecutting: 'Stonecutter',
  brewing: 'Brewing stand',
};

/** The station of a recipe type ("Crafting table", "Furnace"), in words. */
export function stationWords(type: Json | undefined): string {
  const bare = bareRecipeType(type);
  if (bare === '') return 'Recipe';
  if (bare.startsWith('crafting')) return 'Crafting table';
  if (bare.startsWith('smithing')) return 'Smithing table';
  return STATIONS[bare] ?? fieldWords(bare);
}

/** Seconds from game ticks, as words ("10 seconds", "1.5 seconds"). */
export function tickWords(ticks: number): string {
  const seconds = Math.round(ticks * 5) / 100;
  return seconds === 1 ? '1 second' : `${seconds} seconds`;
}

/**
 * The cooking line of a recipe with `cookingtime` or `experience`, or of one of `cookingTypes`
 * (the target's cooking types, `TargetFacts.blocks.machineRecipeTypes`), or `null` for any other: how
 * long it takes and the experience it gives, in words.
 */
export function cookingWords(
  recipe: Json | undefined,
  station: string,
  cookingTypes: readonly string[] = [],
): string | null {
  if (!isObject(recipe)) return null;
  const time = recipe.cookingtime;
  const experience = recipe.experience;
  const hasTime = typeof time === 'number';
  const hasExperience = typeof experience === 'number';
  if (
    !hasTime &&
    !hasExperience &&
    !cookingTypes.some((type) => bareRecipeType(type) === bareRecipeType(recipe.type))
  )
    return null;
  const where = station.toLowerCase();
  const takes = hasTime
    ? `Takes ${tickWords(time)} (${time} ticks) in the ${where}`
    : `Takes the ${where}’s usual time`;
  const gives =
    hasExperience && experience > 0
      ? `gives ${experience} experience when taken out`
      : 'gives no experience';
  return `${takes} and ${gives}.`;
}

/**
 * Words made from an id, as the thing pickers make them: the last part of its path in sentence
 * case (`minecraft:gold_nugget` to "Gold nugget"); a `#tag` reads "Any …" for an `is_` tag and
 * "… (a group)" for any other, as the Recipe Studio's words do.
 */
export function idWords(id: string): string {
  const trimmed = id.trim();
  if (trimmed.startsWith('#')) {
    const words = idWords(trimmed.slice(1));
    return /^Is /.test(words) ? `Any ${words.slice(3).toLowerCase()}` : `${words} (a group)`;
  }
  const path = trimmed.slice(trimmed.indexOf(':') + 1);
  const last =
    path
      .split(/[/.]/)
      .filter((part) => part.length > 0)
      .pop() ?? path;
  const words = last.replaceAll('_', ' ').trim();
  return words === '' ? trimmed : words.charAt(0).toUpperCase() + words.slice(1);
}
