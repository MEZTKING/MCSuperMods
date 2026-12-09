/**
 * Convert a world's heavy jobs (B1145), run in a process of their own (`../platform/
 * convert-world-process.ts`, an Electron `utilityProcess`) so that a large world never holds
 * main's thread and a runaway can never take the app down with it (ADR 0145's amendment of
 * 2026-12-09: a worker's heap cap aborts the whole app in Electron, so heavy work goes to a
 * process). Pure code over Node's file system and zlib: no `electron`, no other `platform/`
 * module. Tests run {@link runConvertJob} in their own process.
 *
 * The counters and the report are injected ({@link ConvertCounters}): the real ones of
 * `@msm/interop` (B1141, B1144) are wired in one line, {@link INTEROP_COUNTERS}.
 *
 * @packageDocumentation
 */

import { gunzipSync, inflateRawSync, inflateSync } from 'node:zlib';
import {
  type BedrockInflate,
  type BlockMappingRow,
  type BlockNameTable,
  bedrockWorldCounts,
  blockNameTable,
  type ChunkPosition,
  conversionReport,
  countBedrockWorld,
  countJavaWorld,
  type Inflate,
  javaWorldFiles,
  NO_BLOCK_NAMES,
  openBedrockWorld,
  readMcworld,
  type WorldCounts,
  whatWillNotComeAlong,
  writeMcworld,
} from '@msm/interop';
import {
  createNodeInstallFileSystem,
  nodeBedrockWorldFiles,
  nodeMcworldFolder,
  nodeMcworldSink,
  nodeMcworldSource,
  nodeMcworldWriter,
} from '@msm/interop/node';
import type { BedrockBlockTables, ConversionFacts } from '@msm/plugin-api';
import {
  bedrockCountTables,
  bedrockLayout,
  javaCountFacts,
  reportFacts,
  saveDimensionFolders,
} from './facts';
import type {
  ConvertJobProgress,
  ConvertJobRequest,
  ConvertJobResult,
  ConvertJobResults,
  JobFacts,
} from './protocol';

/** The counters and the report, with the signatures of B1144's brief. */
export interface ConvertCounters {
  countJavaWorld: typeof countJavaWorld;
  countBedrockWorld: typeof countBedrockWorld;
  bedrockWorldCounts: typeof bedrockWorldCounts;
  conversionReport: typeof conversionReport;
  whatWillNotComeAlong: typeof whatWillNotComeAlong;
}

/** The real counters and report of `@msm/interop`. */
export const INTEROP_COUNTERS: ConvertCounters = {
  countJavaWorld,
  countBedrockWorld,
  bedrockWorldCounts,
  conversionReport,
  whatWillNotComeAlong,
};

/** Node's zlib as the Java counter's inflate (A6: faster than fflate on large worlds). */
export const nodeInflate: Inflate = (data, format) =>
  new Uint8Array(format === 'gzip' ? gunzipSync(data) : inflateSync(data));

/** Node's zlib as the Bedrock reader's inflate. */
export const nodeBedrockInflate: BedrockInflate = (bytes, raw) =>
  new Uint8Array(raw ? inflateRawSync(bytes) : inflateSync(bytes));

/** What a job needs besides its request. */
export interface ConvertJobContext {
  /** How far the job is; called now and then. */
  onProgress?(progress: ConvertJobProgress): void;
  /** Read afresh by the job: set when main asks it to stop. */
  signal: { readonly aborted: boolean };
  counters?: ConvertCounters;
}

/** What a job rejects with when it was stopped. */
export class ConvertJobCancelled extends Error {
  constructor() {
    super('The work was stopped.');
    this.name = 'ConvertJobCancelled';
  }
}

/** The facts as the readers take them: the sent tables behind `loadBlockTables`. */
function factsOf(sent: JobFacts): ConversionFacts {
  const { tables } = sent;
  return {
    ...sent.conversion,
    bedrock: {
      ...sent.conversion.bedrock,
      loadBlockTables: () =>
        tables === null
          ? Promise.reject(new Error(`No block tables for ${JSON.stringify(sent.targetId)}.`))
          : Promise.resolve(tables),
    },
  };
}

/** The name table of a target's block tables. */
function namesOf(sent: JobFacts): BlockNameTable {
  return sent.tables === null ? NO_BLOCK_NAMES : blockNameTable(sent.tables);
}

const TEXT = new TextEncoder();

