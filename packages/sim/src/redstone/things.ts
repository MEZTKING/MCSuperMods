/**
 * Simple things in the redstone area (ADR 0138 D13 as accepted after the spike, the B1076 spike's
 * R37; plan brief B1084), each run only where R37 found the game the same in every run:
 *
 * - **Items and arrows** fall straight down and press what they fall into: a plate, a wooden
 *   button (arrows only), a target block (arrows only), tripwire string. Each moves in the
 *   entities phase with the game's motion numbers below; a part a thing moves into feels it in
 *   that thing's own move, so of three items landing in the same tick a light weighted plate
 *   counts the first and finds the rest at its next recheck (`things_items`). Where they land
 *   they lie until they are taken out (`kill`). Sideways flight is not run (RL15): only the
 *   downward part of a thing's motion is.
 * - **A minecart** stands where it was put (a detector rail under it is powered while it stands
 *   there and lets go at its next recheck after it is gone); rolling is not run (RL15).
 * - **Lit TNT** explodes `things.tntFuseTicks` after it was lit (or after its own `fuse`); the
 *   blocks the explosion breaks and the things it throws are random in the game and are said,
 *   not run (R37, RL15).
 * - **A lightning bolt** strikes the block under it in its first tick: a lightning rod gives 15
 *   for `things.lightningRodTicks`. Fire and harm are said.
 * - **A killed mob's body** stays `things.mobBodyTicks` (a plate under it holds until its next
 *   recheck after the body is gone); the mob's drops are random in the game and are said (R37).
 *
 * **Game events** (ADR 0138 D21 as amended, the B1184 probe's R50; plan brief B1089): each thing
 * sends what the game sends, to the sensors (`vibrations.ts`): an item's first landing
 * `hit_ground` and an arrow's `projectile_land` (on the block it lands on, for dampening; an
 * item the host names, `item`, for the dampening items), a summoned arrow's `projectile_shoot`
 * after its first move, TNT lit by redstone `prime_fuse` and its explosion `explode`, a bolt's
 * `lightning_strike`, and a thing taken out `entity_die`. A resting item's repeated landings, which
 * one target's game sends, are not sent (RL21); a minecart does not roll, so it sends no steps
 * (RL15).
 *
 * The motion numbers are the game's, as approximations in one place (the package's rule for
 * movement numbers); `things.test.ts` pins them to each target's measured `things` facts (an
 * item from 2 above lands on a plate after `itemFallFrom2Ticks`, an arrow after
 * `arrowToPlateTicks`, `arrowToButtonTicks` and `arrowToTargetTicks`).
 *
 * @packageDocumentation
 */

import type { RedstoneThingFacts } from '@msm/plugin-api';
import type { BlockPos, BlockState, Box } from '../types.js';
import type { PartContext } from './parts/part.js';
import type {
  RedstoneEntity,
  RedstoneThingKind,
  RedstoneThingSummon,
  RedstoneThingView,
} from './types.js';
import { sendGameEvent } from './vibrations.js';

/**
 * A summon with the item a dropped item is (`minecraft:white_wool`), when the host knows it: a
 * dampening item's landing is not heard (R52).
 */
type SummonWithItem = RedstoneThingSummon & { readonly item?: string };

/** An item's fall a tick: gravity first, then drag (the game's item motion; approximations). */
export const ITEM_GRAVITY = 0.04;
export const ITEM_DRAG = 0.98;
/** An arrow's flight a tick: it moves, then drag, then gravity (the game's arrow motion). */
export const ARROW_GRAVITY = 0.05;
export const ARROW_DRAG = 0.99;

/** The size of each kind of thing in blocks (width, height). */
const SIZES: Readonly<Record<Exclude<RedstoneThingKind, 'body'>, readonly [number, number]>> = {
  item: [0.25, 0.25],
  arrow: [0.5, 0.5],
  minecart: [0.98, 0.7],
  tnt: [0.98, 0.98],
  lightning_bolt: [0, 0],
};

/**
 * Part families a falling thing passes through (no collision box: B910's shapes in
 * `blocks/shapes.ts`): it lands on the block under them.
 */
const NO_COLLISION: ReadonlySet<string> = new Set([
  'dust',
  'torch',
  'lever',
  'button',
  'plate',
  'rail',
  'tripwire',
]);

/** One thing the engine runs. */
interface Thing {
  readonly id: string;
  readonly kind: RedstoneThingKind;
  readonly width: number;
  readonly height: number;
  x: number;
  y: number;
  z: number;
  /** Its downward speed now (blocks a tick, negative falling). */
  vy: number;
  /** Lies still: landed, a minecart, a body. */
  still: boolean;
  /** The tick it is gone (a body), explodes (lit TNT) or fades (a bolt that struck). */
  until?: number;
  /** A lightning bolt that has struck. */
  struck?: boolean;
  /** An arrow that has made its first move (its shot is sent then, R50). */
  shot?: boolean;
  /** The item a dropped item is, when the host named it. */
  readonly item?: string;
}

