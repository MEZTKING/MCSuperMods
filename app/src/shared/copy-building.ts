/**
 * Copy a building's IPC shapes (ADR 0145 D10, D11; B1123): what the window asks main's
 * `copyBuilding:*` channels and what they answer. Types and plain numbers only, so the window
 * and the preload carry none of the heavy code: readers, the voxeliser, the plan generator, the
 * mesher, the colour table and world files run in main's worker.
 *
 * How the channels fit together. Every call names a `session` (one dialog or Studio; one worker
 * in main). A source channel (`readFile`, `readWorldBox`, `voxelise`, `buildPlan`) leaves a
 * **copy** in the session and answers its {@link CopyBuildingCopyInfo}; the blocks themselves
 * never come to the window. `mesh` draws a copy (or a project building's pieces, or the land
 * read by `readWorldBox` with `as: 'ground'`) as typed arrays in bounded parts; `makePieces`
 * answers the elements of the building and its pieces as JSON text in bounded parts;
 * `placeInSave` and `installForGame` put it in a world. `cancel` stops the session's running
 * job; nothing a session holds is lost by it unless `forget` is set.
 *
 * @packageDocumentation
 */

import type { BuildingSource, BuildingStats, Replaced } from '@msm/buildings';
import type { VoxelSettings } from '@msm/buildings/models';
import type { Problem } from '@msm/plugin-api';
import type { WorldBackupRef } from './platform';

/** The most bytes of typed arrays or JSON text one answer carries; larger results come in parts. */
export const COPY_BUILDING_MESSAGE_MAX_BYTES = 16 * 1024 * 1024;
/** The largest building or model file the window may hand over itself (as `dialog:pickFiles`). */
export const COPY_BUILDING_GIVEN_FILE_MAX_BYTES = 32 * 1024 * 1024;
/** The largest file main reads from disk for a copy (ADR 0145 D5's 256 MB). */
export const COPY_BUILDING_FILE_MAX_BYTES = 256 * 1024 * 1024;
/** The most other files (buffers, materials, pictures) one model may name. */
export const COPY_BUILDING_MODEL_FILES_MAX = 64;
/** The most pieces a project building is meshed or placed from (ADR 0145 D9). */
export const COPY_BUILDING_PIECES_MAX = 1000;
/** The most lines of **Blocks that change** and of the block counts one answer lists. */
export const COPY_BUILDING_LIST_MAX = 2000;
/** The most worlds `listWorldBox` lists. */
export const COPY_BUILDING_WORLDS_MAX = 500;
/** The widest top-down map, in blocks from the centre (`@msm/interop`'s limit). */
export const COPY_BUILDING_HEIGHTS_MAX_RADIUS = 256;
/** A side longer than this makes main shrink a model's picture before it is used (A7). */
export const COPY_BUILDING_PICTURE_MAX_SIDE = 4096;
/** The largest data pack `installForGame` takes. */
export const COPY_BUILDING_PACK_MAX_BYTES = 64 * 1024 * 1024;
/** How deep below each column's highest block the land of `as: 'ground'` is kept (A8). */
export const COPY_BUILDING_GROUND_DEPTH = 48;

/** Three whole numbers: x, y, z. */
export type CopyBuildingVec3 = [number, number, number];

/**
 * What the project adds to the target for a session: its own blocks, so a copy keeps them
 * (`blockStates`: a block's name to its properties' values and defaults, the vendored table's
 * form) and the view draws the full ones as cubes. Sent with a session's first call, or again
 * when it changes; a session without one knows Minecraft's blocks only.
 */
export interface CopyBuildingContext {
  blockStates?: Record<string, [Record<string, string[]>, Record<string, string>]>;
  fullBlocks?: string[];
}

/** The review step's settings (ADR 0145 D7), applied in this order to the session's copy. */
export interface CopyBuildingReview {
  /** **Use instead…**: a source block's name to the block (or state) to use. */
  choices?: Record<string, string>;
  /** Quarter turns clockwise seen from above. */
  turns?: 0 | 1 | 2 | 3;
  mirror?: 'left_right' | 'front_back';
  /** **Trim empty edges**. */
  trim?: boolean;
}

