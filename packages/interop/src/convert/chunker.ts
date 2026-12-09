/**
 * Chunker, the whole-world converter Convert a world runs (ADR 0146 D2, A1, A5): the pinned
 * release jar's download cache, the command line of one run, the heap a run gets, and the run
 * itself, read from the child process's console.
 *
 * MSM controls the run (A5). Every setting goes on the command line, so nothing depends on a
 * settings file in the world folder. The child gets a heap MSM chose and an environment without
 * Java's two option variables. Only exit status "done" together with the last console line
 * counts as a finished world; after any other end the output folder is deleted.
 *
 * Nothing here names a version, a format or a console line: the release, the settings, the heap
 * figures and the console patterns come in as the target's conversion facts
 * (`ConversionFacts.chunker` and `ConversionFacts.run` of the plugin API), declared here by
 * structure with only the members this file reads.
 *
 * No Node imports: the downloader, the hasher, the files and the process starter are injected.
 *
 * @packageDocumentation
 */

import { type Sha256, webCryptoSha256 } from '../fabric/changes';
import type { Downloader } from '../fabric/types';
import { isAbsoluteInstallPath, isPathInside } from '../launchers/paths';
import { type InstallFileSystem, joinInstallPath } from '../minecraft-install/fs';

// ---------------------------------------------------------------------------------------------
// The release and its download cache
// ---------------------------------------------------------------------------------------------

/** The pinned release of the converter: the members of the facts' `chunker` this file reads. */
export interface ChunkerRelease {
  /** The release tag, for messages. */
  tag: string;
  /** The jar's file name in the release. */
  asset: string;
  /** The jar's address. It may redirect to another of {@link hosts}. */
  url: string;
  /** Every host a download touches: the address's own and the one it redirects to. */
  hosts: readonly string[];
  /** The jar's size in bytes. */
  size: number;
  /** Lower-case hex SHA-256 of the jar. */
  sha256: string;
}

/** The cache folder inside the download cache. */
export const CHUNKER_CACHE = 'chunker';

/** The largest jar accepted, in bytes, whatever the facts say. */
export const CHUNKER_MAX_BYTES = 256 * 1024 * 1024;

const SHA256 = /^[0-9a-f]{64}$/;
const JAR_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}\.jar$/;

/** Why {@link cachedChunker} has no jar. */
export type ChunkerCacheRefusal =
  /** The facts do not describe a release (no checksum, an unsafe file name, an address off its hosts). */
  | 'convert.bad-release'
  /** The download failed, or what came is not a jar. */
  | 'convert.download-failed'
  /** The download's size or SHA-256 is not the pinned one. Nothing was kept. */
  | 'convert.checksum-mismatch';

/** {@link cachedChunker}'s answer: never throws. */
export type CachedChunker =
  | {
      ok: true;
      /** Where the verified jar is: `<cacheDir>/chunker/<sha256>/<asset>`. */
      jarPath: string;
      /** Lower-case hex SHA-256, equal to the facts'. */
      sha256: string;
      /** `true` when it came from the cache without a download. */
      cached: boolean;
    }
  | { ok: false; code: ChunkerCacheRefusal; message: string };

/** What {@link cachedChunker} needs. */
export interface ChunkerCacheDeps {
  files: Pick<InstallFileSystem, 'exists' | 'readFile' | 'writeFile' | 'mkdirp' | 'remove'>;
  /** The download cache folder (absolute), such as `<userData>/downloads`. */
  cacheDir: string;
  /**
   * Fetches the jar, following redirects; never called for what the cache already holds.
   * {@link chunkerDownloader} is one over the global `fetch`. Tests inject one.
   */
  download: Downloader;
  sha256?: Sha256;
}

/** Whether `url` is HTTPS on one of `hosts`. */
export function isChunkerUrl(url: string, hosts: readonly string[]): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  return parsed.protocol === 'https:' && hosts.includes(parsed.hostname);
}

