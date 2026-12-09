/**
 * The world converter's parity check (ADR 0146 D9 as amended by A11; B1148): see
 * `fixtures/world-converter-parity/README.md`.
 *
 * Each target's own vanilla dedicated server builds the exhibit world of
 * `fixtures/world-converter-parity/exhibits.json` in a scratch folder (block entities, paintings
 * and frames, one of every entity kind, a real player with an inventory and a map the game
 * filled, a data pack, a scoreboard; on a newer target its blocks the converter's format lacks).
 * Nothing it makes is committed. Each world is then converted by the pinned converter through
 * the app's own pieces, the way `app/src/main/platform/convert-world.ts` runs them: the copy
 * (`copyWorld`, with the chosen player, pruned for a newer target), the counts (the jobs
 * process's `runConvertJob`), the mapping (`planMapping`, `planRuns`), the runner
 * (`runChunker`), the game's own upgrade (`upgradeWithServer`) and the report. The routes:
 *
 * - the own target to Bedrock and back;
 * - the own target to the newest older Java format, then forward again by the game's upgrade;
 * - the newer target to the own target's Java (pruned, mapped);
 * - the Bedrock result to the newer target (the converter, then the game's upgrade);
 * - a world holding blocks and items of a foreign namespace to Bedrock (two runs).
 *
 * The rates of every route are held against `floors.json`: a drop fails the check. The Bedrock
 * reader is compared once with the converter's own LevelDB library (`DumpDb.java`), the every-
 * state measurement of `tools/measure-bedrock-blocks` is run again for the per-state rates, and
 * the game's server opens the Java results once more (the data packs, the comparator).
 *
 * Only erasable TypeScript syntax. The workspace packages import each other without file
 * endings, so this module is loaded by `world-converter-parity.ts`, which registers the hooks.
 */
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  cp,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  readlink,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises';
import { connect, createServer, type Socket } from 'node:net';
import { availableParallelism, homedir, tmpdir, totalmem } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync, inflateRawSync, inflateSync } from 'node:zlib';
import type { BuildingSaveFacts, ConversionFacts, Target } from '@msm/plugin-api';
import { builtInTargets, readVendoredJson, type TargetBundle } from '@msm/targets';
import { unzipSync } from 'fflate';
import {
  bedrockLayout,
  chunkerHeap,
  chunkerRunFacts,
  pruneFacts,
  upgradeTarget,
} from '../../app/src/main/convert-world/facts.ts';
import { runConvertJob } from '../../app/src/main/convert-world/jobs.ts';
import {
  finishJavaLevel,
  readJavaLevelMarks,
} from '../../app/src/main/convert-world/level-names.ts';
import { planMapping } from '../../app/src/main/convert-world/mapping-rows.ts';
import { nodeConvertFileSystem } from '../../app/src/main/convert-world/node.ts';
import type { JobFacts } from '../../app/src/main/convert-world/protocol.ts';
import { ownTarget, type RouteTarget } from '../../app/src/main/convert-world/routes.ts';
import { readNbt as readBedrockNbt } from '../../packages/interop/src/bedrock/nbt.ts';
import {
  type BedrockChunk,
  type BedrockNbt,
  type BedrockNbtCompound,
  type BlockMappingRow,
  type ChunkPosition,
  type ConversionReportInput,
  type ConvertProcess,
  cachedChunker,
  cachedServerLauncher,
  chunkerArguments,
  chunkerDownloader,
  chunkerMapping,
  chunkerMappingText,
  copyWorld,
  fetchDownloader,
  heapFor,
  type MappingRows,
  nbtPlain,
  openBedrockWorld,
  planRuns,
  type ReportSummary,
  readBedrockChunk,
  runChunker,
  type StartProcess,
  upgradeWithServer,
  type WorldCounts,
  type WorldEdition,
} from '../../packages/interop/src/index.ts';
import {
  createNodeInstallFileSystem,
  nodeBedrockWorldFiles,
} from '../../packages/interop/src/node.ts';
import { measure } from '../measure-bedrock-blocks/measure.ts';
import { type Summary, summarise } from '../measure-bedrock-blocks/report.ts';
import {
  type CompoundTag,
  compoundAt,
  listAt,
  numberAt,
  readNbt,
  stringAt,
  TAG,
  type Tag,
} from '../measure-building-facts/nbt.ts';
import { buildRegion, chunkInRegion } from '../measure-building-facts/region.ts';
import { type Console, DONE, startServer, stopServer } from '../measure-building-facts/server.ts';
import type { BlockList } from '../measure-building-facts/states.ts';
import { serverJar } from './vanilla-datapack.ts';

// ---------------------------------------------------------------------------------------------
// The command line
// ---------------------------------------------------------------------------------------------

export const USAGE = `Usage: node tools/run-fabric-server/world-converter-parity.ts [options]

  --work <dir>          scratch folder (default: a new folder in the temp folder); every world
                        made or converted lives there and nowhere else
  --cache <dir>         the server jars, the pinned converter, the Fabric server launcher and the
                        game's downloads of the upgrade step (default: ~/.cache/msm-fabric-server)
  --chunker <jar>       the pinned converter's jar, already downloaded (size and SHA-256 checked)
  --java <path>         java of a JDK 25 (default: $JAVA_HOME/bin/java, else java)
  --converter-java <path>
                        another java for the converter's runs alone (the oldest it supports,
                        17, where the machine has one); the servers keep --java
  --only <names>        run only these routes, comma-separated (see README.md)
  --skip-every-state    leave out the every-state measurement (about a minute and a half)
  --results <file>      write every measurement, time and memory figure as JSON
  --write               write the rates into fixtures/world-converter-parity/measured.json
  --keep                keep the scratch folder
  --echo                print the servers' consoles
`;

/** The routes, in the order they run. */
export const ROUTES = ['bedrock', 'older', 'newer', 'from-bedrock', 'foreign'] as const;
export type RouteName = (typeof ROUTES)[number];

export interface Options {
  workDir: string | undefined;
  cacheDir: string;
  chunker: string | undefined;
  java: string;
  converterJava: string | undefined;
  only: RouteName[];
  everyState: boolean;
  results: string | undefined;
  write: boolean;
  keep: boolean;
  echo: boolean;
}

export function parseArgs(argv: readonly string[], env: NodeJS.ProcessEnv): Options | string {
  const options: Options = {
    workDir: undefined,
    cacheDir: join(homedir(), '.cache', 'msm-fabric-server'),
    chunker: undefined,
    java:
      env.JAVA_HOME === undefined || env.JAVA_HOME === ''
        ? 'java'
        : join(env.JAVA_HOME, 'bin', 'java'),
    converterJava: undefined,
    only: [...ROUTES],
    everyState: true,
    results: undefined,
    write: false,
    keep: false,
    echo: false,
  };
  const valued = [
    '--work',
    '--cache',
    '--chunker',
    '--java',
    '--converter-java',
    '--only',
    '--results',
  ];
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i] as string;
    if (flag === '--skip-every-state') options.everyState = false;
    else if (flag === '--write') options.write = true;
    else if (flag === '--keep') options.keep = true;
    else if (flag === '--echo') options.echo = true;
    else if (valued.includes(flag)) {
      const value = argv[++i];
      if (value === undefined) return `${flag} needs a value`;
      if (flag === '--work') options.workDir = resolve(value);
      else if (flag === '--cache') options.cacheDir = resolve(value);
      else if (flag === '--chunker') options.chunker = resolve(value);
      else if (flag === '--java') options.java = value;
      else if (flag === '--converter-java') options.converterJava = value;
      else if (flag === '--results') options.results = resolve(value);
      else {
        const names = value.split(',').filter((name) => name !== '');
        const unknown = names.filter((name) => !(ROUTES as readonly string[]).includes(name));
        if (unknown.length > 0 || names.length === 0) return `no route ${unknown.join(', ')}`;
        options.only = names as RouteName[];
      }
    } else return `unknown option ${flag}`;
  }
  return options;
}

// ---------------------------------------------------------------------------------------------
// The fixture's files
// ---------------------------------------------------------------------------------------------

/** The fixture folder, from the repository root. */
export function fixtureDir(root: string): string {
  return join(root, 'fixtures', 'world-converter-parity');
}

interface Exhibit {
  label: string;
  state: string;
  nbt?: string;
  items?: string[] | string;
  merge?: string;
}

export interface Exhibits {
  seed: string;
  player: string;
  dataPack: string;
  objective: string;
  platform: { forceload: string; y: number; commands: string[] };
  grid: { x0: number; z0: number; step: number; perRow: number; y: number };
  items: Record<string, string>;
  chestItems: string[];
  blockEntities: Exhibit[];
  comparator: {
    at: [number, number, number];
    state: string;
    chestState: string;
    fill: string;
    slots: number;
  };
  wall: string[];
  entities: {
    skip: string[];
    x0: number;
    z0: number;
    dx: number;
    dz: number;
    perRow: number;
    y: number;
    common: string;
    extra: Record<string, string>;
  };
  newerBlocks: { x0: number; dx: number; y: number; z: number };
  otherDimensions: { dimensions: string[]; commands: string[] };
  playerAt: string;
  inventory: Record<string, string>;
  playerCommands: string[];
  foreign: {
    namespace: string;
    blocks: Record<string, string>;
    looks: Record<string, string>;
    items: Record<string, string>;
  };
}

/** An item text with `@name` resolved from the shared items. */
export function itemText(exhibits: Exhibits, text: string): string {
  if (!text.startsWith('@')) return text;
  const named = exhibits.items[text.slice(1)];
  if (named === undefined) throw new Error(`exhibits.json names no item ${text}`);
  return named;
}

/** The items of an exhibit, `@chestItems` resolved. */
export function exhibitItems(exhibits: Exhibits, exhibit: Exhibit): string[] {
  const items =
    exhibit.items === undefined
      ? []
      : typeof exhibit.items === 'string'
        ? exhibit.items === '@chestItems'
          ? exhibits.chestItems
          : [exhibit.items]
        : exhibit.items;
  return items.map((item) => (item === '' ? '' : itemText(exhibits, item)));
}

/** Where the `i`-th block entity exhibit stands. */
export function gridPlace(exhibits: Exhibits, i: number): [number, number, number] {
  const { x0, z0, step, perRow, y } = exhibits.grid;
  return [x0 + step * (i % perRow), y, z0 + step * Math.floor(i / perRow)];
}

/** A floor: the least value a rate may have (a share from 0 to 1, or a count). */
export interface Floor {
  /** `at-least` (the default), `at-most` (a count of things that differ) or `exactly`. */
  rule?: 'at-least' | 'at-most' | 'exactly';
  value: number;
}

/** `floors.json`: route, then rate, then its floor. */
export type Floors = Record<string, Record<string, Floor>>;

/** A rate measured: a value, and what it was measured over where it is a share. */
export interface Rate {
  value: number;
  of?: string;
  note?: string;
}

/** The rates of every route. */
export type Rates = Record<string, Record<string, Rate>>;

/** Every rate below its floor (or not exactly its value), as sentences; empty when none. */
export function belowFloors(rates: Rates, floors: Floors): string[] {
  const out: string[] = [];
  for (const [route, wanted] of Object.entries(floors)) {
    const measured = rates[route];
    if (measured === undefined) continue;
    for (const [name, floor] of Object.entries(wanted)) {
      const rate = measured[name];
      if (rate === undefined) {
        out.push(`${route}: ${name} was not measured`);
        continue;
      }
      const rule = floor.rule ?? 'at-least';
      const ok =
        rule === 'exactly'
          ? rate.value === floor.value
          : rule === 'at-most'
            ? rate.value <= floor.value + 1e-9
            : rate.value >= floor.value - 1e-9;
      if (!ok) {
        const words = { exactly: 'not exactly', 'at-most': 'above', 'at-least': 'below' }[rule];
        out.push(
          `${route}: ${name} is ${formatRate(rate.value)}, ${words} ${formatRate(floor.value)}`,
        );
      }
    }
  }
  return out;
}

/** A share as a percentage with two decimals; a count as itself. */
export function formatRate(value: number): string {
  return Number.isInteger(value) ? String(value) : `${(value * 100).toFixed(2)} %`;
}

// ---------------------------------------------------------------------------------------------
// The counts compared
// ---------------------------------------------------------------------------------------------

