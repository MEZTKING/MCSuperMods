/**
 * The live world generation client (ADR 0119 D5, D14; B580): the main thread's side of the
 * terrain worker (`worker.ts`, the only module that imports `@msm/terrain`).
 *
 * - **One world a client** (F9): {@link TerrainClient.setWorld} sends the world (files, source,
 *   seed text, the target's facts); a world with another hash replaces the one before and
 *   cancels every view's work on the old one. Vanilla's files (about 1.2 MB) are sent once per
 *   version and kept in the worker; a world names them by key, so an edit does not copy them.
 * - **Views ask in lanes.** {@link TerrainClient.sample} asks for one region in a lane (one per
 *   view: the map, the side cut, ...); a newer request in the same lane cancels the older one by
 *   its token, and answers of a cancelled token are dropped.
 * - **Coarse, then fine.** Every kind but the ground's columns asks for a coarse pass first
 *   (every 4th column: the step times {@link COARSE_FACTOR}); each answer replaces the last.
 *   A request marked `once` is asked in one pass at its own step (the World designer, B926).
 * - **Shared workers** (B1039, ADR 0139 D24's F8): a {@link TerrainLink} is one worker; a client
 *   made by {@link TerrainClient.share} asks on another client's worker with lanes, a cache and a
 *   world of its own (the worker keeps one world a client). While the World designer shows a
 *   design it lends its worker ({@link lendMapWorker}) and the preview panel's map of that design
 *   asks through it ({@link mapClientFor}); the panel's own worker is parked
 *   ({@link TerrainClient.park}) and starts again on the panel's next request after the loan.
 * - **A feature at a spot** (B1172): {@link TerrainClient.featureAt} asks the worker to place one
 *   configured feature over a window of the caller's blocks (Try it's sapling grown into a tree);
 *   it needs no world.
 * - **A small cache** keyed by the world's hash (the files' hash, the seed and the source), the
 *   kind and the region answers a repeated view without the worker.
 * - Typed arrays come back transferred, not copied. Views must not write into them: a cached
 *   answer is handed out again.
 *
 * The protocol's types mirror `@msm/terrain`'s `api.ts` (`TerrainRequest`, `TerrainAnswer` and
 * the types they use); `worker.ts` checks at compile time that both stay the same. Nothing here
 * imports the engine, so the renderer's main chunk never carries it.
 */

import { hashText, stableKey } from './keys';

// The key helpers live in `keys.ts`, so first-paint code that needs only them (the live views'
// keys) does not load the client (B1039).
export { hashText, stableKey };

/** Registry folder key to id to JSON (the engine's `WorldgenFileMap`). */
export type WorldgenFileMap = Readonly<Record<string, Readonly<Record<string, unknown>>>>;

/** Project files laid over vanilla's (the engine's `WorldgenFiles`). */
export interface WorldgenFiles {
  readonly vanilla: WorldgenFileMap | null;
  readonly project: WorldgenFileMap;
}

/** The target's facts as the engine reads them (the engine's `TerrainTargetFacts`). */
export interface TerrainFacts {
  readonly dataFolders: readonly string[];
  readonly approximate: readonly ('biome_layout' | 'end')[];
  /** `worldgen.featureSteps`: the decoration step names, in order. */
  readonly featureSteps?: readonly string[];
  /** `worldgen.vanillaFeatureOrder`: vanilla's placed features per step name, in order. */
  readonly featureOrder?: Readonly<Record<string, readonly string[]>>;
}

/** Which world to draw (the engine's `TerrainSource`). */
export type TerrainSource =
  | { readonly dimension: string }
  | { readonly preset: string; readonly dimension: string };

/** A part the engine could not work out (the engine's `Unsupported`). */
export interface Unsupported {
  readonly kind:
    | 'density_function'
    | 'material_rule'
    | 'material_condition'
    | 'biome_source'
    | 'chunk_generator'
    | 'feature'
    | 'placement'
    | 'carver'
    | 'field'
    | 'file';
  readonly type: string;
  readonly where: string;
  readonly drawnInstead: string;
  /** Drawn, but only about right (features, carved caves): not left out. */
  readonly aboutRight?: boolean;
}

/** A map region in blocks (the engine's `MapRegion`). */
export interface MapRegion {
  readonly x0: number;
  readonly z0: number;
  readonly width: number;
  readonly depth: number;
  readonly step: number;
  readonly y?: number;
}

