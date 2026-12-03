import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, normalize, relative, sep } from 'node:path';
import type { Downloader, InstallFileSystem, RecipeTargetFacts } from '@msm/interop';
import { createNodeInstallFileSystem } from '@msm/interop/node';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createInstancesService, type InstancesService } from '../../src/main/platform/instances';
import { createSettingsStore, type SettingsStore } from '../../src/main/platform/settings';
import { InvokeChannels, ipcContract } from '../../src/shared/ipc-contract';
import type {
  InstanceCurseForgeRequest,
  InstanceEnsureRequest,
  InstancePlanRequest,
} from '../../src/shared/platform';
import {
  type FakeCurseForgeRoot,
  type FakeMmcRoot,
  linkDir,
  makeCurseForgeRoot,
  makeMmcRoot,
} from '../helpers/fake-launchers';

/**
 * MultiMC, PolyMC and CurseForge in main (ADR 0133 D4, D5, B768): instances made in a MultiMC
 * or PolyMC folder added in Settings when there is no Prism, and the CurseForge profile file
 * saved where the user chooses but never inside a launcher's folders. Made-up launcher folders
 * full of the user's own instances, no network, a stub launcher program.
 */

/** Made-up versions; tests never name a real Minecraft version. */
const VERSION = '9.9-msm-test';
const FACTS = {
  mcVersion: VERSION,
  channel: 'release',
  java: 25,
  fabric: { loader: '0.20.1', api: '0.1.0+9.9' },
} as unknown as RecipeTargetFacts;
const TEST = `MCSuperMods Test (${VERSION})`;
const API_JAR = new TextEncoder().encode('fake fabric api');
const MOD_JAR = zipSync({ 'fabric.mod.json': strToU8('{"id":"ruby"}') });
const FOREIGN = Array.from({ length: 6 }, (_, i) => `Mine ${i}`);

let temp: string;
let settings: SettingsStore;
let service: InstancesService;
let writes: string[];
let spawned: { program: string; args: readonly string[] }[];
let savePath: string | null;
let saveTitles: string[];

