/**
 * Water and lava flowing in the redstone area (ADR 0138 D12, a go after the B1076 spike's R36;
 * plan brief B1082). The engine calls {@link RedstoneFlow.changed} on every block change and
 * {@link RedstoneFlow.tick} in the fluid tick phase (`fluid_ticks`, after the scheduled block
 * ticks, RL9 as found). Only Minecraft's water and lava flow: a project fluid stays where it is
 * poured (limit Q29 of ADR 0099, RL16), and nothing swims in them or is pushed by them.
 *
 * **What wakes a fluid.** A change of a block, or of a block right beside it, gives a fluid cell
 * (water, lava, or a waterlogged block, which holds a water source: `waterloggedAreSources`) a
 * fluid tick `delay` ticks on (water 5, lava 30), unless one waits; the cell itself first, then
 * its neighbours. Flow keeps only these waiting cells: a still lake costs nothing until something
 * beside it changes, as in the game.
 *
 * **A fluid tick.** A flowing cell (not a source) first works out its level again from its
 * neighbours: falling (`fallingLevel`) under the same fluid; else one `levelStep` more than the
 * fullest fluid beside it (a source or a falling cell counts as full), and dry past `reach`
 * steps; water with two sources beside it on a solid block or a source becomes a source
 * (`infiniteWater`). Then it spreads: down into an open cell below as a falling cell (and no
 * further that tick); else, unless it is flowing water over water, to its sides, towards the
 * nearest drop (a cell with room below it) within its search, or every way when none is near.
 * Each cell it fills gets the level worked out there. Water and lava fill air and replace the
 * blocks on `washesAway` (and the other blocks of those blocks' redstone part families); the
 * blocks on `stops` (and their families) and every other block hold them, saying so only for a
 * block no list names that has no body to stand on (B1093, {@link standsAsBlock}).
 *
 * **Land is not a change.** A ground loaded, or a generated ground's later stage put in cell by
 * cell (`LocalWorldSource.loadQuietly`, the engine's `loaded`), wakes no fluid: in the game a
 * world that is loaded or generated gives its settled water and lava no fluid tick, so a still
 * sea costs nothing a tick until something real changes beside it (B1093).
 *
 * Every number and list comes from `TargetFacts.redstone.fluidFlow` but how far a fluid looks for
 * a drop, which the facts do not carry yet ({@link holeSearch}). Where water and lava would meet,
 * the game makes a block (not measured): in the preview each stops a block short of the other,
 * and that is said. Tick for tick against the
 * B1076 spike's nine fluids cases and B909's `fluid_tick_phase` on both targets
 * (`test/redstone/flow.test.ts`).
 *
 * @packageDocumentation
 */

import type { RedstoneFluidFlowFacts } from '@msm/plugin-api';
import type { BlockPos, BlockState } from '../types.js';
import { factId } from './facts.js';
import { type Dir, HORIZONTAL, opposite, type PartContext, step } from './parts/part.js';

/** The two fluids that flow, as `fluidFlow` names them. */
export type FlowingFluid = 'water' | 'lava';

/** One cell of a fluid as flow reads it. */
export interface FluidCell {
  readonly fluid: FlowingFluid;
  /** A source (level 0, or a waterlogged block). */
  readonly source: boolean;
  /** A falling cell (under the same fluid). */
  readonly falling: boolean;
  /** A flowing cell's level (`levelStep` a block from the source); 0 for a source or falling. */
  readonly level: number;
  /** A waterlogged block (a source that is no fluid block). */
  readonly logged: boolean;
}

/**
 * How far each fluid looks for a drop (the game's search for the nearest cell with room below
 * it, along open cells), in steps: not a fact of `fluidFlow` yet (asked of the orchestrator with
 * plan brief B1082's report). Water's 4 is what B909's `fluid_tick_phase` shows on both targets
 * (a drop four blocks along is found, one six along is not); lava's 2 (verify at implementation).
 */
