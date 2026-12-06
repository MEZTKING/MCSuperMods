/**
 * Headless Paper server check (B787, ADR 0134 D6): a real Paper server with headless stand-in
 * players, run on a data pack and the parity checks of a sample.
 *
 *   node tools/run-paper-server/index.ts --facts <facts.json> --build <n> --sha256 <hex>
 *     --datapack <zip> --checks sample-game-modes --work <dir> --cache <dir> [--report <file>]
 *
 * 1. Asks PaperMC's Fill service for the pinned build (`fill.ts`), refuses a jar whose SHA-256
 *    differs from `--sha256`, and caches it by that SHA-256.
 * 2. Lets Paper's launcher download Mojang's server jar and unpack its libraries into the same
 *    cache folder once, and makes the packet report from that jar once (`bot/report.ts`).
 * 3. Makes a throwaway run folder (`server.ts`): `eula.txt`, `server.properties` (offline, on
 *    127.0.0.1, a free port, no whitelist, the check's World Type), the data pack in
 *    `world/datapacks/`.
 * 4. Starts `java -Xmx2G -jar paper.jar --nogui`, waits for `Done (`, asks the server which
 *    protocol it speaks, runs the checks with console commands and stand-in players, sends
 *    `stop` and waits for the exit.
 * 5. Fails on a failed check, an `[msm_paper]` error line, an error line in the log (but for the
 *    functions the facts list as skipped), or an exit status other than 0.
 *
 * The facts file is the one `packages/exporters/test/sample-game-modes.golden.test.ts` writes
 * with `MSM_RUNTIME_JAR` and `MSM_SAMPLE_GAME_MODES_OUT`: `packs.json` (its `minecraft`, and the
 * `skippedFunctions` of the pack whose `zip` is the data pack) or `fabric-facts.json` (its
 * `minecraft`). The build and its checksum come from the command line in part 1 and from the
 * target's Paper facts in part 2; no version is written here. Only erasable TypeScript and
 * `node:` imports.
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
import {
  type CheckContext,
  LEVEL_TYPE,
  type Row,
  sampleGameModes,
} from './checks/sample-game-modes.ts';
import { ensurePaperJar, type FillDeps, userAgent } from './fill.ts';
import {
  Commands,
  DONE,
  ensureUnpacked,
  prepareRunDir,
  serverProperties,
  startServer,
} from './server.ts';

/** A check suite: the World Type its server is made with, and its run. */
export interface CheckSuite {
  levelType: string | undefined;
  run(ctx: CheckContext): Promise<Row[]>;
}

export const CHECKS: Readonly<Record<string, CheckSuite>> = {
  'sample-game-modes': { levelType: LEVEL_TYPE, run: sampleGameModes },
};