/** One dimension's tally of a kind (blocks, biomes, block entities, entities). */
type Tally = Record<string, number>;

function dimensionOf(counts: WorldCounts, id: string) {
  return counts.dimensions.find((dimension) => dimension.dimension === id);
}

/** Every finished chunk carried, over every dimension the source has. */
export function chunkRate(source: WorldCounts, result: WorldCounts): Rate {
  let carried = 0;
  let total = 0;
  for (const from of source.dimensions) {
    total += from.chunks;
    carried += Math.min(from.chunks, dimensionOf(result, from.dimension)?.chunks ?? 0);
  }
  const extra = result.dimensions.reduce((sum, to) => sum + to.chunks, 0) - carried;
  return {
    value: total === 0 ? 1 : carried / total,
    of: `${carried} of ${total} finished chunks${extra > 0 ? `, ${extra} more in the result` : ''}`,
  };
}

/** The names with the same count on both sides, of the source's names. */
export function sameCountRate(
  source: Tally,
  result: Tally,
  ignore: readonly string[] = [],
): Rate & { differ: string[] } {
  const names = Object.keys(source).filter((name) => !ignore.includes(name));
  const differ = names.filter((name) => (result[name] ?? 0) !== source[name]).sort();
  const same = names.length - differ.length;
  return {
    value: names.length === 0 ? 1 : same / names.length,
    of: `${same} of ${names.length} names`,
    differ: differ.map((name) => `${name} ${source[name]} -> ${result[name] ?? 0}`),
  };
}

/** The share of the source's things (by count) that the result has of the same kind. */
export function keptShare(source: Tally, result: Tally): Rate {
  let kept = 0;
  let total = 0;
  for (const [name, count] of Object.entries(source)) {
    total += count;
    kept += Math.min(count, result[name] ?? 0);
  }
  return { value: total === 0 ? 1 : kept / total, of: `${kept} of ${total}` };
}

function sumTallies(
  counts: WorldCounts,
  pick: (d: WorldCounts['dimensions'][number]) => Tally,
): Tally {
  const out: Tally = {};
  for (const dimension of counts.dimensions) {
    for (const [name, count] of Object.entries(pick(dimension))) {
      out[name] = (out[name] ?? 0) + count;
    }
  }
  return out;
}

/** The kinds of entities the result has, against the facts' carried kinds and the source. */
export function entityRates(
  source: WorldCounts,
  result: WorldCounts,
  carried: readonly string[],
  resultIsBedrock: boolean,
): { kinds: Rate; carriedExactly: Rate; leftOutKinds: Rate } {
  const from = sumTallies(source, (d) => d.entities);
  const to = sumTallies(result, (d) => d.entities);
  const kinds = Object.keys(from).length;
  const carriedKinds = Object.keys(from).filter((kind) => carried.includes(kind));
  // In a Java result every carried kind must come back in its number and nothing else; in a
  // Bedrock result the frames are block entities, so only the kinds that are entities there
  // (paintings) are held.
  const wrong: string[] = [];
  for (const kind of Object.keys(to)) {
    if (resultIsBedrock) continue;
    if (!carried.includes(kind)) wrong.push(`${kind} ${to[kind]} not carried by the facts`);
    else if (to[kind] !== from[kind]) wrong.push(`${kind} ${from[kind] ?? 0} -> ${to[kind]}`);
  }
  if (!resultIsBedrock) {
    for (const kind of carriedKinds) {
      if (to[kind] === undefined) wrong.push(`${kind} ${from[kind]} -> 0`);
    }
  }
  const totalFrom = Object.values(from).reduce((a, b) => a + b, 0);
  const totalTo = Object.values(to).reduce((a, b) => a + b, 0);
  return {
    kinds: { value: kinds, of: `${totalFrom} entities of ${kinds} kinds in the source` },
    carriedExactly: {
      value: wrong.length === 0 ? 1 : 0,
      of: `${totalTo} entities in the result`,
      ...(wrong.length === 0 ? {} : { note: wrong.join('; ') }),
    },
    leftOutKinds: {
      value: kinds - carriedKinds.length,
      of: `kinds left out: ${Object.keys(from).filter((k) => !carried.includes(k)).length}`,
    },
  };
}

// ---------------------------------------------------------------------------------------------
// Processes, with their peak memory
// ---------------------------------------------------------------------------------------------

/** The high-water mark of a process's memory in megabytes, read while it lives (Linux only). */
async function residentPeakMb(pid: number): Promise<number | null> {
  try {
    const status = await readFile(`/proc/${pid}/status`, 'utf8');
    const match = /^VmHWM:\s+(\d+)\s+kB/m.exec(status);
    return match === null ? null : Number(match[1]) / 1024;
  } catch {
    return null;
  }
}

/** A starter without a shell that also follows the child's peak memory. */
function startWithPeak(peak: { mb: number | null }): StartProcess {
  return (command) =>
    new Promise<ConvertProcess>((resolveStart, reject) => {
      const child = spawn(command.program, command.args, {
        cwd: command.cwd,
        env: command.env,
        shell: false,
        windowsHide: true,
        stdio: ['pipe', 'pipe', 'pipe'],
      });
      let listener: ((text: string) => void) | null = null;
      const held: string[] = [];
      const take = (chunk: Buffer): void => {
        const text = chunk.toString('utf8');
        if (listener === null) held.push(text);
        else listener(text);
      };
      child.stdout.on('data', take);
      child.stderr.on('data', take);
      let ended = false;
      const poll = setInterval(() => {
        if (child.pid === undefined || ended) return;
        void residentPeakMb(child.pid).then((mb) => {
          if (mb !== null && (peak.mb === null || mb > peak.mb)) peak.mb = mb;
        });
      }, 250);
      const exited = new Promise<{ code: number | null }>((done) => {
        child.once('close', (code) => {
          ended = true;
          clearInterval(poll);
          done({ code });
        });
      });
      child.stdin.on('error', () => undefined);
      child.once('error', (error) => {
        clearInterval(poll);
        if (!ended && child.pid === undefined) reject(error);
      });
      child.once('spawn', () => {
        resolveStart({
          onOutput(next) {
            listener = next;
            for (const text of held.splice(0)) next(text);
          },
          exited,
          write(text) {
            if (!ended && child.stdin.writable) child.stdin.write(text);
          },
          kill() {
            if (ended) return;
            child.kill();
            setTimeout(() => {
              if (!ended) child.kill('SIGKILL');
            }, 5000).unref();
          },
        });
      });
    });
}

/**
 * Follows the peak memory of whichever process runs in a folder (the game's server, started by
 * the server helpers of `tools/measure-building-facts`, which do not hand out the process).
 */
function followPeakIn(dir: string): { stop(): number | null } {
  let peak: number | null = null;
  let pid: number | null = null;
  const look = async (): Promise<void> => {
    if (pid === null) {
      for (const entry of await readdir('/proc').catch(() => [] as string[])) {
        if (!/^\d+$/.test(entry)) continue;
        const cwd = await readlink(`/proc/${entry}/cwd`).catch(() => '');
        if (cwd === dir) {
          pid = Number(entry);
          break;
        }
      }
    }
    if (pid !== null) {
      const mb = await residentPeakMb(pid);
      if (mb !== null && (peak === null || mb > peak)) peak = mb;
    }
  };
  const timer = setInterval(() => void look(), 1000);
  return {
    stop() {
      clearInterval(timer);
      return peak === null ? null : Math.round(peak);
    },
  };
}

/** The first line `java -version` prints. */
async function javaVersion(java: string): Promise<string> {
  return new Promise((done) => {
    const child = spawn(java, ['-version'], { stdio: ['ignore', 'ignore', 'pipe'] });
    let text = '';
    child.stderr.setEncoding('utf8').on('data', (chunk: string) => {
      text += chunk;
    });
    child.once('error', (error) => done(`not run: ${error.message}`));
    child.once('close', () =>
      done(
        text
          .split('\n')
          .find((line) => /version/.test(line))
          ?.trim() ?? text.trim(),
      ),
    );
  });
}

async function freePort(): Promise<number> {
  return new Promise((resolvePort, reject) => {
    const probe = createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const address = probe.address();
      probe.close(() => {
        if (address !== null && typeof address === 'object') resolvePort(address.port);
        else reject(new Error('no free port'));
      });
    });
  });
}

// ---------------------------------------------------------------------------------------------
// The game's server
// ---------------------------------------------------------------------------------------------

/** A server folder: the jar, the EULA (CI's own acceptance, as every server check here) and the settings. */
async function prepareRun(
  runDir: string,
  jar: string,
  properties: Record<string, string>,
): Promise<number> {
  await mkdir(runDir, { recursive: true });
  await cp(jar, join(runDir, 'server.jar'));
  await writeFile(join(runDir, 'eula.txt'), 'eula=true\n');
  const port = await freePort();
  const all: Record<string, string> = {
    'online-mode': 'false',
    'white-list': 'false',
    'server-port': String(port),
    'server-ip': '127.0.0.1',
    'network-compression-threshold': '-1',
    'spawn-protection': '0',
    'enable-query': 'false',
    'enable-rcon': 'false',
    'enable-command-block': 'true',
    'sync-chunk-writes': 'true',
    'max-tick-time': '-1',
    'level-name': 'world',
    ...properties,
  };
  await writeFile(
    join(runDir, 'server.properties'),
    `${Object.entries(all)
      .map(([key, value]) => `${key}=${value}`)
      .join('\n')}\n`,
  );
  return port;
}

/** A command's answers: the console's `System chat` lines until a marker the command is followed by. */
export interface Step {
  command: string;
  answers: string[];
  ok: boolean;
}

/** An answer that says a command did not do what it was asked. */
export const REFUSED =
  /Unknown or incomplete|Incorrect argument|Expected |Invalid |Unknown |Can't |Could not|No entity was found|not loaded|Failed|failed|<--\[HERE\]|is not a|Unable to|cannot|Malformed|Missing|No player was found/;

class ServerCommands {
  readonly steps: Step[] = [];
  readonly server: Console;
  #mark = 0;
  constructor(server: Console) {
    this.server = server;
  }

  /** Runs a command and waits for its answers (a `say` marker after it closes them). */
  async run(command: string, seconds = 120): Promise<Step> {
    const mark = `~wcp${++this.#mark}~`;
    const from = this.server.lines.length;
    this.server.send(command);
    this.server.send(`say ${mark}`);
    const seen = await this.server.waitFor(new RegExp(`\\[Server\\] ${mark}`), from, seconds);
    if (seen === undefined) {
      throw new Error(
        `the server did not answer "${command}" within ${seconds} s; its last lines:\n${this.server.lines.slice(-15).join('\n')}`,
      );
    }
    const answers = this.server.lines
      .slice(from)
      .filter((line) => /System chat: /.test(line) && !line.includes(mark))
      .map((line) => line.replace(/^.*?System chat: /, ''));
    const step = {
      command,
      answers,
      ok: answers.length > 0 && !answers.some((answer) => REFUSED.test(answer)),
    };
    this.steps.push(step);
    return step;
  }
}

const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

// ---------------------------------------------------------------------------------------------
// A player for the exhibit world: the smallest offline client that joins the server, so the
// game itself writes the player's file and fills a map. The packet ids come from the server's
// own report (`--reports`), the protocol number from the jar's `version.json`.
// ---------------------------------------------------------------------------------------------

type PacketIds = Record<string, Record<string, Record<string, { protocol_id: number }>>>;

export function varint(n: number): Uint8Array {
  const out: number[] = [];
  let v = n >>> 0;
  do {
    let b = v & 0x7f;
    v >>>= 7;
    if (v !== 0) b |= 0x80;
    out.push(b);
  } while (v !== 0);
  return Uint8Array.from(out);
}

export function readVarint(buf: Uint8Array, at: number): { value: number; next: number } | null {
  let value = 0;
  for (let i = 0; i < 5; i++) {
    if (at + i >= buf.length) return null;
    const b = buf[at + i] as number;
    value |= (b & 0x7f) << (7 * i);
    if ((b & 0x80) === 0) return { value: value | 0, next: at + i + 1 };
  }
  throw new Error('a varint longer than five bytes');
}

function concat(parts: readonly Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, part) => n + part.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

function text(value: string): Uint8Array {
  const bytes = new TextEncoder().encode(value);
  return concat([varint(bytes.length), bytes]);
}