function boxOf(thing: Thing): Box {
  const half = thing.width / 2;
  return [
    thing.x - half,
    thing.y,
    thing.z - half,
    thing.x + half,
    thing.y + thing.height,
    thing.z + half,
  ];
}

const cellOf = (x: number, y: number, z: number): BlockPos => ({
  x: Math.floor(x),
  y: Math.floor(y),
  z: Math.floor(z),
});

/**
 * The strength of a target hit at `(fx, fz)` on its top face (0 to 1 each): the facts' centre
 * strength scaled by how near the hit is to the face's middle, at least 1 (`target.measured`:
 * 0.0 from the middle gives 15, 0.3 gives 6, 0.47 gives 1).
 */
export function targetStrength(centre: number, fx: number, fz: number): number {
  const off = Math.max(Math.abs(fx - 0.5), Math.abs(fz - 0.5));
  const share = Math.min(1, Math.max(0, (0.5 - off) / 0.5));
  return Math.max(1, Math.ceil(centre * share));
}

/** The things of one engine's area (see the file's comment). */
export class RedstoneThings {
  private readonly list = new Map<string, Thing>();
  private made = 0;
  /** The engine the things last ran in, for the events of a thing taken out. */
  private host: PartContext | undefined;

  /** The things facts, or `undefined` (the target runs no things). */
  private factsOf(ctx: PartContext): RedstoneThingFacts | undefined {
    return ctx.facts.thingFacts();
  }

  /** A thing comes into the area; returns its id, or `undefined` when none is run. */
  summon(ctx: PartContext, summon: SummonWithItem): string | undefined {
    this.host = ctx;
    const facts = this.factsOf(ctx);
    if (facts === undefined) {
      ctx.say(
        'things.none',
        'items, arrows, minecarts, lit TNT and lightning in the redstone area happen only in Minecraft',
      );
      return undefined;
    }
    const id = summon.id ?? `thing-${++this.made}`;
    const [width, height] = SIZES[summon.kind];
    const motion = summon.motion ?? { x: 0, y: 0, z: 0 };
    if (motion.x !== 0 || motion.z !== 0) {
      ctx.say(
        'things.sideways',
        'things flying sideways (the preview lets them fall straight down, RL15)',
      );
    }
    const thing: Thing = {
      id,
      kind: summon.kind,
      width,
      height,
      x: summon.pos.x,
      y: summon.pos.y,
      z: summon.pos.z,
      vy: motion.y,
      still: summon.kind === 'minecart',
      ...(summon.item === undefined ? {} : { item: summon.item }),
    };
    if (summon.kind === 'tnt') {
      // The fuse counts down in the entities phase from this tick on: a fuse of `f` explodes
      // `f - 1` ticks later; TNT lit by redstone explodes `tntFuseTicks` later (R37).
      thing.until = ctx.stamp + (summon.fuse === undefined ? facts.tntFuseTicks : summon.fuse - 1);
      ctx.line('The TNT is lit.');
    }
    if (summon.kind === 'minecart') {
      ctx.say(
        'things.minecart',
        'a minecart rolling along its rails or falling (the preview keeps it where it was put, RL15)',
      );
    }
    this.list.delete(id);
    this.list.set(id, thing);
    return id;
  }

  /** TNT at `pos` is lit by redstone: the block goes and the fuse starts (R37). */
  prime(ctx: PartContext, pos: BlockPos, state: BlockState): void {
    ctx.set(pos, null);
    sendGameEvent(ctx, 'prime_fuse', { x: pos.x + 0.5, y: pos.y + 0.5, z: pos.z + 0.5 });
    if (this.factsOf(ctx) === undefined) {
      ctx.line(`${capital(ctx.nameOf(state))} is lit.`);
      ctx.say('tnt.explode', 'lit TNT and its explosion happen only in Minecraft');
      return;
    }
    this.summon(ctx, { kind: 'tnt', pos: { x: pos.x + 0.5, y: pos.y, z: pos.z + 0.5 } });
  }

  /** A killed mob's body with its box: it stays `mobBodyTicks`; its drops are said (R37). */
  bodyLeft(ctx: PartContext, box: Box): void {
    const facts = this.factsOf(ctx);
    if (facts === undefined) return;
    ctx.say(
      'things.drops',
      "a killed mob's drops (random in the game, R37); its body stays as long as in Minecraft",
    );
    const id = `body-${++this.made}`;
    this.list.set(id, {
      id,
      kind: 'body',
      width: box[3] - box[0],
      height: box[4] - box[1],
      x: (box[0] + box[3]) / 2,
      y: box[1],
      z: (box[2] + box[5]) / 2,
      vy: 0,
      still: true,
      until: ctx.stamp + facts.mobBodyTicks,
    });
  }

