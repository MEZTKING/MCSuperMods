/**
 * The jobs of main's Copy a building worker (ADR 0145 D10, A5 to A8): every reader, the
 * voxeliser, the plan generator, the mesher, the colour table and a save's files. Pure code and
 * Node only: no `electron`, no `platform/` module of main (a test holds this). The worker entry
 * (`../platform/copy-building-worker.ts`) only passes messages to {@link createJobRunner}; a
 * test can run the same jobs without a thread.
 *
 * What a runner holds for its session (copies, the model, the land, pieces, meshes) is a cache:
 * main keeps each copy too and hands it over again after a worker was terminated.
 *
 * @packageDocumentation
 */

import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync, gunzipSync, inflateSync } from 'node:zlib';
import {
  type BlockColourTable,
  blockColourTableOf,
  buildingStats,
  type CopiedBlocks,
  checkLimits,
  clampOrigin,
  defaultOrigin,
  joinPieceBlocks,
  makeBuilding,
  nameOfState,
  pieceBlocksOfTemplate,
  type Replaced,
  replaceBlocks,
  splitIntoPieces,
  stateAt,
  type TargetBlockStates,
  trim,
  turnBlockPos,
  turnBlocks,
} from '@msm/buildings';
import {
  type BuildingMesh,
  blockColours,
  fullBlocksOf,
  type MeshPieceInput,
  meshBuilding,
  meshBuildingPiece,
  meshGround,
} from '@msm/buildings/mesh';
import {
  type ModelCubes,
  type ModelMesh,
  type ModelTexture,
  meshFromCubes,
  modelBlockSet,
  modelFileNeeds,
  readModel,
  textureFromPremultipliedBgra,
  voxelise,
} from '@msm/buildings/models';
import { buildPlan, checkBuildingPlan, planProblems } from '@msm/buildings/plan';
import {
  convertBbmodel,
  type DefaultStates,
  type Inflate,
  MCSTRUCTURE_MAX_POSITIONS,
  readWorldBox,
  readWorldHeights,
  type WorldBox,
  WorldBoxError,
  type WorldChunkRefusal,
  worldBoxFromNbt,
  worldBoxToNbt,
  writeWorldBox,
} from '@msm/interop';
import type { BuildingFacts, Problem } from '@msm/plugin-api';
import { readBuildingFile } from '@msm/plugin-structures/formats';
import { targetById } from '@msm/targets';
import { NbtFile } from 'deepslate/nbt';
import {
  COPY_BUILDING_GROUND_DEPTH,
  COPY_BUILDING_LIST_MAX,
  COPY_BUILDING_MESSAGE_MAX_BYTES,
  type CopyBuildingContext,
  type CopyBuildingCopyInfo,
  type CopyBuildingMeshAnswer,
  type CopyBuildingMeshPiece,
  type CopyBuildingPlaceRefusal,
  type CopyBuildingReplaces,
  type CopyBuildingReview,
  type CopyBuildingSubject,
  type CopyBuildingVec3,
  type CopyBuildingWorldReport,
} from '../../shared/copy-building';
import { buildColourTableFromAssets, parseColourTable, serialiseColourTable } from './colour-table';
import { isMcstructureFile, readMcstructureCopy, writeMcstructureOfCopy } from './mcstructure';
import {
  type ColourSource,
  type JobEnvelope,
  type JobHost,
  type PackedCompounds,
  type PackedCopy,
  type PlaceResult,
  packedBuffers,
  type Refused,
  type SourceResult,
  type WorkerRequest,
  type WorkerResults,
} from './protocol';
import { worldFileSystem, worldReader } from './world-files';

/** The copies a session keeps at once (the newest stay). */
export const SESSION_COPIES_MAX = 4;
/** The most bytes of meshes a worker keeps by content. */
const MESH_CACHE_MAX_BYTES = 192 * 1024 * 1024;
/** The most pieces of project buildings a worker keeps by key. */
const PIECE_STORE_MAX = 2400;
/** More pieces than this to mesh at once are meshed as a whole building, not one by one. */
const MESH_ONE_BY_ONE_MAX = 8;

const nodeInflate: Inflate = (data, format) =>
  format === 'gzip' ? gunzipSync(data) : inflateSync(data);

const problem = (severity: Problem['severity'], code: string, message: string): Problem => ({
  severity,
  code,
  message,
});

const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

/** A file name without its folders. */
const baseName = (name: string): string =>
  name.slice(Math.max(name.lastIndexOf('/'), name.lastIndexOf('\\')) + 1);

/** A file name without its ending. */
const stem = (name: string): string => {
  const base = baseName(name);
  const dot = base.lastIndexOf('.');
  return dot > 0 ? base.slice(0, dot) : base;
};

// ---------------------------------------------------------------------------------------------
// Copies as they cross between the threads
// ---------------------------------------------------------------------------------------------

function packCompounds(list: CopiedBlocks['blockEntities']): PackedCompounds {
  let total = 0;
  for (const entry of list) total += entry.nbt.length;
  const pos = new Float64Array(list.length * 3);
  const ends = new Uint32Array(list.length);
  const nbt = new Uint8Array(total);
  let at = 0;
  list.forEach((entry, index) => {
    pos.set(entry.pos, index * 3);
    nbt.set(entry.nbt, at);
    at += entry.nbt.length;
    ends[index] = at;
  });
  return { pos, ends, nbt };
}

function unpackCompounds(packed: PackedCompounds): CopiedBlocks['blockEntities'] {
  const out: CopiedBlocks['blockEntities'] = [];
  let from = 0;
  for (let index = 0; index < packed.ends.length; index += 1) {
    const to = packed.ends[index] as number;
    out.push({
      pos: [
        packed.pos[index * 3] as number,
        packed.pos[index * 3 + 1] as number,
        packed.pos[index * 3 + 2] as number,
      ],
      nbt: packed.nbt.slice(from, to),
    });
    from = to;
  }
  return out;
}

/** A session's copy as the worker holds it: the blocks as the source gave them. */
interface HeldCopy {
  id: string;
  name: string;
  source: PackedCopy['source'];
  problems: Problem[];
  raw: CopiedBlocks;
  /** The last view made of it, by its review settings. */
  view?: { key: string; view: CopyView };
}

/** A copy after the review settings. */
interface CopyView {
  blocks: CopiedBlocks;
  replaced: Replaced[];
  droppedBlockEntities: number;
}