export interface Options {
  minecraft: string;
  build: number;
  sha256: string;
  datapack: string;
  checks: string;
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

/** The facts file: `packs.json` or `fabric-facts.json` from the golden test. */
export interface FactsFile {
  minecraft?: string;
  packs?: { zip?: string; skippedFunctions?: string[] }[];
}

export const USAGE = `Usage: node tools/run-paper-server/index.ts --facts <file> --build <n> --sha256 <hex> --datapack <zip> --checks <suite> [options]

  --facts <file>     packs.json or fabric-facts.json from the sample's golden test (minecraft,
                     and the data pack's skippedFunctions)
  --build <n>        the pinned Paper build (the target's)
  --sha256 <hex>     that build's server jar SHA-256 (the target's); a jar that differs is refused
  --datapack <zip>   the data pack, put into world/datapacks/
  --checks <suite>   ${Object.keys(CHECKS).join(', ')}
  --work <dir>       run folder (default <tmp>/msm-paper-server; emptied at each run, refused if
                     it holds files the tool did not make)
  --cache <dir>      Paper cache (default ~/.cache/msm-paper-server), one folder per SHA-256
  --report <file>    write the rows, failures and times as JSON
  --java <path>      Java 25 (default $JAVA_HOME/bin/java, else java)
  --memory <size>    heap (default 2G)
  --timeout <s>      kill a server still running after this many seconds (default 900)
  --quiet            do not echo the server's output`;

function value(argv: readonly string[], i: number, flag: string): string {
  const v = argv[i + 1];
  if (v === undefined || v.startsWith('--')) throw new Error(`${flag} needs a value`);
  return v;
}

/** Parses the command line over the facts file. */
export function parseArgs(
  argv: readonly string[],
  facts: FactsFile,
  env: Record<string, string | undefined>,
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
        '--build',
        '--sha256',
        '--datapack',
        '--checks',
        '--work',
        '--cache',
        '--report',
        '--java',
        '--memory',
        '--timeout',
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
  const build = Number(need('--build'));
  if (!Number.isInteger(build) || build <= 0)
    throw new Error('--build must be a positive whole number');
  const sha256 = need('--sha256').toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(sha256)) throw new Error('--sha256 must be 64 hex digits');
  const checks = need('--checks');
  if (CHECKS[checks] === undefined)
    throw new Error(`unknown --checks ${checks}; known: ${Object.keys(CHECKS).join(', ')}`);
  const datapack = need('--datapack');
  const pack = facts.packs?.find((p) => p.zip === basename(datapack));
  const timeoutSeconds = Number(flags['--timeout'] ?? 900);
  if (!Number.isFinite(timeoutSeconds) || timeoutSeconds <= 0)
    throw new Error('--timeout must be positive');
  return {
    minecraft,
    build,
    sha256,
    datapack,
    checks,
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

/** What the log says: failures, and the functions that failed to load. */
export interface LogAnalysis {
  failures: string[];
  failedFunctions: string[];
  doneSeconds: number | undefined;
}

const LEVEL = /^\[[^\]]*?\b(INFO|WARN|ERROR|FATAL)\]/;
const FAILED_FUNCTION = /Failed to load function (\S+)/;
const BAD_LINE =
  /Failed to load datapacks|Couldn't load tag|Couldn't parse|Registry loading errors|Errors in registry/;

/** Reads the whole server log against the rules in the file comment. */
export function analyseLog(
  lines: readonly string[],
  skippedFunctions: readonly string[],
): LogAnalysis {
  const failures: string[] = [];
  const failedFunctions: string[] = [];
  let doneSeconds: number | undefined;
  for (const line of lines) {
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
  return { failures, failedFunctions, doneSeconds };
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
}

const sleep = (ms: number) => new Promise<void>((wake) => setTimeout(wake, ms));

/** Runs everything. */
export async function runPaperCheck(options: Options, deps: FillDeps): Promise<Outcome> {
  const started = Date.now();
  const times: Record<string, number> = {};
  const since = (t: number) => Math.round((Date.now() - t) / 100) / 10;
  if (!existsSync(options.datapack)) throw new Error(`no data pack at ${options.datapack}`);
  const suite = CHECKS[options.checks] as CheckSuite;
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

  const port = await freePort();
  const runDir = await prepareRunDir({
    workDir: options.workDir,
    paperDir: paper.dir,
    properties: serverProperties({ port, levelType: suite.levelType }),
    datapack: resolve(options.datapack),
  });
  log(`starting Paper build ${options.build} in ${runDir} on port ${port}`);
  t = Date.now();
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
        bridge: false,
        report: (row) =>
          log(
            `${row.pass === null ? 'NOTE' : row.pass ? 'PASS' : 'FAIL'} ${row.test} :: ${row.name}${row.detail ? ` -- ${row.detail.slice(0, 200)}` : ''}`,
          ),
      };
      t = Date.now();
      try {
        rows.push(...(await suite.run(ctx)));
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
  const analysis = analyseLog(server.lines, options.skippedFunctions);
  if (analysis.doneSeconds !== undefined) times.doneSeconds = analysis.doneSeconds;
  failures.unshift(...analysis.failures);
  for (const row of rows) {
    if (row.pass === false)
      failures.push(`check failed: ${row.test} :: ${row.name} -- ${row.detail}`);
  }
  times.totalSeconds = since(started);
  return { ok: failures.length === 0, rows, failures, times };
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
  const options = parseArgs(argv, facts, process.env);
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
          checks: options.checks,
          ok: outcome.ok,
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