function releaseProblem(release: ChunkerRelease): string | null {
  if (typeof release.sha256 !== 'string' || !SHA256.test(release.sha256)) {
    return 'it has no valid checksum';
  }
  if (typeof release.asset !== 'string' || !JAR_NAME.test(release.asset)) {
    return 'its file is not a jar';
  }
  if (!Number.isInteger(release.size) || release.size < 4 || release.size > CHUNKER_MAX_BYTES) {
    return 'its size is not that of a jar';
  }
  if (!Array.isArray(release.hosts) || !isChunkerUrl(release.url, release.hosts)) {
    return 'its address is not on the hosts it names';
  }
  return null;
}

/** The cache folder of one release: `<cacheDir>/chunker/<sha256>`. */
export function chunkerDir(cacheDir: string, sha256: string): string {
  return joinInstallPath(cacheDir, CHUNKER_CACHE, sha256);
}

/** Whether the bytes start as a zip (a jar) does: `PK\x03\x04`. */
function looksLikeJar(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    bytes[2] === 0x03 &&
    bytes[3] === 0x04
  );
}

/**
 * The converter's jar of the pinned release, from the cache when its bytes still have the
 * pinned SHA-256, otherwise downloaded from the release's address. A download is compared with
 * the pinned size and SHA-256 **before anything is written**: a difference is
 * `convert.checksum-mismatch` and nothing of it is kept. A cached file whose bytes are no longer
 * the pinned ones is deleted first. The jar is never run from anywhere but this cache.
 *
 * Must not run twice at once for the same cache folder; the app's main process runs these one
 * at a time.
 */
export async function cachedChunker(
  release: ChunkerRelease,
  deps: ChunkerCacheDeps,
): Promise<CachedChunker> {
  const problem = releaseProblem(release);
  if (problem !== null || !isAbsoluteInstallPath(deps.cacheDir)) {
    return {
      ok: false,
      code: 'convert.bad-release',
      message: `The world converter cannot be downloaded: ${problem ?? 'the download cache folder was not found'}.`,
    };
  }
  const { files } = deps;
  const sha256 = deps.sha256 ?? webCryptoSha256;
  const dir = chunkerDir(deps.cacheDir, release.sha256);
  const jarPath = joinInstallPath(dir, release.asset);
  try {
    if (await files.exists(jarPath)) {
      let same = false;
      try {
        const bytes = await files.readFile(jarPath);
        same = bytes.byteLength === release.size && (await sha256(bytes)) === release.sha256;
      } catch {
        // Unreadable: removed and downloaded again below.
      }
      if (same) return { ok: true, jarPath, sha256: release.sha256, cached: true };
      await files.remove(jarPath);
    }
  } catch (error) {
    return downloadFailed(release, error);
  }

  let bytes: Uint8Array;
  try {
    bytes = await deps.download(release.url);
  } catch (error) {
    return downloadFailed(release, error);
  }
  if (!looksLikeJar(bytes)) {
    return downloadFailed(release, new Error('what came is not a jar'));
  }
  let actual: string | null = null;
  if (bytes.byteLength === release.size) {
    try {
      actual = await sha256(bytes);
    } catch (error) {
      return downloadFailed(release, error);
    }
  }
  if (actual !== release.sha256) {
    return {
      ok: false,
      code: 'convert.checksum-mismatch',
      message: `The world converter offered as release ${release.tag} is not the one MCSuperMods expects, so it was not kept or used. Nothing was changed.`,
    };
  }
  try {
    await files.mkdirp(dir);
    await files.writeFile(jarPath, bytes);
  } catch (error) {
    try {
      await files.remove(jarPath);
    } catch {
      // The next call finds a file with other bytes and removes it.
    }
    return downloadFailed(release, error);
  }
  return { ok: true, jarPath, sha256: release.sha256, cached: false };
}

function downloadFailed(release: ChunkerRelease, error: unknown): CachedChunker {
  return {
    ok: false,
    code: 'convert.download-failed',
    message: `The world converter (release ${release.tag}) could not be downloaded: ${error instanceof Error ? error.message : String(error)}`,
  };
}

/** The subset of a `fetch` response the downloader reads. */
interface FetchResponseLike {
  ok: boolean;
  status: number;
  url?: string;
  arrayBuffer(): Promise<ArrayBuffer>;
}

