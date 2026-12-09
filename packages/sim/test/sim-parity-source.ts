/**
 * The step reader of `sim-parity.test.ts` for scenarios with `"source": true` (B1175, ADR 0147 D17
 * as amended by A3, A6, A7 and A11): the scenario plays in Try it's own `LocalWorldSource`, as the
 * app runs it, with the target's measured preview facts (`Target.loadPreviewFacts`) and, where
 * the Loom cache holds the target's client jar, vanilla's recipes and item tags read from it at
 * test time (never kept). A scenario with `"vanilla_data": true` needs them and is skipped
 * without the jar. `MsmSimParityGameTest` plays the same scenarios with its mock player ticked
 * once a game tick, as the server ticks a connected player.
 *
 * The player is parked where the GameTest parks its mock player (scenario 4.5, 8, 4.5), flying so
 * it stays there; a step's look is set on the player before its click. Steps:
 *
 * - `place`, `use`, `break`, `command` (with `as`) and `wait`: as the source's own actions and
 *   ticks; `use` with `item` holds that item (a portal's igniter lights its frame there).
 * - `hit`: the player hits the first mob of `entity` with what the main hand holds (a weapon is
 *   taken with `hold` a tick or more before, as the game applies its damage only once a tick has
 *   seen it): its life (B1167) runs the measured hurt window and attack cooldown.
 * - `hold`: `item` (or nothing) in the main hand or, with `hand: "off"`, the off hand.
 * - `wear`: `item` into its own armour slot; without `item`, `slot` is emptied.
 * - `stand`: the player stands at the block's bottom centre.
 * - `give`: `count` of `item` into "Your items" (the hotbar).
 * - `click`: a click in the open screen (`where` `screen` or `hotbar`, `slot` a number or
 *   `result`, `button`, `shift`), opened by a `use` with an empty hand; `close` closes it.
 * - `age`: every weathering block gets one random tick whose rolls all pass (the GameTest gives
 *   each ageing block in the area a random tick with a random source that always gives 0), so
 *   the neighbour rule and the next stage are compared, never the odds.
 *
 * Checks (`expect`), besides `blocks` and `shapes`:
 *
 * - `light`: block and sky light at cells, read only on a `wait` of at least two ticks, after a
 *   settle (A3: never at an exact tick; the GameTest waits for the light engine).
 * - `mobs`: the health of the one mob of each listed type (`null` once there is none).
 * - `items`: a container's slot (`minecraft:air` and 0 for an empty one).
 * - `screen` and `hotbar`: the open screen's slots (`result` for the crafting result) and the
 *   hotbar's.
 * - `fired`: on a `wait`, how many times an item's event fired during it and the ticks between
 *   the firings (A11: the count in a window and the phase, never the absolute tick). The events a
 *   `fired` check names are left out of the scenario's `events` and `actions`.
 * - `dimension`: the dimension the player is in (a travel the source asks for counts as arrived;
 *   the view builds the destination in the app).
 *
 * A scenario with `"survival": true` has a survival player in the game (the portal wait); Try it's
 * travel always waits the survival time, so the flag changes nothing here.
 */
import type { Json, PreviewFacts, Target } from '@msm/plugin-api';
import {
  type BlockPos,
  containerItems,
  type DataLookup,
  type Face,
  LocalWorldSource,
  PLAYER,
  type SimFiles,
  type TraceEntry,
} from '../src/index.js';

export type Triple = readonly [number, number, number];

/** A slot as the scenarios write it: `minecraft:air` and 0 for an empty one. */
export interface SlotExpectation {
  readonly slot: number | 'result';
  readonly item: string;
  readonly count: number;
}

export interface SourceExpectations {
  readonly light?: readonly {
    readonly pos: Triple;
    readonly block: number;
    readonly sky: number;
  }[];
  readonly mobs?: readonly { readonly entity: string; readonly health: number | null }[];
  readonly items?: readonly (SlotExpectation & { readonly pos: Triple })[];
  readonly screen?: readonly SlotExpectation[];
  readonly hotbar?: readonly SlotExpectation[];
  readonly fired?: readonly {
    readonly owner: string;
    readonly event: string;
    readonly count: number;
    readonly gaps: readonly number[];
  }[];
  readonly dimension?: string;
}

