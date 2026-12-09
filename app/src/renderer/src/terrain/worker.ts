/**
 * The terrain worker (ADR 0119 D5; B580): a Vite module worker in its own chunk, loaded by
 * `client.ts` with `?worker` as Monaco's workers are. It is the only module of the app that
 * imports `@msm/terrain` (a test checks), so noise is never sampled on the renderer's main thread.
 *
 * - **One world a client** (F9; B1039): a `world` message replaces the world of the client that
 *   sent it (its `owner`; one client a worker before B1039, so `0` when left out) and the work
 *   queued for that client's world before; another client's world on the same worker stays. The
 *   World designer's worker also answers the preview panel's map of the design (two clients, at
 *   most two worlds); a request names its world by hash. `release` drops a client's world.
 * - **Jobs one by one, yielding between them**, so a `cancel` or a newer world arriving while a
 *   job runs is seen before the next job starts. A job already running finishes (sampling is
 *   synchronous); the client drops its answer. Worlds go first, then coarse passes, then fine.
 * - **Typed arrays are transferred** to the main thread, not copied: the engine must hand out
 *   fresh arrays (not ones it keeps in a cache), since a transferred buffer is emptied here.
 * - **A feature at a spot** (B1172): a `featureAt` message places one configured feature over
 *   the window it carries (Try it's sapling grown into a tree), with the project's files it
 *   carries (kept under its hash, so the engine's form of them is made once) over vanilla's by
 *   key. It needs no world and goes in the queue with the coarse passes.
 * - Vanilla's files arrive once per key (`vanilla`) and are kept, the last
 *   {@link VANILLA_KEPT} keys (the client sends them in the same order and keeps the same count);
 *   a world names them by key.
 */

import * as terrain from '@msm/terrain';
import type {
  ColumnStage,
  ColumnWindow,
  FeatureAtSpotRequest,
  FeatureAtSpotResult,
  FeatureAtSpotWindow,
  MapRegion,
  SliceRegion,
  TerrainAnswer,
  TerrainFacts,
  TerrainRequest,
  TerrainSource,
  Unsupported,
  WorkerInbound,
  WorkerOutbound,
  WorldgenFileMap,
  WorldgenFiles,
  WorldSummary,
} from './client';

/** Whether two types are the same (each assignable to the other). */
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;

/**
 * `client.ts` mirrors the engine's protocol types so that nothing outside this worker imports
 * the engine; this fails to compile when the two drift apart.
 */
export const PROTOCOL_MATCHES_ENGINE: [
  Same<TerrainRequest, terrain.TerrainRequest>,
  Same<TerrainAnswer, terrain.TerrainAnswer>,
  Same<WorldgenFiles, terrain.WorldgenFiles>,
  Same<TerrainFacts, terrain.TerrainTargetFacts>,
  Same<TerrainSource, terrain.TerrainSource>,
  Same<Unsupported, terrain.Unsupported>,
  Same<MapRegion, terrain.MapRegion>,
  Same<SliceRegion, terrain.SliceRegion>,
  Same<ColumnWindow, terrain.ColumnWindow>,
  Same<ColumnStage, terrain.ColumnStage>,
  Same<FeatureAtSpotRequest, terrain.FeatureAtSpotRequest>,
  Same<FeatureAtSpotResult, terrain.FeatureAtSpotResult>,
  Same<FeatureAtSpotWindow, terrain.FeatureAtSpotWindow>,
] = [true, true, true, true, true, true, true, true, true, true, true, true, true];

/**
 * The engine functions the worker calls (tests pass a fake); `placeFeatureAt` (B1172) may be left
 * out of a fake that never asks for a feature.
 */
export type TerrainEngine = Pick<
  typeof terrain,
  | 'createTerrainWorld'
  | 'sampleBiomes'
  | 'sampleHeights'
  | 'sampleSlice'
  | 'sampleValues'
  | 'buildColumns'
  | 'seedFromText'
> &
  Partial<Pick<typeof terrain, 'placeFeatureAt'>>;

/** Vanilla file sets kept by key, oldest dropped first (`client.ts` keeps the same count). */
export const VANILLA_KEPT = 2;

type WorldJob = Extract<WorkerInbound, { type: 'world' }>;
type SampleJob = Extract<TerrainRequest, { pass: 'coarse' | 'fine' }>;
type FeatureJob = Extract<WorkerInbound, { type: 'featureAt' }>;
type Job = WorldJob | SampleJob | FeatureJob;

/** What the worker's message handler calls. */
export interface TerrainHost {
  receive(message: WorkerInbound): void;
  /** Jobs waiting (for tests). */
  readonly queued: number;
}