/** The global `fetch` as {@link chunkerDownloader} calls it. */
export type ChunkerFetch = (
  url: string,
  init: { redirect: 'follow'; headers: Record<string, string> },
) => Promise<FetchResponseLike>;

/**
 * A downloader for the release's jar over the global `fetch` (or `fetchFn`): HTTPS on the
 * release's hosts only (the address asked for and, after redirects, the one that answered),
 * redirects followed, at most the pinned size. It sends no header of its own but an optional
 * `userAgent`, which must say nothing about the user, their computer or their world.
 */
export function chunkerDownloader(
  release: Pick<ChunkerRelease, 'hosts' | 'size'>,
  options: { fetch?: ChunkerFetch; userAgent?: string } = {},
): Downloader {
  return async (url) => {
    if (!isChunkerUrl(url, release.hosts)) {
      throw new Error(`Refusing to download ${url}: not the converter's release.`);
    }
    const doFetch = options.fetch ?? (globalThis as { fetch?: ChunkerFetch }).fetch;
    if (doFetch === undefined) throw new Error('fetch is not available.');
    const response = await doFetch(url, {
      redirect: 'follow',
      headers: options.userAgent === undefined ? {} : { 'User-Agent': options.userAgent },
    });
    if (
      response.url !== undefined &&
      response.url !== '' &&
      !isChunkerUrl(response.url, release.hosts)
    ) {
      throw new Error(`${url} led outside the converter's release hosts.`);
    }
    if (!response.ok) throw new Error(`GET ${url} returned HTTP ${response.status}.`);
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.byteLength > Math.min(release.size, CHUNKER_MAX_BYTES)) {
      throw new Error(`${url} is larger than the release's jar.`);
    }
    return bytes;
  };
}

// ---------------------------------------------------------------------------------------------
// The heap and the command line
// ---------------------------------------------------------------------------------------------

/** The heap rule's numbers (the facts' `run.heap`). */
export interface ChunkerHeapFacts {
  /** The heap, in megabytes, for a world up to {@link largeWorldBytes}. */
  smallMb: number;
  /** The heap, in megabytes, for a larger world, on a computer with {@link largeNeedsMemoryBytes}. */
  largeMb: number;
  /** The world size on disk, in bytes, above which the small heap is not known to be enough. */
  largeWorldBytes: number;
  /** The memory, in bytes, a computer needs for the large heap. */
  largeNeedsMemoryBytes: number;
}

/** {@link heapFor}'s answer. */
export interface ChunkerHeap {
  /** The child's largest heap, in megabytes (`-Xmx<megabytes>m`). */
  megabytes: number;
  /**
   * `true` when the world is past the small heap's size and the computer has too little memory
   * for the large one: the plan step says the world may be too large to convert here, and the
   * user may still try.
   */
  mayBeTooLarge: boolean;
}

/**
 * The heap a run gets (A5): the small heap for a world up to the facts' size, the large one
 * above it on a computer with enough memory, and otherwise the small one with a warning. The
 * heap is MSM's choice, never Java's default (a quarter of the computer's memory).
 *
 * @param worldBytes - The source world's size on disk.
 * @param memoryBytes - The computer's memory, or `null` when it is not known.
 */
export function heapFor(
  worldBytes: number,
  memoryBytes: number | null,
  heap: ChunkerHeapFacts,
): ChunkerHeap {
  if (!(worldBytes > heap.largeWorldBytes)) {
    return { megabytes: heap.smallMb, mayBeTooLarge: false };
  }
  if (memoryBytes !== null && memoryBytes >= heap.largeNeedsMemoryBytes) {
    return { megabytes: heap.largeMb, mayBeTooLarge: false };
  }
  return { megabytes: heap.smallMb, mayBeTooLarge: true };
}

/** One run of the converter, as {@link chunkerArguments} writes it. */
export interface ChunkerRun {
  /** The verified jar ({@link cachedChunker}'s `jarPath`). */
  jar: string;
  /** The world folder read: MSM's copy, never the user's world. */
  input: string;
  /** The folder written: new and empty, inside MSM's scratch folder. */
  output: string;
  /** The output format's name, from the facts' `formats`. */
  format: string;
  /** The largest heap in megabytes ({@link heapFor}). */
  heapMb: number;
  /**
   * The converter settings (the facts' `run.settings`): **every** key with its value, so no
   * default of the converter's decides anything.
   */
  settings: Readonly<Record<string, boolean>>;
  /**
   * The block and item mapping (`chunkerMapping`), as a file MSM wrote outside the input folder
   * or as the JSON itself. A file keeps a long mapping off the command line, which Windows
   * limits to about 32,000 characters.
   */
  mapping?: { file: string } | { json: string };
}

