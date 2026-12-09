import { describe, expect, it } from 'vitest';
import {
  UPGRADE_SERVER_OPTIONS,
  type UpgradeDeps,
  type UpgradeEvent,
  type UpgradeTarget,
  upgradeWithServer,
} from '../../src/convert/index';
import type { ServerLauncherJar } from '../../src/index';
import { ConvertMemoryFs, fakeClock, fakeStarter, jar, SCRATCH, sha256 } from './helpers';

const WORLD = `${SCRATCH}/out-2`;
const SERVER_DIR = '/home/alex/.msm/convert/server/99.1';
const TARGET: UpgradeTarget = { mcVersion: '99.1', remakesBiomes: true };
const EULA = { accepted: true, at: '2026-12-09T10:00:00Z' } as const;
const LAUNCHER_BYTES = jar('the server launcher');

const DONE = '[10:00:07] [Server thread/INFO]: Done (6.512s)! For help, type "help"\n';
const STOPPING = '[10:00:08] [Server thread/INFO]: Stopping server\n';

async function setup(overrides: Partial<UpgradeDeps> = {}) {
  const fs = new ConvertMemoryFs();
  fs.seed(`${WORLD}/level.dat`, 'level');
  fs.seed(`${WORLD}/region/r.0.0.mca`, 'region');
  fs.seed(`${SCRATCH}/source/level.dat`, 'the copy');
  const starter = fakeStarter();
  const clock = fakeClock();
  const events: UpgradeEvent[] = [];
  let asked = 0;
  const launcher: ServerLauncherJar = {
    mcVersion: '99.1',
    loader: '0.99.0',
    installer: '1.9.9',
    bytes: LAUNCHER_BYTES,
    sha256: await sha256(LAUNCHER_BYTES),
    cached: true,
    firstSeen: false,
  };
  const deps: UpgradeDeps = {
    files: fs,
    start: starter.start,
    java: '/opt/java/bin/java',
    scratch: SCRATCH,
    serverDir: SERVER_DIR,
    launcher: async () => {
      asked += 1;
      return launcher;
    },
    eula: EULA,
    port: 25599,
    env: { PATH: '/usr/bin', JAVA_TOOL_OPTIONS: '-Dproxy=1' },
    onProgress: (event) => events.push(event),
    now: clock.now,
    timers: clock.timers,
    ...overrides,
  };
  return { fs, starter, clock, events, deps, launcherAsked: () => asked };
}