/** Packs a copy into arrays of its own, so the worker keeps its blocks when these are transferred. */
export function packCopy(copy: HeldCopy): PackedCopy {
  const packed: PackedCopy = {
    id: copy.id,
    name: copy.name,
    source: copy.source,
    problems: copy.problems,
    size: [copy.raw.size[0], copy.raw.size[1], copy.raw.size[2]],
    palette: [...copy.raw.palette],
    blocks: copy.raw.blocks.slice(),
    blockEntities: packCompounds(copy.raw.blockEntities),
    entities: packCompounds(copy.raw.entities),
  };
  if (copy.raw.dataVersion !== undefined) packed.dataVersion = copy.raw.dataVersion;
  if (copy.raw.author !== undefined) packed.author = copy.raw.author;
  return packed;
}

function unpackCopy(packed: PackedCopy): HeldCopy {
  const raw: CopiedBlocks = {
    size: [packed.size[0], packed.size[1], packed.size[2]],
    palette: [...packed.palette],
    blocks: packed.blocks,
    blockEntities: unpackCompounds(packed.blockEntities),
    entities: unpackCompounds(packed.entities),
    name: packed.name,
  };
  if (packed.dataVersion !== undefined) raw.dataVersion = packed.dataVersion;
  if (packed.author !== undefined) raw.author = packed.author;
  return {
    id: packed.id,
    name: packed.name,
    source: packed.source,
    problems: packed.problems,
    raw,
  };
}

// ---------------------------------------------------------------------------------------------
// The target's facts
// ---------------------------------------------------------------------------------------------

interface TargetState {
  dataVersion: number;
  facts: BuildingFacts;
  /** The vendored `[properties, defaults]` table, Minecraft's blocks by their short names. */
  vanillaStates: TargetBlockStates;
}

/** What a job sees of the target and the project together. */
interface Ground {
  target: TargetState;
  blockStates: TargetBlockStates;
  defaultStates: DefaultStates;
  fullBlocks: Set<string>;
}

function defaultStatesOf(states: TargetBlockStates): DefaultStates {
  const map = new Map<string, string>();
  for (const [name, [, defaults]] of Object.entries(states)) {
    const id = name.includes(':') ? name : `minecraft:${name}`;
    const keys = Object.keys(defaults).sort();
    map.set(
      id,
      keys.length === 0 ? id : `${id}[${keys.map((key) => `${key}=${defaults[key]}`).join(',')}]`,
    );
  }
  return map;
}

async function loadTarget(targetId: string): Promise<TargetState> {
  const bundle = targetById(targetId);
  if (bundle === undefined) throw new Error(`Unknown target ${JSON.stringify(targetId)}.`);
  const load = bundle.target.loadBuildingFacts;
  if (load === undefined) throw new Error(`The target ${targetId} has no building facts.`);
  const url = bundle.vendored.mcmetaBlocks;
  const stored = readFileSync(fileURLToPath(url));
  // The built app stores vendored data gzipped (ADR 0123).
  const bytes = url.pathname.endsWith('.gz') ? gunzipSync(stored) : stored;
  const vanillaStates = JSON.parse(new TextDecoder().decode(bytes)) as TargetBlockStates;
  return { dataVersion: bundle.target.dataVersion, facts: await load(), vanillaStates };
}

// ---------------------------------------------------------------------------------------------
// The runner
// ---------------------------------------------------------------------------------------------

/** A piece of a project building as the worker keeps it by key. */
interface StoredPiece {
  blocks: CopiedBlocks;
  hash: string;
}

interface CachedMesh {
  quads: number;
  positions: Int16Array;
  colours: Uint8Array;
}

/** A refusal carried out of the region writer's `beforeWrite`. */
class WriteStopped extends Error {
  readonly result: PlaceResult;
  constructor(result: PlaceResult) {
    super('stopped');
    this.result = result;
  }
}

/** A part of a mesh, as `mesh` answers it. */
type MeshParts = Extract<CopyBuildingMeshAnswer, { ok: true }>;

/** A job's result and the buffers to hand over with it. */
export interface JobOutcome {
  result: WorkerResults[keyof WorkerResults];
  transfer: ArrayBuffer[];
}

/** Runs the jobs of one session. */
export interface JobRunner {
  run(envelope: JobEnvelope, host: JobHost): Promise<JobOutcome>;
}

const EMPTY_TABLE: BlockColourTable = blockColourTableOf([]);

const hashOf = (...parts: (string | Uint8Array)[]): string => {
  const hash = createHash('sha1');
  for (const part of parts) hash.update(part);
  return hash.digest('base64');
};

const bytesOfBlocks = (blocks: Int32Array): Uint8Array =>
  new Uint8Array(blocks.buffer, blocks.byteOffset, blocks.byteLength);

/** A1's sentence for the chunks that refuse a write, naming the first one's place. */
export function chunkRefusalSentence(chunks: readonly WorldChunkRefusal[]): string {
  const first = chunks[0];
  if (first === undefined) return 'This land cannot be written to.';
  const where = `around X ${first.x * 16 + 8}, Z ${first.z * 16 + 8}`;
  const more = chunks.length > 1 ? `, and ${chunks.length - 1} more places` : '';
  switch (first.reason) {
    case 'missing':
    case 'not_full':
      return `This land is not finished yet (${where}${more}). Walk there in the game once, or use In the game.`;
    case 'old_version':
      return `This part of the world was last saved by an older Minecraft (${where}${more}). Walk there in the game once, or use In the game.`;
    case 'newer_version':
      return `This part of the world was last saved by a newer Minecraft than this mod is made for (${where}${more}). Use In the game.`;
    case 'outside_height':
      return `The building would reach past the top or the bottom of the world here (${where}${more}). Choose a higher or a lower spot.`;
    default:
      return `A part of the world here cannot be read (${where}${more}). Use In the game.`;
  }
}

