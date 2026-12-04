/**
 * A container's items in its block data (B744, ADR 0132 K27): `Items` is a list of
 * `{Slot, id, count, components?}` as the game keeps it, and `LootTable` (with an optional
 * `LootTableSeed`) is a table not rolled yet. `loot insert` adds to what is there, `loot replace
 * block ... container.<n> <count>` fills slots in order, and a table set by `data merge block` is
 * rolled when the container is first opened (K27: "the chest empties and rolls when first
 * opened"), with the preview's own loot (`@msm/sim`'s `rollLoot`, so the roll is MSM's, not the
 * game's, ADR 0120's 2L1).
 *
 * Approximations: a container's size is told by the end of its block id (5 for a hopper, 9 for a
 * dispenser, dropper or crafter, else 27); a stack holds at most 64 (an item with durability
 * comes out of the roll as 1 already); the game scatters a rolled table over random slots, the
 * preview fills them in order.
 */
import type { Json, JsonObject } from '@msm/plugin-api';
import type { ItemStack } from '../events/actions.js';

/** The most a stack holds in the preview's containers. */
export const CONTAINER_STACK = 64;

/** How many slots a container block has (see the module comment). */
export function containerSize(name: string): number {
  if (name.endsWith('hopper')) return 5;
  if (name.endsWith('dispenser') || name.endsWith('dropper') || name.endsWith('crafter')) return 9;
  return 27;
}

/** One kept stack with its slot. */
export interface SlotStack {
  readonly slot: number;
  readonly stack: ItemStack;
}

const isRecord = (value: Json | undefined): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** The items of a container's data, by slot. */
export function containerItems(data: JsonObject | undefined): SlotStack[] {
  const list = data?.Items;
  if (!Array.isArray(list)) return [];
  const out: SlotStack[] = [];
  for (const entry of list) {
    if (!isRecord(entry) || typeof entry.id !== 'string') continue;
    const slot = typeof entry.Slot === 'number' ? entry.Slot : out.length;
    const count = typeof entry.count === 'number' ? entry.count : 1;
    out.push({
      slot,
      stack: {
        id: entry.id.includes(':') ? entry.id : `minecraft:${entry.id}`,
        count,
        ...(isRecord(entry.components) ? { components: entry.components } : {}),
      },
    });
  }
  return out.sort((a, b) => a.slot - b.slot);
}

/** Writes items back as the game keeps them (`Items`, by slot). */
export function writeItems(data: JsonObject, items: readonly SlotStack[]): void {
  (data as Record<string, Json>).Items = [...items]
    .sort((a, b) => a.slot - b.slot)
    .map(({ slot, stack }) => ({
      Slot: slot,
      id: stack.id,
      count: stack.count,
      ...(stack.components === undefined ? {} : { components: stack.components }),
    }));
}

const sameKind = (a: ItemStack, b: ItemStack): boolean =>
  a.id === b.id && JSON.stringify(a.components ?? {}) === JSON.stringify(b.components ?? {});

/**
 * `loot insert`: each stack goes onto stacks of the same item first, then into the first empty
 * slots. Returns how many items did not fit (the game drops them).
 */
export function insertStacks(data: JsonObject, size: number, stacks: readonly ItemStack[]): number {
  const items = containerItems(data).map((one) => ({ slot: one.slot, stack: { ...one.stack } }));
  let left = 0;
  for (const stack of stacks) {
    let count = stack.count;
    for (const one of items) {
      if (count === 0) break;
      if (!sameKind(one.stack, stack) || one.stack.count >= CONTAINER_STACK) continue;
      const moved = Math.min(count, CONTAINER_STACK - one.stack.count);
      one.stack = { ...one.stack, count: one.stack.count + moved };
      count -= moved;
    }
    for (let slot = 0; slot < size && count > 0; slot += 1) {
      if (items.some((one) => one.slot === slot)) continue;
      const moved = Math.min(count, CONTAINER_STACK);
      items.push({ slot, stack: { ...stack, count: moved } });
      count -= moved;
    }
    left += count;
  }
  writeItems(data, items);
  return left;
}

/**
 * `loot replace block <pos> container.<first> [count]`: the stacks fill the slots from `first`
 * in order; the rest of the range is emptied. Returns how many stacks did not fit.
 */
export function replaceSlots(
  data: JsonObject,
  first: number,
  count: number,
  stacks: readonly ItemStack[],
): number {
  const items = containerItems(data).filter((one) => one.slot < first || one.slot >= first + count);
  stacks.slice(0, count).forEach((stack, i) => {
    items.push({ slot: first + i, stack });
  });
  writeItems(data, items);
  return Math.max(0, stacks.length - count);
}

/** The table a container still has to roll, or `undefined`. */
export function pendingLootTable(data: JsonObject | undefined): string | undefined {
  const table = data?.LootTable;
  return typeof table === 'string' && table !== '' ? table : undefined;
}

/**
 * Rolls a container's pending table into its items (the first opening, K27) and forgets the
 * table. `roll` answers the stacks, or `undefined` when no file of the table is known.
 */
export function unpackLootTable(
  data: JsonObject,
  size: number,
  roll: (table: string) => readonly ItemStack[] | undefined,
): { readonly table: string; readonly stacks: readonly ItemStack[] | undefined } | undefined {
  const table = pendingLootTable(data);
  if (table === undefined) return undefined;
  const own = data as Record<string, Json>;
  delete own.LootTable;
  delete own.LootTableSeed;
  const stacks = roll(table);
  if (stacks !== undefined) insertStacks(data, size, stacks);
  return { table, stacks };
}

/** A container's items in words (`3 Bread, 1 Iron Sword`), by `name`. */
export function itemsWords(items: readonly SlotStack[], name: (id: string) => string): string {
  if (items.length === 0) return 'nothing';
  return items.map(({ stack }) => `${stack.count} ${name(stack.id)}`).join(', ');
}
