/**
 * Headless NeoForge server check for a content jar (ADR 0159 D4; B1411), the NeoForge
 * counterpart of `tools/run-fabric-server`.
 *
 * Run with `node tools/run-neoforge-server/index.ts --jar <content jar> --facts
 * <neoforge-facts.json>` or `--target <target id>` (Node >= 22.18 strips types). Only erasable
 * TypeScript syntax and `node:` imports (and the Fabric tool's shared helpers) are allowed here.
 *
 * 1. Downloads NeoForge's installer from the facts' URL into a cache folder and refuses it unless
 *    its SHA-256 equals the facts' (a cached copy is checked again before use).
 * 2. Runs `java -jar <installer> --install-server <run folder>` once a NeoForge version and run
 *    folder (a marker file records a finished install; 7 to 12 s), which writes the server's
 *    libraries and `libraries/net/neoforged/neoforge/<version>/unix_args.txt` (`win_args.txt` on
 *    Windows).
 * 3. Prepares the run folder: `eula.txt`, an offline `server.properties` on a free port, a fresh
 *    `mods/` with the content jar and any `--extra` jars, each `--datapack` in `world/datapacks/`,
 *    and no world, logs or config from an earlier run.
 * 4. Starts `java -Xmx2G @libraries/.../unix_args.txt nogui`, waits for `Done (`, sends `stop` and
 *    waits for the exit. A NeoForge server whose mods fail to load logs "Failed to start FML" and
 *    never exits (ADR 0159, S6): that line stops the server at once, and so does a start that
 *    has not reached `Done (` within `--start-timeout` (default 300 s); either fails the run with
 *    the log's tail. `--timeout` (default 900 s) bounds the whole run.
 * 5. Passes on the same log rules as `run-fabric-server` (`analyseLog`: the runtime's
 *    registration line with no error, the expected counts, no other `[msm_runtime]` warning or
 *    error, no GeckoLib error, no load failure, no MSM stack frame), plus no "Failed to start FML"
 *    or mod loading error, and a stack frame in NeoForge's module form (`at <layer>/<module>/...`)
 *    counted as one.
 *
 * GameTests (`--gametest <jar>`): NeoForge's GameTest server (`net.neoforged.fml.startup.
 * GameTestServer`, the main class put in place of `net.neoforged.fml.startup.Server` in a copy
 * of the arguments file, with `-Dneoforge.enableGameTest=true`) runs Minecraft's GameTest main
 * with `--report <file>` (JUnit-like XML, the form `run-fabric-server` reads), `--tests
 * <selector>` for `--gametest-filter`, `--universe gametestserver` and `--packs` for the data
 * packs. It exits with the number of failed required tests and is checked as the Fabric tool
 * checks one (`checkGameTests`).
 *
 * The facts file is JSON: `minecraft`, `java` (the target's Java release), `neoforge` (the
 * target's NeoForge facts, of which `version` and `installer.url` and `installer.sha256` are
 * read) and the optional `expectBlocks`, `expectItems`, `expectEntities` and `expectScripts`.
 * `--target <id>` reads the NeoForge facts from `packages/targets/<id>/src/neoforge-facts.ts`
 * instead (a target without that file has no NeoForge build), so no version is written here.
 *
 * Downloads are untrusted data: written to disk, checked by SHA-256 and run only as the NeoForge
 * installer and server they claim to be, in a folder of their own.
 */
import { type ChildProcess, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createWriteStream, existsSync } from 'node:fs';
import { cp, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  type Analysis,
  analyseLog,
  checkGameTests,
  describeError,
  type FetchDeps,
  fetchRetrying,
  freePort,
  missingLines,
  serverProperties,
} from '../run-fabric-server/index.ts';

/** The part of a target's NeoForge facts (`NeoForgeFacts`, plugin API 1.55.0) the tool reads. */
export interface NeoForgeServerFacts {
  /** The pinned NeoForge build, such as `99.0.1-beta`. */
  version: string;
  installer: {
    url: string;
    /** SHA-256 as 64 lower-case hex characters. */
    sha256: string;
  };
}

/** The facts file written next to a NeoForge content jar. */
export interface FactsFile {
  minecraft?: string;
  /** The Java release the game needs (the target's `java`), which picks the java to run. */
  java?: number;
  neoforge?: NeoForgeServerFacts;
  expectBlocks?: number;
  expectItems?: number;
  expectEntities?: number;
  expectScripts?: number;
}

/** Everything a run needs. */
export interface Options {
  jar: string;
  extra: string[];
  /** Data packs (zip files or folders) for the world. */
  datapacks: string[];
  minecraft: string;
  neoforge: NeoForgeServerFacts;
  expectBlocks: number | undefined;
  expectItems: number | undefined;
  expectEntities: number | undefined;
  expectScripts: number | undefined;
  /** A GameTest mod jar: run NeoForge's GameTest server instead of a plain start. */
  gametest: string | undefined;
  /** Only the GameTests matching this selector run (`--tests`). */
  gametestFilter: string | undefined;
  /** Where the GameTest report goes (default `<work>/gametest-report.xml`). */
  report: string | undefined;
  /** No `msm_runtime` in the run: skip the registration checks. */
  noRuntime: boolean;
  runs: number;
  expectLines: string[];
  allowLines: string[];
  forbidLines: string[];
  /** Extra JVM arguments, before the arguments file. */
  jvmArgs: string[];
  allowWarnings: boolean;
  workDir: string;
  cacheDir: string;
  java: string;
  /** The whole run's limit, in seconds. */
  timeoutSeconds: number;
  /** The limit from the server's start to `Done (`, in seconds (plain starts). */
  startTimeoutSeconds: number;
  /** The installer's limit, in seconds. */
  installTimeoutSeconds: number;
  memory: string;
}