/** A vertical cut (the engine's `SliceRegion`). */
export interface SliceRegion {
  readonly axis: 'x' | 'z';
  readonly at: number;
  readonly from: number;
  readonly to: number;
  readonly step: number;
  readonly yStep: number;
}

/** A window of columns for Try it's ground (the engine's `ColumnWindow`). */
export interface ColumnWindow {
  readonly x0: number;
  readonly z0: number;
  readonly y0: number;
  readonly sizeX: number;
  readonly sizeY: number;
  readonly sizeZ: number;
}

/** How far the ground is built (the engine's `ColumnStage`; `carvers` since B1036). */
export type ColumnStage = 'terrain' | 'surface' | 'carvers' | 'features';

/** A grid of palette indices (the engine's `PaletteGrid`). */
export interface PaletteGrid {
  readonly palette: readonly string[];
  readonly cells: Uint16Array;
}

/** The ground's columns (what the engine's `buildColumns` returns). */
export interface ColumnsData {
  readonly size: { x: number; y: number; z: number };
  readonly palette: readonly string[];
  readonly blocks: Uint16Array;
  readonly notes: readonly Unsupported[];
}

/** A window of the caller's blocks (the engine's `FeatureAtSpotWindow`, B1172). */
export interface FeatureAtSpotWindow {
  readonly x0: number;
  readonly y0: number;
  readonly z0: number;
  readonly sizeX: number;
  readonly sizeY: number;
  readonly sizeZ: number;
  /** Block state strings; index 0 is air. */
  readonly palette: readonly string[];
  /** Palette indices in y, then z, then x order. */
  readonly blocks: Uint16Array;
}

/** One configured feature at a spot (the engine's `FeatureAtSpotRequest`, B1172). */
export interface FeatureAtSpotRequest {
  readonly feature: string | Readonly<Record<string, unknown>>;
  readonly spot: readonly [number, number, number];
  readonly window: FeatureAtSpotWindow;
  readonly files: WorldgenFiles;
  readonly seed: number;
  readonly floor?: string;
  readonly biome?: string;
}

/** Why a feature was placed or not (the engine's `FeatureAtSpotOutcome`). */
export type FeatureAtSpotOutcome = 'placed' | 'no_room' | 'no_feature' | 'not_drawn';

/** One block a feature changed (the engine's `FeatureAtSpotChange`). */
export interface FeatureAtSpotChange {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly state: string;
}

/** What placing a feature at a spot answers (the engine's `FeatureAtSpotResult`). */
export interface FeatureAtSpotResult {
  readonly placed: boolean;
  readonly outcome: FeatureAtSpotOutcome;
  readonly changes: readonly FeatureAtSpotChange[];
  readonly notes: readonly Unsupported[];
}

/**
 * A feature at a spot as the client asks it (B1172): the request without its files, which go as
 * the project's (`project`, named by `filesHash`) and a vanilla key sent before.
 */
export interface FeatureAtQuery {
  readonly request: Omit<FeatureAtSpotRequest, 'files'>;
  readonly project: WorldgenFileMap;
  /** A hash of `project` (and the vanilla key): the worker keeps the files under it. */
  readonly filesHash: string;
  /** Vanilla's files, or `null` without the Minecraft folder. */
  readonly vanilla: WorldgenFileMap | null;
  /** A key for {@link vanilla} (the version it came from); `null` with it. */
  readonly vanillaKey: string | null;
}

/** What the worker answers a feature at a spot with, and how long it took there. */
export interface FeatureAtAnswer {
  readonly result: FeatureAtSpotResult;
  readonly ms: number;
}

/** A pass: coarse (every 4th column) first, then fine. */
export type TerrainPass = 'coarse' | 'fine';

/** What a view can ask for. */
export type SampleType = 'biomes' | 'heights' | 'slice' | 'values' | 'columns';

/**
 * One request to the worker (the engine's `TerrainRequest`). In this app `filesHash` is the
 * world's hash ({@link worldHashOf}): the files' hash with the seed and the source. For
 * `heights`, `fn` names the height map (`'surface'` or `'ocean_floor'`).
 */
export type TerrainRequest =
  | {
      readonly type: 'world';
      readonly token: number;
      readonly input: {
        readonly files: WorldgenFiles;
        readonly source: TerrainSource;
        readonly seed: bigint;
        readonly facts: TerrainFacts;
      };
      readonly filesHash: string;
    }
  | {
      readonly type: SampleType;
      readonly token: number;
      readonly filesHash: string;
      readonly pass: TerrainPass;
      readonly region: MapRegion | SliceRegion | ColumnWindow;
      readonly fn?: string | unknown;
      readonly stage?: ColumnStage;
      /** Carve the heights, slice or columns (the engine's `carve`, B1036); off when left out. */
      readonly carve?: boolean;
    }
  | { readonly type: 'cancel'; readonly token: number };

