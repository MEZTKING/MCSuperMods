import type { ChildProcess } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { PassThrough } from 'node:stream';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  analyseNeoForgeLog,
  argsFilePath,
  cachedInstaller,
  checkNeoForgeFacts,
  endingFailures,
  GAMETEST_ARGS_FILE,
  GAMETEST_MAIN,
  gametestArgsFile,
  installArguments,
  installerCachePath,
  installMarkerName,
  loadTargetFacts,
  loadTargetJava,
  logTail,
  type NeoForgeServerFacts,
  parseArgs,
  REPEAT_LIMIT,
  reportPath,
  runLogName,
  runProcess,
  SERVER_MAIN,
  SHOWN_REPEATS,
  serverArguments,
  sha256Hex,
  targetFactsPath,
  type Watch,
} from './index.ts';

const REPO = resolve(import.meta.dirname, '..', '..');

/** Made-up installer bytes and facts naming them (an invented NeoForge build, never a real one). */
const INSTALLER = new TextEncoder().encode('PK made-up NeoForge installer for the tests');
const FACTS: NeoForgeServerFacts = {
  version: '99.0.1-beta',
  installer: {
    url: 'https://maven.example.invalid/net/neoforged/neoforge/99.0.1-beta/neoforge-99.0.1-beta-installer.jar',
    sha256: sha256Hex(INSTALLER),
  },
};

const quiet = { sleep: async () => {}, log: () => {} };
const answer = (bytes: Uint8Array) => (async () => new Response(bytes)) as unknown as typeof fetch;

let temp: string;
beforeEach(async () => {
  temp = await mkdtemp(join(tmpdir(), 'msm-run-neoforge-server-'));
});
afterEach(async () => {
  await rm(temp, { recursive: true, force: true });
});