export const USAGE = `Usage: node tools/run-neoforge-server/index.ts --jar <content jar> [options]

  --facts <file>        neoforge-facts.json (minecraft, java, neoforge, expectBlocks,
                        expectItems, expectEntities, expectScripts)
  --target <id>         read the NeoForge facts from packages/targets/<id> instead (such as
                        mc-26.4); the facts file's neoforge wins when both are given
  --minecraft <ver>     game version, for the log (default: the facts file's, else the
                        target id without mc-)
  --extra <jar>         another jar for mods/ (repeatable)
  --datapack <path>     a data pack zip or folder for the world (repeatable)
  --expect-blocks <n>   blocks the runtime must report
  --expect-items <n>    items the runtime must report
  --expect-entities <n> entity types the runtime must report
  --expect-scripts <n>  script files the runtime must report loading, with 0 errors
  --gametest <jar>      run the GameTests of this mod jar on NeoForge's GameTest server
  --gametest-filter <selector>
                        run only the GameTests matching this selector (* and ? wildcards)
  --report <file>       GameTest report file (default: <work>/gametest-report.xml)
  --runs <n>            start the server n times on the same world (default: 1)
  --expect-line <text>  a log line must end with this text in every run (repeatable);
                        {run} is replaced by the run's number
  --allow-line <text>   a [msm_runtime] warning containing this text passes (repeatable)
  --forbid-line <text>  any log line containing this text fails the run (repeatable)
  --jvm-arg <arg>       an extra JVM argument (repeatable), such as -Dsome.property=true
  --no-runtime          the jar has no msm_runtime: skip the registration checks
  --allow-warnings      pass with runtime and GeckoLib warnings
  --work <dir>          run folder (default: <tmp>/msm-neoforge-server); NeoForge is installed
                        into it once a version
  --cache <dir>         installer cache (default: ~/.cache/msm-neoforge-server)
  --java <path>         java executable (default: the facts file's or --target's java release from
                        $JAVA_HOME_<release>_X64 or $JAVA_HOME_<release> when set; else
                        $JAVA_HOME/bin/java, else java)
  --timeout <seconds>   whole-run limit (default: 900)
  --start-timeout <seconds>
                        limit from start to "Done (" (default: 300)
  --install-timeout <seconds>
                        limit for NeoForge's installer (default: 300)
  --memory <size>       -Xmx value (default: 2G)`;

function integer(name: string, value: string | undefined): number {
  const parsed = Number(value);
  if (value === undefined || !Number.isInteger(parsed) || parsed < 0) {
    throw new Error(`${name} needs a whole number, got ${String(value)}`);
  }
  return parsed;
}

const SHA256 = /^[0-9a-f]{64}$/;

/** Checks the NeoForge facts the tool reads, naming the first thing missing. */
export function checkNeoForgeFacts(facts: unknown, source: string): NeoForgeServerFacts {
  const record = facts as Partial<NeoForgeServerFacts> | undefined;
  if (typeof record?.version !== 'string' || record.version === '') {
    throw new Error(`${source} names no NeoForge version`);
  }
  const installer = record.installer;
  if (typeof installer?.url !== 'string' || !installer.url.startsWith('https://')) {
    throw new Error(`${source} names no https:// NeoForge installer URL`);
  }
  if (typeof installer.sha256 !== 'string' || !SHA256.test(installer.sha256)) {
    throw new Error(`${source} names no SHA-256 (64 lower-case hex characters) for the installer`);
  }
  return {
    version: record.version,
    installer: { url: installer.url, sha256: installer.sha256 },
  };
}

/**
 * Reads the command line. The NeoForge facts come from the facts file, else from `--target`
 * (passed in as `targetFacts` by {@link main}).
 *
 * @param argv - Arguments after the script path.
 * @param facts - The parsed facts file, when `--facts` was given.
 * @param env - The environment (`JAVA_HOME`, and `JAVA_HOME_<release>_X64` or `JAVA_HOME_<release>`).
 * @param targetFacts - The NeoForge facts of `--target`, when given.
 * @param targetJava - The Java release of `--target` (its `java`), when given; the facts file's wins.
 */