/** One answer from the worker (the engine's `TerrainAnswer`). */
export interface TerrainAnswer {
  readonly token: number;
  readonly type: TerrainRequest['type'];
  readonly pass: TerrainPass;
  readonly ms: number;
  readonly data: PaletteGrid | Int16Array | Float32Array | ColumnsData;
  readonly notes: readonly Unsupported[];
}

/** The world as the app describes it: the seed as typed (the worker turns it into a number). */
export interface WorldSpec {
  readonly files: WorldgenFiles;
  readonly source: TerrainSource;
  /** The seed as the user typed it: a whole number is itself, other text is hashed (WS17). */
  readonly seed: string;
  readonly facts: TerrainFacts;
}

/** What the worker says about the world it made. */
export interface WorldSummary {
  readonly generator: 'noise' | 'flat' | 'debug';
  readonly minY: number;
  readonly height: number;
  readonly seaLevel: number;
  /** False when a `multi_noise` preset is missing (WS9). */
  readonly biomesKnown: boolean;
  /** The seed the typed text became, as a decimal string. */
  readonly seed: string;
  /** What the world could not work out, for the view's notes. */
  readonly unsupported: readonly Unsupported[];
  /** How long making the world took in the worker. */
  readonly ms: number;
}

/** Messages to the worker: vanilla's files once per key, the world, requests and cancels. */
export type WorkerInbound =
  | { readonly type: 'vanilla'; readonly key: string; readonly files: WorldgenFileMap }
  | {
      readonly type: 'world';
      readonly token: number;
      readonly filesHash: string;
      readonly spec: {
        readonly project: WorldgenFileMap;
        readonly source: TerrainSource;
        readonly seed: string;
        readonly facts: TerrainFacts;
      };
      /** The key of the vanilla files sent before, or `null` for a world without them. */
      readonly vanillaKey: string | null;
      /** The client on the worker whose world this replaces (B1039); `0` when left out. */
      readonly owner?: number;
    }
  | { readonly type: 'release'; readonly owner: number }
  | {
      /** One configured feature at a spot (B1172): a sapling's tree in Try it. */
      readonly type: 'featureAt';
      readonly token: number;
      readonly request: Omit<FeatureAtSpotRequest, 'files'>;
      readonly project: WorldgenFileMap;
      readonly filesHash: string;
      /** The key of the vanilla files sent before, or `null` for none. */
      readonly vanillaKey: string | null;
    }
  | Exclude<TerrainRequest, { readonly type: 'world' }>;

/** Messages from the worker. */
export type WorkerOutbound =
  | { readonly type: 'answer'; readonly answer: TerrainAnswer }
  | {
      readonly type: 'world';
      readonly token: number;
      readonly filesHash: string;
      readonly summary: WorldSummary;
    }
  | {
      readonly type: 'error';
      readonly token: number;
      readonly request: TerrainRequest['type'];
      readonly pass: TerrainPass | null;
      readonly message: string;
    }
  | {
      /** A feature at a spot (B1172): its result, or the message of what failed. */
      readonly type: 'featureAt';
      readonly token: number;
      readonly result: FeatureAtSpotResult | null;
      readonly ms: number;
      readonly message?: string;
    };

/** The part of a `Worker` the client uses (tests pass a fake). */
export interface WorkerLike {
  postMessage(message: WorkerInbound): void;
  onmessage: ((event: { readonly data: WorkerOutbound }) => void) | null;
  terminate(): void;
}

/** How much coarser the coarse pass is: every 4th column (ADR 0119 D14). */
export const COARSE_FACTOR = 4;

/** Answers kept by the client's cache. */
export const DEFAULT_CACHE_SIZE = 32;

/** The passes a kind asks for: the ground's columns come in one pass, the rest coarse first. */
export function passesFor(type: SampleType): readonly TerrainPass[] {
  return type === 'columns' ? ['fine'] : ['coarse', 'fine'];
}

/**
 * The coarse pass's region: the same area with every 4th column (a map's or a cut's step times
 * {@link COARSE_FACTOR}; a cut keeps its height step). The ground's window is unchanged.
 */