/** What a copy is after the review settings: what the review step shows beside the view. */
export interface CopyBuildingCopyInfo {
  /** The copy's id in its session, for `mesh`, `makePieces` and `placeInSave`. */
  id: string;
  name: string;
  /** Where it came from, as the building element will keep it. */
  source: BuildingSource;
  size: CopyBuildingVec3;
  /** The block that lands on the chosen spot unless another is given: the middle of the bottom layer. */
  origin: CopyBuildingVec3;
  /** Size, counts and each block with its count (at most {@link COPY_BUILDING_LIST_MAX} lines). */
  stats: BuildingStats;
  /** **Blocks that change**, the largest count first (at most {@link COPY_BUILDING_LIST_MAX}). */
  replaced: Replaced[];
  /** Block entities left out because their block became another block. */
  droppedBlockEntities: number;
  /** The source's data version, when it carries one. */
  dataVersion: number | null;
  /**
   * Everything to say: the reader's notes, and an error for a copy past a limit
   * (`buildings.copy-*`), which `makePieces` and `placeInSave` then refuse.
   */
  problems: Problem[];
}

/** A source channel's answer. `cancelled`: the user closed the open dialog. */
export type CopyBuildingSourceAnswer =
  | { ok: true; copy: CopyBuildingCopyInfo }
  | { ok: false; cancelled?: true; problems: Problem[] };

/** `copyBuilding:readFile`. Without `file`, main shows the open dialog and reads the file itself. */
export interface CopyBuildingReadFileRequest {
  session: string;
  targetId: string;
  context?: CopyBuildingContext;
  /** A file the window already holds (Import Structure…, a drop). */
  file?: { name: string; data: Uint8Array };
}

/** A world a box can be copied from or a building put into. */
export interface CopyBuildingWorld {
  /** `<game folder id>/<world folder>`, or `folder:<n>/<world folder>` for a chosen folder. */
  id: string;
  name: string;
  folder: string;
  /** The game folder it is in; `null` for a folder the user chose. */
  gameFolder: { id: string; name: string } | null;
  lastPlayed: string | null;
  versionName: string | null;
  dataVersion: number | null;
  /** Whether a box can be read from it (ADR 0145 CL3). */
  readable: boolean;
}

/** One building put straight into a save and still there to take back out. */
export interface CopyBuildingPlaced {
  /** The record's name, `placed-<stamp>`. */
  name: string;
  /** What was placed. */
  building: string;
  dimension: string;
  /** The lowest corner of the box that was written. */
  at: CopyBuildingVec3;
  size: CopyBuildingVec3;
  /** ISO 8601. */
  placedAt: string;
  /** The backup made before the write. */
  backup: string;
}

/** One world in detail. */
export interface CopyBuildingWorldDetail extends CopyBuildingWorld {
  /** The dimensions whose files the save has, the Overworld first. */
  dimensions: string[];
  /** Where the player stood when the game last saved, when the save says. */
  player: { dimension: string; pos: CopyBuildingVec3 } | null;
  spawn: { dimension: string; pos: CopyBuildingVec3 } | null;
  /** Whether the game has the world open now (ADR 0145 A6). */
  open: 'open' | 'closed' | 'unknown';
  /** Buildings put straight into this save that can be taken back out, the newest first. */
  placed: CopyBuildingPlaced[];
}

/**
 * `copyBuilding:listWorldBox`. Plain: the worlds of every known game folder and the folders
 * chosen in this run. `chooseFolder`: main shows the folder dialog first (**Choose a world
 * folder…**) and answers the list with `chosen` set. `world`: that world in detail.
 */
export interface CopyBuildingListWorldsRequest {
  targetId: string;
  chooseFolder?: boolean;
  world?: string;
}

