/**
 * Headless Paper server check (B787, ADR 0134 D6): a real Paper server with headless stand-in
 * players, run on an exported Paper plugin (or a plain data pack) and the parity checks of a
 * sample.
 *
 *   node tools/run-paper-server/index.ts --facts <paper-facts.json> [--plugin <jar> | --datapack
 *     <zip>] --checks sample-game-modes --work <dir> --cache <dir> [--report <file>]
 *
 * 1. Asks PaperMC's Fill service for the facts' pinned build (`fill.ts`), refuses a jar whose
 *    SHA-256 differs from the facts', and caches it by that SHA-256.
 * 2. Lets Paper's launcher download Mojang's server jar and unpack its libraries into the same
 *    cache folder once, and makes the packet report from that jar once (`bot/report.ts`).
 * 3. Makes a throwaway run folder (`server.ts`): `eula.txt`, `server.properties` (offline, on
 *    127.0.0.1, a free port, no whitelist, the check's World Type), and the plugin jar in
 *    `plugins/` or the data pack in `world/datapacks/`.
 * 4. Starts `java -Xmx2G -jar paper.jar --nogui`, waits for `Done (`, asks the server which
 *    protocol it speaks, runs the checks with console commands and stand-in players, sends
 *    `stop` and waits for the exit.
 * 5. Fails on a failed check, an `[msm_paper]` error line, a plugin without the runtime's load
 *    report, an error line in the log (but for the functions a plain data pack's `packs.json`
 *    lists as skipped), or an exit status other than 0.
 *
 * The facts file is `paper-facts.json`, written by
 * `packages/exporters/test/sample-game-modes.golden.test.ts` with `MSM_PAPER_RUNTIME_JAR` and
 * `MSM_SAMPLE_GAME_MODES_OUT` from the target's Paper facts (`Target.paper`): `minecraft`,
 * `build`, `sha256`, `api`, `jar` (the plugin's file name, beside the facts) and `mod`. With
 * `--datapack`, a `packs.json` beside the zip (the same test with `MSM_RUNTIME_JAR`) gives the
 * functions that fail to load without a runtime. No version is written here. Only erasable
 * TypeScript and `node:` imports.
 */
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describeError, fetchRetrying, freePort } from '../run-fabric-server/index.ts';
import { Bot, statusProtocol } from './bot/client.ts';
import { packetFormat } from './bot/packets.ts';
import { ensurePacketReport, readPacketIds } from './bot/report.ts';
import { bedWars } from './checks/bed-wars.ts';
import { buildBattle } from './checks/build-battle.ts';
import { captureTheFlag } from './checks/capture-the-flag.ts';
import { duels } from './checks/duels.ts';
import { gameNight, menuNight } from './checks/game-night.ts';
import { hideAndSeek } from './checks/hide-and-seek.ts';
import { kingOfTheHill } from './checks/king-of-the-hill.ts';
import { lifesteal } from './checks/lifesteal.ts';
import { manhunt } from './checks/manhunt.ts';
import { murderMystery } from './checks/murder-mystery.ts';
import { oneBlock } from './checks/one-block.ts';
import { parkour } from './checks/parkour.ts';
import { prison } from './checks/prison.ts';
import {
  LEVEL_TYPE as SAMPLE_BUILDINGS_LEVEL_TYPE,
  PROPERTIES as SAMPLE_BUILDINGS_PROPERTIES,
  sampleBuildings,
} from './checks/sample-buildings.ts';
import {
  type CheckContext,
  LEVEL_TYPE,
  type Row,
  sampleGameModes,
} from './checks/sample-game-modes.ts';
import {
  costRows,
  LEVEL_TYPE as RULES_PAPER_LEVEL_TYPE,
  PROPERTIES as RULES_PAPER_PROPERTIES,
  sampleRulesPaper,
} from './checks/sample-rules-paper.ts';
import { skyBattles } from './checks/sky-battles.ts';
import { skyblock } from './checks/skyblock.ts';
import { spleef } from './checks/spleef.ts';
import { survivalGames } from './checks/survival-games.ts';
import { tntRun } from './checks/tnt-run.ts';
import { uhc } from './checks/uhc.ts';
import { ensurePaperJar, type FillDeps, userAgent } from './fill.ts';
import {
  Commands,
  DONE,
  ensureUnpacked,
  prepareRunDir,
  serverProperties,
  startServer,
} from './server.ts';

