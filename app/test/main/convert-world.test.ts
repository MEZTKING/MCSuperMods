/**
 * Convert a world's main service (B1145) over scratch folders: every `convertWorld:*` channel
 * through the IPC handlers and their schemas, each refusal, a whole run with a converter that
 * the test plays, and the jobs process's protocol in this thread. The converter's release here
 * is a made-up jar with its own checksum; the real one is run by B1148's parity job. Every
 * world is made by the test.
 */
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import {
  emptyDimensionCounts,
  type FindJavaResult,
  type StartProcess,
  type WorldCounts,
  type WorldLockFileSystem,
  writeBedrockLevelDat,
} from '@msm/interop';
import type { ConversionFacts } from '@msm/plugin-api';
import { builtInTargets, defaultTargetId } from '@msm/targets';
import { NbtCompound, NbtFile, NbtInt, NbtString } from 'deepslate/nbt';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { readJobFacts } from '../../src/main/convert-world/job-facts';
import type { ConvertCounters } from '../../src/main/convert-world/jobs';
import {
  createJobsClient,
  type JobsChild,
  type JobsClient,
} from '../../src/main/convert-world/jobs-client';
import type { ConvertJobRequest, FromJobs, ToJobs } from '../../src/main/convert-world/protocol';
import { detectSource, type RouteTarget, routesFor } from '../../src/main/convert-world/routes';
import { serveJobs } from '../../src/main/convert-world/serve';
import { convertWorldChannels } from '../../src/main/convert-world/smoke';
import { createIpcHandlers } from '../../src/main/ipc';
import {
  type ConvertWorldDeps,
  type ConvertWorldService,
  createConvertWorldService,
} from '../../src/main/platform/convert-world';
import type { MainPlatform } from '../../src/main/platform/node-platform';
import type {
  ConvertWorldPlan,
  ConvertWorldProgress,
  ConvertWorldReport,
} from '../../src/shared/convert-world';
import { type InvokeChannel, InvokeChannels, ipcContract } from '../../src/shared/ipc-contract';

const OVERWORLD = 'minecraft:overworld';
const PLAYER = '0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0';
const FAKE_JAR = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2, 3, 4, 5, 6, 7, 8]);
const sha256 = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex');

let realTargets: RouteTarget[];

beforeAll(async () => {
  realTargets = [];
  for (const { target } of builtInTargets) {
    if (target.loadConversionFacts === undefined || target.fabric === undefined) continue;
    const loadBuilding = target.loadBuildingFacts;
    realTargets.push({
      id: target.id,
      mcVersion: target.mcVersion,
      java: target.java,
      loader: target.fabric.loader,
      facts: await target.loadConversionFacts(),
      ...(loadBuilding === undefined ? {} : { save: async () => (await loadBuilding()).save }),
    });
  }
});

/** The targets with a made-up converter release whose jar the test's download gives. */
function testTargets(): RouteTarget[] {
  return realTargets.map((target) => ({
    ...target,
    facts: {
      ...target.facts,
      chunker: {
        ...target.facts.chunker,
        url: 'https://converter.test/chunker.jar',
        hosts: ['converter.test'],
        size: FAKE_JAR.length,
        sha256: sha256(FAKE_JAR),
      },
    } satisfies ConversionFacts,
  }));
}

const target = (id: string): RouteTarget => {
  const found = realTargets.find((candidate) => candidate.id === id);
  if (found === undefined) throw new Error(`no target ${id}`);
  return found;
};
const ownId = (): string =>
  (realTargets.find((candidate) => candidate.facts.formats.javaIsOwn) as RouteTarget).id;
const newerId = (): string =>
  (realTargets.find((candidate) => !candidate.facts.formats.javaIsOwn) as RouteTarget).id;

// ---------------------------------------------------------------------------------------------
// Worlds the tests make
// ---------------------------------------------------------------------------------------------

async function javaWorld(
  dir: string,
  options: {
    name?: string;
    dataVersion?: number;
    versionName?: string;
    region?: string;
    bare?: boolean;
  } = {},
): Promise<void> {
  await mkdir(dir, { recursive: true });
  const data = new NbtCompound();
  data.set('LevelName', new NbtString(options.name ?? 'New World'));
  data.set(
    'DataVersion',
    new NbtInt(options.dataVersion ?? target(ownId()).facts.save.dataVersion),
  );
  const version = new NbtCompound();
  version.set('Name', new NbtString(options.versionName ?? target(ownId()).mcVersion));
  data.set('Version', version);
  const file = NbtFile.create({ compression: 'gzip' });
  file.root.set('Data', data);
  await writeFile(join(dir, 'level.dat'), file.write());
  if (options.bare === true) return;
  await mkdir(join(dir, 'datapacks', 'pack'), { recursive: true });
  await writeFile(join(dir, 'datapacks', 'pack', 'pack.mcmeta'), '{"pack":{}}');
  await mkdir(join(dir, 'players', 'data'), { recursive: true });
  await writeFile(join(dir, 'players', 'data', `${PLAYER}.dat`), 'p');
  if (options.region !== undefined) {
    await mkdir(join(dir, 'region'), { recursive: true });
    await writeFile(join(dir, 'region', options.region), new Uint8Array(0));
  }
}

