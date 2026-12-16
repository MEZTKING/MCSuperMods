import { createHash } from 'node:crypto';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import type { Downloader, RecipeTargetFacts } from '@msm/interop';
import { createNodeInstallFileSystem } from '@msm/interop/node';
import { strToU8, zipSync } from 'fflate';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createPlayService, type TargetDevFacts } from '../../src/main/platform/play';
import { createSettingsStore, type SettingsStore } from '../../src/main/platform/settings';
import type { PlayInput } from '../../src/shared/platform';
import { type FakeMmcRoot, makeMmcRoot } from '../helpers/fake-launchers';

/**
 * Play on NeoForge (ADR 0159 D6, B1414): the NeoForge test instance `MCSuperMods Test NeoForge
 * (<mc>)` made by its recipe in Prism, the NeoForge mod jar alone in its mods (no Fabric API),
 * the dev mode's files the same as Fabric's, the status naming the loader, and Reload reading the
 * NeoForge jar. Every version and component id is made up.
 */

const MC = '9.9-msm-test';
const BUILD = '9.9.0.1-beta';
const UID = 'msm.made-up.neoforge';
const API = '0.1.0+9.9';
const API_JAR = new TextEncoder().encode('fake fabric api');
const DEV_FACTS: TargetDevFacts = {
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
};
const FABRIC_JAR = zipSync({
  'fabric.mod.json': strToU8('{"id":"ruby"}'),
  'META-INF/jars/msm_runtime-1.8.0.jar': new Uint8Array([1, 2, 3]),
});
const NEOFORGE_JAR = zipSync({
  'META-INF/neoforge.mods.toml': strToU8('modLoader = "javafml"\n[[mods]]\nmodId = "ruby"\n'),
  'META-INF/jarjar/msm_runtime-1.8.0.jar': new Uint8Array([1, 2, 3]),
});

const download: Downloader = async (url) =>
  url.endsWith('.sha512') ? strToU8(createHash('sha512').update(API_JAR).digest('hex')) : API_JAR;

const recipeFacts = async (): Promise<RecipeTargetFacts> => ({
  mcVersion: MC,
  channel: 'release',
  java: 25,
  fabric: { loader: '0.20.1', api: API } as NonNullable<RecipeTargetFacts['fabric']>,
  neoforge: {
    version: BUILD,
    channel: 'beta',
    installer: {
      url: `https://msm-made-up.invalid/neoforge-${BUILD}-installer.jar`,
      sha256: 'ab'.repeat(32),
      bytes: 10,
    },
    launchers: {
      checked: '2026-12-16',
      prism: { uid: UID, offersPinned: true },
      multimc: { uid: UID, offersPinned: true },
      polymc: { uid: `${UID}.polymc`, offersPinned: true },
      official: {
        installClientArgument: '--install-client',
        profileFile: 'launcher_profiles.json',
      },
    },
  },
});

let temp: string;
let prism: FakeMmcRoot;
let settings: SettingsStore;
let spawned: string[][];

function service() {
  return createPlayService({
    fs: createNodeInstallFileSystem({ rename: true }),
    env: { platform: 'linux', home: join(temp, 'home') },
    settings,
    cacheDir: join(temp, 'downloads'),
    appVersion: async () => '1.5.38-test',
    transpile: async (source) => ({ js: source }),
    download,
    facts: () => ({ mcVersion: MC, loader: '0.20.1', api: API }),
    devFacts: () => DEV_FACTS,
    recipeFacts,
    spawnLauncher: async (_program, args) => {
      spawned.push([...args]);
    },
  });
}

function playInput(loader?: 'fabric' | 'neoforge'): PlayInput {
  return {
    targetId: 'mc-a',
    ...(loader === undefined ? {} : { loader }),
    modId: 'ruby',
    jar: loader === 'neoforge' ? NEOFORGE_JAR : FABRIC_JAR,
    outputs: [
      { path: 'data/ruby/recipe/gem.json', contents: { type: 'minecraft:crafting_shaped' } },
      { path: 'assets/ruby/lang/en_us.json', contents: { 'item.ruby.gem': 'Gem' } },
    ],
    namespaces: ['ruby'],
    items: [{ id: 'ruby:gem' }],
  } as PlayInput;
}

/** Every file under `dir` but the mods, with its text (the dev mode's files). */
async function devFiles(dir: string): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  const walk = async (at: string): Promise<void> => {
    for (const entry of await readdir(at, { withFileTypes: true })) {
      const path = join(at, entry.name);
      const rel = relative(dir, path);
      if (rel === 'mods') continue;
      if (entry.isDirectory()) await walk(path);
      else out[rel] = await readFile(path, 'utf8');
    }
  };
  await walk(dir);
  return out;
}

beforeEach(async () => {
  temp = await mkdtemp(join(tmpdir(), 'msm-play-neoforge-'));
  spawned = [];
  prism = await makeMmcRoot(join(temp, 'prism'), { instances: [] });
  await writeFile(join(prism.root, 'prismlauncher'), '#!/bin/sh\n');
  settings = createSettingsStore({
    msmHome: join(temp, 'msm-home'),
    installEnv: { platform: 'linux', home: join(temp, 'home') },
  });
  await settings.set({
    launchers: { prismDataDirs: [prism.root], multimcRoots: [], curseForgeRoots: [] },
  });
});