/**
 * A check suite: the World Type its server is made with, any more server settings, and its
 * run. A suite with `game` is one project of `fixtures/sample-community-games` (B790): its
 * plugin and mod come from the facts' `games` list, where `suite` names it.
 */
export interface CheckSuite {
  levelType: string | undefined;
  properties?: readonly string[];
  game?: true;
  run(ctx: CheckContext): Promise<Row[]>;
  /** Rows read from the whole log once the server has stopped (a plugin's lines at disable). */
  afterStop?(lines: readonly string[], bridge: boolean): Row[];
}

/**
 * The games that play on the ground: a flat world with no structures (the GameTest world is
 * flat), command blocks on (the GameTest server has them on, and Murder mystery's story places
 * a chain of them).
 */
const FLAT: Pick<CheckSuite, 'levelType' | 'properties' | 'game'> = {
  levelType: 'minecraft:flat',
  properties: [
    'generate-structures=false',
    'enable-command-block=true',
    'generator-settings={"layers":[{"block":"minecraft:bedrock","height":1},{"block":"minecraft:dirt","height":2},{"block":"minecraft:grass_block","height":1}],"biome":"minecraft:plains"}',
  ],
  game: true,
};

/** A game that makes its own world: its World Type, command blocks on. */
function ownWorld(levelType: string): Pick<CheckSuite, 'levelType' | 'properties' | 'game'> {
  return { levelType, properties: ['enable-command-block=true'], game: true };
}

export const CHECKS: Readonly<Record<string, CheckSuite>> = {
  'sample-game-modes': { levelType: LEVEL_TYPE, run: sampleGameModes },
  'sample-rules-paper': {
    levelType: RULES_PAPER_LEVEL_TYPE,
    properties: RULES_PAPER_PROPERTIES,
    run: (ctx) => sampleRulesPaper(ctx),
    afterStop: costRows,
  },
  'sample-buildings': {
    levelType: SAMPLE_BUILDINGS_LEVEL_TYPE,
    properties: SAMPLE_BUILDINGS_PROPERTIES,
    run: (ctx) => sampleBuildings(ctx),
  },
  lifesteal: { ...FLAT, run: lifesteal },
  manhunt: { ...FLAT, run: manhunt },
  'bed-wars': { ...FLAT, run: bedWars },
  spleef: { ...FLAT, run: spleef },
  'sky-battles': { ...FLAT, run: skyBattles },
  'survival-games': { ...FLAT, run: survivalGames },
  uhc: { ...FLAT, run: uhc },
  'tnt-run': { ...FLAT, run: tntRun },
  parkour: { ...FLAT, run: parkour },
  'murder-mystery': { ...FLAT, run: murderMystery },
  'hide-and-seek': { ...FLAT, run: hideAndSeek },
  'build-battle': { ...FLAT, run: buildBattle },
  'capture-the-flag': { ...FLAT, run: captureTheFlag },
  'king-of-the-hill': { ...FLAT, run: kingOfTheHill },
  duels: { ...FLAT, run: duels },
  prison: { ...FLAT, run: prison },
  skyblock: { ...ownWorld('msm_sample_skyblock:sky_survival'), run: skyblock },
  'one-block': { ...ownWorld('msm_sample_one_block:one_block'), run: oneBlock },
  'game-night': { ...FLAT, run: gameNight },
  'game-night-menu': { ...FLAT, run: menuNight },
};

/** `--checks` names that stand for several suites: every game of the facts' `games` list. */
export const GROUPS: Readonly<Record<string, (facts: FactsFile) => string[]>> = {
  'sample-community-games': (facts) => (facts.games ?? []).map((g) => g.suite ?? ''),
};

/** One suite's server: its name, and the plugin (or data pack) and mod it runs. */
export interface SuiteRun {
  name: string;
  plugin: string | undefined;
  datapack: string | undefined;
  mod: string | undefined;
}

export interface Options {
  minecraft: string;
  build: number;
  sha256: string;
  /** The exported plugin jar, put into `plugins/` (the bridge then loads). */
  plugin: string | undefined;
  /** A plain data pack zip, put into `world/datapacks/`. */
  datapack: string | undefined;
  /** The mod id whose load report a plugin run waits for. */
  mod: string | undefined;
  checks: string;
  /** Every suite `--checks` names, each run on a server of its own, one after another. */
  suites: SuiteRun[];
  workDir: string;
  cacheDir: string;
  report: string | undefined;
  /** Functions of the data pack that fail to load on a server without the runtime. */
  skippedFunctions: string[];
  java: string;
  memory: string;
  timeoutSeconds: number;
  /** Echo the server's output. */
  echo: boolean;
}

