import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, normalize, sep } from 'node:path';
import {
  type Downloader,
  type InstallFileSystem,
  parseDevRequest,
  parseInstalledDevRecord,
  parsePlayRequest,
} from '@msm/interop';
import { createNodeInstallFileSystem } from '@msm/interop/node';
import { strToU8, zipSync } from 'fflate';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CHANGED_COPY_RECORD_FILE,
  CHANGED_COPY_RESTART_TEXT,
  CLOSE_MINECRAFT_MESSAGE,
  createPlayService,
  type PlayService,
  restartReasonText,
  type TargetDevFacts,
} from '../../src/main/platform/play';
import { createSettingsStore, type SettingsStore } from '../../src/main/platform/settings';
import { isPlayStatusPayload } from '../../src/shared/ipc-channels';
import { InvokeChannels, ipcContract, playStatusSchema } from '../../src/shared/ipc-contract';
import type { PlayInput, PlayOutputFile } from '../../src/shared/platform';
import { type FakeMmcRoot, makeMmcRoot } from '../helpers/fake-launchers';

/** Made-up versions; tests never name a real Minecraft version. */
const VERSION = '9.9-msm-test';
const FACTS = { mcVersion: VERSION, loader: '0.20.1', api: '0.1.0+9.9' };
const INSTANCE = `MCSuperMods Test (${VERSION})`;
const DEV_FACTS: TargetDevFacts = {
  dev: {
    gameRules: {
      advanceTime: 'advance_time',
      advanceWeather: 'advance_weather',
      spawnMobs: 'spawn_mobs',
      keepInventory: 'keep_inventory',
    },
    worldDataFolders: ['enchantment', 'worldgen/biome'],
  },
  packFormats: { resource: { major: 97, minor: 1 }, data: { major: 121, minor: 0 } },
};
const API_JAR = new TextEncoder().encode('fake fabric api');
const WORLD = 'msm-test-ruby';
const playSchema = ipcContract[InvokeChannels.playPlay].response;
const reloadSchema = ipcContract[InvokeChannels.playReload].response;

function jar(modJson = '{"id":"ruby"}', runtime = '1.8.0'): Uint8Array {
  return zipSync({
    'fabric.mod.json': strToU8(modJson),
    [`META-INF/jars/msm_runtime-${runtime}.jar`]: new Uint8Array([1, 2, 3]),
    'msm/ruby/block/ruby_block.json': strToU8('{}'),
  });
}

function baseOutputs(): PlayOutputFile[] {
  return [
    { path: 'data/ruby/recipe/ruby.json', contents: { type: 'shaped' }, elementId: 'ruby:ruby' },
    {
      path: 'data/ruby/worldgen/biome/ruby_land.json',
      contents: { temperature: 0.5 },
      elementId: 'ruby:ruby_land',
    },
    {
      path: 'msm/ruby/block/ruby_block.json',
      contents: {
        events: { on_use: [{ action: 'play_sound', sound: 'ruby:chime' }] },
        hardness: 1,
      },
      elementId: 'ruby:ruby_block',
    },
    {
      path: 'msm/ruby/potion/ruby_potion.json',
      contents: { effects: [{ id: 'minecraft:speed' }] },
      elementId: 'ruby:ruby_potion',
    },
    {
      path: 'msm/ruby/script/main.ts',
      contents: new TextEncoder().encode('export const a: number = 1;\n'),
      elementId: 'ruby:main',
    },
    { path: 'assets/ruby/textures/item/ruby.png', contents: new Uint8Array([137, 80, 78, 71]) },
    { path: 'assets/ruby/sounds.json', contents: { chime: { sounds: ['ruby:chime'] } } },
  ];
}

function replace(outputs: PlayOutputFile[], path: string, contents: PlayOutputFile['contents']) {
  return outputs.map((file) => (file.path === path ? { ...file, contents } : file));
}

let temp: string;
let prism: FakeMmcRoot;
let cacheDir: string;
let settings: SettingsStore;
let service: PlayService;
let clock: number;
let spawned: { program: string; args: readonly string[] }[];
let writes: string[];
let removes: string[];
let mkdirs: string[];
let renames: [string, string][];
let lockedJar: boolean;
let onSleep: (() => Promise<void>) | null;
let intervals: (() => void)[];
/** When set, the next read of `status.json` reads the file, then waits for this before returning. */
let holdNextStatusRead: Promise<void> | null;

const download: Downloader = async (url) => {
  if (url.endsWith('.sha512')) {
    return new TextEncoder().encode(createHash('sha512').update(API_JAR).digest('hex'));
  }
  return API_JAR;
};

/** The node file system, recording every change; the content jar can be "locked". */
function recordingFs(): InstallFileSystem {
  const inner = createNodeInstallFileSystem();
  return {
    ...inner,
    async readFile(path) {
      const data = await inner.readFile(path);
      const hold = holdNextStatusRead;
      if (hold !== null && normalize(path).endsWith(join('msm-dev', 'status.json'))) {
        holdNextStatusRead = null;
        await hold;
      }
      return data;
    },
    async writeFile(path, data) {
      if (lockedJar && normalize(path).endsWith(join('mods', 'ruby.jar'))) {
        throw Object.assign(new Error('EBUSY: resource busy or locked'), { code: 'EBUSY' });
      }
      writes.push(normalize(path));
      return inner.writeFile(path, data);
    },
    async remove(path) {
      if (await inner.exists(path)) removes.push(normalize(path));
      return inner.remove(path);
    },
    async mkdirp(path) {
      mkdirs.push(normalize(path));
      return inner.mkdirp(path);
    },
  };
}

function gameDir(): string {
  return join(prism.instanceDir(INSTANCE), 'minecraft');
}

function devFile(name: string): string {
  return join(gameDir(), 'msm-dev', name);
}

async function readJson(path: string): Promise<unknown> {
  return JSON.parse(await readFile(path, 'utf8'));
}

/** Plays the runtime's part: writes `status.json`. */
async function writeStatus(
  state: 'title' | 'loading' | 'world',
  world: string | null,
  handled: { seq: number; ok: boolean } | null = null,
  time = clock,
): Promise<void> {
  await mkdir(join(gameDir(), 'msm-dev'), { recursive: true });
  await writeFile(
    devFile('status.json'),
    `${JSON.stringify({ format: 1, handled, runtime: '1.8.0', state, time, world })}\n`,
  );
}

