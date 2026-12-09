/**
 * Recipe ingredients as the recipe files write them (B1165, ADR 0147 D3 and A7): an item id
 * (`minecraft:stick`), an item tag (`#minecraft:planks`) or a list of item ids, any of which
 * matches. Tags are resolved through the area's tag resolver (the project's tags over vanilla's),
 * so a project tag such as `#msm_sample_mod:maple_logs` matches its own logs.
 *
 * An ingredient written in another form (a brewing input's `{item, potion_contents}`) is not
 * read: the recipe that holds it is said by name instead.
 */
import type { Json } from '@msm/plugin-api';
import type { ItemStack } from '../events/actions.js';

/** What a slot may hold: any of the items, or any member of the tags. */
export interface Ingredient {
  readonly items: readonly string[];
  readonly tags: readonly string[];
}

/** The members of an item tag (without the `#`), as item ids. */
export type ItemTagMembers = (tag: string) => ReadonlySet<string>;

/** `stick` means `minecraft:stick`. */
export const withNamespace = (id: string): string => (id.includes(':') ? id : `minecraft:${id}`);

/** Reads an ingredient, or `undefined` for a form the preview does not read. */
export function readIngredient(json: Json | undefined): Ingredient | undefined {
  const items: string[] = [];
  const tags: string[] = [];
  const one = (value: Json | undefined): boolean => {
    if (typeof value !== 'string' || value === '' || value === '#') return false;
    if (value.startsWith('#')) tags.push(withNamespace(value.slice(1)));
    else items.push(withNamespace(value));
    return true;
  };
  if (Array.isArray(json)) {
    if (json.length === 0) return undefined;
    for (const value of json) if (!one(value)) return undefined;
  } else if (!one(json)) {
    return undefined;
  }
  return Object.freeze({ items: Object.freeze(items), tags: Object.freeze(tags) });
}

/** Whether a stack (or an item id) is one an ingredient takes. */
export function ingredientTakes(
  ingredient: Ingredient,
  stack: ItemStack | string,
  members: ItemTagMembers,
): boolean {
  const id = typeof stack === 'string' ? stack : stack.id;
  if (ingredient.items.includes(id)) return true;
  return ingredient.tags.some((tag) => members(tag).has(id));
}

/** Every item an ingredient takes, in its own order (items first, then each tag's members). */
export function ingredientItems(ingredient: Ingredient, members: ItemTagMembers): string[] {
  const out = new Set(ingredient.items);
  for (const tag of ingredient.tags) for (const id of members(tag)) out.add(id);
  return [...out];
}
