/**
 * What the World designer asks the terrain worker for, and when (ADR 0139 D7, D14; B920 S9;
 * B926). The screen hands every change of a control to {@link DesignerMapDriver.push}:
 *
 * - **While a control is held** (`drag`) a round goes at most every {@link THROTTLE_MS}: the
 *   first change at once, later ones after the last round's 100 ms with the newest values. A
 *   round lowers the design, makes its world in the worker and asks for the coarse map only:
 *   the biomes at the coarse step and, on every land but Minecraft's, the Height at step 32 (a
 *   quarter of the samples of step 16; the coarse Height is nine tenths of the time, B920 S9).
 *   On **Minecraft's land** only the biomes are asked while dragging (its coarse Height takes
 *   about 0.8 s); the map shades them with the Height of the last full pass.
 * - **On release** (and for any change not made by dragging: a step, a switch, a key, a preset,
 *   undo) a round goes at once: the coarse biomes and the Height at step 16, then the full pass
 *   (the biomes at a sample a pixel, the Height twice as fine as the first grid, in bands).
 * - A newer round cancels the older one's work: each kind asks in its own lane, and a newer
 *   request in a lane cancels the older by its token (`terrain/client.ts`). The worker keeps
 *   its noises' random states by id between rounds (ADR 0119 WS14); a design's noise ids are
 *   fixed (ADR 0139 D2), so they stay valid while dragging.
 *
 * - **Per dimension** (ADR 0139 D18; B1035): the view names the dimension of the World Type the
 *   map shows (the overworld, the Nether or the End); a round makes that dimension's world, a
 *   new dimension draws the last values again there, and its land decides the drag plan (a
 *   Nether or End on Minecraft's own land as Minecraft's land). Throttling and cancelling are the
 *   same on each.
 *
 * No React here; the clock is injected so tests can drive the throttle.
 */

import {
  COARSE_FACTOR,
  type MapRegion,
  type PaletteGrid,
  type TerrainClient,
  type WorldSpec,
  type WorldSummary,
} from '../../terrain/client';
import type { DesignDimension } from '../../terrain/hosts';
import type { TerrainZoom } from '../../terrain/view-store';
import { biomeStep, HEIGHT_BANDS, heightSteps, mapRegion } from '../../terrain/WorldMap';
import type { DesignLand } from './design-model';

/** At most one coarse round this often while a control is held (ADR 0139 D7). */
export const THROTTLE_MS = 100;

/** The lanes the designer asks in. */
export const BIOME_LANE = 'designer-biomes';
export const HEIGHT_LANE = 'designer-heights';

/** Why a round goes: a control held and moved, or a change that is done. */
export type DesignerPhase = 'drag' | 'release';

/** What the map shows (the side cut asks for its own, `terrain/SideCut.tsx`). */
export type DesignerMode = 'biomes' | 'height' | 'side_cut';

/** One request of a round. */
export interface PlannedPass {
  readonly type: 'biomes' | 'heights';
  readonly step: number;
  /** `coarse` answers come first; `full` only after the round's coarse ones. */
  readonly stage: 'coarse' | 'full';
  /** The Height's full pass comes in bands of rows, so a newer round waits one band at most. */
  readonly bands: number;
}

/** The Height's step while a control is held: 32 blocks at 4 blocks a pixel (B920 S9). */
export function dragHeightStep(zoom: number): number {
  return Math.max(4, 8 * zoom);
}

/** The Height's step of the coarse map on release: 16 blocks at 4 blocks a pixel. */
export function releaseHeightStep(zoom: number): number {
  return Math.max(4, 4 * zoom);
}

/** The Height's step of the full pass: the live map's finer grid (8 at 4 blocks a pixel). */
export function fullHeightStep(zoom: number): number {
  return heightSteps(zoom).at(-1) as number;
}

/** The biomes' coarse step: the live map's coarse pass (16 at 4 blocks a pixel). */
export function coarseBiomeStep(zoom: number): number {
  return biomeStep(zoom) * COARSE_FACTOR;
}

