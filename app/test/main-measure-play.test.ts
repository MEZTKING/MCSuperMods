import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Downloader } from '@msm/interop';
import { createNodeInstallFileSystem } from '@msm/interop/node';
import { strToU8, zipSync } from 'fflate';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createPlayService, type PlayService } from '../src/main/platform/play';
import { createSettingsStore } from '../src/main/platform/settings';
import { InvokeChannels, ipcContract } from '../src/shared/ipc-contract';
import type { PlayInput, PlayMeasureInput } from '../src/shared/platform';
import { type FakeMmcRoot, makeMmcRoot } from './helpers/fake-launchers';

/** Made-up versions; tests never name a real Minecraft version. */
const VERSION = '9.9-msm-test';
const INSTANCE = `MCSuperMods Test (${VERSION})`;
const API_JAR = new TextEncoder().encode('fake fabric api');
const WORLD = 'msm-test-ruby';
const measureSchema = ipcContract[InvokeChannels.playMeasure];

let temp: string;
let prism: FakeMmcRoot;
let service: PlayService;
let clock: number;

const download: Downloader = async (url) =>
  url.endsWith('.sha512')
    ? new TextEncoder().encode(createHash('sha512').update(API_JAR).digest('hex'))
    : API_JAR;

function gameDir(): string {
  return join(prism.instanceDir(INSTANCE), 'minecraft');
}

function devFile(name: string): string {
  return join(gameDir(), 'msm-dev', name);
}

/** Plays the runtime's part: writes `status.json`. */
async function writeStatus(
  state: 'title' | 'world',
  handled: { seq: number; ok: boolean; message?: string } | null,
): Promise<void> {
  await mkdir(join(gameDir(), 'msm-dev'), { recursive: true });
  await writeFile(
    devFile('status.json'),
    `${JSON.stringify({ format: 1, handled, runtime: '1.8.0', state, time: clock, world: state === 'world' ? WORLD : null })}\n`,
  );
}

function playInput(): PlayInput {
  return {
    targetId: 't',
    modId: 'ruby',
    jar: zipSync({
      'fabric.mod.json': strToU8('{"id":"ruby"}'),
      'META-INF/jars/msm_runtime-1.8.0.jar': new Uint8Array([1, 2, 3]),
    }),
    outputs: [{ path: 'data/ruby/function/tick.mcfunction', contents: new Uint8Array([115]) }],
    namespaces: ['ruby'],
    items: [],
  };
}

const measure = (overrides: Partial<PlayMeasureInput> = {}): PlayMeasureInput => ({
  targetId: 't',
  seconds: 10,
  compareWithout: true,
  trace: 'ruby:heavy',
  ...overrides,
});

async function playIntoWorld(): Promise<void> {
  const result = await service.play(playInput());
  expect(result.ok ? 'ok' : result.message).toBe('ok');
  clock += 20_000;
  await writeStatus('world', { seq: 1, ok: true });
}

async function request(): Promise<Record<string, unknown>> {
  return JSON.parse(await readFile(devFile('request.json'), 'utf8'));
}

beforeEach(async () => {
  temp = await mkdtemp(join(tmpdir(), 'msm-measure-play-'));
  clock = 1_000_000;
  prism = await makeMmcRoot(join(temp, 'prism'), { instances: [] });
  await writeFile(join(prism.root, 'prismlauncher'), '#!/bin/sh\n');
  const env = { platform: 'linux', home: join(temp, 'home') };
  const settings = createSettingsStore({ msmHome: join(temp, 'msm-home'), installEnv: env });
  await settings.set({
    launchers: { prismDataDirs: [prism.root], multimcRoots: [], curseForgeRoots: [] },
  });
  service = createPlayService({
    fs: createNodeInstallFileSystem(),
    env,
    settings,
    cacheDir: join(temp, 'downloads'),
    appVersion: async () => '1.4.0-test',
    transpile: async (source) => ({ js: source }),
    download,
    facts: () => ({ mcVersion: VERSION, loader: '0.20.1', api: '0.1.0+9.9' }),
    devFacts: () => ({
      dev: {
        gameRules: {
          advanceTime: 'advance_time',
          advanceWeather: 'advance_weather',
          spawnMobs: 'spawn_mobs',
          keepInventory: 'keep_inventory',
        },
        worldDataFolders: [],
      },
      packFormats: { resource: { major: 97, minor: 1 }, data: { major: 121, minor: 0 } },
    }),
    spawnLauncher: async () => {},
    now: () => clock,
    sleep: async (ms) => {
      clock += ms;
    },
    setInterval: () => 1,
    clearInterval: () => {},
  });
});

