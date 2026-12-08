/**
 * One contraption of the Redstone showroom running (plan brief B907, F5; ADR 0138 D1): its
 * template placed in a silent `@msm/sim` area of its own with the signal engine (B902), played
 * the way B905's `showroom-plays.test.ts` plays it, so what the showroom shows is what the tests
 * prove:
 *
 * - the area is the template with a margin of {@link RUN_MARGIN} blocks of floor round it (room
 *   for a piston's push and an arrow's flight) and four blocks of air above it;
 * - the build is placed in the first tick at once and settled as the game settles a placed build
 *   (`RedstoneEngine.settle`: each observer fires once, RL13), then
 *   {@link REDSTONE_SETTLE_TICKS} ticks run before the first step (tick 0), as the spike did;
 * - its `showroom.steps` are played from tick 0, each in the `player_actions` phase of its tick
 *   (a lever used, a plate stepped on, the time of day set for the daylight lamp);
 * - the user's own presses happen between ticks, as in **Run its redstone** (B906); the first
 *   one takes over from the steps, which are not played any more (**Run it again** plays them).
 *
 * {@link ContraptionRun.tick} counts from the first step, so it reads as the expectations do.
 * Every number and block state property comes from the target's facts (`TargetFacts.redstone`);
 * the floor block and the settling ticks are the library's (`REDSTONE_FLOOR`,
 * `REDSTONE_SETTLE_TICKS`).
 *
 * Imports `@msm/sim`: only the showroom's lazy chunk loads this file.
 *
 * @packageDocumentation
 */

import type {
  ContentBundle,
  ExampleProject,
  JsonObject,
  RedstoneFacts,
  RedstonePartFamily,
  ShowroomEntry,
  ShowroomPart,
  ShowroomPos,
  ShowroomStep,
} from '@msm/plugin-api';
import { REDSTONE_FLOOR, REDSTONE_SETTLE_TICKS } from '@msm/plugin-library';
import {
  type BlockPos,
  type BlockState,
  createRedstoneEngine,
  framesFromTemplate,
  type MovingPiston,
  PLAYER,
  parseSnbt,
  type RedstoneEngine,
  type RedstoneEntity,
  SimWorld,
} from '@msm/sim';
import { parseBlockState } from '../preview/structure';
import {
  completeState,
  familiesOf,
  type Pos,
  posKey,
  templateBlocksOf,
} from '../studios/structures/redstone-model';

/** Blocks of floor round the template in the run's area (B905's test uses the same). */
export const RUN_MARGIN = 4;
/** Blocks of air above the template. */
const HEADROOM = 4;
/** What happened: at most this many lines are kept. */
const MAX_LINES = 40;
/** The time of day a run starts at (morning, as the B905 test plays). */
const START_TIME = 1000;

/** The structure template kind every contraption is. */
export const TEMPLATE_KIND = 'minecraft:structure_template';

/** A contraption: a library example with a showroom entry. */
export interface ShowroomContraption {
  readonly example: ExampleProject;
  readonly entry: ShowroomEntry;
}

/** The contraptions among a library's examples, in the library's order. */
export function contraptionsOf(examples: readonly ExampleProject[]): ShowroomContraption[] {
  return examples.flatMap((example) =>
    example.showroom === undefined ? [] : [{ example, entry: example.showroom }],
  );
}

/** The contraption's template in its built bundle (the first structure template). */
export function templateOf(bundle: ContentBundle): { id: string; data: unknown } | null {
  const found = bundle.elements.find((element) => element.kind === TEMPLATE_KIND);
  return found === undefined ? null : { id: found.id, data: found.data };
}

/** How a part is used by hand: `use` (a lever, a button, a note block) or `stand` (a plate). */
export type ContraptionUse = 'use' | 'stand';

/** The families a hand uses, and how. */
const HAND_USES: Partial<Record<RedstonePartFamily, ContraptionUse>> = {
  lever: 'use',
  button: 'use',
  note_block: 'use',
  door: 'use',
  trapdoor: 'use',
  fence_gate: 'use',
  plate: 'stand',
  tripwire: 'stand',
};