export function parseArgs(
  argv: readonly string[],
  facts: FactsFile = {},
  env: Record<string, string | undefined> = {},
  targetFacts?: unknown,
  targetJava?: number,
): Options {
  const flags = new Map<string, string>();
  const lists = {
    extra: [] as string[],
    datapack: [] as string[],
    'expect-line': [] as string[],
    'allow-line': [] as string[],
    'forbid-line': [] as string[],
    'jvm-arg': [] as string[],
  };
  let allowWarnings = false;
  let noRuntime = false;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i] as string;
    if (arg === '--allow-warnings') {
      allowWarnings = true;
      continue;
    }
    if (arg === '--no-runtime') {
      noRuntime = true;
      continue;
    }
    if (!arg.startsWith('--')) throw new Error(`Unexpected argument ${arg}\n\n${USAGE}`);
    const value = argv[i + 1];
    // A JVM argument starts with "-", so --jvm-arg takes whatever follows it.
    if (value === undefined || (value.startsWith('--') && arg !== '--jvm-arg')) {
      throw new Error(`${arg} needs a value`);
    }
    i++;
    const name = arg.slice(2);
    if (name in lists) lists[name as keyof typeof lists].push(value);
    else flags.set(name, value);
  }
  const known = new Set([
    'jar',
    'facts',
    'target',
    'minecraft',
    'expect-blocks',
    'expect-items',
    'expect-entities',
    'expect-scripts',
    'gametest',
    'gametest-filter',
    'report',
    'work',
    'cache',
    'java',
    'timeout',
    'start-timeout',
    'install-timeout',
    'memory',
    'runs',
  ]);
  for (const name of flags.keys()) {
    if (!known.has(name)) throw new Error(`Unknown option --${name}\n\n${USAGE}`);
  }
  const jar = flags.get('jar');
  if (jar === undefined) throw new Error(`--jar is required\n\n${USAGE}`);
  if (flags.has('report') && !flags.has('gametest')) throw new Error('--report needs --gametest');
  if (flags.has('gametest-filter') && !flags.has('gametest')) {
    throw new Error('--gametest-filter needs --gametest');
  }
  const runs = flags.has('runs') ? integer('--runs', flags.get('runs')) : 1;
  if (runs < 1) throw new Error('--runs needs 1 or more');
  if (runs > 1 && flags.has('gametest')) {
    throw new Error('--runs needs a plain start: a GameTest server makes its own world');
  }
  const target = flags.get('target');
  let neoforge: NeoForgeServerFacts;
  if (facts.neoforge !== undefined) {
    neoforge = checkNeoForgeFacts(facts.neoforge, 'The --facts file');
  } else if (targetFacts !== undefined) {
    neoforge = checkNeoForgeFacts(targetFacts, `The NeoForge facts of ${String(target)}`);
  } else {
    throw new Error('--facts with a neoforge entry, or --target, is required');
  }
  const minecraft =
    flags.get('minecraft') ??
    facts.minecraft ??
    (target === undefined ? undefined : target.replace(/^mc-/, ''));
  if (minecraft === undefined || minecraft === '') {
    throw new Error('--minecraft is required (or give it in the --facts file, or --target)');
  }
  const blocks = flags.get('expect-blocks');
  const items = flags.get('expect-items');
  const entities = flags.get('expect-entities');
  const scripts = flags.get('expect-scripts');
  // The game's own Java when the facts name one and it is installed beside the default, as
  // run-fabric-server picks it (an older version's server runs on Java 21, B1417): the facts
  // file's, else `--target`'s.
  const release = facts.java ?? targetJava;
  const releaseHome =
    release === undefined
      ? undefined
      : [env[`JAVA_HOME_${release}_X64`], env[`JAVA_HOME_${release}`]].find(
          (home) => home !== undefined && home !== '',
        );
  const javaHome = releaseHome ?? env.JAVA_HOME;
  return {
    jar,
    extra: lists.extra,
    datapacks: lists.datapack,
    minecraft,
    neoforge,
    expectBlocks: blocks === undefined ? facts.expectBlocks : integer('--expect-blocks', blocks),
    expectItems: items === undefined ? facts.expectItems : integer('--expect-items', items),
    expectEntities:
      entities === undefined ? facts.expectEntities : integer('--expect-entities', entities),
    expectScripts:
      scripts === undefined ? facts.expectScripts : integer('--expect-scripts', scripts),
    gametest: flags.get('gametest'),
    gametestFilter: flags.get('gametest-filter'),
    report: flags.get('report'),
    noRuntime,
    runs,
    expectLines: lists['expect-line'],
    allowLines: lists['allow-line'],
    forbidLines: lists['forbid-line'],
    jvmArgs: lists['jvm-arg'],
    allowWarnings,
    workDir: flags.get('work') ?? join(tmpdir(), 'msm-neoforge-server'),
    cacheDir: flags.get('cache') ?? join(homedir(), '.cache', 'msm-neoforge-server'),
    java:
      flags.get('java') ??
      (javaHome === undefined || javaHome === '' ? 'java' : join(javaHome, 'bin', 'java')),
    timeoutSeconds: flags.has('timeout') ? integer('--timeout', flags.get('timeout')) : 900,
    startTimeoutSeconds: flags.has('start-timeout')
      ? integer('--start-timeout', flags.get('start-timeout'))
      : 300,
    installTimeoutSeconds: flags.has('install-timeout')
      ? integer('--install-timeout', flags.get('install-timeout'))
      : 300,
    memory: flags.get('memory') ?? '2G',
  };
}

/** The NeoForge facts module of a built-in target, `packages/targets/<id>/src/neoforge-facts.ts`. */
export function targetFactsPath(repoRoot: string, targetId: string): string {
  if (!/^mc-[0-9][0-9A-Za-z.]*$/.test(targetId)) {
    throw new Error(`--target needs a target id such as mc-26.4, got ${targetId}`);
  }
  return join(repoRoot, 'packages', 'targets', targetId, 'src', 'neoforge-facts.ts');
}

/**
 * Loads a built-in target's NeoForge facts from its `neoforge-facts.ts` (type-only imports, so
 * Node runs it as it is). A target without the file has no NeoForge build.
 */
