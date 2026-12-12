import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, normalize, relative, sep } from 'node:path';
import type { ModpackMod } from '@msm/core';
import type { Downloader, InstallFileSystem } from '@msm/interop';
import { createNodeInstallFileSystem } from '@msm/interop/node';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createLocationResolver } from '../../src/main/platform/locations';
import { createSettingsStore, type SettingsStore } from '../../src/main/platform/settings';
import {
  createTestInMinecraftService,
  MODPACK_KEPT_RECORD_FILE,
  MODPACK_LAUNCH_WAIT_MS,
  MODPACK_NOT_IN_TEST_INSTANCE,
  type TestInMinecraftService,
} from '../../src/main/platform/test-in-minecraft';
import { InvokeChannels, ipcContract } from '../../src/shared/ipc-contract';
import { type FakeMmcRoot, makeMmcRoot } from '../helpers/fake-launchers';

/**
 * Test modpack in its own instance (ADR 0133 D2, D5; B767): the modpack's jars, its Modrinth
 * mods and Fabric API go into `MCSuperMods Pack <name> (<mc>)`, made in a made-up Prism folder
 * full of the user's own instances. The shared test instance's `mods/` stays as it was, the
 * user's instances stay byte for byte the same, and nothing is written outside MSM's own folders.
 */

/** Made-up versions; tests never name a real Minecraft version. */
const VERSION = '9.9-msm-test';
const FACTS = { mcVersion: VERSION, loader: '0.20.1', api: '0.1.0+9.9' };
const API_FILE = 'fabric-api-0.1.0+9.9.jar';
const API_JAR = new TextEncoder().encode('fake fabric api');
const SODIUM = new TextEncoder().encode('fake sodium');
const TEST = `MCSuperMods Test (${VERSION})`;
const PACK = `MCSuperMods Pack Ruby pack (${VERSION})`;
const FOREIGN = Array.from({ length: 10 }, (_, i) => `Mine ${i}`);
const resultSchema = ipcContract[InvokeChannels.testInMinecraftRunModpack].response;

const sodium: ModpackMod = {
  projectId: 'AANobbMI',
  versionId: 'VERSION1',
  title: 'Sodium',
  fileName: 'sodium.jar',
  url: 'https://cdn.modrinth.com/data/AANobbMI/versions/VERSION1/sodium.jar',
  sha1: 'a'.repeat(40),
  sha512: createHash('sha512').update(SODIUM).digest('hex'),
  size: SODIUM.byteLength,
};
const jars = [
  { modId: 'ruby', data: new Uint8Array([1]) },
  { modId: 'golem', data: new Uint8Array([2]) },
];

let temp: string;
let prism: FakeMmcRoot;
let settings: SettingsStore;
let downloads: string[];
let spawned: { program: string; args: readonly string[] }[];
let slept: number[];
let writes: string[];
let cacheDir: string;
let service: TestInMinecraftService;

const download: Downloader = async (url) => {
  downloads.push(url);
  if (url === sodium.url) return SODIUM;
  if (url.endsWith('.sha512')) {
    return new TextEncoder().encode(createHash('sha512').update(API_JAR).digest('hex'));
  }
  return API_JAR;
};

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

/** MSM's pack instance: the one folder beside the same-named one of the user's. */
async function packInstance(): Promise<string> {
  const names = await readdir(prism.instancesDir);
  const ours = names.filter((name) => name.startsWith(PACK) && name !== PACK);
  expect(ours).toHaveLength(1);
  return join(prism.instancesDir, ours[0] as string);
}

function makeService(): TestInMinecraftService {
  const env = { platform: 'linux', home: join(temp, 'home') };
  const fs = recordingFs();
  return createTestInMinecraftService({
    fs,
    env,
    locations: createLocationResolver({ fs, env, settings }),
    settings,
    cacheDir,
    download,
    facts: () => FACTS,
    spawnLauncher: async (program, args) => {
      spawned.push({ program, args });
    },
    pickProgram: async () => null,
    sleep: async (ms) => {
      slept.push(ms);
    },
  });
}