interface Bot {
  phase(): string;
  log: string[];
  useItem(): void;
  waitPhase(phase: string, seconds: number): Promise<boolean>;
  close(): Promise<void>;
}

function joinServer(port: number, name: string, ids: PacketIds, protocol: number): Bot {
  const id = (phase: string, side: string, packet: string): number =>
    ids[phase]?.[side]?.[`minecraft:${packet}`]?.protocol_id ?? -1;
  const names = new Map<string, string>();
  for (const [phase, sides] of Object.entries(ids)) {
    for (const [packet, entry] of Object.entries(sides.clientbound ?? {})) {
      names.set(`${phase}:${entry.protocol_id}`, packet.replace('minecraft:', ''));
    }
  }
  const log: string[] = [];
  let phase = 'login';
  let sequence = 1;
  let loaded = false;
  const socket: Socket = connect(port, '127.0.0.1');
  const send = (ph: string, packet: string, body: Uint8Array = new Uint8Array(0)): void => {
    const packetId = id(ph, 'serverbound', packet);
    if (packetId < 0) throw new Error(`the report has no serverbound ${ph} packet ${packet}`);
    const payload = concat([varint(packetId), body]);
    socket.write(concat([varint(payload.length), payload]));
  };
  socket.on('connect', () => {
    const handshake = concat([
      varint(0),
      varint(protocol),
      text('127.0.0.1'),
      Uint8Array.from([port >> 8, port & 0xff]),
      varint(2),
    ]);
    socket.write(concat([varint(handshake.length), handshake]));
    send('login', 'hello', concat([text(name), new Uint8Array(16)]));
  });
  const handle = (packetId: number, body: Uint8Array): void => {
    const packet = names.get(`${phase}:${packetId}`) ?? `?${packetId}`;
    if (phase === 'login') {
      if (packet === 'login_disconnect') log.push(`login disconnect: ${Buffer.from(body)}`);
      else if (packet === 'login_compression') throw new Error('compression must be off');
      else if (packet === 'login_finished') {
        send('login', 'login_acknowledged');
        phase = 'configuration';
      }
    } else if (phase === 'configuration') {
      if (packet === 'select_known_packs') send('configuration', 'select_known_packs', varint(0));
      else if (packet === 'keep_alive') send('configuration', 'keep_alive', body);
      else if (packet === 'ping') send('configuration', 'pong', body);
      else if (packet === 'code_of_conduct') send('configuration', 'accept_code_of_conduct');
      else if (packet === 'disconnect') log.push(`configuration disconnect: ${Buffer.from(body)}`);
      else if (packet === 'finish_configuration') {
        send('configuration', 'finish_configuration');
        phase = 'play';
      }
    } else if (phase === 'play') {
      if (packet === 'keep_alive') send('play', 'keep_alive', body);
      else if (packet === 'ping') send('play', 'pong', body);
      else if (packet === 'disconnect') log.push(`play disconnect: ${Buffer.from(body)}`);
      else if (packet === 'chunk_batch_finished') {
        const rate = new Uint8Array(4);
        new DataView(rate.buffer).setFloat32(0, 20);
        send('play', 'chunk_batch_received', rate);
      } else if (packet === 'player_position' && !loaded) {
        // The teleport is left unconfirmed: the server then ignores movement, which this
        // player never sends, and keeps ticking it.
        loaded = true;
        send('play', 'player_loaded');
      }
    }
  };
  let pending: Uint8Array = new Uint8Array(0);
  socket.on('data', (chunk: Buffer) => {
    pending = concat([pending, new Uint8Array(chunk)]);
    for (;;) {
      const length = readVarint(pending, 0);
      if (length === null || pending.length < length.next + length.value) break;
      const frame = pending.subarray(length.next, length.next + length.value);
      pending = pending.slice(length.next + length.value);
      const packetId = readVarint(frame, 0);
      if (packetId === null) continue;
      try {
        handle(packetId.value, frame.subarray(packetId.next));
      } catch (error) {
        log.push(`error: ${String(error)}`);
      }
    }
  });
  socket.on('error', (error) => log.push(`socket error: ${error.message}`));
  socket.on('close', () => {
    phase = 'closed';
  });
  return {
    phase: () => phase,
    log,
    useItem() {
      send('play', 'use_item', concat([varint(0), varint(sequence++), new Uint8Array(8)]));
    },
    async waitPhase(wanted, seconds) {
      for (let i = 0; i < seconds * 10; i++) {
        if (phase === wanted) return true;
        await sleep(100);
      }
      return phase === wanted;
    },
    close() {
      return new Promise((done) => {
        if (phase === 'closed') {
          done();
          return;
        }
        socket.once('close', () => done());
        socket.end();
        setTimeout(() => socket.destroy(), 2000).unref();
      });
    },
  };
}

/** The packet ids of the server's own report and the protocol number of its jar. */
async function protocolOf(
  java: string,
  jar: string,
  dir: string,
): Promise<{ ids: PacketIds; protocol: number }> {
  const version = unzipSync(new Uint8Array(await readFile(jar)), {
    filter: (file) => file.name === 'version.json',
  })['version.json'];
  if (version === undefined) throw new Error(`${jar} has no version.json`);
  const protocol = (JSON.parse(new TextDecoder().decode(version)) as { protocol_version: number })
    .protocol_version;
  await mkdir(dir, { recursive: true });
  await new Promise<void>((done, reject) => {
    const child = spawn(
      java,
      [
        '-DbundlerMainClass=net.minecraft.data.Main',
        '-jar',
        jar,
        '--reports',
        '--output',
        'generated',
      ],
      { cwd: dir, stdio: ['ignore', 'ignore', 'pipe'] },
    );
    let err = '';
    child.stderr.setEncoding('utf8').on('data', (chunk: string) => {
      err += chunk;
    });
    child.once('error', reject);
    child.once('close', (code) =>
      code === 0
        ? done()
        : reject(new Error(`the server's reports failed (${code}): ${err.slice(-800)}`)),
    );
  });
  const ids = JSON.parse(
    await readFile(join(dir, 'generated', 'reports', 'packets.json'), 'utf8'),
  ) as PacketIds;
  return { ids, protocol };
}

// ---------------------------------------------------------------------------------------------
// The exhibit world
// ---------------------------------------------------------------------------------------------

export interface ExhibitTruth {
  target: string;
  seconds: number;
  commands: number;
  failed: { command: string; answers: string[] }[];
  exhibits: { label: string; state: string; at: [number, number, number] }[];
  skippedExhibits: string[];
  summoned: string[];
  notSummoned: string[];
  newerBlocks: string[];
  comparatorSignal: number | null;
  player: { name: string; uuid: string | null; botLog: string[] };
  serverPeakMb: number | null;
}

interface BuiltWorld {
  dir: string;
  truth: ExhibitTruth;
}