/** The steps only a source scenario has. */
export type SourceStep =
  | { readonly step: 'hit'; readonly entity: string }
  | { readonly step: 'hold'; readonly item?: string; readonly hand?: 'main' | 'off' }
  | {
      readonly step: 'wear';
      readonly item?: string;
      readonly slot?: 'head' | 'chest' | 'legs' | 'feet';
    }
  | { readonly step: 'stand'; readonly pos: Triple }
  | { readonly step: 'give'; readonly item: string; readonly count: number }
  | {
      readonly step: 'click';
      readonly where: 'screen' | 'hotbar';
      readonly slot: number | 'result';
      readonly button: 'left' | 'right';
      readonly shift: boolean;
    }
  | { readonly step: 'close' }
  | { readonly step: 'age' };

/** A step as the source plays it (the shared steps' fields that matter here). */
export type AnyStep = { readonly expect?: SourceExpectations } & (
  | SourceStep
  | {
      readonly step: 'place';
      readonly block: string;
      readonly pos: Triple;
      readonly face: Face;
      readonly hit: Triple;
      readonly yaw: number;
      readonly pitch: number;
    }
  | {
      readonly step: 'use';
      readonly pos: Triple;
      readonly yaw: number;
      readonly pitch?: number;
      readonly face?: Face;
      readonly hit?: Triple;
      readonly item?: string;
    }
  | { readonly step: 'step_on'; readonly pos: Triple }
  | { readonly step: 'wait'; readonly ticks: number }
  | { readonly step: 'break'; readonly pos: Triple }
  | { readonly step: 'command'; readonly command: string; readonly as?: 'player' }
);

/** Where the GameTest parks its mock player: above the scenario's area. */
const PARK = { x: 4.5, y: 8, z: 4.5 };

/** Ticks a light check waits at the least: a settle is two ticks with no change (A3). */
export const LIGHT_SETTLE_TICKS = 2;

const toPos = ([x, y, z]: Triple): BlockPos => ({ x, y, z });

/** The centre of a face, in block units from the block's corner (as the GameTest's default). */
function faceCentre(face: Face): { x: number; y: number; z: number } {
  const step: Record<Face, Triple> = {
    up: [0, 1, 0],
    down: [0, -1, 0],
    north: [0, 0, -1],
    south: [0, 0, 1],
    west: [-1, 0, 0],
    east: [1, 0, 0],
  };
  const [x, y, z] = step[face];
  return { x: 0.5 + x * 0.5, y: 0.5 + y * 0.5, z: 0.5 + z * 0.5 };
}

const sameStack = (want: SlotExpectation, got: { id: string; count: number } | null | undefined) =>
  want.item === 'minecraft:air'
    ? got === null || got === undefined || got.count <= 0
    : got !== null && got !== undefined && got.id === want.item && got.count === want.count;

const stackText = (got: { id: string; count: number } | null | undefined): string =>
  got === null || got === undefined ? 'minecraft:air 0' : `${got.id} ${got.count}`;

/** What the source needs beyond the lowered files. */
export interface SourceSetup {
  readonly files: SimFiles;
  readonly target: Target;
  readonly facts: PreviewFacts;
  readonly vanilla?: { readonly recipes: Record<string, Json>; readonly data: DataLookup };
}

/** One source scenario being played. */
export class SourceArea {
  readonly source: LocalWorldSource;
  private readonly firedNames = new Set<string>();
  /** The dimension the player is in: where the last travel went. */
  private dimension = 'minecraft:overworld';