export async function loadTargetFacts(repoRoot: string, targetId: string): Promise<unknown> {
  const path = targetFactsPath(repoRoot, targetId);
  if (!existsSync(path)) {
    throw new Error(`${targetId} has no NeoForge facts: NeoForge has no build for it yet`);
  }
  const module = (await import(pathToFileURL(path).href)) as { neoforgeFacts?: unknown };
  return module.neoforgeFacts;
}

/**
 * The Java release a built-in target's game runs on (its `java`), read from the target's
 * `src/identity.ts` (an older target, ADR 0158 A2) or else `src/target.ts`, without importing
 * either (they import the workspace's packages); `undefined` when neither names one.
 */
export async function loadTargetJava(
  repoRoot: string,
  targetId: string,
): Promise<number | undefined> {
  if (!/^mc-[0-9A-Za-z.-]+$/.test(targetId)) return undefined;
  const source = join(repoRoot, 'packages', 'targets', targetId, 'src');
  for (const file of ['identity.ts', 'target.ts']) {
    const path = join(source, file);
    if (!existsSync(path)) continue;
    const found = /^ {2}java: (\d+),$/m.exec(await readFile(path, 'utf8'));
    if (found?.[1] !== undefined) return Number(found[1]);
  }
  return undefined;
}

// The installer --------------------------------------------------------------------------------

function log(message: string): void {
  process.stdout.write(`[run-neoforge-server] ${message}\n`);
}