function blockName(state: string): string {
  const name = state.replace(/[[{].*$/, '');
  return name.includes(':') ? name : `minecraft:${name}`;
}

/** Writes the fixture's data pack into a world folder that does not exist yet. */
async function writeDataPack(worldDir: string, exhibits: Exhibits, target: Target): Promise<void> {
  const pack = join(worldDir, 'datapacks', exhibits.dataPack);
  const functions = join(pack, 'data', exhibits.dataPack, target.folders.data.function);
  await mkdir(functions, { recursive: true });
  const format = [target.packFormats.data.major, target.packFormats.data.minor];
  await writeFile(
    join(pack, 'pack.mcmeta'),
    JSON.stringify({
      pack: {
        description: 'fixtures/world-converter-parity',
        min_format: format,
        max_format: format,
      },
    }),
  );
  await writeFile(join(functions, 'hello.mcfunction'), 'say the parity data pack is here\n');
}

async function buildExhibitWorld(
  bundle: TargetBundle,
  exhibits: Exhibits,
  newerBlocks: readonly string[],
  context: { java: string; jar: string; workDir: string; echo: boolean; log: Log },
): Promise<BuiltWorld> {
  const { target } = bundle;
  const started = Date.now();
  const runDir = join(context.workDir, `exhibit-${target.id}`);
  const blocks = (await readVendoredJson(bundle, 'mcmetaBlocks', readUrl)) as BlockList;
  const registries = (await readVendoredJson(bundle, 'mcmetaRegistries', readUrl)) as Record<
    string,
    string[]
  >;
  const has = (state: string): boolean => blockName(state).slice(10) in blocks;
  context.log(`${target.id}: the server's reports for the player`);
  const { ids, protocol } = await protocolOf(context.java, context.jar, join(runDir, 'reports'));
  const port = await prepareRun(runDir, context.jar, {
    'level-seed': exhibits.seed,
    difficulty: 'easy',
    'spawn-monsters': 'false',
    'generate-structures': 'true',
  });
  await writeDataPack(join(runDir, 'world'), exhibits, target);
  const server = startServer(context.java, runDir, [], context.echo);
  const peak = followPeakIn(runDir);
  const commands = new ServerCommands(server);
  const run = (command: string): Promise<Step> => commands.run(command);
  const truth: ExhibitTruth = {
    target: target.id,
    seconds: 0,
    commands: 0,
    failed: [],
    exhibits: [],
    skippedExhibits: [],
    summoned: [],
    notSummoned: [],
    newerBlocks: [],
    comparatorSignal: null,
    player: { name: exhibits.player, uuid: null, botLog: [] },
    serverPeakMb: null,
  };
  try {
    if ((await server.waitFor(DONE, 0, 900)) === undefined) {
      throw new Error(`the server did not start:\n${server.lines.slice(-15).join('\n')}`);
    }
    context.log(`${target.id}: the platform and the block entities`);
    await run('gamerule spawn_mobs false');
    await run(exhibits.platform.forceload);
    await sleep(4000);
    for (const command of exhibits.platform.commands) await run(command);
    await run(`scoreboard objectives add ${exhibits.objective} dummy`);
    await run(`function ${exhibits.dataPack}:hello`);

    let cell = 0;
    for (const exhibit of exhibits.blockEntities) {
      if (!has(exhibit.state)) {
        truth.skippedExhibits.push(
          `${exhibit.label}: no ${blockName(exhibit.state)} on ${target.id}`,
        );
        continue;
      }
      const [x, y, z] = gridPlace(exhibits, cell++);
      await run(`setblock ${x} ${y} ${z} minecraft:${exhibit.state}${exhibit.nbt ?? ''}`);
      const items = exhibitItems(exhibits, exhibit);
      for (let i = 0; i < items.length; i++) {
        if (items[i] !== '')
          await run(`item replace block ${x} ${y} ${z} container.${i} with ${items[i]}`);
      }
      if (exhibit.merge !== undefined)
        await run(`data merge block ${x} ${y} ${z} ${exhibit.merge}`);
      truth.exhibits.push({ label: exhibit.label, state: exhibit.state, at: [x, y, z] });
    }

    // The comparator between two full chests. A comparator placed by a command is not ticked,
    // so it is placed first and the chests are filled after it: each item changes its input.
    const [cx, cy, cz] = exhibits.comparator.at;
    for (const dz of [-1, 1]) {
      await run(`setblock ${cx} ${cy} ${cz + dz} minecraft:${exhibits.comparator.chestState}`);
    }
    await run(`setblock ${cx} ${cy} ${cz} minecraft:${exhibits.comparator.state}`);
    for (const dz of [-1, 1]) {
      for (let slot = 0; slot < exhibits.comparator.slots; slot++) {
        await run(
          `item replace block ${cx} ${cy} ${cz + dz} container.${slot} with ${exhibits.comparator.fill}`,
        );
      }
    }
    await sleep(1500);
    const signal = await run(`data get block ${cx} ${cy} ${cz} OutputSignal`);
    const signalMatch = /has the following block data: (\d+)/.exec(signal.answers.join(' '));
    truth.comparatorSignal = signalMatch === null ? null : Number(signalMatch[1]);
    truth.exhibits.push({
      label: 'comparator',
      state: exhibits.comparator.state,
      at: [cx, cy, cz],
    });

    context.log(`${target.id}: the wall, the entities and the other dimensions`);
    for (const command of exhibits.wall) await run(command);
    const skip = new Set(exhibits.entities.skip);
    const kinds = (registries.entity_type ?? []).filter((kind) => !skip.has(kind)).sort();
    const e = exhibits.entities;
    for (const [i, kind] of kinds.entries()) {
      const x = e.x0 + e.dx * (i % e.perRow);
      const z = e.z0 + e.dz * Math.floor(i / e.perRow);
      const nbt = [e.common, e.extra[kind]]
        .filter((part) => part !== undefined && part !== '')
        .join(',');
      const step = await run(`summon minecraft:${kind} ${x}.5 ${e.y} ${z}.5 {${nbt}}`);
      (step.ok ? truth.summoned : truth.notSummoned).push(kind);
    }
    for (const [i, block] of newerBlocks.entries()) {
      const nb = exhibits.newerBlocks;
      const step = await run(`setblock ${nb.x0 + nb.dx * i} ${nb.y} ${nb.z} ${block}`);
      if (step.ok) truth.newerBlocks.push(block);
    }
    for (const dimension of exhibits.otherDimensions.dimensions) {
      for (const command of exhibits.otherDimensions.commands) {
        if (command === '@wait') await sleep(3000);
        else await run(`execute in minecraft:${dimension} run ${command}`);
      }
    }

    context.log(`${target.id}: the player joins and fills a map`);
    const bot = joinServer(port, exhibits.player, ids, protocol);
    if (!(await bot.waitPhase('play', 60))) {
      throw new Error(`the player did not join: ${bot.log.join(' | ')}`);
    }
    await sleep(2000);
    await run(`tp ${exhibits.player} ${exhibits.playerAt}`);
    await sleep(1000);
    await run(`item replace entity ${exhibits.player} weapon.mainhand with minecraft:map`);
    bot.useItem();
    await sleep(1500);
    // The game draws the map while the player holds it.
    await sleep(12000);
    for (const [slot, item] of Object.entries(exhibits.inventory)) {
      await run(`item replace entity ${exhibits.player} ${slot} with ${itemText(exhibits, item)}`);
    }
    for (const command of exhibits.playerCommands) {
      await run(command.replace('@p', exhibits.player));
    }
    await run('kill @e[type=minecraft:item,tag=!parity]');
    await run('save-all flush');
    await sleep(3000);
    await bot.close();
    truth.player.botLog = bot.log;
    await sleep(1500);
    const code = await stopServer(server);
    if (code !== 0) throw new Error(`the server exited with ${code}`);
  } catch (error) {
    peak.stop();
    server.kill();
    throw error;
  }
  truth.commands = commands.steps.length;
  truth.failed = commands.steps
    .filter((step) => !step.ok && !step.command.startsWith('summon '))
    .map(({ command, answers }) => ({ command, answers }));
  const players = await readdir(join(runDir, 'world', 'players', 'data')).catch(() => []);
  truth.player.uuid =
    players.find((file) => /^[0-9a-f-]{36}\.dat$/.test(file))?.replace(/\.dat$/, '') ?? null;
  truth.seconds = (Date.now() - started) / 1000;
  truth.serverPeakMb = peak.stop();
  return { dir: join(runDir, 'world'), truth };
}

const readUrl = async (url: URL): Promise<Uint8Array> => new Uint8Array(await readFile(url));

// ---------------------------------------------------------------------------------------------
// A world with a foreign namespace's blocks and items
// ---------------------------------------------------------------------------------------------

function renameIn(tag: Tag, names: Record<string, string>, key: 'palette' | 'items'): number {
  let renamed = 0;
  if (tag.type === TAG.compound) {
    for (const [name, inner] of tag.value) {
      if (key === 'items' && name === 'id' && inner.type === TAG.string) {
        const to = names[inner.value];
        if (to !== undefined) {
          tag.value.set(name, { type: TAG.string, value: to });
          renamed++;
        }
      } else renamed += renameIn(inner, names, key);
    }
  } else if (tag.type === TAG.list) {
    for (const [i, inner] of tag.value.entries()) {
      if (key === 'palette' && inner.type === TAG.string && names[inner.value] !== undefined) {
        tag.value[i] = { type: TAG.string, value: names[inner.value] as string };
        renamed++;
      } else renamed += renameIn(inner, names, key);
    }
  }
  return renamed;
}

/**
 * Renames blocks and items in a copied world's Overworld region file that holds the platform:
 * palette entries in all three spellings, and item ids inside block entities.
 */
export async function writeForeignBlocks(
  worldDir: string,
  foreign: Exhibits['foreign'],
): Promise<{ palette: number; items: number }> {
  const file = join(worldDir, 'dimensions', 'minecraft', 'overworld', 'region', 'r.0.0.mca');
  const bytes = new Uint8Array(await readFile(file));
  const chunks: { cx: number; cz: number; root: CompoundTag }[] = [];
  let palette = 0;
  let items = 0;
  for (let cz = 0; cz < 32; cz++) {
    for (let cx = 0; cx < 32; cx++) {
      const root = chunkInRegion(bytes, cx, cz);
      if (root === null) continue;
      for (const section of listAt(root, 'sections')) {
        const states = compoundAt(section, 'block_states');
        for (const entry of listAt(states, 'palette')) {
          if (entry.type !== TAG.compound) continue;
          for (const key of ['', 'Name', 'id']) {
            const name = stringAt(entry, key);
            const to = name === undefined ? undefined : foreign.blocks[name];
            if (to !== undefined) {
              entry.value.set(key, { type: TAG.string, value: to });
              palette++;
            }
          }
        }
        if (states !== undefined) palette += renameIn(states, foreign.blocks, 'palette');
      }
      for (const entity of listAt(root, 'block_entities'))
        items += renameIn(entity, foreign.items, 'items');
      chunks.push({ cx, cz, root });
    }
  }
  await writeFile(file, buildRegion(chunks));
  return { palette, items };
}

// ---------------------------------------------------------------------------------------------
// One conversion, as the app's main service runs it
// ---------------------------------------------------------------------------------------------

type Log = (message: string) => void;

interface Source {
  dir: string;
  edition: WorldEdition;
  target: RouteTarget;
}

interface Goal {
  edition: WorldEdition;
  /** The converter's format, or `null` for the game's upgrade alone. */
  format: string | null;
  upgradeWith: RouteTarget | null;
  resultTarget: RouteTarget;
}

export interface RunFigures {
  format: string | null;
  what: 'converter' | 'upgrade';
  seconds: number;
  peakMb: number | null;
  heapMb: number | null;
  missing?: Record<string, string[]>;
}

interface Converted {
  copy: string;
  result: string;
  sourceCounts: WorldCounts;
  resultCounts: WorldCounts;
  report: ReportSummary;
  mapping: MappingRows | null;
  runs: RunFigures[];
  countSeconds: { source: number; result: number; report: number };
  worldBytes: number;
}

interface Context {
  java: string;
  converterJava: string;
  chunkerJar: string;
  cacheDir: string;
  workDir: string;
  own: RouteTarget;
  facts: (target: RouteTarget) => Promise<JobFacts>;
  log: Log;
}

const noSignal = { aborted: false };

async function count(
  world: string,
  edition: WorldEdition,
  facts: JobFacts,
  positions?: ChunkPosition[],
): Promise<{ counts: WorldCounts; positions: ChunkPosition[] | null }> {
  return runConvertJob(
    {
      type: 'count',
      world,
      edition,
      facts,
      ...(positions === undefined ? {} : { positions }),
      ...(edition === 'java' && positions === undefined ? { sample: true } : {}),
    },
    { signal: noSignal },
  );
}

async function folderSize(dir: string): Promise<number> {
  let total = 0;
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) total += await folderSize(path);
    else if (entry.isFile()) total += (await stat(path)).size;
  }
  return total;
}

async function convert(
  name: string,
  source: Source,
  goal: Goal,
  context: Context,
  choices: {
    localPlayer?: string;
    projectBlocks?: { id: string; look: string }[];
    before?: (copy: string) => Promise<void>;
  } = {},
): Promise<Converted> {
  const { own } = context;
  const scratch = join(context.workDir, name);
  await rm(scratch, { recursive: true, force: true });
  await mkdir(scratch, { recursive: true });
  const files = nodeConvertFileSystem();
  const sourceFacts = source.target.facts;
  const prune =
    source.edition === 'java' &&
    goal.format !== null &&
    sourceFacts.formats.copyFixes.includes('prune_unfinished_chunks')
      ? pruneFacts(sourceFacts, own.facts)
      : undefined;
  const copied = await copyWorld(source.dir, scratch, {
    files,
    name: 'source',
    ...(prune === undefined ? {} : { prune }),
    ...(choices.localPlayer === undefined ? {} : { localPlayer: choices.localPlayer }),
    spaceFactor: sourceFacts.run.freeSpaceFactor,
  });
  if (!copied.ok) throw new Error(`${name}: the copy failed: ${copied.message}`);
  const copy = copied.copy;
  if (choices.before !== undefined) await choices.before(copy);

  const sourceJob = await context.facts(source.target);
  let started = Date.now();
  const counted = await count(copy, source.edition, sourceJob);
  const sourceSeconds = (Date.now() - started) / 1000;

  // The mapping of a Java source (A2, A4), as the plan step makes it.
  let mapping: MappingRows | null = null;
  let chunkerMap = null;
  if (source.edition === 'java' && goal.format !== null) {
    let dropped: BlockMappingRow[] = [];
    if (source.target.id !== own.id) {
      const blocks = Object.keys(
        counted.counts.dimensions.reduce<Record<string, number>>(
          (all, d) => Object.assign(all, d.blocks),
          {},
        ),
      );
      dropped = (
        await runConvertJob(
          { type: 'droppedProperties', facts: sourceJob, format: await context.facts(own), blocks },
          { signal: noSignal },
        )
      ).rows;
    }
    const planned = planMapping(counted.counts, sourceFacts, choices.projectBlocks ?? [], dropped);
    if (planned.blocks.length > 0 || planned.items.length > 0 || planned.catchAll !== null) {
      mapping = { blocks: planned.blocks, items: planned.items };
      chunkerMap = chunkerMapping(mapping, planned.catchAll ?? undefined);
    }
  }

  const runs: RunFigures[] = [];
  let world = copy;
  const worldBytes = await folderSize(copy);
  const missing: Record<string, string[]> = {};
  if (goal.format !== null) {
    const planned = planRuns({
      source: { edition: source.edition },
      to: { edition: goal.edition, format: goal.format },
      mapping: chunkerMap,
      javaFormat: own.facts.formats.java.format,
    });
    for (const [index, run] of planned.entries()) {
      const output = join(scratch, `out-${index + 1}`);
      let mappingFile: { file: string } | undefined;
      if (run.mapping !== null) {
        const file = join(scratch, `mapping-${index + 1}.json`);
        await writeFile(file, chunkerMappingText(run.mapping), 'utf8');
        mappingFile = { file };
      }
      const heap = heapFor(worldBytes, totalmem(), chunkerHeap(own.facts));
      const peak = { mb: null as number | null };
      const result = await runChunker(
        startWithPeak(peak),
        chunkerArguments({
          jar: context.chunkerJar,
          input: world,
          output,
          format: run.format,
          heapMb: heap.megabytes,
          settings: own.facts.run.settings,
          ...(mappingFile === undefined ? {} : { mapping: mappingFile }),
        }),
        {
          java: context.converterJava,
          scratch,
          files: createNodeInstallFileSystem(),
          facts: chunkerRunFacts(own.facts),
          env: process.env,
        },
      );
      if (!result.ok) {
        throw new Error(
          `${name}: the converter did not finish (${result.reason}: ${result.message}); its last lines:\n${result.lastLines.join('\n')}`,
        );
      }
      for (const [kind, kinds] of Object.entries(result.missing)) {
        missing[kind] = [...new Set([...(missing[kind] ?? []), ...kinds])].sort();
      }
      runs.push({
        format: run.format,
        what: 'converter',
        seconds: result.durationMs / 1000,
        peakMb: peak.mb === null ? null : Math.round(peak.mb),
        heapMb: heap.megabytes,
        missing: result.missing,
      });
      context.log(
        `${name}: ${run.format} in ${(result.durationMs / 1000).toFixed(1)} s, peak ${peak.mb === null ? '?' : Math.round(peak.mb)} MB`,
      );
      world = output;
    }
  }

  if (goal.upgradeWith !== null) {
    const target = goal.upgradeWith;
    const marks = await readJavaLevelMarks(world);
    const serverDir = join(context.cacheDir, 'convert-servers', target.mcVersion);
    await mkdir(serverDir, { recursive: true });
    const peak = { mb: null as number | null };
    const upgraded = await upgradeWithServer(world, upgradeTarget(target.mcVersion, target.facts), {
      files: createNodeInstallFileSystem(),
      start: startWithPeak(peak),
      java: context.java,
      scratch,
      serverDir,
      launcher: () =>
        cachedServerLauncher(
          {
            fs: createNodeInstallFileSystem(),
            cacheDir: join(context.cacheDir, 'convert-launcher'),
            download: fetchDownloader,
          },
          { mcVersion: target.mcVersion, loader: target.loader },
        ),
      eula: { accepted: true, at: new Date().toISOString() },
      port: await freePort(),
      env: process.env,
    });
    if (!upgraded.ok) {
      throw new Error(
        `${name}: the game's upgrade failed (${upgraded.reason}: ${upgraded.message}); its last lines:\n${upgraded.lastLines.join('\n')}`,
      );
    }
    await finishJavaLevel(world, { marks, dropOld: true });
    runs.push({
      format: null,
      what: 'upgrade',
      seconds: upgraded.durationMs / 1000,
      peakMb: peak.mb === null ? null : Math.round(peak.mb),
      heapMb: null,
    });
    context.log(
      `${name}: the ${target.mcVersion} server's upgrade in ${(upgraded.durationMs / 1000).toFixed(1)} s`,
    );
  }

  // The data packs on a Java to Java run: the converter does not carry them.
  if (source.edition === 'java' && goal.edition === 'java' && world !== copy) {
    const from = join(copy, 'datapacks');
    const there = await stat(from).then(
      (s) => s.isDirectory(),
      () => false,
    );
    const already = await stat(join(world, 'datapacks')).then(
      (s) => s.isDirectory(),
      () => false,
    );
    if (there && !already) await cp(from, join(world, 'datapacks'), { recursive: true });
  }

  const resultJob = await context.facts(goal.resultTarget);
  started = Date.now();
  const resultCounted = await count(
    world,
    goal.edition,
    resultJob,
    counted.positions === null ? undefined : counted.positions,
  );
  const resultSeconds = (Date.now() - started) / 1000;
  started = Date.now();
  const reportTarget = source.edition === 'java' ? source.target : goal.resultTarget;
  const input: Omit<ConversionReportInput, 'facts'> = {
    source: { name, edition: source.edition, version: source.target.mcVersion },
    result: {
      name: `${name} (result)`,
      edition: goal.edition,
      version: goal.resultTarget.mcVersion,
      ...(goal.upgradeWith?.facts.save.remakesOlderBiomes === true ? { remakesBiomes: true } : {}),
    },
    runs: runs.filter((run) => run.what === 'converter'),
    carriesPlayer: true,
    copiesDatapacks: source.edition === 'java' && goal.edition === 'java',
    sourceCounts: counted.counts,
    resultCounts: resultCounted.counts,
    ...(mapping === null ? {} : { mappingRows: mapping }),
    missingKinds: missing,
    sampled: counted.counts.sampled,
  };
  const report = (
    await runConvertJob(
      { type: 'report', facts: await context.facts(reportTarget), input },
      { signal: noSignal },
    )
  ).summary;
  return {
    copy,
    result: world,
    sourceCounts: counted.counts,
    resultCounts: resultCounted.counts,
    report,
    mapping,
    runs,
    countSeconds: {
      source: sourceSeconds,
      result: resultSeconds,
      report: (Date.now() - started) / 1000,
    },
    worldBytes,
  };
}