  constructor(setup: SourceSetup, firedNames: readonly string[]) {
    this.source = new LocalWorldSource({
      files: setup.files,
      target: setup.target as never,
      seed: 1,
      logLimit: 10_000,
      chance: 'always',
      ...(setup.vanilla === undefined ? {} : { vanillaData: setup.vanilla.data }),
    });
    const s = this.source;
    s.setStateFacts(setup.facts);
    s.screenItems.setVanillaRecipes(setup.vanilla === undefined ? 'none' : setup.vanilla.recipes);
    // The igniters light frames from the hand (B1169); the view attaches this host in the app.
    s.travel.attach({
      world: s.world,
      catalogue: () => s.catalogue,
      player: s.player,
      log: s.log,
      defaultDelay: () => 80,
      coordinateScale: () => 1,
    });
    s.player.setFlying(true);
    s.player.teleport(PARK);
    for (const name of firedNames) this.firedNames.add(name);
    s.onTravel((travel) => {
      this.dimension = travel.dimension;
    });
  }

  /** The player looks at `yaw` and `pitch` for the next click, staying parked. */
  private look(yaw: number, pitch: number): void {
    const s = this.source;
    const input = {
      forward: 0,
      strafe: 0,
      jump: false,
      sneak: false,
      toggleFly: false,
      yaw,
      pitch,
    } as const;
    s.act({ type: 'move', ...input });
    const at = s.player.position;
    s.player.step(input);
    s.player.teleport(at);
  }

  /** Plays one step; a line on what it did, for a failure message. */
  play(step: AnyStep): string {
    const s = this.source;
    switch (step.step) {
      case 'place': {
        this.look(step.yaw, step.pitch);
        const [hx, hy, hz] = step.hit;
        s.act({
          type: 'place',
          pos: toPos(step.pos),
          face: step.face,
          hit: { x: hx, y: hy, z: hz },
          block: step.block,
        });
        return 'placed';
      }
      case 'use': {
        this.look(step.yaw, step.pitch ?? 0);
        const face = step.face ?? 'up';
        const hit =
          step.hit === undefined
            ? faceCentre(face)
            : { x: step.hit[0], y: step.hit[1], z: step.hit[2] };
        s.act({
          type: 'use',
          pos: toPos(step.pos),
          face,
          hit,
          ...(step.item === undefined ? {} : { item: step.item }),
        });
        return step.item === undefined ? 'used by hand' : `used with ${step.item}`;
      }
      case 'break':
        s.act({ type: 'break', pos: toPos(step.pos) });
        return 'broken';
      case 'step_on':
        throw new Error('A source scenario has no step_on step.');
      case 'command': {
        const done = s.functions.runLine(step.command, {
          as: step.as === 'player' ? PLAYER : null,
          at: { x: 0, y: 0, z: 0 },
          quiet: true,
        });
        const did = `${done.result}${done.answer.length === 0 ? '' : `: ${done.answer.join(' ')}`}`;
        if (done.result !== 'ran') throw new Error(`the command did not run (${did})`);
        return did;
      }
      case 'wait':
        for (let i = 0; i < step.ticks; i += 1) s.tick();
        return `waited ${step.ticks} ticks`;
      case 'hit': {
        const mob = s.entities.snapshots().find((one) => one.type === step.entity);
        if (mob === undefined) return `no ${step.entity} to hit`;
        // The view sends the main hand's item with every click, as here.
        const item = s.held.main;
        s.act({ type: 'hit', entity: mob.id, ...(item === undefined ? {} : { item }) });
        return `hit ${step.entity} with ${item ?? 'the hand'}`;
      }
      case 'hold':
        if (step.hand === 'off') s.held.setOff(step.item);
        else s.held.select(step.item);
        return `held ${step.item ?? 'nothing'}`;
      case 'wear':
        if (step.item !== undefined) return `wore it in ${s.held.wear(step.item) ?? 'no slot'}`;
        if (step.slot !== undefined) s.held.takeOff(step.slot);
        return 'took it off';
      case 'stand': {
        const [x, y, z] = step.pos;
        s.player.teleport({ x: x + 0.5, y, z: z + 0.5 });
        return 'stood there';
      }
      case 'give':
        s.inventory.give(step.item, step.count);
        return `given ${step.count} ${step.item}`;
      case 'click':
        s.act({
          type: 'screen',
          click: { where: step.where, slot: step.slot, button: step.button, shift: step.shift },
        });
        return `clicked ${step.where} ${step.slot}`;
      case 'close':
        s.closeScreen();
        return 'closed the screen';
      case 'age': {
        const aged = s.parity2.weathering.tick(() => 0);
        return `aged ${aged.changes.length} blocks`;
      }
    }
  }