  /** Takes a thing out; returns whether there was one. A thing taken out dies (`entity_die`). */
  remove(id: string): boolean {
    const thing = this.list.get(id);
    if (thing === undefined) return false;
    this.list.delete(id);
    this.died(thing);
    return true;
  }

  /** Takes every thing of a kind out; returns how many. */
  removeKind(kind: RedstoneThingKind): number {
    let count = 0;
    for (const [id, thing] of this.list) {
      if (thing.kind !== kind) continue;
      this.list.delete(id);
      this.died(thing);
      count += 1;
    }
    return count;
  }

  /** The things that press plates and trip strings now (lit TNT and bolts do not). */
  entities(stamp: number): RedstoneEntity[] {
    const out: RedstoneEntity[] = [];
    for (const thing of this.list.values()) {
      if (thing.kind === 'tnt' || thing.kind === 'lightning_bolt') continue;
      if (thing.kind === 'body' && thing.until !== undefined && stamp >= thing.until) continue;
      out.push({ kind: thing.kind === 'body' ? 'mob' : thing.kind, box: boxOf(thing) });
    }
    return out;
  }

  /** How many things there are. */
  get size(): number {
    return this.list.size;
  }

  /** The things for the view. */
  views(stamp: number): RedstoneThingView[] {
    const out: RedstoneThingView[] = [];
    for (const thing of this.list.values()) {
      out.push({
        id: thing.id,
        kind: thing.kind,
        pos: { x: thing.x, y: thing.y, z: thing.z },
        box: boxOf(thing),
        still: thing.still,
        ...(thing.kind === 'tnt' && thing.until !== undefined
          ? { fuseLeft: Math.max(0, thing.until - stamp) }
          : {}),
      });
    }
    return out;
  }

  /** The entities phase: every thing takes its tick, in the order they came. */
  tick(ctx: PartContext): void {
    if (this.list.size === 0) return;
    this.host = ctx;
    for (const thing of [...this.list.values()]) {
      if (!this.list.has(thing.id)) continue;
      switch (thing.kind) {
        case 'body':
          if (thing.until !== undefined && ctx.stamp >= thing.until) this.list.delete(thing.id);
          break;
        case 'item':
        case 'arrow':
          if (!thing.still) this.move(ctx, thing);
          break;
        case 'tnt':
          if (thing.until !== undefined && ctx.stamp >= thing.until) this.explode(ctx, thing);
          break;
        case 'lightning_bolt':
          if (!thing.struck) this.strike(ctx, thing);
          else if (thing.until !== undefined && ctx.stamp >= thing.until) {
            this.list.delete(thing.id);
          }
          break;
        default:
          break;
      }
    }
  }

  /** Forgets every thing (the engine is reset). */
  clear(): void {
    this.list.clear();
  }

  /** Who sends a thing's events (R50). */
  private sourceOf(thing: Thing) {
    return {
      kind: 'thing' as const,
      ...(thing.kind === 'body' ? {} : { thing: thing.kind }),
      ...(thing.item === undefined ? {} : { item: thing.item }),
      id: thing.id,
    };
  }

  /** A thing taken out sends `entity_die` where it was (R47's plate item). */
  private died(thing: Thing): void {
    if (this.host === undefined || thing.kind === 'body' || thing.kind === 'lightning_bolt') return;
    sendGameEvent(
      this.host,
      'entity_die',
      { x: thing.x, y: thing.y, z: thing.z },
      this.sourceOf(thing),
    );
  }

  // ---------------------------------------------------------------------------------------------