async function bedrockWorld(dir: string, version: number[], name = 'Bedrock World'): Promise<void> {
  await mkdir(join(dir, 'db'), { recursive: true });
  const root = {
    t: 10 as const,
    v: {
      LevelName: { t: 8 as const, v: name },
      lastOpenedWithVersion: {
        t: 9 as const,
        of: 3,
        v: [...version, 0, 0].slice(0, 5).map((part) => ({ t: 3 as const, v: part })),
      },
    },
  };
  await writeFile(join(dir, 'level.dat'), writeBedrockLevelDat(10, root));
  await writeFile(join(dir, 'db', 'CURRENT'), 'MANIFEST-000001\n');
}

/** Every file under `dir` with its SHA-1, by relative path. */
async function snapshot(dir: string): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  const walk = async (folder: string): Promise<void> => {
    for (const entry of await readdir(folder, { withFileTypes: true })) {
      const path = join(folder, entry.name);
      if (entry.isDirectory()) await walk(path);
      else
        out[relative(dir, path)] = createHash('sha1')
          .update(await readFile(path))
          .digest('hex');
    }
  };
  await walk(dir);
  return out;
}

async function exists(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

function counts(blocks: Record<string, number>, edition: 'java' | 'bedrock' = 'java'): WorldCounts {
  return {
    edition,
    dimensions: [
      {
        ...emptyDimensionCounts(OVERWORLD),
        chunks: 4,
        comparedChunks: 4,
        blocks,
        entities: { 'minecraft:cow': 2 },
      },
    ],
    players: 1,
    maps: 0,
    otherEntities: {},
    has: { datapacks: true, scoreboard: false, structureStarts: false },
    sampled: null,
  };
}

// ---------------------------------------------------------------------------------------------
// The doubles: the jobs, the converter, Java
// ---------------------------------------------------------------------------------------------

interface FakeJobs extends JobsClient {
  calls: ConvertJobRequest[];
  sourceCounts: WorldCounts;
}

function fakeJobs(sourceCounts: WorldCounts): FakeJobs {
  const calls: ConvertJobRequest[] = [];
  const jobs: FakeJobs = {
    calls,
    sourceCounts,
    async run(request) {
      calls.push(request);
      switch (request.type) {
        case 'ping':
          return { pid: 1, heapLimitMb: 4096 } as never;
        case 'count':
          return { counts: jobs.sourceCounts, positions: null } as never;
        case 'droppedProperties':
          return { rows: [] } as never;
        case 'report':
          return {
            text: `MSM conversion report\nFrom ${request.input.source.version} to ${request.input.result.version}\n`,
            summary: { from: request.input.source.version, to: request.input.result.version },
          } as never;
        case 'unpack':
          await bedrockWorld(request.into, [1, 26, 0], 'Packed');
          return { totalBytes: 10, files: 2 } as never;
        case 'pack':
          await writeFile(request.out, FAKE_JAR);
          return { bytes: FAKE_JAR.length } as never;
      }
      throw new Error('not a job');
    },
    dispose() {},
  };
  return jobs;
}

type Behaviour = 'done' | 'fail' | 'hang';

interface FakeConverter {
  start: StartProcess;
  started: string[][];
  behaviour: Behaviour;
  lines: number;
}

/** A converter that prints the facts' lines and writes a world of the format asked for. */
function fakeConverter(behaviour: Behaviour = 'done'): FakeConverter {
  const converter: FakeConverter = {
    started: [],
    behaviour,
    lines: 5,
    start: async (command) => {
      converter.started.push(command.args);
      const output = command.args[command.args.indexOf('-o') + 1] as string;
      const format = command.args[command.args.indexOf('-f') + 1] as string;
      let listener: (text: string) => void = () => {};
      let finish: (value: { code: number | null }) => void = () => {};
      const exited = new Promise<{ code: number | null }>((resolve) => {
        finish = resolve;
      });
      const run = async (): Promise<void> => {
        listener(
          `Converting from Java 26.3 to ${format.startsWith('BEDROCK') ? 'Bedrock 1.26.60' : 'Java 26.3'}\n`,
        );
        if (converter.behaviour === 'hang') return;
        for (let i = 1; i <= converter.lines; i++) {
          listener(`${((i / converter.lines) * 100).toFixed(2)}%\n`);
        }
        if (converter.behaviour === 'fail') {
          listener('Failed with exception\njava.lang.IllegalStateException: broken chunk\n');
          finish({ code: 1 });
          return;
        }
        if (format.startsWith('BEDROCK')) await bedrockWorld(output, [1, 26, 60], 'Out');
        else await javaWorld(output, { name: 'Out', bare: true });
        listener('Conversion complete! Took 0h 0m 1s 5ms\n');
        finish({ code: 0 });
      };
      setTimeout(() => void run(), 5);
      return {
        onOutput(next) {
          listener = next;
        },
        exited,
        write() {},
        kill() {
          finish({ code: null });
        },
      };
    },
  };
  return converter;
}

const javaFound = (version = 25): FindJavaResult => ({
  ok: true,
  java: {
    home: '/java',
    program: '/java/bin/java',
    major: version,
    version: String(version),
    source: 'path',
  },
  candidates: [],
});
const noJava: FindJavaResult = {
  ok: false,
  code: 'server.no-java',
  message: 'No Java was found on this computer.',
  candidates: [],
};

// ---------------------------------------------------------------------------------------------
// The setting
// ---------------------------------------------------------------------------------------------

let temp: string;
let msmHome: string;
let gameDir: string;
let saves: string;
let elsewhere: string;
let service: ConvertWorldService | null;

beforeEach(async () => {
  temp = await mkdtemp(join(tmpdir(), 'msm-convert-'));
  msmHome = join(temp, 'msm');
  gameDir = join(temp, 'minecraft');
  saves = join(gameDir, 'saves');
  elsewhere = join(temp, 'elsewhere');
  await mkdir(saves, { recursive: true });
  await mkdir(elsewhere, { recursive: true });
  await mkdir(msmHome, { recursive: true });
  service = null;
});

afterEach(async () => {
  service?.dispose();
  await rm(temp, { recursive: true, force: true });
});

interface Made {
  service: ConvertWorldService;
  jobs: FakeJobs;
  converter: FakeConverter;
  call<C extends InvokeChannel>(channel: C, request: unknown): Promise<unknown>;
  shown: string[];
}

function make(
  overrides: Partial<ConvertWorldDeps> & {
    blocks?: Record<string, number>;
    behaviour?: Behaviour;
  } = {},
): Made {
  const jobs = fakeJobs(counts(overrides.blocks ?? { 'minecraft:stone': 100 }));
  const converter = fakeConverter(overrides.behaviour ?? 'done');
  const shown: string[] = [];
  const location = {
    ref: { launcher: 'official' as const, root: gameDir, instance: '' },
    id: 'official',
    displayName: 'Minecraft',
    mcVersion: null,
    loader: null,
    gameDir,
    modsDir: null,
    instanceDir: null,
    problems: [],
  };
  const made = createConvertWorldService({
    msmHome,
    cacheDir: join(msmHome, 'cache', 'downloads'),
    locations: {
      resolve: async () => ({ locations: [location], selected: location, targetMissing: false }),
    },
    settings: { backupSettings: async () => ({ beforeInstall: false, keep: 3 }) },
    dialogs: {
      pickDirectory: async () => elsewhere,
      openFiles: async () => [],
      saveFilePath: async () => join(elsewhere, 'out.mcworld'),
    },
    showItemInFolder: (path) => shown.push(path),
    javaEnv: { platform: process.platform, home: temp },
    findJava: async () => javaFound(),
    download: async () => FAKE_JAR,
    start: converter.start,
    jobs,
    targets: async () => testTargets(),
    defaultTargetId,
    bedrockEnv: { platform: 'linux' },
    freeBytes: async () => 1024 ** 4,
    memoryBytes: () => 16 * 1024 ** 3,
    ...overrides,
  });
  service = made;
  const handlers = createIpcHandlers(
    { convertWorld: made } as unknown as MainPlatform,
    {} as never,
    {} as never,
    {} as never,
  );
  const call = async (channel: InvokeChannel, request: unknown): Promise<unknown> => {
    const contract = ipcContract[channel];
    const handler = handlers[channel] as (req: unknown, context: unknown) => Promise<unknown>;
    const answer = await handler(contract.request.parse(request), {
      sendProgress() {},
      sender: {},
    });
    return contract.response.parse(answer);
  };
  return { service: made, jobs, converter, call, shown };
}

async function waitForEnd(made: Made, run: string): Promise<ConvertWorldReport> {
  for (let i = 0; i < 400; i++) {
    const report = (await made.call(InvokeChannels.convertWorldReport, {
      run,
    })) as ConvertWorldReport;
    if (report.state !== 'running') return report;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  throw new Error('the run did not end');
}

async function planFor(
  made: Made,
  request: Record<string, unknown> = {},
): Promise<ConvertWorldPlan> {
  const listed = (await made.call(InvokeChannels.convertWorldListSources, undefined)) as {
    sources: { id: string }[];
  };
  const source = listed.sources[0];
  if (source === undefined) throw new Error('no source');
  const answer = (await made.call(InvokeChannels.convertWorldPlan, {
    source: source.id,
    ...request,
  })) as { ok: true; plan: ConvertWorldPlan } | { ok: false; code: string; message: string };
  if (!answer.ok) throw new Error(`${answer.code}: ${answer.message}`);
  return answer.plan;
}

const scratchEmpty = async (): Promise<boolean> => {
  const dir = join(msmHome, 'convert-scratch');
  return !(await exists(dir)) || (await readdir(dir)).length === 0;
};

// ---------------------------------------------------------------------------------------------
// The tests
// ---------------------------------------------------------------------------------------------

describe('Convert a world: sources and plans', () => {
  it('serves seven channels, and lists a game folder’s worlds, its saves and the converter’s licence', async () => {
    expect(convertWorldChannels()).toEqual([
      'convertWorld:listSources',
      'convertWorld:plan',
      'convertWorld:start',
      'convertWorld:progress',
      'convertWorld:cancel',
      'convertWorld:report',
      'convertWorld:openResult',
    ]);
    await javaWorld(join(saves, 'Home'), { name: 'Home' });
    await mkdir(join(saves, 'not a world'));
    const made = make();
    const listed = (await made.call(InvokeChannels.convertWorldListSources, undefined)) as {
      sources: { id: string; name: string; edition: string; kind: string; version: string }[];
      destinations: { id: string; kind: string }[];
      converter: { licence: string; copyright: string; downloaded: boolean };
    };
    expect(listed.sources).toHaveLength(1);
    expect(listed.sources[0]).toMatchObject({ name: 'Home', edition: 'java', kind: 'game' });
    expect(listed.destinations).toEqual([
      { id: 'saves:official', kind: 'saves', edition: 'java', name: 'Minecraft' },
    ]);
    expect(listed.converter).toMatchObject({
      licence: 'MIT',
      copyright: 'Copyright (c) 2024 Hive Games',
      downloaded: false,
    });
  });

  it('adds a chosen Bedrock folder, and says why a chosen folder is not a world', async () => {
    await bedrockWorld(join(elsewhere, 'abc='), [1, 26, 30], 'Island');
    let picked = join(elsewhere, 'abc=');
    const made = make({
      dialogs: {
        pickDirectory: async () => picked,
        openFiles: async () => [],
        saveFilePath: async () => null,
      },
    });
    const chosen = (await made.call(InvokeChannels.convertWorldListSources, {
      choose: 'folder',
    })) as {
      sources: { id: string; name: string; edition: string; version: string }[];
      chosen: string;
    };
    expect(chosen.sources.find((source) => source.id === chosen.chosen)).toMatchObject({
      name: 'Island',
      edition: 'bedrock',
      version: 'Bedrock 1.26.30',
    });
    picked = temp;
    const refused = (await made.call(InvokeChannels.convertWorldListSources, {
      choose: 'folder',
    })) as {
      chosen: null;
      chosenProblem: string;
    };
    expect(refused.chosen).toBeNull();
    expect(refused.chosenProblem).toContain('no level.dat');
  });

  it('plans Java to Bedrock: the routes from the facts, one run, the heap and what will not come along', async () => {
    await javaWorld(join(saves, 'Home'), { name: 'Home' });
    const made = make();
    const plan = await planFor(made, { player: PLAYER, where: { kind: 'folder' } });
    const own = target(ownId()).facts.formats;
    expect(plan.route).toBe(`format:${own.bedrock.format}`);
    expect(plan.routes.find((route) => route.default)?.name).toBe(own.bedrock.name);
    expect(
      plan.routes.some((route) => route.id === `java:${newerId()}` && route.how === 'game'),
    ).toBe(true);
    expect(plan.routes.some((route) => route.id === `java:${ownId()}`)).toBe(false);
    expect(plan.routes.filter((route) => route.older).length).toBe(
      own.olderBedrock.length + own.olderJava.length,
    );
    expect(plan.runs).toBe(1);
    expect(plan.upgrade).toBe(false);
    expect(plan.heap).toEqual({
      megabytes: target(ownId()).facts.run.heap.megabytes,
      mayBeTooLarge: false,
    });
    expect(plan.where).toMatchObject({ kind: 'folder', path: elsewhere });
    expect(plan.canStart).toBe(true);
    expect(plan.downloadsConverter).toBe(true);
    expect(plan.willNotComeAlong.length).toBeGreaterThan(0);
    expect(plan.space.neededBytes).toBe(
      plan.space.worldBytes * target(ownId()).facts.run.freeSpaceFactor,
    );
    // The plan counted the world once, in the jobs process, sampled past the facts' limit.
    expect(made.jobs.calls.filter((call) => call.type === 'count')).toEqual([
      expect.objectContaining({
        type: 'count',
        edition: 'java',
        facts: expect.objectContaining({ targetId: ownId() }),
        sample: true,
      }),
    ]);
  });

  it('maps a project’s block by its look and a mod’s block to the catch-all, in two runs to Bedrock', async () => {
    await javaWorld(join(saves, 'Home'));
    const made = make({
      blocks: { 'minecraft:stone': 10, 'ruby:ruby_bricks': 40, 'other:thing': 2 },
    });
    const plan = await planFor(made, {
      projectBlocks: [{ id: 'ruby:ruby_bricks', look: 'minecraft:red_nether_bricks' }],
    });
    expect(plan.mapping).toEqual([
      { from: 'ruby:ruby_bricks', to: 'minecraft:red_nether_bricks', count: 40, reason: 'project' },
      {
        from: 'other:thing',
        to: target(ownId()).facts.standIns.unknownBlock,
        count: 2,
        reason: 'unknown-mod',
      },
    ]);
    expect(plan.runs).toBe(2);
  });

  it('reads a 26.4 world with 26.4’s facts: its stand-ins, the approximate note and the step back', async () => {
    const newer = target(newerId());
    const [standIn] = Object.entries(newer.facts.standIns.blocks);
    if (standIn === undefined) throw new Error('26.4 has no stand-ins');
    await javaWorld(join(saves, 'New'), {
      dataVersion: newer.facts.save.dataVersion,
      versionName: newer.mcVersion,
    });
    const made = make({ blocks: { [standIn[0]]: 7 } });
    const plan = await planFor(made);
    expect(plan.source.version).toBe(`Java ${newer.mcVersion}`);
    expect(plan.mapping).toEqual([
      { from: standIn[0], to: standIn[1].to, count: 7, reason: 'stand-in' },
    ]);
    expect(plan.notes.some((note) => note.includes('approximate'))).toBe(true);
    expect(plan.routes.find((route) => route.id === `java:${ownId()}`)?.how).toBe('converter');
    expect(plan.routes.some((route) => route.id === `java:${newerId()}`)).toBe(false);
    expect(made.jobs.calls.some((call) => call.type === 'droppedProperties')).toBe(true);
  });

  it('asks which player is you for a world that names none', async () => {
    await javaWorld(join(saves, 'Server'));
    const made = make();
    const plan = await planFor(made);
    expect(plan.players.map((player) => player.uuid)).toEqual([PLAYER]);
    expect(plan.needsPlayer).toBe(true);
    expect(plan.problems.map((problem) => problem.code)).toContain('needs-player');
    const chosen = await planFor(made, { player: PLAYER });
    expect(chosen.needsPlayer).toBe(false);
    expect(chosen.player).toBe(PLAYER);
  });

  it('refuses a world the game has open', async () => {
    await javaWorld(join(saves, 'Open'));
    await writeFile(join(saves, 'Open', 'session.lock'), 'x');
    const held: WorldLockFileSystem = {
      platform: 'win32',
      inode: async () => 1,
      readFile: async (path) => {
        if (path.endsWith('session.lock'))
          throw Object.assign(new Error('busy'), { code: 'EBUSY' });
        return null;
      },
    };
    const made = make({ lock: held });
    const listed = (await made.call(InvokeChannels.convertWorldListSources, undefined)) as {
      sources: { id: string }[];
    };
    const answer = await made.call(InvokeChannels.convertWorldPlan, {
      source: listed.sources[0]?.id,
    });
    expect(answer).toMatchObject({ ok: false, code: 'world-open' });
    expect(made.jobs.calls).toEqual([]);
  });

  it('refuses a version newer than every target, and a Bedrock version past the newest format', async () => {
    await javaWorld(join(saves, 'Future'), { dataVersion: 999_999, versionName: '99.1' });
    const made = make();
    const listed = (await made.call(InvokeChannels.convertWorldListSources, undefined)) as {
      sources: { id: string }[];
    };
    expect(
      await made.call(InvokeChannels.convertWorldPlan, { source: listed.sources[0]?.id }),
    ).toMatchObject({ ok: false, code: 'unsupported-version' });
    const own = target(ownId());
    const detected = detectSource(
      { edition: 'bedrock', version: [1, 99, 0], versionName: '1.99.0' },
      [own],
    );
    expect(detected.ok).toBe(false);
    const old = detectSource({ edition: 'bedrock', version: [1, 2, 0], versionName: '1.2.0' }, [
      own,
    ]);
    expect(old.ok).toBe(false);
  });

  it('says when there is no Java of the converter’s release, and refuses to start', async () => {
    await javaWorld(join(saves, 'Home'));
    const made = make({ findJava: async () => noJava });
    const plan = await planFor(made, { player: PLAYER, where: { kind: 'folder' } });
    expect(plan.canStart).toBe(false);
    expect(plan.problems[0]?.code).toBe('no-java');
    expect(plan.problems[0]?.message).toContain(`Java ${target(ownId()).facts.chunker.minJava}`);
    expect(await made.call(InvokeChannels.convertWorldStart, { plan: plan.id })).toMatchObject({
      ok: false,
      code: 'no-java',
    });
  });

  it('says when there is not enough space, and refuses to start', async () => {
    await javaWorld(join(saves, 'Home'));
    const made = make({ freeBytes: async () => 10 });
    const plan = await planFor(made, { player: PLAYER, where: { kind: 'folder' } });
    expect(plan.problems.map((problem) => problem.code)).toEqual(['no-space']);
    expect(await made.call(InvokeChannels.convertWorldStart, { plan: plan.id })).toMatchObject({
      ok: false,
      code: 'no-space',
    });
  });

  it('offers an older Java world the game’s own upgrade, which needs the EULA', async () => {
    await javaWorld(join(saves, 'Old'), { dataVersion: 3465, versionName: '1.20.1' });
    const made = make();
    const plan = await planFor(made, {
      route: `java:${ownId()}`,
      where: { kind: 'destination', destination: 'saves:official' },
    });
    expect(plan.source.version).toBe('Java 1.20.1');
    expect(plan.runs).toBe(0);
    expect(plan.upgrade).toBe(true);
    expect(plan.eulaNeeded).toBe(true);
    expect(plan.routes.find((route) => route.id === `java:${ownId()}`)?.how).toBe('game');
    expect(await made.call(InvokeChannels.convertWorldStart, { plan: plan.id })).toMatchObject({
      ok: false,
      code: 'eula-needed',
    });
  });

  it('routes a Bedrock world to Java, and to the newer target through the game', () => {
    const detected = detectSource(
      { edition: 'bedrock', version: [1, 26, 60], versionName: '1.26.60' },
      realTargets,
    );
    if (!detected.ok) throw new Error(detected.message);
    const routes = routesFor(detected, realTargets, ownId());
    expect(routes.find((route) => route.default)?.id).toBe(`java:${ownId()}`);
    expect(routes.find((route) => route.id === `java:${newerId()}`)?.how).toBe(
      'converter-and-game',
    );
    expect(
      routes.some((route) => route.id === `format:${target(ownId()).facts.formats.bedrock.format}`),
    ).toBe(false);
  });
});

describe('Convert a world: runs', () => {
  it('converts a Java world to Bedrock: backup, copy, run, report, then the result in place; the source unchanged', async () => {
    const world = join(saves, 'Home');
    await javaWorld(world, { name: 'Home', region: 'r.0.0.mca' });
    const before = await snapshot(world);
    const made = make();
    const events: ConvertWorldProgress[] = [];
    made.service.onProgress((progress) => events.push(progress));
    const plan = await planFor(made, {
      where: { kind: 'folder' },
      player: PLAYER,
    });
    const started = (await made.call(InvokeChannels.convertWorldStart, { plan: plan.id })) as {
      ok: true;
      run: string;
    };
    expect(started.ok).toBe(true);
    const report = await waitForEnd(made, started.run);
    expect(report).toMatchObject({ state: 'done' });
    if (report.state !== 'done') throw new Error('not done');
    expect(report.result.kind).toBe('folder');
    expect(report.result.path).toBe(join(elsewhere, 'Home (Bedrock 1.26.60)'));
    expect(await readFile(join(report.result.path, 'MSM conversion report.txt'), 'utf8')).toContain(
      'MSM conversion report',
    );
    expect(report.backup).toMatch(/\.zip$/);
    expect(await exists(report.backup as string)).toBe(true);
    expect(await snapshot(world)).toEqual(before);
    expect(await scratchEmpty()).toBe(true);
    // The converter: the copy in, a new folder out, the settings spelt out, Java's heap set.
    const [args] = made.converter.started;
    expect(args?.[0]).toBe(`-Xmx${plan.heap?.megabytes}m`);
    expect(args?.[args.indexOf('-f') + 1]).toBe(target(ownId()).facts.formats.bedrock.format);
    expect(args?.[args.indexOf('-i') + 1]).not.toBe(world);
    // The result was counted over the same world's sample, and the report written by the job.
    expect(made.jobs.calls.map((call) => call.type)).toEqual(['count', 'count', 'report']);
    // Progress: the run ended as done, its heartbeat only went up.
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(events.at(-1)?.step).toBe('done');
    const runEvents = events.filter((event) => event.id === started.run);
    for (let i = 1; i < runEvents.length; i++) {
      expect(runEvents[i]?.beat).toBeGreaterThanOrEqual(runEvents[i - 1]?.beat ?? 0);
    }
    expect(
      await made.call(InvokeChannels.convertWorldOpenResult, { run: started.run, what: 'folder' }),
    ).toEqual({ ok: true });
    expect(made.shown).toEqual([report.result.path]);
  });

  it('copies the data packs on a Java to Java run, and names the result', async () => {
    const newer = target(newerId());
    await javaWorld(join(saves, 'New'), {
      name: 'New',
      dataVersion: newer.facts.save.dataVersion,
      versionName: newer.mcVersion,
    });
    const made = make();
    const plan = await planFor(made, {
      route: `java:${ownId()}`,
      where: { kind: 'destination', destination: 'saves:official' },
      player: PLAYER,
    });
    const started = (await made.call(InvokeChannels.convertWorldStart, { plan: plan.id })) as {
      run: string;
    };
    const report = await waitForEnd(made, started.run);
    if (report.state !== 'done') throw new Error(JSON.stringify(report));
    expect(report.result.path).toBe(join(saves, `New (Java ${target(ownId()).mcVersion})`));
    expect(await exists(join(report.result.path, 'datapacks', 'pack', 'pack.mcmeta'))).toBe(true);
    const level = NbtFile.read(
      new Uint8Array(await readFile(join(report.result.path, 'level.dat'))),
    );
    expect(level.root.getCompound('Data').getString('LevelName')).toBe(
      `New (Java ${target(ownId()).mcVersion})`,
    );
  });

  it('a failed run leaves no result and no scratch folder, and keeps the console’s last lines', async () => {
    await javaWorld(join(saves, 'Home'));
    const made = make({ behaviour: 'fail' });
    const plan = await planFor(made, {
      where: { kind: 'folder' },
      player: PLAYER,
    });
    const started = (await made.call(InvokeChannels.convertWorldStart, { plan: plan.id })) as {
      run: string;
    };
    const report = await waitForEnd(made, started.run);
    expect(report).toMatchObject({ state: 'failed', code: 'failed' });
    if (report.state !== 'failed') throw new Error('not failed');
    expect(report.lastLines.join('\n')).toContain('broken chunk');
    expect(await readdir(elsewhere)).toEqual([]);
    expect(await scratchEmpty()).toBe(true);
    expect(
      await made.call(InvokeChannels.convertWorldOpenResult, { run: started.run, what: 'report' }),
    ).toEqual({ ok: false });
  });

  it('refuses a downloaded converter whose checksum is wrong, and keeps nothing', async () => {
    await javaWorld(join(saves, 'Home'));
    const made = make({
      download: async () => new Uint8Array([0x50, 0x4b, 0x03, 0x04, 9, 9, 9, 9, 9, 9, 9, 9]),
    });
    const plan = await planFor(made, {
      where: { kind: 'folder' },
      player: PLAYER,
    });
    const started = (await made.call(InvokeChannels.convertWorldStart, { plan: plan.id })) as {
      run: string;
    };
    const report = await waitForEnd(made, started.run);
    expect(report).toMatchObject({ state: 'failed', code: 'failed' });
    expect(made.converter.started).toEqual([]);
    expect(await readdir(elsewhere)).toEqual([]);
    expect(await scratchEmpty()).toBe(true);
    const cache = join(msmHome, 'cache', 'downloads', 'chunker');
    const kept = (await exists(cache)) ? await readdir(cache, { recursive: true }) : [];
    expect(kept.filter((name) => String(name).endsWith('.jar'))).toEqual([]);
  });

  it('cancels a run while the converter works; one run at a time', async () => {
    await javaWorld(join(saves, 'Home'));
    const made = make({ behaviour: 'hang' });
    const plan = await planFor(made, {
      where: { kind: 'folder' },
      player: PLAYER,
    });
    const second = await planFor(made, {
      where: { kind: 'folder' },
      player: PLAYER,
    });
    const started = (await made.call(InvokeChannels.convertWorldStart, { plan: plan.id })) as {
      run: string;
    };
    expect(await made.call(InvokeChannels.convertWorldStart, { plan: second.id })).toMatchObject({
      ok: false,
      code: 'busy',
    });
    for (let i = 0; i < 200 && made.converter.started.length === 0; i++) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    const progress = (await made.call(InvokeChannels.convertWorldProgress, {
      id: started.run,
    })) as ConvertWorldProgress;
    expect(progress.step).toBe('converting');
    expect(await made.call(InvokeChannels.convertWorldCancel, { id: started.run })).toEqual({
      ok: true,
    });
    const report = await waitForEnd(made, started.run);
    expect(report).toMatchObject({ state: 'cancelled', code: 'cancelled' });
    expect(await readdir(elsewhere)).toEqual([]);
    expect(await scratchEmpty()).toBe(true);
    expect(await made.call(InvokeChannels.convertWorldCancel, { id: 'run-nothing' })).toEqual({
      ok: false,
    });
  });

  it('sends at most ten progress events a second', async () => {
    await javaWorld(join(saves, 'Home'));
    const made = make();
    made.converter.lines = 400;
    const times: number[] = [];
    made.service.onProgress(() => times.push(Date.now()));
    const plan = await planFor(made, {
      where: { kind: 'folder' },
      player: PLAYER,
    });
    const started = (await made.call(InvokeChannels.convertWorldStart, { plan: plan.id })) as {
      run: string;
    };
    await waitForEnd(made, started.run);
    await new Promise((resolve) => setTimeout(resolve, 300));
    for (let i = 1; i < times.length; i++) {
      expect((times[i] as number) - (times[i - 1] as number)).toBeGreaterThanOrEqual(90);
    }
  });

  it('packs a Bedrock result as a .mcworld file with the report beside it', async () => {
    await javaWorld(join(saves, 'Home'), { name: 'Home' });
    const made = make();
    const plan = await planFor(made, {
      where: { kind: 'mcworld' },
      player: PLAYER,
    });
    expect(plan.where).toMatchObject({ kind: 'mcworld', path: join(elsewhere, 'out.mcworld') });
    const started = (await made.call(InvokeChannels.convertWorldStart, { plan: plan.id })) as {
      run: string;
    };
    const report = await waitForEnd(made, started.run);
    if (report.state !== 'done') throw new Error(JSON.stringify(report));
    expect(report.result).toMatchObject({ kind: 'mcworld', path: join(elsewhere, 'out.mcworld') });
    expect((await readdir(elsewhere)).sort()).toEqual([
      'out - MSM conversion report.txt',
      'out.mcworld',
    ]);
    expect(made.jobs.calls.some((call) => call.type === 'pack')).toBe(true);
  });

  it('answers report for a run it does not know', async () => {
    const made = make();
    expect(
      await made.call(InvokeChannels.convertWorldReport, { run: 'run-unknown' }),
    ).toMatchObject({
      state: 'failed',
      code: 'unknown-plan',
    });
    expect(
      await made.call(InvokeChannels.convertWorldStart, { plan: 'plan-unknown' }),
    ).toMatchObject({ ok: false, code: 'unknown-plan' });
    expect(await made.call(InvokeChannels.convertWorldPlan, { source: 'game:x/y' })).toMatchObject({
      ok: false,
      code: 'unknown-source',
    });
  });
});

describe('Convert a world: the jobs process', () => {
  /** A child that serves jobs in this thread, its messages cloned as a process's are. */
  function inProcessChild(counters?: ConvertCounters): JobsChild {
    const toParent: ((message: FromJobs) => void)[] = [];
    const toChild: ((event: { data: ToJobs }) => void)[] = [];
    serveJobs(
      {
        on: (_event, listener) => toChild.push(listener),
        postMessage: (message) => {
          const copy = structuredClone(message);
          setTimeout(() => {
            for (const listener of toParent) listener(copy);
          }, 0);
        },
      },
      counters === undefined ? {} : { counters },
    );
    return {
      postMessage: (message) => {
        const copy = structuredClone(message);
        setTimeout(() => {
          for (const listener of toChild) listener({ data: copy });
        }, 0);
      },
      onMessage: (listener) => toParent.push(listener),
      onExit: () => {},
      kill: () => {},
    };
  }

  it('answers a ping and counts a Java world with the built-in facts', async () => {
    const client = createJobsClient(async () => inProcessChild());
    try {
      expect((await client.run({ type: 'ping' })).pid).toBe(process.pid);
      const world = join(temp, 'counted');
      await javaWorld(world);
      const counted = await client.run({
        type: 'count',
        world,
        edition: 'java',
        facts: await readJobFacts(target(ownId())),
      });
      expect(counted.counts.edition).toBe('java');
      expect(counted.counts.dimensions.map((dimension) => dimension.chunks)).toEqual([0, 0, 0]);
    } finally {
      client.dispose();
    }
  });

  it('cancels a job, and rejects what waits when the process ends', async () => {
    let exit: (code: number | null) => void = () => {};
    const child: JobsChild = {
      postMessage: () => {},
      onMessage: () => {},
      onExit: (listener) => {
        exit = listener;
      },
      kill: () => {},
    };
    const client = createJobsClient(async () => child);
    const waiting = client.run({ type: 'ping' });
    await new Promise((resolve) => setTimeout(resolve, 5));
    exit(134);
    await expect(waiting).rejects.toThrow('too large');
    const controller = new AbortController();
    controller.abort();
    await expect(client.run({ type: 'ping' }, { signal: controller.signal })).rejects.toThrow(
      'stopped',
    );
    client.dispose();
  });
});