const HOLE_SEARCH_UNTIL_FACT: Readonly<Record<FlowingFluid, number>> = { water: 4, lava: 2 };

/**
 * Blocks that are no full cube but stand as a block (a player walks on them or bumps into them,
 * and in the game water and lava never take their place): farmland beside the water that keeps
 * it wet, stairs, panes, fences, chests and the like, by the words of their id as `facts.ts`
 * reads full blocks (B1093). They hold a fluid without a line; a block neither `fluidFlow` list
 * names that has no such body (a flower, a sapling, a carpet) still holds it and is said. Not
 * measured by B1076, whose lists are read first and win (verify at implementation).
 */
const STANDS_AS_BLOCK_WORDS: readonly RegExp[] = [
  /^farmland$/,
  /^dirt_path$/,
  /^soul_sand$/,
  /^mud$/,
  /_stairs$/,
  /_pane$/,
  /_fence$/,
  /_fence_gate$/,
  /_wall$/,
  /_bars$/,
  /chain$/,
  /lantern$/,
  /_bed$/,
  /chest$/,
  /shulker_box$/,
  /anvil$/,
  /^grindstone$/,
  /^enchanting_table$/,
  /^beacon$/,
  /^conduit$/,
  /^cactus$/,
  /^decorated_pot$/,
  /^composter$/,
  /cauldron$/,
  /campfire$/,
  /^dragon_egg$/,
  /^heavy_core$/,
];

/** The answers of {@link standsAsBlock} so far, by id. */
const STANDS_AS_BLOCK = new Map<string, boolean>();

/** Whether a block id names a block that stands as a block ({@link STANDS_AS_BLOCK_WORDS}). */
function standsAsBlock(id: string): boolean {
  let stands = STANDS_AS_BLOCK.get(id);
  if (stands === undefined) {
    stands = STANDS_AS_BLOCK_WORDS.some((word) => word.test(id));
    STANDS_AS_BLOCK.set(id, stands);
  }
  return stands;
}

/** More than any search finds. */
const FAR = 1000;

/** What a cell is to the hole search (`RedstoneFlow.look`). */
const LOOK_WALL = 0;
const LOOK_ON = 1;
const LOOK_DROP = 2;
type Look = typeof LOOK_WALL | typeof LOOK_ON | typeof LOOK_DROP;
type SearchCache = Map<number, Look>;

/** The sides of a cell and the cell under it (a still body's neighbours, `goesOnPastEdge`). */
const BESIDE_OR_UNDER: readonly Dir[] = [...HORIZONTAL, 0];

/** The order a change tells its neighbours in: west, east, down, up, north, south. */
const NEIGHBOUR_ORDER: readonly Dir[] = [4, 5, 0, 1, 2, 3];

/**
 * What a fluid finds in a cell: air (`open`), a block it replaces (`wash`), itself (`same`), the
 * other fluid or a cell beside it (`other`), a block that holds it (`wall`), a block neither list
 * names that is no full block (`held`: it holds the fluid, and that is said), or the area's edge.
 */
type Opening = 'open' | 'wash' | 'same' | 'other' | 'wall' | 'held' | 'edge';

/** The `fluidFlow` lists made into sets, once a facts object. */
interface FlowLists {
  readonly washIds: ReadonlySet<string>;
  readonly stopIds: ReadonlySet<string>;
  readonly washFamilies: ReadonlySet<string>;
  readonly stopFamilies: ReadonlySet<string>;
}

const LISTS = new WeakMap<RedstoneFluidFlowFacts, FlowLists>();

/** How far a fluid looks for a drop, in steps (see {@link HOLE_SEARCH_UNTIL_FACT}). */
export function holeSearch(fluid: FlowingFluid): number {
  return HOLE_SEARCH_UNTIL_FACT[fluid];
}

/** A fluid's block id (`minecraft:` and the name `fluidFlow` gives it). */
export function fluidBlockId(fluid: FlowingFluid): string {
  return `minecraft:${fluid}`;
}