/** A format name as the converter's command line takes it: capitals, digits and underscores. */
const FORMAT_NAME = /^[A-Z][A-Z0-9_]{1,63}$/;

/** A converter setting's key. */
const SETTING_KEY = /^[A-Za-z][A-Za-z0-9]{0,63}$/;

/**
 * The arguments of one run, for a spawn **without a shell** (A5): `-Xmx<n>m -jar <jar> -i <in>
 * -o <out> -f <format> -c <every setting as JSON>` and `-m <mapping>` when there is one. The
 * pruning option is never used.
 *
 * @throws Error when a path is not absolute, the format is not a format name, the heap is not a
 *   heap size or the settings are empty or not booleans. These are the caller's mistakes, not
 *   the user's.
 */
export function chunkerArguments(run: ChunkerRun): string[] {
  for (const [what, path] of [
    ['jar', run.jar],
    ['input folder', run.input],
    ['output folder', run.output],
  ] as const) {
    if (!isAbsoluteInstallPath(path)) throw new Error(`The converter's ${what} is not absolute.`);
  }
  if (!FORMAT_NAME.test(run.format)) {
    throw new Error(`${JSON.stringify(run.format)} is not a format name.`);
  }
  if (!Number.isInteger(run.heapMb) || run.heapMb < 256 || run.heapMb > 65536) {
    throw new Error(`${run.heapMb} MB is not a heap size for the converter.`);
  }
  const keys = Object.keys(run.settings).sort();
  if (keys.length === 0) throw new Error('The converter settings are empty.');
  const settings: Record<string, boolean> = {};
  for (const key of keys) {
    const value = run.settings[key];
    if (!SETTING_KEY.test(key) || typeof value !== 'boolean') {
      throw new Error(`${JSON.stringify(key)} is not a converter setting.`);
    }
    settings[key] = value;
  }
  const args = [
    `-Xmx${run.heapMb}m`,
    '-jar',
    run.jar,
    '-i',
    run.input,
    '-o',
    run.output,
    '-f',
    run.format,
    '-c',
    JSON.stringify(settings),
  ];
  if (run.mapping !== undefined) {
    if ('file' in run.mapping) {
      if (!isAbsoluteInstallPath(run.mapping.file)) {
        throw new Error("The converter's mapping file is not absolute.");
      }
      args.push('-m', run.mapping.file);
    } else {
      args.push('-m', run.mapping.json);
    }
  }
  return args;
}

// ---------------------------------------------------------------------------------------------
// The run
// ---------------------------------------------------------------------------------------------

/** A pattern from the facts: a regular expression or its source. */
export type ConsolePattern = string | RegExp;

/** The console lines the runner reads (the facts' `run.console`). */
export interface ChunkerConsoleFacts {
  /** The first line; groups 1 and 2, when it has them, are the versions read and written. */
  start: ConsolePattern;
  /** A progress line; group 1 is the figure in percent. */
  progress: ConsolePattern;
  /** The line that starts the quiet packing stretch of a run to Bedrock. */
  compacting: ConsolePattern;
  /** The line that ends it. */
  compacted: ConsolePattern;
  /**
   * The "no mapping" lines by kind (blocks, entities, block entities, biomes); group 1 is the
   * thing named. The converter names each thing once, with no count and in no fixed order.
   */
  missing: Readonly<Record<string, ConsolePattern>>;
  /** The last line of a finished run. */
  done: ConsolePattern;
}

/** What {@link runChunker} reads of the facts' `run`. */
export interface ChunkerRunFacts {
  console: ChunkerConsoleFacts;
  /** The exit statuses; only `done` is a finished run. */
  exit: { done: number };
}