export interface CopyBuildingListWorldsAnswer {
  worlds: CopyBuildingWorld[];
  /** The id of the folder just chosen; `null` when the dialog was closed. */
  chosen?: string | null;
  /** Why the chosen folder is not a world, as a sentence. */
  refused?: string;
  detail?: CopyBuildingWorldDetail;
}

/** `copyBuilding:readWorldBox`: a box out of a save, as the session's copy or as its land. */
export interface CopyBuildingReadWorldBoxRequest {
  session: string;
  targetId: string;
  context?: CopyBuildingContext;
  world: string;
  /** `minecraft:overworld`, `minecraft:the_nether`, `minecraft:the_end` or a data pack's own. */
  dimension: string;
  /** Two corners, both inside the box; either may be the larger on any axis. */
  from: CopyBuildingVec3;
  to: CopyBuildingVec3;
  /**
   * `copy` (the default): the box becomes the session's copy. `ground`: it becomes the
   * session's land for **Put it in my world**'s preview, the top
   * {@link COPY_BUILDING_GROUND_DEPTH} blocks of each column, drawn by `mesh`.
   */
  as?: 'copy' | 'ground';
}

/** What a read found besides the blocks. */
export interface CopyBuildingWorldReport {
  /** The world position of the box's lowest corner. */
  origin: CopyBuildingVec3;
  chunks: { read: number; missing: number; notFull: number };
  /** Entities in the box that were left behind (mobs, dropped items). */
  entitiesLeft: number;
  /** The oldest and newest data version among the chunks read. */
  dataVersions: { oldest: number; newest: number } | null;
}

export type CopyBuildingReadWorldBoxAnswer =
  | { ok: true; copy: CopyBuildingCopyInfo; report: CopyBuildingWorldReport }
  | {
      ok: true;
      ground: { id: string; size: CopyBuildingVec3; blocks: number };
      report: CopyBuildingWorldReport;
    }
  | { ok: false; problems: Problem[] };

/** `copyBuilding:readHeights`: the top-down map around a spot. */
export interface CopyBuildingReadHeightsRequest {
  session: string;
  targetId: string;
  world: string;
  dimension: string;
  centre: { x: number; z: number };
  /** In blocks, at most {@link COPY_BUILDING_HEIGHTS_MAX_RADIUS}. */
  radius: number;
}

export type CopyBuildingReadHeightsAnswer =
  | {
      ok: true;
      /** The world X and Z of column (0, 0). */
      origin: { x: number; z: number };
      /** Columns along X and Z. */
      size: { x: number; z: number };
      /** Each column's highest block's Y, indexed `z * size.x + x`; -32768 where there is none. */
      heights: Int16Array;
      /** Three bytes a column, indexed as `heights`: the highest block's top colour as sRGB. */
      colours: Uint8Array;
      /** Whether the colours come from Minecraft's files (else greys). */
      coloured: boolean;
      /** The chunks of the map and each one's state, indexed `z * countX + x`. */
      chunks: {
        x: number;
        z: number;
        countX: number;
        countZ: number;
        states: CopyBuildingChunkState[];
      };
    }
  | { ok: false; problems: Problem[] };

/** What a chunk is, for reading it and for writing into it (`@msm/interop`'s states). */
export type CopyBuildingChunkState =
  | 'ok'
  | 'missing'
  | 'not_full'
  | 'old_version'
  | 'newer_version'
  | 'unreadable';

/**
 * `copyBuilding:voxelise`. `model: 'pick'` shows the open dialog; `'current'` makes the
 * session's model again with other settings; an object is a model the window holds (a kept
 * asset, for **Make it again**) with the other files it names.
 */
export interface CopyBuildingVoxeliseRequest {
  session: string;
  targetId: string;
  context?: CopyBuildingContext;
  model:
    | 'pick'
    | 'current'
    | { name: string; data: Uint8Array; files?: { name: string; data: Uint8Array }[] };
  settings?: VoxelSettings;
  /** Answer the picked model's own file, so the window can keep it as an asset. */
  keep?: boolean;
}