/** The level a falling cell of `fluid` has, or `undefined` when the facts do not say. */
export function fallingLevelOf(
  flow: RedstoneFluidFlowFacts,
  fluid: FlowingFluid,
): number | undefined {
  // Lava's falling level was not measured (R36); it falls as water does.
  return flow[fluid].fallingLevel ?? flow.water.fallingLevel;
}

/**
 * The fluid a block state holds, as flow reads it, or `undefined`: water and lava by their level
 * (`level=0` a source, the falling level and above falling), a waterlogged block a water source
 * where `waterloggedAreSources` holds.
 */
export function fluidCellOf(
  flow: RedstoneFluidFlowFacts,
  state: BlockState | null,
): FluidCell | undefined {
  if (state === null) return undefined;
  const fluid: FlowingFluid | undefined =
    state.name === WATER_ID ? 'water' : state.name === LAVA_ID ? 'lava' : undefined;
  if (fluid === undefined) {
    if (state.properties.waterlogged === 'true' && flow.waterloggedAreSources) {
      return LOGGED_CELL;
    }
    return undefined;
  }
  const level = Number(state.properties.level ?? '0');
  if (!Number.isFinite(level) || level <= 0) return fluid === 'water' ? WATER_SOURCE : LAVA_SOURCE;
  const falling = fallingLevelOf(flow, fluid);
  if (falling !== undefined && level >= falling) {
    return { fluid, source: false, falling: true, level: 0, logged: false };
  }
  return { fluid, source: false, falling: false, level, logged: false };
}

const WATER_ID = fluidBlockId('water');
const LAVA_ID = fluidBlockId('lava');
const WATER_SOURCE: FluidCell = Object.freeze({
  fluid: 'water',
  source: true,
  falling: false,
  level: 0,
  logged: false,
});
const LAVA_SOURCE: FluidCell = Object.freeze({
  fluid: 'lava',
  source: true,
  falling: false,
  level: 0,
  logged: false,
});
const LOGGED_CELL: FluidCell = Object.freeze({
  fluid: 'water',
  source: true,
  falling: false,
  level: 0,
  logged: true,
});

/** The block state of a fluid cell (one frozen object for each fluid and level). */
const STATES = new Map<string, BlockState>();
function stateOf(flow: RedstoneFluidFlowFacts, cell: FluidCell): BlockState {
  const level = cell.source
    ? 0
    : cell.falling
      ? (fallingLevelOf(flow, cell.fluid) ?? 0)
      : cell.level;
  const key = `${cell.fluid}|${level}`;
  let state = STATES.get(key);
  if (state === undefined) {
    state = Object.freeze({
      name: fluidBlockId(cell.fluid),
      properties: Object.freeze({ level: String(level) }),
    });
    STATES.set(key, state);
  }
  return state;
}

function sameCell(a: FluidCell, b: FluidCell): boolean {
  return (
    a.fluid === b.fluid && a.source === b.source && a.falling === b.falling && a.level === b.level
  );
}

/** The flowing water and lava of one engine's area (see the file's comment). */
export class RedstoneFlow {
  /** The tick each waiting cell is due, by its key. */
  private readonly waiting = new Map<number, number>();
  /** The waiting cells by due tick, in the order they were woken. */
  private readonly buckets = new Map<number, number[]>();

  /** The fluid tick phase: every cell due now ticks, in the order it was woken. */
  tick(ctx: PartContext): void {
    if (this.waiting.size === 0) return;
    const flow = ctx.facts.fluidFlow();
    if (flow === undefined) {
      this.clear();
      return;
    }
    const dues = [...this.buckets.keys()].filter((due) => due <= ctx.now).sort((a, b) => a - b);
    // The cells due are taken off the waiting list before any of them runs, as the game takes a
    // tick's due ticks first: a cell woken while it waits to run this tick runs again later.
    const run: number[] = [];
    for (const due of dues) {
      const keys = this.buckets.get(due) as number[];
      this.buckets.delete(due);
      for (const key of keys) {
        if (this.waiting.get(key) !== due) continue;
        this.waiting.delete(key);
        run.push(key);
      }
    }
    for (const key of run) this.tickCell(ctx, flow, posOf(key));
  }