/** A child process as {@link runChunker} and the upgrade step use it. */
export interface ConvertProcess {
  /**
   * Registers the listener for the text the process prints, standard output and standard error
   * together, in pieces as they come (not split into lines). Called once, straight after the
   * start; the starter hands over nothing before it.
   */
  onOutput(listener: (text: string) => void): void;
  /**
   * Resolves when the process has ended and all its output has been handed over. `code` is the
   * exit status, or `null` when the system ended it without one (a signal). Never rejects.
   */
  exited: Promise<{ code: number | null }>;
  /** Writes to the process's standard input; nothing happens once it has ended. */
  write(text: string): void;
  /**
   * Ends the process now. It must end it: the starter follows a polite stop with a forced one
   * when the process is still there a moment later.
   */
  kill(): void;
}

/** The command a {@link StartProcess} is given. */
export interface ConvertCommand {
  program: string;
  /** The arguments, one entry each: never joined, never passed through a shell. */
  args: string[];
  cwd: string;
  /** The child's whole environment (not added to the parent's). */
  env: Record<string, string>;
}

/**
 * Starts a child process **without a shell** (Node's `spawn(program, args, { shell: false,
 * windowsHide: true, cwd, env })`); rejects or throws when it cannot be started.
 */
export type StartProcess = (command: ConvertCommand) => ConvertProcess | Promise<ConvertProcess>;

/** The part of an `AbortSignal` the runners use. */
export interface ConvertAbortSignal {
  readonly aborted: boolean;
  addEventListener(type: 'abort', listener: () => void, options?: { once?: boolean }): void;
  removeEventListener(type: 'abort', listener: () => void): void;
}

/** The timers a heartbeat needs; the globals by default. */
export interface ConvertTimers {
  setInterval(callback: () => void, ms: number): unknown;
  clearInterval(handle: unknown): void;
}

/** What a run tells while it goes. */
export type ChunkerEvent =
  /** The first console line: the versions the converter detected and writes, as it words them. */
  | { kind: 'started'; line: string; from: string | null; to: string | null }
  /**
   * The converter's own figure, as given. It is not time: it jumps, and stands still for
   * minutes during `packing`. No "time left" can be made from it.
   */
  | { kind: 'progress'; percent: number }
  /** A named step: `packing` while the Bedrock world is compacted, `packed` when that is over. */
  | { kind: 'step'; step: 'packing' | 'packed' }
  /**
   * The process is alive. Sent at least every two seconds from the start to the end, whatever
   * the console does, so the dialog can show a sign that work goes on.
   */
  | { kind: 'heartbeat'; elapsedMs: number; quietMs: number };

/** Options of {@link runChunker}. */
export interface RunChunkerOptions {
  /** The Java program (17 or newer; `findJava`'s `program`). */
  java: string;
  /**
   * The scratch folder MSM made for this conversion. The input and output folders named in the
   * arguments must both lie inside it, or nothing is started.
   */
  scratch: string;
  files: Pick<InstallFileSystem, 'exists' | 'readDir' | 'mkdirp' | 'remove'>;
  facts: ChunkerRunFacts;
  /** The parent's environment; the child gets it without {@link JAVA_OPTION_VARIABLES}. */
  env?: Readonly<Record<string, string | undefined>>;
  /** Progress, steps and the heartbeat. A listener that throws is ignored. */
  onProgress?: (event: ChunkerEvent) => void;
  /** Cancel: aborting stops the process and deletes the output folder. */
  signal?: ConvertAbortSignal;
  /** The heartbeat's interval in milliseconds (default 1,000; at most 2,000). */
  heartbeatMs?: number;
  timers?: ConvertTimers;
  /** The clock, in milliseconds; defaults to `Date.now`. */
  now?: () => number;
}

/** Why a run did not give a world. */
export type ChunkerFailure =
  /** The user cancelled; the process was stopped. */
  | 'cancelled'
  /** The process ended with a status other than "done" (out of memory, a crash, a kill). */
  | 'failed'
  /** The process ended with "done" but never printed its last line: not taken for a world. */
  | 'incomplete'
  /** The process could not be started (no Java at that path). */
  | 'not-started'
  /** The input or output folder is not inside the scratch folder. Nothing was started. */
  | 'outside-scratch'
  /** The output folder already holds something. Nothing was started and nothing deleted. */
  | 'output-not-empty';

