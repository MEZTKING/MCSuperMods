/**
 * **Measure in Minecraft**'s main side (ADR 0154 D7, B1294): the runtime's `measure` request and
 * the reader of its answer, `<gameDir>/msm-dev/measure.json`, in the managed Play instance. The
 * format is `docs/reference/dev-measure-format.md` (B1293, the runtime's `DevMeasure`).
 *
 * The file is read as `worldgen-biome-lists.ts` reads `biome-lists.json`: read only, through real
 * paths that must stay inside the game folder Play last reported, at most 1 MB, every value
 * checked, the version equal to the target's and the `seq` equal to the measure asked for. Keys
 * the format does not name are left out; unknown note ids are kept (a later runtime may add some).
 * The numbers go only to the page; nothing is written, cached or sent anywhere.
 *
 * @packageDocumentation
 */

import { readFile, realpath, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { isPathInside } from '@msm/interop';
import type {
  PlayMeasureInput,
  PlayMeasureNote,
  PlayMeasureReading,
  PlayMeasureReport,
  PlayMeasureTrace,
  PlayMeasureTraceCommand,
  PlayMeasureTraceFunction,
} from '../../shared/platform';

/** The file's folder in the game folder (the dev session folder). */
export const MEASURE_FOLDER = 'msm-dev';
/** The file's name in {@link MEASURE_FOLDER}. */
export const MEASURE_FILE = 'measure.json';
/** The only format read. */
export const MEASURE_FORMAT = 1;
/** A larger file is not read (the runtime's `DevMeasure.MAX_BYTES`). */
export const MEASURE_MAX_BYTES = 1024 * 1024;
/** The seconds a measure may last (the runtime refuses any other). */
export const MEASURE_MIN_SECONDS = 5;
export const MEASURE_MAX_SECONDS = 30;
/** At most this many tick functions (the runtime writes at most 2,000). */
const MAX_TICK_FUNCTIONS = 2_000;
/** A command's text is cut at 1,000 characters by the runtime. */
const MAX_COMMAND = 1_000;
const MAX_NOTES = 64;
const MAX_NOTE_TEXT = 1_000;
const MAX_TRACE_FUNCTIONS = 10_000;
/** A function id (`namespace:path`). */
const ID = /^[a-z0-9_.-]{1,64}:[a-z0-9_./-]{1,448}$/;
const NOTE_ID = /^[a-z0-9-]{1,64}$/;

/**
 * How long the game's client waits for a measure before it gives up, in milliseconds: the
 * runtime's `DevMeasure.clientTimeoutTicks`, `(2 × seconds + 120) × 20` client ticks.
 */
export function measureWaitMs(seconds: number): number {
  return (2 * seconds + 120) * 1_000;
}

/**
 * `request.json` for a measure (the format's "The request"): sorted keys as every dev request,
 * `trace` left out when there is none.
 */
export function measureRequest(
  seq: number,
  input: Pick<PlayMeasureInput, 'seconds' | 'compareWithout' | 'trace'>,
): Record<string, unknown> {
  return {
    action: 'measure',
    assets: false,
    changes: 0,
    compareWithout: input.compareWithout,
    format: 1,
    seconds: input.seconds,
    seq,
    ...(input.trace === null ? {} : { trace: input.trace }),
  };
}

/** Whether `seconds` is a measure's length the runtime takes. */
export function isMeasureSeconds(seconds: number): boolean {
  return (
    Number.isInteger(seconds) && seconds >= MEASURE_MIN_SECONDS && seconds <= MEASURE_MAX_SECONDS
  );
}

/** What {@link readMeasureResults} is given. */
export interface MeasureResultsRequest {
  /** The target's `mcVersion`: the file must be of it. */
  mcVersion: string;
  /** The measure's `seq`: an earlier measure's file is not read. */
  seq: number;
  /** The managed Play instance's game folder as Play last reported it, or `null`. */
  managedGameDir: string | null;
}

/** The checked report, or `null` (no file, another measure's, unreadable or malformed). Never throws. */
export async function readMeasureResults(
  request: MeasureResultsRequest,
): Promise<PlayMeasureReport | null> {
  if (request.managedGameDir === null) return null;
  try {
    const gameDir = await realpath(request.managedGameDir);
    const file = await realpath(join(gameDir, MEASURE_FOLDER, MEASURE_FILE));
    if (!isPathInside(gameDir, file)) return null;
    const info = await stat(file);
    if (!info.isFile() || info.size > MEASURE_MAX_BYTES) return null;
    return parseMeasureResults(await readFile(file, 'utf8'), request.mcVersion, request.seq);
  } catch {
    return null;
  }
}

/** The report in `text` when it is a well-formed file of format 1 for `mcVersion` and `seq`. */
export function parseMeasureResults(
  text: string,
  mcVersion: string,
  seq: number,
): PlayMeasureReport | null {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isRecord(json) || json.formatVersion !== MEASURE_FORMAT) return null;
  if (json.mcVersion !== mcVersion || json.seq !== seq || !isSeq(seq)) return null;
  const { seconds, tickRate, targetMs } = json;
  if (typeof seconds !== 'number' || !isMeasureSeconds(seconds)) return null;
  if (!isPositive(tickRate) || !isPositive(targetMs)) return null;
  const withFunctions = reading(json.withFunctions);
  if (withFunctions === null) return null;
  let withoutFunctions: PlayMeasureReading | undefined;
  if (json.withoutFunctions !== undefined) {
    const read = reading(json.withoutFunctions);
    if (read === null) return null;
    withoutFunctions = read;
  }
  const { tickFunctions } = json;
  if (!Array.isArray(tickFunctions) || tickFunctions.length > MAX_TICK_FUNCTIONS) return null;
  if (!tickFunctions.every(isId)) return null;
  let trace: PlayMeasureTrace | undefined;
  if (json.trace !== undefined) {
    const read = traceOf(json.trace);
    if (read === null) return null;
    trace = read;
  }
  const notes = notesOf(json.notes);
  if (notes === null) return null;
  return {
    seq,
    mcVersion,
    seconds,
    tickRate: tickRate as number,
    targetMs: targetMs as number,
    withFunctions,
    ...(withoutFunctions === undefined ? {} : { withoutFunctions }),
    tickFunctions: [...(tickFunctions as string[])],
    ...(trace === undefined ? {} : { trace }),
    notes,
  };
}