/** A thing the user can use in a contraption: where it is and how. */
export interface UsablePart {
  readonly pos: Pos;
  readonly use: ContraptionUse;
  /** The part's name (from the showroom entry, else the block's words). */
  readonly name: string;
}

/** A stack size close enough for the comparator's fill rule (tools, weapons and armour 1). */
export function maxStackOf(item: string): number {
  if (/_(sword|pickaxe|axe|shovel|hoe|helmet|chestplate|leggings|boots)$/.test(item)) return 1;
  if (/(ender_pearl|snowball|egg|bucket|_sign)$/.test(item)) return 16;
  return 64;
}

/** A block of the run, in template coordinates (it may lie in the margin). */
export interface ContraptionBlock {
  readonly pos: Pos;
  readonly state: BlockState;
}

/** Options of {@link ContraptionRun}. */
export interface ContraptionRunOptions {
  readonly facts: RedstoneFacts;
  /** The template's data (as the example builds it). */
  readonly data: unknown;
  /** The contraption's showroom entry (its parts and steps). */
  readonly entry: ShowroomEntry;
  /** Whether its steps play (default `true`); without them only the user's presses act. */
  readonly playSteps?: boolean;
}

const sameAs = (a: ShowroomPos, b: Pos): boolean => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];

/** A contraption running in an area of its own (see the file's comment). */
export class ContraptionRun {
  readonly facts: RedstoneFacts;
  readonly entry: ShowroomEntry;
  readonly world: SimWorld;
  readonly engine: RedstoneEngine;
  /** The template's size. */
  readonly size: Pos;
  /** Ticks since the first step (negative while the build settles). */
  tick: number;
  /** The tick of the last step (0 for a contraption without steps). */
  readonly lastStepTick: number;
  /** What happened, in plain lines (newest last). */
  readonly lines: string[] = [];
  /** What the run met that happens only in Minecraft, once each. */
  readonly said: string[] = [];
  private readonly families: ReadonlyMap<string, RedstonePartFamily>;
  private readonly byTick = new Map<number, ShowroomStep[]>();
  private readonly entities: RedstoneEntity[] = [];
  private player: RedstoneEntity | undefined;
  private dayTime = START_TIME;
  private readonly placing: { pos: BlockPos; state: BlockState }[] = [];
  private readonly placingEntities: { pos: BlockPos; nbt: JsonObject }[] = [];
  private readonly placingFrames: ReturnType<typeof framesFromTemplate>;
  private placed = false;
  private tookOver = false;

  constructor(options: ContraptionRunOptions) {
    this.facts = options.facts;
    this.entry = options.entry;
    this.families = familiesOf(options.facts);
    const { size, blocks } = templateBlocksOf(options.data);
    this.size = size;
    this.world = new SimWorld(
      size[0] + 2 * RUN_MARGIN,
      size[1] + HEADROOM,
      size[2] + 2 * RUN_MARGIN,
    );
    const floor = parseBlockState(REDSTONE_FLOOR) ?? { name: REDSTONE_FLOOR, properties: {} };
    for (let x = 0; x < this.world.sizeX; x++) {
      for (let z = 0; z < this.world.sizeZ; z++) {
        this.world.set({ x, y: 0, z }, { name: floor.name, properties: { ...floor.properties } });
      }
    }
    for (const block of blocks) {
      const state = completeState(block.state, this.families.get(block.state.name), this.facts);
      this.placing.push({ pos: this.toArea(block.pos), state });
    }
    const template =
      typeof options.data === 'object' && options.data !== null
        ? (options.data as { block_entities?: unknown })
        : {};
    for (const one of Array.isArray(template.block_entities) ? template.block_entities : []) {
      const entry = one as { pos?: unknown; nbt?: unknown };
      if (!Array.isArray(entry.pos) || typeof entry.nbt !== 'string') continue;
      const [x, y, z] = entry.pos as number[];
      if (![x, y, z].every((n) => Number.isInteger(n))) continue;
      try {
        const nbt = parseSnbt(entry.nbt);
        if (typeof nbt === 'object' && nbt !== null && !Array.isArray(nbt)) {
          this.placingEntities.push({
            pos: this.toArea([x as number, y as number, z as number]),
            nbt: nbt as JsonObject,
          });
        }
      } catch {
        // A block entity that does not read is left out of the run.
      }
    }
    // The template's item frames (B1085), hung quietly once the build is placed (R35).
    this.placingFrames = framesFromTemplate(options.data, this.toArea([0, 0, 0]));
    let now = 0;
    if (options.playSteps !== false) {
      for (const step of options.entry.steps) {
        if (step.do === 'wait') {
          now += step.ticks;
          continue;
        }
        this.byTick.set(now, [...(this.byTick.get(now) ?? []), step]);
      }
    }
    this.lastStepTick = now;
    this.tick = -REDSTONE_SETTLE_TICKS;
    this.engine = createRedstoneEngine({
      facts: this.facts,
      world: this.world,
      startTick: this.tick,
      entities: () => this.entities,
      timeOfDay: () => this.dayTime,
      maxStackOf,
      positionOf: () => {
        const box = this.player?.box;
        return box === undefined
          ? undefined
          : { x: (box[0] + box[3]) / 2, y: box[1], z: (box[2] + box[5]) / 2 };
      },
      log: {
        info: (text) => {
          this.lines.push(text);
          if (this.lines.length > MAX_LINES) this.lines.splice(0, this.lines.length - MAX_LINES);
        },
        onlyInMinecraft: (what) => {
          if (!this.said.includes(what)) this.said.push(what);
        },
      },
    });
    // The build is placed and settled, then the settling ticks run up to the first step.
    while (this.tick < 0) this.step();
    // The settling's lines are not news.
    this.lines.length = 0;
  }

