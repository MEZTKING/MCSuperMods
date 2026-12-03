import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, normalize, relative, sep } from 'node:path';
import type { InstallFileSystem, RecipeTargetFacts } from '@msm/interop';
import { createNodeInstallFileSystem } from '@msm/interop/node';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createInstancesService, type InstancesService } from '../../src/main/platform/instances';
import type { LocationResolver } from '../../src/main/platform/locations';
import { createMapExportService, MANAGED_MAP_SOURCE } from '../../src/main/platform/map-export';
import {
  createPlainWorlds,
  PLAIN_WORLDS_DIR,
  plainWorldFolder,
} from '../../src/main/platform/plain-play';
import { createSettingsStore, type SettingsStore } from '../../src/main/platform/settings';
import type { InstanceOpenMapRequest, InstancePlanRequest } from '../../src/shared/platform';
import { type FakeMmcRoot, makeMmcRoot } from '../helpers/fake-launchers';

/**
 * Open in my launcher for a map that needs its mod (ADR 0133 D2, D6; B767): the map's own
 * instance `MCSuperMods Map <name> (<mc>)` with the content jar, Fabric API and a copy of the
 * world the map was exported from, made in a made-up Prism folder full of the user's own
 * instances, then Prism started on that world.
 */

/** Made-up versions; tests never name a real Minecraft version. */
const VERSION = '9.9-msm-test';
const FACTS: RecipeTargetFacts = {
  mcVersion: VERSION,
  channel: 'release',
  java: 25,
  fabric: { loader: '0.20.1', api: '0.1.0+9.9' },
} as unknown as RecipeTargetFacts;
const API_FILE = 'fabric-api-0.1.0+9.9.jar';
const API_JAR = new TextEncoder().encode('fake fabric api');
const MAP_NAME = 'Castle Run';
const MAP = `MCSuperMods Map ${MAP_NAME} (${VERSION})`;
const JAR = { modId: 'sky', data: new TextEncoder().encode('the content jar') };
const project = { namespace: 'sky', modId: 'sky', playsWithoutMods: false };
const FOREIGN = Array.from({ length: 10 }, (_, i) => `Mine ${i}`);

let temp: string;
let prism: FakeMmcRoot;
let settings: SettingsStore;
let service: InstancesService;
let msmHome: string;
let cacheDir: string;
let testGameDir: string;
let writes: string[];
let spawned: { program: string; args: readonly string[] }[];

function recordingFs(): InstallFileSystem {
  const inner = createNodeInstallFileSystem({ rename: true });
  return {
    ...inner,
    async writeFile(path, data) {
      writes.push(normalize(path));
      return inner.writeFile(path, data);
    },
  };
}

/** A world as Play my game leaves it in the test instance (the mod's game). */
async function makeGameWorld(gameDir: string, folder: string): Promise<void> {
  const world = join(gameDir, 'saves', folder);
  const files: Record<string, string> = {
    'level.dat': 'level data',
    'session.lock': 'lock',
    'region/r.0.0.mca': 'region bytes',
    'datapacks/msm-dev/pack.mcmeta': '{"pack":{}}',
    'datapacks/their-pack.zip': 'a pack of their own',
    'players/data/someone.dat': 'player',
  };
  for (const [path, text] of Object.entries(files)) {
    await mkdir(join(world, ...path.split('/').slice(0, -1)), { recursive: true });
    await writeFile(join(world, ...path.split('/')), text);
  }
}

/** Every file below `dir` with its bytes, by relative path; folders too. */
async function snapshot(dir: string): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const walk = async (folder: string): Promise<void> => {
    for (const entry of await readdir(folder, { withFileTypes: true })) {
      const path = join(folder, entry.name);
      if (entry.isDirectory()) {
        out.set(`${relative(dir, path)}/`, '');
        await walk(path);
      } else out.set(relative(dir, path), (await readFile(path)).toString('base64'));
    }
  };
  await walk(dir);
  return out;
}

async function filesOf(dir: string): Promise<string[]> {
  return [...(await snapshot(dir)).keys()]
    .filter((path) => !path.endsWith('/'))
    .map((path) => path.split(sep).join('/'))
    .sort();
}

/** MSM's map instance: the one folder beside the same-named one of the user's. */
async function mapInstance(): Promise<string> {
  const names = await readdir(prism.instancesDir);
  const ours = names.filter((name) => name.startsWith(MAP) && name !== MAP);
  expect(ours).toHaveLength(1);
  return join(prism.instancesDir, ours[0] as string);
}