export type CopyBuildingVoxeliseAnswer =
  | {
      ok: true;
      copy: CopyBuildingCopyInfo;
      model: {
        name: string;
        /** The model file's size in bytes. */
        bytes: number;
        triangles: number;
        /**
         * The model's own file when `keep` was asked and it is at most
         * {@link COPY_BUILDING_MESSAGE_MAX_BYTES}; `null` otherwise.
         */
        file: Uint8Array | null;
      };
    }
  | { ok: false; cancelled?: true; problems: Problem[] };

/** `copyBuilding:buildPlan`: a building plan (ADR 0145 D6) built into the session's copy. */
export interface CopyBuildingBuildPlanRequest {
  session: string;
  targetId: string;
  context?: CopyBuildingContext;
  /** The plan as JSON; checked in main before it is built. */
  plan: unknown;
}

/** `copyBuilding:blockColours`: the block colour table (ADR 0145 D5, A8). */
export interface CopyBuildingBlockColoursRequest {
  targetId: string;
}

export type CopyBuildingBlockColoursAnswer =
  | {
      available: true;
      /** The blocks' names, sorted. */
      blocks: string[];
      /** Three bytes a block: the average side colour as sRGB. */
      side: Uint8Array;
      /** Three bytes a block: the average top colour. */
      top: Uint8Array;
    }
  | { available: false; reason: 'no-minecraft-files' | 'unknown-target'; message: string };

/** One piece of a project building, for `mesh` and `placeInSave`. */
export interface CopyBuildingPieceInput {
  /**
   * A name for this piece's contents, chosen by the window: the same key always stands for the
   * same `data`. Main keeps what it was given by key, so `data` is sent once.
   */
  key: string;
  /** The piece's lowest corner in the building's box. */
  offset: CopyBuildingVec3;
  /** The piece's `minecraft:structure_template` data as JSON text (UTF-8), when main lacks it. */
  data?: Uint8Array;
}

/** What `mesh` and `placeInSave` work on. */
export type CopyBuildingSubject =
  | { type: 'copy'; copy: string; review?: CopyBuildingReview }
  | { type: 'pieces'; size: CopyBuildingVec3; pieces: CopyBuildingPieceInput[] };

/** `copyBuilding:mesh`. */
export interface CopyBuildingMeshRequest {
  session: string;
  targetId: string;
  context?: CopyBuildingContext;
  what: CopyBuildingSubject | { type: 'ground'; ground: string };
  /** Mesh only these pieces (places in `what.pieces`): the edited one and its neighbours. */
  only?: number[];
  /** Go on from this place (an earlier answer's `next`). */
  from?: number;
}

/**
 * One meshed piece. Every face is a quad of four corners of its own; the indices are always
 * `4q, 4q + 1, 4q + 2, 4q, 4q + 2, 4q + 3` for quad `q` and are not sent.
 */
export interface CopyBuildingMeshPiece {
  /** The piece's place in the building (the order of `what.pieces`, or the grid's order). */
  index: number;
  /** Its lowest corner in the building's box, in blocks. */
  offset: CopyBuildingVec3;
  size: CopyBuildingVec3;
  quads: number;
  /** Three ints a corner: x, y, z in sixteenths of a block from the piece's lowest corner. */
  positions: Int16Array;
  /** Four bytes a corner: red, green, blue with the face's shade in them, then 255. */
  colours: Uint8Array;
}

export type CopyBuildingMeshAnswer =
  | {
      ok: true;
      /** The box that was meshed. */
      size: CopyBuildingVec3;
      pieces: CopyBuildingMeshPiece[];
      /** Where to go on; `null` when this was the last part. */
      next: number | null;
      /** Of the whole mesh, not of this part. */
      total: { pieces: number; quads: number; blocks: number };
      /** Whether the colours come from Minecraft's files; `false`: "Colours need Minecraft's files". */
      coloured: boolean;
      /** A copy after the review settings (first part of `what.type: 'copy'` only). */
      copy?: CopyBuildingCopyInfo;
    }
  | {
      ok: false;
      /** Piece keys main has no contents for: send the call again with their `data`. */
      missing?: string[];
      problems: Problem[];
    };