/** `paper-facts.json` from the golden test. */
export interface FactsFile {
  minecraft?: string;
  /** The pinned Paper build and its server jar's SHA-256 (`Target.paper`). */
  build?: number;
  sha256?: string;
  api?: string;
  /** The exported plugin jar's file name, beside the facts file. */
  jar?: string;
  /** The plugin's mod id, named by the runtime's load report. */
  mod?: string;
  packs?: { zip?: string; skippedFunctions?: string[] }[];
  /** The games of `fixtures/sample-community-games` (B790): each suite's plugin and mod. */
  games?: { suite?: string; mod?: string; jar?: string }[];
}

/** `packs.json` beside a data pack zip: each zip's functions that fail without a runtime. */
export interface PacksFile {
  packs?: { zip?: string; skippedFunctions?: string[] }[];
}

export const USAGE = `Usage: node tools/run-paper-server/index.ts --facts <paper-facts.json> [--plugin <jar> | --datapack <zip>] --checks <suite> [options]

  --facts <file>     paper-facts.json from the sample's golden test: minecraft, and the pinned
                     Paper build and its SHA-256 (the target's; a jar that differs is refused)
  --plugin <jar>     the exported Paper plugin, put into plugins/ (default: the facts' jar,
                     beside the facts file)
  --datapack <zip>   a plain data pack instead, put into world/datapacks/ (functions that fail
                     to load without a runtime are read from a packs.json beside it)
  --checks <suites>  one suite or several, comma separated, each on a server of its own:
                     ${Object.keys(CHECKS).join(', ')};
                     or ${Object.keys(GROUPS).join(', ')} (every game the facts list)
  --work <dir>       run folder (default <tmp>/msm-paper-server; emptied at each run, refused if
                     it holds files the tool did not make)
  --cache <dir>      Paper cache (default ~/.cache/msm-paper-server), one folder per SHA-256
  --report <file>    write the rows, failures and times as JSON
  --java <path>      Java 25 (default $JAVA_HOME/bin/java, else java)
  --memory <size>    heap (default 2G)
  --shard <k/n>      run only every n-th suite of --checks from the k-th (two CI jobs split
                     the community games this way)
  --timeout <s>      kill a server still running after this many seconds (default 900)
  --quiet            do not echo the server's output`;

function value(argv: readonly string[], i: number, flag: string): string {
  const v = argv[i + 1];
  if (v === undefined || v.startsWith('--')) throw new Error(`${flag} needs a value`);
  return v;
}

/**
 * Parses the command line over the facts file. `factsPath` places the facts' `jar`; `packs` is
 * the `packs.json` beside a `--datapack` zip, if there is one.
 */