afterEach(async () => {
  await rm(temp, { recursive: true, force: true });
});

describe('Play service: Measure in Minecraft (ADR 0154 D7, B1294)', () => {
  it('writes the measure request for the open world and answers its seq', async () => {
    await playIntoWorld();
    expect(measureSchema.request.parse(measure())).toEqual(measure());
    const answer = await service.measure(measure());
    expect(measureSchema.response.parse(answer)).toEqual({ seq: 2 });
    expect(await request()).toEqual({
      action: 'measure',
      assets: false,
      changes: 0,
      compareWithout: true,
      format: 1,
      seconds: 10,
      seq: 2,
      trace: 'ruby:heavy',
    });
    // The file is written with sorted keys, as every dev request.
    const raw = await readFile(devFile('request.json'), 'utf8');
    expect(raw.indexOf('"action"')).toBeLessThan(raw.indexOf('"trace"'));
  });

  it('refuses a second measure while the first is unanswered, and goes on once it is', async () => {
    await playIntoWorld();
    await service.measure(measure({ trace: null }));
    expect(await request()).not.toHaveProperty('trace');
    await expect(service.measure(measure())).rejects.toThrow(
      'A measure is already under way; wait for it to finish.',
    );
    await expect(
      service.runFunction({
        targetId: 't',
        function: 'ruby:build/castle',
        dimension: 'minecraft:overworld',
        position: [0, 64, 0],
      }),
    ).rejects.toThrow('A measure is already under way');
    await writeStatus('world', { seq: 2, ok: true });
    expect(await service.measure(measure())).toEqual({ seq: 3 });
  });

  it('gives up waiting after the game’s own wait and asks again with a later seq', async () => {
    await playIntoWorld();
    await service.measure(measure());
    clock += 141_000;
    await writeStatus('world', { seq: 1, ok: true });
    expect(await service.measure(measure())).toEqual({ seq: 3 });
  });

  it('makes a Reload after an unanswered measure follow its seq', async () => {
    await playIntoWorld();
    await service.measure(measure());
    await writeStatus('world', { seq: 2, ok: false, message: 'A measure lasts 5 to 30 seconds.' });
    const reload = await service.reload({
      targetId: 't',
      modId: 'ruby',
      outputs: [{ path: 'data/ruby/function/tick.mcfunction', contents: new Uint8Array([116]) }],
    });
    expect(reload).toMatchObject({ ok: true, seq: 3 });
  });

  it('refuses without a world, for bad seconds and for another namespace, and writes nothing', async () => {
    await expect(service.measure(measure())).rejects.toThrow(
      'Play’s game is not in a world: press Play, then try again.',
    );
    await playIntoWorld();
    await expect(service.measure(measure({ seconds: 4 }))).rejects.toThrow(
      'A measure lasts 5 to 30 seconds.',
    );
    await expect(service.measure(measure({ trace: 'other:heavy' }))).rejects.toThrow(
      "MCSuperMods only traces your project's own functions, and other:heavy is not one.",
    );
    expect(await readFile(devFile('request.json'), 'utf8').catch(() => null)).toBeNull();
  });

  it('reads the answer of that measure only', async () => {
    await playIntoWorld();
    const { seq } = await service.measure(measure({ trace: null }));
    expect(await service.measureResult('t', seq)).toBeNull();
    const file = {
      formatVersion: 1,
      mcVersion: VERSION,
      notes: [],
      seconds: 10,
      seq,
      targetMs: 50,
      tickFunctions: ['ruby:tick'],
      tickRate: 20,
      withFunctions: { meanMs: 2.5, p95Ms: 3, slowestMs: 7, ticks: 200 },
    };
    await writeFile(devFile('measure.json'), JSON.stringify(file));
    expect((await service.measureResult('t', seq))?.withFunctions.meanMs).toBe(2.5);
    expect(await service.measureResult('t', seq + 1)).toBeNull();
    const result = ipcContract[InvokeChannels.playMeasureResult];
    expect(result.request.safeParse({ targetId: 't', seq }).success).toBe(true);
  });
});
