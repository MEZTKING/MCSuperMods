/**
 * Furnaces, smokers, blast furnaces and the project's machines over time (B1165, ADR 0147 D3 and
 * A7), as B1156 measured them on both targets (`cook.json`):
 *
 * - the tick after items are put in, a cooker with something it can cook and a fuel lights,
 *   taking one fuel; it stays lit for the fuel's burn time (`PreviewFacts.fuel`: coal 1,600
 *   ticks, planks 300; a smoker and a blast furnace burn it twice as fast, so the same coal
 *   cooks 8 items in either), even with nothing left to cook, and a lava bucket leaves its bucket;
 * - an item is done after its recipe's `cookingtime` lit ticks in a furnace, and after half of it
 *   in a smoker or a blast furnace (their files say 200 on both targets, the game cooks in 100),
 *   the first in the tick the progress reaches it: 8 raw iron and one coal give an ingot every
 *   200 ticks and go out at tick 1,601;
 * - a cooker never lights for an input it has no recipe for (beef in a blast furnace), and keeps
 *   its fuel;
 * - a machine (ADR 0075) runs the types it lists (its own id by default) at `speed` times the
 *   progress a tick, a recipe of its own type taking its `time` or the machine's `default_time`
 *   (200), `count` of the input for each result; `power` `redstone` works while powered and
 *   `always` always, without fuel.
 *
 * About right: an unlit cooker's progress falls by two a tick (not measured); a machine with more
 * than one input or output slot (ADR 0142 D3) is said, not run.
 *
 * The state lives in the block's data beside its `Items`, under the game's 1.21 names
 * (`lit_time_remaining`, `lit_total_time`, `cooking_time_spent`, `cooking_total_time`; verify at
 * implementation), so it stays with the block as the items do.
 */
import type { Json, JsonObject } from '@msm/plugin-api';
import type { ItemStack } from '../events/actions.js';
import { type ItemTagMembers, ingredientTakes, withNamespace } from './ingredients.js';
import type { CookingRecipe, RecipeBook, RecipeEntry } from './recipes.js';
import { stackOf } from './recipes.js';

/** How a block cooks. */
export interface Cooker {
  /** The block id. */
  readonly block: string;
  /** The recipe types it runs, in order. */
  readonly types: readonly string[];
  /** Progress a lit tick. */
  readonly speed: number;
  readonly power: 'fuel' | 'redstone' | 'always';
  /** Ticks of a recipe without its own time. */
  readonly defaultTime: number;
  /** How many times faster than a furnace it burns its fuel (2 for a smoker or a blast furnace). */
  readonly burnRate: number;
  /** A project machine (its events and words). */
  readonly machine: boolean;
  /** Why it is not run, for a machine the preview does not run. */
  readonly said?: string;
}

/** The three vanilla cookers and the recipe type each runs. */
const VANILLA_COOKERS: Readonly<Record<string, string>> = {
  'minecraft:furnace': 'minecraft:smelting',
  'minecraft:blast_furnace': 'minecraft:blasting',
  'minecraft:smoker': 'minecraft:smoking',
};

/** The vanilla cooker a block is, or `undefined`. */
export function vanillaCooker(block: string): Cooker | undefined {
  const type = VANILLA_COOKERS[block];
  if (type === undefined) return undefined;
  // A smoker and a blast furnace work twice as fast as a furnace and burn their fuel twice as
  // fast: their recipe files say 200 ticks, B1156 measured 100 on both targets.
  const fast = block === 'minecraft:furnace' ? 1 : 2;
  return {
    block,
    types: [type],
    speed: fast,
    power: 'fuel',
    defaultTime: 200,
    burnRate: fast,
    machine: false,
  };
}

const isRecord = (value: Json | undefined): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** A project machine's cooker from its `msm:machine` component. */
export function machineCooker(block: string, machine: JsonObject): Cooker {
  const types = Array.isArray(machine.recipe_types)
    ? machine.recipe_types
        .filter((type): type is string => typeof type === 'string')
        .map(withNamespace)
    : [];
  const power = machine.power === 'redstone' || machine.power === 'always' ? machine.power : 'fuel';
  const speed =
    typeof machine.speed === 'number' && machine.speed > 0 ? Math.min(10, machine.speed) : 1;
  const defaultTime =
    typeof machine.default_time === 'number' && machine.default_time >= 1
      ? Math.floor(machine.default_time)
      : 200;
  const slots = isRecord(machine.slots) ? machine.slots : {};
  const many =
    (typeof slots.inputs === 'number' && slots.inputs > 1) ||
    (typeof slots.outputs === 'number' && slots.outputs > 1);
  return {
    block,
    types: types.length > 0 ? types : [block],
    speed,
    power,
    defaultTime,
    burnRate: 1,
    machine: true,
    ...(many ? { said: 'a machine with several input or output slots' } : {}),
  };
}