/** What a run's console said, whatever its end. */
export interface ChunkerConsole {
  /** The exit status; `null` when there was none (a signal) or the process never started. */
  code: number | null;
  /** The versions of the first line, when it came. */
  from: string | null;
  to: string | null;
  /** The last figure the converter gave, 0 to 100. */
  percent: number;
  /**
   * What the console named as having no mapping, by the facts' kinds, each sorted. Kinds only:
   * the counts are the report's own.
   */
  missing: Record<string, string[]>;
  /** The last {@link CHUNKER_LAST_LINES} console lines that are not progress figures. */
  lastLines: string[];
  /** Whether the console reported that Java's heap ran out. */
  outOfMemory: boolean;
  /** From the start to the end, in milliseconds. */
  durationMs: number;
}

/** {@link runChunker}'s answer: never throws. */
export type ChunkerRunResult =
  | ({ ok: true } & ChunkerConsole)
  | ({
      ok: false;
      reason: ChunkerFailure;
      /** A sentence for the user. */
      message: string;
      /**
       * Whether the output folder is gone. `false` only when deleting it failed, or when it was
       * never MSM's to delete (`outside-scratch`, `output-not-empty`).
       */
      outputRemoved: boolean;
    } & ChunkerConsole);

/** The environment variables Java reads options from; the child never gets them (A5). */
export const JAVA_OPTION_VARIABLES: readonly string[] = ['JAVA_TOOL_OPTIONS', '_JAVA_OPTIONS'];

/** How many of the last console lines a run's answer keeps. */
export const CHUNKER_LAST_LINES = 40;

/** The most things kept per "no mapping" kind. */
const MISSING_LIMIT = 4096;

/** A line the Java runtime itself prints (Java 25 warns about a library four times): not the converter's. */
const JAVA_WARNING = /^WARNING: /;

/** The console's sign that the heap ran out. */
const OUT_OF_MEMORY = /\bjava\.lang\.OutOfMemoryError\b/;

/**
 * The environment a child gets: the parent's, without Java's option variables (their "Picked
 * up ..." lines would land in the console, and they could change the heap) and without unset
 * entries. Names are compared without case, as Windows does.
 */
export function childEnvironment(
  env: Readonly<Record<string, string | undefined>>,
): Record<string, string> {
  const dropped = new Set(JAVA_OPTION_VARIABLES.map((name) => name.toUpperCase()));
  const out: Record<string, string> = {};
  for (const [name, value] of Object.entries(env)) {
    if (value === undefined || dropped.has(name.toUpperCase())) continue;
    out[name] = value;
  }
  return out;
}

/**
 * Splits text that comes in pieces into lines. A line ends with a line feed, a carriage return
 * and line feed (Windows), or a lone carriage return; a piece that ends in the middle of a line,
 * or between a carriage return and its line feed, is held until the next.
 */
export function lineSplitter(emit: (line: string) => void): {
  push(text: string): void;
  end(): void;
} {
  let rest = '';
  return {
    push(text) {
      let buffer = rest + text;
      // A carriage return at the very end may be half of a Windows line end: wait for the next piece.
      const heldBack = buffer.endsWith('\r') ? '\r' : '';
      if (heldBack !== '') buffer = buffer.slice(0, -1);
      const parts = buffer.split(/\r\n|\n|\r/);
      rest = (parts.pop() ?? '') + heldBack;
      for (const part of parts) emit(part);
    },
    end() {
      const last = rest.endsWith('\r') ? rest.slice(0, -1) : rest;
      rest = '';
      if (last !== '') emit(last);
    },
  };
}

function patternOf(pattern: ConsolePattern): RegExp {
  // A copy without the sticky and global flags, so a test never depends on an earlier one.
  return typeof pattern === 'string'
    ? new RegExp(pattern)
    : new RegExp(pattern.source, pattern.flags.replace(/[gy]/g, ''));
}

/** The value after `flag` in a converter command line, or `null`. */
function argumentAfter(args: readonly string[], flag: string): string | null {
  const jar = args.indexOf('-jar');
  const at = args.indexOf(flag, jar === -1 ? 0 : jar + 2);
  return at === -1 ? null : (args[at + 1] ?? null);
}