export function parseArgs(
  argv: readonly string[],
  facts: FactsFile,
  env: Record<string, string | undefined>,
  beside: { factsPath?: string; packs?: PacksFile } = {},
): Options {
  const flags: Record<string, string> = {};
  let echo = true;
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i] as string;
    if (flag === '--quiet') {
      echo = false;
      continue;
    }
    if (
      ![
        '--facts',
        '--plugin',
        '--datapack',
        '--checks',
        '--work',
        '--cache',
        '--report',
        '--java',
        '--memory',
        '--timeout',
        '--shard',
      ].includes(flag)
    ) {
      throw new Error(`unknown option ${flag}\n${USAGE}`);
    }
    flags[flag] = value(argv, i, flag);
    i++;
  }
  const need = (flag: string): string => {
    const v = flags[flag];
    if (v === undefined) throw new Error(`${flag} is required\n${USAGE}`);
    return v;
  };
  const minecraft = facts.minecraft;
  if (typeof minecraft !== 'string' || minecraft === '') {
    throw new Error('the facts file names no minecraft version');
  }
  const build = facts.build;
  if (typeof build !== 'number' || !Number.isInteger(build) || build <= 0) {
    throw new Error(
      'the facts file names no Paper build (use the paper-facts.json the golden test writes)',
    );
  }
  const sha256 = typeof facts.sha256 === 'string' ? facts.sha256.toLowerCase() : '';
  if (!/^[0-9a-f]{64}$/.test(sha256))
    throw new Error("the facts file's sha256 is not 64 hex digits");
  const checks = need('--checks');
  const names = checks
    .split(',')
    .map((n) => n.trim())
    .filter((n) => n !== '')
    .flatMap((n) => GROUPS[n]?.(facts) ?? [n]);
  if (names.length === 0) throw new Error(`--checks names no suite in ${checks}`);
  const shard = flags['--shard'];
  if (shard !== undefined) {
    const m = /^(\d+)\/(\d+)$/.exec(shard);
    const k = Number(m?.[1]);
    const n = Number(m?.[2]);
    if (m === null || n < 1 || k < 1 || k > n)
      throw new Error(`--shard must be k/n with 1 <= k <= n, not ${shard}`);
    // Every n-th suite from the k-th: the shards of one list are disjoint and cover it.
    const mine = names.filter((_, i) => i % n === k - 1);
    if (mine.length === 0) throw new Error(`--shard ${shard} leaves no suite of ${names.length}`);
    names.splice(0, names.length, ...mine);
  }
  for (const name of names) {
    if (CHECKS[name] === undefined)
      throw new Error(`unknown --checks ${name}; known: ${Object.keys(CHECKS).join(', ')}`);
  }
  const datapack = flags['--datapack'];
  if (datapack !== undefined && flags['--plugin'] !== undefined)
    throw new Error('give --plugin or --datapack, not both');
  if (names.length > 1 && (datapack !== undefined || flags['--plugin'] !== undefined))
    throw new Error(
      '--plugin and --datapack go with one suite; several take theirs from the facts',
    );
  const nextTo = (jar: string) => join(dirname(beside.factsPath ?? '.'), jar);
  const suites: SuiteRun[] = names.map((name) => {
    const game = CHECKS[name]?.game === true;
    const entry = (facts.games ?? []).find((g) => g.suite === name);
    if (game && entry === undefined && flags['--plugin'] === undefined && datapack === undefined)
      throw new Error(
        `the facts' games list has no ${name} (use the community games' paper-facts.json)`,
      );
    let plugin = flags['--plugin'];
    if (plugin === undefined && datapack === undefined) {
      const jar = game ? entry?.jar : facts.jar;
      if (typeof jar !== 'string' || jar === '')
        throw new Error(`--plugin or --datapack is required (the facts name no jar)\n${USAGE}`);
      plugin = nextTo(jar);
    }
    const mod = game ? entry?.mod : facts.mod;
    return {
      name,
      plugin,
      datapack,
      mod: typeof mod === 'string' && mod !== '' ? mod : undefined,
    };
  });
  const first = suites[0] as SuiteRun;
  const plugin = first.plugin;
  const zip = datapack === undefined ? undefined : basename(datapack);
  const pack = [...(facts.packs ?? []), ...(beside.packs?.packs ?? [])].find((p) => p.zip === zip);
  const timeoutSeconds = Number(flags['--timeout'] ?? 900);
  if (!Number.isFinite(timeoutSeconds) || timeoutSeconds <= 0)
    throw new Error('--timeout must be positive');
  return {
    minecraft,
    build,
    sha256,
    plugin,
    datapack,
    mod: first.mod,
    checks,
    suites,
    workDir: flags['--work'] ?? join(tmpdir(), 'msm-paper-server'),
    cacheDir: flags['--cache'] ?? join(homedir(), '.cache', 'msm-paper-server'),
    report: flags['--report'],
    skippedFunctions: pack?.skippedFunctions ?? [],
    java: flags['--java'] ?? (env.JAVA_HOME ? join(env.JAVA_HOME, 'bin', 'java') : 'java'),
    memory: flags['--memory'] ?? '2G',
    timeoutSeconds,
    echo,
  };
}

/** What the log says: failures, the functions that failed to load, the runtime's load report. */
export interface LogAnalysis {
  failures: string[];
  failedFunctions: string[];
  doneSeconds: number | undefined;
  /** `<mod>: pack on, <n> commands, <n> signals`, the first one logged. */
  loadReport: string | undefined;
}

/** The Paper runtime's load report (B783): `[msm_paper] <mod>: pack on, <n> commands, <n> signals`. */
export const LOAD_REPORT = /(?<=\[msm_paper\] )(\S+): pack on, (\d+) commands?, (\d+) signals?/;

/** The runtime's signal lines in the log (B783), for the report. */
export const SIGNAL_LINE = /\[msm_paper\] \S+ signal #\d+ msm_signal_/;