function input(overrides: Partial<PlayInput> = {}): PlayInput {
  return {
    targetId: 't',
    modId: 'ruby',
    jar: jar(),
    outputs: baseOutputs(),
    namespaces: ['ruby'],
    items: [{ id: 'ruby:ruby', count: 16 }, { id: 'ruby:ruby_block' }],
    ...overrides,
  };
}

beforeEach(async () => {
  temp = await mkdtemp(join(tmpdir(), 'msm-main-play-'));
  clock = 1_000_000;
  spawned = [];
  writes = [];
  removes = [];
  mkdirs = [];
  renames = [];
  lockedJar = false;
  onSleep = null;
  intervals = [];
  holdNextStatusRead = null;
  prism = await makeMmcRoot(join(temp, 'prism'), { instances: [] });
  await writeFile(join(prism.root, 'prismlauncher'), '#!/bin/sh\n');
  const env = { platform: 'linux', home: join(temp, 'home') };
  settings = createSettingsStore({ msmHome: join(temp, 'msm-home'), installEnv: env });
  await settings.set({
    launchers: { prismDataDirs: [prism.root], multimcRoots: [], curseForgeRoots: [] },
  });
  cacheDir = join(temp, 'user-data', 'downloads');
  service = createPlayService({
    fs: recordingFs(),
    env,
    settings,
    cacheDir,
    appVersion: async () => '1.4.0-test',
    transpile: async (source) =>
      source.includes('BROKEN')
        ? {
            problems: [
              {
                severity: 'error',
                code: 'typescript.syntax',
                tsCode: 1005,
                message: 'Unexpected token.',
                line: 1,
                start: 0,
                end: 6,
                offset: { start: 0, end: 6 },
              },
            ],
          }
        : { js: `"use strict";\n// ${source.trim()}\n` },
    download,
    facts: () => FACTS,
    devFacts: () => DEV_FACTS,
    spawnLauncher: async (program, args) => {
      spawned.push({ program, args });
    },
    rename: async (from, to) => {
      renames.push([normalize(from), normalize(to)]);
      const { rename } = await import('node:fs/promises');
      await rename(from, to);
    },
    now: () => clock,
    sleep: async (ms) => {
      clock += ms;
      if (onSleep !== null) await onSleep();
    },
    setInterval: (fn) => {
      intervals.push(fn);
      return intervals.length;
    },
    clearInterval: () => {
      intervals = [];
    },
  });
});

afterEach(async () => {
  await rm(temp, { recursive: true, force: true });
});

/** Plays once and puts the game in the test world. */
async function playIntoWorld(): Promise<void> {
  const result = await service.play(input());
  expect(result.ok ? 'ok' : result.message).toBe('ok');
  clock += 20_000;
  await writeStatus('world', WORLD, { seq: 1, ok: true });
}