function mapRequest(overrides: Partial<InstanceOpenMapRequest> = {}): InstanceOpenMapRequest {
  return {
    targetId: 'mc-test',
    project,
    mapName: MAP_NAME,
    sourceId: MANAGED_MAP_SOURCE,
    worldDir: 'Castle',
    jars: [JAR],
    ...overrides,
  };
}

const planRequest: InstancePlanRequest = {
  targetId: 'mc-test',
  action: { kind: 'map', name: MAP_NAME },
  project,
};

beforeEach(async () => {
  temp = await mkdtemp(join(tmpdir(), 'msm-map-instance-'));
  writes = [];
  spawned = [];
  prism = await makeMmcRoot(join(temp, 'prism'), {
    instances: [
      ...FOREIGN.map((folder, i) => ({
        folder,
        mcVersion: VERSION,
        loader: i % 2 === 0 ? { uid: 'net.fabricmc.fabric-loader', version: '0.20.1' } : null,
        worlds: [`World ${i}`],
      })),
      // A folder named like MSM's map instance, without MSM's marker: never touched.
      {
        folder: MAP,
        mcVersion: VERSION,
        loader: { uid: 'net.fabricmc.fabric-loader', version: '0.20.1' },
        worlds: [plainWorldFolder(MAP_NAME)],
      },
    ],
  });
  await writeFile(join(prism.root, 'accounts.json'), '{"accounts":["secret"]}');
  await writeFile(join(prism.root, 'prismlauncher'), '#!/bin/sh\n');
  testGameDir = join(temp, 'test-instance', 'minecraft');
  await makeGameWorld(testGameDir, 'Castle');
  msmHome = join(temp, 'msm-home');
  cacheDir = join(temp, 'downloads');
  settings = createSettingsStore({
    msmHome,
    installEnv: { platform: 'linux', home: join(temp, 'home') },
  });
  await settings.set({
    launchers: { prismDataDirs: [prism.root], multimcRoots: [], curseForgeRoots: [] },
  });
  const locations: Pick<LocationResolver, 'resolve'> = {
    resolve: async () =>
      ({ locations: [] }) as unknown as Awaited<ReturnType<LocationResolver['resolve']>>,
  };
  const maps = createMapExportService({
    locations,
    managedGame: async () => ({ gameDir: testGameDir, openWorld: null }),
    saveFilePath: async () => null,
  });
  let ids = 0;
  service = createInstancesService({
    fs: recordingFs(),
    env: { platform: 'linux', home: join(temp, 'home') },
    settings,
    msmHome,
    cacheDir,
    download: async (url) =>
      url.endsWith('.sha512')
        ? new TextEncoder().encode(createHash('sha512').update(API_JAR).digest('hex'))
        : API_JAR,
    targetFacts: () => FACTS,
    spawnLauncher: async (program, args) => {
      spawned.push({ program, args });
    },
    sleep: async () => {},
    plainWorlds: createPlainWorlds({
      maps,
      msmHome,
      newId: () => {
        ids += 1;
        return `copy-${ids}`;
      },
    }),
  });
});

afterEach(async () => {
  await rm(temp, { recursive: true, force: true });
});