const LEVEL = /^\[[^\]]*?\b(INFO|WARN|ERROR|FATAL)\]/;
const FAILED_FUNCTION = /Failed to load function (\S+)/;
const BAD_LINE =
  /Failed to load datapacks|Couldn't load tag|Couldn't parse|Registry loading errors|Errors in registry/;

/** Reads the whole server log against the rules in the file comment. */
export function analyseLog(
  lines: readonly string[],
  skippedFunctions: readonly string[],
  /** With a plugin: the mod whose load report must be logged (`true`: any mod's). */
  mod?: string | true,
): LogAnalysis {
  const failures: string[] = [];
  const failedFunctions: string[] = [];
  let doneSeconds: number | undefined;
  let loadReport: string | undefined;
  for (const line of lines) {
    const report = LOAD_REPORT.exec(line);
    if (report !== null && loadReport === undefined) loadReport = report[0];
    const done = DONE.exec(line);
    if (done !== null && doneSeconds === undefined) doneSeconds = Number(done[1]);
    const level = LEVEL.exec(line)?.[1];
    const fn = FAILED_FUNCTION.exec(line)?.[1];
    if (fn !== undefined) {
      failedFunctions.push(fn);
      if (!skippedFunctions.includes(fn)) failures.push(`a function failed to load: ${fn}`);
      continue;
    }
    if (line.includes('[msm_paper]') && (level === 'ERROR' || level === 'FATAL')) {
      failures.push(`runtime error: ${line}`);
      continue;
    }
    if (level === 'ERROR' || level === 'FATAL' || BAD_LINE.test(line))
      failures.push(`log: ${line}`);
  }
  if (doneSeconds === undefined)
    failures.unshift('the server never logged "Done (" (it did not finish starting)');
  if (
    mod !== undefined &&
    (loadReport === undefined || (mod !== true && !loadReport.startsWith(`${mod}:`)))
  ) {
    const name = mod === true ? '<mod>' : mod;
    failures.push(
      `the Paper runtime never logged its load report ("[msm_paper] ${name}: pack on, ...")`,
    );
  }
  return { failures, failedFunctions, doneSeconds, loadReport };
}

/** The tool's version for the User-Agent: the root package's, else the app's. */
export function toolVersion(read: (path: string) => string | undefined): string {
  for (const path of ['../../package.json', '../../app/package.json']) {
    const text = read(path);
    if (text === undefined) continue;
    const version = (JSON.parse(text) as { version?: unknown }).version;
    if (typeof version === 'string') return version;
  }
  return '0.0.0';
}

function log(message: string): void {
  process.stdout.write(`[run-paper-server] ${message}\n`);
}

/** Fill through `fetch`, with the tool's User-Agent on every request. */
export function fillDeps(agent: string, doFetch: typeof fetch = fetch): FillDeps {
  const withAgent: typeof fetch = (input, init) =>
    doFetch(input, { ...init, headers: { 'User-Agent': agent } });
  return {
    getJson: (url) =>
      fetchRetrying(url, (r) => r.json() as Promise<unknown>, { fetch: withAgent, log }),
    getBytes: async (url) =>
      new Uint8Array(await fetchRetrying(url, (r) => r.arrayBuffer(), { fetch: withAgent, log })),
    log,
  };
}

/** The outcome of a run. */
export interface Outcome {
  ok: boolean;
  rows: Row[];
  failures: string[];
  times: Record<string, number>;
  /** The runtime's load report, with a plugin. */
  loadReport: string | undefined;
  /** How many signal lines the runtime logged. */
  signals: number;
  /** Each suite's server: whether it passed, how long it took, its load report. */
  suites: { name: string; ok: boolean; seconds: number; loadReport: string | undefined }[];
}

const sleep = (ms: number) => new Promise<void>((wake) => setTimeout(wake, ms));