/** `copyBuilding:makePieces`: the elements of the building and its pieces. */
export interface CopyBuildingMakePiecesRequest {
  session: string;
  targetId: string;
  copy: string;
  review?: CopyBuildingReview;
  /** The building's element id, `<namespace>:<path>`. */
  id: string;
  /** The block that lands on the chosen spot, in the box after the review settings. */
  origin?: CopyBuildingVec3;
  /** What the element keeps as its source instead of the copy's own (a kept model's asset). */
  source?: BuildingSource;
  from?: number;
}

export type CopyBuildingMakePiecesAnswer =
  | {
      ok: true;
      /** The `msm:building` element `{ id, kind, data }` as JSON text (first part only). */
      building: Uint8Array | null;
      /** Each piece's element `{ id, kind, data }` as JSON text, in grid order. */
      pieces: Uint8Array[];
      next: number | null;
      /** The number of pieces in all. */
      total: number;
      problems: Problem[];
    }
  | { ok: false; problems: Problem[] };

/** What a building would replace in a world (`placeInSave` with `check`). */
export interface CopyBuildingReplaces {
  /** Blocks of the world that become another block. */
  blocks: number;
  /** Block entities among them (chests, signs, spawners). */
  blockEntities: number;
  /** Containers among them that hold something. */
  containersWithItems: number;
  /** The blocks that go, by name with their count, the most first (at most 50). */
  byBlock: { block: string; count: number }[];
}

/** Why a building cannot go straight into a save, with A1's sentence. */
export interface CopyBuildingPlaceRefusal {
  reason:
    | 'open'
    | 'cannot_tell'
    | 'chunks'
    | 'other_data_version'
    | 'too_large'
    | 'unknown_world'
    | 'backup_failed'
    | 'failed';
  message: string;
  /** For `chunks`: each chunk that refuses, by chunk coordinates. */
  chunks?: {
    x: number;
    z: number;
    reason: Exclude<CopyBuildingChunkState, 'ok'> | 'outside_height';
  }[];
}

/** `copyBuilding:placeInSave` (ADR 0145 D11, A1). */
export interface CopyBuildingPlaceRequest {
  session: string;
  targetId: string;
  context?: CopyBuildingContext;
  world: string;
  dimension: string;
  /** The world block the building's origin block lands on. */
  spot: CopyBuildingVec3;
  what: CopyBuildingSubject;
  /** The building's origin block; the middle of the bottom layer when left out. */
  origin?: CopyBuildingVec3;
  /** Quarter turns about the origin block, as the `turned_90`, `_180` and `_270` functions turn. */
  turns?: 0 | 1 | 2 | 3;
  /** A name for the record (the building's id or name). */
  building?: string;
  /** Only check: nothing is backed up or written, and the answer says what would be replaced. */
  check?: boolean;
}

export type CopyBuildingPlaceAnswer =
  | {
      ok: true;
      checked: true;
      /** The lowest corner of the box that would be written. */
      at: CopyBuildingVec3;
      size: CopyBuildingVec3;
      replaces: CopyBuildingReplaces;
    }
  | {
      ok: true;
      checked: false;
      at: CopyBuildingVec3;
      size: CopyBuildingVec3;
      /** Blocks written. */
      blocks: number;
      /** The backup made first. */
      backup: WorldBackupRef;
      /** The record to hand to `takeBackOut`. */
      placed: string;
    }
  | ({ ok: false } & CopyBuildingPlaceRefusal);

/** `copyBuilding:takeBackOut`: writes back what a `placeInSave` covered. */
export interface CopyBuildingTakeBackOutRequest {
  session: string;
  targetId: string;
  world: string;
  /** A record's name from `placeInSave` or a world's `placed` list. */
  placed: string;
}