export function coarseRegion(
  region: MapRegion | SliceRegion | ColumnWindow,
): MapRegion | SliceRegion | ColumnWindow {
  if ('step' in region) return { ...region, step: region.step * COARSE_FACTOR };
  return region;
}

/** The world's hash: the files' hash, the source and the seed text. */
export function worldHashOf(filesHash: string, source: TerrainSource, seed: string): string {
  return hashText(`${filesHash}|${stableKey(source)}|${seed}`);
}

/** What {@link TerrainClient.sample} asks for. */
export interface SampleQuery {
  readonly type: SampleType;
  readonly region: MapRegion | SliceRegion | ColumnWindow;
  /** A value map's function, or for `heights` the height map (`'surface'` by default). */
  readonly fn?: string | unknown;
  /** For `columns`: how far to build. */
  readonly stage?: ColumnStage;
  /**
   * Carve the slice or the columns (B1037, ADR 0139 D20 as amended): sent with the fine pass
   * only; a coarse pass never carves, nor does the map's Height pass (it never asks).
   */
  readonly carve?: boolean;
  /**
   * Ask for the region in one pass at its own step, without the coarse pass first (the World
   * designer picks its own coarse steps while a control is dragged, ADR 0139 D14; B926).
   */
  readonly once?: boolean;
}

/** Whether a pass of `query` carves: only a fine pass that asks to. */
function carves(query: SampleQuery, pass: TerrainPass): boolean {
  return pass === 'fine' && query.carve === true;
}

function cacheKeyOf(world: string, query: SampleQuery, pass: TerrainPass): string {
  const region = pass === 'coarse' ? coarseRegion(query.region) : query.region;
  return `${world}|${query.type}|${pass}|${stableKey({
    carve: carves(query, pass) || undefined,
    fn: query.fn ?? null,
    region,
    stage: query.stage ?? null,
  })}`;
}

interface Pending {
  readonly lane: string;
  readonly query: SampleQuery;
  readonly world: string;
  readonly passes: Set<TerrainPass>;
  readonly onPass: (answer: TerrainAnswer) => void;
  readonly resolve: (answer: TerrainAnswer | null) => void;
  readonly reject: (error: Error) => void;
}

interface PendingWorld {
  readonly token: number;
  readonly hash: string;
  readonly resolve: (summary: WorldSummary) => void;
  readonly reject: (error: Error) => void;
}

/** Options of {@link TerrainClient}. */
export interface TerrainClientOptions {
  /** Makes the worker, on first use. Default: the Vite module worker of `worker.ts`. */
  createWorker?: () => WorkerLike | Promise<WorkerLike>;
  /** Answers kept; default {@link DEFAULT_CACHE_SIZE}. */
  cacheSize?: number;
  /**
   * The worker to share (B1039): another client's {@link TerrainLink}. Left out, the client has
   * a link of its own (and `createWorker` makes its worker).
   */
  link?: TerrainLink;
}

/** The Vite module worker (its own chunk, as Monaco's workers are under `msm-app://`). */
export async function createTerrainWorker(): Promise<WorkerLike> {
  const module = await import('./worker?worker');
  return new module.default({ name: 'msm-terrain' }) as unknown as WorkerLike;
}

/** Vanilla file sets a worker keeps, oldest dropped first (`worker.ts` `VANILLA_KEPT`). */
export const VANILLA_KEPT = 2;

/** What a client hands its link when it attaches. */
interface LinkMember {
  receive(message: WorkerOutbound): void;
  fail(error: Error): void;
}

/**
 * One terrain worker and the clients that share it (B1039, ADR 0139 D24's F8): the World
 * designer's client and, while a design is open in it, the preview panel's map of that design
 * ({@link TerrainClient.share}). Tokens are the link's, so the clients' answers never mix; each
 * client keeps one world in the worker (its `owner` number). The worker starts on the first
 * message and stops when the last client leaves ({@link TerrainClient.dispose}) or a client
 * alone on it parks it ({@link TerrainClient.park}).
 */
export class TerrainLink {
  readonly #createWorker: () => WorkerLike | Promise<WorkerLike>;
  readonly #members = new Map<number, LinkMember>();
  #worker: Promise<WorkerLike> | null = null;
  #nextToken = 1;
  #nextOwner = 0;
  /** The vanilla keys sent to the current worker, oldest first (at most {@link VANILLA_KEPT}). */
  #vanillaKeys: string[] = [];
  /** Workers this link has started (the worker count of tests and the B1039 measure). */
  started = 0;