  /**
   * A block changed at `pos`: the fluid there (if any) and the fluids beside it get a fluid tick
   * `delay` ticks on, unless one waits.
   */
  changed(ctx: PartContext, pos: BlockPos): void {
    const flow = ctx.facts.fluidFlow();
    if (flow === undefined) {
      if (fluidCellOf(NO_FLOW, ctx.get(pos)) !== undefined) {
        ctx.say(
          'flow.none',
          'Water and lava flow; the facts of this game version do not say how, so in the preview they stay where they are',
        );
      }
      return;
    }
    this.wake(ctx, flow, pos);
    for (const d of NEIGHBOUR_ORDER) this.wake(ctx, flow, step(pos, d));
  }

  /** Forgets every fluid tick waiting (the engine is reset). */
  clear(): void {
    this.waiting.clear();
    this.buckets.clear();
  }

  /** How many cells wait for a fluid tick (for tests and the cost bars). */
  waitingCount(): number {
    return this.waiting.size;
  }

  private wake(ctx: PartContext, flow: RedstoneFluidFlowFacts, pos: BlockPos): void {
    if (!ctx.inBounds(pos)) return;
    const cell = fluidCellOf(flow, ctx.get(pos));
    if (cell === undefined) return;
    const key = keyOf(pos);
    if (this.waiting.has(key)) return;
    const due = ctx.now + flow[cell.fluid].delay;
    this.waiting.set(key, due);
    let bucket = this.buckets.get(due);
    if (bucket === undefined) {
      bucket = [];
      this.buckets.set(due, bucket);
    }
    bucket.push(key);
  }

  /** One cell's fluid tick. */
  private tickCell(ctx: PartContext, flow: RedstoneFluidFlowFacts, pos: BlockPos): void {
    const cell = fluidCellOf(flow, ctx.get(pos));
    if (cell === undefined) return;
    let now = cell;
    if (!cell.source) {
      const next = this.levelAt(ctx, flow, pos, cell.fluid);
      if (next === undefined) {
        ctx.set(pos, null);
        return;
      }
      if (!sameCell(next, cell)) {
        if (next.source) ctx.line(`Two ${cell.fluid} sources make a new one.`);
        ctx.set(pos, stateOf(flow, next));
        now = next;
      }
    }
    this.spread(ctx, flow, pos, now);
  }

  /**
   * The cell `fluid` would be at `pos` from what is around it (see the file's comment), or
   * `undefined` when it would dry up.
   */
  private levelAt(
    ctx: PartContext,
    flow: RedstoneFluidFlowFacts,
    pos: BlockPos,
    fluid: FlowingFluid,
  ): FluidCell | undefined {
    const spec = flow[fluid];
    let sources = 0;
    let fullest = FAR;
    for (const d of HORIZONTAL) {
      const side = fluidCellOf(flow, ctx.get(step(pos, d)));
      if (side === undefined || side.fluid !== fluid) continue;
      if (side.source) sources += 1;
      const value = side.source || side.falling ? 0 : side.level;
      if (value < fullest) fullest = value;
    }
    if (fluid === 'water' && flow.infiniteWater && sources >= 2) {
      const below = step(pos, 0);
      const under = fluidCellOf(flow, ctx.get(below));
      if (
        (under !== undefined && under.fluid === fluid && under.source) ||
        !ctx.inBounds(below) ||
        ctx.conducts(below)
      ) {
        return WATER_SOURCE;
      }
    }
    const above = fluidCellOf(flow, ctx.get(step(pos, 1)));
    if (above !== undefined && above.fluid === fluid && fallingLevelOf(flow, fluid) !== undefined) {
      return { fluid, source: false, falling: true, level: 0, logged: false };
    }
    if (fullest === FAR) return undefined;
    const level = fullest + spec.levelStep;
    if (level > spec.reach * spec.levelStep) return undefined;
    return { fluid, source: false, falling: false, level, logged: false };
  }

