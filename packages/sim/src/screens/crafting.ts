/**
 * Crafting by recipes (B1165, ADR 0147 D3 and A7), as B1156 saw the game's lookup answer 32 grids
 * on both targets: a shaped recipe matches anywhere in the grid and mirrored, tags take mixed
 * items, a shapeless recipe takes its ingredients in any order and place, an extra item gives
 * nothing, and remainders come back (a bucket for each milk bucket, a glass bottle for each honey
 * bottle). The first recipe that matches wins, the project's before vanilla's.
 *
 * Approximations, said where the user sees them ("about right"): a dyed item's colour mixes the
 * dyes as the game's documented rule does; what an ingredient leaves behind is read from the
 * fuel facts (a lava bucket leaves a bucket) and a short rule of the preview's own (any other
 * bucket of something leaves a bucket; a honey bottle or dragon's breath a glass bottle), since
 * the facts hold no crafting remainders yet.
 */
import type { Json, JsonObject } from '@msm/plugin-api';
import type { ItemStack } from '../events/actions.js';
import { type Ingredient, type ItemTagMembers, ingredientTakes } from './ingredients.js';
import type {
  CraftingRecipe,
  DyeRecipe,
  ImbueRecipe,
  RecipeBook,
  RecipeEntry,
  ShapedRecipe,
  ShapelessRecipe,
  TransmuteRecipe,
} from './recipes.js';
import { stackOf } from './recipes.js';

/** A crafting grid: 2 by 2 or 3 by 3, row by row. */
export interface CraftGrid {
  readonly width: number;
  readonly height: number;
  readonly cells: readonly (ItemStack | null)[];
}

/** What crafting needs besides the recipes. */
export interface CraftContext {
  /** The members of an item tag. */
  readonly members: ItemTagMembers;
  /** A dye item's colour as `0xrrggbb`, or `undefined` for an item that is no known dye. */
  dyeColour(item: string): number | undefined;
  /** What an ingredient leaves in its slot, or `undefined` for nothing. */
  remainderOf(item: string): string | undefined;
}

/** A grid that matched: the recipe, the result and what each used slot leaves behind. */
export interface CraftMatch {
  readonly entry: RecipeEntry;
  readonly result: ItemStack;
  /** By grid slot: the item left behind, or `null`. */
  readonly remainders: readonly (ItemStack | null)[];
}

/** A grid's filled cells inside their bounding box. */
interface Trimmed {
  readonly width: number;
  readonly height: number;
  readonly cells: readonly (ItemStack | null)[];
  /** The grid slot of each trimmed cell. */
  readonly slots: readonly number[];
}

const filled = (stack: ItemStack | null | undefined): stack is ItemStack =>
  stack !== null && stack !== undefined && stack.count > 0;

function trim(grid: CraftGrid): Trimmed | undefined {
  let minX = grid.width;
  let minY = grid.height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < grid.height; y += 1) {
    for (let x = 0; x < grid.width; x += 1) {
      if (!filled(grid.cells[y * grid.width + x])) continue;
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
  }
  if (maxX < 0) return undefined;
  const cells: (ItemStack | null)[] = [];
  const slots: number[] = [];
  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      const slot = y * grid.width + x;
      const stack = grid.cells[slot];
      cells.push(filled(stack) ? stack : null);
      slots.push(slot);
    }
  }
  return { width: maxX - minX + 1, height: maxY - minY + 1, cells, slots };
}

function shapedMatches(recipe: ShapedRecipe, grid: Trimmed, members: ItemTagMembers): boolean {
  if (recipe.width !== grid.width || recipe.height !== grid.height) return false;
  for (const mirror of [false, true]) {
    let ok = true;
    for (let y = 0; y < grid.height && ok; y += 1) {
      for (let x = 0; x < grid.width && ok; x += 1) {
        const ingredient = recipe.cells[y * recipe.width + (mirror ? recipe.width - 1 - x : x)];
        const stack = grid.cells[y * grid.width + x] ?? null;
        if (ingredient === null || ingredient === undefined) ok = stack === null;
        else ok = stack !== null && ingredientTakes(ingredient, stack, members);
      }
    }
    if (ok) return true;
  }
  return false;
}