// ---------------------------------------------------------------------------------------------
// Reading players, maps and block entities on both sides
// ---------------------------------------------------------------------------------------------

/** A stack: its slot, id and count, as text, for comparing two inventories. */
export function stackKey(slot: number, id: string, count: number): string {
  return `${slot} ${id} ${count}`;
}

/** The stacks of a Java player file's `Inventory` (the hotbar and the main inventory). */
export async function javaInventory(file: string): Promise<string[]> {
  const root = readNbt(new Uint8Array(gunzipSync(await readFile(file))));
  return listAt(root, 'Inventory')
    .map((item) =>
      stackKey(
        numberAt(item, 'Slot') ?? -1,
        stringAt(item, 'id') ?? '?',
        numberAt(item, 'count') ?? 1,
      ),
    )
    .sort();
}

/** The player files of a Java world. */
async function javaPlayers(worldDir: string): Promise<string[]> {
  for (const folder of [join('players', 'data'), 'playerdata']) {
    const names = await readdir(join(worldDir, folder)).catch(() => [] as string[]);
    const files = names.filter((n) => n.endsWith('.dat')).map((n) => join(worldDir, folder, n));
    if (files.length > 0) return files.sort();
  }
  return [];
}

/** A Java map's picture: the sum of its colours and how many it uses. */
export function mapPicture(colors: Uint8Array): { set: number; sum: number; distinct: number } {
  let sum = 0;
  let set = 0;
  const distinct = new Set<number>();
  for (const colour of colors) {
    sum += colour;
    if (colour !== 0) set++;
    distinct.add(colour);
  }
  return { set, sum, distinct: distinct.size };
}

async function javaMaps(
  worldDir: string,
): Promise<Record<string, ReturnType<typeof mapPicture> & { scale: number }>> {
  const out: Record<string, ReturnType<typeof mapPicture> & { scale: number }> = {};
  for (const folder of [join('data', 'minecraft', 'maps'), 'data']) {
    const names = await readdir(join(worldDir, folder)).catch(() => [] as string[]);
    for (const file of names.filter((n) => /^(map_)?\d+\.dat$/.test(n)).sort()) {
      const root = readNbt(
        new Uint8Array(gunzipSync(await readFile(join(worldDir, folder, file)))),
      );
      const data = compoundAt(root, 'data');
      const colors = data?.value.get('colors');
      if (colors?.type !== TAG.byteArray) continue;
      out[file.replace(/^map_/, '').replace(/\.dat$/, '')] = {
        ...mapPicture(colors.value),
        scale: numberAt(data, 'scale') ?? 0,
      };
    }
    if (Object.keys(out).length > 0) break;
  }
  return out;
}

/** A Java world's `level.dat`: its data version and whether it lists its data packs. */
async function levelFacts(
  world: string,
): Promise<{ dataVersion: number | null; dataPackList: boolean }> {
  const root = readNbt(new Uint8Array(gunzipSync(await readFile(join(world, 'level.dat')))));
  const data = compoundAt(root, 'Data');
  return {
    dataVersion: numberAt(data, 'DataVersion') ?? null,
    dataPackList: data?.value.has('DataPacks') === true,
  };
}

/** The block entities of a Java world's chunk at a block, read from its region file. */
async function javaBlockEntityAt(
  worldDir: string,
  [x, y, z]: readonly [number, number, number],
): Promise<CompoundTag | null> {
  const cx = x >> 4;
  const cz = z >> 4;
  const file = join(
    worldDir,
    'dimensions',
    'minecraft',
    'overworld',
    'region',
    `r.${cx >> 5}.${cz >> 5}.mca`,
  );
  const bytes = new Uint8Array(await readFile(file).catch(() => new Uint8Array(0)));
  if (bytes.length === 0) return null;
  const root = chunkInRegion(bytes, cx, cz);
  for (const entity of listAt(root ?? undefined, 'block_entities')) {
    if (numberAt(entity, 'x') === x && numberAt(entity, 'y') === y && numberAt(entity, 'z') === z) {
      return entity.type === TAG.compound ? entity : null;
    }
  }
  return null;
}

/** Bedrock's local player's stacks and the world's map pictures, by key. */
async function bedrockPlayerAndMaps(
  world: string,
  facts: ConversionFacts,
): Promise<{
  stacks: number;
  armour: number;
  maps: Record<string, { bytes: number; set: number }>;
}> {
  const layout = bedrockLayout(facts);
  const opened = await openBedrockWorld(nodeBedrockWorldFiles(world), layout, {
    inflate: (bytes, raw) =>
      new Uint8Array(raw ? require_inflateRaw(bytes) : require_inflate(bytes)),
    cacheBlocks: 16,
  });
  if (!opened.ok) throw new Error(`the Bedrock world cannot be read: ${opened.error.message}`);
  const db = opened.value.db;
  try {
    let stacks = 0;
    let armour = 0;
    const maps: Record<string, { bytes: number; set: number }> = {};
    const prefix = new TextEncoder().encode(facts.bedrock.keys.map);
    const local = new TextEncoder().encode(facts.bedrock.keys.localPlayer);
    for await (const [key, value] of db.entries()) {
      if (sameBytes(key, local)) {
        const player = bedrockNbtOf(value);
        stacks = countBedrockStacks(player.v.Inventory);
        armour = countBedrockStacks(player.v.Armor);
      } else if (startsWith(key, prefix)) {
        const map = bedrockNbtOf(value);
        const colors = map.v.colors;
        const bytes = colors !== undefined && colors.t === 7 ? colors.v : new Uint8Array(0);
        let set = 0;
        for (let i = 3; i < bytes.length; i += 4) if (bytes[i] !== 0) set++;
        maps[new TextDecoder().decode(key.subarray(prefix.length))] = { bytes: bytes.length, set };
      }
    }
    return { stacks, armour, maps };
  } finally {
    await opened.value.close();
  }
}

function countBedrockStacks(list: BedrockNbt | undefined): number {
  if (list === undefined || list.t !== 9) return 0;
  let n = 0;
  for (const item of list.v as BedrockNbt[]) {
    if (item.t !== 10) continue;
    const plain = nbtPlain(item) as Record<string, unknown>;
    if (typeof plain.Name === 'string' && plain.Name !== '' && Number(plain.Count ?? 0) > 0) n++;
  }
  return n;
}

const sameBytes = (a: Uint8Array, b: Uint8Array): boolean =>
  a.length === b.length && a.every((byte, i) => byte === b[i]);
const startsWith = (a: Uint8Array, b: Uint8Array): boolean =>
  a.length >= b.length && b.every((byte, i) => byte === a[i]);

function bedrockNbtOf(bytes: Uint8Array): BedrockNbtCompound {
  return readBedrockNbt(bytes, 0).root;
}

const require_inflateRaw = (bytes: Uint8Array): Uint8Array => new Uint8Array(inflateRawSync(bytes));
const require_inflate = (bytes: Uint8Array): Uint8Array => new Uint8Array(inflateSync(bytes));

// ---------------------------------------------------------------------------------------------
// Positions: the same block name at each place of a Java world and its Bedrock result
// ---------------------------------------------------------------------------------------------

/** A Java section's palette names and its 4,096 indices (y, then z, then x). */
export function javaSectionIndices(section: Tag): { names: string[]; indices: Uint16Array } {
  const states = compoundAt(section, 'block_states');
  const names = listAt(states, 'palette').map((entry) => {
    if (entry.type === TAG.string) return entry.value;
    return stringAt(entry, '') ?? stringAt(entry, 'Name') ?? stringAt(entry, 'id') ?? '?';
  });
  const indices = new Uint16Array(4096);
  const data = states?.value.get('data');
  if (names.length > 1 && data?.type === TAG.longArray) {
    const bits = Math.max(4, Math.ceil(Math.log2(names.length)));
    const perLong = Math.floor(64 / bits);
    const mask = (1 << bits) - 1;
    for (let i = 0; i < 4096; i++) {
      const word = data.value[Math.floor(i / perLong)] ?? 0n;
      const shift = (i % perLong) * bits;
      // The bits of one index never span two longs; read them through two 32-bit halves.
      const low = Number(BigInt.asUintN(32, word));
      const high = Number(BigInt.asUintN(32, word >> 32n));
      const value =
        shift >= 32
          ? (high >>> (shift - 32)) & mask
          : shift + bits <= 32
            ? (low >>> shift) & mask
            : ((low >>> shift) | (high << (32 - shift))) & mask;
      indices[i] = value;
    }
  }
  return { names, indices };
}

export interface PositionCounts {
  positions: number;
  sameName: number;
  sameAfterTable: number;
  pairs: Record<string, number>;
}