  /** What `fluid` finds in the cell `pos`. */
  private opening(
    ctx: PartContext,
    flow: RedstoneFluidFlowFacts,
    pos: BlockPos,
    fluid: FlowingFluid,
  ): Opening {
    if (!ctx.inBounds(pos)) return 'edge';
    const state = ctx.get(pos);
    if (state === null) return this.besideOther(ctx, flow, pos, fluid) ? 'other' : 'open';
    const cell = fluidCellOf(flow, state);
    if (cell !== undefined) return cell.fluid === fluid ? 'same' : 'other';
    const lists = listsOf(flow, ctx);
    const id = factId(state.name);
    if (lists.stopIds.has(id)) return 'wall';
    let washes = lists.washIds.has(id);
    if (!washes) {
      const family = ctx.facts.familyOf(state.name);
      if (family !== undefined && lists.stopFamilies.has(family)) return 'wall';
      washes = family !== undefined && lists.washFamilies.has(family);
    }
    if (washes) return this.besideOther(ctx, flow, pos, fluid) ? 'other' : 'wash';
    const kind = ctx.facts.blockKind(state);
    if (kind === 'other' && standsAsBlock(id)) return 'wall';
    return kind === 'part' || kind === 'other' ? 'held' : 'wall';
  }

  /** Says that a block neither list names holds the fluid at `pos` (`held`). */
  private held(ctx: PartContext, pos: BlockPos): void {
    const state = ctx.get(pos);
    if (state === null) return;
    ctx.say(
      `flow.held:${state.name}`,
      `Water and lava may wash ${ctx.nameOf(state)} away; in the preview they stop at it`,
    );
  }

  /**
   * Whether the cell `pos` touches the other fluid: where they would meet the game makes a block
   * (not measured), so in the preview a fluid stops a block short of the other one (and the games'
   * cobblestone generator, `games/generator.ts`, still finds its gap empty).
   */
  private besideOther(
    ctx: PartContext,
    flow: RedstoneFluidFlowFacts,
    pos: BlockPos,
    fluid: FlowingFluid,
  ): boolean {
    for (const d of NEIGHBOUR_ORDER) {
      const next = step(pos, d);
      if (!ctx.inBounds(next)) continue;
      const cell = fluidCellOf(flow, ctx.get(next));
      if (cell !== undefined && cell.fluid !== fluid) return true;
    }
    return false;
  }

  /** What the cell `pos` is to the hole search: a wall, a way on or a drop (kept in `seen`). */
  private look(
    ctx: PartContext,
    flow: RedstoneFluidFlowFacts,
    pos: BlockPos,
    fluid: FlowingFluid,
    seen: SearchCache,
  ): Look {
    const key = keyOf(pos);
    const known = seen.get(key);
    if (known !== undefined) return known;
    const look = !this.passes(ctx, flow, pos, fluid)
      ? LOOK_WALL
      : this.isDrop(ctx, flow, pos, fluid)
        ? LOOK_DROP
        : LOOK_ON;
    seen.set(key, look);
    return look;
  }

  /** Whether `fluid` passes through the cell `pos` when it looks for a drop. */
  private passes(
    ctx: PartContext,
    flow: RedstoneFluidFlowFacts,
    pos: BlockPos,
    fluid: FlowingFluid,
  ): boolean {
    const there = this.opening(ctx, flow, pos, fluid);
    if (there === 'open' || there === 'wash') return true;
    return there === 'same' && fluidCellOf(flow, ctx.get(pos))?.source === false;
  }