  /** Every mismatch of the source's own checks, in words. */
  check(step: AnyStep, traceFrom: number): string[] {
    const s = this.source;
    const want = step.expect;
    if (want === undefined) return [];
    const problems: string[] = [];
    if (want.light !== undefined) {
      if (step.step !== 'wait' || step.ticks < LIGHT_SETTLE_TICKS) {
        throw new Error('light is checked only on a wait of at least two ticks (A3)');
      }
      for (const cell of want.light) {
        const block = s.light.blockLight(toPos(cell.pos));
        const sky = s.light.skyLight(toPos(cell.pos));
        if (block !== cell.block || sky !== cell.sky) {
          problems.push(
            `light at ${cell.pos.join(', ')}: expected block ${cell.block} and sky ${cell.sky}, got ${block} and ${sky}`,
          );
        }
      }
    }
    for (const mob of want.mobs ?? []) {
      const found = s.entities.snapshots().find((one) => one.type === mob.entity);
      const health =
        found === undefined ? null : (s.entities.entity(found.id)?.health ?? found.health ?? null);
      const same =
        mob.health === null || health === null
          ? mob.health === health
          : Math.abs(mob.health - health) < 1e-3;
      if (!same) problems.push(`${mob.entity}'s health: expected ${mob.health}, got ${health}`);
    }
    for (const slot of want.items ?? []) {
      const stack = containerItems(s.world.blockEntity(toPos(slot.pos))).find(
        (one) => one.slot === slot.slot,
      )?.stack;
      if (!sameStack(slot, stack)) {
        problems.push(
          `slot ${slot.slot} at ${slot.pos.join(', ')}: expected ${slot.item} ${slot.count}, got ${stackText(stack)}`,
        );
      }
    }
    const view = s.screenItems.view();
    for (const slot of want.screen ?? []) {
      const stack = slot.slot === 'result' ? view?.result : view?.slots[slot.slot];
      if (!sameStack(slot, stack)) {
        problems.push(
          `screen slot ${slot.slot}: expected ${slot.item} ${slot.count}, got ${stackText(stack)}`,
        );
      }
    }
    for (const slot of want.hotbar ?? []) {
      const stack =
        typeof slot.slot === 'number' ? (view?.hotbar ?? s.inventory.slots)[slot.slot] : null;
      if (!sameStack(slot, stack)) {
        problems.push(
          `hotbar slot ${slot.slot}: expected ${slot.item} ${slot.count}, got ${stackText(stack)}`,
        );
      }
    }
    if (want.dimension !== undefined && want.dimension !== this.dimension) {
      problems.push(`dimension: expected ${want.dimension}, got ${this.dimension}`);
    }
    for (const fired of want.fired ?? []) {
      const ticks = s.trace
        .slice(traceFrom)
        .filter(
          (entry) =>
            entry.kind === 'trigger' &&
            entry.origin.elementId === fired.owner &&
            entry.origin.eventId === fired.event,
        )
        .map((entry) => entry.tick);
      const gaps = ticks.slice(1).map((tick, i) => tick - (ticks[i] as number));
      if (ticks.length !== fired.count || JSON.stringify(gaps) !== JSON.stringify(fired.gaps)) {
        problems.push(
          `${fired.owner}'s ${fired.event}: expected ${fired.count} firings ${JSON.stringify(fired.gaps)} apart, got ${ticks.length} ${JSON.stringify(gaps)} apart`,
        );
      }
    }
    return problems;
  }

  /** The source's trace without the events a `fired` check counts. */
  traced(): readonly TraceEntry[] {
    return this.source.trace.filter(
      (entry) => entry.origin.eventId === undefined || !this.firedNames.has(entry.origin.eventId),
    );
  }
}

/** The events a scenario's `fired` checks count. */
export function firedEvents(steps: readonly AnyStep[]): string[] {
  return steps.flatMap((step) => (step.expect?.fired ?? []).map((one) => one.event));
}
