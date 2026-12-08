/**
 * Droppers and dispensers (the B900 spike's R15): on a rising edge of their signal they set
 * `triggered` and fire `timing.dropperDispenser` ticks later: a dropper puts one item into the
 * container it faces; a dispenser shoots an arrow. The game picks a random filled slot; the
 * preview takes the first. Items thrown out and the arrow's flight are things (RL1), said; every
 * other dispenser behaviour is said. Where `quasiConnectivity.parts` names the family, power from
 * the block above counts too, on a neighbour update (ADR 0138 D7; not measured yet, R26).
 *
 * @packageDocumentation
 */

import { fillSignal, insertOne, itemsAt, slotsAt, takeOne } from './hopper.js';
import { dirOf, on, type Part, step } from './part.js';
import { forgetQuasi, quasiPower } from './quasi.js';

function makePart(family: 'dropper' | 'dispenser'): Part {
  return {
    family,
    update(ctx, pos, state) {
      const triggered = on(state, 'triggered');
      // Power from above counts where the facts name the family (ADR 0138 D7, `quasi.ts`).
      const { powered } = quasiPower(ctx, pos, family, ctx.bestSignal(pos) > 0, triggered);
      if (powered && !triggered) {
        ctx.schedule(pos, ctx.facts.facts.timing.dropperDispenser, 0);
        ctx.set(pos, ctx.with(state, { triggered: 'true' }));
      } else if (!powered && triggered) ctx.set(pos, ctx.with(state, { triggered: 'false' }));
    },
    tick(ctx, pos, state) {
      const first = itemsAt(ctx, pos).find((one) => one.stack.count > 0);
      const name = ctx.nameOf(state);
      if (first === undefined) {
        ctx.line(`${name} clicks: it is empty.`);
        return;
      }
      const id = first.stack.id;
      const target = step(pos, dirOf(state.properties.facing) ?? 2);
      const targetState = ctx.get(target);
      if (family === 'dropper' && targetState !== null && slotsAt(ctx, targetState) !== undefined) {
        takeOne(ctx, pos, (one) => one === id);
        if (!insertOne(ctx, target, id)) insertOne(ctx, pos, id);
        else
          ctx.line(
            `${name} puts one ${id.replace('minecraft:', '').replace(/_/g, ' ')} into ${ctx.nameOf(targetState)}.`,
          );
        return;
      }
      takeOne(ctx, pos, (one) => one === id);
      if (family === 'dispenser' && id === 'minecraft:arrow') {
        ctx.line(`${name} shoots an arrow.`);
        ctx.say(
          'dispenser.arrow',
          'an arrow shot by a dispenser flies only in Minecraft (it is a thing, not a block)',
        );
      } else if (family === 'dispenser') {
        ctx.line(`${name} throws out one ${id.replace('minecraft:', '').replace(/_/g, ' ')}.`);
        ctx.say(
          'dispenser.other',
          'what a dispenser does with an item other than an arrow happens only in Minecraft',
        );
      } else {
        ctx.line(`${name} throws out one ${id.replace('minecraft:', '').replace(/_/g, ' ')}.`);
        ctx.say(
          'dropper.item',
          'an item a dropper throws out flies only in Minecraft (it is a thing, not a block)',
        );
      }
    },
    analog(ctx, pos, state) {
      const slots = slotsAt(ctx, state);
      return slots === undefined ? undefined : fillSignal(ctx, pos, slots);
    },
    removed(ctx, pos) {
      forgetQuasi(ctx, pos);
    },
  };
}

export const dropperPart = makePart('dropper');
export const dispenserPart = makePart('dispenser');