/** Compares every block of the source's finished Overworld chunks with the Bedrock result. */
async function comparePositions(
  javaWorld: string,
  bedrockWorld: string,
  facts: ConversionFacts,
  names: Readonly<Record<string, string>>,
): Promise<PositionCounts> {
  const layout = bedrockLayout(facts);
  const opened = await openBedrockWorld(nodeBedrockWorldFiles(bedrockWorld), layout, {
    inflate: (bytes, raw) =>
      new Uint8Array(raw ? require_inflateRaw(bytes) : require_inflate(bytes)),
    cacheBlocks: 64,
  });
  if (!opened.ok) throw new Error(`the Bedrock world cannot be read: ${opened.error.message}`);
  const out: PositionCounts = { positions: 0, sameName: 0, sameAfterTable: 0, pairs: {} };
  const statusKey = facts.save.statusKey;
  const skipped = new Set(facts.run.skippedStatuses.map((s) => s.replace(/^minecraft:/, '')));
  const regionDir = join(javaWorld, 'dimensions', 'minecraft', 'overworld', 'region');
  const air = new Set(['minecraft:air', ...facts.leftOut.countedAsAir]);
  try {
    for (const file of (await readdir(regionDir)).filter((n) => n.endsWith('.mca')).sort()) {
      const match = /^r\.(-?\d+)\.(-?\d+)\.mca$/.exec(file);
      if (match === null) continue;
      const bytes = new Uint8Array(await readFile(join(regionDir, file)));
      for (let i = 0; i < 1024; i++) {
        const cx = Number(match[1]) * 32 + (i % 32);
        const cz = Number(match[2]) * 32 + Math.floor(i / 32);
        let root: CompoundTag | null;
        try {
          root = chunkInRegion(bytes, cx, cz);
        } catch {
          continue;
        }
        if (root === null) continue;
        const status = (stringAt(root, statusKey) ?? '').replace(/^minecraft:/, '');
        if (status === '' || skipped.has(status)) continue;
        const read = await readBedrockChunk(opened.value.db, layout, {
          dimension: 0,
          x: cx,
          z: cz,
        });
        if (!read.ok || read.value === null) continue;
        tallyChunk(root, read.value, names, air, out);
      }
    }
  } finally {
    await opened.value.close();
  }
  return out;
}

function tallyChunk(
  root: CompoundTag,
  chunk: BedrockChunk,
  names: Readonly<Record<string, string>>,
  air: ReadonlySet<string>,
  out: PositionCounts,
): void {
  for (const section of listAt(root, 'sections')) {
    const y = numberAt(section, 'Y');
    if (y === undefined) continue;
    const sub = chunk.subChunks[y - chunk.minSubChunk];
    if (sub === undefined) continue;
    const java = javaSectionIndices(section);
    const layer = sub?.layers[0] ?? null;
    const counts = new Map<number, number>();
    for (let i = 0; i < 4096; i++) {
      const jy = i >> 8;
      const jz = (i >> 4) & 15;
      const jx = i & 15;
      const b = layer === null ? -1 : (layer.indices[(jx << 8) | (jz << 4) | jy] as number);
      const key = (java.indices[i] as number) * 65536 + (b + 1);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    for (const [key, n] of counts) {
      const from = java.names[Math.floor(key / 65536)] ?? '?';
      const index = (key % 65536) - 1;
      const to =
        index < 0 || layer === null ? 'minecraft:air' : (layer.palette[index]?.name ?? '?');
      out.positions += n;
      if (from === to) out.sameName += n;
      const fromCounted = air.has(from) ? 'minecraft:air' : from;
      const toCounted = names[to] ?? to;
      if (fromCounted === (air.has(toCounted) ? 'minecraft:air' : toCounted))
        out.sameAfterTable += n;
      else {
        const pair = `${from} -> ${to}`;
        out.pairs[pair] = (out.pairs[pair] ?? 0) + n;
      }
    }
  }
}

// ---------------------------------------------------------------------------------------------
// The converter's own LevelDB library against MSM's reader, once
// ---------------------------------------------------------------------------------------------

/** Each record of a Bedrock world's database as `key-hex length sha256`, sorted. */
async function readerRecords(world: string, facts: ConversionFacts): Promise<string[]> {
  const opened = await openBedrockWorld(nodeBedrockWorldFiles(world), bedrockLayout(facts), {
    inflate: (bytes, raw) =>
      new Uint8Array(raw ? require_inflateRaw(bytes) : require_inflate(bytes)),
    cacheBlocks: 16,
  });
  if (!opened.ok) throw new Error(`the Bedrock world cannot be read: ${opened.error.message}`);
  const lines: string[] = [];
  try {
    for await (const [key, value] of opened.value.db.entries()) {
      lines.push(
        `${Buffer.from(key).toString('hex')} ${value.length} ${createHash('sha256').update(value).digest('hex')}`,
      );
    }
  } finally {
    await opened.value.close();
  }
  return lines.sort();
}

async function libraryRecords(
  java: string,
  jar: string,
  dumper: string,
  world: string,
  scratch: string,
): Promise<string[]> {
  // Opening a database may rewrite its log: the library reads a copy.
  const db = join(scratch, 'db');
  await rm(db, { recursive: true, force: true });
  await cp(join(world, 'db'), db, { recursive: true });
  const out = join(scratch, 'records.txt');
  await new Promise<void>((done, reject) => {
    const child = spawn(java, ['-cp', jar, dumper, db, out], {
      cwd: scratch,
      stdio: ['ignore', 'ignore', 'pipe'],
    });
    let err = '';
    child.stderr.setEncoding('utf8').on('data', (chunk: string) => {
      err += chunk;
    });
    child.once('error', reject);
    child.once('close', (code) =>
      code === 0 ? done() : reject(new Error(`DumpDb.java failed (${code}): ${err.slice(-1500)}`)),
    );
  });
  return (await readFile(out, 'utf8'))
    .split('\n')
    .filter((line) => line !== '')
    .sort();
}

// ---------------------------------------------------------------------------------------------
// The game opens a Java result once more
// ---------------------------------------------------------------------------------------------

interface Opened {
  seconds: number;
  datapacksEnabled: string;
  dataPackListed: boolean;
  functionRan: boolean;
  comparator: string;
  errors: string[];
}

async function openInGame(
  world: string,
  jar: string,
  exhibits: Exhibits,
  context: { java: string; workDir: string; echo: boolean },
  name: string,
): Promise<Opened> {
  const runDir = join(context.workDir, `open-${name}`);
  await rm(runDir, { recursive: true, force: true });
  await prepareRun(runDir, jar, {});
  await cp(world, join(runDir, 'world'), { recursive: true });
  const started = Date.now();
  const server = startServer(context.java, runDir, [], context.echo);
  try {
    if ((await server.waitFor(DONE, 0, 600)) === undefined) {
      throw new Error(`the server did not open ${name}:\n${server.lines.slice(-15).join('\n')}`);
    }
    const commands = new ServerCommands(server);
    const seconds = (Date.now() - started) / 1000;
    const [x, y, z] = exhibits.comparator.at;
    await commands.run(`forceload add ${x} ${z}`);
    await sleep(2000);
    const list = await commands.run('datapack list enabled');
    const fn = await commands.run(`function ${exhibits.dataPack}:hello`);
    const comparator = await commands.run(`data get block ${x} ${y} ${z}`);
    await commands.run('save-all flush');
    const code = await stopServer(server);
    if (code !== 0) throw new Error(`the server exited with ${code}`);
    return {
      seconds,
      datapacksEnabled: list.answers.join(' '),
      dataPackListed: list.answers.join(' ').includes(`file/${exhibits.dataPack}`),
      functionRan: fn.ok,
      comparator: comparator.answers.join(' '),
      errors: server.lines.filter((line) => /\/ERROR\]/.test(line)).slice(0, 20),
    };
  } catch (error) {
    server.kill();
    throw error;
  }
}

// ---------------------------------------------------------------------------------------------
// The check
// ---------------------------------------------------------------------------------------------

async function routeTargets(): Promise<{
  targets: RouteTarget[];
  bundles: Map<string, TargetBundle>;
}> {
  const targets: RouteTarget[] = [];
  const bundles = new Map<string, TargetBundle>();
  for (const bundle of builtInTargets) {
    const { target } = bundle;
    if (target.loadConversionFacts === undefined || target.fabric === undefined) continue;
    const loadBuilding = target.loadBuildingFacts;
    targets.push({
      id: target.id,
      mcVersion: target.mcVersion,
      java: target.java,
      loader: target.fabric.loader,
      facts: await target.loadConversionFacts(),
      ...(loadBuilding === undefined
        ? {}
        : { save: async (): Promise<BuildingSaveFacts> => (await loadBuilding()).save }),
    });
    bundles.set(target.id, bundle);
  }
  return { targets, bundles };
}

async function jobFactsOf(target: RouteTarget): Promise<JobFacts> {
  const { loadBlockTables, ...bedrock } = target.facts.bedrock;
  return {
    targetId: target.id,
    conversion: { ...target.facts, bedrock },
    tables: await loadBlockTables().catch(() => null),
    save: target.save === undefined ? null : await target.save(),
  };
}

async function chunkerJarOf(facts: ConversionFacts, options: Options): Promise<string> {
  const release = facts.chunker;
  if (options.chunker !== undefined) {
    const bytes = await readFile(options.chunker);
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    if (bytes.length !== release.size || sha256 !== release.sha256) {
      throw new Error(`${options.chunker} is not the pinned ${release.asset} (SHA-256 ${sha256})`);
    }
    return options.chunker;
  }
  const cached = await cachedChunker(release, {
    files: createNodeInstallFileSystem(),
    cacheDir: options.cacheDir,
    download: chunkerDownloader(release),
  });
  if (!cached.ok) throw new Error(`the pinned converter cannot be had: ${cached.message}`);
  return cached.jarPath;
}

function rate(value: number, of?: string, note?: string): Rate {
  return { value, ...(of === undefined ? {} : { of }), ...(note === undefined ? {} : { note }) };
}

/** What the exhibit world's Java side holds beside its chunks: the player, the map, the comparator. */
interface JavaSide {
  stacks: string[];
  maps: Awaited<ReturnType<typeof javaMaps>>;
  comparatorSignal: number | null;
}

async function javaSide(
  world: string,
  comparatorAt: readonly [number, number, number],
): Promise<JavaSide> {
  const players = await javaPlayers(world);
  const comparator = await javaBlockEntityAt(world, comparatorAt);
  return {
    stacks: players[0] === undefined ? [] : await javaInventory(players[0]),
    maps: await javaMaps(world),
    comparatorSignal: comparator === null ? null : (numberAt(comparator, 'OutputSignal') ?? null),
  };
}

/** The player's stacks, the maps' pictures and the comparator's signal, kept from one side to the other. */
function javaSideRates(from: JavaSide, to: JavaSide): Record<string, Rate> {
  const kept = from.stacks.filter((stack) => to.stacks.includes(stack)).length;
  const maps = Object.keys(from.maps);
  const same = maps.filter((id) => {
    const a = from.maps[id];
    const b = to.maps[id];
    return a !== undefined && b !== undefined && a.sum === b.sum && a.distinct === b.distinct;
  }).length;
  return {
    playerInventory: rate(
      from.stacks.length === 0 ? 0 : kept / from.stacks.length,
      `${kept} of ${from.stacks.length} stacks (slot, id, count)`,
    ),
    mapPictures: rate(
      maps.length === 0 ? 0 : same / maps.length,
      `${same} of ${maps.length} maps with the same colours`,
      maps
        .map((id) => `map ${id}: scale ${from.maps[id]?.scale} -> ${to.maps[id]?.scale ?? 'none'}`)
        .join('; '),
    ),
    comparatorSignal: rate(
      to.comparatorSignal ?? -1,
      `the source's comparator gave ${from.comparatorSignal ?? 'nothing'}`,
    ),
  };
}

function prefixed(prefix: string, rates: Record<string, Rate>): Record<string, Rate> {
  return Object.fromEntries(
    Object.entries(rates).map(([name, value]) => [`${prefix}${name}`, value]),
  );
}