describe('the facts', () => {
  it('reads the NeoForge facts from the facts file, a flag overriding the counts', () => {
    const options = parseArgs(
      ['--jar', 'mod.jar', '--expect-items', '7'],
      { minecraft: '99.0', java: 25, neoforge: FACTS, expectBlocks: 3, expectItems: 4 },
      { JAVA_HOME: '/jdk' },
    );
    expect(options.neoforge).toEqual(FACTS);
    expect(options.minecraft).toBe('99.0');
    expect(options.expectBlocks).toBe(3);
    expect(options.expectItems).toBe(7);
    expect(options.java).toBe(join('/jdk', 'bin', 'java'));
    expect(options.timeoutSeconds).toBe(900);
    expect(options.startTimeoutSeconds).toBe(300);
    expect(options.installTimeoutSeconds).toBe(300);
  });

  it("takes --target's facts when the facts file has none, the game version from the id", () => {
    const options = parseArgs(['--jar', 'mod.jar', '--target', 'mc-99.0'], {}, {}, FACTS);
    expect(options.neoforge).toEqual(FACTS);
    expect(options.minecraft).toBe('99.0');
    expect(options.java).toBe('java');
  });

  it("picks the game's own Java release when it is installed beside the default", () => {
    const options = parseArgs(
      ['--jar', 'mod.jar'],
      { minecraft: '1.90.1', java: 21, neoforge: FACTS },
      { JAVA_HOME: '/jdk25', JAVA_HOME_21_X64: '/jdk21' },
    );
    expect(options.java).toBe(join('/jdk21', 'bin', 'java'));
  });

  it('refuses a run without NeoForge facts, and facts without a usable installer', () => {
    expect(() => parseArgs(['--jar', 'mod.jar'], { minecraft: '99.0' })).toThrow(
      /--facts with a neoforge entry, or --target/,
    );
    expect(() => checkNeoForgeFacts({ installer: FACTS.installer }, 'x')).toThrow(
      /no NeoForge version/,
    );
    expect(() =>
      checkNeoForgeFacts(
        {
          version: '99.0.1-beta',
          installer: { url: 'http://x/a.jar', sha256: FACTS.installer.sha256 },
        },
        'x',
      ),
    ).toThrow(/https:/);
    expect(() =>
      checkNeoForgeFacts(
        { version: '99.0.1-beta', installer: { url: FACTS.installer.url, sha256: 'ABC' } },
        'x',
      ),
    ).toThrow(/SHA-256/);
  });

  it('collects the repeatable flags, a JVM argument starting with a dash too', () => {
    const options = parseArgs(
      [
        '--jar',
        'mod.jar',
        '--extra',
        'a.jar',
        '--extra',
        'b.jar',
        '--datapack',
        'pack.zip',
        '--jvm-arg',
        '-Dmsm.dev.testRoot=x',
        '--allow-line',
        'missing level',
        '--forbid-line',
        'NoClassDefFoundError',
        '--expect-line',
        'start counter: {run}',
        '--runs',
        '2',
        '--no-runtime',
        '--allow-warnings',
      ],
      { minecraft: '99.0', neoforge: FACTS },
    );
    expect(options.extra).toEqual(['a.jar', 'b.jar']);
    expect(options.datapacks).toEqual(['pack.zip']);
    expect(options.jvmArgs).toEqual(['-Dmsm.dev.testRoot=x']);
    expect(options.allowLines).toEqual(['missing level']);
    expect(options.forbidLines).toEqual(['NoClassDefFoundError']);
    expect(options.expectLines).toEqual(['start counter: {run}']);
    expect(options.runs).toBe(2);
    expect(options.noRuntime).toBe(true);
    expect(options.allowWarnings).toBe(true);
  });

  it('refuses unknown flags and GameTest flags without --gametest', () => {
    const facts = { minecraft: '99.0', neoforge: FACTS };
    expect(() => parseArgs(['--jar', 'a.jar', '--loader', 'x'], facts)).toThrow(
      /Unknown option --loader/,
    );
    expect(() => parseArgs(['--jar', 'a.jar', '--report', 'r.xml'], facts)).toThrow(
      /--report needs --gametest/,
    );
    expect(() => parseArgs(['--jar', 'a.jar', '--gametest-filter', 'x:*'], facts)).toThrow(
      /needs --gametest/,
    );
    expect(() =>
      parseArgs(['--jar', 'a.jar', '--gametest', 't.jar', '--runs', '2'], facts),
    ).toThrow(/--runs needs a plain start/);
    expect(() => parseArgs(['--facts', 'f.json'], facts)).toThrow(/--jar is required/);
  });

  it("loads a built-in target's NeoForge facts, and names a target without them", async () => {
    expect(targetFactsPath(REPO, 'mc-26.4')).toBe(
      join(REPO, 'packages', 'targets', 'mc-26.4', 'src', 'neoforge-facts.ts'),
    );
    expect(() => targetFactsPath(REPO, '../x')).toThrow(/target id/);
    for (const id of ['mc-26.3', 'mc-26.4']) {
      const facts = checkNeoForgeFacts(await loadTargetFacts(REPO, id), id);
      expect(facts.installer.url).toContain(`/neoforge-${facts.version}-installer.jar`);
    }
    await expect(loadTargetFacts(REPO, 'mc-1.90.1')).rejects.toThrow(/NeoForge has no build/);
  });

  it("runs --target's game on its own Java release, the facts file's winning", () => {
    const env = { JAVA_HOME: '/jdk25', JAVA_HOME_21_X64: '/jdk21' };
    const target = parseArgs(['--jar', 'mod.jar', '--target', 'mc-1.90.1'], {}, env, FACTS, 21);
    expect(target.java).toBe(join('/jdk21', 'bin', 'java'));
    const file = parseArgs(
      ['--jar', 'mod.jar', '--target', 'mc-1.90.1'],
      { java: 25 },
      env,
      FACTS,
      21,
    );
    expect(file.java).toBe(join('/jdk25', 'bin', 'java'));
  });

  it("reads a target's Java from its identity, else its target file, without importing either", async () => {
    const source = (id: string) => join(temp, 'packages', 'targets', id, 'src');
    await mkdir(source('mc-1.90.1'), { recursive: true });
    await writeFile(
      join(source('mc-1.90.1'), 'identity.ts'),
      'export const identity = {\n  java: 21,\n};\n',
    );
    await writeFile(
      join(source('mc-1.90.1'), 'target.ts'),
      'export const target = {\n  java: 25,\n};\n',
    );
    await mkdir(source('mc-99.0'), { recursive: true });
    await writeFile(
      join(source('mc-99.0'), 'target.ts'),
      'export const target = {\n  java: 25,\n};\n',
    );
    expect(await loadTargetJava(temp, 'mc-1.90.1')).toBe(21);
    expect(await loadTargetJava(temp, 'mc-99.0')).toBe(25);
    expect(await loadTargetJava(temp, 'mc-98.0')).toBeUndefined();
    expect(await loadTargetJava(temp, '../x')).toBeUndefined();
  });
});