async function isEmptyOrAbsent(
  files: Pick<InstallFileSystem, 'exists' | 'readDir'>,
  dir: string,
): Promise<boolean> {
  if (!(await files.exists(dir))) return true;
  try {
    return (await files.readDir(dir)).length === 0;
  } catch {
    return false; // A file, or a folder that cannot be listed: not ours to use.
  }
}

/**
 * Runs the converter once and reads its console (A5).
 *
 * - The input (`-i`) and output (`-o`) folders of `args` must lie inside `options.scratch`, and
 *   the output must be absent or empty; it is created here. Otherwise nothing is started and
 *   nothing is deleted.
 * - The child is started through `start` with the arguments as they are (no shell), in the
 *   scratch folder, with {@link childEnvironment}.
 * - Progress lines become `progress` events, the compaction lines a named step, and a
 *   `heartbeat` goes out on a timer for as long as the process lives. The Java runtime's own
 *   `WARNING:` lines are passed over.
 * - **Only exit status "done" with the last-line pattern is a finished world.** After any other
 *   end (a failure, a cancel, a kill, the starter throwing, "done" without the last line) the
 *   output folder is deleted, and the answer keeps the last console lines.
 *
 * @param start - Starts the process; see {@link StartProcess}.
 * @param args - {@link chunkerArguments}' result.
 */