/** SHA-256 of bytes, as lower-case hex. */
export function sha256Hex(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

/** The installer's cache path: its own file name from the URL, so versions never clash. */
export function installerCachePath(cacheDir: string, facts: NeoForgeServerFacts): string {
  const name = decodeURIComponent(new URL(facts.installer.url).pathname.split('/').pop() ?? '');
  if (name === '' || name !== basename(name) || !name.endsWith('.jar')) {
    throw new Error(`The installer URL does not end in a .jar file name: ${facts.installer.url}`);
  }
  return join(cacheDir, name);
}

/**
 * Makes sure the installer is at `path` with the facts' SHA-256: a cached file is checked and
 * downloaded again when it differs; a download whose SHA-256 differs is deleted and refused.
 */
export async function cachedInstaller(
  facts: NeoForgeServerFacts,
  path: string,
  deps: FetchDeps = {},
): Promise<void> {
  const expected = facts.installer.sha256;
  if (existsSync(path) && sha256Hex(await readFile(path)) === expected) {
    log(`cached ${basename(path)}`);
    return;
  }
  log(`downloading ${facts.installer.url}`);
  const bytes = new Uint8Array(
    await fetchRetrying(facts.installer.url, (response) => response.arrayBuffer(), deps),
  );
  const actual = sha256Hex(bytes);
  if (actual !== expected) {
    await rm(path, { force: true });
    throw new Error(
      `${facts.installer.url}: SHA-256 ${actual} does not match the facts' ${expected}; the installer was not kept`,
    );
  }
  await mkdir(dirname(path), { recursive: true });
  const temporary = `${path}.part`;
  await writeFile(temporary, bytes);
  await rename(temporary, path);
}

/** The arguments file NeoForge's installer writes for a version (`unix_args.txt` or `win_args.txt`). */
export function argsFilePath(
  version: string,
  platform: NodeJS.Platform = process.platform,
): string {
  const name = platform === 'win32' ? 'win_args.txt' : 'unix_args.txt';
  return join('libraries', 'net', 'neoforged', 'neoforge', version, name);
}

/** The marker of a finished install of a version in a run folder. */
export function installMarkerName(version: string): string {
  return `.msm-neoforge-installed-${version}`;
}

/** The installer's command line after `java`. */
export function installArguments(installer: string, runDir: string): string[] {
  return ['-jar', installer, '--install-server', runDir];
}

// The server's command line --------------------------------------------------------------------

/** NeoForge's dedicated server main class, as the installer's arguments file names it. */
export const SERVER_MAIN = 'net.neoforged.fml.startup.Server';
/** NeoForge's GameTest server main class, which runs Minecraft's GameTest main. */
export const GAMETEST_MAIN = 'net.neoforged.fml.startup.GameTestServer';
/** Where a GameTest run's arguments file goes in the run folder. */
export const GAMETEST_ARGS_FILE = 'msm-gametest-args.txt';
/** Where a GameTest run's data packs go (`--packs`). */
export const GAMETEST_PACKS_DIR = 'msm-gametest-packs';
/** Minecraft's GameTest world folder (`--universe`), replaced on every run. */
export const GAMETEST_UNIVERSE = 'gametestserver';

/**
 * The arguments file of a GameTest run: the installer's with the dedicated server's main class
 * (a line of its own) put in place by NeoForge's GameTest server.
 *
 * @throws When the file names no dedicated server main class.
 */
export function gametestArgsFile(serverArgs: string): string {
  const lines = serverArgs.split(/(\r?\n)/);
  let found = false;
  const changed = lines.map((line) => {
    if (line.trim() !== SERVER_MAIN) return line;
    found = true;
    return line.replace(SERVER_MAIN, GAMETEST_MAIN);
  });
  if (!found) {
    throw new Error(`NeoForge's arguments file names no ${SERVER_MAIN} line to run GameTests with`);
  }
  return changed.join('');
}

/** What a GameTest run passes to Minecraft's GameTest main. */
export interface GameTestArguments {
  report: string;
  filter: string | undefined;
  packs: string;
}

/**
 * The server's command line after `java`: `-Xmx`, the extra JVM arguments, `-Dneoforge.enableGameTest=true`
 * in a GameTest run, the arguments file (`@<file>`), then `nogui` for a plain start or the
 * GameTest main's own options.
 */
export function serverArguments(
  memory: string,
  argsFile: string,
  jvmArgs: readonly string[] = [],
  gametest?: GameTestArguments,
): string[] {
  if (gametest === undefined) return [`-Xmx${memory}`, ...jvmArgs, `@${argsFile}`, 'nogui'];
  return [
    `-Xmx${memory}`,
    ...jvmArgs,
    '-Dneoforge.enableGameTest=true',
    `@${argsFile}`,
    '--report',
    gametest.report,
    ...(gametest.filter === undefined ? [] : ['--tests', gametest.filter]),
    '--universe',
    GAMETEST_UNIVERSE,
    '--packs',
    gametest.packs,
  ];
}

/** Where a GameTest run writes its report. */
export function reportPath(options: Pick<Options, 'report' | 'workDir'>): string {
  return resolve(options.report ?? join(options.workDir, 'gametest-report.xml'));
}

/** The output file of a run: the first keeps the usual name, later ones get their number. */
export function runLogName(run: number): string {
  return run === 1 ? 'run-neoforge-server.log' : `run-neoforge-server-run${run}.log`;
}

// Log analysis ---------------------------------------------------------------------------------

/** NeoForge's line when its mods fail to load; the server then never exits (S6). */
export const FML_FAILURE = /Failed to start FML/;
/** NeoForge's mod loading errors (a refused range, a missing dependency, a broken mod file). */
const MOD_LOADING_ERROR = /ModLoadingException|Loading errors encountered/;
/**
 * A stack frame from MSM or GeckoLib code in any of the forms a NeoForge server prints: plain
 * (`at dev.mcsupermods...`) or with a class loader or module before it (`at <layer>/<module>/...`).
 * Frames of the parity GameTest mod (`dev.mcsupermods.parity`) are test failures, left to the
 * report.
 */
const RUNTIME_FRAME =
  /\bat (?:[^\s/]+\/+)*(?:dev\.mcsupermods\.(?!parity\.)|com\.geckolib\.|software\.bernie\.geckolib\.)/;
const DONE = /\bDone \(\d/;
/** The clock time a console line starts with (`[12:00:01] `). */
const LOG_TIME = /^\[[0-9:.]+\] /;
/** A GameTest server has started (or already finished): the end of its start. */
const GAMETEST_STARTED = /Started game test server|GAME TESTS COMPLETE/;
/**
 * NeoForge's mod list lines worth a summary: the loaded mods (`  - msm_runtime (jar(...))`) and
 * the nested jars it found (`FMLLoader/]:  - mods/<jar> > <nested jar>`).
 */
const KEY_LINE = /^\s+- (?:msm_\w+|geckolib|neoforge|minecraft) \(|FMLLoader\/\]:\s+- mods\//;

/**
 * Checks a NeoForge server log: `run-fabric-server`'s rules ({@link analyseLog}), then "Failed to
 * start FML", NeoForge's mod loading errors and MSM stack frames in NeoForge's forms.
 */
export function analyseNeoForgeLog(
  lines: readonly string[],
  expect: Parameters<typeof analyseLog>[1],
): Analysis {
  const analysis = analyseLog(lines, expect);
  const failures = [...analysis.failures];
  const keyLines = [...analysis.keyLines];
  for (const line of lines) {
    if (FML_FAILURE.test(line)) {
      keyLines.push(line);
      failures.push(`NeoForge did not start its mods: ${line.trim()}`);
    } else if (MOD_LOADING_ERROR.test(line) || (/\/ERROR\]/.test(line) && /FMLLoader/.test(line))) {
      keyLines.push(line);
      failures.push(`mod loading error: ${line.trim()}`);
    }
    if (RUNTIME_FRAME.test(line)) failures.push(`exception in msm_runtime: ${line.trim()}`);
    if (KEY_LINE.test(line) && !keyLines.includes(line)) keyLines.push(line);
  }
  const unique = [...new Set(failures)];
  return { ...analysis, failures: unique, keyLines, ok: unique.length === 0 };
}

/** The last `count` lines of a log, for a failure's report. */
export function logTail(lines: readonly string[], count = 40): string[] {
  return lines.slice(Math.max(0, lines.length - count));
}

// Running --------------------------------------------------------------------------------------

/** How a run ended. */
export interface RunResult {
  lines: string[];
  code: number | null;
  /** The whole run's limit passed. */
  timedOut: boolean;
  /** The start did not end within the start limit (`Done (`, or the GameTest server's start). */
  startTimedOut: boolean;
  /** "Failed to start FML" was logged, and the server was stopped for it. */
  fmlFailed: boolean;
  /** A line came {@link Watch.repeatLimit} times in a row, and the server was stopped for it. */
  stuckLine?: string;
}

/** How many times in a row one line is kept in the output before the rest are only counted. */
export const SHOWN_REPEATS = 20;
/**
 * How many times in a row one line may come before the run is taken as stuck. A GameTest server
 * logs its progress bar every 20 game ticks; a test that never ends logs the same bar for ever
 * (found on NeoForge's GameTest server, B1411: about 6,000 lines a second, 400 MB in ten
 * minutes). 10,000 of them is 200,000 game ticks, far past any test's own limit.
 */
export const REPEAT_LIMIT = 10_000;

/** What {@link runProcess} starts and how long it waits (replaced in tests). */
export interface RunProcessDeps {
  spawn?: (command: string, args: string[], cwd: string) => ChildProcess;
  /** Where the output is echoed (default: standard output). */
  echo?: (line: string) => void;
}

/** What {@link runProcess} watches for. */
export interface Watch {
  /** A GameTest run: it stops by itself and never logs `Done (`. */
  gametest: boolean;
  /** NeoForge's installer: no start to wait for, no `stop`. */
  install?: boolean;
  timeoutSeconds: number;
  startTimeoutSeconds: number;
  /** One line this many times in a row stops the run (default {@link REPEAT_LIMIT}). */
  repeatLimit?: number;
  /** The output file (none in tests). */
  logFile?: string;
}

/**
 * Runs one server start: sends `stop` once `Done (` is logged (not in a GameTest run), and kills
 * the process at "Failed to start FML" (NeoForge then never exits), at the start limit before
 * `Done (` (a GameTest server's "Started game test server"), at one line repeated
 * {@link Watch.repeatLimit} times in a row and at the whole run's limit. A line repeated more
 * than {@link SHOWN_REPEATS} times in a row is counted, not kept, so a stuck server cannot fill
 * the disk or the memory.
 */
export async function runProcess(
  command: string,
  args: string[],
  cwd: string,
  watch: Watch,
  deps: RunProcessDeps = {},
): Promise<RunResult> {
  const doSpawn =
    deps.spawn ??
    ((cmd: string, cmdArgs: string[], dir: string) =>
      spawn(cmd, cmdArgs, { cwd: dir, stdio: ['pipe', 'pipe', 'pipe'] }));
  const echo = deps.echo ?? ((line: string) => process.stdout.write(`  | ${line}\n`));
  const lines: string[] = [];
  const output = watch.logFile === undefined ? undefined : createWriteStream(watch.logFile);
  const child = doSpawn(command, args, cwd);
  const result: RunResult = {
    lines,
    code: null,
    timedOut: false,
    startTimedOut: false,
    fmlFailed: false,
  };
  let stopping = false;
  let started = false;
  const kill = (why: string): void => {
    log(`${why}; killing the server`);
    child.kill('SIGKILL');
  };
  const whole = setTimeout(() => {
    result.timedOut = true;
    kill(`timed out after ${watch.timeoutSeconds} s`);
  }, watch.timeoutSeconds * 1000);
  const startMarker = watch.install === true ? undefined : watch.gametest ? GAMETEST_STARTED : DONE;
  const start =
    startMarker === undefined
      ? undefined
      : setTimeout(() => {
          if (started) return;
          result.startTimedOut = true;
          kill(`the start did not end within ${watch.startTimeoutSeconds} s`);
        }, watch.startTimeoutSeconds * 1000);
  const repeatLimit = watch.repeatLimit ?? REPEAT_LIMIT;
  let previous: string | undefined;
  let repeats = 0;
  const keep = (line: string): void => {
    lines.push(line);
    output?.write(`${line}\n`);
    echo(line);
  };
  const flushRepeats = (): void => {
    if (repeats >= SHOWN_REPEATS) {
      keep(`(the line above came ${repeats - SHOWN_REPEATS + 1} more time(s) in a row)`);
    }
    repeats = 0;
  };
  const onLine = (line: string): void => {
    // One line again, whatever its clock time says.
    const unstamped = line.replace(LOG_TIME, '');
    if (unstamped === previous) {
      repeats++;
      if (repeats >= repeatLimit && result.stuckLine === undefined) {
        result.stuckLine = line;
        kill(`the same line came ${repeatLimit} times in a row`);
      }
      if (repeats >= SHOWN_REPEATS) return;
    } else {
      flushRepeats();
      previous = unstamped;
    }
    keep(line);
    if (FML_FAILURE.test(line) && !result.fmlFailed) {
      result.fmlFailed = true;
      kill('NeoForge logged "Failed to start FML" (it never exits by itself)');
      return;
    }
    if (startMarker?.test(line) === true) {
      started = true;
      if (start !== undefined) clearTimeout(start);
    }
    if (DONE.test(line) && !watch.gametest && watch.install !== true) {
      if (!stopping) {
        stopping = true;
        log('sending stop');
        child.stdin?.write('stop\n');
      }
    }
  };
  if (child.stdout !== null) createInterface({ input: child.stdout }).on('line', onLine);
  if (child.stderr !== null) createInterface({ input: child.stderr }).on('line', onLine);
  result.code = await new Promise<number | null>((resolveExit, reject) => {
    child.once('error', reject);
    child.once('close', (exitCode: number | null) => resolveExit(exitCode));
  });
  clearTimeout(whole);
  if (start !== undefined) clearTimeout(start);
  flushRepeats();
  if (output !== undefined) await new Promise<void>((done) => output.end(() => done()));
  return result;
}

/** The failures of a run's ending (limits, FML, exit status), before the log's own. */
export function endingFailures(
  result: RunResult,
  watch: Pick<Watch, 'gametest' | 'timeoutSeconds' | 'startTimeoutSeconds'>,
): string[] {
  const failures: string[] = [];
  if (result.fmlFailed) {
    failures.push('NeoForge logged "Failed to start FML"; the server was stopped');
  } else if (result.stuckLine !== undefined) {
    failures.push(
      `the server logged one line over and over without getting further, and was stopped: ${result.stuckLine.trim()}`,
    );
  } else if (result.startTimedOut) {
    failures.push(
      watch.gametest
        ? `the GameTest server did not start within ${watch.startTimeoutSeconds} s`
        : `the server did not log "Done (" within ${watch.startTimeoutSeconds} s`,
    );
  } else if (result.timedOut) {
    failures.push(`the server did not stop within ${watch.timeoutSeconds} s`);
  } else if (!watch.gametest && result.code !== 0) {
    failures.push(`the server exited with status ${String(result.code)}`);
  }
  return failures;
}

/** Installs NeoForge's server into `runDir` unless this version is already there. */
async function install(options: Options, runDir: string, deps: RunProcessDeps): Promise<void> {
  const facts = options.neoforge;
  const marker = join(runDir, installMarkerName(facts.version));
  if (existsSync(marker) && existsSync(join(runDir, argsFilePath(facts.version)))) {
    log(`NeoForge ${facts.version} is installed in ${runDir}`);
    return;
  }
  const installer = installerCachePath(resolve(options.cacheDir), facts);
  await cachedInstaller(facts, installer);
  const args = installArguments(installer, runDir);
  log(`installing: ${options.java} ${args.join(' ')}`);
  const began = Date.now();
  const result = await runProcess(
    options.java,
    args,
    runDir,
    {
      gametest: false,
      install: true,
      timeoutSeconds: options.installTimeoutSeconds,
      startTimeoutSeconds: options.installTimeoutSeconds,
      logFile: join(runDir, 'neoforge-install.log'),
    },
    deps,
  );
  if (
    result.timedOut ||
    result.stuckLine !== undefined ||
    result.code !== 0 ||
    !existsSync(join(runDir, argsFilePath(facts.version)))
  ) {
    for (const line of logTail(result.lines)) process.stdout.write(`  ${line}\n`);
    throw new Error(
      result.timedOut
        ? `NeoForge's installer did not finish within ${options.installTimeoutSeconds} s`
        : `NeoForge's installer failed (status ${String(result.code)}); its log is in ${join(runDir, 'neoforge-install.log')}`,
    );
  }
  await writeFile(marker, `${new Date().toISOString()}\n`);
  log(`installed NeoForge ${facts.version} in ${((Date.now() - began) / 1000).toFixed(1)} s`);
}

/** Prepares the run folder; returns the arguments file to start with. */
async function prepare(
  options: Options,
  deps: RunProcessDeps,
): Promise<{ runDir: string; argsFile: string }> {
  await mkdir(options.cacheDir, { recursive: true });
  const runDir = resolve(options.workDir);
  await mkdir(runDir, { recursive: true });
  await install(options, runDir, deps);
  const stale = [
    'mods',
    'world',
    'logs',
    'crash-reports',
    'config',
    GAMETEST_UNIVERSE,
    GAMETEST_PACKS_DIR,
  ];
  for (const name of stale) await rm(join(runDir, name), { recursive: true, force: true });
  await mkdir(join(runDir, 'mods'));
  await writeFile(join(runDir, 'eula.txt'), 'eula=true\n');
  await writeFile(join(runDir, 'server.properties'), serverProperties(await freePort()));
  const mods = [resolve(options.jar), ...options.extra.map((jar) => resolve(jar))];
  if (options.gametest !== undefined) mods.push(resolve(options.gametest));
  for (const jar of mods) await cp(jar, join(runDir, 'mods', basename(jar)));
  const gametest = options.gametest !== undefined;
  const packsDir = gametest ? join(runDir, GAMETEST_PACKS_DIR) : join(runDir, 'world', 'datapacks');
  if (options.datapacks.length > 0 || gametest) await mkdir(packsDir, { recursive: true });
  for (const pack of options.datapacks) {
    await cp(resolve(pack), join(packsDir, basename(pack)), { recursive: true });
  }
  let argsFile = argsFilePath(options.neoforge.version);
  if (gametest) {
    await mkdir(dirname(reportPath(options)), { recursive: true });
    await rm(reportPath(options), { force: true });
    const serverArgs = await readFile(join(runDir, argsFile), 'utf8');
    await writeFile(join(runDir, GAMETEST_ARGS_FILE), gametestArgsFile(serverArgs));
    argsFile = GAMETEST_ARGS_FILE;
  }
  return { runDir, argsFile };
}

/**
 * Runs the whole check.
 *
 * @returns The analysis, with a failure added for a limit passed, "Failed to start FML" or a
 *   non-zero exit, and the log's tail kept in `tail` when it failed.
 */
export async function runCheck(
  options: Options,
  deps: RunProcessDeps = {},
): Promise<Analysis & { tail: string[] }> {
  if (!existsSync(options.jar)) throw new Error(`No content jar at ${options.jar}`);
  if (options.gametest !== undefined && !existsSync(options.gametest)) {
    throw new Error(`No GameTest jar at ${options.gametest}`);
  }
  for (const pack of options.datapacks) {
    if (!existsSync(pack)) throw new Error(`No data pack at ${pack}`);
  }
  const { runDir, argsFile } = await prepare(options, deps);
  const gametest = options.gametest !== undefined;
  const watch = {
    gametest,
    timeoutSeconds: options.timeoutSeconds,
    startTimeoutSeconds: options.startTimeoutSeconds,
  };
  let combined: Analysis | undefined;
  let tail: string[] = [];
  for (let run = 1; run <= options.runs; run++) {
    if (options.runs > 1) log(`run ${run} of ${options.runs} (the world is kept between runs)`);
    const args = serverArguments(
      options.memory,
      argsFile,
      options.jvmArgs,
      gametest
        ? {
            report: reportPath(options),
            filter: options.gametestFilter,
            packs: join(runDir, GAMETEST_PACKS_DIR),
          }
        : undefined,
    );
    log(`starting ${options.java} ${args.join(' ')} in ${runDir}`);
    const began = Date.now();
    const result = await runProcess(
      options.java,
      args,
      runDir,
      { ...watch, logFile: join(runDir, runLogName(run)) },
      deps,
    );
    log(
      `the server ran ${((Date.now() - began) / 1000).toFixed(1)} s (exit ${String(result.code)})`,
    );
    const analysis = analyseNeoForgeLog(result.lines, { ...options, gametest });
    const failures = [...endingFailures(result, watch), ...analysis.failures];
    if (gametest && !result.timedOut && !result.fmlFailed && result.stuckLine === undefined) {
      const path = reportPath(options);
      const report = existsSync(path) ? await readFile(path, 'utf8') : undefined;
      const outcome = checkGameTests(report, result.code);
      analysis.gametests = outcome.tests;
      failures.push(...outcome.failures);
    }
    for (const text of missingLines(result.lines, options.expectLines, run)) {
      failures.push(`no log line ends with "${text}"`);
    }
    if (failures.length > 0 && tail.length === 0) tail = logTail(result.lines);
    analysis.failures =
      options.runs > 1 ? failures.map((failure) => `run ${run}: ${failure}`) : failures;
    if (options.runs > 1) analysis.keyLines = [`(run ${run})`, ...analysis.keyLines];
    combined =
      combined === undefined
        ? analysis
        : {
            ...analysis,
            failures: [...combined.failures, ...analysis.failures],
            keyLines: [...combined.keyLines, ...analysis.keyLines],
          };
  }
  const result = combined as Analysis;
  result.ok = result.failures.length === 0;
  return { ...result, tail };
}

/** The repository root, two folders above this file. */
const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

async function main(): Promise<number> {
  const argv = process.argv.slice(2);
  if (argv.includes('--help') || argv.includes('-h')) {
    process.stdout.write(`${USAGE}\n`);
    return 0;
  }
  const flagValue = (flag: string): string | undefined => {
    const index = argv.indexOf(flag);
    return index < 0 ? undefined : argv[index + 1];
  };
  const factsPath = flagValue('--facts');
  const facts =
    factsPath === undefined ? {} : (JSON.parse(await readFile(factsPath, 'utf8')) as FactsFile);
  const target = flagValue('--target');
  const targetFacts =
    target === undefined || facts.neoforge !== undefined
      ? undefined
      : await loadTargetFacts(REPO_ROOT, target);
  const targetJava =
    target === undefined || facts.java !== undefined
      ? undefined
      : await loadTargetJava(REPO_ROOT, target);
  const options = parseArgs(argv, facts, process.env, targetFacts, targetJava);
  log(`NeoForge ${options.neoforge.version} for Minecraft ${options.minecraft}`);
  const analysis = await runCheck(options);
  log('key lines:');
  for (const line of analysis.keyLines) process.stdout.write(`  ${line}\n`);
  if (analysis.gametests !== undefined) {
    log(`GameTests (${reportPath(options)}):`);
    for (const test of analysis.gametests) {
      const status =
        test.failure === undefined ? (test.skipped === undefined ? 'pass' : 'skip') : 'FAIL';
      const detail = test.failure ?? test.skipped;
      process.stdout.write(
        `  ${status} ${test.name}${detail === undefined ? '' : `: ${detail}`}\n`,
      );
    }
  }
  if (analysis.ok) {
    const entities = analysis.entities === undefined ? '' : `, ${analysis.entities} entity type(s)`;
    const scripts = analysis.scripts === undefined ? '' : `, ${analysis.scripts} script(s)`;
    const runtime = options.noRuntime
      ? 'no msm_runtime'
      : `${analysis.blocks} block(s), ${analysis.items} item(s)${entities}${scripts} from ${analysis.files} definition file(s); 0 errors`;
    const tests =
      analysis.gametests === undefined ? '' : `; ${analysis.gametests.length} GameTest(s) passed`;
    const runs = options.runs > 1 ? `; ${options.runs} runs on one world` : '';
    log(`PASS: NeoForge ${options.neoforge.version}: ${runtime}${tests}${runs}`);
    return 0;
  }
  if (analysis.tail.length > 0) {
    log('the log ends:');
    for (const line of analysis.tail) process.stdout.write(`  ${line}\n`);
  }
  for (const failure of analysis.failures) log(`FAIL: ${failure}`);
  return 1;
}

const invokedPath = process.argv[1];
if (invokedPath !== undefined && resolve(invokedPath) === fileURLToPath(import.meta.url)) {
  main().then(
    (code) => {
      process.exitCode = code;
    },
    (error: unknown) => {
      process.stderr.write(`${describeError(error)}\n`);
      process.exitCode = 1;
    },
  );
}