/** Runs everything: each suite on a server of its own, one after another (one server at a time). */
export async function runPaperCheck(options: Options, deps: FillDeps): Promise<Outcome> {
  const started = Date.now();
  const times: Record<string, number> = {};
  const since = (t: number) => Math.round((Date.now() - t) / 100) / 10;
  for (const suite of options.suites) {
    const content = suite.plugin ?? suite.datapack;
    if (content === undefined) throw new Error(`no plugin or data pack to run for ${suite.name}`);
    if (!existsSync(content))
      throw new Error(`no ${suite.plugin ? 'plugin' : 'data pack'} at ${content}`);
  }
  const format = packetFormat(options.minecraft);

  let t = Date.now();
  const paper = await ensurePaperJar(options, deps);
  times.fetchSeconds = since(t);
  t = Date.now();
  await ensureUnpacked(paper.dir, options.java, log);
  times.unpackSeconds = since(t);
  t = Date.now();
  const ids = await readPacketIds(await ensurePacketReport(paper.dir, options.java, log));
  times.reportSeconds = since(t);

  const outcome: Outcome = {
    ok: true,
    rows: [],
    failures: [],
    times,
    loadReport: undefined,
    signals: 0,
    suites: [],
  };
  const several = options.suites.length > 1;
  for (const suite of options.suites) {
    const one = await runSuite(options, suite, {
      paperDir: paper.dir,
      ids,
      format,
      workDir: several ? join(options.workDir, suite.name) : options.workDir,
    });
    const prefix = several ? `${suite.name}: ` : '';
    outcome.rows.push(...one.rows.map((row) => (several ? { ...row, suite: suite.name } : row)));
    outcome.failures.push(...one.failures.map((f) => `${prefix}${f}`));
    for (const [k, v] of Object.entries(one.times)) times[several ? `${suite.name}.${k}` : k] = v;
    outcome.loadReport ??= one.loadReport;
    outcome.signals += one.signals;
    outcome.suites.push({
      name: suite.name,
      ok: one.failures.length === 0,
      seconds: one.times.totalSeconds ?? 0,
      loadReport: one.loadReport,
    });
  }
  times.totalSeconds = since(started);
  outcome.ok = outcome.failures.length === 0;
  return outcome;
}

/** One suite's server: start, checks, stop, and the log read against the rules. */
async function runSuite(
  options: Options,
  suite: SuiteRun,
  env: {
    paperDir: string;
    ids: Awaited<ReturnType<typeof readPacketIds>>;
    format: ReturnType<typeof packetFormat>;
    workDir: string;
  },
): Promise<Omit<Outcome, 'suites' | 'ok'>> {
  const started = Date.now();
  const times: Record<string, number> = {};
  const since = (t: number) => Math.round((Date.now() - t) / 100) / 10;
  const bridge = suite.plugin !== undefined;
  const checks = CHECKS[suite.name] as CheckSuite;
  const { ids, format } = env;
  const port = await freePort();
  const runDir = await prepareRunDir({
    workDir: env.workDir,
    paperDir: env.paperDir,
    properties: serverProperties({
      port,
      levelType: checks.levelType,
      ...(checks.properties === undefined ? {} : { extra: checks.properties }),
    }),
    datapack: suite.datapack === undefined ? undefined : resolve(suite.datapack),
    plugin: suite.plugin === undefined ? undefined : resolve(suite.plugin),
  });
  log(`${suite.name}: starting Paper build ${options.build} in ${runDir} on port ${port}`);
  let t = Date.now();
  const server = startServer({
    java: options.java,
    memory: options.memory,
    runDir,
    echo: options.echo ? (line) => process.stdout.write(`  | ${line}\n`) : () => {},
  });
  const killer = setTimeout(() => {
    log(`timed out after ${options.timeoutSeconds} s; killing the server`);
    server.kill();
  }, options.timeoutSeconds * 1000);
  const rows: Row[] = [];
  const failures: string[] = [];
  try {
    if ((await server.waitFor(DONE, 0, options.timeoutSeconds)) !== undefined) {
      times.startSeconds = since(t);
      const protocol = await statusProtocol(port);
      log(`the server speaks protocol ${protocol}`);
      const commands = new Commands(server);
      const ctx: CheckContext = {
        commands,
        lines: () => server.lines,
        join: async (name) => {
          const bot = new Bot({ name, port, ids, protocol, format, log });
          await bot.connect();
          return bot;
        },
        sleep,
        bridge,
        runDir,
        report: (row) =>
          log(
            `${row.pass === null ? 'NOTE' : row.pass ? 'PASS' : 'FAIL'} ${row.test} :: ${row.name}${row.detail ? ` -- ${row.detail.slice(0, 300)}` : ''}`,
          ),
      };
      t = Date.now();
      try {
        rows.push(...(await checks.run(ctx)));
      } catch (error) {
        failures.push(`the checks stopped: ${describeError(error)}`);
      }
      times.checksSeconds = since(t);
    }
  } finally {
    t = Date.now();
    server.send('stop');
    let hung: ReturnType<typeof setTimeout> | undefined;
    const code = await Promise.race([
      server.exited,
      new Promise<'hung'>((wake) => {
        hung = setTimeout(() => wake('hung'), 60_000);
      }),
    ]);
    clearTimeout(hung);
    if (code === 'hung') {
      server.kill();
      failures.push('the server did not stop within 60 s of "stop"');
    } else if (code !== 0) {
      failures.push(`the server exited with status ${String(code)}`);
    }
    clearTimeout(killer);
    times.stopSeconds = since(t);
  }
  await writeFile(join(runDir, 'run-paper-server.log'), `${server.lines.join('\n')}\n`);
  for (const row of checks.afterStop?.(server.lines, bridge) ?? []) {
    rows.push(row);
    log(
      `${row.pass === null ? 'NOTE' : row.pass ? 'PASS' : 'FAIL'} ${row.test} :: ${row.name} -- ${row.detail}`,
    );
  }
  // With the plugin the bridge's functions load: none may fail.
  const analysis = analyseLog(
    server.lines,
    bridge ? [] : options.skippedFunctions,
    bridge ? (suite.mod ?? true) : undefined,
  );
  if (analysis.doneSeconds !== undefined) times.doneSeconds = analysis.doneSeconds;
  if (analysis.loadReport !== undefined) log(`the runtime: ${analysis.loadReport}`);
  failures.unshift(...analysis.failures);
  for (const row of rows) {
    if (row.pass === false)
      failures.push(`check failed: ${row.test} :: ${row.name} -- ${row.detail}`);
  }
  times.totalSeconds = since(started);
  return {
    rows,
    failures,
    times,
    loadReport: analysis.loadReport,
    signals: server.lines.filter((line) => SIGNAL_LINE.test(line)).length,
  };
}