/** What the exhibit world holds, as the server made it. */
export function exhibitRates(truth: ExhibitTruth): Record<string, Rate> {
  return {
    blockEntityExhibits: rate(truth.exhibits.length, truth.skippedExhibits.join('; ') || undefined),
    entityKindsSummoned: rate(truth.summoned.length, `${truth.notSummoned.length} not summoned`),
    newerBlocksPlaced: rate(truth.newerBlocks.length),
    comparatorSignal: rate(truth.comparatorSignal ?? -1),
    commandsRefused: rate(truth.failed.length),
    playerFile: rate(truth.player.uuid === null ? 0 : 1),
  };
}

/** The rates every route shares: chunks, block names, biomes, block entities, entities. */
function commonRates(
  source: WorldCounts,
  result: WorldCounts,
  facts: ConversionFacts,
  options: { biomes: boolean; blockEntities: boolean },
): Record<string, Rate> {
  const out: Record<string, Rate> = {};
  out.chunks = chunkRate(source, result);
  for (const from of source.dimensions) {
    const to = dimensionOf(result, from.dimension);
    const short = from.dimension.replace(/^minecraft:/, '');
    const blocks = sameCountRate(from.blocks, to?.blocks ?? {});
    out[`blockNames.${short}`] = rate(
      blocks.value,
      blocks.of,
      blocks.differ.length === 0 ? undefined : blocks.differ.join('; '),
    );
    out[`blockNamesDiffering.${short}`] = rate(blocks.differ.length);
    if (options.biomes) {
      const biomes = keptShare(from.biomes, to?.biomes ?? {});
      out[`biomes.${short}`] = biomes;
    }
  }
  const fromEntities = sumTallies(source, (d) => d.blockEntities);
  const toEntities = sumTallies(result, (d) => d.blockEntities);
  if (options.blockEntities) {
    out.blockEntities = keptShare(fromEntities, toEntities);
    const kinds = sameCountRate(fromEntities, toEntities);
    out.blockEntityKinds = rate(kinds.value, kinds.of, kinds.differ.join('; ') || undefined);
  } else {
    const total = (t: Tally): number => Object.values(t).reduce((a, b) => a + b, 0);
    out.blockEntities = rate(
      total(toEntities),
      `${total(toEntities)} in the result, ${total(fromEntities)} in the source`,
    );
  }
  const entities = entityRates(
    source,
    result,
    facts.leftOut.carriedEntities,
    result.edition === 'bedrock',
  );
  out.entitiesCarriedExactly = entities.carriedExactly;
  out.entityKindsInSource = entities.kinds;
  out.players = rate(
    result.players,
    `${result.players} in the result, ${source.players} in the source`,
  );
  out.maps = rate(result.maps, `${result.maps} in the result, ${source.maps} in the source`);
  return out;
}