beforeEach(async () => {
  temp = await mkdtemp(join(tmpdir(), 'msm-modpack-instance-'));
  downloads = [];
  spawned = [];
  slept = [];
  writes = [];
  cacheDir = join(temp, 'user-data', 'downloads');
  prism = await makeMmcRoot(join(temp, 'prism'), {
    instances: [
      ...FOREIGN.map((folder, i) => ({
        folder,
        mcVersion: VERSION,
        loader: i % 2 === 0 ? { uid: 'net.fabricmc.fabric-loader', version: '0.20.1' } : null,
        worlds: [`World ${i}`],
      })),
      // A folder named like MSM's pack instance, without MSM's marker: never touched.
      {
        folder: PACK,
        mcVersion: VERSION,
        loader: { uid: 'net.fabricmc.fabric-loader', version: '0.20.1' },
      },
    ],
  });
  await writeFile(join(prism.root, 'accounts.json'), '{"accounts":["secret"]}');
  await writeFile(join(prism.root, 'prismlauncher'), '#!/bin/sh\n');
  await mkdir(join(prism.gameDir(PACK), 'mods'), { recursive: true });
  await writeFile(join(prism.gameDir(PACK), 'mods', 'theirs.jar'), 'their own mod');
  const env = { platform: 'linux', home: join(temp, 'home') };
  settings = createSettingsStore({ msmHome: join(temp, 'msm-home'), installEnv: env });
  await settings.set({
    launchers: { prismDataDirs: [prism.root], multimcRoots: [], curseForgeRoots: [] },
  });
  service = makeService();
});

afterEach(async () => {
  await rm(temp, { recursive: true, force: true });
});

/** Makes the test instance as Play does and puts a project's jar into it, as Play would. */
async function playOnce(): Promise<string> {
  await service.createInstance('t');
  await service.run('t', 'project_one', new Uint8Array([7]));
  return join(prism.instancesDir, TEST, 'minecraft', 'mods');
}

