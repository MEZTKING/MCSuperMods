/**
 * What main and its Copy a building worker say to each other (ADR 0145 D10, A6). One job at a
 * time, each with a number; every answer, failure and question names its job, so nothing of a
 * job that was cancelled (the worker's process is killed) is ever taken for a later one. Large
 * things cross as typed arrays, named in a transfer list; between processes (the worker is an
 * Electron utility process, the amendment of 2026-12-09) they are copied.
 *
 * The worker keeps what a session has (its copies, its model, its land, the meshes) only as a
 * cache: main keeps each copy as well, and hands it over again with the next job after a worker
 * was stopped.
 */
import type { BuildingSource } from '@msm/buildings';
import type { VoxelSettings } from '@msm/buildings/models';
import type { Problem } from '@msm/plugin-api';
import type {
  CopyBuildingBlockColoursAnswer,
  CopyBuildingContext,
  CopyBuildingCopyInfo,
  CopyBuildingMakePiecesAnswer,
  CopyBuildingMeshAnswer,
  CopyBuildingPlaceRefusal,
  CopyBuildingReadHeightsAnswer,
  CopyBuildingReplaces,
  CopyBuildingReview,
  CopyBuildingSubject,
  CopyBuildingVec3,
  CopyBuildingWorldReport,
} from '../../shared/copy-building';
import type { WorldPaths } from './world-files';

/**
 * A copy as it crosses between main and the worker and as main keeps it: `CopiedBlocks` with
 * its block entities and entities packed into a few typed arrays, so handing it over copies
 * bytes and builds no objects.
 */
export interface PackedCopy {
  id: string;
  name: string;
  source: BuildingSource;
  /** The reader's problems, kept with the copy. */
  problems: Problem[];
  size: CopyBuildingVec3;
  palette: string[];
  blocks: Int32Array;
  blockEntities: PackedCompounds;
  entities: PackedCompounds;
  dataVersion?: number;
  author?: string;
}

/** A list of positions with their NBT compounds, end to end. */
export interface PackedCompounds {
  /** Three numbers a compound: its position. */
  pos: Float64Array;
  /** Where each compound's bytes end in `nbt`. */
  ends: Uint32Array;
  nbt: Uint8Array;
}

/** Where the block colour table comes from: the asset cache main found for the target. */
export interface ColourSource {
  /** The cache folder, `<msmHome>/cache/assets/<version>`. */
  cacheDir: string;
  /** The derived file beside it. */
  tableFile: string;
  /** The jar the cache was made from. */
  jarSha1: string;
}

/** What every job carries. */
export interface JobEnvelope {
  kind: 'job';
  job: number;
  targetId: string;
  /** The project's own blocks; kept by the worker until another is sent. */
  context?: CopyBuildingContext;
  /** `null`: there are no Minecraft files for the target. */
  colours: ColourSource | null;
  /** Copies the job needs that this worker does not hold. */
  restore?: PackedCopy[];
  request: WorkerRequest;
}

/** A model file with the name it was picked by. */
export interface ModelFile {
  name: string;
  bytes: Uint8Array;
}

export type WorkerRequest =
  | {
      type: 'ping';
      /** The smoke run's check: the worker fills its heap until its process ends. */
      runaway?: boolean;
    }
  | { type: 'readFile'; copyId: string; file: ModelFile }
  | {
      type: 'readWorldBox';
      as: 'copy' | 'ground';
      /** The id the copy or the land gets. */
      id: string;
      world: WorldPaths;
      worldName: string;
      dimension: string;
      from: CopyBuildingVec3;
      to: CopyBuildingVec3;
    }
  | {
      type: 'readHeights';
      world: WorldPaths;
      dimension: string;
      centre: { x: number; z: number };
      radius: number;
    }
  | {
      type: 'voxelise';
      copyId: string;
      /** The model, when the worker does not hold the session's model already. */
      model?: ModelFile;
      settings: VoxelSettings;
    }
  | { type: 'buildPlan'; copyId: string; plan: unknown }
  | { type: 'colours' }
  | {
      type: 'mesh';
      what: CopyBuildingSubject | { type: 'ground'; ground: string };
      only?: number[];
      from?: number;
    }
  | {
      type: 'makePieces';
      copy: string;
      review?: CopyBuildingReview;
      id: string;
      origin?: CopyBuildingVec3;
      source?: BuildingSource;
      from?: number;
    }
  | {
      type: 'place';
      world: WorldPaths;
      dimension: string;
      spot: CopyBuildingVec3;
      what: CopyBuildingSubject;
      origin?: CopyBuildingVec3;
      turns: 0 | 1 | 2 | 3;
      check: boolean;
    }
  | { type: 'exportMcstructure'; what: Extract<CopyBuildingSubject, { type: 'pieces' }> }
  | {
      type: 'putBack';
      world: WorldPaths;
      dimension: string;
      at: CopyBuildingVec3;
      /** The covered box as `worldBoxToNbt` wrote it. */
      box: Uint8Array;
      /** The `UUID`s of the entities the write added, four ints each. */
      removeEntities: Int32Array;
    };