  /** One tick of an item's or arrow's fall (see the file's comment). */
  private move(ctx: PartContext, thing: Thing): void {
    let dy: number;
    if (thing.kind === 'item') {
      thing.vy -= ITEM_GRAVITY;
      dy = thing.vy;
      thing.vy *= ITEM_DRAG;
    } else {
      dy = thing.vy;
      thing.vy = thing.vy * ARROW_DRAG - ARROW_GRAVITY;
    }
    const from = thing.y;
    let to = from + dy;
    let landedOn: BlockPos | undefined;
    if (dy < 0) {
      for (let cy = Math.floor(from); cy >= Math.floor(to) - 1; cy--) {
        const cell = cellOf(thing.x, cy, thing.z);
        const top = this.topOf(ctx, cell);
        if (top === undefined) continue;
        const surface = cy + top;
        if (surface <= from + 1e-9 && surface > to) {
          to = surface;
          landedOn = cell;
          break;
        }
      }
    }
    thing.y = to;
    if (thing.kind === 'arrow' && thing.shot !== true) {
      // A summoned arrow's shot, from where its first move takes it (R50).
      thing.shot = true;
      sendGameEvent(ctx, 'projectile_shoot', { x: thing.x, y: thing.y, z: thing.z });
    }
    if (landedOn !== undefined) {
      thing.still = true;
      thing.vy = 0;
      const state = ctx.inBounds(landedOn) ? ctx.get(landedOn) : null;
      // Its first landing, on the block it lands on (R50; the repeats one target sends are not, RL21).
      sendGameEvent(
        ctx,
        thing.kind === 'arrow' ? 'projectile_land' : 'hit_ground',
        { x: thing.x, y: thing.y, z: thing.z },
        this.sourceOf(thing),
        state,
      );
      if (thing.kind === 'arrow' && state !== null && ctx.facts.familyOf(state.name) === 'target') {
        this.hitTarget(ctx, landedOn, state, thing);
      }
    }
    this.touch(ctx, thing);
  }

  /**
   * The parts in the cells a thing is in feel it at once (the game's "inside" check during the
   * thing's own move): a plate, a wooden button, a string, a detector rail.
   */
  private touch(ctx: PartContext, thing: Thing): void {
    const box = boxOf(thing);
    const bottom = Math.floor(box[1]);
    const top = Math.floor(box[4] - 1e-9);
    for (let cy = bottom; cy <= top; cy++) {
      const cell = cellOf(thing.x, cy, thing.z);
      if (!ctx.inBounds(cell)) continue;
      const state = ctx.get(cell);
      if (state === null) continue;
      ctx.partAt(state)?.entities?.(ctx, cell, state);
    }
  }

  /** How high a falling thing stands in `cell` (0 to 1), or `undefined` to fall through it. */
  private topOf(ctx: PartContext, cell: BlockPos): number | undefined {
    // Under the area is its floor (Try it's invisible floor at y 0, limit L15).
    if (!ctx.inBounds(cell)) return cell.y < 0 ? 1 : undefined;
    const state = ctx.get(cell);
    if (state === null || state.name === 'minecraft:moving_piston') return undefined;
    const family = ctx.facts.familyOf(state.name);
    if (family !== undefined && NO_COLLISION.has(family)) return undefined;
    return 1;
  }

  /** An arrow lands on a target's top: it gives its strength for `targetArrowTicks` (R37). */
  private hitTarget(ctx: PartContext, pos: BlockPos, state: BlockState, thing: Thing): void {
    if (ctx.scheduled(pos)) return;
    const facts = this.factsOf(ctx);
    const strength = targetStrength(
      ctx.facts.facts.target.centre,
      thing.x - Math.floor(thing.x),
      thing.z - Math.floor(thing.z),
    );
    ctx.set(pos, ctx.with(state, { power: String(strength) }));
    ctx.schedule(pos, facts?.targetArrowTicks ?? ctx.facts.facts.timing.targetArrow, 0);
    ctx.line(`An arrow hits the target (strength ${strength}).`);
  }

  /** A lightning bolt strikes the block under it (R37). */
  private strike(ctx: PartContext, thing: Thing): void {
    thing.struck = true;
    thing.until = ctx.stamp + 1;
    const cell = cellOf(thing.x, thing.y - 1e-6, thing.z);
    const state = ctx.inBounds(cell) ? ctx.get(cell) : null;
    sendGameEvent(
      ctx,
      'lightning_strike',
      { x: thing.x, y: thing.y, z: thing.z },
      this.sourceOf(thing),
    );
    ctx.say(
      'things.lightning',
      'lightning setting fire and hurting things happens only in Minecraft',
    );
    if (state === null || ctx.facts.familyOf(state.name) !== 'lightning_rod') {
      ctx.line('Lightning strikes.');
      return;
    }
    const facts = this.factsOf(ctx);
    ctx.set(cell, ctx.with(state, { powered: 'true' }));
    ctx.unschedule(cell);
    ctx.schedule(cell, facts?.lightningRodTicks ?? ctx.facts.facts.timing.lightningRod, 0);
    ctx.line('Lightning strikes the lightning rod.');
  }

  /** Lit TNT explodes; what it breaks is said (random in the game, R37). */
  private explode(ctx: PartContext, thing: Thing): void {
    this.list.delete(thing.id);
    sendGameEvent(ctx, 'explode', { x: thing.x, y: thing.y, z: thing.z }, this.sourceOf(thing));
    ctx.line('The TNT explodes.');
    ctx.say(
      'tnt.crater',
      'the blocks lit TNT breaks and the things it throws (random in the game, R37)',
    );
  }
}

function capital(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