describe('the installer', () => {
  it('caches the installer under its own file name', () => {
    expect(installerCachePath('/cache', FACTS)).toBe(
      join('/cache', 'neoforge-99.0.1-beta-installer.jar'),
    );
    expect(() =>
      installerCachePath('/cache', {
        ...FACTS,
        installer: { ...FACTS.installer, url: 'https://x/' },
      }),
    ).toThrow(/does not end in a \.jar/);
  });

  it('refuses made-up installer bytes whose SHA-256 is not the facts', async () => {
    const path = join(temp, 'neoforge-99.0.1-beta-installer.jar');
    const other = new TextEncoder().encode('PK other bytes');
    await expect(cachedInstaller(FACTS, path, { ...quiet, fetch: answer(other) })).rejects.toThrow(
      /SHA-256 [0-9a-f]{64} does not match the facts' [0-9a-f]{64}; the installer was not kept/,
    );
    expect(existsSync(path)).toBe(false);
    expect(existsSync(`${path}.part`)).toBe(false);
  });

  it('keeps installer bytes with the facts SHA-256, and checks a cached copy again', async () => {
    const path = join(temp, 'neoforge-99.0.1-beta-installer.jar');
    await cachedInstaller(FACTS, path, { ...quiet, fetch: answer(INSTALLER) });
    expect(new Uint8Array(await readFile(path))).toEqual(INSTALLER);
    // A good cached copy is not downloaded again.
    const refuse = (async () => {
      throw new Error('no download expected');
    }) as unknown as typeof fetch;
    await cachedInstaller(FACTS, path, { ...quiet, fetch: refuse });
    // A cached copy that changed is downloaded again.
    await writeFile(path, 'tampered');
    await cachedInstaller(FACTS, path, { ...quiet, fetch: answer(INSTALLER) });
    expect(new Uint8Array(await readFile(path))).toEqual(INSTALLER);
  });

  it('runs the installer with --install-server into the run folder, marked per version', () => {
    expect(installArguments('/cache/i.jar', '/work')).toEqual([
      '-jar',
      '/cache/i.jar',
      '--install-server',
      '/work',
    ]);
    expect(installMarkerName('99.0.1-beta')).toBe('.msm-neoforge-installed-99.0.1-beta');
    expect(argsFilePath('99.0.1-beta', 'linux')).toBe(
      join('libraries', 'net', 'neoforged', 'neoforge', '99.0.1-beta', 'unix_args.txt'),
    );
    expect(argsFilePath('99.0.1-beta', 'win32')).toBe(
      join('libraries', 'net', 'neoforged', 'neoforge', '99.0.1-beta', 'win_args.txt'),
    );
  });
});