  /** Whether `pos` is a drop for `fluid`: the cell below it takes the fluid. */
  private isDrop(
    ctx: PartContext,
    flow: RedstoneFluidFlowFacts,
    pos: BlockPos,
    fluid: FlowingFluid,
  ): boolean {
    const below = this.opening(ctx, flow, step(pos, 0), fluid);
    return below === 'open' || below === 'wash' || below === 'same';
  }

  /** Spreads the cell at `pos` down or to its sides (see the file's comment). */
  private spread(
    ctx: PartContext,
    flow: RedstoneFluidFlowFacts,
    pos: BlockPos,
    cell: FluidCell,
  ): void {
    const { fluid } = cell;
    const spec = flow[fluid];
    const belowPos = step(pos, 0);
    const below = this.opening(ctx, flow, belowPos, fluid);
    if ((below === 'open' || below === 'wash') && fallingLevelOf(flow, fluid) !== undefined) {
      const next = this.levelAt(ctx, flow, belowPos, fluid);
      if (next !== undefined) this.fill(ctx, flow, belowPos, next);
      return;
    }
    if (below === 'other') this.meets(ctx);
    if (below === 'held') this.held(ctx, belowPos);
    if (below === 'same' && !cell.source) return;
    const from = cell.source || cell.falling ? 0 : cell.level;
    if (from + spec.levelStep > spec.reach * spec.levelStep) return;
    for (const d of this.directions(ctx, flow, pos, cell)) {
      const to = step(pos, d);
      const there = this.opening(ctx, flow, to, fluid);
      if (there !== 'open' && there !== 'wash') continue;
      const next = this.levelAt(ctx, flow, to, fluid);
      if (next !== undefined) this.fill(ctx, flow, to, next);
    }
  }

  /**
   * The sides `fluid` at `pos` spreads to: those whose way to the nearest drop within the search
   * is shortest, or every open side when no drop is near (a side holding flowing fluid of its own
   * counts for the distance but is not filled). The area's edge (where the fluid flows out over
   * it, {@link goesOnPastEdge}), the other fluid and a block that holds the fluid without being
   * named are said.
   */
  private directions(
    ctx: PartContext,
    flow: RedstoneFluidFlowFacts,
    pos: BlockPos,
    cell: FluidCell,
  ): Dir[] {
    const { fluid } = cell;
    const search = holeSearch(fluid);
    // What each cell is for the search, worked out once a call (the game keeps the same caches).
    const seen: SearchCache = new Map();
    let best = FAR;
    let out: Dir[] = [];
    for (const d of HORIZONTAL) {
      const side = step(pos, d);
      const there = this.opening(ctx, flow, side, fluid);
      if (there === 'edge') {
        if (!this.goesOnPastEdge(ctx, flow, pos, cell)) {
          ctx.say(
            'flow.edge',
            'Water and lava that reach the edge of the area keep flowing in Minecraft',
          );
        }
        continue;
      }
      if (there === 'other') {
        this.meets(ctx);
        continue;
      }
      if (there === 'held') {
        this.held(ctx, side);
        continue;
      }
      const look = this.look(ctx, flow, side, fluid, seen);
      if (look === LOOK_WALL) continue;
      const distance =
        look === LOOK_DROP
          ? 0
          : this.dropDistance(ctx, flow, side, 1, opposite(d), fluid, search, seen);
      if (distance < best) out = [];
      if (distance <= best) {
        if (there === 'open' || there === 'wash') out.push(d);
        best = distance;
      }
    }
    return out;
  }