describe('Open in my launcher for a map that needs its mod (B767)', () => {
  it('plans the map’s own instance, with the copied world in its sentences', async () => {
    const plan = await service.plan(planRequest);
    if (!plan.ok) throw new Error(plan.message);
    expect(plan).toMatchObject({ kind: 'map', launcher: 'prism', existing: null });
    expect(plan.title).toBe("Make the map's instance");
    expect(plan.recipe).toMatchObject({
      purpose: 'map',
      owner: MAP_NAME,
      place: { kind: 'instance', name: MAP },
      loader: { kind: 'fabric', version: '0.20.1' },
      world: { folder: plainWorldFolder(MAP_NAME), copied: true },
    });
    expect(plan.recipe.mods.map((mod) => mod.role)).toEqual(['content', 'fabric-api']);
    expect(plan.sentences.join(' ')).toContain('It opens a copy of the world');
    expect(writes).toEqual([]);
  });

  it('makes the instance from the card without a world; the world comes with Open', async () => {
    const made = await service.ensure({ ...planRequest, jars: [JAR] });
    if (!made.ok) throw new Error(made.message);
    const instance = await mapInstance();
    expect(made.mods).toEqual([API_FILE, 'sky.jar']);
    expect(await readdir(join(instance, 'minecraft'))).not.toContain('saves');
    const plan = await service.plan(planRequest);
    expect(plan).toMatchObject({ ok: true, existing: { name: made.name } });
  });

  it('opens the exported world in the map’s instance with the mod and Fabric API, then starts Prism on it', async () => {
    const result = await service.openMap(mapRequest());
    expect(result).toMatchObject({ ok: true, launched: true, note: null });
    const instance = await mapInstance();
    const folder = plainWorldFolder(MAP_NAME);
    expect((await readdir(join(instance, 'minecraft', 'mods'))).sort()).toEqual([
      '.msm-installed.json',
      API_FILE,
      'sky.jar',
    ]);
    expect(await readFile(join(instance, 'minecraft', 'mods', 'sky.jar'), 'utf8')).toBe(
      'the content jar',
    );
    const pack = JSON.parse(await readFile(join(instance, 'mmc-pack.json'), 'utf8')) as {
      components: { uid: string }[];
    };
    expect(pack.components.map((component) => component.uid)).toEqual([
      'net.minecraft',
      'net.fabricmc.fabric-loader',
    ]);
    const marker = JSON.parse(await readFile(join(instance, '.msm-managed.json'), 'utf8')) as {
      purpose: string;
      owner: string;
      worlds: string[];
    };
    expect(marker).toMatchObject({ purpose: 'map', owner: MAP_NAME, worlds: [folder] });
    // The world as the map carries it: no dev pack, no lock, no player data.
    expect(await filesOf(join(instance, 'minecraft', 'saves', folder))).toEqual([
      'datapacks/their-pack.zip',
      'level.dat',
      'region/r.0.0.mca',
    ]);
    const args = spawned[0]?.args ?? [];
    expect(args[args.indexOf('--launch') + 1]).toBe(instance.split(sep).pop());
    expect(args.slice(-2)).toEqual(['--world', folder]);
    expect(await readdir(join(msmHome, PLAIN_WORLDS_DIR))).toEqual([]);
    // No Plain instance was made for it.
    expect(
      (await readdir(prism.instancesDir)).some((name) => name.startsWith('MCSuperMods Plain')),
    ).toBe(false);
  });

  it('writes nothing outside the map’s instance, its staging, the cache and MSM’s work folder; the user’s instances stay byte for byte the same (D5)', async () => {
    const before = await snapshot(prism.root);
    expect(await service.openMap(mapRequest())).toMatchObject({ ok: true });
    expect(await service.openMap(mapRequest({ keepPlayerData: true }))).toMatchObject({
      ok: true,
    });
    const instance = await mapInstance();
    const after = await snapshot(prism.root);
    for (const [path, bytes] of before) expect(after.get(path), path).toBe(bytes);
    const instanceRel = relative(prism.root, instance);
    const stagingRel = join(relative(prism.root, prism.instancesDir), '.msm-staging');
    for (const path of after.keys()) {
      if (before.has(path)) continue;
      expect(path.startsWith(instanceRel) || path.startsWith(stagingRel), path).toBe(true);
    }
    for (const path of writes) {
      const inside =
        path.startsWith(`${instance}${sep}`) ||
        path.startsWith(`${join(prism.instancesDir, '.msm-staging')}${sep}`) ||
        path.startsWith(`${cacheDir}${sep}`) ||
        path.startsWith(`${msmHome}${sep}`);
      expect(inside, path).toBe(true);
    }
    // The second open replaced MSM's copy with the player data kept this time.
    expect(
      await filesOf(join(instance, 'minecraft', 'saves', plainWorldFolder(MAP_NAME))),
    ).toContain('players/data/someone.dat');
  });

  it('refuses without the mod’s jar, or a world that is gone, and writes nothing', async () => {
    const before = await snapshot(prism.root);
    expect(await service.openMap(mapRequest({ jars: [] }))).toMatchObject({
      ok: false,
      code: 'bad-input',
    });
    expect(await service.openMap(mapRequest({ worldDir: 'Gone' }))).toMatchObject({
      ok: false,
      code: 'not-found',
    });
    expect(
      await service.openMap(mapRequest({ project: { ...project, modId: null } })),
    ).toMatchObject({ ok: false, code: 'bad-input' });
    expect(await snapshot(prism.root)).toEqual(before);
    expect(writes).toEqual([]);
    expect(spawned).toEqual([]);
  });

  it('has no launcher without a Prism folder', async () => {
    await settings.set({
      launchers: { prismDataDirs: [join(temp, 'nowhere')], multimcRoots: [], curseForgeRoots: [] },
    });
    expect(await service.openMap(mapRequest())).toMatchObject({ ok: false, code: 'no-launcher' });
  });
});
