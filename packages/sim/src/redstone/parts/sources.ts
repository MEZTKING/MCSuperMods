/**
 * Blocks that give a signal of their own (the B900 spike's R12): the redstone block (15 on every
 * side, weakly), the target block (its `power`; an arrow landing on it is one of the engine's
 * things, `things.ts`, R37, giving a strength by how near the middle it lands), the
 * daylight detector (by the time of day, looked at when the game time is a multiple of
 * `timing.daylightDetectorEvery`; using it inverts it), the trapped chest (one a player holding
 * it open, strongly into the block under it) and the lightning rod (15 while `powered`; a summoned
 * bolt strikes it in `things.ts`, R37; lightning from a storm is weather, RL2).
 *
 * The daylight detector's curve is the game's sky angle and sky darkening for a clear sky; it
 * meets the spike's three measured points (`daylightDetector.measured`), and rain and thunder
 * darkening it are said (RL2).
 *
 * @packageDocumentation
 */

import type { BlockPos, BlockState } from '../../types.js';
import { fillSignal, slotsAt } from './hopper.js';
import { dirOf, num, on, opposite, type Part, type PartContext } from './part.js';

export const redstoneBlockPart: Part = {
  family: 'redstone_block',
  weak: (ctx) => ctx.facts.facts.dust.max,
  connects: () => true,
  strength: (ctx) => ctx.facts.facts.dust.max,
};

export const targetPart: Part = {
  family: 'target',
  weak: (_ctx, _pos, state) => num(state, 'power'),
  connects: () => true,
  update(ctx) {
    if (ctx.facts.thingFacts() !== undefined) return;
    ctx.say(
      'target.arrow',
      'a target block hit by an arrow or a thrown thing gives its signal only in Minecraft',
    );
  },
  tick(ctx, pos, state) {
    if (num(state, 'power') > 0) ctx.set(pos, ctx.with(state, { power: '0' }));
  },
  settle(ctx, pos, state) {
    if (num(state, 'power') > 0) ctx.schedule(pos, ctx.facts.facts.timing.targetArrow, 0);
  },
  strength: (_ctx, _pos, state) => num(state, 'power'),
};

/** The signal of a daylight detector at a time of day (see the file's comment). */
export function daylightSignal(timeOfDay: number, inverted: boolean, max: number): number {
  const t = ((timeOfDay % 24000) + 24000) % 24000;
  const d = (((t / 24000 - 0.25) % 1) + 1) % 1;
  const e = 0.5 - Math.cos(d * Math.PI) / 2;
  const angle = (d * 2 + e) / 3;
  const f = Math.min(1, Math.max(0, 1 - (Math.cos(angle * Math.PI * 2) * 2 + 0.5)));
  const darken = Math.floor(f * 11);
  let i = max - darken;
  if (inverted) return max - i;
  if (i > 0) {
    let a = angle * Math.PI * 2;
    const g = a < Math.PI ? 0 : Math.PI * 2;
    a += (g - a) * 0.2;
    i = Math.round(i * Math.cos(a));
  }
  return Math.min(max, Math.max(0, i));
}

function refreshDaylight(ctx: PartContext, pos: BlockPos, state: BlockState): void {
  const power = daylightSignal(ctx.timeOfDay(), on(state, 'inverted'), ctx.facts.facts.dust.max);
  if (power !== num(state, 'power')) ctx.set(pos, ctx.with(state, { power: String(power) }));
}

export const daylightDetectorPart: Part = {
  family: 'daylight_detector',
  weak: (_ctx, _pos, state) => num(state, 'power'),
  connects: () => true,
  blockEntity(ctx, pos, state) {
    if (ctx.now % ctx.facts.facts.timing.daylightDetectorEvery !== 0) return;
    ctx.say(
      'daylight.weather',
      'rain and thunder darkening a daylight detector happen only in Minecraft',
    );
    refreshDaylight(ctx, pos, state);
  },
  use(ctx, pos, state) {
    const next = ctx.with(state, { inverted: String(!on(state, 'inverted')) });
    ctx.set(pos, next);
    refreshDaylight(ctx, pos, next);
    return true;
  },
  strength: (_ctx, _pos, state) => num(state, 'power'),
};

/** How many players hold a trapped chest open. */
export function openers(ctx: PartContext, pos: BlockPos): number {
  const value = ctx.blockEntity(pos)?.msmOpenedBy;
  return typeof value === 'number' ? value : 0;
}

export const trappedChestPart: Part = {
  family: 'trapped_chest',
  weak: (ctx, pos) => Math.min(openers(ctx, pos), ctx.facts.facts.dust.max),
  strong: (ctx, pos, _state, towards) =>
    towards === 0 ? Math.min(openers(ctx, pos), ctx.facts.facts.dust.max) : 0,
  connects: () => true,
  use(ctx, pos) {
    const data = { ...(ctx.blockEntity(pos) ?? {}) };
    data.msmOpenedBy = openers(ctx, pos) + 1;
    ctx.setBlockEntity(pos, data);
    ctx.notify(pos);
    ctx.line('The trapped chest is opened.');
    return true;
  },
  analog(ctx, pos, state) {
    const slots = slotsAt(ctx, state);
    return slots === undefined ? undefined : fillSignal(ctx, pos, slots);
  },
  strength: (ctx, pos) => Math.min(openers(ctx, pos), ctx.facts.facts.dust.max),
};

export const lightningRodPart: Part = {
  family: 'lightning_rod',
  weak: (ctx, _pos, state) => (on(state, 'powered') ? ctx.facts.facts.dust.max : 0),
  strong: (ctx, _pos, state, towards) =>
    on(state, 'powered') && towards === opposite(dirOf(state.properties.facing) ?? 1)
      ? ctx.facts.facts.dust.max
      : 0,
  connects: () => true,
  update(ctx) {
    if (ctx.facts.thingFacts() !== undefined) return;
    ctx.say('lightning_rod.strike', 'lightning striking a lightning rod happens only in Minecraft');
  },
  settle(ctx, pos, state) {
    if (on(state, 'powered')) ctx.schedule(pos, ctx.facts.facts.timing.lightningRod, 0);
  },
  tick(ctx, pos, state) {
    if (on(state, 'powered')) ctx.set(pos, ctx.with(state, { powered: 'false' }));
  },
  strength: (ctx, _pos, state) => (on(state, 'powered') ? ctx.facts.facts.dust.max : 0),
};
