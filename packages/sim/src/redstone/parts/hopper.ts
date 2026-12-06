/**
 * Hoppers (the B900 spike's R14) and the containers redstone reads: a hopper moves one item every
 * `timing.hopperPerItem` ticks in the block-entities phase, putting one into the container it
 * faces and taking one from the container above, and is locked (`enabled=false`) while powered.
 * A comparator reads a container by the facts' fill rule (R6): 0 when empty, else
 * `floor(1 + 14 * sum(count / maxStack) / slots)`. Items lying on top of a hopper are said
 * (they are entities, RL1).
 *
 * @packageDocumentation
 */

import type { JsonObject } from '@msm/plugin-api';
import { containerItems, type SlotStack, writeItems } from '../../commands/containers.js';
import type { BlockPos, BlockState, Box } from '../../types.js';
import { dirOf, type Part, type PartContext, step } from './part.js';

/** The slots of a container at `pos`, or `undefined` for a block that holds no items. */
export function slotsAt(ctx: PartContext, state: BlockState): number | undefined {
  const own = ctx.facts.slotsOf(state.name);
  if (own !== undefined) return own;
  if (!state.name.startsWith('minecraft:')) return ctx.project?.containerSlots?.(state);
  return undefined;
}

/** The items a container holds. */
export function itemsAt(ctx: PartContext, pos: BlockPos): SlotStack[] {
  return containerItems(ctx.blockEntity(pos) as JsonObject | undefined);
}

/** The fill rule of the facts (R6). */
export function fillSignal(ctx: PartContext, pos: BlockPos, slots: number): number {
  const items = itemsAt(ctx, pos);
  if (items.length === 0) return 0;
  let sum = 0;
  for (const one of items) sum += one.stack.count / Math.max(1, ctx.maxStackOf(one.stack.id));
  if (sum <= 0) return 0;
  return Math.floor(1 + (14 * sum) / slots);
}

/** Writes a container's items back (keeping its other data). */
export function writeContainer(ctx: PartContext, pos: BlockPos, items: readonly SlotStack[]): void {
  const data: JsonObject = { ...((ctx.blockEntity(pos) as JsonObject | undefined) ?? {}) };
  writeItems(
    data,
    items.filter((one) => one.stack.count > 0),
  );
  ctx.setBlockEntity(pos, data);
}

/** Puts one item into a container; true when it fitted. */
export function insertOne(ctx: PartContext, pos: BlockPos, id: string): boolean {
  const state = ctx.get(pos);
  if (state === null) return false;
  const slots = slotsAt(ctx, state);
  if (slots === undefined) return false;
  const items = itemsAt(ctx, pos);
  const max = ctx.maxStackOf(id);
  const same = items.find(
    (one) => one.stack.id === id && one.stack.count < max && one.stack.components === undefined,
  );
  let next: SlotStack[];
  if (same !== undefined) {
    next = items.map((one) =>
      one === same ? { slot: one.slot, stack: { ...one.stack, count: one.stack.count + 1 } } : one,
    );
  } else {
    const used = new Set(items.map((one) => one.slot));
    let free = -1;
    for (let slot = 0; slot < slots; slot++) {
      if (!used.has(slot)) {
        free = slot;
        break;
      }
    }
    if (free < 0) return false;
    next = [...items, { slot: free, stack: { id, count: 1 } }];
  }
  writeContainer(ctx, pos, next);
  ctx.notify(pos);
  return true;
}

/** Takes one item from a container's first filled slot; its id, or `undefined`. */
export function takeOne(
  ctx: PartContext,
  pos: BlockPos,
  accepts?: (id: string) => boolean,
): string | undefined {
  const items = itemsAt(ctx, pos);
  const from = items.find((one) => one.stack.count > 0 && (accepts?.(one.stack.id) ?? true));
  if (from === undefined) return undefined;
  writeContainer(
    ctx,
    pos,
    items.map((one) =>
      one === from ? { slot: one.slot, stack: { ...one.stack, count: one.stack.count - 1 } } : one,
    ),
  );
  ctx.notify(pos);
  return from.stack.id;
}