describe('the server command line', () => {
  const ARGS = [
    '--add-opens java.base/java.lang.invoke=ALL-UNNAMED',
    '-classpath',
    'libraries/a.jar:libraries/b.jar',
    SERVER_MAIN,
    '--fml.neoForgeVersion 99.0.1-beta',
    '--fml.mcVersion 99.0',
    '',
  ].join('\n');

  it('starts the arguments file with nogui on a plain start', () => {
    expect(serverArguments('2G', 'libraries/x/unix_args.txt')).toEqual([
      '-Xmx2G',
      '@libraries/x/unix_args.txt',
      'nogui',
    ]);
    expect(serverArguments('3G', 'args.txt', ['-Dmsm.dev=true'])).toEqual([
      '-Xmx3G',
      '-Dmsm.dev=true',
      '@args.txt',
      'nogui',
    ]);
  });

  it("runs NeoForge's GameTest server with the report, the selector and the packs", () => {
    expect(
      serverArguments('2G', GAMETEST_ARGS_FILE, [], {
        report: '/work/report.xml',
        filter: 'msm_parity_tests:sample_mod_*',
        packs: '/work/packs',
      }),
    ).toEqual([
      '-Xmx2G',
      '-Dneoforge.enableGameTest=true',
      `@${GAMETEST_ARGS_FILE}`,
      '--report',
      '/work/report.xml',
      '--tests',
      'msm_parity_tests:sample_mod_*',
      '--universe',
      'gametestserver',
      '--packs',
      '/work/packs',
    ]);
    expect(
      serverArguments('2G', 'a.txt', [], { report: 'r.xml', filter: undefined, packs: 'p' }),
    ).not.toContain('--tests');
  });

  it("puts the GameTest server's main class in place of the dedicated server's, nothing else", () => {
    const changed = gametestArgsFile(ARGS);
    expect(changed).toBe(ARGS.replace(SERVER_MAIN, GAMETEST_MAIN));
    expect(changed.split('\n').filter((line) => line === GAMETEST_MAIN)).toHaveLength(1);
    expect(gametestArgsFile(ARGS.replaceAll('\n', '\r\n'))).toBe(
      ARGS.replace(SERVER_MAIN, GAMETEST_MAIN).replaceAll('\n', '\r\n'),
    );
    expect(() => gametestArgsFile('-classpath\nx.jar\n')).toThrow(/names no net\.neoforged/);
  });

  it('names the report and the run logs', () => {
    expect(reportPath({ report: undefined, workDir: '/work' })).toBe(
      resolve('/work', 'gametest-report.xml'),
    );
    expect(runLogName(1)).toBe('run-neoforge-server.log');
    expect(runLogName(2)).toBe('run-neoforge-server-run2.log');
  });
});

const REGISTERED =
  '[12:00:01] [Server thread/INFO] [msm_runtime/]: [msm_runtime] registered 3 block(s) and 5 item(s) from 4 definition file(s); 0 error(s), 0 warning(s)';
const DONE =
  '[12:00:02] [Server thread/INFO] [minecraft/DedicatedServer]: Done (0.624s)! For help, type "help"';
const FML =
  '[12:04:13] [main/ERROR] [ne.ne.fm.st.Entrypoint/]: Failed to start FML: net.neoforged.fml.ModLoadingException: Loading errors encountered:';

describe('the log', () => {
  const expect35 = { expectBlocks: 3, expectItems: 5, allowWarnings: false };

  it("passes a NeoForge server's log with the runtime's counts", () => {
    const analysis = analyseNeoForgeLog([REGISTERED, DONE], expect35);
    expect(analysis.failures).toEqual([]);
    expect(analysis.ok).toBe(true);
    expect(analysis.blocks).toBe(3);
    expect(analysis.items).toBe(5);
  });

  it('fails on "Failed to start FML" and on a refused Minecraft range', () => {
    const lines = [
      '[12:04:13] [main/ERROR] [ne.ne.fm.lo.FMLLoader/]: Mod msm_sample_mod requires minecraft 99.0 or above, and below 99.1',
      FML,
    ];
    const analysis = analyseNeoForgeLog(lines, expect35);
    expect(analysis.ok).toBe(false);
    expect(analysis.failures).toContain(`NeoForge did not start its mods: ${FML.trim()}`);
    expect(analysis.failures.some((failure) => failure.startsWith('mod loading error:'))).toBe(
      true,
    );
    expect(
      analysis.failures.some((failure) => failure.includes('no "[msm_runtime] registered')),
    ).toBe(true);
  });

  it('counts an MSM stack frame in NeoForge module form, but not a parity test frame', () => {
    const frame =
      '\tat TRANSFORMER/msm_runtime@1.5.40/dev.mcsupermods.runtime.registry.MsmRegistrar.register(MsmRegistrar.java:12)';
    const parity =
      '\tat TRANSFORMER/msm_parity_tests@1.0/dev.mcsupermods.parity.SampleModParityTest.x(X.java:1)';
    const analysis = analyseNeoForgeLog([REGISTERED, DONE, frame, parity], expect35);
    expect(analysis.failures).toEqual([`exception in msm_runtime: ${frame.trim()}`]);
    const plain = '\tat dev.mcsupermods.runtime.MsmRuntime.init(MsmRuntime.java:3)';
    expect(analyseNeoForgeLog([REGISTERED, DONE, plain], expect35).failures).toEqual([
      `exception in msm_runtime: ${plain.trim()}`,
    ]);
  });

  it("keeps run-fabric-server's rules: a runtime warning fails unless allowed", () => {
    const warning =
      '[12:00:03] [Server thread/WARN] [msm_runtime/]: [msm_runtime] portal msm:x: msm:sky is not a level of this world';
    expect(analyseNeoForgeLog([REGISTERED, DONE, warning], expect35).ok).toBe(false);
    expect(
      analyseNeoForgeLog([REGISTERED, DONE, warning], {
        ...expect35,
        allowLines: ['is not a level'],
      }).ok,
    ).toBe(true);
  });

  it('keeps the last lines of a log for a failure', () => {
    const lines = Array.from({ length: 50 }, (_, i) => `line ${i}`);
    expect(logTail(lines, 3)).toEqual(['line 47', 'line 48', 'line 49']);
    expect(logTail(['a'], 3)).toEqual(['a']);
  });
});