/** A source job's result: the copy for main to keep, and what the window is told. */
export interface SourceResult {
  ok: true;
  packed: PackedCopy;
  copy: CopyBuildingCopyInfo;
}

export interface Refused {
  ok: false;
  problems: Problem[];
}

/** A write's result, before main adds the backup and the record. */
export type PlaceResult =
  | {
      ok: true;
      checked: true;
      at: CopyBuildingVec3;
      size: CopyBuildingVec3;
      replaces: CopyBuildingReplaces;
    }
  | {
      ok: true;
      checked: false;
      at: CopyBuildingVec3;
      size: CopyBuildingVec3;
      blocks: number;
      addedEntities: Int32Array;
    }
  | ({ ok: false } & CopyBuildingPlaceRefusal);

export interface WorkerResults {
  ping: {
    ok: true;
    /** The cap the worker was started with, in megabytes. */
    heapLimitMb: number;
    /** V8's own limit in the worker's process (the cap and the young generation). */
    heapSizeLimitMb?: number;
    /** The file the process runs. */
    entry?: string;
    pid?: number;
  };
  readFile: SourceResult | Refused;
  readWorldBox:
    | (SourceResult & { report: CopyBuildingWorldReport })
    | {
        ok: true;
        ground: { id: string; size: CopyBuildingVec3; blocks: number };
        report: CopyBuildingWorldReport;
      }
    | Refused;
  readHeights: CopyBuildingReadHeightsAnswer;
  voxelise: (SourceResult & { triangles: number }) | Refused | { ok: false; needModel: true };
  buildPlan: SourceResult | Refused;
  colours: CopyBuildingBlockColoursAnswer;
  mesh: CopyBuildingMeshAnswer | { ok: false; needCopy: string };
  makePieces: CopyBuildingMakePiecesAnswer | { ok: false; needCopy: string };
  place: PlaceResult | { ok: false; needCopy: string };
  putBack: PlaceResult;
  exportMcstructure:
    | { ok: true; bytes: Uint8Array; problems: Problem[] }
    | { ok: false; missing: string[]; problems: Problem[] }
    | Refused;
}

/** What a job may ask main for while it runs. */
export type WorkerNeed =
  /** The other files a model names, beside it. */
  | { need: 'files'; names: string[] }
  /** A model's pictures decoded: by a file's name beside the model, or from bytes. */
  | { need: 'pictures'; pictures: { index: number; uri?: string; bytes?: Uint8Array }[] }
  /** Leave to write: main backs the world up and keeps the covered box first. */
  | { need: 'beforeWrite'; covered: Uint8Array; at: CopyBuildingVec3; size: CopyBuildingVec3 };

/** One decoded picture: BGRA with the alpha multiplied in, as `nativeImage` gives it. */
export interface DecodedPicture {
  index: number;
  width: number;
  height: number;
  bgra: Uint8Array;
}

export interface WorkerReplies {
  files: { files: { name: string; bytes: Uint8Array }[] };
  pictures: { pictures: DecodedPicture[] };
  beforeWrite:
    | { ok: true }
    | { ok: false; reason: 'open' | 'cannot_tell' | 'backup_failed'; message: string };
}

/** Main to the worker. */
export type ToWorker =
  | JobEnvelope
  | { kind: 'reply'; job: number; reply: WorkerReplies[keyof WorkerReplies] }
  | { kind: 'replyFailed'; job: number; message: string };

/** The worker to main. */
export type FromWorker =
  | { kind: 'done'; job: number; result: WorkerResults[keyof WorkerResults] }
  | { kind: 'failed'; job: number; message: string }
  | { kind: 'need'; job: number; need: WorkerNeed };

/** What a running job asks main through. */
export interface JobHost {
  ask<K extends WorkerNeed['need']>(
    need: Extract<WorkerNeed, { need: K }>,
    transfer?: ArrayBuffer[],
  ): Promise<WorkerReplies[K]>;
}

/** The buffers of a packed copy, for a transfer list. */
export function packedBuffers(copy: PackedCopy): ArrayBuffer[] {
  const out: ArrayBuffer[] = [];
  for (const array of [
    copy.blocks,
    copy.blockEntities.pos,
    copy.blockEntities.ends,
    copy.blockEntities.nbt,
    copy.entities.pos,
    copy.entities.ends,
    copy.entities.nbt,
  ]) {
    if (
      array.buffer instanceof ArrayBuffer &&
      array.byteLength > 0 &&
      !out.includes(array.buffer)
    ) {
      out.push(array.buffer);
    }
  }
  return out;
}