/** Whether every stack can take a different ingredient (a matching by augmenting paths). */
function allTaken(
  stacks: readonly ItemStack[],
  ingredients: readonly Ingredient[],
  members: ItemTagMembers,
): boolean {
  if (stacks.length !== ingredients.length) return false;
  const owner: (number | undefined)[] = new Array(ingredients.length).fill(undefined);
  const tryStack = (s: number, seen: boolean[]): boolean => {
    for (let i = 0; i < ingredients.length; i += 1) {
      if (seen[i] === true) continue;
      if (!ingredientTakes(ingredients[i] as Ingredient, stacks[s] as ItemStack, members)) continue;
      seen[i] = true;
      const held = owner[i];
      if (held === undefined || tryStack(held, seen)) {
        owner[i] = s;
        return true;
      }
    }
    return false;
  };
  for (let s = 0; s < stacks.length; s += 1) {
    if (!tryStack(s, new Array(ingredients.length).fill(false))) return false;
  }
  return true;
}

/** The colour of a `minecraft:dyed_color` component (a number, or `{rgb}`). */
function dyedColour(components: JsonObject | undefined): number | undefined {
  const value: Json | undefined = components?.['minecraft:dyed_color'];
  if (typeof value === 'number') return value;
  if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
    const rgb = value.rgb;
    if (typeof rgb === 'number') return rgb;
  }
  return undefined;
}

/**
 * Mixes colours as the game's documented dyeing rule does (about right): the average of each
 * channel, brightened so its strongest channel matches the average of each colour's strongest.
 */
export function mixColours(colours: readonly number[]): number {
  let r = 0;
  let g = 0;
  let b = 0;
  let strongest = 0;
  for (const colour of colours) {
    const cr = (colour >> 16) & 255;
    const cg = (colour >> 8) & 255;
    const cb = colour & 255;
    r += cr;
    g += cg;
    b += cb;
    strongest += Math.max(cr, cg, cb);
  }
  const n = colours.length;
  const ar = Math.floor(r / n);
  const ag = Math.floor(g / n);
  const ab = Math.floor(b / n);
  const averageStrongest = strongest / n;
  const top = Math.max(ar, ag, ab);
  const scale = (channel: number): number =>
    top === 0 ? 0 : Math.floor((channel * averageStrongest) / top);
  return (scale(ar) << 16) | (scale(ag) << 8) | scale(ab);
}

/** A matched recipe's result for the grid, or `undefined` when it does not match. */
function resultFor(
  recipe: CraftingRecipe,
  grid: Trimmed,
  ctx: CraftContext,
): ItemStack | undefined {
  const members = ctx.members;
  const stacks = grid.cells.filter(filled);
  switch (recipe.kind) {
    case 'shaped':
      return shapedMatches(recipe, grid, members) ? stackOf(recipe.result) : undefined;
    case 'shapeless':
      return allTaken(stacks, (recipe as ShapelessRecipe).ingredients, members)
        ? stackOf(recipe.result)
        : undefined;
    case 'transmute':
      return transmuted(recipe, stacks, members);
    case 'dye':
      return dyed(recipe, stacks, ctx);
    case 'imbue':
      return imbued(recipe, grid, members);
  }
}

function transmuted(
  recipe: TransmuteRecipe,
  stacks: readonly ItemStack[],
  members: ItemTagMembers,
): ItemStack | undefined {
  const materials = stacks.length - 1;
  if (materials < recipe.materialMin || materials > recipe.materialMax) return undefined;
  for (let i = 0; i < stacks.length; i += 1) {
    const input = stacks[i] as ItemStack;
    if (!ingredientTakes(recipe.input, input, members)) continue;
    const rest = stacks.filter((_, j) => j !== i);
    if (rest.every((stack) => ingredientTakes(recipe.material, stack, members))) {
      return stackOf(
        recipe.result,
        { ...input, count: 1 },
        recipe.addMaterialCount ? materials : 0,
      );
    }
  }
  return undefined;
}