  /** A template position in the area. */
  toArea(pos: Pos | ShowroomPos): BlockPos {
    return { x: pos[0] + RUN_MARGIN, y: pos[1], z: pos[2] + RUN_MARGIN };
  }

  /** An area position in the template (it may lie in the margin). */
  toTemplate(pos: BlockPos): Pos {
    return [pos.x - RUN_MARGIN, pos.y, pos.z - RUN_MARGIN];
  }

  /** The block at a template position, or `null` for air. */
  stateAt(pos: Pos): BlockState | null {
    return this.world.get(this.toArea(pos));
  }

  /** The strength a part shows (dust's power, a comparator's output). */
  strengthAt(pos: Pos): number {
    return this.engine.strengthOf(this.toArea(pos));
  }

  /** The part family of the block at a template position, if it is a part. */
  familyAt(pos: Pos): RedstonePartFamily | undefined {
    const state = this.stateAt(pos);
    return state === null ? undefined : this.families.get(state.name);
  }

  /** Every block of the area now, in template coordinates. */
  blocks(): ContraptionBlock[] {
    return [...this.world.blocks()].map(({ pos, state }) => ({ pos: this.toTemplate(pos), state }));
  }

  /** The pistons moving now. */
  movingPistons(): readonly MovingPiston[] {
    return this.engine.movingPistons?.() ?? [];
  }

  /** Whether all the steps have been played. */
  get done(): boolean {
    return this.tick > this.lastStepTick;
  }

  /** Runs one game tick: the facts' phases in order, the build and the steps in its player actions. */
  step(): void {
    for (const phase of this.facts.phases) {
      this.engine.tick(phase);
      if (phase !== 'player_actions') continue;
      if (!this.placed) this.place();
      for (const step of this.byTick.get(this.tick) ?? []) this.act(step);
    }
    this.tick += 1;
  }

  /** The labelled part at a template position, if the entry names one. */
  partAt(pos: Pos): ShowroomPart | undefined {
    return this.entry.parts.find((part) => sameAs(part.pos, pos));
  }

  /** How the block at a template position is used by hand, if at all. */
  useOf(pos: Pos): ContraptionUse | undefined {
    const family = this.familyAt(pos);
    return family === undefined ? undefined : HAND_USES[family];
  }