describe('Test modpack in its own instance (B767)', () => {
  it('makes MCSuperMods Pack <name> with the jars, the Modrinth mods and Fabric API, and starts it', async () => {
    const result = await service.runModpack('t', jars, [sodium], 'Ruby pack');
    expect(resultSchema.parse(result)).toEqual(result);
    const instance = await packInstance();
    const folder = instance.split(sep).pop() as string;
    expect(result).toMatchObject({
      instanceName: folder,
      modsDir: join(instance, 'minecraft', 'mods'),
      installed: ['golem.jar', 'ruby.jar', 'sodium.jar'],
      removed: [],
      fabricApi: 'installed',
      fabricApiFile: API_FILE,
      launched: true,
      note: null,
    });
    expect((await readdir(join(instance, 'minecraft', 'mods'))).sort()).toEqual([
      '.msm-installed.json',
      API_FILE,
      'golem.jar',
      'ruby.jar',
      'sodium.jar',
    ]);
    const marker = JSON.parse(await readFile(join(instance, '.msm-managed.json'), 'utf8')) as {
      purpose: string;
      owner: string;
    };
    expect(marker).toMatchObject({ purpose: 'pack', owner: 'Ruby pack' });
    const pack = JSON.parse(await readFile(join(instance, 'mmc-pack.json'), 'utf8')) as {
      components: { uid: string }[];
    };
    expect(pack.components.map((component) => component.uid)).toEqual([
      'net.minecraft',
      'net.fabricmc.fabric-loader',
    ]);
    // Prism is given a moment to list the new instance, then started on it.
    expect(slept).toEqual([MODPACK_LAUNCH_WAIT_MS]);
    expect(spawned).toEqual([
      {
        program: join(prism.root, 'prismlauncher'),
        args: ['--dir', prism.root, '--launch', folder],
      },
    ]);
    // The user's same-named folder keeps its own mod only.
    expect(await readdir(join(prism.gameDir(PACK), 'mods'))).toEqual(['theirs.jar']);
  });

  it('leaves the test instance’s mods/ as it was before the modpack test', async () => {
    const testMods = await playOnce();
    const before = await snapshot(testMods);
    expect([...before.keys()]).toContain('project_one.jar');
    await service.runModpack('t', jars, [sodium], 'Ruby pack');
    await service.runModpack('t', [jars[0] as (typeof jars)[number]], [], 'Ruby pack');
    expect(await snapshot(testMods)).toEqual(before);
    // The selected location is still the test instance: Play is unchanged.
    expect((await settings.installTarget())?.instance).toBe(TEST);
  });

  it('uses the same instance again, removes only its own dropped mods and downloads nothing twice', async () => {
    await service.runModpack('t', jars, [sodium], 'Ruby pack');
    const instance = await packInstance();
    const mods = join(instance, 'minecraft', 'mods');
    await writeFile(join(mods, 'added-by-hand.jar'), 'the user added this');
    const count = downloads.length;
    const again = await service.runModpack(
      't',
      [jars[0] as (typeof jars)[number]],
      [],
      'Ruby pack',
    );
    expect(await packInstance()).toBe(instance);
    expect(again).toMatchObject({
      installed: ['ruby.jar'],
      removed: ['golem.jar', 'sodium.jar'],
      fabricApi: 'present',
    });
    expect(downloads).toHaveLength(count);
    expect((await readdir(mods)).sort()).toEqual([
      '.msm-installed.json',
      'added-by-hand.jar',
      API_FILE,
      'ruby.jar',
    ]);
    // No wait before an instance that was there already.
    expect(slept).toEqual([MODPACK_LAUNCH_WAIT_MS]);
  });

  it('gives each modpack its own instance', async () => {
    await service.runModpack('t', jars, [], 'Ruby pack');
    await service.runModpack('t', jars, [], 'Golem pack');
    const names = (await readdir(prism.instancesDir)).filter((name) =>
      name.startsWith('MCSuperMods Pack'),
    );
    expect(
      names.filter((name) => name.startsWith(`MCSuperMods Pack Golem pack (${VERSION})`)),
    ).toHaveLength(1);
    expect(names.filter((name) => name.startsWith(PACK))).toHaveLength(2);
  });

  it('writes nothing outside the pack instance, its staging folder and the download cache; the user’s instances stay byte for byte the same (D5)', async () => {
    const before = await snapshot(prism.root);
    await service.runModpack('t', jars, [sodium], 'Ruby pack');
    await service.runModpack('t', jars, [sodium], 'Ruby pack');
    const instance = await packInstance();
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
        path.startsWith(`${cacheDir}${sep}`);
      expect(inside, path).toBe(true);
    }
  });

  it('refuses a changed Modrinth file before anything is written', async () => {
    const before = await snapshot(prism.root);
    await expect(
      service.runModpack('t', jars, [{ ...sodium, sha512: 'c'.repeat(128) }], 'Ruby pack'),
    ).rejects.toThrow(/does not match its pinned checksum/);
    expect(await snapshot(prism.root)).toEqual(before);
    expect(spawned).toEqual([]);
  });

  it('without its own instance, uses the selected location, but never the shared test instance', async () => {
    const testMods = await playOnce();
    const before = await snapshot(testMods);
    // No name (no Prism Launcher seen by the renderer): the selected location is the test instance.
    await expect(service.runModpack('t', jars, [])).rejects.toThrow(MODPACK_NOT_IN_TEST_INSTANCE);
    expect(await snapshot(testMods)).toEqual(before);
    // One of the user's own Fabric instances, selected in Settings, still works as before.
    await settings.set({
      installTarget: { launcher: 'prism', root: prism.root, instance: 'Mine 0' },
    });
    const result = await service.runModpack('t', jars, []);
    expect(result.instanceName).toBeUndefined();
    expect(result.installed).toEqual(['golem.jar', 'ruby.jar']);
    expect(await snapshot(testMods)).toEqual(before);
    expect(MODPACK_NOT_IN_TEST_INSTANCE).not.toMatch(/[/\\]/);
  });

  it('with a name but no Prism Launcher, goes to the selected location as before', async () => {
    await settings.set({
      launchers: { prismDataDirs: [join(temp, 'nowhere')], multimcRoots: [], curseForgeRoots: [] },
    });
    await expect(service.runModpack('t', jars, [], 'Ruby pack')).rejects.toThrow(
      /No game location was found/,
    );
    expect((await readdir(prism.instancesDir)).filter((name) => name.startsWith(PACK))).toEqual([
      PACK,
    ]);
  });

  it("puts a brought-in modpack's kept files, all but the server's, into its own instance (B1343)", async () => {
    const text = (value: string) => new TextEncoder().encode(value);
    const kept = [
      { path: 'config/msm-soft-stone.toml', side: 'both' as const, data: text('softness = 3\n') },
      { path: 'options.txt', side: 'client' as const, data: text('msmMadeUp:true\n') },
      { path: 'server.properties', side: 'server' as const, data: text('motd=MSM\n') },
    ];
    const result = await service.runModpack('t', jars, [], 'Ruby pack', kept);
    expect(resultSchema.parse(result)).toEqual(result);
    expect(result.kept).toEqual({ installed: 2, notInstalled: 0 });
    const game = join(await packInstance(), 'minecraft');
    expect(await readFile(join(game, 'config', 'msm-soft-stone.toml'), 'utf8')).toBe(
      'softness = 3\n',
    );
    expect(await readFile(join(game, 'options.txt'), 'utf8')).toBe('msmMadeUp:true\n');
    await expect(readFile(join(game, 'server.properties'))).rejects.toThrow();
  });

  it('takes a kept file out of the instance once it leaves the modpack, and leaves the user’s own files (B1351)', async () => {
    const text = (value: string) => new TextEncoder().encode(value);
    const config = { path: 'config/msm-soft-stone.toml', side: 'both' as const, data: text('a\n') };
    const extra = { path: 'config/msm-extra.toml', side: 'client' as const, data: text('b\n') };
    const shaders = { path: 'shaderpacks/msm.zip', side: 'both' as const, data: text('zip') };
    await service.runModpack('t', jars, [], 'Ruby pack', [config, extra, shaders]);
    const instance = await packInstance();
    const game = join(instance, 'minecraft');
    // The user's own file at another path, and the user's change to a kept file MSM put in.
    await writeFile(join(game, 'config', 'theirs.toml'), 'their own\n');
    await writeFile(join(game, 'config', 'msm-extra.toml'), 'changed by the player\n');
    const result = await service.runModpack('t', jars, [], 'Ruby pack', [config]);
    expect(result.kept).toEqual({ installed: 1, notInstalled: 0 });
    // Gone: the kept file that left the modpack, still as MSM wrote it.
    await expect(readFile(join(game, 'shaderpacks', 'msm.zip'))).rejects.toThrow();
    // Stays: the kept file still in the modpack, the user's own file, and the one the player changed.
    expect(await readFile(join(game, 'config', 'msm-soft-stone.toml'), 'utf8')).toBe('a\n');
    expect(await readFile(join(game, 'config', 'theirs.toml'), 'utf8')).toBe('their own\n');
    expect(await readFile(join(game, 'config', 'msm-extra.toml'), 'utf8')).toBe(
      'changed by the player\n',
    );
    // MSM's record sits beside the instance's marker, never in the game folder.
    const record = JSON.parse(await readFile(join(instance, MODPACK_KEPT_RECORD_FILE), 'utf8'));
    expect(Object.keys(record.files)).toEqual(['config/msm-soft-stone.toml']);
    await expect(readFile(join(game, MODPACK_KEPT_RECORD_FILE))).rejects.toThrow();
  });

  it('writes no record of kept files for a modpack that has none (B1351)', async () => {
    await service.runModpack('t', jars, [], 'Ruby pack');
    const instance = await packInstance();
    await expect(readFile(join(instance, MODPACK_KEPT_RECORD_FILE))).rejects.toThrow();
  });

  it('never puts kept files into a selected location that is not the modpack’s own (B1343)', async () => {
    await settings.set({
      installTarget: { launcher: 'prism', root: prism.root, instance: 'Mine 0' },
    });
    const before = await snapshot(prism.gameDir('Mine 0'));
    const kept = [{ path: 'options.txt', side: 'both' as const, data: new Uint8Array([1]) }];
    const result = await service.runModpack('t', jars, [], undefined, kept);
    expect(result.kept).toEqual({ installed: 0, notInstalled: 1 });
    const after = await snapshot(prism.gameDir('Mine 0'));
    expect([...after.keys()].filter((path) => !path.startsWith('mods'))).toEqual(
      [...before.keys()].filter((path) => !path.startsWith('mods')),
    );
  });

  it('carries the modpack name over the channel', () => {
    const request = ipcContract[InvokeChannels.testInMinecraftRunModpack].request;
    expect(
      request.safeParse({ targetId: 'mc-26.3', jars, mods: [], name: 'Ruby pack' }).success,
    ).toBe(true);
    expect(request.safeParse({ targetId: 'mc-26.3', jars, mods: [] }).success).toBe(true);
    expect(request.safeParse({ targetId: 'mc-26.3', jars, mods: [], name: '' }).success).toBe(
      false,
    );
  });
});
