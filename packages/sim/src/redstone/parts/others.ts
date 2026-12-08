/**
 * The parts the preview follows only as far as their blocks go (the B900 spike's R16, R17, R20):
 * TNT is lit (the block goes; the explosion is said), powered and activator rails pass power up
 * to eight rails along a straight line, detector rails, sculk sensors, crafters and bells follow
 * their signal and say what only happens in the game, command blocks are read by a comparator
 * (`SuccessCount`; running them is the command block engine's), jukeboxes and copper golem
 * statues are read by a comparator, shelves follow their signal, and slime and honey blocks only
 * move.
 *
 * @packageDocumentation
 */

import type { BlockPos, BlockState } from '../../types.js';
import { itemsAt } from './hopper.js';
import { type Dir, dirOf, num, on, opposite, type Part, type PartContext, step } from './part.js';
import { forgetQuasi, quasiPower } from './quasi.js';

export const tntPart: Part = {
  family: 'tnt',
  update(ctx, pos, state) {
    if (ctx.bestSignal(pos) <= 0) return;
    ctx.set(pos, null);
    ctx.line(`${ctx.nameOf(state)} is lit.`);
    ctx.say('tnt.explode', 'lit TNT and its explosion happen only in Minecraft');
  },
};

/** The furthest a powered or activator rail passes power along a line of rails. */
const RAIL_REACH = 8;

function railAxis(state: BlockState): readonly Dir[] {
  const shape = state.properties.shape ?? 'north_south';
  return shape.includes('east') || shape.includes('west') ? [4, 5] : [2, 3];
}

function railPowered(ctx: PartContext, pos: BlockPos, state: BlockState): boolean {
  if (ctx.bestSignal(pos) > 0) return true;
  for (const d of railAxis(state)) {
    for (let i = 1; i <= RAIL_REACH; i++) {
      const at = step(pos, d, i);
      const other = ctx.get(at);
      if (other === null || other.name !== state.name) break;
      if (ctx.bestSignal(at) > 0) return true;
    }
  }
  return false;
}

export const railPart: Part = {
  family: 'rail',
  weak: (ctx, _pos, state) =>
    state.name === 'minecraft:detector_rail' && on(state, 'powered') ? ctx.facts.facts.dust.max : 0,
  strong: (ctx, _pos, state, towards) =>
    state.name === 'minecraft:detector_rail' && on(state, 'powered') && towards === 0
      ? ctx.facts.facts.dust.max
      : 0,
  update(ctx, pos, state) {
    if (state.name === 'minecraft:detector_rail') {
      ctx.say('rail.detector', 'a minecart on a detector rail happens only in Minecraft');
      return;
    }
    const powered = railPowered(ctx, pos, state);
    if (powered !== on(state, 'powered'))
      ctx.set(pos, ctx.with(state, { powered: String(powered) }));
  },
  tick(ctx, pos, state) {
    if (state.name === 'minecraft:detector_rail' && on(state, 'powered'))
      ctx.set(pos, ctx.with(state, { powered: 'false' }));
  },
  settle(ctx, pos, state) {
    if (state.name === 'minecraft:detector_rail' && on(state, 'powered')) {
      ctx.schedule(pos, ctx.facts.facts.timing.detectorRail, 0);
    }
  },
};

export const sculkSensorPart: Part = {
  family: 'sculk_sensor',
  weak: (_ctx, _pos, state) => num(state, 'power'),
  connects: () => true,
  update(ctx) {
    ctx.say('sculk_sensor.hear', 'a sculk sensor hearing a vibration happens only in Minecraft');
  },
  analog: () => 0,
  strength: (_ctx, _pos, state) => num(state, 'power'),
};

export const crafterPart: Part = {
  family: 'crafter',
  update(ctx, pos, state) {
    const triggered = on(state, 'triggered');
    // Power from above counts where the facts name the family (ADR 0138 D7, `quasi.ts`; R26).
    const { powered } = quasiPower(ctx, pos, 'crafter', ctx.bestSignal(pos) > 0, triggered);
    if (powered && !triggered) {
      ctx.schedule(pos, ctx.facts.facts.timing.crafter, 0);
      ctx.set(pos, ctx.with(state, { triggered: 'true' }));
    } else if (!powered && triggered) ctx.set(pos, ctx.with(state, { triggered: 'false' }));
  },
  tick(ctx) {
    ctx.say('crafter.craft', "a crafter's crafting happens only in Minecraft");
  },
  removed(ctx, pos) {
    forgetQuasi(ctx, pos);
  },
};

export const bellPart: Part = {
  family: 'bell',
  update(ctx, pos, state) {
    const powered = ctx.bestSignal(pos) > 0;
    if (powered === on(state, 'powered')) return;
    if (powered) ctx.line(`${ctx.nameOf(state)} rings.`);
    ctx.set(pos, ctx.with(state, { powered: String(powered) }));
  },
};