describe('Play service', () => {
  it('says when Prism Launcher is missing, and that the instance is made on the first Play', async () => {
    expect(await service.status('t')).toMatchObject({
      instance: 'missing',
      state: 'not-running',
      label: 'Game not running',
      canReload: false,
      instanceName: INSTANCE,
    });
    await settings.set({ launchers: { prismDataDirs: [], multimcRoots: [], curseForgeRoots: [] } });
    const status = await service.status('t');
    expect(playStatusSchema.parse(status)).toEqual(status);
    expect(status).toMatchObject({ instance: 'no-prism', state: 'no-prism' });
    const result = await service.play(input());
    expect(result).toMatchObject({ ok: false, code: 'no-prism' });
    expect(writes).toEqual([]);
  });

  it('creates the instance on the first Play and writes every file', async () => {
    const before = await settings.get();
    const result = await service.play(input());
    expect(playSchema.parse(result)).toEqual(result);
    expect(result).toMatchObject({
      ok: true,
      instanceName: INSTANCE,
      instanceCreated: true,
      gameDir: gameDir(),
      world: WORLD,
      restarted: false,
      launched: true,
      note: null,
      fabricApi: 'installed',
      itemsLeftOut: 0,
    });
    expect(spawned).toEqual([
      {
        program: join(prism.root, 'prismlauncher'),
        args: ['--dir', prism.root, '--launch', INSTANCE],
      },
    ]);
    // Play never changes the user's install target.
    expect((await settings.get()).installTarget).toEqual(before.installTarget);

    const mods = join(gameDir(), 'mods');
    expect((await readdir(mods)).sort()).toEqual([
      '.msm-installed.json',
      'fabric-api-0.1.0+9.9.jar',
      'ruby.jar',
    ]);
    expect((await readdir(join(gameDir(), 'msm-dev'))).sort()).toEqual([
      'dev.json',
      'installed.json',
      'play.json',
      'setup.mcfunction',
    ]);
    expect(await readJson(devFile('dev.json'))).toEqual({
      appVersion: '1.4.0-test',
      format: 1,
      namespaces: ['ruby'],
      target: 't',
      world: WORLD,
    });
    expect(parsePlayRequest(await readFile(devFile('play.json'), 'utf8'))).toEqual({
      format: 1,
      seq: 1,
      world: WORLD,
    });
    const installed = parseInstalledDevRecord(await readFile(devFile('installed.json'), 'utf8'));
    expect(installed?.jar).toMatchObject({ modId: 'ruby', runtime: '1.8.0', fabricApi: FACTS.api });
    expect(installed?.overlay).toEqual({});
    expect(Object.keys(installed?.files ?? {}).sort()).toEqual(
      baseOutputs()
        .map((file) => file.path)
        .sort(),
    );
    expect(installed?.files['msm/ruby/block/ruby_block.json']?.element).toBe('ruby:ruby_block');
    const setup = await readFile(devFile('setup.mcfunction'), 'utf8');
    expect(setup).toContain('# msm:setup');
    expect(setup).toContain('# msm:refill');
    expect(setup).toContain('ruby:ruby_block');
    expect(await readFile(join(gameDir(), 'options.txt'), 'utf8')).toBe(
      'resourcePacks:["vanilla","fabric","file/msm-dev"]\nonboardAccessibility:false\n',
    );
    expect(await readJson(join(gameDir(), 'resourcepacks', 'msm-dev', 'pack.mcmeta'))).toEqual({
      pack: {
        description: 'MCSuperMods test changes',
        max_format: [97, 1],
        min_format: [97, 1],
        pack_format: 97,
      },
    });

    // The game has not answered yet: "Starting…".
    expect(await service.status('t')).toMatchObject({ state: 'starting', label: 'Starting…' });
    clock += 200_000;
    expect((await service.status('t')).state).toBe('not-running');
  });

  it('reads "Game not running" at once when a game that was seen stops within the starting window', async () => {
    await playIntoWorld();
    expect((await service.status('t')).state).toBe('test-world');
    // The game stops by itself: its status goes stale well inside the three minutes.
    clock += 60_000;
    expect(await service.status('t')).toMatchObject({
      state: 'not-running',
      label: 'Game not running',
    });
  });

  it('writes nothing outside the managed instance and the download cache', async () => {
    await playIntoWorld();
    const changed = replace(baseOutputs(), 'data/ruby/recipe/ruby.json', { type: 'shapeless' });
    expect((await service.reload({ targetId: 't', modId: 'ruby', outputs: changed })).ok).toBe(
      true,
    );
    clock += 60_000;
    // A second Play clears the overlays and the world's dev data pack.
    expect((await service.play(input())).ok).toBe(true);
    expect(removes).toContain(join(gameDir(), 'saves', WORLD, 'datapacks', 'msm-dev'));
    // The reload wrote into the world's folder, so New test world renames it.
    expect(await service.newTestWorld('t', 'ruby')).toEqual({
      ok: true,
      renamedTo: `${WORLD}-old-1`,
    });
    expect(renames).toHaveLength(1);

    const instanceDir = prism.instanceDir(INSTANCE);
    const instanceFiles = ['instance.cfg', 'mmc-pack.json', '.msm-managed.json'].map((name) =>
      join(instanceDir, name),
    );
    const inside = (root: string, path: string) => path.startsWith(`${root}${sep}`);
    // A new instance is built in the instances folder's `.msm-staging` and moved into place
    // with one rename (B761), so Prism never sees a half-made instance.
    const staging = join(normalize(prism.instancesDir), '.msm-staging');
    const allowed = (path: string) =>
      inside(gameDir(), path) ||
      inside(cacheDir, path) ||
      inside(staging, path) ||
      instanceFiles.includes(path);
    expect(writes.length).toBeGreaterThan(10);
    expect(writes.filter((path) => !allowed(path))).toEqual([]);
    expect(removes.filter((path) => !inside(gameDir(), path))).toEqual([]);
    expect(renames.flat().filter((path) => !inside(gameDir(), path))).toEqual([]);
    // Folders made outside the game folder: only the instances folder and the instance itself.
    const folders = [gameDir(), instanceDir, normalize(prism.instancesDir)];
    expect(mkdirs.filter((path) => !allowed(path) && !folders.includes(path))).toEqual([]);
  });

  it('asks a running game to quit, waits, installs and starts it again', async () => {
    await playIntoWorld();
    spawned = [];
    let quitSeq = 0;
    onSleep = async () => {
      const request = parseDevRequest(
        await readFile(devFile('request.json'), 'utf8').catch(() => null),
      );
      if (request?.action === 'quit' && quitSeq === 0) {
        quitSeq = request.seq;
        // The runtime saves, says it handled the quit, then stops writing.
        await writeStatus('loading', null, { seq: request.seq, ok: true });
      }
    };
    const started = clock;
    const result = await service.restart(input({ jar: jar('{"id":"ruby","version":"2"}') }));
    expect(result).toMatchObject({
      ok: true,
      restarted: true,
      launched: true,
      instanceCreated: false,
    });
    expect(quitSeq).toBe(2);
    expect(clock - started).toBeGreaterThanOrEqual(5_000);
    expect(clock - started).toBeLessThan(30_000);
    expect(parsePlayRequest(await readFile(devFile('play.json'), 'utf8'))?.seq).toBe(3);
    expect(spawned).toHaveLength(1);
  });

  it('gives up after 30 seconds when the jar stays locked, with the plain message', async () => {
    await playIntoWorld();
    spawned = [];
    lockedJar = true;
    onSleep = async () => {
      // The game keeps running and never answers.
      await writeStatus('world', WORLD, { seq: 1, ok: true });
    };
    const started = clock;
    const result = await service.play(input());
    expect(result).toEqual({
      ok: false,
      code: 'game-not-closing',
      message: CLOSE_MINECRAFT_MESSAGE,
    });
    expect(clock - started).toBeGreaterThanOrEqual(30_000);
    expect(parseDevRequest(await readFile(devFile('request.json'), 'utf8'))?.action).toBe('quit');
    expect(spawned).toEqual([]);

    // A game MSM cannot talk to (no status) holding the jar: the same words, at once.
    clock += 60_000;
    const locked = await service.play(input());
    expect(locked).toEqual({ ok: false, code: 'jar-locked', message: CLOSE_MINECRAFT_MESSAGE });
  });

  it('writes the overlays and a request on Reload', async () => {
    await playIntoWorld();
    let outputs = baseOutputs();
    outputs = replace(outputs, 'data/ruby/recipe/ruby.json', { type: 'shapeless' });
    outputs = replace(
      outputs,
      'msm/ruby/script/main.ts',
      new TextEncoder().encode('export const a: number = 2;\n'),
    );
    outputs = replace(outputs, 'msm/ruby/block/ruby_block.json', {
      events: { on_use: [{ action: 'give_item', item: 'ruby:ruby' }] },
      hardness: 1,
    });
    outputs = replace(outputs, 'assets/ruby/textures/item/ruby.png', new Uint8Array([1, 2]));

    const result = await service.reload({ targetId: 't', modId: 'ruby', outputs });
    expect(reloadSchema.parse(result)).toEqual(result);
    expect(result).toMatchObject({
      ok: true,
      action: 'reload',
      changes: 4,
      assets: true,
      counts: { data: 1, scripts: 1, events: 1, assets: 1, worldData: 0, removed: 0 },
      restart: [],
      message: 'Reloading 4 changes in Minecraft.',
    });
    const pack = join(gameDir(), 'saves', WORLD, 'datapacks', 'msm-dev');
    expect(await readJson(join(pack, 'data', 'ruby', 'recipe', 'ruby.json'))).toEqual({
      type: 'shapeless',
    });
    expect(await readJson(join(pack, 'pack.mcmeta'))).toMatchObject({ pack: { pack_format: 121 } });
    const overlay = join(gameDir(), 'msm-dev', 'overlay', 'msm', 'ruby');
    expect(await readFile(join(overlay, 'script', 'main.js'), 'utf8')).toBe(
      '"use strict";\n// export const a: number = 2;\n',
    );
    expect(await readJson(join(overlay, 'block', 'ruby_block.json'))).toMatchObject({
      events: { on_use: [{ action: 'give_item' }] },
    });
    expect(
      await readFile(
        join(
          gameDir(),
          'resourcepacks',
          'msm-dev',
          'assets',
          'ruby',
          'textures',
          'item',
          'ruby.png',
        ),
      ),
    ).toEqual(Buffer.from([1, 2]));
    const request = parseDevRequest(await readFile(devFile('request.json'), 'utf8'));
    expect(request).toEqual({ format: 1, seq: 2, action: 'reload', assets: true, changes: 4 });
    expect(result.ok && result.seq).toBe(2);
    const installed = parseInstalledDevRecord(await readFile(devFile('installed.json'), 'utf8'));
    expect(Object.keys(installed?.overlay ?? {}).sort()).toEqual([
      'assets/ruby/textures/item/ruby.png',
      'data/ruby/recipe/ruby.json',
      'msm/ruby/block/ruby_block.json',
      'msm/ruby/script/main.ts',
    ]);

    // Nothing pending: no request.
    await writeStatus('world', WORLD, { seq: 2, ok: true });
    const again = await service.reload({ targetId: 't', modId: 'ruby', outputs });
    expect(again).toMatchObject({ ok: true, action: 'none', seq: null, changes: 0 });
    expect(parseDevRequest(await readFile(devFile('request.json'), 'utf8'))?.seq).toBe(2);

    // Going back to what the jar holds removes the overlay files.
    const back = await service.reload({ targetId: 't', modId: 'ruby', outputs: baseOutputs() });
    expect(back).toMatchObject({ ok: true, action: 'reload', counts: { removed: 4 } });
    expect(await readdir(join(overlay, 'script'))).toEqual([]);
  });

  it('reopens the world for world data', async () => {
    await playIntoWorld();
    const outputs = replace(baseOutputs(), 'data/ruby/worldgen/biome/ruby_land.json', {
      temperature: 0.9,
    });
    const result = await service.reload({ targetId: 't', modId: 'ruby', outputs });
    expect(result).toMatchObject({ ok: true, action: 'reopen', assets: false, changes: 1 });
    expect(result.ok && result.message).toMatch(/new chunks/);
    expect(parseDevRequest(await readFile(devFile('request.json'), 'utf8'))?.action).toBe('reopen');
  });

  it('carries restart reasons in plain words and never writes overlays for potions', async () => {
    await playIntoWorld();
    let outputs = [
      ...baseOutputs(),
      {
        path: 'msm/ruby/block/ruby_lamp.json',
        contents: { light: 15 },
        elementId: 'ruby:ruby_lamp',
      },
    ];
    outputs = replace(outputs, 'msm/ruby/potion/ruby_potion.json', {
      effects: [{ id: 'minecraft:haste' }],
    });
    outputs = replace(outputs, 'msm/ruby/block/ruby_block.json', {
      events: { on_use: [] },
      hardness: 3,
    });
    outputs = replace(outputs, 'data/ruby/recipe/ruby.json', { type: 'shapeless' });
    const result = await service.reload({
      targetId: 't',
      modId: 'ruby',
      outputs,
      jar: jar('{"id":"ruby","description":"new"}'),
      names: { 'ruby:ruby_lamp': 'Ruby Lamp', 'ruby:ruby_block': 'Ruby Block' },
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.restart.map((reason) => [reason.reason, reason.path, reason.text])).toEqual([
      [
        'mod-file',
        'fabric.mod.json',
        "Your mod's details changed. They are only read when Minecraft starts.",
      ],
      [
        'definition-changed',
        'msm/ruby/block/ruby_block.json',
        'You changed more than what Ruby Block does when something happens. Changes like that are only read when Minecraft starts.',
      ],
      [
        'new-definition',
        'msm/ruby/block/ruby_lamp.json',
        'You added a new block: Ruby Lamp. New blocks are only read when Minecraft starts.',
      ],
      [
        'definition-changed',
        'msm/ruby/potion/ruby_potion.json',
        'You changed the potion ruby:ruby_potion. Changes to potions are only read when Minecraft starts.',
      ],
    ]);
    // The in-place part still reloads.
    expect(result).toMatchObject({ action: 'reload', changes: 1 });
    await expect(
      readdir(join(gameDir(), 'msm-dev', 'overlay', 'msm', 'ruby', 'potion')),
    ).rejects.toThrow();
    expect(await service.status('t')).toMatchObject({
      state: 'test-world',
      label: 'Restart needed',
      canReload: true,
    });
    expect((await service.status('t')).restartNeeded).toHaveLength(4);
  });

  it('words every restart reason', () => {
    const reasons = [
      'new-definition',
      'definition-changed',
      'definition-renamed',
      'file-removed',
      'sound-events',
      'mod-file',
      'mod-id',
      'runtime-version',
      'fabric-api-version',
    ] as const;
    for (const reason of reasons) {
      const text = restartReasonText(
        { reason, path: 'msm/ruby/entity/ghost.json', kind: 'entity' },
        'Ghost',
      );
      expect(text).toMatch(/Minecraft starts|starts again/);
    }
    expect(
      restartReasonText({ reason: 'new-definition', path: 'x', kind: 'entity' }, 'Ghost'),
    ).toBe('You added a new mob: Ghost. New mobs are only read when Minecraft starts.');
  });

  it('refuses Reload outside the test world and stops on script errors', async () => {
    expect(
      await service.reload({ targetId: 't', modId: 'ruby', outputs: baseOutputs() }),
    ).toMatchObject({
      ok: false,
      code: 'not-played',
    });
    await service.play(input());
    clock += 20_000;
    await writeStatus('title', null);
    expect(
      await service.reload({ targetId: 't', modId: 'ruby', outputs: baseOutputs() }),
    ).toMatchObject({
      ok: false,
      code: 'not-in-world',
      message: 'Reload works while Minecraft is in the test world. Press Play first.',
    });
    await writeStatus('world', 'my-survival-world');
    expect((await service.status('t')).state).toBe('other-world');

    await writeStatus('world', WORLD);
    const before = writes.length;
    const broken = replace(
      baseOutputs(),
      'msm/ruby/script/main.ts',
      new TextEncoder().encode('BROKEN'),
    );
    const result = await service.reload({
      targetId: 't',
      modId: 'ruby',
      outputs: replace(broken, 'data/ruby/recipe/ruby.json', { type: 'shapeless' }),
    });
    expect(result).toMatchObject({ ok: false, code: 'script-error' });
    expect(result.ok === false && result.message).toMatch(/Unexpected token/);
    expect(writes.length).toBe(before);
  });

  it('renames the test world for New test world, never while the game runs', async () => {
    expect(await service.newTestWorld('t', 'ruby')).toEqual({ ok: true, renamedTo: null });
    await service.play(input());
    await mkdir(join(gameDir(), 'saves', WORLD), { recursive: true });
    await mkdir(join(gameDir(), 'saves', `${WORLD}-old-1`), { recursive: true });
    await writeStatus('title', null);
    expect(await service.newTestWorld('t', 'ruby')).toMatchObject({
      ok: false,
      code: 'game-running',
    });
    clock += 60_000;
    expect(await service.newTestWorld('t', 'ruby')).toEqual({
      ok: true,
      renamedTo: `${WORLD}-old-2`,
    });
    expect((await readdir(join(gameDir(), 'saves'))).sort()).toEqual([
      `${WORLD}-old-1`,
      `${WORLD}-old-2`,
    ]);
  });

  it('plays my game in msm-game-<ns>: the world setup, no setup lines, the seed, Reload and Start over', async () => {
    const GAME = 'msm-game-ruby';
    const game = { preset: 'ruby:sky_block', gameMode: 'adventure', difficulty: 'hard' } as const;
    const result = await service.play(input({ game, items: [] }));
    expect(playSchema.parse(result)).toEqual(result);
    expect(result).toMatchObject({ ok: true, world: GAME, itemsLeftOut: 0, launched: true });
    expect(await readJson(devFile('dev.json'))).toMatchObject({ world: GAME });
    expect(parsePlayRequest(await readFile(devFile('play.json'), 'utf8'))).toEqual({
      format: 1,
      seq: 1,
      world: GAME,
      kind: 'game',
      ...game,
    });
    // No test area, chests, hotbar or game rules: the markers only.
    const setup = await readFile(devFile('setup.mcfunction'), 'utf8');
    expect(setup.split('\n').filter((line) => line.trim() !== '' && !line.startsWith('#'))).toEqual(
      [],
    );
    // The world preset comes with the jar (every Play installs it).
    expect((await readdir(join(gameDir(), 'mods'))).includes('ruby.jar')).toBe(true);

    // The runtime reports the world and its random seed.
    clock += 20_000;
    await mkdir(join(gameDir(), 'msm-dev'), { recursive: true });
    await writeFile(
      devFile('status.json'),
      `${JSON.stringify({ format: 1, handled: { seq: 1, ok: true }, runtime: '1.8.0', seed: '-4172144997902289642', state: 'world', time: clock, world: GAME })}\n`,
    );
    const status = await service.status('t');
    expect(playStatusSchema.parse(status)).toEqual(status);
    expect(status).toMatchObject({
      state: 'game-world',
      label: 'In my game',
      testWorld: GAME,
      world: GAME,
      seed: '-4172144997902289642',
      canReload: true,
    });

    // Reload works in the game world, into its own dev data pack.
    const reload = await service.reload({
      targetId: 't',
      modId: 'ruby',
      outputs: replace(baseOutputs(), 'data/ruby/recipe/ruby.json', { type: 'shapeless' }),
    });
    expect(reload).toMatchObject({ ok: true, action: 'reload', changes: 1 });
    expect(
      await readJson(
        join(
          gameDir(),
          'saves',
          GAME,
          'datapacks',
          'msm-dev',
          'data',
          'ruby',
          'recipe',
          'ruby.json',
        ),
      ),
    ).toEqual({ type: 'shapeless' });

    // Start over: refused while the game runs, then renames the game world only.
    await mkdir(join(gameDir(), 'saves', WORLD), { recursive: true });
    expect(await service.newTestWorld('t', 'ruby', 'game')).toMatchObject({
      ok: false,
      code: 'game-running',
      message: 'Close Minecraft first, then choose Start over again.',
    });
    clock += 60_000;
    expect((await service.status('t')).seed).toBeNull();
    expect(await service.newTestWorld('t', 'ruby', 'game')).toEqual({
      ok: true,
      renamedTo: `${GAME}-old-1`,
    });
    expect((await readdir(join(gameDir(), 'saves'))).sort()).toEqual([`${GAME}-old-1`, WORLD]);

    // A test Play afterwards goes back to the test world and its setup.
    await service.play(input());
    expect(await readJson(devFile('dev.json'))).toMatchObject({ world: WORLD });
    expect(await readFile(devFile('setup.mcfunction'), 'utf8')).toContain('ruby:ruby_block');
  });

  it('refuses Play my game settings the runtime would refuse', async () => {
    const result = await service.play(
      input({ game: { preset: 'sky', gameMode: 'survival', difficulty: 'normal' } }),
    );
    expect(result).toMatchObject({ ok: false, code: 'bad-input' });
    expect(writes).toEqual([]);
  });

  it('pushes status changes while polling', async () => {
    const seen: string[] = [];
    const off = service.onStatus((status) => {
      // The preload's shape check accepts what main pushes.
      expect(isPlayStatusPayload(status)).toBe(true);
      seen.push(status.label);
    });
    await service.status('t');
    service.setPolling(true);
    expect(intervals).toHaveLength(1);
    await service.play(input());
    // Pushes read the status without being awaited: wait for them rather than for a fixed time,
    // which a loaded CI machine can overrun.
    await vi.waitFor(() => expect(seen).toContain('Starting…'));
    clock += 20_000;
    await writeStatus('world', WORLD);
    intervals[0]?.();
    await vi.waitFor(() => expect(seen.at(-1)).toBe('In the test world'));
    service.setPolling(false);
    expect(intervals).toHaveLength(0);
    off();
  });

  it('pushes the newest status when an earlier read finishes last', async () => {
    const seen: string[] = [];
    const off = service.onStatus((status) => seen.push(status.label));
    await playIntoWorld();
    await writeStatus('title', null);
    let release = (): void => {};
    holdNextStatusRead = new Promise((resolve) => {
      release = resolve;
    });
    service.setPolling(true);
    // The first poll has read "title" and waits; the second reads "world" and is pushed first.
    await vi.waitFor(() => expect(holdNextStatusRead).toBeNull());
    await writeStatus('world', WORLD, { seq: 1, ok: true });
    intervals[0]?.();
    await vi.waitFor(() => expect(seen.at(-1)).toBe('In the test world'));
    const pushed = seen.length;
    release();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(seen).toHaveLength(pushed);
    expect(seen.at(-1)).toBe('In the test world');
    service.setPolling(false);
    off();
  });
});

describe('Play service: run_function and the player (ADR 0145 D11)', () => {
  const spot = {
    targetId: 't',
    function: 'ruby:build/castle/turned_90',
    dimension: 'minecraft:the_nether',
    position: [10.5, 64, -3] as [number, number, number],
  };
  const runSchema = ipcContract[InvokeChannels.playRunFunction];

  /** The runtime's `status.json` with the newer fields. */
  async function writeRuntimeStatus(fields: Record<string, unknown>): Promise<void> {
    await mkdir(join(gameDir(), 'msm-dev'), { recursive: true });
    await writeFile(
      devFile('status.json'),
      `${JSON.stringify({ format: 1, handled: null, runtime: '1.8.0', state: 'world', time: clock, world: WORLD, ...fields })}\n`,
    );
  }

  it('writes a run_function request for the open world and answers its seq', async () => {
    await playIntoWorld();
    expect(runSchema.request.parse(spot)).toEqual(spot);
    const answer = await service.runFunction(spot);
    expect(runSchema.response.parse(answer)).toEqual({ seq: 2 });
    expect(parseDevRequest(await readFile(devFile('request.json'), 'utf8'))).toEqual({
      format: 1,
      seq: 2,
      action: 'run_function',
      assets: false,
      changes: 0,
      function: 'ruby:build/castle/turned_90',
      dimension: 'minecraft:the_nether',
      position: [10.5, 64, -3],
    });
    // A second one while the first is unanswered (an older runtime never answers) goes on.
    expect(await service.runFunction(spot)).toEqual({ seq: 3 });
  });

  it('passes the game’s answer and the player’s place on in the status', async () => {
    await playIntoWorld();
    await writeRuntimeStatus({
      handled: { seq: 2, ok: true, result: 'started' },
      player: { dimension: 'minecraft:overworld', x: 1.5, y: 70, z: -12.25 },
    });
    const status = await service.status('t');
    expect(status.handled).toEqual({ seq: 2, ok: true, result: 'started' });
    expect(status.player).toEqual({ dimension: 'minecraft:overworld', x: 1.5, y: 70, z: -12.25 });
    expect(playStatusSchema.parse(status)).toEqual(status);

    const refused = 'This world has no dimension minecraft:moon.';
    await writeRuntimeStatus({ handled: { seq: 3, ok: false, message: refused } });
    const after = await service.status('t');
    expect(after.handled).toEqual({ seq: 3, ok: false, message: refused });
    expect(after).not.toHaveProperty('player');

    // Outside a world, or once the game has stopped, no place is passed on.
    await writeRuntimeStatus({
      state: 'title',
      world: null,
      player: { dimension: 'minecraft:overworld', x: 0, y: 0, z: 0 },
    });
    expect(await service.status('t')).not.toHaveProperty('player');
    await writeRuntimeStatus({ player: { dimension: 'minecraft:overworld', x: 0, y: 0, z: 0 } });
    clock += 600_000;
    expect(await service.status('t')).not.toHaveProperty('player');
  });

  it('refuses when Play is not running or not in a world, and writes nothing', async () => {
    const noWorld = 'Play’s game is not in a world: press Play, then try again.';
    await expect(service.runFunction(spot)).rejects.toThrow(noWorld);
    await service.play(input());
    clock += 20_000;
    await writeStatus('title', null, { seq: 1, ok: true });
    await expect(service.runFunction(spot)).rejects.toThrow(noWorld);
    await writeStatus('world', WORLD, { seq: 1, ok: true });
    clock += 600_000;
    await expect(service.runFunction(spot)).rejects.toThrow(noWorld);
    expect(writes.filter((path) => path.endsWith('request.json'))).toEqual([]);
  });

  it('refuses a function outside build/, and never writes over a Reload still to handle', async () => {
    await playIntoWorld();
    await expect(service.runFunction({ ...spot, function: 'ruby:castle' })).rejects.toThrow(
      /not a build function/,
    );
    await expect(service.runFunction({ ...spot, function: 'other:build/castle' })).rejects.toThrow(
      /not a build function/,
    );
    const outputs = replace(baseOutputs(), 'data/ruby/recipe/ruby.json', { type: 'shapeless' });
    const reload = await service.reload({ targetId: 't', modId: 'ruby', outputs });
    expect(reload).toMatchObject({ ok: true, action: 'reload', seq: 2 });
    await expect(service.runFunction(spot)).rejects.toThrow(
      'The game is still handling the last request: try again in a moment.',
    );
    expect(parseDevRequest(await readFile(devFile('request.json'), 'utf8'))?.action).toBe('reload');
    await writeStatus('world', WORLD, { seq: 2, ok: true });
    expect(await service.runFunction(spot)).toEqual({ seq: 3 });
  });
});

describe('Play service: an add-on and the mod it changes (ADR 0151 D11)', () => {
  /** A made-up mod jar: MSM's own bytes, never a real mod. */
  const MOD_JAR = new TextEncoder().encode('made-up lumen mod');
  const MOD_SHA = createHash('sha512').update(MOD_JAR).digest('hex');
  const API_SHA = createHash('sha512').update(API_JAR).digest('hex');

  function addOnOutputs(): PlayOutputFile[] {
    return [
      ...baseOutputs(),
      { path: 'data/lumen/recipe/lamp.json', contents: { type: 'shapeless' }, elementId: 'l' },
      {
        path: 'data/lumen/worldgen/biome/glow.json',
        contents: { temperature: 1 },
        elementId: 'g',
      },
      { path: 'assets/lumen/textures/block/lamp.png', contents: new Uint8Array([7, 7]) },
    ];
  }

  function addOnInput(base: NonNullable<PlayInput['addOn']>['base']): PlayInput {
    return input({ outputs: addOnOutputs(), addOn: { namespaces: ['lumen'], base } });
  }

  it('installs the mod from the add-on’s copy and puts the changes above every mod', async () => {
    const play = addOnInput({
      original: { fileName: 'lumen-1.0.jar', sha512: MOD_SHA, data: MOD_JAR },
    });
    expect(ipcContract[InvokeChannels.playPlay].request.parse(play)).toBeTruthy();
    const result = await service.play(play);
    expect(result.ok ? 'ok' : result.message).toBe('ok');
    const mods = join(gameDir(), 'mods');
    expect((await readdir(mods)).sort()).toEqual([
      '.msm-installed.json',
      'fabric-api-0.1.0+9.9.jar',
      'lumen-1.0.jar',
      'ruby.jar',
    ]);
    expect(await readFile(join(mods, 'lumen-1.0.jar'))).toEqual(Buffer.from(MOD_JAR));
    expect(await readJson(join(mods, '.msm-installed.json'))).toMatchObject({
      files: { 'lumen-1.0.jar': { role: 'extra', sha512: MOD_SHA, id: 'add-on-original' } },
    });
    const pack = join(gameDir(), 'saves', WORLD, 'datapacks', 'msm-dev');
    expect(await readJson(join(pack, 'data', 'lumen', 'recipe', 'lamp.json'))).toEqual({
      type: 'shapeless',
    });
    expect(await readJson(join(pack, 'data', 'lumen', 'worldgen', 'biome', 'glow.json'))).toEqual({
      temperature: 1,
    });
    expect(await readJson(join(pack, 'pack.mcmeta'))).toMatchObject({ pack: { pack_format: 121 } });
    const picture = join(gameDir(), 'resourcepacks', 'msm-dev', 'assets', 'lumen', 'textures');
    expect(await readFile(join(picture, 'block', 'lamp.png'))).toEqual(Buffer.from([7, 7]));
    // The add-on's own files stay with its jar.
    expect(await readdir(join(pack, 'data'))).toEqual(['lumen']);
    const installed = parseInstalledDevRecord(await readFile(devFile('installed.json'), 'utf8'));
    expect(Object.keys(installed?.overlay ?? {}).sort()).toEqual([
      'assets/lumen/textures/block/lamp.png',
      'data/lumen/recipe/lamp.json',
      'data/lumen/worldgen/biome/glow.json',
    ]);
    expect(Object.keys(installed?.files ?? {}).some((path) => path.includes('lumen'))).toBe(false);

    // A Reload finds the mod's changes in place: nothing to do, no reopen.
    clock += 20_000;
    await writeStatus('world', WORLD, { seq: 1, ok: true });
    const again = await service.reload({ targetId: 't', modId: 'ruby', outputs: addOnOutputs() });
    expect(again).toMatchObject({ ok: true, action: 'none', changes: 0, restart: [] });
    // A changed recipe of the mod reloads in place, without reopening the world.
    const changed = replace(addOnOutputs(), 'data/lumen/recipe/lamp.json', { type: 'shaped' });
    const reload = await service.reload({ targetId: 't', modId: 'ruby', outputs: changed });
    expect(reload).toMatchObject({ ok: true, action: 'reload', changes: 1 });
    expect(await readJson(join(pack, 'data', 'lumen', 'recipe', 'lamp.json'))).toEqual({
      type: 'shaped',
    });

    // Without the add-on, the next Play takes its mod out again.
    clock += 60_000;
    await writeStatus('title', null);
    clock += 60_000;
    const plain = await service.play(input());
    expect(plain.ok ? 'ok' : plain.message).toBe('ok');
    expect((await readdir(mods)).includes('lumen-1.0.jar')).toBe(false);
  });

  it('downloads a Modrinth mod once, checked against its pinned SHA-512', async () => {
    const result = await service.play(
      addOnInput({
        modrinth: {
          projectId: 'lumen-project',
          versionId: 'v1',
          title: 'Lumen',
          fileName: 'lumen-2.0.jar',
          url: 'https://cdn.modrinth.com/data/abc/versions/v1/lumen-2.0.jar',
          sha1: '0'.repeat(40),
          sha512: API_SHA,
          size: API_JAR.length,
        },
      }),
    );
    expect(result.ok ? 'ok' : result.message).toBe('ok');
    expect(await readJson(join(gameDir(), 'mods', '.msm-installed.json'))).toMatchObject({
      files: { 'lumen-2.0.jar': { role: 'extra', sha512: API_SHA, id: 'lumen-project' } },
    });
  });

  it('Play with it (ADR 0151 R2, B1258): installs the changed copy in place of the mod, with no changes above it', async () => {
    const COPY = new TextEncoder().encode('made-up lumen mod, changed');
    const play = input({
      outputs: addOnOutputs(),
      addOn: {
        namespaces: ['lumen'],
        base: { original: { fileName: 'lumen-1.0.jar', sha512: MOD_SHA, data: MOD_JAR } },
        changed: { fileName: 'lumen-1.0-changed.jar', data: COPY },
      },
    });
    expect(ipcContract[InvokeChannels.playPlay].request.parse(play)).toBeTruthy();
    const result = await service.play(play);
    expect(result.ok ? 'ok' : result.message).toBe('ok');
    const mods = join(gameDir(), 'mods');
    // Never both jars of one mod (B1341 "Two copies").
    expect((await readdir(mods)).sort()).toEqual([
      '.msm-installed.json',
      'fabric-api-0.1.0+9.9.jar',
      'lumen-1.0-changed.jar',
      'ruby.jar',
    ]);
    expect(await readFile(join(mods, 'lumen-1.0-changed.jar'))).toEqual(Buffer.from(COPY));
    expect(await readJson(join(mods, '.msm-installed.json'))).toMatchObject({
      files: { 'lumen-1.0-changed.jar': { role: 'extra', id: 'add-on-changed' } },
    });
    // The changes are inside the copy: none goes above it.
    const pack = join(gameDir(), 'saves', WORLD, 'datapacks', 'msm-dev');
    expect(writes.some((path) => path.startsWith(join(pack, 'data', 'lumen')))).toBe(false);
    const installed = parseInstalledDevRecord(await readFile(devFile('installed.json'), 'utf8'));
    expect(installed?.overlay).toEqual({});

    // Play with the add-on again: the copy goes, the mod comes back with the changes above it.
    clock += 60_000;
    await writeStatus('title', null);
    clock += 60_000;
    const back = await service.play(
      addOnInput({ original: { fileName: 'lumen-1.0.jar', sha512: MOD_SHA, data: MOD_JAR } }),
    );
    expect(back.ok ? 'ok' : back.message).toBe('ok');
    expect((await readdir(mods)).includes('lumen-1.0-changed.jar')).toBe(false);
    expect((await readdir(mods)).includes('lumen-1.0.jar')).toBe(true);
  });

  it('Reload with the changed copy in the game (B1349): no add-on file above it, and the change waits for Play', async () => {
    const COPY = new TextEncoder().encode('made-up lumen mod, changed');
    const withCopy = (outputs: PlayOutputFile[]): PlayInput =>
      input({
        outputs,
        addOn: {
          namespaces: ['lumen'],
          base: { original: { fileName: 'lumen-1.0.jar', sha512: MOD_SHA, data: MOD_JAR } },
          changed: { fileName: 'lumen-1.0-changed.jar', data: COPY },
        },
      });
    expect((await service.play(withCopy(addOnOutputs()))).ok).toBe(true);
    expect(await readJson(devFile(CHANGED_COPY_RECORD_FILE))).toMatchObject({
      format: 1,
      namespaces: ['lumen'],
    });
    clock += 20_000;
    await writeStatus('world', WORLD, { seq: 1, ok: true });
    // Nothing changed since the copy was made: nothing to reload, no restart.
    const same = await service.reload({ targetId: 't', modId: 'ruby', outputs: addOnOutputs() });
    expect(same).toMatchObject({ ok: true, action: 'none', changes: 0, restart: [] });

    // The add-on's recipe changes: nothing of the add-on is written, and Play makes the copy again.
    const pack = join(gameDir(), 'saves', WORLD, 'datapacks', 'msm-dev');
    const resources = join(gameDir(), 'resourcepacks', 'msm-dev', 'assets', 'lumen');
    writes.length = 0;
    const lamp = replace(addOnOutputs(), 'data/lumen/recipe/lamp.json', { type: 'shaped' });
    const changed = replace(lamp, 'data/ruby/recipe/ruby.json', { type: 'shapeless' });
    const reload = await service.reload({ targetId: 't', modId: 'ruby', outputs: changed });
    expect(reload).toMatchObject({ ok: true, action: 'reload', changes: 1 });
    expect(ipcContract[InvokeChannels.playReload].response.parse(reload)).toEqual(reload);
    expect(reload.ok ? reload.restart : []).toEqual([
      {
        reason: 'changed-copy',
        path: 'data/lumen/recipe/lamp.json',
        text: CHANGED_COPY_RESTART_TEXT,
      },
    ]);
    expect(writes.some((path) => path.startsWith(join(pack, 'data', 'lumen')))).toBe(false);
    expect(writes.some((path) => path.startsWith(resources))).toBe(false);
    // The mod's own change reloads as before.
    expect(await readJson(join(pack, 'data', 'ruby', 'recipe', 'ruby.json'))).toEqual({
      type: 'shapeless',
    });
    expect((await service.status('t')).restartNeeded.map((reason) => reason.reason)).toContain(
      'changed-copy',
    );

    // A removed file of the add-on waits for Play too.
    const removed = addOnOutputs().filter((file) => !file.path.startsWith('assets/lumen/'));
    const gone = await service.reload({ targetId: 't', modId: 'ruby', outputs: removed });
    expect(gone.ok ? gone.restart.map((reason) => reason.path) : []).toContain(
      'assets/lumen/textures/block/lamp.png',
    );
    expect(writes.some((path) => path.startsWith(resources))).toBe(false);

    // Play without the copy: the record goes, and the add-on's changes are above the mod again.
    clock += 60_000;
    await writeStatus('title', null);
    clock += 60_000;
    const back = await service.play(
      addOnInput({ original: { fileName: 'lumen-1.0.jar', sha512: MOD_SHA, data: MOD_JAR } }),
    );
    expect(back.ok ? 'ok' : back.message).toBe('ok');
    expect(await readdir(join(gameDir(), 'msm-dev'))).not.toContain(CHANGED_COPY_RECORD_FILE);
    expect(await readJson(join(pack, 'data', 'lumen', 'recipe', 'lamp.json'))).toEqual({
      type: 'shapeless',
    });
  });

  it('refuses a copy that changed since it was brought in, and installs nothing', async () => {
    const result = await service.play(
      addOnInput({
        original: { fileName: 'lumen-1.0.jar', sha512: 'a'.repeat(128), data: MOD_JAR },
      }),
    );
    expect(result).toMatchObject({ ok: false, code: 'bad-input' });
    expect(result.ok ? '' : result.message).toBe(
      'The copy of lumen-1.0.jar in your add-on has changed since it was brought in, so it was not installed.',
    );
    expect(writes.some((path) => path.includes('lumen'))).toBe(false);
  });
});