/** Creates the runner of one worker. */
export function createJobRunner(): JobRunner {
  const targets = new Map<string, Promise<TargetState>>();
  let context: CopyBuildingContext | undefined;
  let groundKey = '';
  let ground: Ground | undefined;
  let colourKey = '';
  let colourTable: BlockColourTable | undefined;
  const copies = new Map<string, HeldCopy>();
  const lands = new Map<string, WorldBox>();
  const pieces = new Map<string, StoredPiece>();
  const meshes = new Map<string, CachedMesh>();
  let meshBytes = 0;
  let landMesh: { key: string; mesh: BuildingMesh } | undefined;
  let model:
    | { name: string; mesh: ModelMesh; textures: (ModelTexture | undefined)[]; problems: Problem[] }
    | undefined;
  let made:
    | { key: string; building: Uint8Array | null; pieces: unknown[]; problems: Problem[] }
    | undefined;

  const groundOf = async (envelope: JobEnvelope): Promise<Ground> => {
    if (envelope.context !== undefined) context = envelope.context;
    const key = `${envelope.targetId}|${JSON.stringify(context ?? null)}`;
    if (ground !== undefined && groundKey === key) return ground;
    let pending = targets.get(envelope.targetId);
    if (pending === undefined) {
      pending = loadTarget(envelope.targetId);
      targets.set(envelope.targetId, pending);
    }
    const target = await pending;
    const blockStates: TargetBlockStates =
      context?.blockStates === undefined
        ? target.vanillaStates
        : { ...target.vanillaStates, ...context.blockStates };
    ground = {
      target,
      blockStates,
      defaultStates: defaultStatesOf(blockStates),
      fullBlocks: fullBlocksOf(target.facts.buildingBlocks, context?.fullBlocks ?? []),
    };
    groundKey = key;
    return ground;
  };

  /** The colour table of the target's Minecraft files, or `undefined` without them. */
  const coloursOf = (
    source: ColourSource | null,
    target: TargetState,
  ): BlockColourTable | undefined => {
    if (source === null) return undefined;
    const key = `${source.tableFile}|${source.jarSha1}`;
    if (colourKey === key) return colourTable;
    let table: BlockColourTable | null = null;
    try {
      table = parseColourTable(readFileSync(source.tableFile, 'utf8'), source.jarSha1);
    } catch {
      table = null;
    }
    if (table === null) {
      table = buildColourTableFromAssets((path) => {
        try {
          return readFileSync(join(source.cacheDir, ...path.split('/')));
        } catch {
          return null;
        }
      }, Object.keys(target.vanillaStates));
      try {
        // Through a temporary file, so a half-written table never carries the table's name.
        mkdirSync(dirname(source.tableFile), { recursive: true });
        const temporary = `${source.tableFile}.${process.pid}.tmp`;
        writeFileSync(temporary, serialiseColourTable(table, source.jarSha1));
        renameSync(temporary, source.tableFile);
      } catch {
        // The table is made again next time.
      }
    }
    colourKey = key;
    colourTable = table.blocks.length > 0 ? table : undefined;
    return colourTable;
  };

  const keep = (copy: HeldCopy): void => {
    copies.delete(copy.id);
    copies.set(copy.id, copy);
    while (copies.size > SESSION_COPIES_MAX) {
      const oldest = copies.keys().next().value;
      if (oldest === undefined) break;
      copies.delete(oldest);
    }
  };

  const viewOf = (
    copy: HeldCopy,
    review: CopyBuildingReview | undefined,
    base: Ground,
    table: BlockColourTable | undefined,
  ): CopyView => {
    const key = `${groundKey}|${colourKey}|${JSON.stringify(review ?? {})}`;
    if (copy.view?.key === key) return copy.view.view;
    const replaced = replaceBlocks(copy.raw, {
      blockStates: base.blockStates,
      facts: {
        renames: base.target.facts.renames,
        fullBlocks: base.target.facts.buildingBlocks.blocks,
      },
      ...(table === undefined ? {} : { colours: table }),
      ...(review?.choices === undefined ? {} : { choices: review.choices }),
    });
    let blocks = replaced.blocks;
    const turns = review?.turns ?? 0;
    if (turns !== 0 || review?.mirror !== undefined) {
      blocks = turnBlocks(blocks, {
        turns,
        ...(review?.mirror === undefined ? {} : { mirror: review.mirror }),
      });
    }
    if (review?.trim === true) blocks = trim(blocks).blocks;
    const view: CopyView = {
      blocks,
      replaced: replaced.replaced,
      droppedBlockEntities: replaced.droppedBlockEntities,
    };
    copy.view = { key, view };
    return view;
  };

  const infoOf = (copy: HeldCopy, view: CopyView): CopyBuildingCopyInfo => {
    const stats = buildingStats(view.blocks);
    return {
      id: copy.id,
      name: copy.name,
      source: copy.source,
      size: [view.blocks.size[0], view.blocks.size[1], view.blocks.size[2]],
      origin: defaultOrigin(view.blocks.size),
      stats: { ...stats, byBlock: stats.byBlock.slice(0, COPY_BUILDING_LIST_MAX) },
      replaced: view.replaced.slice(0, COPY_BUILDING_LIST_MAX),
      droppedBlockEntities: view.droppedBlockEntities,
      dataVersion: copy.raw.dataVersion ?? null,
      problems: [...copy.problems, ...checkLimits(view.blocks).map((refusal) => refusal.problem)],
    };
  };

  /** Keeps a new copy and answers it, with arrays of its own for main. */
  const sourceResult = (
    copy: HeldCopy,
    base: Ground,
    table: BlockColourTable | undefined,
  ): { result: SourceResult; transfer: ArrayBuffer[] } => {
    keep(copy);
    const packed = packCopy(copy);
    return {
      result: { ok: true, packed, copy: infoOf(copy, viewOf(copy, undefined, base, table)) },
      transfer: packedBuffers(packed),
    };
  };

  const noColours = (): Problem =>
    problem(
      'warning',
      'buildings.no-block-colours',
      "Colours need Minecraft's files. Get them in Settings, Minecraft, then make this again; until then every block is the same.",
    );

  const refused = (problems: Problem[]): { result: Refused; transfer: ArrayBuffer[] } => ({
    result: { ok: false, problems },
    transfer: [],
  });

  // -------------------------------------------------------------------------------------------
  // Sources
  // -------------------------------------------------------------------------------------------

  const readFileJob = async (
    request: Extract<WorkerRequest, { type: 'readFile' }>,
    base: Ground,
    table: BlockColourTable | undefined,
    targetId: string,
  ): Promise<JobOutcome> => {
    const read = isMcstructureFile(request.file.name)
      ? {
          format: 'mcstructure',
          ...(await readMcstructureCopy(
            request.file.bytes,
            targetId,
            base.target.dataVersion,
            base.defaultStates,
          )),
        }
      : readBuildingFile(request.file.bytes, {
          targetDataVersion: base.target.dataVersion,
          legacyNamedStates: base.target.facts.legacyNamedStates,
          legacyBlocks: base.target.facts.legacyBlocks,
          gunzip: (data) => gunzipSync(data),
        });
    if (read.blocks === undefined) return refused(read.problems);
    const fileName = baseName(request.file.name);
    const name = read.blocks.name ?? stem(fileName);
    return sourceResult(
      {
        id: request.copyId,
        name,
        source: {
          type: 'file',
          file_name: fileName,
          format: read.format ?? 'nbt',
          ...(read.blocks.dataVersion === undefined
            ? {}
            : { data_version: read.blocks.dataVersion }),
          ...(read.blocks.author === undefined ? {} : { author: read.blocks.author }),
        },
        problems: read.problems,
        raw: read.blocks,
      },
      base,
      table,
    );
  };

  const readWorldBoxJob = async (
    request: Extract<WorkerRequest, { type: 'readWorldBox' }>,
    base: Ground,
    table: BlockColourTable | undefined,
  ): Promise<JobOutcome> => {
    const corner = (at: CopyBuildingVec3): { x: number; y: number; z: number } => ({
      x: at[0],
      y: at[1],
      z: at[2],
    });
    let read: Awaited<ReturnType<typeof readWorldBox>>;
    try {
      read = await readWorldBox(worldReader(request.world), request.world.dir, {
        dimension: request.dimension,
        from: corner(request.from),
        to: corner(request.to),
        facts: base.target.facts,
        dataVersion: base.target.dataVersion,
        defaultStates: base.defaultStates,
        inflate: nodeInflate,
      });
    } catch (error) {
      if (error instanceof WorldBoxError)
        return refused([problem('error', error.code, error.message)]);
      return refused([problem('error', 'world.read-failed', messageOf(error))]);
    }
    const { report: found, ...box } = read;
    const report: CopyBuildingWorldReport = {
      origin: [found.origin.x, found.origin.y, found.origin.z],
      chunks: {
        read: found.chunks.read,
        missing: found.chunks.missing.length,
        notFull: found.chunks.notFull.length,
      },
      entitiesLeft: found.entitiesLeft,
      dataVersions: found.dataVersions,
    };
    if (request.as === 'ground') {
      const land = topOfColumns(box, COPY_BUILDING_GROUND_DEPTH);
      lands.delete(request.id);
      lands.set(request.id, land);
      landMesh = undefined;
      while (lands.size > 2) lands.delete(lands.keys().next().value as string);
      return {
        result: {
          ok: true,
          ground: { id: request.id, size: [...land.size], blocks: land.blocks.length >> 2 },
          report,
        },
        transfer: [],
      };
    }
    const problems: Problem[] = [];
    const unmade = report.chunks.missing + report.chunks.notFull;
    if (unmade > 0) {
      problems.push(
        problem(
          'warning',
          'world.land-not-made',
          'Part of this box is land that is not made yet. It is copied as empty space: walk there in the game once to copy it too.',
        ),
      );
    }
    if (report.entitiesLeft > 0) {
      problems.push(
        problem(
          'info',
          'world.entities-left',
          `${report.entitiesLeft.toLocaleString('en-GB')} mobs or dropped items in the box are not copied. Item frames, armour stands and paintings are.`,
        ),
      );
    }
    const max = [0, 1, 2].map(
      (axis) => (report.origin[axis] as number) + (box.size[axis] as number) - 1,
    );
    const outcome = sourceResult(
      {
        id: request.id,
        name: request.worldName,
        source: {
          type: 'world',
          world_name: request.worldName,
          dimension: request.dimension,
          from: report.origin,
          to: [max[0] as number, max[1] as number, max[2] as number],
          ...(box.dataVersion === undefined ? {} : { data_version: box.dataVersion }),
        },
        problems,
        raw: { ...box, name: request.worldName },
      },
      base,
      table,
    );
    return { result: { ...outcome.result, report }, transfer: outcome.transfer };
  };

  const readHeightsJob = async (
    request: Extract<WorkerRequest, { type: 'readHeights' }>,
    base: Ground,
    table: BlockColourTable | undefined,
  ): Promise<JobOutcome> => {
    try {
      const map = await readWorldHeights(worldReader(request.world), request.world.dir, {
        dimension: request.dimension,
        centre: request.centre,
        radius: request.radius,
        facts: base.target.facts,
        dataVersion: base.target.dataVersion,
        defaultStates: base.defaultStates,
        inflate: nodeInflate,
      });
      const tops = map.palette.map((state, index) =>
        index === 0 ? 0 : blockColours(nameOfState(state), table).top,
      );
      const colours = new Uint8Array(map.top.length * 3);
      for (let at = 0; at < map.top.length; at += 1) {
        const packed = tops[map.top[at] as number] ?? 0;
        colours[at * 3] = (packed >> 16) & 255;
        colours[at * 3 + 1] = (packed >> 8) & 255;
        colours[at * 3 + 2] = packed & 255;
      }
      return {
        result: {
          ok: true,
          origin: map.origin,
          size: map.size,
          heights: map.heights,
          colours,
          coloured: table !== undefined,
          chunks: map.chunks,
        },
        transfer: [map.heights.buffer as ArrayBuffer, colours.buffer],
      };
    } catch (error) {
      const code = error instanceof WorldBoxError ? error.code : 'world.read-failed';
      return refused([problem('error', code, messageOf(error))]);
    }
  };

  const loadModel = async (
    file: { name: string; bytes: Uint8Array },
    host: JobHost,
  ): Promise<Problem[] | undefined> => {
    const problems: Problem[] = [];
    let mesh: ModelMesh | undefined;
    let pictures: { index: number; uri?: string; bytes?: Uint8Array }[] = [];
    if (file.name.toLowerCase().endsWith('.bbmodel')) {
      let json: unknown;
      try {
        json = JSON.parse(new TextDecoder().decode(file.bytes));
      } catch {
        return [
          problem('error', 'buildings.model-unreadable', 'This Blockbench file cannot be read.'),
        ];
      }
      const converted = convertBbmodel(json);
      problems.push(...converted.problems.filter((entry) => entry.severity === 'error'));
      const cubes = converted.geometry?.['minecraft:geometry'][0];
      if (cubes === undefined)
        return problems.length > 0
          ? problems
          : [
              problem(
                'error',
                'buildings.model-unreadable',
                'This Blockbench file has no cubes to copy.',
              ),
            ];
      const read = meshFromCubes(cubes as unknown as ModelCubes);
      problems.push(...read.problems);
      mesh = read.mesh;
      const first = converted.textures[0];
      if (first !== undefined) pictures = [{ index: 0, bytes: first.bytes }];
    } else {
      const needs = modelFileNeeds(file.name, file.bytes);
      const others = new Map<string, Uint8Array>();
      if (needs.length > 0) {
        const reply = await host.ask({ need: 'files', names: needs });
        for (const other of reply.files) others.set(other.name, other.bytes);
      }
      const read = readModel(file.name, file.bytes, { files: (uri) => others.get(uri) });
      problems.push(...read.problems);
      mesh = read.mesh;
      pictures = (mesh?.images ?? []).map((image, index) => ({
        index,
        ...(image.bytes !== undefined
          ? { bytes: image.bytes }
          : image.uri !== undefined
            ? { uri: image.uri }
            : {}),
      }));
    }
    if (mesh === undefined) return problems;
    const textures: (ModelTexture | undefined)[] = mesh.images.map(() => undefined);
    const wanted = pictures.filter(
      (picture) => picture.bytes !== undefined || picture.uri !== undefined,
    );
    if (wanted.length > 0) {
      const reply = await host.ask({ need: 'pictures', pictures: wanted });
      for (const decoded of reply.pictures) {
        textures[decoded.index] = textureFromPremultipliedBgra(
          decoded.bgra,
          decoded.width,
          decoded.height,
        );
      }
      wanted.forEach((picture) => {
        if (textures[picture.index] !== undefined) return;
        const name =
          mesh.images[picture.index]?.name ?? picture.uri ?? `picture ${picture.index + 1}`;
        problems.push(
          problem(
            'warning',
            'buildings.model-picture-unreadable',
            `The picture ${JSON.stringify(name)} of this model could not be read (PNG and JPEG pictures beside the model are). Its surfaces take their plain colour.`,
          ),
        );
      });
    }
    model = { name: file.name, mesh, textures, problems };
    return undefined;
  };

  const voxeliseJob = async (
    request: Extract<WorkerRequest, { type: 'voxelise' }>,
    base: Ground,
    table: BlockColourTable | undefined,
    host: JobHost,
  ): Promise<JobOutcome> => {
    if (request.model !== undefined) {
      model = undefined;
      const failed = await loadModel(request.model, host);
      if (failed !== undefined) return refused(failed);
    }
    if (model === undefined) return { result: { ok: false, needModel: true }, transfer: [] };
    const fileName = baseName(model.name);
    const built = voxelise(model.mesh, {
      ...(request.settings.size === undefined ? {} : { size: request.settings.size }),
      ...(request.settings.up === undefined ? {} : { up: request.settings.up }),
      ...(request.settings.fill === undefined ? {} : { fill: request.settings.fill }),
      colourTable: table ?? EMPTY_TABLE,
      blocks: modelBlockSet(request.settings.blocks, base.target.facts.buildingBlocks),
      textures: model.textures,
      name: stem(fileName),
    });
    const problems = [...model.problems, ...built.problems];
    if (problems.some((entry) => entry.severity === 'error')) return refused(problems);
    if (table === undefined) problems.push(noColours());
    const outcome = sourceResult(
      {
        id: request.copyId,
        name: stem(fileName),
        source: {
          type: 'model',
          asset: `buildings/${fileName}`,
          settings: { ...request.settings },
        },
        problems,
        raw: built.blocks,
      },
      base,
      table,
    );
    return {
      result: { ...outcome.result, triangles: model.mesh.triangles },
      transfer: outcome.transfer,
    };
  };

  const buildPlanJob = (
    request: Extract<WorkerRequest, { type: 'buildPlan' }>,
    base: Ground,
    table: BlockColourTable | undefined,
  ): JobOutcome => {
    const checked = checkBuildingPlan(request.plan);
    if (!checked.ok) return refused(planProblems(checked.issues));
    const blocks = buildPlan(
      checked.value,
      base.blockStates,
      table ?? EMPTY_TABLE,
      base.target.facts.buildingBlocks,
    );
    return sourceResult(
      {
        id: request.copyId,
        name: blocks.name ?? 'building',
        source: { type: 'plan', plan: checked.value as unknown as Record<string, unknown> },
        problems: table === undefined ? [noColours()] : [],
        raw: blocks,
      },
      base,
      table,
    );
  };

  // -------------------------------------------------------------------------------------------
  // Pieces of a project building
  // -------------------------------------------------------------------------------------------

  /** Keeps the pieces given and answers the subject's pieces, or the keys still missing. */
  const piecesOf = (
    subject: Extract<CopyBuildingSubject, { type: 'pieces' }>,
  ):
    | { inputs: MeshPieceInput[]; hashes: string[]; whole: CopiedBlocks[] }
    | { missing: string[] }
    | { problems: Problem[] } => {
    const problems: Problem[] = [];
    for (const piece of subject.pieces) {
      if (piece.data === undefined) continue;
      try {
        const data = JSON.parse(new TextDecoder().decode(piece.data));
        const blocks = pieceBlocksOfTemplate(data, [0, 0, 0]);
        pieces.delete(piece.key);
        pieces.set(piece.key, { blocks, hash: hashOf(piece.data) });
      } catch (error) {
        problems.push(
          problem(
            'error',
            'buildings.piece-unreadable',
            `A piece of this building cannot be read: ${messageOf(error)}`,
          ),
        );
      }
    }
    if (problems.length > 0) return { problems };
    const missing = subject.pieces
      .filter((piece) => !pieces.has(piece.key))
      .map((piece) => piece.key);
    if (missing.length > 0) return { missing: [...new Set(missing)] };
    const inputs: MeshPieceInput[] = [];
    const hashes: string[] = [];
    const whole: CopiedBlocks[] = [];
    for (const piece of subject.pieces) {
      const stored = pieces.get(piece.key) as StoredPiece;
      // Used again: it stays when the oldest are let go.
      pieces.delete(piece.key);
      pieces.set(piece.key, stored);
      inputs.push({ offset: piece.offset, blocks: stored.blocks });
      hashes.push(stored.hash);
      whole.push(stored.blocks);
    }
    while (pieces.size > PIECE_STORE_MAX) pieces.delete(pieces.keys().next().value as string);
    return { inputs, hashes, whole };
  };

  // -------------------------------------------------------------------------------------------
  // The mesh
  // -------------------------------------------------------------------------------------------

  const rememberMesh = (key: string, mesh: CachedMesh): void => {
    const old = meshes.get(key);
    if (old !== undefined) meshBytes -= old.positions.byteLength + old.colours.byteLength;
    meshes.delete(key);
    meshes.set(key, mesh);
    meshBytes += mesh.positions.byteLength + mesh.colours.byteLength;
    while (meshBytes > MESH_CACHE_MAX_BYTES && meshes.size > 1) {
      const oldest = meshes.keys().next().value as string;
      const gone = meshes.get(oldest) as CachedMesh;
      meshBytes -= gone.positions.byteLength + gone.colours.byteLength;
      meshes.delete(oldest);
    }
  };

  /** Whether two boxes touch on a face. */
  const touches = (a: MeshPieceInput, b: MeshPieceInput): boolean => {
    let shared = 0;
    for (let axis = 0; axis < 3; axis += 1) {
      const a0 = a.offset[axis] as number;
      const a1 = a0 + (a.blocks.size[axis] as number);
      const b0 = b.offset[axis] as number;
      const b1 = b0 + (b.blocks.size[axis] as number);
      if (a1 < b0 || b1 < a0) return false;
      if (a1 === b0 || b1 === a0) shared += 1;
    }
    return shared === 1;
  };

  /**
   * One bounded part of a mesh: the pieces from place `from` on, until the next would take the
   * answer past the limit. Copies go: whoever keeps the meshes keeps its own.
   */
  const partOf = (
    count: number,
    from: number,
    pieceAt: (
      place: number,
    ) =>
      | { index: number; offset: readonly number[]; size: readonly number[]; mesh: CachedMesh }
      | undefined,
  ): { pieces: CopyBuildingMeshPiece[]; next: number | null; transfer: ArrayBuffer[] } => {
    const out: CopyBuildingMeshPiece[] = [];
    const transfer: ArrayBuffer[] = [];
    let bytes = 0;
    for (let place = from; place < count; place += 1) {
      const piece = pieceAt(place);
      if (piece === undefined) continue;
      const weight = piece.mesh.positions.byteLength + piece.mesh.colours.byteLength;
      if (out.length > 0 && bytes + weight > COPY_BUILDING_MESSAGE_MAX_BYTES) {
        return { pieces: out, next: place, transfer };
      }
      bytes += weight;
      const positions = piece.mesh.positions.slice();
      const colours = piece.mesh.colours.slice();
      out.push({
        index: piece.index,
        offset: [piece.offset[0] as number, piece.offset[1] as number, piece.offset[2] as number],
        size: [piece.size[0] as number, piece.size[1] as number, piece.size[2] as number],
        quads: piece.mesh.quads,
        positions,
        colours,
      });
      if (positions.byteLength > 0) transfer.push(positions.buffer);
      if (colours.byteLength > 0) transfer.push(colours.buffer);
    }
    return { pieces: out, next: null, transfer };
  };

  /**
   * Meshes pieces, taking from the cache every piece whose own contents and neighbours'
   * contents are the same as before, and answers one bounded part.
   */
  const meshPieces = (
    inputs: readonly MeshPieceInput[],
    hashes: readonly string[],
    size: CopyBuildingVec3,
    only: readonly number[] | undefined,
    from: number,
    base: Ground,
    table: BlockColourTable | undefined,
  ): { result: MeshParts; transfer: ArrayBuffer[] } => {
    const lookKey = `${groundKey}|${colourKey}`;
    const keys = inputs.map((piece, index) => {
      const around: string[] = [];
      inputs.forEach((other, at) => {
        if (at !== index && touches(piece, other)) {
          around.push(`${other.offset.join(',')}:${hashes[at]}`);
        }
      });
      return hashOf(
        lookKey,
        `|${piece.offset.join(',')}|${hashes[index]}|`,
        around.sort().join(';'),
      );
    });
    const wanted = (only ?? inputs.map((_piece, index) => index)).filter(
      (index) => Number.isInteger(index) && index >= 0 && index < inputs.length,
    );
    const misses = wanted.filter((index) => !meshes.has(keys[index] as string));
    if (misses.length > MESH_ONE_BY_ONE_MAX) {
      const whole = meshBuilding(inputs, base.fullBlocks, table);
      whole.pieces.forEach((piece, index) => {
        rememberMesh(keys[index] as string, {
          quads: piece.mesh.quads,
          positions: piece.mesh.positions,
          colours: piece.mesh.colours,
        });
      });
    } else {
      for (const index of misses) {
        const piece = meshBuildingPiece(inputs, index, base.fullBlocks, table);
        if (piece === undefined) continue;
        rememberMesh(keys[index] as string, {
          quads: piece.mesh.quads,
          positions: piece.mesh.positions,
          colours: piece.mesh.colours,
        });
      }
    }
    let quads = 0;
    let blocks = 0;
    for (const index of wanted) {
      blocks += (inputs[index] as MeshPieceInput).blocks.blocks.length >> 2;
      quads += meshes.get(keys[index] as string)?.quads ?? 0;
    }
    const part = partOf(wanted.length, from, (place) => {
      const index = wanted[place] as number;
      const piece = inputs[index] as MeshPieceInput;
      let cached = meshes.get(keys[index] as string);
      if (cached === undefined) {
        // Let go while this answer was being made: mesh it again.
        const again = meshBuildingPiece(inputs, index, base.fullBlocks, table);
        if (again === undefined) return undefined;
        cached = {
          quads: again.mesh.quads,
          positions: again.mesh.positions,
          colours: again.mesh.colours,
        };
      }
      return { index, offset: piece.offset, size: piece.blocks.size, mesh: cached };
    });
    return {
      result: {
        ok: true,
        size,
        pieces: part.pieces,
        next: part.next,
        total: { pieces: wanted.length, quads, blocks },
        coloured: table !== undefined,
      },
      transfer: part.transfer,
    };
  };

  const meshJob = (
    request: Extract<WorkerRequest, { type: 'mesh' }>,
    base: Ground,
    table: BlockColourTable | undefined,
  ): JobOutcome => {
    const from = Math.max(0, request.from ?? 0);
    const { what } = request;
    if (what.type === 'ground') {
      const land = lands.get(what.ground);
      if (land === undefined) {
        return refused([
          problem('error', 'buildings.land-gone', 'The land around the spot has to be read again.'),
        ]);
      }
      const key = `${what.ground}|${groundKey}|${colourKey}`;
      if (landMesh?.key !== key) {
        // One land at a time is kept meshed; its parts are answered from this one mesh.
        landMesh = { key, mesh: meshGround(land, base.fullBlocks, table) };
      }
      const { mesh } = landMesh;
      const part = partOf(mesh.pieces.length, from, (place) => {
        const piece = mesh.pieces[place];
        return piece === undefined
          ? undefined
          : { index: place, offset: piece.offset, size: piece.size, mesh: piece.mesh };
      });
      return {
        result: {
          ok: true,
          size: [land.size[0], land.size[1], land.size[2]],
          pieces: part.pieces,
          next: part.next,
          total: { pieces: mesh.pieces.length, quads: mesh.quads, blocks: mesh.blocks },
          coloured: table !== undefined,
        },
        transfer: part.transfer,
      };
    }
    if (what.type === 'pieces') {
      const found = piecesOf(what);
      if ('problems' in found) return refused(found.problems);
      if ('missing' in found)
        return { result: { ok: false, missing: found.missing, problems: [] }, transfer: [] };
      return meshPieces(found.inputs, found.hashes, what.size, request.only, from, base, table);
    }
    const copy = copies.get(what.copy);
    if (copy === undefined) return { result: { ok: false, needCopy: what.copy }, transfer: [] };
    const view = viewOf(copy, what.review, base, table);
    const info = infoOf(copy, view);
    const size: CopyBuildingVec3 = [...info.size];
    if (info.problems.some((entry) => entry.severity === 'error')) {
      // Past a limit: said, not drawn.
      return {
        result: {
          ok: true,
          size,
          pieces: [],
          next: null,
          total: { pieces: 0, quads: 0, blocks: info.stats.blocks },
          coloured: table !== undefined,
          copy: info,
        },
        transfer: [],
      };
    }
    const split = splitIntoPieces(view.blocks);
    const inputs: MeshPieceInput[] = split.map((piece) => ({
      offset: piece.offset,
      blocks: piece.blocks,
    }));
    const hashes = split.map((piece) =>
      hashOf(piece.blocks.palette.join('\n'), '|', bytesOfBlocks(piece.blocks.blocks)),
    );
    const outcome = meshPieces(inputs, hashes, size, request.only, from, base, table);
    if (from === 0) outcome.result.copy = info;
    return outcome;
  };

  // -------------------------------------------------------------------------------------------
  // The elements
  // -------------------------------------------------------------------------------------------

  const jsonBytes = (value: unknown): Uint8Array => new TextEncoder().encode(JSON.stringify(value));

  const makePiecesJob = (
    request: Extract<WorkerRequest, { type: 'makePieces' }>,
    base: Ground,
    table: BlockColourTable | undefined,
  ): JobOutcome => {
    const copy = copies.get(request.copy);
    if (copy === undefined) return { result: { ok: false, needCopy: request.copy }, transfer: [] };
    const { from: _from, type: _type, ...rest } = request;
    const key = `${groundKey}|${colourKey}|${JSON.stringify(rest)}`;
    const from = Math.max(0, request.from ?? 0);
    if (made?.key !== key || from === 0) {
      const view = viewOf(copy, request.review, base, table);
      const result = makeBuilding(view.blocks, {
        id: request.id,
        origin: clampOrigin(request.origin ?? defaultOrigin(view.blocks.size), view.blocks.size),
        source: request.source ?? copy.source,
        replaced: view.replaced,
      });
      if (result.building === undefined) {
        made = undefined;
        return refused(result.problems);
      }
      made = {
        key,
        building: jsonBytes(result.building),
        pieces: result.pieces,
        problems: result.problems,
      };
    }
    const out: Uint8Array[] = [];
    const transfer: ArrayBuffer[] = [];
    let bytes = 0;
    let next: number | null = null;
    for (let index = from; index < made.pieces.length; index += 1) {
      const text = jsonBytes(made.pieces[index]);
      if (out.length > 0 && bytes + text.byteLength > COPY_BUILDING_MESSAGE_MAX_BYTES) {
        next = index;
        break;
      }
      bytes += text.byteLength;
      out.push(text);
      transfer.push(text.buffer as ArrayBuffer);
    }
    const building = from === 0 ? made.building : null;
    const total = made.pieces.length;
    const problems = from === 0 ? made.problems : [];
    // The last part is out: the elements are let go.
    if (next === null) made = undefined;
    return {
      result: { ok: true, building, pieces: out, next, total, problems },
      transfer: building === null ? transfer : [...transfer, building.buffer as ArrayBuffer],
    };
  };

  // -------------------------------------------------------------------------------------------
  // Into a save
  // -------------------------------------------------------------------------------------------

  const replacesOf = (covered: WorldBox, written: CopiedBlocks): CopyBuildingReplaces => {
    const counts = new Map<string, number>();
    let blocks = 0;
    const data = covered.blocks;
    for (let at = 0; at + 3 < data.length; at += 4) {
      const state = covered.palette[data[at + 3] as number] as string;
      const name = nameOfState(state);
      if (name === 'minecraft:air') continue;
      if (
        stateAt(written, data[at] as number, data[at + 1] as number, data[at + 2] as number) ===
        state
      )
        continue;
      blocks += 1;
      counts.set(name, (counts.get(name) ?? 0) + 1);
    }
    let containersWithItems = 0;
    for (const entity of covered.blockEntities) {
      try {
        const items = NbtFile.read(entity.nbt).root.get('Items');
        if (items?.isList() === true && items.length > 0) containersWithItems += 1;
      } catch {
        // Not a compound MSM can read: counted as a block entity only.
      }
    }
    return {
      blocks,
      blockEntities: covered.blockEntities.length,
      containersWithItems,
      byBlock: [...counts.entries()]
        .map(([block, count]) => ({ block, count }))
        .sort((a, b) => b.count - a.count || (a.block < b.block ? -1 : 1))
        .slice(0, 50),
    };
  };

  const refusal = (reason: CopyBuildingPlaceRefusal['reason'], message: string): PlaceResult => ({
    ok: false,
    reason,
    message,
  });

  const writeBox = async (
    request: Extract<WorkerRequest, { type: 'place' | 'putBack' }>,
    blocks: WorldBox,
    at: CopyBuildingVec3,
    removeEntities: Int32Array | undefined,
    check: boolean,
    base: Ground,
    host: JobHost,
  ): Promise<PlaceResult> => {
    const size: CopyBuildingVec3 = [blocks.size[0], blocks.size[1], blocks.size[2]];
    try {
      const written = await writeWorldBox(
        worldFileSystem(request.world),
        request.world.dir,
        blocks,
        {
          dimension: request.dimension,
          at: { x: at[0], y: at[1], z: at[2] },
          facts: base.target.facts,
          dataVersion: base.target.dataVersion,
          defaultStates: base.defaultStates,
          inflate: nodeInflate,
          deflate: (data) => deflateSync(data),
          ...(removeEntities === undefined ? {} : { removeEntities }),
          // Take it back out takes the building's lights away: the chunks beside it are lit
          // again too (B1130b, F6).
          relightBeside: request.type === 'putBack',
          beforeWrite: async (covered) => {
            if (check) {
              throw new WriteStopped({
                ok: true,
                checked: true,
                at,
                size,
                replaces: replacesOf(covered, blocks),
              });
            }
            const bytes = worldBoxToNbt(covered);
            const reply = await host.ask({ need: 'beforeWrite', covered: bytes, at, size }, [
              bytes.buffer as ArrayBuffer,
            ]);
            if (!reply.ok) throw new WriteStopped(refusal(reply.reason, reply.message));
          },
        },
      );
      if (written.ok) {
        return {
          ok: true,
          checked: false,
          at,
          size,
          blocks: blocks.blocks.length >> 2,
          addedEntities: written.addedEntities,
        };
      }
      if (written.reason === 'chunks') {
        return {
          ok: false,
          reason: 'chunks',
          message: chunkRefusalSentence(written.chunks),
          chunks: written.chunks.slice(0, 1024).map((chunk) => ({ ...chunk })),
        };
      }
      return refusal(
        'other_data_version',
        'This building holds chests, signs or other things as another Minecraft version saved them, and only the game can bring those up to date. Use In the game.',
      );
    } catch (error) {
      if (error instanceof WriteStopped) return error.result;
      return refusal('failed', messageOf(error));
    }
  };

  const placeJob = async (
    request: Extract<WorkerRequest, { type: 'place' }>,
    base: Ground,
    table: BlockColourTable | undefined,
    host: JobHost,
  ): Promise<JobOutcome> => {
    let blocks: CopiedBlocks;
    if (request.what.type === 'copy') {
      const copy = copies.get(request.what.copy);
      if (copy === undefined)
        return { result: { ok: false, needCopy: request.what.copy }, transfer: [] };
      blocks = viewOf(copy, request.what.review, base, table).blocks;
    } else {
      const found = piecesOf(request.what);
      if ('problems' in found) {
        return {
          result: refusal('failed', found.problems[0]?.message ?? 'A piece cannot be read.'),
          transfer: [],
        };
      }
      if ('missing' in found) {
        return { result: refusal('failed', 'The building has to be sent again.'), transfer: [] };
      }
      blocks = joinPieceBlocks(
        request.what.size,
        found.inputs.map((piece, index) => ({
          offset: piece.offset,
          blocks: found.whole[index] as CopiedBlocks,
        })),
      );
      blocks.dataVersion = base.target.dataVersion;
    }
    const over = checkLimits(blocks)[0];
    if (over !== undefined)
      return { result: refusal('too_large', over.problem.message), transfer: [] };
    const origin = clampOrigin(request.origin ?? defaultOrigin(blocks.size), blocks.size);
    const turning = { turns: request.turns };
    const turned = request.turns === 0 ? blocks : turnBlocks(blocks, turning);
    const landed = request.turns === 0 ? origin : turnBlockPos(origin, blocks.size, turning);
    const at: CopyBuildingVec3 = [
      request.spot[0] - landed[0],
      request.spot[1] - landed[1],
      request.spot[2] - landed[2],
    ];
    const result = await writeBox(request, turned, at, undefined, request.check, base, host);
    return {
      result,
      transfer: result.ok && !result.checked ? [result.addedEntities.buffer as ArrayBuffer] : [],
    };
  };

  /**
   * A project building as one Bedrock structure (ADR 0145 D12; B1131 over B1147's writer): the
   * pieces joined, then written with the target's measured tables. A box past the format's
   * reading limit is refused, since every place of it is written, air included.
   */
  const exportMcstructureJob = async (
    request: Extract<WorkerRequest, { type: 'exportMcstructure' }>,
    base: Ground,
    targetId: string,
  ): Promise<JobOutcome> => {
    const [sx, sy, sz] = request.what.size;
    if (sx * sy * sz > MCSTRUCTURE_MAX_POSITIONS) {
      return refused([
        problem(
          'error',
          'buildings.mcstructure-too-large',
          `A Bedrock structure holds at most ${MCSTRUCTURE_MAX_POSITIONS.toLocaleString('en-GB')} places, air included, and this building's box has ${(sx * sy * sz).toLocaleString('en-GB')}. Export it as a schematic instead.`,
        ),
      ]);
    }
    const found = piecesOf(request.what);
    if ('problems' in found) return refused(found.problems);
    if ('missing' in found)
      return { result: { ok: false, missing: found.missing, problems: [] }, transfer: [] };
    const blocks = joinPieceBlocks(
      request.what.size,
      found.inputs.map((piece, index) => ({
        offset: piece.offset,
        blocks: found.whole[index] as CopiedBlocks,
      })),
    );
    blocks.dataVersion = base.target.dataVersion;
    const written = await writeMcstructureOfCopy(blocks, targetId, base.defaultStates);
    if (written.bytes === undefined) return refused(written.problems);
    return {
      result: { ok: true, bytes: written.bytes, problems: written.problems },
      transfer: [written.bytes.buffer as ArrayBuffer],
    };
  };

  const putBackJob = async (
    request: Extract<WorkerRequest, { type: 'putBack' }>,
    base: Ground,
    host: JobHost,
  ): Promise<JobOutcome> => {
    const box = worldBoxFromNbt(request.box);
    if (box === null) {
      return {
        result: refusal('failed', 'The record of what was there before cannot be read.'),
        transfer: [],
      };
    }
    const result = await writeBox(
      request,
      box,
      request.at,
      request.removeEntities,
      false,
      base,
      host,
    );
    return {
      result,
      transfer: result.ok && !result.checked ? [result.addedEntities.buffer as ArrayBuffer] : [],
    };
  };

  return {
    async run(envelope, host) {
      const { request } = envelope;
      if (request.type === 'ping') {
        // The cap this thread was started with. (`v8.getHeapStatistics().heap_size_limit` says
        // 4192 MB in Electron whatever the cap: measured by B1113 and again by B1123.)
        const { resourceLimits } = await import('node:worker_threads');
        return {
          result: { ok: true, heapLimitMb: resourceLimits.maxOldGenerationSizeMb ?? 0 },
          transfer: [],
        };
      }
      const base = await groundOf(envelope);
      for (const packed of envelope.restore ?? []) keep(unpackCopy(packed));
      const table = coloursOf(envelope.colours, base.target);
      switch (request.type) {
        case 'readFile':
          return readFileJob(request, base, table, envelope.targetId);
        case 'readWorldBox':
          return readWorldBoxJob(request, base, table);
        case 'readHeights':
          return readHeightsJob(request, base, table);
        case 'voxelise':
          return voxeliseJob(request, base, table, host);
        case 'buildPlan':
          return buildPlanJob(request, base, table);
        case 'colours':
          return {
            result:
              table === undefined
                ? {
                    available: false,
                    reason: 'no-minecraft-files',
                    message: "Colours need Minecraft's files. Get them in Settings, Minecraft.",
                  }
                : {
                    available: true,
                    blocks: [...table.blocks],
                    side: table.side.slice(),
                    top: table.top.slice(),
                  },
            transfer: [],
          };
        case 'mesh':
          return meshJob(request, base, table);
        case 'makePieces':
          return makePiecesJob(request, base, table);
        case 'place':
          return placeJob(request, base, table, host);
        case 'putBack':
          return putBackJob(request, base, host);
        case 'exportMcstructure':
          return exportMcstructureJob(request, base, envelope.targetId);
      }
    },
  };
}

/**
 * A box cut down to the top of its land: in every column, the blocks from the highest one down
 * `depth` blocks (ADR 0145 A8). Block entities and entities are let go: the land is only drawn.
 */
export function topOfColumns(box: WorldBox, depth: number): WorldBox {
  const [sx, , sz] = box.size;
  const tops = new Int32Array(sx * sz).fill(-1);
  const data = box.blocks;
  for (let at = 0; at + 3 < data.length; at += 4) {
    const column = (data[at + 2] as number) * sx + (data[at] as number);
    const y = data[at + 1] as number;
    if (y > (tops[column] as number)) tops[column] = y;
  }
  const kept = new Int32Array(data.length);
  let count = 0;
  for (let at = 0; at + 3 < data.length; at += 4) {
    const column = (data[at + 2] as number) * sx + (data[at] as number);
    if ((data[at + 1] as number) <= (tops[column] as number) - depth) continue;
    kept.set(data.subarray(at, at + 4), count);
    count += 4;
  }
  return {
    size: [box.size[0], box.size[1], box.size[2]],
    palette: box.palette,
    blocks: kept.slice(0, count),
    blockEntities: [],
    entities: [],
  };
}