export const commandBlockPart: Part = {
  family: 'command_block',
  analog(ctx, pos) {
    const value = ctx.blockEntity(pos)?.SuccessCount;
    return typeof value === 'number' ? Math.max(0, Math.min(ctx.facts.facts.dust.max, value)) : 0;
  },
};

export const stickyPart: Part = { family: 'sticky' };

export const jukeboxPart: Part = { family: 'jukebox' };

export const shelfPart: Part = {
  family: 'shelf',
  update(ctx, pos, state) {
    const powered = ctx.bestSignal(pos) > 0;
    if (powered === on(state, 'powered')) return;
    ctx.set(pos, ctx.with(state, { powered: String(powered) }));
    ctx.say(
      'shelf.swap',
      "a powered shelf swapping its items with the player's happens only in Minecraft",
    );
  },
  /**
   * The target's `comparator.shelf` (B909's RL9 case `shelf_reading`): read from its back only
   * (the side away from its `facing`), each filled slot's value from `slotValues` added together,
   * whatever the stack's size. A target without the fact reads nothing from a shelf.
   */
  analog(ctx, pos, state, towards) {
    const shelf = ctx.facts.facts.comparator.shelf;
    if (shelf === undefined) return 0;
    const facing = dirOf(state.properties.facing);
    if (facing === undefined) return 0;
    if (shelf.readFrom === 'back' && towards !== opposite(facing)) return 0;
    const filled = new Set<number>();
    for (const one of itemsAt(ctx, pos)) {
      if (one.stack.count > 0) filled.add(one.slot);
    }
    let signal = 0;
    for (const slot of filled) signal += shelf.slotValues[slot] ?? 0;
    return Math.min(signal, ctx.facts.facts.dust.max);
  },
};

export const copperGolemStatuePart: Part = {
  family: 'copper_golem_statue',
  analog(ctx, _pos, state) {
    const pose = state.properties.copper_golem_pose ?? 'standing';
    return ctx.facts.facts.comparator.copperGolemStatue[pose] ?? 0;
  },
  use(ctx, pos, state) {
    const poses = ctx.facts.facts.parts.copper_golem_statue.properties.copper_golem_pose ?? [];
    const at = poses.indexOf(state.properties.copper_golem_pose ?? 'standing');
    const next = poses[(at + 1) % Math.max(1, poses.length)];
    if (next === undefined) return false;
    ctx.set(pos, ctx.with(state, { copper_golem_pose: next }));
    return true;
  },
};

/**
 * Comparator readings of blocks that are no part and hold no plain items (R6): a lectern reads
 * its open page (`floor(page / (pages - 1) * 14) + 1`, 15 for a one-page book), a chiseled
 * bookshelf the slot a book was last put in or taken from plus one. Each meets the spike's
 * measured readings (`comparator.otherBlocks`); `undefined` for any other block.
 */
export function specialReading(
  ctx: PartContext,
  pos: BlockPos,
  state: BlockState,
): number | undefined {
  const id = state.name;
  const data = ctx.blockEntity(pos);
  if (id === 'minecraft:lectern') {
    if (state.properties.has_book !== 'true') return 0;
    const book = data?.Book;
    const components =
      book !== null && typeof book === 'object' && !Array.isArray(book)
        ? book.components
        : undefined;
    let pages = 1;
    if (components !== null && typeof components === 'object' && !Array.isArray(components)) {
      for (const key of [
        'minecraft:writable_book_content',
        'writable_book_content',
        'minecraft:written_book_content',
        'written_book_content',
      ]) {
        const content = components[key];
        if (
          content !== null &&
          typeof content === 'object' &&
          !Array.isArray(content) &&
          Array.isArray(content.pages)
        ) {
          pages = content.pages.length;
        }
      }
    }
    const page = typeof data?.Page === 'number' ? data.Page : 0;
    const max = ctx.facts.facts.dust.max;
    return pages > 1 ? Math.floor((page / (pages - 1)) * (max - 1)) + 1 : max;
  }
  if (id === 'minecraft:chiseled_bookshelf') {
    const last = data?.last_interacted_slot;
    if (typeof last === 'number') return last + 1;
    const items = Array.isArray(data?.Items) ? data.Items : [];
    const slots = items
      .map((one) =>
        one !== null && typeof one === 'object' && !Array.isArray(one) ? one.Slot : undefined,
      )
      .filter((slot): slot is number => typeof slot === 'number');
    return slots.length === 0 ? 0 : (slots[slots.length - 1] as number) + 1;
  }
  return undefined;
}
