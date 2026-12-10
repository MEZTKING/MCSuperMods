/**
 * Droppers and dispensers (the B900 spike's R15): on a rising edge of their signal they set
 * `triggered` and fire `timing.dropperDispenser` ticks later. The game picks a random filled slot;
 * the preview takes the first. Where `quasiConnectivity.parts` names the family, power from the
 * block above counts too, on a neighbour update (ADR 0138 D7; not measured yet, R26).
 *
 * What they do with the item (ADR 0149 D4, B1212): where the host gives the project's dispense
 * behaviours (`RedstoneProjectBlocks.dispense`, on a target whose game has them), the item's
 * behaviour is played by `../dispense.ts` (a dropper's own behaviour for a dropper): the first
 * entry that can happen does; items thrown out, arrows and lit TNT are things the engine runs
 * (`things.ts`); placing, lighting, buckets, bottles and containers change the world; the rest is
 * said once. Without them the older preview stays: a dropper puts one item into the container it
 * faces, a dispenser shoots an arrow, and every other item and flight is said.
 *
 * @packageDocumentation
 */

import type { BlockPos, BlockState, Vec3 } from '../../types.js';
import {
  DISPENSE_BUCKETS,
  type DispenseBehaviourRead,
  type DispenseDecision,
  type DispenseFront,
  type DispenseHost,
  decideDispense,
  dispenseTypeWords,
  entryNumber,
  entryOffset,
} from '../dispense.js';
import { fillSignal, insertOne, itemsAt, slotsAt, takeOne } from './hopper.js';
import { type Dir, dirOf, on, type Part, type PartContext, step } from './part.js';
import { forgetQuasi, quasiPower } from './quasi.js';

const DX = [0, 0, 0, 0, -1, 1];
const DY = [-1, 1, 0, 0, 0, 0];
const DZ = [0, 0, -1, 1, 0, 0];

const itemWords = (id: string): string => id.replace('minecraft:', '').replace(/_/g, ' ');
const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * The fire a dispenser lights in front, as the game places it on a floor (B1214's
 * `dispense_fire_and_tnt`): age 0 and no burning side. Fire beside burnable blocks with nothing
 * under it burns on their sides in the game; the preview does not draw those.
 */
const FIRE_PLACED: Readonly<Record<string, string>> = Object.freeze({
  age: '0',
  east: 'false',
  north: 'false',
  south: 'false',
  up: 'false',
  west: 'false',
});

/** The dropper's own behaviour where the facts name none: into a container, else drop. */
const DROPPER_FALLBACK: DispenseBehaviourRead = {
  own: false,
  entries: [
    { type: 'insert_into_container', settings: {} },
    { type: 'drop_item', settings: {} },
  ],
};

/** What stands in `front` (the cell the block faces). */
function frontOf(ctx: PartContext, front: BlockPos): DispenseFront {
  const state = ctx.inBounds(front) ? ctx.get(front) : null;
  const mob = ctx
    .entitiesIn([front.x, front.y, front.z, front.x + 1, front.y + 1, front.z + 1])
    .some((entity) => entity.kind === 'mob' || entity.kind === 'player');
  return {
    block: state?.name,
    properties: state?.properties ?? {},
    container: state !== null && slotsAt(ctx, state) !== undefined,
    mob,
  };
}

/** A point `distance` from the block's middle towards `facing`. */
function outFrom(pos: BlockPos, facing: Dir, distance: number): Vec3 {
  return {
    x: pos.x + 0.5 + (DX[facing] as number) * distance,
    y: pos.y + 0.5 + (DY[facing] as number) * distance,
    z: pos.z + 0.5 + (DZ[facing] as number) * distance,
  };
}

/** Swaps one `from` in the block for one `to`: into the block if it fits, else thrown out. */
function swapItem(ctx: PartContext, pos: BlockPos, from: string, to: string, facing: Dir): void {
  takeOne(ctx, pos, (one) => one === from);
  if (insertOne(ctx, pos, to)) return;
  dropThing(ctx, pos, facing, to);
}

/** An item thrown out of the block's front: a thing that falls (its sideways flight is said). */
function dropThing(ctx: PartContext, pos: BlockPos, facing: Dir, item: string): void {
  const out = outFrom(pos, facing, 0.7);
  // The game lowers the item a little below the middle (more for a side than up or down).
  const at = { ...out, y: out.y - (facing === 0 || facing === 1 ? 0.125 : 0.15625) };
  const motion = {
    x: (DX[facing] as number) * 0.2,
    y: (DY[facing] as number) * 0.2 + (facing === 0 || facing === 1 ? 0 : 0.2),
    z: (DZ[facing] as number) * 0.2,
  };
  ctx.things.summon(ctx, { kind: 'item', pos: at, motion, item });
}

