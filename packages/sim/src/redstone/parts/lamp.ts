/**
 * Lamps and copper bulbs (the B900 spike's R10): a lamp lights at once (`timing.lampOn`) and goes
 * out `timing.lampOff` ticks after its signal goes; a copper bulb switches `lit` on each rising
 * edge of its signal and keeps it, and a comparator reads a lit bulb.
 *
 * @packageDocumentation
 */

import { on, type Part } from './part.js';

export const lampPart: Part = {
  family: 'lamp',
  update(ctx, pos, state) {
    const powered = ctx.bestSignal(pos) > 0;
    const lit = on(state, 'lit');
    const { timing, priorities } = ctx.facts.facts;
    if (lit && !powered) {
      if (!ctx.scheduled(pos)) ctx.schedule(pos, timing.lampOff, priorities.lamp);
    } else if (!lit && powered) {
      if (timing.lampOn <= 0) ctx.set(pos, ctx.with(state, { lit: 'true' }));
      else if (!ctx.scheduled(pos)) ctx.schedule(pos, timing.lampOn, priorities.lamp);
    }
  },
  tick(ctx, pos, state) {
    const powered = ctx.bestSignal(pos) > 0;
    if (on(state, 'lit') && !powered) ctx.set(pos, ctx.with(state, { lit: 'false' }));
    else if (!on(state, 'lit') && powered) ctx.set(pos, ctx.with(state, { lit: 'true' }));
  },
};

export const copperBulbPart: Part = {
  family: 'copper_bulb',
  update(ctx, pos, state) {
    const powered = ctx.bestSignal(pos) > 0;
    if (powered === on(state, 'powered')) return;
    const lit = powered ? !on(state, 'lit') : on(state, 'lit');
    ctx.set(pos, ctx.with(state, { powered: String(powered), lit: String(lit) }));
  },
  analog(ctx, _pos, state) {
    if (!on(state, 'lit')) return 0;
    return (
      ctx.facts.otherReading({ name: 'minecraft:copper_bulb', properties: { lit: 'true' } }) ??
      ctx.facts.facts.dust.max
    );
  },
};