/** A stand-in server process: lines written to its output, `stop` and kills recorded. */
class FakeServer extends EventEmitter {
  readonly stdout = new PassThrough();
  readonly stderr = new PassThrough();
  readonly received: string[] = [];
  readonly signals: string[] = [];
  readonly stdin = {
    write: (text: string) => {
      this.received.push(text);
      if (text === 'stop\n') this.exit(0);
      return true;
    },
  };
  say(...lines: string[]): void {
    for (const line of lines) this.stdout.write(`${line}\n`);
  }
  kill(signal: string): boolean {
    this.signals.push(signal);
    this.exit(null);
    return true;
  }
  exit(code: number | null): void {
    setImmediate(() => {
      this.stdout.end();
      this.stderr.end();
      setImmediate(() => this.emit('close', code));
    });
  }
}

describe('a run', () => {
  const watch = { gametest: false, timeoutSeconds: 30, startTimeoutSeconds: 30 };
  const run = (server: FakeServer, overrides: Partial<Watch> = {}) =>
    runProcess(
      'java',
      ['@args.txt', 'nogui'],
      '/work',
      { ...watch, ...overrides },
      {
        spawn: () => server as unknown as ChildProcess,
        echo: () => {},
      },
    );

  it('sends stop at "Done (" and passes a clean exit', async () => {
    const server = new FakeServer();
    const result = run(server);
    server.say(REGISTERED, DONE);
    const ended = await result;
    expect(server.received).toEqual(['stop\n']);
    expect(server.signals).toEqual([]);
    expect(ended.code).toBe(0);
    expect(endingFailures(ended, watch)).toEqual([]);
  });

  it('stops a made-up log at "Failed to start FML" (NeoForge never exits by itself)', async () => {
    const server = new FakeServer();
    const result = run(server);
    server.say('[12:04:13] [main/INFO] [ne.ne.fm.lo.FMLLoader/]: Loading mods', FML);
    const ended = await result;
    expect(server.signals).toEqual(['SIGKILL']);
    expect(server.received).toEqual([]);
    expect(ended.fmlFailed).toBe(true);
    expect(endingFailures(ended, watch)).toEqual([
      'NeoForge logged "Failed to start FML"; the server was stopped',
    ]);
    expect(ended.lines).toContain(FML);
  });

  it('stops a start that never logs "Done (" at the start limit', async () => {
    const server = new FakeServer();
    const began = Date.now();
    const result = run(server, { startTimeoutSeconds: 0.2 });
    server.say('[12:00:00] [main/INFO] [ne.ne.fm.lo.FMLLoader/]: Loading mods');
    const ended = await result;
    expect(Date.now() - began).toBeLessThan(5000);
    expect(server.signals).toEqual(['SIGKILL']);
    expect(ended.startTimedOut).toBe(true);
    expect(endingFailures(ended, { ...watch, startTimeoutSeconds: 0.2 })).toEqual([
      'the server did not log "Done (" within 0.2 s',
    ]);
  });

  it('stops a run that does not end at the whole limit, also after "Done ("', async () => {
    const server = new FakeServer();
    // This server ignores `stop`.
    server.stdin.write = (text: string) => {
      server.received.push(text);
      return true;
    };
    const result = run(server, { timeoutSeconds: 0.3 });
    server.say(DONE);
    const ended = await result;
    expect(server.received).toEqual(['stop\n']);
    expect(server.signals).toEqual(['SIGKILL']);
    expect(ended.timedOut).toBe(true);
    expect(ended.startTimedOut).toBe(false);
    expect(endingFailures(ended, { ...watch, timeoutSeconds: 0.3 })).toEqual([
      'the server did not stop within 0.3 s',
    ]);
  });

  it('lets a GameTest server stop by itself, without stop', async () => {
    const server = new FakeServer();
    const result = run(server, { gametest: true, startTimeoutSeconds: 0.3 });
    server.say(
      '[12:00:04] [Server thread/INFO] [minecraft/GameTestServer]: Started game test server',
    );
    await new Promise((done) => setTimeout(done, 500));
    server.say(
      '[12:00:05] [Server thread/INFO] [minecraft/GameTestServer]: All 1 required tests passed :)',
    );
    server.exit(0);
    const ended = await result;
    expect(server.received).toEqual([]);
    expect(server.signals).toEqual([]);
    expect(ended.startTimedOut).toBe(false);
    expect(endingFailures(ended, { ...watch, gametest: true })).toEqual([]);
  });

  it('stops a GameTest server that does not start within the start limit', async () => {
    const server = new FakeServer();
    const result = run(server, { gametest: true, startTimeoutSeconds: 0.2 });
    server.say('[12:00:00] [main/INFO] [ne.ne.fm.lo.FMLLoader/]: Loading mods');
    const ended = await result;
    expect(server.signals).toEqual(['SIGKILL']);
    expect(endingFailures(ended, { ...watch, gametest: true, startTimeoutSeconds: 0.2 })).toEqual([
      'the GameTest server did not start within 0.2 s',
    ]);
  });

  it('counts a repeated line instead of keeping it, and stops a server stuck on one', async () => {
    const server = new FakeServer();
    const bar = '[12:00:06] [Server thread/INFO] [minecraft/GameTestServer]: [ ]';
    const result = run(server, { gametest: true, repeatLimit: 100 });
    server.say(
      '[12:00:04] [Server thread/INFO] [minecraft/GameTestServer]: Started game test server',
    );
    // The same line with another clock time is the same line.
    server.say(
      ...Array.from({ length: 150 }, (_, i) =>
        i < 75 ? bar : bar.replace('12:00:06', '12:00:07'),
      ),
    );
    const ended = await result;
    expect(server.signals).toEqual(['SIGKILL']);
    expect(ended.stuckLine).toBe(bar.replace('12:00:06', '12:00:07'));
    // The bar is kept SHOWN_REPEATS times, the rest counted in one line.
    expect(ended.lines.filter((line) => line.endsWith('GameTestServer]: [ ]'))).toHaveLength(
      SHOWN_REPEATS,
    );
    expect(ended.lines.at(-1)).toBe(
      `(the line above came ${150 - SHOWN_REPEATS} more time(s) in a row)`,
    );
    expect(endingFailures(ended, { ...watch, gametest: true })).toEqual([
      `the server logged one line over and over without getting further, and was stopped: ${bar.replace('12:00:06', '12:00:07')}`,
    ]);
  });

  it('keeps a line repeated a few times as it is, and runs a long test to its end', async () => {
    const server = new FakeServer();
    const result = run(server, { repeatLimit: 100 });
    server.say(...Array.from({ length: 5 }, () => 'same'), REGISTERED, DONE);
    const ended = await result;
    expect(ended.lines).toEqual(['same', 'same', 'same', 'same', 'same', REGISTERED, DONE]);
    expect(ended.stuckLine).toBeUndefined();
    expect(server.received).toEqual(['stop\n']);
    expect(REPEAT_LIMIT).toBe(10_000);
  });

  it('fails a plain start that exits with a status other than 0', () => {
    expect(
      endingFailures(
        { lines: [], code: 1, timedOut: false, startTimedOut: false, fmlFailed: false },
        watch,
      ),
    ).toEqual(['the server exited with status 1']);
  });
});
