/**
 * Clicks on a screen's slots (B1165, ADR 0147 D3 and A7), as B1156 drove the game's own menus
 * (`menus.json`): a left click picks a whole stack up, puts the carried stack down, adds it to a
 * stack of the same item or swaps the two; a right click takes half rounded up (7 gives 4 and
 * leaves 3) or puts one down; a shift-click moves a stack to the other side, onto stacks of the
 * same item first and then into empty slots, only what fits. The order of the slots it tries is
 * the caller's (from the hotbar's last slot for a container's items, the container's first empty
 * slot for the hotbar's).
 */
import type { ItemStack } from '../events/actions.js';

/** A row of slots; `null` for an empty one. */
export type SlotRow = (ItemStack | null)[];

/** What a row of slots allows. */
export interface SlotRules {
  /** Whether a stack may be put into a slot (a furnace's output takes nothing by hand). */
  accepts(slot: number, stack: ItemStack): boolean;
  /** The most of an item a slot holds. */
  maxStack(item: string): number;
}

/** Whether two stacks are the same item with the same components (and so stack together). */
export const sameKind = (a: ItemStack, b: ItemStack): boolean =>
  a.id === b.id && JSON.stringify(a.components ?? {}) === JSON.stringify(b.components ?? {});

const withCount = (stack: ItemStack, count: number): ItemStack | null =>
  count <= 0 ? null : { ...stack, count };

/** A left click on `slot` with `carried` on the cursor; returns what is carried after. */
export function leftClick(
  row: SlotRow,
  slot: number,
  carried: ItemStack | null,
  rules: SlotRules,
): ItemStack | null {
  const here = row[slot] ?? null;
  if (carried === null) {
    row[slot] = null;
    return here;
  }
  if (!rules.accepts(slot, carried)) {
    // An output slot: take what is there onto the cursor when it stacks.
    if (here === null || !sameKind(here, carried)) return carried;
    const room = rules.maxStack(carried.id) - carried.count;
    const moved = Math.min(room, here.count);
    row[slot] = withCount(here, here.count - moved);
    return withCount(carried, carried.count + moved);
  }
  if (here === null) {
    const max = rules.maxStack(carried.id);
    const put = Math.min(max, carried.count);
    row[slot] = withCount(carried, put);
    return withCount(carried, carried.count - put);
  }
  if (sameKind(here, carried)) {
    const room = rules.maxStack(here.id) - here.count;
    const moved = Math.min(room, carried.count);
    row[slot] = withCount(here, here.count + moved);
    return withCount(carried, carried.count - moved);
  }
  row[slot] = carried;
  return here;
}

/** A right click on `slot` with `carried` on the cursor; returns what is carried after. */
export function rightClick(
  row: SlotRow,
  slot: number,
  carried: ItemStack | null,
  rules: SlotRules,
): ItemStack | null {
  const here = row[slot] ?? null;
  if (carried === null) {
    if (here === null) return null;
    const taken = Math.ceil(here.count / 2);
    row[slot] = withCount(here, here.count - taken);
    return withCount(here, taken);
  }
  if (!rules.accepts(slot, carried)) return leftClick(row, slot, carried, rules);
  if (here === null) {
    row[slot] = withCount(carried, 1);
    return withCount(carried, carried.count - 1);
  }
  if (sameKind(here, carried)) {
    if (here.count >= rules.maxStack(here.id)) return carried;
    row[slot] = withCount(here, here.count + 1);
    return withCount(carried, carried.count - 1);
  }
  row[slot] = carried;
  return here;
}

/**
 * Moves a stack into a row through the slots in `order`: onto stacks of the same item first, then
 * into empty slots. Returns what did not fit.
 */
export function moveInto(
  stack: ItemStack,
  row: SlotRow,
  order: readonly number[],
  rules: SlotRules,
): ItemStack | null {
  let left = stack.count;
  const max = rules.maxStack(stack.id);
  for (const slot of order) {
    if (left === 0) break;
    const here = row[slot] ?? null;
    if (here === null || !sameKind(here, stack) || here.count >= max) continue;
    const moved = Math.min(left, max - here.count);
    row[slot] = { ...here, count: here.count + moved };
    left -= moved;
  }
  for (const slot of order) {
    if (left === 0) break;
    if ((row[slot] ?? null) !== null || !rules.accepts(slot, stack)) continue;
    const moved = Math.min(left, max);
    row[slot] = { ...stack, count: moved };
    left -= moved;
  }
  return withCount(stack, left);
}

/** The slots from the last to the first: where a shift-click puts a container's items. */
export const lastFirst = (size: number): number[] =>
  Array.from({ length: size }, (_, i) => size - 1 - i);

/** The slots from the first to the last. */
export const firstFirst = (size: number): number[] => Array.from({ length: size }, (_, i) => i);