async function countWorld(
  request: Extract<ConvertJobRequest, { type: 'count' }>,
  context: ConvertJobContext,
): Promise<ConvertJobResults['count']> {
  const counters = context.counters ?? INTEROP_COUNTERS;
  const facts = factsOf(request.facts);
  if (request.edition === 'java') {
    const { save } = request.facts;
    if (save === null) {
      throw new Error(`No save facts for ${JSON.stringify(request.facts.targetId)}.`);
    }
    const files = javaWorldFiles(createNodeInstallFileSystem(), request.world);
    const counted = await counters.countJavaWorld(
      files,
      javaCountFacts(facts, (dimension) => saveDimensionFolders(save, dimension)),
      {
        inflate: nodeInflate,
        signal: context.signal,
        ...(request.positions === undefined ? {} : { positions: request.positions }),
        ...(request.sample === true
          ? { sample: { limit: facts.run.everyChunkLimit, size: facts.run.sampleSize } }
          : {}),
        onProgress: (progress) =>
          context.onProgress?.({ done: progress.files, total: progress.totalFiles }),
      },
    );
    if (!counted.ok) {
      if (counted.code === 'cancelled') throw new ConvertJobCancelled();
      throw new Error(counted.message);
    }
    return { counts: counted.counts, positions: counted.positions };
  }
  const layout = bedrockLayout(facts);
  const opened = await openBedrockWorld(nodeBedrockWorldFiles(request.world), layout, {
    inflate: nodeBedrockInflate,
    cacheBlocks: 16,
  });
  if (!opened.ok) throw new Error(opened.error.message);
  const world = opened.value;
  try {
    const numbers = new Map<string, number>(Object.entries(facts.bedrock.dimensions));
    const counted = await counters.countBedrockWorld(world.db, layout, {
      skipUnfinished: true,
      signal: context.signal,
      ...(request.positions === undefined
        ? {}
        : {
            positions: request.positions.map((position) => ({
              dimension: numbers.get(position.dimension) ?? 0,
              x: position.x,
              z: position.z,
            })),
          }),
      onProgress: (progress) => context.onProgress?.({ done: progress.chunks, total: null }),
    });
    if (!counted.ok) {
      if (counted.error.code === 'cancelled') throw new ConvertJobCancelled();
      throw new Error(counted.error.message);
    }
    const scoreboard = (await world.db.get(TEXT.encode('scoreboard'))) !== undefined;
    const names = namesOf(request.facts);
    const counts: WorldCounts = counters.bedrockWorldCounts(
      counted.value,
      bedrockCountTables(facts, names),
      { scoreboard },
    );
    return { counts, positions: null };
  } finally {
    await world.close();
  }
}

/** A block's properties and their values, from a table's Java state keys. */
function blockProperties(tables: BedrockBlockTables): Map<string, Map<string, Set<string>>> {
  const out = new Map<string, Map<string, Set<string>>>();
  for (const state of Object.keys(tables.toBedrock)) {
    const bracket = state.indexOf('[');
    const name = bracket === -1 ? state : state.slice(0, bracket);
    let properties = out.get(name);
    if (properties === undefined) {
      properties = new Map();
      out.set(name, properties);
    }
    if (bracket === -1) continue;
    for (const pair of state.slice(bracket + 1, -1).split(',')) {
      const equals = pair.indexOf('=');
      if (equals <= 0) continue;
      const key = pair.slice(0, equals);
      let values = properties.get(key);
      if (values === undefined) {
        values = new Set();
        properties.set(key, values);
      }
      values.add(pair.slice(equals + 1));
    }
  }
  return out;
}

/** The most rows one block's dropped properties may take; past it the block is left to the converter. */
const PROPERTY_ROWS_MAX = 512;