const download: Downloader = async (url) => {
  if (url.endsWith('.sha512')) {
    return strToU8(createHash('sha512').update(API_JAR).digest('hex'));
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

function makeService(withSave = true): InstancesService {
  return createInstancesService({
    fs: recordingFs(),
    env: { platform: 'linux', home: join(temp, 'home') },
    settings,
    msmHome: join(temp, 'msm-home'),
    cacheDir: join(temp, 'user-data', 'downloads'),
    download,
    targetFacts: () => FACTS,
    spawnLauncher: async (program, args) => {
      spawned.push({ program, args });
    },
    sleep: async () => {},
    ...(withSave
      ? {
          saveFilePath: async (opts: { title: string; defaultName: string }) => {
            saveTitles.push(`${opts.title}: ${opts.defaultName}`);
            return savePath;
          },
        }
      : {}),
  });
}

const project = { namespace: 'ruby', modId: 'ruby', playsWithoutMods: false };

function plan(action: InstancePlanRequest['action']): InstancePlanRequest {
  return { targetId: 'mc-test', action, project };
}

function ensure(action: InstancePlanRequest['action']): InstanceEnsureRequest {
  return { ...plan(action), jars: [{ modId: 'ruby', data: MOD_JAR }] };
}

function profileRequest(): InstanceCurseForgeRequest {
  return { targetId: 'mc-test', project, jars: [{ modId: 'ruby', data: MOD_JAR }] };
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

async function mmcRoot(name: string, config: 'multimc.cfg' | 'polymc.cfg'): Promise<FakeMmcRoot> {
  const root = await makeMmcRoot(join(temp, name), {
    configFile: config,
    instances: FOREIGN.map((folder, i) => ({
      folder,
      mcVersion: VERSION,
      loader: i % 2 === 0 ? { uid: 'net.fabricmc.fabric-loader', version: '0.1' } : null,
      worlds: [`World ${i}`],
    })),
  });
  await writeFile(join(root.root, 'accounts.json'), '{"accounts":["secret"]}');
  return root;
}

async function useLaunchers(
  launchers: Partial<{
    prismDataDirs: string[];
    multimcRoots: string[];
    curseForgeRoots: string[];
  }>,
): Promise<void> {
  await settings.set({
    launchers: { prismDataDirs: [], multimcRoots: [], curseForgeRoots: [], ...launchers },
  });
}

beforeEach(async () => {
  temp = await mkdtemp(join(tmpdir(), 'msm-main-launchers-'));
  writes = [];
  spawned = [];
  savePath = null;
  saveTitles = [];
  settings = createSettingsStore({
    msmHome: join(temp, 'msm-home'),
    installEnv: { platform: 'linux', home: join(temp, 'home') },
  });
  await useLaunchers({});
  service = makeService();
});

afterEach(async () => {
  await rm(temp, { recursive: true, force: true });
});

describe('MultiMC and PolyMC (B768)', () => {
  it('makes, lists and starts the instance in a MultiMC folder added in Settings, and leaves its other instances byte for byte the same (D5)', async () => {
    const multimc = await mmcRoot('MultiMC', 'multimc.cfg');
    await writeFile(join(multimc.root, 'MultiMC'), '#!/bin/sh\n');
    await useLaunchers({ multimcRoots: [multimc.root] });
    const before = await snapshot(multimc.root);

    const planned = await service.plan(plan({ kind: 'test' }));
    if (!planned.ok) throw new Error(planned.message);
    expect(ipcContract[InvokeChannels.instancesPlan].response.safeParse(planned).success).toBe(
      true,
    );
    expect(planned.launcher).toBe('multimc');
    expect(planned.sentences[0]).toBe(
      `A MultiMC instance named ${TEST}, with Minecraft ${VERSION}, Fabric Loader 0.20.1, your mod and Fabric API.`,
    );
    // MultiMC brings no Java: said before the closing line.
    expect(planned.sentences.at(-2)).toMatch(/^Minecraft .* needs Java 25\. MultiMC does not/);
    expect(planned.sentences.at(-1)).toBe('Your other instances are not touched.');
    expect(writes).toEqual([]);

    const made = await service.ensure(ensure({ kind: 'test' }));
    expect(made).toMatchObject({ ok: true, name: TEST, created: true });
    const cfg = await readFile(join(multimc.instanceDir(TEST), 'instance.cfg'), 'utf8');
    expect(cfg).toMatch(/^InstanceType=OneSix$/m);
    expect((await service.list()).map((thing) => [thing.name, thing.launcher])).toEqual([
      [TEST, 'multimc'],
    ]);

    const launched = await service.launch(
      plan({ kind: 'test', join: { host: '127.0.0.1', port: 25566 } }),
    );
    expect(launched).toEqual({ ok: true, name: TEST, launched: true, note: null });
    expect(spawned).toEqual([
      {
        program: join(multimc.root, 'MultiMC'),
        args: ['--dir', multimc.root, '--launch', TEST, '--server', '127.0.0.1:25566'],
      },
    ]);

    // D5: everything else in the MultiMC folder is as it was; writes only in MSM's folders.
    const after = await snapshot(multimc.root);
    for (const [path, bytes] of before) expect(after.get(path), path).toBe(bytes);
    for (const path of after.keys()) {
      if (before.has(path)) continue;
      expect(path.startsWith(join('instances', TEST)), path).toBe(true);
    }
    const instances = normalize(multimc.instancesDir);
    for (const path of writes) {
      const rel = relative(instances, path);
      const inOwn =
        !rel.startsWith('..') &&
        (rel.split(sep)[0] === TEST || rel.startsWith(`.msm-staging${sep}`));
      const inCache = path.startsWith(normalize(join(temp, 'user-data')) + sep);
      expect(inOwn || inCache, path).toBe(true);
    }
  });

  it('in a PolyMC folder, says to start PolyMC when its program is not found', async () => {
    const polymc = await mmcRoot('PolyMC', 'polymc.cfg');
    await useLaunchers({ multimcRoots: [polymc.root] });
    const planned = await service.plan(plan({ kind: 'test' }));
    expect(planned).toMatchObject({ ok: true, launcher: 'polymc' });
    await service.ensure(ensure({ kind: 'test' }));
    expect(await service.launch(plan({ kind: 'test' }))).toEqual({
      ok: true,
      name: TEST,
      launched: false,
      note: `Start PolyMC and choose "${TEST}".`,
    });
    expect((await service.list()).map((thing) => thing.launcher)).toEqual(['polymc']);
  });

  it('never writes into a folder the launcher has not started in, and Prism comes first', async () => {
    const bare = join(temp, 'not-a-launcher');
    await mkdir(join(bare, 'instances'), { recursive: true });
    await useLaunchers({ multimcRoots: [bare] });
    expect(await service.plan(plan({ kind: 'test' }))).toMatchObject({ ok: true, launcher: null });
    expect(await service.ensure(ensure({ kind: 'test' }))).toMatchObject({
      ok: false,
      code: 'no-launcher',
    });
    expect(await readdir(join(bare, 'instances'))).toEqual([]);
    expect(writes).toEqual([]);

    const prism = await makeMmcRoot(join(temp, 'prism'), { instances: [] });
    const multimc = await mmcRoot('MultiMC', 'multimc.cfg');
    await useLaunchers({ prismDataDirs: [prism.root], multimcRoots: [multimc.root] });
    expect(await service.plan(plan({ kind: 'test' }))).toMatchObject({
      ok: true,
      launcher: 'prism',
    });
    await service.ensure(ensure({ kind: 'test' }));
    expect(await readdir(prism.instancesDir)).toEqual([TEST]);
    expect((await readdir(multimc.instancesDir)).sort()).toEqual([...FOREIGN].sort());
  });
});

describe('the CurseForge profile file (B768)', () => {
  let curseforge: FakeCurseForgeRoot;
  let downloads: string;

  beforeEach(async () => {
    curseforge = await makeCurseForgeRoot(join(temp, 'curseforge', 'minecraft'), {
      instances: [
        {
          folder: 'Their pack',
          gameVersion: VERSION,
          baseModLoader: { name: 'fabric-0.20.1-9.9' },
          worlds: ['Base'],
        },
        { folder: 'Vanilla', gameVersion: VERSION },
      ],
    });
    await writeFile(join(curseforge.gameDir('Their pack'), 'mods.txt'), 'theirs');
    downloads = join(temp, 'home', 'Downloads');
    await mkdir(downloads, { recursive: true });
    await useLaunchers({ curseForgeRoots: [curseforge.root] });
  });

  it('saves the profile where the user chooses, with the jar and Fabric API, and touches no CurseForge folder (D5)', async () => {
    const before = await snapshot(curseforge.root);
    savePath = join(downloads, 'ruby.zip');
    const result = await service.curseForgeProfile(profileRequest());
    expect(result).toEqual({ ok: true, path: savePath });
    expect(
      ipcContract[InvokeChannels.instancesCurseForgeProfile].response.safeParse(result).success,
    ).toBe(true);
    expect(saveTitles).toEqual([`Save the CurseForge profile: ruby-${VERSION}-curseforge.zip`]);
    const entries = unzipSync(new Uint8Array(await readFile(savePath)));
    expect(Object.keys(entries).sort()).toEqual([
      'manifest.json',
      'overrides/mods/fabric-api-0.1.0+9.9.jar',
      'overrides/mods/ruby.jar',
    ]);
    expect(JSON.parse(strFromU8(entries['manifest.json'] as Uint8Array))).toMatchObject({
      manifestType: 'minecraftModpack',
      manifestVersion: 1,
      minecraft: { version: VERSION, modLoaders: [{ id: 'fabric-0.20.1', primary: true }] },
      files: [],
      overrides: 'overrides',
    });
    expect(entries['overrides/mods/ruby.jar']).toEqual(MOD_JAR);
    expect(entries['overrides/mods/fabric-api-0.1.0+9.9.jar']).toEqual(API_JAR);
    expect(await snapshot(curseforge.root)).toEqual(before);
    // Only the cache (Fabric API) and the chosen file were written.
    for (const path of writes) {
      expect(
        path === normalize(savePath) || path.startsWith(normalize(join(temp, 'user-data')) + sep),
        path,
      ).toBe(true);
    }
  });

  it("refuses to save inside a launcher's folders, also through a link, and writes nothing there", async () => {
    const prism = await makeMmcRoot(join(temp, 'prism'), { instances: [] });
    await useLaunchers({ prismDataDirs: [prism.root], curseForgeRoots: [curseforge.root] });
    const before = await snapshot(curseforge.root);
    const prismBefore = await snapshot(prism.root);
    await linkDir(curseforge.gameDir('Their pack'), join(downloads, 'shortcut'));
    for (const path of [
      join(curseforge.gameDir('Their pack'), 'mods', 'ruby.zip'),
      join(curseforge.root, 'ruby.zip'),
      join(prism.instancesDir, 'ruby.zip'),
      join(downloads, 'shortcut', 'ruby.zip'),
    ]) {
      savePath = path;
      const result = await service.curseForgeProfile(profileRequest());
      expect(result, path).toMatchObject({ ok: false, code: 'not-managed' });
      if (!result.ok) expect(result.message).toMatch(/does not save into a launcher's folders/);
    }
    expect(await snapshot(curseforge.root)).toEqual(before);
    expect(await snapshot(prism.root)).toEqual(prismBefore);
  });

  it('answers in words: cancelled, no mod, no save dialog', async () => {
    savePath = null;
    expect(await service.curseForgeProfile(profileRequest())).toEqual({ ok: true, path: null });
    expect(
      await service.curseForgeProfile({
        ...profileRequest(),
        project: { ...project, modId: null },
      }),
    ).toMatchObject({ ok: false, code: 'bad-input' });
    expect(await makeService(false).curseForgeProfile(profileRequest())).toMatchObject({
      ok: false,
      code: 'failed',
    });
    expect(writes.filter((path) => !path.startsWith(normalize(join(temp, 'user-data'))))).toEqual(
      [],
    );
  });
});