export type CopyBuildingTakeBackOutAnswer =
  | { ok: true; backup: WorldBackupRef; blocks: number }
  | ({ ok: false } & CopyBuildingPlaceRefusal);

/** `copyBuilding:installForGame` (ADR 0145 D11, **In the game**). */
export interface CopyBuildingInstallRequest {
  targetId: string;
  world: string;
  /** The project's data pack. */
  pack: { fileName: string; data: Uint8Array };
  /** The building's function and where to run it, for the line to type. */
  run?: { function: string; dimension: string; spot: CopyBuildingVec3 };
}

export type CopyBuildingInstallAnswer =
  | {
      ok: true;
      /** Where the pack went. */
      path: string;
      /** The backup made first; `null` when backups before installing are off. */
      backup: WorldBackupRef | null;
      /** The line to type in the game or the server console, without a leading slash. */
      line: string | null;
    }
  | { ok: false; message: string };

/**
 * `copyBuilding:exportMcstructure` (ADR 0145 D12 with ADR 0146 A8; B1147, B1131): a project
 * building's pieces joined and written as one Bedrock structure (`.mcstructure`) into a file main
 * asks for with its own save dialog after the file is made.
 */
export interface CopyBuildingExportMcstructureRequest {
  session: string;
  targetId: string;
  context?: CopyBuildingContext;
  what: Extract<CopyBuildingSubject, { type: 'pieces' }>;
  /** The file name the save dialog offers, without its ending. */
  name: string;
}

export type CopyBuildingExportMcstructureAnswer =
  | {
      ok: true;
      /** Where the file went. */
      path: string;
      /** What changed on the way to Bedrock (warnings and notes). */
      problems: Problem[];
    }
  | {
      ok: false;
      /** The user closed the save dialog: nothing was written. */
      cancelled?: true;
      /** Piece keys main has no contents for: send the call again with their `data`. */
      missing?: string[];
      problems: Problem[];
    };

/** `copyBuilding:cancel`. */
export interface CopyBuildingCancelRequest {
  session: string;
  /** The dialog closed: forget the session's copies, model and land as well. */
  forget?: boolean;
}

/** The Copy a building service of the preload bridge and of main. */
export interface CopyBuildingPlatform {
  readFile(request: CopyBuildingReadFileRequest): Promise<CopyBuildingSourceAnswer>;
  listWorldBox(request: CopyBuildingListWorldsRequest): Promise<CopyBuildingListWorldsAnswer>;
  readWorldBox(request: CopyBuildingReadWorldBoxRequest): Promise<CopyBuildingReadWorldBoxAnswer>;
  readHeights(request: CopyBuildingReadHeightsRequest): Promise<CopyBuildingReadHeightsAnswer>;
  voxelise(request: CopyBuildingVoxeliseRequest): Promise<CopyBuildingVoxeliseAnswer>;
  buildPlan(request: CopyBuildingBuildPlanRequest): Promise<CopyBuildingSourceAnswer>;
  blockColours(request: CopyBuildingBlockColoursRequest): Promise<CopyBuildingBlockColoursAnswer>;
  mesh(request: CopyBuildingMeshRequest): Promise<CopyBuildingMeshAnswer>;
  makePieces(request: CopyBuildingMakePiecesRequest): Promise<CopyBuildingMakePiecesAnswer>;
  placeInSave(request: CopyBuildingPlaceRequest): Promise<CopyBuildingPlaceAnswer>;
  takeBackOut(request: CopyBuildingTakeBackOutRequest): Promise<CopyBuildingTakeBackOutAnswer>;
  installForGame(request: CopyBuildingInstallRequest): Promise<CopyBuildingInstallAnswer>;
  /** Absent in an older preload: the Building Studio then leaves the Bedrock export off. */
  exportMcstructure?(
    request: CopyBuildingExportMcstructureRequest,
  ): Promise<CopyBuildingExportMcstructureAnswer>;
  cancel(request: CopyBuildingCancelRequest): Promise<void>;
}