/** Whether a container has room for one of `id`. */
function roomFor(ctx: PartContext, pos: BlockPos, id: string): boolean {
  const state = ctx.get(pos);
  if (state === null) return false;
  const slots = slotsAt(ctx, state);
  if (slots === undefined) return false;
  const items = itemsAt(ctx, pos);
  if (items.some((one) => one.stack.id === id && one.stack.count < ctx.maxStackOf(id))) return true;
  return items.length < slots;
}

function cooldownOf(ctx: PartContext, pos: BlockPos): number {
  const value = ctx.blockEntity(pos)?.TransferCooldown;
  return typeof value === 'number' ? value : 0;
}

function setCooldown(ctx: PartContext, pos: BlockPos, ticks: number): void {
  const data: JsonObject = { ...((ctx.blockEntity(pos) as JsonObject | undefined) ?? {}) };
  data.TransferCooldown = ticks;
  ctx.setBlockEntity(pos, data);
}

function isHopper(ctx: PartContext, state: BlockState | null): boolean {
  return state !== null && ctx.facts.familyOf(state.name) === 'hopper';
}

export const hopperPart: Part = {
  family: 'hopper',
  update(ctx, pos, state) {
    const enabled = !(ctx.bestSignal(pos) > 0);
    const now = state.properties.enabled !== 'false';
    if (enabled !== now) ctx.set(pos, ctx.with(state, { enabled: String(enabled) }));
  },
  blockEntity(ctx, pos, state) {
    let cooldown = cooldownOf(ctx, pos) - 1;
    if (cooldown > 0) {
      setCooldown(ctx, pos, cooldown);
      return;
    }
    cooldown = 0;
    if (state.properties.enabled === 'false') {
      setCooldown(ctx, pos, cooldown);
      return;
    }
    let moved = false;
    const facing = dirOf(state.properties.facing) ?? 0;
    const target = step(pos, facing);
    const items = itemsAt(ctx, pos);
    for (const one of items) {
      if (one.stack.count <= 0 || !roomFor(ctx, target, one.stack.id)) continue;
      const targetState = ctx.get(target);
      const wasEmpty = itemsAt(ctx, target).length === 0;
      takeOne(ctx, pos, (id) => id === one.stack.id);
      insertOne(ctx, target, one.stack.id);
      // A hopper that was empty waits its full time after the first item comes in (R14).
      if (wasEmpty && isHopper(ctx, targetState))
        setCooldown(ctx, target, ctx.facts.facts.timing.hopperPerItem);
      moved = true;
      break;
    }
    const above = step(pos, 1);
    const aboveState = ctx.get(above);
    const full =
      itemsAt(ctx, pos).length >= 5 &&
      itemsAt(ctx, pos).every((one) => one.stack.count >= ctx.maxStackOf(one.stack.id));
    if (!full && aboveState !== null && slotsAt(ctx, aboveState) !== undefined) {
      const aboveFacing = dirOf(aboveState.properties.facing);
      const aboveIsHopperIntoThis = isHopper(ctx, aboveState) && aboveFacing === 0;
      if (!aboveIsHopperIntoThis) {
        const candidates = itemsAt(ctx, above).filter(
          (one) => one.stack.count > 0 && roomFor(ctx, pos, one.stack.id),
        );
        const first = candidates[0];
        if (first !== undefined) {
          takeOne(ctx, above, (id) => id === first.stack.id);
          insertOne(ctx, pos, first.stack.id);
          moved = true;
        }
      }
    } else if (aboveState === null) {
      // Items lying on top are things (RL1): said once when there are some.
      const box: Box = [pos.x, pos.y + 1, pos.z, pos.x + 1, pos.y + 2, pos.z + 1];
      if (ctx.entitiesIn(box).some((one) => one.kind === 'item')) {
        ctx.say(
          'hopper.items',
          'items lying on a hopper are pulled in only in Minecraft (they are things, not blocks)',
        );
      }
    }
    setCooldown(ctx, pos, moved ? ctx.facts.facts.timing.hopperPerItem : 0);
  },
  analog(ctx, pos, state) {
    const slots = slotsAt(ctx, state);
    return slots === undefined ? undefined : fillSignal(ctx, pos, slots);
  },
};