/** Sends a message to the main thread, transferring the listed buffers. */
export type PostOutbound = (message: WorkerOutbound, transfer: ArrayBuffer[]) => void;

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function bufferOf(array: ArrayBufferView): ArrayBuffer | null {
  return array.buffer instanceof ArrayBuffer ? array.buffer : null;
}

/** The buffers of an answer's typed arrays, each once. */
function transferList(data: TerrainAnswer['data']): ArrayBuffer[] {
  const views: ArrayBufferView[] = [];
  if (ArrayBuffer.isView(data)) views.push(data);
  else if ('cells' in data) views.push(data.cells);
  else views.push(data.blocks);
  const out = new Set<ArrayBuffer>();
  for (const view of views) {
    const buffer = bufferOf(view);
    if (buffer !== null) out.add(buffer);
  }
  return [...out];
}

/**
 * The worker's logic, apart from the worker scope so tests can drive it.
 *
 * @param engine - `@msm/terrain`, or a fake.
 * @param post - Sends to the main thread.
 * @param schedule - Runs the next job later (default `setTimeout(run, 0)`, which lets waiting
 *   messages in first).
 */
export function createTerrainHost(
  engine: TerrainEngine,
  post: PostOutbound,
  schedule: (run: () => void) => void = (run) => {
    setTimeout(run, 0);
  },
): TerrainHost {
  // Each client's world, by its owner number (B1039).
  const worlds = new Map<number, { hash: string; world: terrain.TerrainWorld }>();
  const vanilla = new Map<string, WorldgenFileMap>();
  // The feature files last used (B1172), kept by hash so the engine reads them into its form once.
  let featureFiles: { key: string; files: WorldgenFiles } | null = null;
  let queue: Job[] = [];
  let scheduled = false;

  const ownerOf = (job: WorldJob): number => job.owner ?? 0;
  const worldOf = (hash: string): terrain.TerrainWorld | null => {
    for (const held of worlds.values()) if (held.hash === hash) return held.world;
    return null;
  };
  /** The hashes other owners hold or have asked for: their queued work stays. */
  const heldByOthers = (owner: number): Set<string> => {
    const out = new Set<string>();
    for (const [other, held] of worlds) if (other !== owner) out.add(held.hash);
    for (const job of queue) {
      if (job.type === 'world' && ownerOf(job) !== owner) out.add(job.filesHash);
    }
    return out;
  };
  /** Drops an owner's world and what was queued for it (or for a world of it still queued). */
  const dropOwner = (owner: number, keep: string | null): void => {
    const gone = new Set<string>();
    const held = worlds.get(owner);
    if (held !== undefined) gone.add(held.hash);
    for (const job of queue) {
      if (job.type === 'world' && ownerOf(job) === owner) gone.add(job.filesHash);
    }
    worlds.delete(owner);
    const others = heldByOthers(owner);
    if (keep !== null) others.add(keep);
    queue = queue.filter((job) =>
      job.type === 'world'
        ? ownerOf(job) !== owner
        : // A feature at a spot names no world: it stays.
          job.type === 'featureAt' || !gone.has(job.filesHash) || others.has(job.filesHash),
    );
  };

  const next = (): Job | undefined => {
    let index = queue.findIndex((job) => job.type === 'world');
    if (index < 0) {
      index = queue.findIndex(
        (job) => job.type === 'featureAt' || (job.type !== 'world' && job.pass === 'coarse'),
      );
    }
    if (index < 0) index = 0;
    const [job] = queue.splice(index, 1);
    return job;
  };

  const makeWorld = (job: WorldJob): void => {
    const owner = ownerOf(job);
    worlds.delete(owner);
    const started = performance.now();
    try {
      let files: WorldgenFileMap | null = null;
      if (job.vanillaKey !== null) {
        const kept = vanilla.get(job.vanillaKey);
        if (kept === undefined) {
          throw new Error('The vanilla files for this world were not sent.');
        }
        files = kept;
      }
      const seed = engine.seedFromText(job.spec.seed);
      const made = engine.createTerrainWorld({
        files: { vanilla: files, project: job.spec.project },
        source: job.spec.source,
        seed,
        facts: job.spec.facts,
      });
      worlds.set(owner, { hash: job.filesHash, world: made });
      const summary: WorldSummary = {
        generator: made.generator,
        minY: made.minY,
        height: made.height,
        seaLevel: made.seaLevel,
        biomesKnown: made.biomesKnown,
        seed: seed.toString(),
        unsupported: made.unsupported(),
        ms: performance.now() - started,
      };
      post({ type: 'world', token: job.token, filesHash: job.filesHash, summary }, []);
    } catch (error) {
      post(
        {
          type: 'error',
          token: job.token,
          request: 'world',
          pass: null,
          message: messageOf(error),
        },
        [],
      );
    }
  };

  const sample = (job: SampleJob): void => {
    const current = worldOf(job.filesHash);
    if (current === null) {
      post(
        {
          type: 'error',
          token: job.token,
          request: job.type,
          pass: job.pass,
          message: 'The world changed before this part was drawn.',
        },
        [],
      );
      return;
    }
    const started = performance.now();
    // Carving is asked per request (B1037): the Side cut's and the ground's fine passes only.
    const carve: [] | [{ carve: true }] = job.carve === true ? [{ carve: true }] : [];
    try {
      let data: TerrainAnswer['data'];
      let notes: readonly Unsupported[] = [];
      switch (job.type) {
        case 'biomes':
          data = engine.sampleBiomes(current, job.region as MapRegion);
          break;
        case 'heights':
          data = engine.sampleHeights(
            current,
            job.region as MapRegion,
            job.fn === 'ocean_floor' ? 'ocean_floor' : 'surface',
            ...carve,
          );
          break;
        case 'slice':
          data = engine.sampleSlice(current, job.region as SliceRegion, ...carve);
          break;
        case 'values':
          data = engine.sampleValues(current, job.fn, job.region as MapRegion | SliceRegion);
          break;
        case 'columns': {
          const columns = engine.buildColumns(
            current,
            job.region as ColumnWindow,
            job.stage ?? 'terrain',
            ...carve,
          );
          data = columns;
          notes = columns.notes;
          break;
        }
      }
      const answer: TerrainAnswer = {
        token: job.token,
        type: job.type,
        pass: job.pass,
        ms: performance.now() - started,
        data,
        notes,
      };
      post({ type: 'answer', answer }, transferList(data));
    } catch (error) {
      post(
        {
          type: 'error',
          token: job.token,
          request: job.type,
          pass: job.pass,
          message: messageOf(error),
        },
        [],
      );
    }
  };

  const placeFeature = (job: FeatureJob): void => {
    const started = performance.now();
    try {
      if (engine.placeFeatureAt === undefined) throw new Error('Features are not placed here.');
      let files: WorldgenFileMap | null = null;
      if (job.vanillaKey !== null) {
        const kept = vanilla.get(job.vanillaKey);
        if (kept === undefined) throw new Error('The vanilla files for this tree were not sent.');
        files = kept;
      }
      const key = `${job.filesHash} ${job.vanillaKey ?? ''}`;
      if (featureFiles === null || featureFiles.key !== key) {
        featureFiles = { key, files: { vanilla: files, project: job.project } };
      }
      const result = engine.placeFeatureAt({ ...job.request, files: featureFiles.files });
      post({ type: 'featureAt', token: job.token, result, ms: performance.now() - started }, []);
    } catch (error) {
      post(
        {
          type: 'featureAt',
          token: job.token,
          result: null,
          ms: performance.now() - started,
          message: messageOf(error),
        },
        [],
      );
    }
  };

  const run = (): void => {
    scheduled = false;
    const job = next();
    if (job !== undefined) {
      if (job.type === 'world') makeWorld(job);
      else if (job.type === 'featureAt') placeFeature(job);
      else sample(job);
    }
    if (queue.length > 0 && !scheduled) {
      scheduled = true;
      schedule(run);
    }
  };

  return {
    get queued() {
      return queue.length;
    },
    receive(message) {
      switch (message.type) {
        case 'vanilla':
          vanilla.delete(message.key);
          vanilla.set(message.key, message.files);
          while (vanilla.size > VANILLA_KEPT) vanilla.delete(vanilla.keys().next().value as string);
          return;
        case 'release':
          dropOwner(message.owner, null);
          return;
        case 'cancel':
          queue = queue.filter((job) => job.token !== message.token);
          return;
        case 'world':
          // The new world replaces this client's old one: what was queued for it is dropped.
          dropOwner(ownerOf(message), message.filesHash);
          queue.push(message);
          break;
        default:
          queue.push(message);
      }
      if (!scheduled) {
        scheduled = true;
        schedule(run);
      }
    },
  };
}

interface WorkerScope {
  postMessage(message: unknown, transfer: Transferable[]): void;
  onmessage: ((event: MessageEvent<WorkerInbound>) => void) | null;
}

// Wired only inside a worker; tests import the module in Node and call `createTerrainHost`.
if (typeof (globalThis as { WorkerGlobalScope?: unknown }).WorkerGlobalScope !== 'undefined') {
  const scope = globalThis as unknown as WorkerScope;
  const host = createTerrainHost(terrain, (message, transfer) =>
    scope.postMessage(message, transfer),
  );
  scope.onmessage = (event) => host.receive(event.data);
}