/** What a round asks for (see the module comment). */
export function planFor(
  phase: DesignerPhase,
  land: DesignLand,
  zoom: number,
  mode: DesignerMode = 'biomes',
): PlannedPass[] {
  if (mode === 'side_cut') return [];
  const coarseBiomes: PlannedPass = {
    type: 'biomes',
    step: coarseBiomeStep(zoom),
    stage: 'coarse',
    bands: 1,
  };
  if (phase === 'drag') {
    if (land === 'minecraft') return [coarseBiomes];
    return [
      coarseBiomes,
      { type: 'heights', step: dragHeightStep(zoom), stage: 'coarse', bands: 1 },
    ];
  }
  const out: PlannedPass[] = [
    coarseBiomes,
    { type: 'heights', step: releaseHeightStep(zoom), stage: 'coarse', bands: 1 },
    { type: 'biomes', step: biomeStep(zoom), stage: 'full', bands: 1 },
  ];
  const full = fullHeightStep(zoom);
  if (full < releaseHeightStep(zoom)) {
    out.push({ type: 'heights', step: full, stage: 'full', bands: HEIGHT_BANDS });
  }
  return out;
}

/** A clock the throttle reads (tests pass their own). */
export interface DesignerClock {
  now(): number;
  setTimeout(run: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

/** The app's clock. */
export const realClock: DesignerClock = {
  now: () => performance.now(),
  setTimeout: (run, ms) => globalThis.setTimeout(run, ms),
  clearTimeout: (handle) => globalThis.clearTimeout(handle as ReturnType<typeof setTimeout>),
};

/** A design made ready for the worker. */
export interface PreparedWorld {
  readonly spec: WorldSpec;
  /** The hash of the design's files, vanilla's key and the facts. */
  readonly filesHash: string;
  readonly vanillaKey: string | null;
  readonly land: DesignLand;
}

/** The world in the worker. */
export interface DesignerWorld {
  readonly hash: string;
  readonly summary: WorldSummary;
}

/** One answer as the map keeps it (`terrain/WorldMap.tsx` `RawLayer` with the round's stage). */
export interface DesignerLayer {
  readonly kind: 'biomes' | 'heights';
  readonly world: string;
  readonly pass: 'coarse' | 'fine';
  readonly stage: 'coarse' | 'full';
  readonly phase: DesignerPhase;
  readonly region: MapRegion;
  readonly biomes?: PaletteGrid;
  readonly heights?: Int16Array;
  readonly rowDone?: Uint8Array;
}

/** Options of {@link DesignerMapDriver}. */
export interface DesignerMapOptions {
  readonly client: TerrainClient;
  readonly clock?: DesignerClock;
  /** Lowers a design and makes the world of `dimension`; rejects when it cannot be drawn. */
  prepare(data: unknown, dimension: DesignDimension): Promise<PreparedWorld>;
  /** Whether a world can be drawn (false while it needs Minecraft's files that are missing). */
  canDraw?(summary: WorldSummary): boolean;
  onWorld(world: DesignerWorld): void;
  onLayer(layer: DesignerLayer): void;
  onDrawing(drawing: boolean): void;
  /** From the change to the round's coarse map, in ms (the drag budget, ADR 0139 D14). */
  onCoarse?(ms: number, phase: DesignerPhase): void;
  onError(message: string | null): void;
}

/** Where the map looks and what it shows. */
export interface DesignerView {
  readonly x: number;
  readonly z: number;
  readonly zoom: TerrainZoom;
  readonly mode: DesignerMode;
  /** The dimension of the World Type shown (the overworld when left out). */
  readonly dimension?: DesignDimension;
}

const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

/** Throttles the screen's changes into rounds of requests; see the module comment. */
export class DesignerMapDriver {
  readonly #options: DesignerMapOptions;
  readonly #clock: DesignerClock;
  #view: DesignerView;
  #round = 0;
  #lastSent = Number.NEGATIVE_INFINITY;
  #pending: { data: unknown; at: number } | null = null;
  #timer: unknown = null;
  #last: unknown = undefined;
  #disposed = false;

  constructor(options: DesignerMapOptions, view: DesignerView) {
    this.#options = options;
    this.#clock = options.clock ?? realClock;
    this.#view = view;
  }

  /** The values of the last change handed on, or `undefined` before the first. */
  get last(): unknown {
    return this.#last;
  }

  /** Hands on a change: `drag` while a control is held, `release` for a change that is done. */
  push(data: unknown, phase: DesignerPhase): void {
    if (this.#disposed) return;
    const at = this.#clock.now();
    this.#last = data;
    if (phase === 'release') {
      this.#clearTimer();
      this.#pending = null;
      this.#send(data, 'release', at);
      return;
    }
    if (at - this.#lastSent >= THROTTLE_MS) {
      this.#clearTimer();
      this.#pending = null;
      this.#send(data, 'drag', at);
      return;
    }
    this.#pending = { data, at };
    if (this.#timer === null) {
      this.#timer = this.#clock.setTimeout(
        () => {
          this.#timer = null;
          const pending = this.#pending;
          this.#pending = null;
          if (pending !== null && !this.#disposed) this.#send(pending.data, 'drag', pending.at);
        },
        Math.max(0, this.#lastSent + THROTTLE_MS - at),
      );
    }
  }

  /** A new place, zoom, mode or dimension: the last values are drawn again there. */
  setView(view: DesignerView): void {
    const same =
      view.x === this.#view.x &&
      view.z === this.#view.z &&
      view.zoom === this.#view.zoom &&
      view.mode === this.#view.mode &&
      (view.dimension ?? 'overworld') === (this.#view.dimension ?? 'overworld');
    this.#view = view;
    if (!same) this.redraw();
  }

  /** Draws the last values again (a new seed, the files of Minecraft found). */
  redraw(): void {
    if (this.#last !== undefined) this.push(this.#last, 'release');
  }

  /** Stops: no more rounds, the lanes cancelled. */
  dispose(): void {
    this.#disposed = true;
    this.#clearTimer();
    this.#round += 1;
    this.#options.client.cancel(BIOME_LANE);
    this.#options.client.cancel(HEIGHT_LANE);
  }

  #clearTimer(): void {
    if (this.#timer !== null) this.#clock.clearTimeout(this.#timer);
    this.#timer = null;
  }

  #send(data: unknown, phase: DesignerPhase, at: number): void {
    this.#lastSent = this.#clock.now();
    const round = ++this.#round;
    void this.#run(round, data, phase, at);
  }

  async #run(round: number, data: unknown, phase: DesignerPhase, at: number): Promise<void> {
    const { client } = this.#options;
    const live = (): boolean => !this.#disposed && round === this.#round;
    let prepared: PreparedWorld;
    // The dimension asked for is the view's when the round starts; a newer view starts a newer round.
    const dimension = this.#view.dimension ?? 'overworld';
    try {
      prepared = await this.#options.prepare(data, dimension);
    } catch (error) {
      if (live()) {
        this.#options.onError(messageOf(error));
        this.#options.onDrawing(false);
      }
      return;
    }
    if (!live()) return;
    let summary: WorldSummary;
    try {
      summary = await client.setWorld(prepared.spec, prepared.filesHash, prepared.vanillaKey);
    } catch (error) {
      if (live()) {
        this.#options.onError(messageOf(error));
        this.#options.onDrawing(false);
      }
      return;
    }
    const hash = client.worldHash;
    if (!live() || hash === null) return;
    this.#options.onError(null);
    this.#options.onWorld({ hash, summary });
    if (this.#options.canDraw?.(summary) === false) {
      this.#options.onDrawing(false);
      return;
    }
    const view = this.#view;
    const plan = planFor(phase, prepared.land, view.zoom, view.mode);
    if (plan.length === 0) {
      this.#options.onDrawing(false);
      return;
    }
    this.#options.onDrawing(true);
    try {
      const coarse = plan.filter((pass) => pass.stage === 'coarse');
      const answered = await Promise.all(
        coarse.map((pass) => this.#ask(live, hash, pass, view, phase)),
      );
      if (!live() || answered.includes(false)) return;
      this.#options.onCoarse?.(this.#clock.now() - at, phase);
      const full = plan.filter((pass) => pass.stage === 'full');
      const done = await Promise.all(full.map((pass) => this.#ask(live, hash, pass, view, phase)));
      if (!live() || done.includes(false)) return;
      this.#options.onDrawing(false);
    } catch (error) {
      if (live()) {
        this.#options.onError(messageOf(error));
        this.#options.onDrawing(false);
      }
    }
  }

  /** Asks for one pass (in bands for the full Height); false when it was cancelled. */
  async #ask(
    live: () => boolean,
    world: string,
    pass: PlannedPass,
    view: DesignerView,
    phase: DesignerPhase,
  ): Promise<boolean> {
    const { client } = this.#options;
    const lane = pass.type === 'biomes' ? BIOME_LANE : HEIGHT_LANE;
    const region = mapRegion(view, pass.step);
    const base = {
      kind: pass.type,
      world,
      stage: pass.stage,
      phase,
      pass: pass.stage === 'coarse' ? ('coarse' as const) : ('fine' as const),
    };
    if (pass.type === 'biomes') {
      const answer = await client.sample(lane, { type: 'biomes', region, once: true });
      if (answer === null || !live()) return false;
      this.#options.onLayer({
        ...base,
        kind: 'biomes',
        region,
        biomes: answer.data as PaletteGrid,
      });
      return true;
    }
    if (pass.bands <= 1) {
      const answer = await client.sample(lane, {
        type: 'heights',
        region,
        fn: 'surface',
        once: true,
      });
      if (answer === null || !live()) return false;
      this.#options.onLayer({
        ...base,
        kind: 'heights',
        region,
        heights: answer.data as Int16Array,
      });
      return true;
    }
    const columns = Math.ceil(region.width / region.step);
    const rows = Math.ceil(region.depth / region.step);
    const heights = new Int16Array(columns * rows);
    const rowDone = new Uint8Array(rows);
    const bandRows = Math.ceil(rows / pass.bands);
    for (let band = 0; band < pass.bands; band += 1) {
      const from = band * bandRows;
      const count = Math.min(bandRows, rows - from);
      if (count <= 0) break;
      const part = await client.sample(lane, {
        type: 'heights',
        region: { ...region, z0: region.z0 + from * region.step, depth: count * region.step },
        fn: 'surface',
        once: true,
      });
      if (part === null || !live()) return false;
      heights.set(part.data as Int16Array, from * columns);
      rowDone.fill(1, from, from + count);
      this.#options.onLayer({
        ...base,
        kind: 'heights',
        region,
        heights: heights.slice(),
        rowDone: rowDone.slice(),
      });
    }
    return true;
  }
}

/**
 * The layers kept after a new one: the newest biomes; the Height of the newest world (a full
 * pass in bands lies over the coarser Height of the same world until its last band), else the
 * last Height kept, so Minecraft's land is shaded from the last full pass while dragging.
 */
export function keepLayers(
  before: readonly DesignerLayer[],
  layer: DesignerLayer,
): DesignerLayer[] {
  if (layer.kind === 'biomes') {
    return [...before.filter((old) => old.kind !== 'biomes'), layer];
  }
  const kept = before.filter((old) => {
    if (old.kind !== 'heights') return true;
    if (old.world !== layer.world) return false;
    // A band of the full pass keeps the coarser Height under the rows it has not drawn yet.
    return layer.rowDone !== undefined && old.region.step !== layer.region.step;
  });
  return [...kept, layer];
}