  constructor(createWorker: () => WorkerLike | Promise<WorkerLike> = createTerrainWorker) {
    this.#createWorker = createWorker;
  }

  /** Whether a worker is running (or starting). */
  get running(): boolean {
    return this.#worker !== null;
  }

  /** Clients on the link. */
  get clients(): number {
    return this.#members.size;
  }

  /** A token no other client of the link uses. */
  token(): number {
    return this.#nextToken++;
  }

  /** Adds a client; returns its owner number (its world's slot in the worker). */
  attach(member: LinkMember): number {
    const owner = this.#nextOwner++;
    this.#members.set(owner, member);
    return owner;
  }

  /** Removes a client: its world is dropped, and the worker stops after the last one. */
  detach(owner: number): void {
    if (!this.#members.delete(owner)) return;
    if (this.#members.size === 0) {
      this.stop();
      return;
    }
    if (this.#worker !== null)
      void this.post((worker) => worker.postMessage({ type: 'release', owner }));
  }

  /** Stops the worker; the next message starts a new one (the clients send their worlds again). */
  stop(): void {
    const worker = this.#worker;
    this.#worker = null;
    this.#vanillaKeys = [];
    void worker?.then((w) => w.terminate()).catch(() => undefined);
  }

  /** Sends vanilla's files under `key` unless the worker still keeps them. */
  sendVanilla(worker: WorkerLike, key: string, files: WorldgenFileMap): void {
    if (this.#vanillaKeys.includes(key)) return;
    worker.postMessage({ type: 'vanilla', key, files });
    this.#vanillaKeys.push(key);
    while (this.#vanillaKeys.length > VANILLA_KEPT) this.#vanillaKeys.shift();
  }

  /** Runs `send` with the worker, starting it first if needed. */
  async post(send: (worker: WorkerLike) => void): Promise<void> {
    if (this.#members.size === 0) return;
    let current = this.#worker;
    if (current === null) {
      this.started += 1;
      current = Promise.resolve(this.#createWorker()).then((worker) => {
        worker.onmessage = (event) => {
          for (const member of [...this.#members.values()]) member.receive(event.data);
        };
        return worker;
      });
      this.#worker = current;
    }
    try {
      const worker = await current;
      // A worker stopped while it started is not used.
      if (this.#worker === current) send(worker);
    } catch (error) {
      if (this.#worker !== current) return;
      this.#worker = null;
      this.#vanillaKeys = [];
      const failure = error instanceof Error ? error : new Error(String(error));
      for (const member of [...this.#members.values()]) member.fail(failure);
    }
  }
}

/** The world a client last made: sent again to a new worker (after {@link TerrainClient.park}). */
interface ClientWorld {
  readonly hash: string;
  readonly spec: WorldSpec;
  /** The vanilla key the world names, or `null`. */
  readonly vanillaKey: string | null;
  readonly token: number;
}

/** The main thread's side of the terrain worker; see the module comment. */
export class TerrainClient {
  readonly #link: TerrainLink;
  readonly #owner: number;
  readonly #cacheSize: number;
  readonly #cache = new Map<string, TerrainAnswer>();
  readonly #pending = new Map<number, Pending>();
  readonly #lanes = new Map<string, number>();
  #world: { hash: string; summary: Promise<WorldSummary> } | null = null;
  #pendingWorld: PendingWorld | null = null;
  /** Features at a spot awaited (B1172), by token. */
  readonly #features = new Map<
    number,
    { resolve: (answer: FeatureAtAnswer | null) => void; reject: (error: Error) => void }
  >();
  /** The world to send, and the worker it was last sent to. */
  #made: ClientWorld | null = null;
  #sentTo: WorkerLike | null = null;
  #disposed = false;
  #parkWhenIdle = false;
  /** Requests posted to the worker, sample passes only (for tests and the status line). */
  posted = 0;

  constructor(options: TerrainClientOptions = {}) {
    this.#link = options.link ?? new TerrainLink(options.createWorker ?? createTerrainWorker);
    this.#cacheSize = options.cacheSize ?? DEFAULT_CACHE_SIZE;
    this.#owner = this.#link.attach({
      receive: (message) => this.#onMessage(message),
      fail: (error) => this.#failAll(error),
    });
  }

  /** The worker this client uses, shared with the clients made by {@link share}. */
  get link(): TerrainLink {
    return this.#link;
  }

  /** The hash of the world last sent, or `null` before the first. */
  get worldHash(): string | null {
    return this.#world?.hash ?? null;
  }

  /** Whether {@link dispose} was called. */
  get disposed(): boolean {
    return this.#disposed;
  }

  /**
   * A client of its own (lanes, cache, world) on this client's worker (B1039): the World
   * designer's worker answers the preview panel's map of the design through it. Dispose it when
   * done; the worker stops when its last client is disposed.
   */
  share(options: Pick<TerrainClientOptions, 'cacheSize'> = {}): TerrainClient {
    return new TerrainClient({ ...options, link: this.#link });
  }

  /**
   * Stops the worker while nothing is asked of it and no other client shares it (B1039: the
   * preview panel's own worker while the World designer's answers its map). The world, the
   * lanes and the cache stay; the next request starts the worker again and sends the world
   * first.
   *
   * While an answer is still awaited the worker stops once the last one comes, unless a new
   * request comes first.
   *
   * @returns Whether the worker was stopped now.
   */
  park(): boolean {
    this.#parkWhenIdle = false;
    if (this.#disposed || !this.#link.running || this.#link.clients !== 1) return false;
    if (this.#pending.size > 0 || this.#pendingWorld !== null || this.#features.size > 0) {
      this.#parkWhenIdle = true;
      return false;
    }
    this.#link.stop();
    this.#sentTo = null;
    return true;
  }

  /** Parks the worker asked to be parked once nothing is awaited. */
  #parkIfAsked(): void {
    if (
      this.#parkWhenIdle &&
      this.#pending.size === 0 &&
      this.#pendingWorld === null &&
      this.#features.size === 0
    ) {
      this.park();
    }
  }

  /**
   * Makes `spec` the worker's world, unless it already is (same hash). A new world cancels the
   * work every lane asked of the old one.
   *
   * @param filesHash - The files' hash (`files.ts`), which covers vanilla's key and the facts.
   * @param vanillaKey - A key for `spec.files.vanilla` (the version it came from), or `null`
   *   when it is `null`; files under one key are sent to the worker once.
   * @returns What the worker says about the world; rejects when the engine cannot make it.
   */
  setWorld(spec: WorldSpec, filesHash: string, vanillaKey: string | null): Promise<WorldSummary> {
    const hash = worldHashOf(filesHash, spec.source, spec.seed);
    if (this.#world !== null && this.#world.hash === hash) return this.#world.summary;
    this.#parkWhenIdle = false;
    this.#cancelAll();
    const token = this.#link.token();
    const summary = new Promise<WorldSummary>((resolve, reject) => {
      this.#pendingWorld?.reject(new Error('A newer world replaced this one.'));
      this.#pendingWorld = { token, hash, resolve, reject };
    });
    // A rejected world is handled by whoever awaits it; keep it from being reported unhandled.
    summary.catch(() => undefined);
    this.#world = { hash, summary };
    const key = spec.files.vanilla === null ? null : (vanillaKey ?? `anonymous:${hash}`);
    this.#made = { hash, spec, vanillaKey: key, token };
    this.#sentTo = null;
    void this.#post(() => undefined);
    return summary;
  }

  /**
   * Asks for one region in `lane`, cancelling the lane's older request. `onPass` gets each
   * answer, coarse first; a cached answer comes at once, without the worker.
   *
   * @returns The last (fine) answer, or `null` when a newer request, a new world or
   *   {@link cancel} cancelled this one.
   */
  sample(
    lane: string,
    query: SampleQuery,
    onPass: (answer: TerrainAnswer) => void = () => undefined,
  ): Promise<TerrainAnswer | null> {
    this.#parkWhenIdle = false;
    this.cancel(lane);
    const world = this.#world;
    if (world === null || this.#disposed) return Promise.resolve(null);
    const passes: readonly TerrainPass[] = query.once === true ? ['fine'] : passesFor(query.type);
    const last = passes[passes.length - 1] as TerrainPass;
    const lastCached = this.#cacheGet(cacheKeyOf(world.hash, query, last));
    if (lastCached !== undefined) {
      onPass(lastCached);
      return Promise.resolve(lastCached);
    }
    const toAsk = new Set<TerrainPass>();
    for (const pass of passes) {
      const cached =
        pass === last ? undefined : this.#cacheGet(cacheKeyOf(world.hash, query, pass));
      if (cached !== undefined) onPass(cached);
      else toAsk.add(pass);
    }
    const token = this.#link.token();
    this.#lanes.set(lane, token);
    const result = new Promise<TerrainAnswer | null>((resolve, reject) => {
      this.#pending.set(token, {
        lane,
        query,
        world: world.hash,
        passes: toAsk,
        onPass,
        resolve,
        reject,
      });
    });
    void this.#post((worker) => {
      if (!this.#pending.has(token)) return;
      for (const pass of toAsk) {
        this.posted += 1;
        worker.postMessage({
          type: query.type,
          token,
          filesHash: world.hash,
          pass,
          region: pass === 'coarse' ? coarseRegion(query.region) : query.region,
          ...(query.fn === undefined ? {} : { fn: query.fn }),
          ...(query.stage === undefined ? {} : { stage: query.stage }),
          ...(carves(query, pass) ? { carve: true } : {}),
        });
      }
    });
    return result;
  }

  /**
   * Places one configured feature at a spot over the caller's window (B1172: a sapling's tree in
   * Try it). It needs no world: the files go with it, vanilla's once per key as for a world.
   *
   * @returns The engine's result and its time in the worker, or `null` once the client is
   *   disposed; rejects with the engine's message when it fails.
   */
  featureAt(query: FeatureAtQuery): Promise<FeatureAtAnswer | null> {
    if (this.#disposed) return Promise.resolve(null);
    this.#parkWhenIdle = false;
    const token = this.#link.token();
    const answer = new Promise<FeatureAtAnswer | null>((resolve, reject) => {
      this.#features.set(token, { resolve, reject });
    });
    void this.#post((worker) => {
      if (!this.#features.has(token)) return;
      if (query.vanilla !== null && query.vanillaKey !== null) {
        this.#link.sendVanilla(worker, query.vanillaKey, query.vanilla);
      }
      worker.postMessage({
        type: 'featureAt',
        token,
        request: query.request,
        project: query.project,
        filesHash: query.filesHash,
        vanillaKey: query.vanilla === null ? null : query.vanillaKey,
      });
    });
    return answer;
  }

  /** Cancels the lane's request, if any (its promise resolves with `null`). */
  cancel(lane: string): void {
    const token = this.#lanes.get(lane);
    if (token === undefined) return;
    this.#lanes.delete(lane);
    this.#drop(token);
    this.#parkIfAsked();
  }

  /**
   * Stops using the worker; later requests answer `null`. The worker stops when no other client
   * shares it.
   */
  dispose(): void {
    if (this.#disposed) return;
    this.#cancelAll();
    this.#disposed = true;
    this.#pendingWorld?.reject(new Error('The terrain client was closed.'));
    this.#pendingWorld = null;
    for (const feature of this.#features.values()) feature.resolve(null);
    this.#features.clear();
    this.#made = null;
    this.#link.detach(this.#owner);
  }

  #drop(token: number): void {
    const pending = this.#pending.get(token);
    if (pending === undefined) return;
    this.#pending.delete(token);
    pending.resolve(null);
    // A worker that is not running has nothing of this token to cancel.
    if (this.#link.running) {
      void this.#post((worker) => worker.postMessage({ type: 'cancel', token }));
    }
  }

  #cancelAll(): void {
    for (const lane of [...this.#lanes.keys()]) this.cancel(lane);
  }

  #cacheGet(key: string): TerrainAnswer | undefined {
    const hit = this.#cache.get(key);
    if (hit === undefined) return undefined;
    this.#cache.delete(key);
    this.#cache.set(key, hit);
    return hit;
  }

  #cacheSet(key: string, answer: TerrainAnswer): void {
    this.#cache.delete(key);
    this.#cache.set(key, answer);
    while (this.#cache.size > this.#cacheSize) {
      const oldest = this.#cache.keys().next().value as string;
      this.#cache.delete(oldest);
    }
  }

  /** Sends the world first when this worker has not had it (a new world, or a new worker). */
  #post(send: (worker: WorkerLike) => void): Promise<void> {
    if (this.#disposed) return Promise.resolve();
    return this.#link.post((worker) => {
      if (this.#disposed) return;
      const made = this.#made;
      if (made !== null && this.#sentTo !== worker) {
        const vanilla = made.spec.files.vanilla;
        if (vanilla !== null && made.vanillaKey !== null) {
          this.#link.sendVanilla(worker, made.vanillaKey, vanilla);
        }
        worker.postMessage({
          type: 'world',
          token: made.token,
          filesHash: made.hash,
          spec: {
            project: made.spec.files.project,
            source: made.spec.source,
            seed: made.spec.seed,
            facts: made.spec.facts,
          },
          vanillaKey: made.vanillaKey,
          owner: this.#owner,
        });
        this.#sentTo = worker;
      }
      send(worker);
    });
  }

  #failAll(error: Error): void {
    for (const [token, pending] of [...this.#pending]) {
      this.#pending.delete(token);
      pending.reject(error);
    }
    this.#lanes.clear();
    for (const feature of this.#features.values()) feature.reject(error);
    this.#features.clear();
    this.#pendingWorld?.reject(error);
    this.#pendingWorld = null;
    this.#world = null;
    this.#made = null;
    this.#sentTo = null;
  }

  #onMessage(message: WorkerOutbound): void {
    this.#receive(message);
    this.#parkIfAsked();
  }

  #receive(message: WorkerOutbound): void {
    if (message.type === 'featureAt') {
      const feature = this.#features.get(message.token);
      if (feature === undefined) return;
      this.#features.delete(message.token);
      if (message.result === null) feature.reject(new Error(message.message ?? 'No answer.'));
      else feature.resolve({ result: message.result, ms: message.ms });
      return;
    }
    if (message.type === 'world') {
      const pending = this.#pendingWorld;
      if (pending === null || pending.token !== message.token) return;
      this.#pendingWorld = null;
      pending.resolve(message.summary);
      return;
    }
    if (message.type === 'error') {
      if (message.request === 'world') {
        const pending = this.#pendingWorld;
        if (pending === null || pending.token !== message.token) return;
        this.#pendingWorld = null;
        if (this.#world?.hash === pending.hash) {
          this.#world = null;
          this.#made = null;
        }
        pending.reject(new Error(message.message));
        return;
      }
      const pending = this.#pending.get(message.token);
      if (pending === undefined) return;
      this.#pending.delete(message.token);
      if (this.#lanes.get(pending.lane) === message.token) this.#lanes.delete(pending.lane);
      pending.reject(new Error(message.message));
      return;
    }
    const answer = message.answer;
    const pending = this.#pending.get(answer.token);
    if (pending === undefined || !pending.passes.has(answer.pass)) return;
    this.#cacheSet(cacheKeyOf(pending.world, pending.query, answer.pass), answer);
    // A fine answer ends the request: a coarse one arriving after it would replace a better picture.
    if (answer.pass === 'fine') pending.passes.clear();
    else pending.passes.delete(answer.pass);
    pending.onPass(answer);
    if (pending.passes.size === 0) {
      this.#pending.delete(answer.token);
      if (this.#lanes.get(pending.lane) === answer.token) this.#lanes.delete(pending.lane);
      pending.resolve(answer);
    }
  }
}

// --- The World designer's worker, lent to the preview panel (B1039) --------------------------

interface Lent {
  readonly client: TerrainClient;
  /** The panel's client on the lender's worker, made when the panel first asks. */
  shared: TerrainClient | null;
}

const lent = new Map<string, Lent>();
const lentListeners = new Set<() => void>();

function lentChanged(): void {
  for (const listener of [...lentListeners]) listener();
}

/**
 * Lends `client`'s worker to the preview panel's map of the design `designId` while the World
 * designer shows it (B1039, ADR 0139 D24's F8): the panel asks through a client of its own on
 * that worker ({@link mapClientFor}), so one worker samples for both maps.
 *
 * @returns Ends the loan: the panel's client on it is disposed, and the panel goes back to its
 *   own worker.
 */
export function lendMapWorker(designId: string, client: TerrainClient): () => void {
  const entry: Lent = { client, shared: null };
  const before = lent.get(designId);
  lent.set(designId, entry);
  before?.shared?.dispose();
  lentChanged();
  return () => {
    if (lent.get(designId) !== entry) return;
    lent.delete(designId);
    entry.shared?.dispose();
    entry.shared = null;
    lentChanged();
  };
}

/**
 * The client the preview panel's map of `designId` asks through while the World designer lends
 * its worker, or `null` (the panel's own). The same client on every call during one loan.
 */
export function mapClientFor(designId: string | null): TerrainClient | null {
  if (designId === null) return null;
  const entry = lent.get(designId);
  if (entry === undefined || entry.client.disposed) return null;
  entry.shared ??= entry.client.share();
  return entry.shared;
}

/** Calls `listener` when a loan starts or ends (for `useSyncExternalStore`). */
export function subscribeMapWorkers(listener: () => void): () => void {
  lentListeners.add(listener);
  return () => {
    lentListeners.delete(listener);
  };
}