  /**
   * Whether the still body `cell` belongs to goes on past the area's edge (B1094): a source with a
   * source of the same fluid beside it in the area or under it is part of a sea or a lake, whose
   * water beyond the edge is the same body (the game's land goes on), so nothing flows out over
   * the edge and nothing is said. Flowing water and a source standing alone (poured at the edge)
   * do flow out over it.
   */
  private goesOnPastEdge(
    ctx: PartContext,
    flow: RedstoneFluidFlowFacts,
    pos: BlockPos,
    cell: FluidCell,
  ): boolean {
    if (!cell.source) return false;
    for (const d of BESIDE_OR_UNDER) {
      const next = step(pos, d);
      if (!ctx.inBounds(next)) continue;
      const there = fluidCellOf(flow, ctx.get(next));
      if (there !== undefined && there.fluid === cell.fluid && there.source) return true;
    }
    return false;
  }

  /** The steps from `pos` to the nearest drop, not going back `from`, within `search`. */
  private dropDistance(
    ctx: PartContext,
    flow: RedstoneFluidFlowFacts,
    pos: BlockPos,
    depth: number,
    from: Dir,
    fluid: FlowingFluid,
    search: number,
    seen: SearchCache,
  ): number {
    let best = FAR;
    for (const d of HORIZONTAL) {
      if (d === from) continue;
      const next = step(pos, d);
      const look = this.look(ctx, flow, next, fluid, seen);
      if (look === LOOK_WALL) continue;
      if (look === LOOK_DROP) return depth;
      if (depth < search) {
        const found = this.dropDistance(
          ctx,
          flow,
          next,
          depth + 1,
          opposite(d),
          fluid,
          search,
          seen,
        );
        if (found < best) best = found;
      }
    }
    return best;
  }

  /** Puts `cell` into `pos`, washing away what stands there. */
  private fill(
    ctx: PartContext,
    flow: RedstoneFluidFlowFacts,
    pos: BlockPos,
    cell: FluidCell,
  ): void {
    const before = ctx.get(pos);
    if (before !== null) {
      ctx.line(
        cell.fluid === 'lava'
          ? `The lava burns ${ctx.nameOf(before)} away.`
          : `The water washes ${ctx.nameOf(before)} away.`,
      );
    } else if (cell.source) {
      ctx.line(`Two ${cell.fluid} sources make a new one.`);
    }
    if (cell.fluid === 'lava') {
      ctx.say('flow.fire', 'Flowing lava sets fire to the things that burn near it');
    }
    ctx.set(pos, stateOf(flow, cell));
  }

  private meets(ctx: PartContext): void {
    ctx.say(
      'flow.meet',
      'Where water and lava meet they make stone, cobblestone or obsidian; in the preview they stop a block short of each other',
    );
  }
}

/** `fluidFlow` with no waterlogged sources: reads only water and lava blocks. */
const NO_FLOW: RedstoneFluidFlowFacts = Object.freeze({
  water: { delay: 0, levelStep: 1, reach: 0 },
  lava: { delay: 0, levelStep: 1, reach: 0 },
  phase: 'fluid_ticks',
  after: 'scheduled_block_ticks',
  infiniteWater: false,
  waterloggedAreSources: false,
  washesAway: [],
  stops: [],
}) as RedstoneFluidFlowFacts;

function listsOf(flow: RedstoneFluidFlowFacts, ctx: PartContext): FlowLists {
  let lists = LISTS.get(flow);
  if (lists === undefined) {
    const families = (ids: readonly string[]) => {
      const out = new Set<string>();
      for (const id of ids) {
        const family = ctx.facts.familyOf(`minecraft:${id}`);
        if (family !== undefined) out.add(family);
      }
      return out;
    };
    lists = {
      washIds: new Set(flow.washesAway),
      stopIds: new Set(flow.stops),
      washFamilies: families(flow.washesAway),
      stopFamilies: families(flow.stops),
    };
    LISTS.set(flow, lists);
  }
  return lists;
}

/** A cell's key (the area is far smaller than 1024 blocks each way). */
function keyOf(pos: BlockPos): number {
  return pos.x + 1024 * (pos.z + 1024 * pos.y);
}

function posOf(key: number): BlockPos {
  return { x: key % 1024, z: Math.floor(key / 1024) % 1024, y: Math.floor(key / 1048576) };
}