export async function runChunker(
  start: StartProcess,
  args: readonly string[],
  options: RunChunkerOptions,
): Promise<ChunkerRunResult> {
  const { files, facts, signal } = options;
  const now = options.now ?? Date.now;
  const began = now();
  /** Read afresh each time: the user may cancel at any moment. */
  const isAborted = (): boolean => signal?.aborted === true;
  const console_: ChunkerConsole = {
    code: null,
    from: null,
    to: null,
    percent: 0,
    missing: {},
    lastLines: [],
    outOfMemory: false,
    durationMs: 0,
  };
  for (const kind of Object.keys(facts.console.missing)) console_.missing[kind] = [];
  const fail = (
    reason: ChunkerFailure,
    message: string,
    outputRemoved: boolean,
  ): ChunkerRunResult => ({
    ok: false,
    reason,
    message,
    outputRemoved,
    ...console_,
    durationMs: now() - began,
  });

  const input = argumentAfter(args, '-i');
  const output = argumentAfter(args, '-o');
  if (
    input === null ||
    output === null ||
    !isAbsoluteInstallPath(options.scratch) ||
    !isPathInside(options.scratch, input) ||
    !isPathInside(options.scratch, output) ||
    isPathInside(input, output) ||
    isPathInside(output, input)
  ) {
    return fail(
      'outside-scratch',
      'The world was not converted: the converter was asked to work outside its own folder.',
      false,
    );
  }
  try {
    if (!(await isEmptyOrAbsent(files, output))) {
      return fail(
        'output-not-empty',
        'The world was not converted: the folder for the result already holds something.',
        false,
      );
    }
    await files.mkdirp(output);
  } catch (error) {
    return fail(
      'output-not-empty',
      `The world was not converted: the folder for the result could not be made (${error instanceof Error ? error.message : String(error)}).`,
      false,
    );
  }

  /** Deletes the output folder, which is MSM's from here on. */
  const removeOutput = async (): Promise<boolean> => {
    try {
      await files.remove(output);
      return true;
    } catch {
      return false;
    }
  };
  const cancelled = async (): Promise<ChunkerRunResult> =>
    fail('cancelled', 'The conversion was cancelled. Nothing was kept.', await removeOutput());
  if (isAborted()) return cancelled();

  let proc: ConvertProcess;
  try {
    proc = await start({
      program: options.java,
      args: [...args],
      cwd: options.scratch,
      env: childEnvironment(options.env ?? {}),
    });
  } catch (error) {
    return fail(
      'not-started',
      `The world converter could not be started: ${error instanceof Error ? error.message : String(error)}`,
      await removeOutput(),
    );
  }

  const emit = (event: ChunkerEvent): void => {
    try {
      options.onProgress?.(event);
    } catch {
      // A listener's mistake must not end the run.
    }
  };
  const patterns = {
    start: patternOf(facts.console.start),
    progress: patternOf(facts.console.progress),
    compacting: patternOf(facts.console.compacting),
    compacted: patternOf(facts.console.compacted),
    done: patternOf(facts.console.done),
    missing: Object.entries(facts.console.missing).map(
      ([kind, pattern]) => [kind, patternOf(pattern)] as const,
    ),
  };
  const missing = new Map<string, Set<string>>(patterns.missing.map(([kind]) => [kind, new Set()]));
  let started = false;
  let done = false;
  let lastOutputAt = began;

  const onLine = (raw: string): void => {
    const line = raw.trimEnd();
    if (line === '') return;
    const progress = patterns.progress.exec(line);
    if (progress !== null) {
      const percent = Number(progress[1] ?? Number.NaN);
      if (Number.isFinite(percent)) {
        console_.percent = Math.min(100, Math.max(0, percent));
        emit({ kind: 'progress', percent: console_.percent });
      }
      return;
    }
    console_.lastLines.push(line.length > 2000 ? `${line.slice(0, 2000)}…` : line);
    if (console_.lastLines.length > CHUNKER_LAST_LINES) console_.lastLines.shift();
    if (OUT_OF_MEMORY.test(line)) console_.outOfMemory = true;
    if (JAVA_WARNING.test(line)) return;
    if (!started) {
      const first = patterns.start.exec(line);
      if (first !== null) {
        started = true;
        console_.from = first[1] ?? null;
        console_.to = first[2] ?? null;
        emit({ kind: 'started', line, from: console_.from, to: console_.to });
        return;
      }
    }
    if (patterns.done.test(line)) {
      done = true;
      return;
    }
    if (patterns.compacting.test(line)) {
      emit({ kind: 'step', step: 'packing' });
      return;
    }
    if (patterns.compacted.test(line)) {
      emit({ kind: 'step', step: 'packed' });
      return;
    }
    for (const [kind, pattern] of patterns.missing) {
      const found = pattern.exec(line);
      if (found === null) continue;
      const names = missing.get(kind);
      if (names !== undefined && names.size < MISSING_LIMIT) names.add(found[1] ?? line);
      return;
    }
  };
  const splitter = lineSplitter(onLine);
  proc.onOutput((text) => {
    lastOutputAt = now();
    splitter.push(text);
  });

  const timers = options.timers ?? {
    setInterval: (callback: () => void, ms: number): unknown => setInterval(callback, ms),
    clearInterval: (handle: unknown): void =>
      clearInterval(handle as ReturnType<typeof setInterval>),
  };
  const beat = Math.min(2000, Math.max(50, options.heartbeatMs ?? 1000));
  const heartbeat = timers.setInterval(() => {
    const at = now();
    emit({ kind: 'heartbeat', elapsedMs: at - began, quietMs: at - lastOutputAt });
  }, beat);
  const onAbort = (): void => {
    try {
      proc.kill();
    } catch {
      // Already gone.
    }
  };
  signal?.addEventListener('abort', onAbort, { once: true });
  // An abort between the check above and the listener: `aborted` is read again here.
  if (isAborted()) onAbort();

  let code: number | null = null;
  try {
    code = (await proc.exited).code;
  } catch {
    code = null;
  } finally {
    timers.clearInterval(heartbeat);
    signal?.removeEventListener('abort', onAbort);
  }
  splitter.end();
  console_.code = code;
  for (const [kind, names] of missing) console_.missing[kind] = [...names].sort();

  if (isAborted()) return cancelled();
  if (code === facts.exit.done && done) {
    return { ok: true, ...console_, durationMs: now() - began };
  }
  const removed = await removeOutput();
  if (code === facts.exit.done) {
    return fail(
      'incomplete',
      'The converter stopped without saying it had finished, so its result was not kept.',
      removed,
    );
  }
  return fail(
    'failed',
    console_.outOfMemory
      ? 'The converter ran out of memory. This world may be too large to convert on this computer.'
      : 'The converter stopped before it had finished. Nothing was kept.',
    removed,
  );
}