afterEach(async () => {
  await rm(temp, { recursive: true, force: true });
});

describe('Play on NeoForge', () => {
  it('makes the NeoForge test instance with the NeoForge jar and no Fabric API', async () => {
    const play = service();
    const result = await play.play(playInput('neoforge'));
    expect(result.ok ? 'ok' : result.message).toBe('ok');
    const name = `MCSuperMods Test NeoForge (${MC})`;
    expect(result).toMatchObject({ ok: true, launched: true });
    const dir = prism.instanceDir(name);
    const pack = JSON.parse(await readFile(join(dir, 'mmc-pack.json'), 'utf8')) as {
      components: { uid: string; version?: string }[];
    };
    expect(pack.components).toContainEqual(expect.objectContaining({ uid: UID, version: BUILD }));
    expect(pack.components.some((c) => c.uid.includes('fabric'))).toBe(false);
    const mods = (await readdir(join(dir, 'minecraft', 'mods'))).filter((n) => n.endsWith('.jar'));
    expect(mods).toEqual(['ruby.jar']);
    expect(await readFile(join(dir, 'minecraft', 'mods', 'ruby.jar'))).toEqual(
      Buffer.from(NEOFORGE_JAR),
    );
    // Prism is asked to start that instance.
    expect(spawned.at(-1)?.join(' ')).toContain(name);
    // The status names the loader and the NeoForge instance.
    const status = await play.status('mc-a', 'neoforge');
    expect(status).toMatchObject({ loader: 'neoforge', instanceName: name, instance: 'ready' });
    // The Fabric test instance was not made.
    expect(await readdir(join(prism.root, 'instances'))).toEqual([name]);
  });

  it('writes the same dev mode files for both loaders', async () => {
    const fabric = await service().play(playInput());
    expect(fabric.ok ? 'ok' : fabric.message).toBe('ok');
    const neoforge = await service().play(playInput('neoforge'));
    expect(neoforge.ok ? 'ok' : neoforge.message).toBe('ok');
    const a = await devFiles(join(prism.instanceDir(`MCSuperMods Test (${MC})`), 'minecraft'));
    const b = await devFiles(
      join(prism.instanceDir(`MCSuperMods Test NeoForge (${MC})`), 'minecraft'),
    );
    expect(Object.keys(a).length).toBeGreaterThan(3);
    expect(Object.keys(b).sort()).toEqual(Object.keys(a).sort());
    for (const [path, text] of Object.entries(a)) {
      if (path === 'options.txt') {
        // The instance's recipe writes its first line before Play adds the dev pack's.
        expect(b[path]?.split('\n').sort()).toEqual(text.split('\n').sort());
        continue;
      }
      if (path !== 'msm-dev/installed.json') {
        expect([path, b[path]]).toEqual([path, text]);
        continue;
      }
      // The installed record names each loader's own jar; the rest is the same.
      const { jar: fabricJar, ...fabricRest } = JSON.parse(text) as { jar: { fabricApi: string } };
      const { jar: neoforgeJar, ...neoforgeRest } = JSON.parse(b[path] ?? '{}') as {
        jar: { fabricApi: string };
      };
      expect(neoforgeRest).toEqual(fabricRest);
      expect(fabricJar.fabricApi).toBe(API);
      expect(neoforgeJar.fabricApi).toBe(`neoforge-${BUILD}`);
    }
  });

  it('keeps the Fabric case unchanged with no loader named', async () => {
    const play = service();
    const result = await play.play(playInput());
    expect(result.ok ? 'ok' : result.message).toBe('ok');
    const status = await play.status('mc-a');
    expect(status.loader).toBeUndefined();
    expect(status.instanceName).toBe(`MCSuperMods Test (${MC})`);
    const mods = (
      await readdir(join(prism.instanceDir(`MCSuperMods Test (${MC})`), 'minecraft', 'mods'))
    ).sort();
    expect(mods).toContain(`fabric-api-${API}.jar`);
  });

  it('refuses Play on NeoForge in words when the version has no NeoForge build', async () => {
    const play = createPlayService({
      fs: createNodeInstallFileSystem({ rename: true }),
      env: { platform: 'linux', home: join(temp, 'home') },
      settings,
      cacheDir: join(temp, 'downloads'),
      appVersion: async () => '1.5.38-test',
      transpile: async (source) => ({ js: source }),
      download,
      facts: () => ({ mcVersion: MC, loader: '0.20.1', api: API }),
      devFacts: () => DEV_FACTS,
      recipeFacts: async () => {
        const { neoforge: _, ...rest } = await recipeFacts();
        return rest;
      },
      spawnLauncher: async () => {},
    });
    const result = await play.play(playInput('neoforge'));
    expect(result).toMatchObject({
      ok: false,
      message: `NeoForge has no build for Minecraft ${MC} yet.`,
    });
  });
});