async function droppedProperties(
  request: Extract<ConvertJobRequest, { type: 'droppedProperties' }>,
  context: ConvertJobContext,
): Promise<ConvertJobResults['droppedProperties']> {
  const facts = factsOf(request.facts);
  const own = blockProperties(await facts.bedrock.loadBlockTables());
  const theirs = blockProperties(await factsOf(request.format).bedrock.loadBlockTables());
  const rows: BlockMappingRow[] = [];
  for (const block of [...new Set(request.blocks)].sort()) {
    if (context.signal.aborted) throw new ConvertJobCancelled();
    if (facts.standIns.blocks[block] !== undefined) continue;
    const mine = own.get(block);
    const other = theirs.get(block);
    if (mine === undefined || other === undefined) continue;
    const dropped = [...mine.keys()].filter((key) => !other.has(key));
    if (dropped.length === 0) continue;
    // Every combination of the shared properties' values, each set again by name.
    let combinations: Record<string, string>[] = [{}];
    for (const key of [...mine.keys()].filter((key) => other.has(key)).sort()) {
      const values = [...(mine.get(key) ?? [])].filter((value) => other.get(key)?.has(value));
      combinations = combinations.flatMap((combination) =>
        values.map((value) => ({ ...combination, [key]: value })),
      );
      if (combinations.length > PROPERTY_ROWS_MAX) break;
    }
    if (combinations.length > PROPERTY_ROWS_MAX) continue;
    for (const combination of combinations) {
      rows.push(
        Object.keys(combination).length === 0
          ? { from: block, to: block }
          : { from: block, to: block, when: combination, set: combination },
      );
    }
  }
  return { rows };
}

async function report(
  request: Extract<ConvertJobRequest, { type: 'report' }>,
  context: ConvertJobContext,
): Promise<ConvertJobResults['report']> {
  const counters = context.counters ?? INTEROP_COUNTERS;
  const facts = factsOf(request.facts);
  return counters.conversionReport({
    ...request.input,
    facts: reportFacts(facts, namesOf(request.facts)),
  });
}

async function unpack(
  request: Extract<ConvertJobRequest, { type: 'unpack' }>,
  context: ConvertJobContext,
): Promise<ConvertJobResults['unpack']> {
  const source = await nodeMcworldSource(request.file);
  try {
    const read = await readMcworld(source, nodeMcworldSink(request.into), {
      signal: context.signal,
      onProgress: (progress) =>
        context.onProgress?.({ done: progress.bytes, total: progress.totalBytes }),
    });
    if (!read.ok) {
      if (read.error.code === 'cancelled') throw new ConvertJobCancelled();
      throw new Error(read.error.message);
    }
    return { totalBytes: read.value.totalBytes, files: read.value.files.length };
  } finally {
    await source.close();
  }
}

async function pack(
  request: Extract<ConvertJobRequest, { type: 'pack' }>,
  context: ConvertJobContext,
): Promise<ConvertJobResults['pack']> {
  const writer = await nodeMcworldWriter(request.out);
  let closed = false;
  try {
    const written = await writeMcworld(nodeMcworldFolder(request.folder), writer, {
      levelName: request.levelName,
      signal: context.signal,
      onProgress: (progress) =>
        context.onProgress?.({ done: progress.bytes, total: progress.totalBytes }),
    });
    await writer.close();
    closed = true;
    if (!written.ok) {
      if (written.error.code === 'cancelled') throw new ConvertJobCancelled();
      throw new Error(written.error.message);
    }
    return { bytes: written.value.bytes };
  } finally {
    if (!closed) await writer.close().catch(() => undefined);
  }
}

/**
 * Runs one job. Rejects with {@link ConvertJobCancelled} when `context.signal` was set, and
 * with an error in plain words otherwise; a half-written `.mcworld` is the caller's to remove.
 */
export async function runConvertJob<T extends ConvertJobRequest>(
  request: T,
  context: ConvertJobContext,
): Promise<ConvertJobResult<T['type']>> {
  type Out = ConvertJobResult<T['type']>;
  switch (request.type) {
    case 'ping':
      return { pid: process.pid, heapLimitMb: heapLimitMb() } as Out;
    case 'count':
      return (await countWorld(request, context)) as Out;
    case 'droppedProperties':
      return (await droppedProperties(request, context)) as Out;
    case 'report':
      return (await report(request, context)) as Out;
    case 'unpack':
      return (await unpack(request, context)) as Out;
    case 'pack':
      return (await pack(request, context)) as Out;
  }
  throw new Error('Not a job.');
}

/**
 * The heap cap this process was started with, or `null`: V8's `--max-old-space-size`, given to
 * a utility process inside `--js-flags` (it ignores the plain flag, B1123b).
 */
function heapLimitMb(): number | null {
  for (const argument of process.execArgv) {
    const match = /^(?:--js-flags=)?--max-old-space-size=(\d+)$/.exec(argument);
    if (match !== null) return Number(match[1]);
  }
  return null;
}

/** The positions a count was sampled at, for the other side's count. */
export type SampledPositions = ChunkPosition[] | null;