function dyed(
  recipe: DyeRecipe,
  stacks: readonly ItemStack[],
  ctx: CraftContext,
): ItemStack | undefined {
  const targets = stacks.filter((stack) => ingredientTakes(recipe.target, stack, ctx.members));
  if (targets.length !== 1) return undefined;
  const target = targets[0] as ItemStack;
  const dyes = stacks.filter((stack) => stack !== target);
  if (dyes.length === 0) return undefined;
  const colours: number[] = [];
  const own = dyedColour(target.components);
  if (own !== undefined) colours.push(own);
  for (const dye of dyes) {
    if (!ingredientTakes(recipe.dye, dye, ctx.members)) return undefined;
    const colour = ctx.dyeColour(dye.id);
    if (colour === undefined) return undefined;
    colours.push(colour);
  }
  const base = stackOf(recipe.result, { ...target, count: 1 });
  return {
    ...base,
    components: { ...(base.components ?? {}), 'minecraft:dyed_color': mixColours(colours) },
  };
}

function imbued(
  recipe: ImbueRecipe,
  grid: Trimmed,
  members: ItemTagMembers,
): ItemStack | undefined {
  if (grid.width !== 3 || grid.height !== 3) return undefined;
  for (let i = 0; i < 9; i += 1) {
    const stack = grid.cells[i] ?? null;
    const wanted = i === 4 ? recipe.source : recipe.material;
    if (stack === null || !ingredientTakes(wanted, stack, members)) return undefined;
  }
  const source = grid.cells[4] as ItemStack;
  const potion = source.components?.['minecraft:potion_contents'];
  const base = stackOf(recipe.result);
  return potion === undefined
    ? base
    : { ...base, components: { ...(base.components ?? {}), 'minecraft:potion_contents': potion } };
}

/** The first recipe that matches the grid, project first, or `undefined`. */
export function matchCrafting(
  grid: CraftGrid,
  book: RecipeBook,
  ctx: CraftContext,
): CraftMatch | undefined {
  const trimmed = trim(grid);
  if (trimmed === undefined) return undefined;
  for (const entry of book.crafting) {
    const recipe = entry.recipe;
    if (recipe === undefined || recipe.kind === 'cooking') continue;
    const result = resultFor(recipe, trimmed, ctx);
    if (result === undefined) continue;
    const remainders = grid.cells.map((stack) => {
      if (!filled(stack)) return null;
      const left = ctx.remainderOf(stack.id);
      return left === undefined ? null : { id: left, count: 1 };
    });
    return { entry, result, remainders };
  }
  return undefined;
}

/**
 * A special recipe (made in the game's own code) the grid could be, for saying it by name: one
 * whose fields name every item in the grid, or the repair recipe for two damaged items of one
 * kind. `undefined` when none could be.
 */
export function specialFor(
  grid: CraftGrid,
  book: RecipeBook,
  members: ItemTagMembers,
): RecipeEntry | undefined {
  const stacks = grid.cells.filter(filled);
  if (stacks.length === 0) return undefined;
  const named = (names: readonly string[], id: string): boolean =>
    names.some((name) => (name.startsWith('#') ? members(name.slice(1)).has(id) : name === id));
  for (const entry of book.special) {
    const names = entry.names ?? [];
    if (names.length > 0 && stacks.every((stack) => named(names, stack.id))) return entry;
  }
  const damaged = stacks.filter(
    (stack) => typeof stack.components?.['minecraft:damage'] === 'number',
  );
  if (damaged.length === 2 && stacks.length === 2 && damaged[0]?.id === damaged[1]?.id) {
    return book.special.find((entry) => entry.type === 'minecraft:crafting_special_repairitem');
  }
  return undefined;
}

/**
 * What an ingredient leaves behind (about right; see the module comment): the fuel facts'
 * remainder first, then the preview's own rule for buckets and bottles.
 */
export function remainderByRule(
  item: string,
  fuel: Readonly<Record<string, { readonly remainder?: string }>> | undefined,
): string | undefined {
  const measured = fuel?.[item]?.remainder;
  if (measured !== undefined) return measured;
  if (item.startsWith('minecraft:') && item.endsWith('_bucket') && item !== 'minecraft:bucket') {
    return 'minecraft:bucket';
  }
  if (item === 'minecraft:honey_bottle' || item === 'minecraft:dragon_breath') {
    return 'minecraft:glass_bottle';
  }
  return undefined;
}