export async function main(argv: readonly string[]): Promise<number> {
  const options = parseArgs(argv, process.env);
  if (typeof options === 'string') {
    process.stderr.write(`${options}\n\n${USAGE}`);
    return 2;
  }
  const started = Date.now();
  const root = resolve(fileURLToPath(new URL('../..', import.meta.url)));
  const fixture = fixtureDir(root);
  const exhibits = JSON.parse(await readFile(join(fixture, 'exhibits.json'), 'utf8')) as Exhibits;
  const floors = JSON.parse(await readFile(join(fixture, 'floors.json'), 'utf8')) as Floors;
  const log: Log = (message) => process.stdout.write(`[world-converter-parity] ${message}\n`);
  const workDir = options.workDir ?? (await mkdtemp(join(tmpdir(), 'msm-world-converter-parity-')));
  await mkdir(workDir, { recursive: true });

  const { targets, bundles } = await routeTargets();
  const own = ownTarget(targets);
  const newer = targets.find((target) => !target.facts.formats.javaIsOwn);
  const ownBundle = bundles.get(own.id) as TargetBundle;
  const known = new Map<string, Promise<JobFacts>>();
  const facts = (target: RouteTarget): Promise<JobFacts> => {
    let found = known.get(target.id);
    if (found === undefined) {
      found = jobFactsOf(target);
      known.set(target.id, found);
    }
    return found;
  };
  const chunkerJar = await chunkerJarOf(own.facts, options);
  const jars = new Map<string, string>();
  for (const target of targets) {
    jars.set(
      target.id,
      await serverJar({ minecraft: target.mcVersion, cacheDir: options.cacheDir }),
    );
  }
  const context: Context = {
    java: options.java,
    converterJava: options.converterJava ?? options.java,
    chunkerJar,
    cacheDir: options.cacheDir,
    workDir,
    own,
    facts,
    log,
  };
  const wants = (route: RouteName): boolean => options.only.includes(route);
  const rates: Rates = {};
  const results: Record<string, unknown> = { routes: {} };
  const routeResults = results.routes as Record<string, unknown>;
  const problems: string[] = [];

  try {
    // The exhibit worlds.
    const ownWorld = await buildExhibitWorld(ownBundle, exhibits, [], {
      java: options.java,
      jar: jars.get(own.id) as string,
      workDir,
      echo: options.echo,
      log,
    });
    results.exhibits = { [own.id]: ownWorld.truth };
    rates[`exhibit-${own.id}`] = exhibitRates(ownWorld.truth);
    problems.push(
      ...ownWorld.truth.failed.map(
        (f) => `${own.id} exhibit: ${f.command} => ${f.answers.join(' ')}`,
      ),
    );
    let newerWorld: BuiltWorld | null = null;
    if (newer !== undefined && (wants('newer') || wants('from-bedrock'))) {
      const newerBundle = bundles.get(newer.id) as TargetBundle;
      const ownBlocks = (await readVendoredJson(ownBundle, 'mcmetaBlocks', readUrl)) as BlockList;
      const newerBlocks = (await readVendoredJson(
        newerBundle,
        'mcmetaBlocks',
        readUrl,
      )) as BlockList;
      const extra = Object.keys(newerBlocks)
        .filter((block) => !(block in ownBlocks))
        .sort()
        .map((block) => `minecraft:${block}`);
      if (wants('newer')) {
        newerWorld = await buildExhibitWorld(newerBundle, exhibits, extra, {
          java: options.java,
          jar: jars.get(newer.id) as string,
          workDir,
          echo: options.echo,
          log,
        });
        (results.exhibits as Record<string, unknown>)[newer.id] = newerWorld.truth;
        rates[`exhibit-${newer.id}`] = exhibitRates(newerWorld.truth);
        problems.push(
          ...newerWorld.truth.failed.map(
            (f) => `${newer.id} exhibit: ${f.command} => ${f.answers.join(' ')}`,
          ),
        );
      }
    }
    const player = ownWorld.truth.player.uuid;
    if (player === null) problems.push(`${own.id} exhibit: the player wrote no file`);
    const javaSource: Source = { dir: ownWorld.dir, edition: 'java', target: own };
    const ownFacts = own.facts;
    const ownSide = await javaSide(ownWorld.dir, exhibits.comparator.at);
    let bedrockThere: Converted | null = null;

    // 1. The own target to Bedrock and back.
    let bedrockWorld: string | null = null;
    if (wants('bedrock') || wants('from-bedrock')) {
      log('bedrock: to Bedrock');
      const there = await convert(
        'bedrock',
        javaSource,
        {
          edition: 'bedrock',
          format: ownFacts.formats.bedrock.format,
          upgradeWith: null,
          resultTarget: own,
        },
        context,
        player === null ? {} : { localPlayer: player },
      );
      bedrockWorld = there.result;
      bedrockThere = there;
      log('bedrock: and back');
      const back = await convert(
        'bedrock-back',
        { dir: there.result, edition: 'bedrock', target: own },
        {
          edition: 'java',
          format: ownFacts.formats.java.format,
          upgradeWith: null,
          resultTarget: own,
        },
        context,
      );
      const r: Record<string, Rate> = {};
      for (const [name, value] of Object.entries(
        commonRates(there.sourceCounts, there.resultCounts, ownFacts, {
          biomes: true,
          blockEntities: false,
        }),
      )) {
        r[`there.${name}`] = value;
      }
      for (const [name, value] of Object.entries(
        commonRates(there.sourceCounts, back.resultCounts, ownFacts, {
          biomes: true,
          blockEntities: true,
        }),
      )) {
        r[`back.${name}`] = value;
      }
      // The paintings and frames the exhibits hung, all saved by the game in the source.
      const hung = sumTallies(there.sourceCounts, (d) => d.entities);
      const carriedHung = ownFacts.leftOut.carriedEntities.reduce(
        (sum, kind) => sum + (hung[kind] ?? 0),
        0,
      );
      r['there.sourceCarriedEntities'] = rate(
        carriedHung,
        ownFacts.leftOut.carriedEntities.map((kind) => `${kind} ${hung[kind] ?? 0}`).join(', '),
      );
      // The player: Bedrock's local player, then the all-zero file back in Java.
      const bedrockSide = await bedrockPlayerAndMaps(there.result, ownFacts);
      r['there.playerStacks'] = rate(
        bedrockSide.stacks,
        `of ${ownSide.stacks.length} in the source`,
      );
      r['there.mapPictures'] = rate(
        Object.values(bedrockSide.maps).filter((m) => m.set > 0).length,
        `${Object.keys(bedrockSide.maps).length} map keys`,
      );
      Object.assign(
        r,
        prefixed(
          'back.',
          javaSideRates(ownSide, await javaSide(back.result, exhibits.comparator.at)),
        ),
      );
      // Every position of the Overworld, Java against Bedrock.
      const tables = (await facts(own)).tables;
      const names: Record<string, string> = {};
      if (tables !== null) {
        const { blockNameTable } = await import('../../packages/interop/src/index.ts');
        Object.assign(names, blockNameTable(tables).toJava);
      }
      const positions = await comparePositions(there.copy, there.result, ownFacts, names);
      const topPairs = Object.entries(positions.pairs)
        .sort(([, a], [, b]) => b - a)
        .slice(0, 12)
        .map(([pair, n]) => `${pair} ${n}`)
        .join('; ');
      r['there.positionsSameName'] = rate(
        positions.sameName / positions.positions,
        `${positions.sameName} of ${positions.positions} Overworld positions`,
      );
      r['there.positionsSameBlock'] = rate(
        positions.sameAfterTable / positions.positions,
        `${positions.sameAfterTable} of ${positions.positions}, Bedrock names read through the measured table`,
        topPairs,
      );
      // The reader against the converter's own LevelDB library, on the same world.
      log("bedrock: the reader against the converter's LevelDB library");
      const ours = await readerRecords(there.result, ownFacts);
      const library = await libraryRecords(
        options.java,
        chunkerJar,
        join(fixture, 'DumpDb.java'),
        there.result,
        join(workDir, 'leveldb'),
      );
      const librarySet = new Set(library);
      const agree = ours.filter((line) => librarySet.has(line)).length;
      r['there.readerAgreesWithLibrary'] = rate(
        library.length === 0
          ? 0
          : agree === library.length && ours.length === library.length
            ? 1
            : agree / Math.max(library.length, ours.length),
        `${agree} records alike, the reader ${ours.length}, the library ${library.length}`,
      );
      // The game opens the result once more.
      const opened = await openInGame(
        back.result,
        jars.get(own.id) as string,
        exhibits,
        { java: options.java, workDir, echo: options.echo },
        'bedrock-back',
      );
      rates.bedrock = r;
      routeResults.bedrock = {
        there: summaryOf(there),
        back: summaryOf(back),
        positions,
        opened,
        bedrockSide,
      };
    }

    // 2. The own target to the newest older Java, and forward again by the game's upgrade.
    if (wants('older')) {
      const older = ownFacts.formats.olderJava[ownFacts.formats.olderJava.length - 1];
      if (older === undefined) throw new Error('the facts offer no older Java format');
      log(`older: to ${older.name}`);
      const back = await convert(
        'older',
        javaSource,
        { edition: 'java', format: older.format, upgradeWith: null, resultTarget: own },
        context,
        player === null ? {} : { localPlayer: player },
      );
      log(`older: forward to ${own.mcVersion} by the game's upgrade`);
      const forward = await convert(
        'older-forward',
        { dir: back.result, edition: 'java', target: own },
        { edition: 'java', format: null, upgradeWith: own, resultTarget: own },
        context,
      );
      const r: Record<string, Rate> = {};
      for (const [name, value] of Object.entries(
        commonRates(back.sourceCounts, back.resultCounts, ownFacts, {
          biomes: true,
          blockEntities: true,
        }),
      )) {
        r[`back.${name}`] = value;
      }
      for (const [name, value] of Object.entries(
        commonRates(forward.sourceCounts, forward.resultCounts, ownFacts, {
          biomes: true,
          blockEntities: true,
        }),
      )) {
        r[`forward.${name}`] = value;
      }
      const opened = await openInGame(
        forward.result,
        jars.get(own.id) as string,
        exhibits,
        { java: options.java, workDir, echo: options.echo },
        'older-forward',
      );
      Object.assign(
        r,
        prefixed(
          'forward.',
          javaSideRates(ownSide, await javaSide(forward.result, exhibits.comparator.at)),
        ),
      );
      r['forward.dataPackEnabled'] = rate(opened.dataPackListed ? 1 : 0, opened.datapacksEnabled);
      r['forward.dataPackFunctionRan'] = rate(opened.functionRan ? 1 : 0);
      rates.older = r;
      routeResults.older = {
        format: older.format,
        levels: {
          older: await levelFacts(back.result),
          forward: await levelFacts(forward.result),
        },
        back: summaryOf(back),
        forward: summaryOf(forward),
        opened,
      };
    }

    // 3. The newer target to the own target's Java (pruned, mapped).
    if (wants('newer') && newer !== undefined && newerWorld !== null) {
      log(`newer: ${newer.id} to ${own.id}`);
      const back = await convert(
        'newer',
        { dir: newerWorld.dir, edition: 'java', target: newer },
        {
          edition: 'java',
          format: ownFacts.formats.java.format,
          upgradeWith: null,
          resultTarget: own,
        },
        context,
        newerWorld.truth.player.uuid === null ? {} : { localPlayer: newerWorld.truth.player.uuid },
      );
      const r: Record<string, Rate> = {};
      for (const [name, value] of Object.entries(
        commonRates(back.sourceCounts, back.resultCounts, ownFacts, {
          biomes: true,
          blockEntities: true,
        }),
      )) {
        r[name] = value;
      }
      // Every block the format lacks became its stand-in, and none is left under its own name.
      const resultBlocks = sumTallies(back.resultCounts, (d) => d.blocks);
      const left = newerWorld.truth.newerBlocks.filter((block) => (resultBlocks[block] ?? 0) > 0);
      const rows =
        back.mapping?.blocks?.filter((row) => newerWorld?.truth.newerBlocks.includes(row.from)) ??
        [];
      r.standInRows = rate(
        rows.length,
        `${rows.length} rows for ${newerWorld.truth.newerBlocks.length} blocks placed`,
      );
      r.newerBlocksLeft = rate(left.length, left.join(' ') || 'none');
      // The other names, beside the blocks the format lacks and the stand-ins they became.
      const standIns = new Set(rows.map((row) => row.to));
      const placed = new Set(newerWorld.truth.newerBlocks);
      const sourceBlocks = sumTallies(back.sourceCounts, (d) => d.blocks);
      const others = sameCountRate(
        sourceBlocks,
        resultBlocks,
        Object.keys(sourceBlocks).filter((name) => placed.has(name) || standIns.has(name)),
      );
      r.blockNamesBesideStandIns = rate(
        others.value,
        others.of,
        others.differ.join('; ') || undefined,
      );
      Object.assign(
        r,
        javaSideRates(
          await javaSide(newerWorld.dir, exhibits.comparator.at),
          await javaSide(back.result, exhibits.comparator.at),
        ),
      );
      rates.newer = r;
      routeResults.newer = { back: summaryOf(back) };
    }

    // 4. The Bedrock result to the newer target (the converter, then the game's upgrade).
    if (wants('from-bedrock') && newer !== undefined && bedrockWorld !== null) {
      log(`from-bedrock: to ${newer.id}`);
      const to = await convert(
        'from-bedrock',
        { dir: bedrockWorld, edition: 'bedrock', target: own },
        {
          edition: 'java',
          format: newer.facts.formats.java.format,
          upgradeWith: newer,
          resultTarget: newer,
        },
        context,
      );
      // Held against the Java world the Bedrock one was made from: Java, Bedrock, the newer Java.
      const original = (bedrockThere as Converted).sourceCounts;
      const r: Record<string, Rate> = {
        // The newer game re-makes the biomes of a chunk it upgrades when it first opens it
        // (`retrogen`), so the upgraded copy holds none to count yet.
        ...commonRates(original, to.resultCounts, newer.facts, {
          biomes: false,
          blockEntities: true,
        }),
        ...javaSideRates(ownSide, await javaSide(to.result, exhibits.comparator.at)),
      };
      rates['from-bedrock'] = r;
      routeResults['from-bedrock'] = { to: summaryOf(to) };
    }

    // 5. A world with a foreign namespace's blocks and items, to Bedrock in two runs.
    if (wants('foreign')) {
      log('foreign: to Bedrock in two runs');
      let renamed = { palette: 0, items: 0 };
      const projectBlocks = Object.entries(exhibits.foreign.looks).map(([id, look]) => ({
        id,
        look,
      }));
      const there = await convert(
        'foreign',
        javaSource,
        {
          edition: 'bedrock',
          format: ownFacts.formats.bedrock.format,
          upgradeWith: null,
          resultTarget: own,
        },
        context,
        {
          ...(player === null ? {} : { localPlayer: player }),
          projectBlocks,
          before: async (copy) => {
            renamed = await writeForeignBlocks(copy, exhibits.foreign);
          },
        },
      );
      const r: Record<string, Rate> = {};
      r.runs = rate(there.runs.filter((run) => run.what === 'converter').length);
      const from = sumTallies(there.sourceCounts, (d) => d.blocks);
      const to = sumTallies(there.resultCounts, (d) => d.blocks);
      const foreignLeft = Object.keys(to).filter((name) =>
        name.startsWith(`${exhibits.foreign.namespace}:`),
      );
      r.foreignNamesLeft = rate(foreignLeft.length, foreignLeft.join(' ') || 'none');
      const [looked, lookedTo] = Object.entries(exhibits.foreign.looks)[0] ?? ['', ''];
      const fromOwn = sumTallies(there.sourceCounts, () => ({}));
      void fromOwn;
      const lookedGain = (to[lookedTo] ?? 0) - (from[lookedTo] ?? 0);
      r.projectBlockToItsLook = rate(
        (from[looked] ?? 0) === 0 ? 0 : lookedGain / (from[looked] as number),
        `${lookedGain} more ${lookedTo} for ${from[looked] ?? 0} ${looked}`,
      );
      const unknown = Object.keys(exhibits.foreign.blocks)
        .map((block) => exhibits.foreign.blocks[block] as string)
        .filter((id) => exhibits.foreign.looks[id] === undefined);
      const unknownCount = unknown.reduce((sum, id) => sum + (from[id] ?? 0), 0);
      const standIn = ownFacts.standIns.unknownBlock;
      const standInGain = (to[standIn] ?? 0) - (from[standIn] ?? 0);
      r.unknownBlocksToStandIn = rate(
        unknownCount === 0 ? 0 : standInGain / unknownCount,
        `${standInGain} more ${standIn} for ${unknownCount} blocks of a mod MSM does not know`,
      );
      rates.foreign = r;
      routeResults.foreign = { renamed, there: summaryOf(there) };
    }

    // The per-state rates: the every-state world of tools/measure-bedrock-blocks, measured again.
    if (options.everyState) {
      log('every state: the every-state world through the converter and back');
      const blocks = (await readVendoredJson(ownBundle, 'mcmetaBlocks', readUrl)) as BlockList;
      const registries = (await readVendoredJson(ownBundle, 'mcmetaRegistries', readUrl)) as Record<
        string,
        string[]
      >;
      const t0 = Date.now();
      const measured = await measure(
        {
          id: own.id,
          packFormat: ownBundle.target.packFormats.data,
          functionFolder: ownBundle.target.folders.data.function,
          blocks,
          biomes: (registries['worldgen/biome'] as string[])
            .map((name) => `minecraft:${name}`)
            .sort(),
          facts: own.facts,
        },
        {
          workDir: join(workDir, 'every-state'),
          serverJar: jars.get(own.id) as string,
          chunkerJar,
          java: options.java,
          keep: options.keep,
          echo: options.echo,
          log: (message) => log(`every state: ${message}`),
        },
      );
      const summary: Summary = summarise(measured);
      rates['every-state'] = {
        statesBackIdentical: rate(
          summary.backSameShare,
          `${summary.backSame} of ${summary.javaStates} states`,
        ),
        blocksWithEveryStateBack: rate(
          summary.blocksWithEveryStateBack,
          `of ${summary.javaBlocks} blocks`,
        ),
        biomesSameAfterTheWayBack: rate(
          summary.biomes.sameAfterTheWayBack,
          `of ${summary.biomes.pairs + summary.biomes.withoutBedrockBiome.split(' ').filter(Boolean).length} biomes`,
        ),
        statesToBedrock: rate(
          summary.javaStates,
          `${summary.bedrockStates} Bedrock states of ${summary.bedrockBlocks} blocks`,
        ),
      };
      routeResults['every-state'] = { seconds: (Date.now() - t0) / 1000, summary };
    }
  } finally {
    if (!options.keep) await rm(workDir, { recursive: true, force: true });
  }

  const below = belowFloors(rates, floors);
  results.rates = rates;
  results.below = below;
  results.problems = problems;
  results.seconds = (Date.now() - started) / 1000;
  results.machine = {
    memoryMb: Math.round(totalmem() / 1048576),
    cpus: availableParallelism(),
    node: process.version,
    java: await javaVersion(options.java),
    converterJava: await javaVersion(context.converterJava),
  };
  for (const [route, measured] of Object.entries(rates)) {
    for (const [name, value] of Object.entries(measured)) {
      log(
        `${route} ${name}: ${formatRate(value.value)}${value.of === undefined ? '' : ` (${value.of})`}${value.note === undefined ? '' : ` [${value.note}]`}`,
      );
    }
  }
  if (options.results !== undefined) {
    await mkdir(dirname(options.results), { recursive: true });
    await writeFile(options.results, `${JSON.stringify(results, null, 2)}\n`);
  }
  if (options.write) {
    await writeFile(
      join(fixture, 'measured.json'),
      `${JSON.stringify(sortedRates(rates), null, 2)}\n`,
    );
    log('wrote fixtures/world-converter-parity/measured.json');
  }
  for (const problem of problems) log(`PROBLEM ${problem}`);
  for (const line of below) log(`BELOW THE FLOOR ${line}`);
  const ok = below.length === 0 && problems.length === 0;
  log(`${ok ? 'PASS' : 'FAIL'} in ${((Date.now() - started) / 1000).toFixed(0)} s`);
  return ok ? 0 : 1;
}

/** The rates with values only (no notes that change from run to run), sorted. */
export function sortedRates(
  rates: Rates,
): Record<string, Record<string, { value: number; of?: string }>> {
  const out: Record<string, Record<string, { value: number; of?: string }>> = {};
  for (const route of Object.keys(rates).sort()) {
    const measured = rates[route] as Record<string, Rate>;
    out[route] = {};
    for (const name of Object.keys(measured).sort()) {
      const { value, of } = measured[name] as Rate;
      (out[route] as Record<string, { value: number; of?: string }>)[name] = {
        value: Math.round(value * 1e6) / 1e6,
        ...(of === undefined ? {} : { of }),
      };
    }
  }
  return out;
}

function summaryOf(converted: Converted): Record<string, unknown> {
  return {
    worldBytes: converted.worldBytes,
    runs: converted.runs,
    // The entities and block entities by dimension on both sides, for reading a rate's cause.
    entities: Object.fromEntries(
      converted.sourceCounts.dimensions.map((d) => [
        d.dimension,
        {
          source: d.entities,
          result: dimensionOf(converted.resultCounts, d.dimension)?.entities ?? {},
        },
      ]),
    ),
    blockEntities: Object.fromEntries(
      converted.sourceCounts.dimensions.map((d) => [
        d.dimension,
        {
          source: d.blockEntities,
          result: dimensionOf(converted.resultCounts, d.dimension)?.blockEntities ?? {},
        },
      ]),
    ),
    countSeconds: converted.countSeconds,
    mapping: converted.mapping,
    report: {
      sameBlock: converted.report.sameBlock.length,
      becameAnother: converted.report.becameAnother,
      leftOut: converted.report.leftOut,
    },
  };
}