/** Plays the entry `decision` chose (ADR 0149 D4). */
function play(
  ctx: PartContext,
  pos: BlockPos,
  state: BlockState,
  facing: Dir,
  item: string,
  decision: DispenseDecision,
  block: BlockState | null | undefined,
): void {
  const name = ctx.nameOf(state);
  const front = step(pos, facing);
  if (decision.kind === 'nothing') {
    ctx.line(`${capital(name)} clicks: nothing it can do with the ${itemWords(item)} here.`);
    return;
  }
  if (decision.kind === 'said') {
    ctx.line(`${capital(name)} ${dispenseTypeWords(decision.entry.type)}.`);
    ctx.say(
      `dispense.${decision.entry.type}`,
      `a dispenser that ${dispenseTypeWords(decision.entry.type)} (it happens only in Minecraft)`,
    );
    return;
  }
  const { entry } = decision;
  switch (decision.act) {
    case 'drop':
      takeOne(ctx, pos, (one) => one === item);
      ctx.line(`${capital(name)} throws out one ${itemWords(item)}.`);
      dropThing(ctx, pos, facing, item);
      return;
    case 'shoot_arrow':
    case 'shoot_other': {
      takeOne(ctx, pos, (one) => one === item);
      if (decision.act === 'shoot_other') {
        ctx.line(`${capital(name)} shoots out one ${itemWords(item)}.`);
        ctx.say(
          'dispense.projectile',
          'a shot other than an arrow flies only in Minecraft (it is a thing the preview does not run)',
        );
        return;
      }
      ctx.line(`${capital(name)} shoots an arrow.`);
      const at = outFrom(pos, facing, entryNumber(entry, 'scale', 0.7));
      const [ox, oy, oz] = entryOffset(entry);
      const power = entryNumber(entry, 'power', 1.1);
      ctx.things.summon(ctx, {
        kind: 'arrow',
        pos: { x: at.x + ox, y: at.y + oy, z: at.z + oz },
        motion: {
          x: (DX[facing] as number) * power,
          y: (DY[facing] as number) * power + (facing === 0 || facing === 1 ? 0 : 0.1 * power),
          z: (DZ[facing] as number) * power,
        },
      });
      return;
    }
    case 'place': {
      takeOne(ctx, pos, (one) => one === item);
      ctx.set(front, block ?? { name: item, properties: {} });
      ctx.line(`${capital(name)} places ${itemWords(item)}.`);
      return;
    }
    case 'fire':
      // The game's fire as placed on a floor: age 0, burning on no side (B1214's parity case).
      ctx.set(front, { name: 'minecraft:fire', properties: FIRE_PLACED });
      ctx.line(`${capital(name)} sets fire in front.`);
      ctx.say('dispense.fire', 'fire burning and spreading, and the flint wearing down');
      return;
    case 'light': {
      const lit = ctx.get(front);
      if (lit !== null) ctx.set(front, ctx.with(lit, { lit: 'true' }));
      ctx.line(`${capital(name)} lights ${lit === null ? 'it' : ctx.nameOf(lit)}.`);
      return;
    }
    case 'prime_tnt': {
      const tnt = ctx.get(front);
      if (tnt !== null) ctx.things.prime(ctx, front, tnt);
      return;
    }
    case 'spawn_tnt':
      takeOne(ctx, pos, (one) => one === item);
      ctx.line(`${capital(name)} places lit TNT.`);
      ctx.things.summon(ctx, {
        kind: 'tnt',
        pos: { x: front.x + 0.5, y: front.y, z: front.z + 0.5 },
      });
      return;
    case 'fill_bucket': {
      const liquid = ctx.get(front);
      const filled =
        liquid?.name === 'minecraft:lava' ? DISPENSE_BUCKETS.lava : DISPENSE_BUCKETS.water;
      ctx.set(front, null);
      swapItem(ctx, pos, item, filled, facing);
      ctx.line(`${capital(name)} scoops up the ${itemWords(liquid?.name ?? 'water')}.`);
      return;
    }
    case 'empty_bucket': {
      const lava = item === DISPENSE_BUCKETS.lava;
      ctx.set(front, {
        name: lava ? 'minecraft:lava' : 'minecraft:water',
        properties: { level: '0' },
      });
      swapItem(ctx, pos, item, DISPENSE_BUCKETS.empty, facing);
      ctx.line(`${capital(name)} pours out the ${lava ? 'lava' : 'water'}.`);
      return;
    }
    case 'fill_bottle':
      swapItem(ctx, pos, item, DISPENSE_BUCKETS.waterBottle, facing);
      ctx.line(`${capital(name)} fills a bottle with water.`);
      return;
    case 'insert': {
      takeOne(ctx, pos, (one) => one === item);
      const target = ctx.get(front);
      if (!insertOne(ctx, front, item)) insertOne(ctx, pos, item);
      else
        ctx.line(
          `${capital(name)} puts one ${itemWords(item)} into ${target === null ? 'it' : ctx.nameOf(target)}.`,
        );
      return;
    }
  }
}

/** The older preview, for a target without dispense behaviours. */
function playOlder(
  ctx: PartContext,
  pos: BlockPos,
  family: 'dropper' | 'dispenser',
  name: string,
  id: string,
  target: BlockPos,
): void {
  const targetState = ctx.get(target);
  if (family === 'dropper' && targetState !== null && slotsAt(ctx, targetState) !== undefined) {
    takeOne(ctx, pos, (one) => one === id);
    if (!insertOne(ctx, target, id)) insertOne(ctx, pos, id);
    else ctx.line(`${name} puts one ${itemWords(id)} into ${ctx.nameOf(targetState)}.`);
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
    ctx.line(`${name} throws out one ${itemWords(id)}.`);
    ctx.say(
      'dispenser.other',
      'what a dispenser does with an item other than an arrow happens only in Minecraft',
    );
  } else {
    ctx.line(`${name} throws out one ${itemWords(id)}.`);
    ctx.say(
      'dropper.item',
      'an item a dropper throws out flies only in Minecraft (it is a thing, not a block)',
    );
  }
}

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
      const facing = dirOf(state.properties.facing) ?? 2;
      const target = step(pos, facing);
      const host: DispenseHost | undefined = ctx.project?.dispense?.();
      if (host === undefined) {
        playOlder(ctx, pos, family, name, id, target);
        return;
      }
      const behaviour =
        family === 'dropper'
          ? (host.book.dropper() ?? DROPPER_FALLBACK)
          : host.book.behaviourOf(id);
      const block = host.blockOf(id);
      const decision = decideDispense(behaviour, id, frontOf(ctx, target), block);
      play(ctx, pos, state, facing, id, decision, block);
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