function reading(value: unknown): PlayMeasureReading | null {
  if (!isRecord(value)) return null;
  const { ticks, meanMs, p95Ms, slowestMs } = value;
  if (!isCount(ticks) || !isTime(meanMs) || !isTime(p95Ms) || !isTime(slowestMs)) return null;
  return { ticks, meanMs, p95Ms, slowestMs };
}

function traceOf(value: unknown): PlayMeasureTrace | null {
  if (!isRecord(value)) return null;
  const { function: fn, file, commands, functions, cut } = value;
  if (!isId(fn) || !isCount(commands)) return null;
  if (typeof file !== 'string' || !isTraceFile(file)) return null;
  if (cut !== undefined && cut !== true) return null;
  if (!Array.isArray(functions) || functions.length > MAX_TRACE_FUNCTIONS) return null;
  const out: PlayMeasureTraceFunction[] = [];
  for (const one of functions) {
    if (!isRecord(one) || !isId(one.id) || !isCount(one.calls)) return null;
    if (!Array.isArray(one.commands)) return null;
    const ran: PlayMeasureTraceCommand[] = [];
    for (const command of one.commands) {
      if (!isRecord(command) || typeof command.command !== 'string') return null;
      if (command.command.length > MAX_COMMAND) return null;
      if (!isCount(command.count) || command.count === 0) return null;
      ran.push({ command: command.command, count: command.count });
    }
    out.push({ id: one.id, calls: one.calls, commands: ran });
  }
  return { function: fn, file, commands, functions: out, ...(cut === true ? { cut } : {}) };
}

function notesOf(value: unknown): PlayMeasureNote[] | null {
  if (!Array.isArray(value) || value.length > MAX_NOTES) return null;
  const out: PlayMeasureNote[] = [];
  for (const note of value) {
    if (!isRecord(note) || typeof note.id !== 'string' || !NOTE_ID.test(note.id)) return null;
    if (typeof note.text !== 'string' || note.text.length > MAX_NOTE_TEXT) return null;
    out.push({ id: note.id, text: note.text });
  }
  return out;
}

/** `debug/<name>.txt`: relative, with `/`, never leaving the game folder. */
function isTraceFile(file: string): boolean {
  if (file.length === 0 || file.length > 512 || file.startsWith('/') || file.includes('\\')) {
    return false;
  }
  return file.split('/').every((part) => part !== '' && part !== '.' && part !== '..');
}

function isId(value: unknown): value is string {
  return typeof value === 'string' && ID.test(value);
}

function isSeq(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 1;
}

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function isTime(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function isPositive(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