  /**
   * The things the user can use, in a stable order: the positions the steps use or step on
   * first, then every other lever, button or plate of the build.
   */
  usable(): UsablePart[] {
    const out: UsablePart[] = [];
    const seen = new Set<string>();
    const add = (pos: Pos): void => {
      const key = posKey(pos);
      if (seen.has(key)) return;
      const use = this.useOf(pos);
      if (use === undefined) return;
      seen.add(key);
      const state = this.stateAt(pos);
      out.push({ pos, use, name: this.partAt(pos)?.name ?? blockName(state?.name ?? '') });
    };
    for (const step of this.entry.steps) {
      if (step.do === 'use' || step.do === 'step_on') add([...step.pos] as Pos);
    }
    const [sx, sy, sz] = this.size;
    for (let y = 0; y < sy; y++) {
      for (let z = 0; z < sz; z++) {
        for (let x = 0; x < sx; x++) {
          const family = this.familyAt([x, y, z]);
          if (family === 'lever' || family === 'button' || family === 'plate') add([x, y, z]);
        }
      }
    }
    return out;
  }

  /** Whether someone stands on the block at a template position. */
  standsOn(pos: Pos): boolean {
    const at = this.toArea(pos);
    const box = this.player?.box;
    return box !== undefined && Math.floor(box[0]) === at.x && Math.floor(box[2]) === at.z;
  }

  /**
   * Uses the part at a template position by hand: a lever is switched, a button pressed, a note
   * block played; a plate or string is stood on, or stepped off when someone stands there.
   * Returns whether anything was used.
   */
  use(pos: Pos): boolean {
    const use = this.useOf(pos);
    if (use === undefined) return false;
    // The user takes over: the steps still to come are not played.
    this.handOver();
    if (use === 'stand') {
      if (this.standsOn(pos)) this.stepOff();
      else this.stepOn(pos);
      return true;
    }
    return this.engine.use(this.toArea(pos), PLAYER);
  }

  /** Whether the user took over from the steps (they are not played any more). */
  get handedOver(): boolean {
    return this.tookOver;
  }

  private handOver(): void {
    if (this.tookOver) return;
    this.tookOver = true;
    for (const tick of [...this.byTick.keys()]) if (tick >= this.tick) this.byTick.delete(tick);
  }

  private place(): void {
    this.placed = true;
    const positions: BlockPos[] = [];
    for (const { pos, state } of this.placing) {
      const before = this.world.get(pos);
      const after = state.name === 'minecraft:air' ? null : state;
      if (this.world.set(pos, after)) {
        this.engine.onBlockChanged(pos, before ?? undefined, after ?? undefined);
      }
      if (after !== null) positions.push(pos);
    }
    for (const { pos, nbt } of this.placingEntities) {
      this.world.setBlockEntity(pos, nbt);
      const state = this.world.get(pos);
      if (state !== null) this.engine.onBlockChanged(pos, state, state);
    }
    this.engine.settle?.(positions);
    for (const frame of this.placingFrames) {
      if (this.world.inBounds(frame.pos)) this.engine.hangFrame?.(frame, { quiet: true });
    }
  }

  private act(step: ShowroomStep): void {
    switch (step.do) {
      case 'use':
        this.engine.use(this.toArea(step.pos), PLAYER);
        break;
      case 'step_on':
        this.stepOn(step.pos);
        break;
      case 'step_off':
        this.stepOff();
        break;
      case 'set_time':
        this.dayTime = step.time;
        break;
      default:
        break;
    }
  }

  private stepOn(pos: Pos | ShowroomPos): void {
    this.stepOff();
    const p = this.toArea(pos);
    this.player = {
      kind: 'player',
      box: [p.x + 0.2, p.y, p.z + 0.2, p.x + 0.8, p.y + 1.8, p.z + 0.8],
    };
    this.entities.push(this.player);
  }

  private stepOff(): void {
    if (this.player !== undefined) this.entities.splice(this.entities.indexOf(this.player), 1);
    this.player = undefined;
  }
}

/** A block id in words, with a capital ("Redstone dust", "Stone button"). */
export function blockName(id: string): string {
  const bare = id.includes(':') ? id.slice(id.indexOf(':') + 1) : id;
  const words =
    bare === 'redstone_wire'
      ? 'redstone dust'
      : bare === 'redstone_wall_torch'
        ? 'redstone torch'
        : bare.replace(/_/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}