describe('upgradeWithServer', () => {
  it('starts the server on the world with both upgrade options, stops it when it is up and answers the world', async () => {
    const { fs, starter, events, deps } = await setup();
    const run = upgradeWithServer(WORLD, TARGET, deps);
    const proc = await starter.next();
    expect(starter.commands[0]).toEqual({
      program: '/opt/java/bin/java',
      args: [
        '-Xmx2048M',
        '-jar',
        'fabric-server-launch.jar',
        'nogui',
        '--forceUpgrade',
        '--eraseCache',
        '--universe',
        SCRATCH,
        '--world',
        'out-2',
        '--port',
        '25599',
      ],
      cwd: SERVER_DIR,
      // The server keeps the parent's environment, as the local server of Play with friends does.
      env: { PATH: '/usr/bin', JAVA_TOOL_OPTIONS: '-Dproxy=1' },
    });
    expect(UPGRADE_SERVER_OPTIONS).toEqual(['--forceUpgrade', '--eraseCache']);
    // The server folder: the launcher, the acceptance and a server on this computer only.
    expect(fs.files.get(`${SERVER_DIR}/fabric-server-launch.jar`)).toEqual(LAUNCHER_BYTES);
    const eula = new TextDecoder().decode(fs.files.get(`${SERVER_DIR}/eula.txt`));
    expect(eula).toContain('eula=true');
    expect(eula).toContain('2026-12-09T10:00:00Z');
    const properties = new TextDecoder().decode(fs.files.get(`${SERVER_DIR}/server.properties`));
    expect(properties.split('\n')).toEqual([
      'enable-query=false',
      'enable-rcon=false',
      'max-tick-time=-1',
      'server-ip=127.0.0.1',
      'server-port=25599',
      '',
    ]);

    proc.print('Downloading Minecraft server\r\n');
    proc.print('[10:00:01] [main/INFO]: Forcing world upgrade!\r\n');
    expect(proc.written).toEqual([]);
    fs.seed(`${WORLD}/session.lock`, 'held');
    proc.onWrite = (text) => {
      if (text === 'stop\n') {
        proc.print(STOPPING);
        proc.exit(0);
      }
    };
    proc.print(DONE);
    const result = await run;
    expect(proc.written).toEqual(['stop\n']);
    expect(proc.killed).toBe(0);
    expect(result).toMatchObject({ ok: true, world: WORLD, biomesRemade: true });
    expect(result.lastLines.at(-1)).toBe('[10:00:08] [Server thread/INFO]: Stopping server');
    expect(events.filter((event) => event.kind === 'state')).toEqual([
      { kind: 'state', state: 'downloading' },
      { kind: 'state', state: 'running' },
      { kind: 'state', state: 'stopping' },
    ]);
    // The world is kept, its lock is gone, and the copy beside it was not touched.
    expect(fs.files.has(`${WORLD}/level.dat`)).toBe(true);
    expect(fs.files.has(`${WORLD}/session.lock`)).toBe(false);
    expect(fs.changesUnder(`${SCRATCH}/source`)).toEqual([]);
  });

  it('says whether the biomes are re-made as the target says', async () => {
    const { starter, deps } = await setup();
    const run = upgradeWithServer(WORLD, { ...TARGET, remakesBiomes: false }, deps);
    const proc = await starter.next();
    proc.onWrite = () => proc.exit(0);
    proc.print(DONE);
    expect(await run).toMatchObject({ ok: true, biomesRemade: false });
  });

  it('refuses without the acceptance of the EULA and starts nothing', async () => {
    for (const eula of [undefined, { accepted: true, at: 'yesterday' }]) {
      const { fs, starter, deps, launcherAsked } = await setup();
      const { eula: _accepted, ...withoutEula } = deps;
      const result = await upgradeWithServer(
        WORLD,
        TARGET,
        eula === undefined
          ? withoutEula
          : { ...withoutEula, eula: eula as NonNullable<UpgradeDeps['eula']> },
      );
      expect(result).toMatchObject({ ok: false, reason: 'eula-needed', worldRemoved: false });
      expect(result.ok === false && result.message).toContain('EULA');
      expect(starter.commands).toEqual([]);
      expect(launcherAsked()).toBe(0);
      expect(fs.files.has(`${SERVER_DIR}/eula.txt`)).toBe(false);
      expect(fs.files.has(`${WORLD}/level.dat`)).toBe(true);
    }
  });

  it('needs no new acceptance in a server folder that has one, and leaves its file alone', async () => {
    const { fs, starter, deps } = await setup();
    fs.seed(`${SERVER_DIR}/eula.txt`, '#Accepted earlier\neula=TRUE\n');
    fs.seed(`${SERVER_DIR}/fabric-server-launch.jar`, LAUNCHER_BYTES);
    const { eula: _eula, ...withoutEula } = deps;
    const run = upgradeWithServer(WORLD, TARGET, withoutEula);
    const proc = await starter.next();
    proc.onWrite = () => proc.exit(0);
    proc.print(DONE);
    expect(await run).toMatchObject({ ok: true });
    expect(new TextDecoder().decode(fs.files.get(`${SERVER_DIR}/eula.txt`))).toBe(
      '#Accepted earlier\neula=TRUE\n',
    );
    // The launcher was the verified one already: not written again.
    expect(fs.log.filter((line) => line.includes('fabric-server-launch.jar'))).toEqual([]);
  });

  it('replaces a launcher in the server folder that is not the verified one', async () => {
    const { fs, starter, deps } = await setup();
    fs.seed(`${SERVER_DIR}/fabric-server-launch.jar`, jar('another jar'));
    const run = upgradeWithServer(WORLD, TARGET, deps);
    const proc = await starter.next();
    expect(fs.files.get(`${SERVER_DIR}/fabric-server-launch.jar`)).toEqual(LAUNCHER_BYTES);
    proc.exit(1);
    await run;
  });

  it('refuses a world outside the scratch folder and a server folder that is not its own', async () => {
    const { fs, starter, deps } = await setup();
    fs.seed('/home/alex/saves/My World/level.dat', 'the user world');
    const cases: [string, Partial<UpgradeDeps>][] = [
      ['/home/alex/saves/My World', {}],
      [SCRATCH, {}],
      [`${SCRATCH}/../run-2/out`, {}],
      ['out-2', {}],
      [WORLD, { serverDir: `${WORLD}/server` }],
      [WORLD, { serverDir: WORLD }],
      [WORLD, { serverDir: SCRATCH }],
      [WORLD, { serverDir: 'server' }],
      [WORLD, { port: 0 }],
      [WORLD, { port: 70000 }],
    ];
    for (const [world, overrides] of cases) {
      const result = await upgradeWithServer(world, TARGET, { ...deps, ...overrides });
      expect(result).toMatchObject({ ok: false, reason: 'outside-scratch', worldRemoved: false });
    }
    expect(starter.commands).toEqual([]);
    expect(fs.log).toEqual([]);
    expect(fs.files.has('/home/alex/saves/My World/level.dat')).toBe(true);
  });

  it('refuses a folder without a level.dat', async () => {
    const { fs, starter, deps } = await setup();
    fs.seed(`${SCRATCH}/empty/readme.txt`, 'x');
    expect(await upgradeWithServer(`${SCRATCH}/empty`, TARGET, deps)).toMatchObject({
      ok: false,
      reason: 'not-a-world',
      worldRemoved: false,
    });
    expect(starter.commands).toEqual([]);
  });

  it('answers no-server when the launcher cannot be had, and keeps the world', async () => {
    const { fs, starter, deps } = await setup({
      launcher: async () => {
        throw new Error('The server launcher could not be downloaded.');
      },
    });
    const result = await upgradeWithServer(WORLD, TARGET, deps);
    expect(result).toMatchObject({ ok: false, reason: 'no-server', worldRemoved: false });
    expect(result.ok === false && result.message).toContain('could not be downloaded');
    expect(starter.commands).toEqual([]);
    expect(fs.files.has(`${WORLD}/level.dat`)).toBe(true);
  });

  it('answers not-started when Java cannot be started, and keeps the world', async () => {
    const { fs, deps } = await setup({
      start: () => {
        throw new Error('spawn ENOENT');
      },
    });
    const result = await upgradeWithServer(WORLD, TARGET, deps);
    expect(result).toMatchObject({ ok: false, reason: 'not-started', worldRemoved: false });
    expect(fs.files.has(`${WORLD}/level.dat`)).toBe(true);
  });

  it('deletes the world when the server ends before it was up, whatever its exit status', async () => {
    for (const code of [0, 1, null]) {
      const { fs, starter, deps } = await setup();
      const run = upgradeWithServer(WORLD, TARGET, deps);
      const proc = await starter.next();
      proc.print('[10:00:01] [main/INFO]: Forcing world upgrade!\n');
      proc.exit(code);
      const result = await run;
      expect(result).toMatchObject({
        ok: false,
        reason: 'failed',
        worldRemoved: true,
        state: null,
      });
      expect(fs.under(WORLD)).toEqual([]);
      expect(proc.written).toEqual([]);
    }
  });

  it('deletes the world after a crash, a taken port or an EULA the server did not see', async () => {
    const lines: [string, string, string][] = [
      [
        '[10:00:03] [Server thread/ERROR]: This crash report has been saved to: /x/crash.txt\n',
        'crashed',
        'crashed',
      ],
      [
        '[10:00:03] [Server thread/WARN]: **** FAILED TO BIND TO PORT!\n[10:00:03] [Server thread/INFO]: Stopping server\n',
        'port-taken',
        'port',
      ],
      [
        '[10:00:03] [main/INFO]: You need to agree to the EULA in order to run the server. Go to eula.txt for more info.\n',
        'eula-needed',
        'EULA',
      ],
    ];
    for (const [line, state, word] of lines) {
      const { fs, starter, deps } = await setup();
      const run = upgradeWithServer(WORLD, TARGET, deps);
      const proc = await starter.next();
      proc.print(line);
      proc.exit(0);
      const result = await run;
      expect(result).toMatchObject({ ok: false, reason: 'failed', state, worldRemoved: true });
      expect(result.ok === false && result.message).toContain(word);
      expect(fs.under(WORLD)).toEqual([]);
      // The copy beside the world is not the upgrade's to delete.
      expect(fs.files.has(`${SCRATCH}/source/level.dat`)).toBe(true);
    }
  });

  it('a crash after the server was up is a failure too', async () => {
    const { fs, starter, deps } = await setup();
    const run = upgradeWithServer(WORLD, TARGET, deps);
    const proc = await starter.next();
    proc.onWrite = () => {
      proc.print('[10:00:09] [Server thread/ERROR]: This crash report has been saved to: /x\n');
      proc.exit(1);
    };
    proc.print(DONE);
    expect(await run).toMatchObject({ ok: false, reason: 'failed', state: 'crashed' });
    expect(fs.under(WORLD)).toEqual([]);
  });

  it('on cancel ends the server and deletes the world', async () => {
    const { fs, starter, deps } = await setup();
    const controller = new AbortController();
    const run = upgradeWithServer(WORLD, TARGET, { ...deps, signal: controller.signal });
    const proc = await starter.next();
    proc.print('[10:00:01] [main/INFO]: Forcing world upgrade!\n');
    controller.abort();
    const result = await run;
    expect(proc.killed).toBe(1);
    expect(result).toMatchObject({ ok: false, reason: 'cancelled', worldRemoved: true });
    expect(fs.under(WORLD)).toEqual([]);
    expect(fs.files.has(`${SCRATCH}/source/level.dat`)).toBe(true);
  });

  it('cancelled before the start: no server, and the world is gone', async () => {
    const { fs, starter, deps } = await setup();
    const controller = new AbortController();
    controller.abort();
    const result = await upgradeWithServer(WORLD, TARGET, { ...deps, signal: controller.signal });
    expect(result).toMatchObject({ ok: false, reason: 'cancelled', worldRemoved: true });
    expect(starter.commands).toEqual([]);
    expect(fs.under(WORLD)).toEqual([]);
  });

  it('sends a heartbeat through the silent upgrade, and the server figure when the target names its line', async () => {
    const { starter, clock, events, deps } = await setup();
    const run = upgradeWithServer(WORLD, { ...TARGET, progress: '(\\d+)% completed' }, deps);
    const proc = await starter.next();
    clock.advance(30_000);
    const beats = events.filter((event) => event.kind === 'heartbeat');
    expect(beats).toHaveLength(30);
    expect(beats.at(-1)).toEqual({ kind: 'heartbeat', elapsedMs: 30_000, quietMs: 30_000 });
    proc.print('[10:00:31] [Server thread/INFO]: 42% completed (10 / 24 chunks)...\r\n');
    expect(events.at(-1)).toEqual({ kind: 'progress', percent: 42 });
    proc.onWrite = () => proc.exit(0);
    proc.print(DONE);
    expect(await run).toMatchObject({ ok: true, durationMs: 30_000 });
    expect(clock.active()).toBe(0);
  });

  it('ends a server that does not stop, and then deletes the world', async () => {
    const { fs, starter, clock, deps } = await setup({ stopTimeoutMs: 10_000 });
    const run = upgradeWithServer(WORLD, TARGET, deps);
    const proc = await starter.next();
    // It takes the stop and never ends.
    proc.print(DONE);
    expect(proc.written).toEqual(['stop\n']);
    clock.advance(9_000);
    expect(proc.killed).toBe(0);
    clock.advance(3_000);
    expect(proc.killed).toBeGreaterThanOrEqual(1);
    const result = await run;
    expect(result).toMatchObject({ ok: false, reason: 'failed', worldRemoved: true });
    expect(fs.under(WORLD)).toEqual([]);
  });

  it('takes the heap size given', async () => {
    const { starter, deps } = await setup({ memoryMb: 4096 });
    const run = upgradeWithServer(WORLD, TARGET, deps);
    const proc = await starter.next();
    expect(starter.commands[0]?.args[0]).toBe('-Xmx4096M');
    proc.exit(1);
    await run;
  });
});