async function main(): Promise<number> {
  const argv = process.argv.slice(2);
  if (argv.includes('--help') || argv.includes('-h')) {
    process.stdout.write(`${USAGE}\n`);
    return 0;
  }
  const factsIndex = argv.indexOf('--facts');
  const factsPath = factsIndex < 0 ? undefined : argv[factsIndex + 1];
  if (factsPath === undefined) throw new Error(`--facts is required\n${USAGE}`);
  const facts = JSON.parse(await readFile(factsPath, 'utf8')) as FactsFile;
  const datapackIndex = argv.indexOf('--datapack');
  const datapack = datapackIndex < 0 ? undefined : argv[datapackIndex + 1];
  const packsPath = datapack === undefined ? undefined : join(dirname(datapack), 'packs.json');
  const packs =
    packsPath !== undefined && existsSync(packsPath)
      ? (JSON.parse(await readFile(packsPath, 'utf8')) as PacksFile)
      : undefined;
  const options = parseArgs(argv, facts, process.env, {
    factsPath,
    ...(packs === undefined ? {} : { packs }),
  });
  const here = dirname(fileURLToPath(import.meta.url));
  const version = toolVersion((path) => {
    const file = join(here, path);
    return existsSync(file) ? readFileSync(file, 'utf8') : undefined;
  });
  const outcome = await runPaperCheck(options, fillDeps(userAgent(version)));
  if (options.report !== undefined) {
    await mkdir(dirname(resolve(options.report)), { recursive: true });
    await writeFile(
      options.report,
      `${JSON.stringify(
        {
          minecraft: options.minecraft,
          build: options.build,
          sha256: options.sha256,
          content: options.plugin === undefined ? 'datapack' : 'plugin',
          checks: options.checks,
          ok: outcome.ok,
          loadReport: outcome.loadReport,
          signals: outcome.signals,
          suites: outcome.suites,
          passed: outcome.rows.filter((r) => r.pass === true).length,
          failed: outcome.rows.filter((r) => r.pass === false).length,
          times: outcome.times,
          failures: outcome.failures,
          rows: outcome.rows,
        },
        null,
        2,
      )}\n`,
    );
  }
  const passedRows = outcome.rows.filter((r) => r.pass === true).length;
  log(
    `times (s): ${Object.entries(outcome.times)
      .map(([k, v]) => `${k} ${v}`)
      .join(', ')}`,
  );
  if (outcome.ok) {
    log(`PASS: ${passedRows} of ${outcome.rows.filter((r) => r.pass !== null).length} checks`);
    return 0;
  }
  for (const failure of outcome.failures) log(`FAIL: ${failure}`);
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