/** A cooker's slots and counters. */
export interface CookState {
  readonly input: ItemStack | null;
  readonly fuel: ItemStack | null;
  readonly output: ItemStack | null;
  /** Lit ticks left, and the burn time of the fuel that lit it. */
  readonly burn: number;
  readonly burnTotal: number;
  /** Progress towards the current item, and the progress it needs. */
  readonly progress: number;
  readonly total: number;
}

/** What a cooker needs to tick. */
export interface CookContext {
  readonly book: RecipeBook;
  readonly members: ItemTagMembers;
  /** A fuel's burn ticks and what it leaves, or `undefined` for no fuel. */
  fuelOf(item: string): { readonly ticks: number; readonly remainder?: string } | undefined;
  /** The most of an item a slot holds. */
  maxStack(item: string): number;
  /** Whether the block is powered by redstone (for `power` `redstone`). */
  readonly powered: boolean;
}

/** One tick's outcome. */
export interface CookStep {
  readonly state: CookState;
  readonly lit: boolean;
  /** Set in the tick a recipe began (a machine's `on_start`). */
  readonly started: boolean;
  /** The stack made this tick, if any (a machine's `on_finish`). */
  readonly made: ItemStack | null;
}

const sameKind = (a: ItemStack, b: ItemStack): boolean =>
  a.id === b.id && JSON.stringify(a.components ?? {}) === JSON.stringify(b.components ?? {});

/** The first recipe of the cooker's types that takes the input, project first. */
export function cookingRecipeFor(
  cooker: Cooker,
  input: ItemStack,
  book: RecipeBook,
  members: ItemTagMembers,
): { entry: RecipeEntry; recipe: CookingRecipe } | undefined {
  for (const type of cooker.types) {
    for (const entry of book.cooking.get(type) ?? []) {
      const recipe = entry.recipe;
      if (recipe?.kind !== 'cooking') continue;
      if (ingredientTakes(recipe.ingredient, input, members)) return { entry, recipe };
    }
  }
  return undefined;
}

/** One tick of a cooker (see the module comment). */
export function cookTick(cooker: Cooker, state: CookState, ctx: CookContext): CookStep {
  let { input, fuel, output, burn, burnTotal, progress, total } = state;
  if (burn > 0) burn -= 1;
  const found = input === null ? undefined : cookingRecipeFor(cooker, input, ctx.book, ctx.members);
  const result = found === undefined ? undefined : stackOf(found.recipe.result);
  const fits =
    result !== undefined &&
    (output === null ||
      (sameKind(output, result) && output.count + result.count <= ctx.maxStack(output.id)));
  const canCook =
    found !== undefined && input !== null && input.count >= found.recipe.count && fits;
  let lit: boolean;
  if (cooker.power === 'fuel') {
    if (burn === 0 && canCook && fuel !== null) {
      const facts = ctx.fuelOf(fuel.id);
      const ticks = facts === undefined ? 0 : Math.floor(facts.ticks / cooker.burnRate);
      if (facts !== undefined && ticks > 0) {
        burn = ticks;
        burnTotal = ticks;
        fuel =
          fuel.count > 1
            ? { ...fuel, count: fuel.count - 1 }
            : facts.remainder === undefined
              ? null
              : { id: facts.remainder, count: 1 };
      }
    }
    lit = burn > 0;
  } else {
    lit = canCook && (cooker.power === 'always' || ctx.powered);
  }
  let started = false;
  let made: ItemStack | null = null;
  if (lit && canCook && found !== undefined && result !== undefined && input !== null) {
    total = found.recipe.time ?? cooker.defaultTime;
    if (progress === 0) started = true;
    progress += cooker.speed;
    if (progress >= total) {
      progress = 0;
      made = result;
      output = output === null ? result : { ...output, count: output.count + result.count };
      const left = input.count - found.recipe.count;
      input = left > 0 ? { ...input, count: left } : null;
    }
  } else if (!canCook) {
    progress = 0;
  } else if (progress > 0) {
    progress = Math.max(0, progress - 2);
  }
  return {
    state: { input, fuel, output, burn, burnTotal, progress, total },
    lit,
    started,
    made,
  };
}

/** The data keys a cooker's counters are kept under. */
export const COOK_KEYS = Object.freeze({
  burn: 'lit_time_remaining',
  burnTotal: 'lit_total_time',
  progress: 'cooking_time_spent',
  total: 'cooking_total_time',
});

/** A number kept in a block's data, or 0. */
export const dataNumber = (data: JsonObject | undefined, key: string): number => {
  const value = data?.[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
};
