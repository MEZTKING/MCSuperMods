import { createHash } from 'node:crypto';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Downloader, RecipeTargetFacts } from '@msm/interop';
import { createNodeInstallFileSystem } from '@msm/interop/node';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createLocationResolver } from '../../src/main/platform/locations';
import type { RunJava } from '../../src/main/platform/neoforge-installer';
import { createSettingsStore, type SettingsStore } from '../../src/main/platform/settings';
import {
  createTestInMinecraftService,
  type TestInMinecraftService,
} from '../../src/main/platform/test-in-minecraft';
import { InvokeChannels, ipcContract } from '../../src/shared/ipc-contract';
import { type FakeMmcRoot, makeMmcRoot, makeOfficialDir } from '../helpers/fake-launchers';

/**
 * Test in Minecraft on NeoForge (ADR 0159 D6, B1414): the NeoForge test instance made in Prism,
 * the NeoForge jar installed without Fabric API, a Fabric instance refused in words, and the
 * official launcher's route through the pinned installer (stubbed). Versions are made up.
 */

const VERSION = '9.9-msm-test';
const BUILD = '9.9.0.1-beta';
// Prism's component id, as the game location reader knows it (the build stays made up).
const UID = 'net.neoforged';
const INSTALLER = new TextEncoder().encode('made-up neoforge installer');
const INSTALLER_URL = `https://msm-made-up.invalid/neoforge-${BUILD}-installer.jar`;
const NEOFORGE_JAR = new TextEncoder().encode('made-up neoforge mod jar');
const statusSchema = ipcContract[InvokeChannels.testInMinecraftStatus].response;

const recipeFacts = async (): Promise<RecipeTargetFacts> => ({
  mcVersion: VERSION,
  channel: 'release',
  java: 25,
  fabric: { loader: '0.20.1', api: '0.1.0+9.9' } as NonNullable<RecipeTargetFacts['fabric']>,
  neoforge: {
    version: BUILD,
    channel: 'beta',
    installer: {
      url: INSTALLER_URL,
      sha256: createHash('sha256').update(INSTALLER).digest('hex'),
      bytes: INSTALLER.length,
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
let officialDir: string;
let prism: FakeMmcRoot;
let settings: SettingsStore;
let downloads: string[];
let runs: { args: readonly string[] }[];
let service: TestInMinecraftService;

const download: Downloader = async (url) => {
  downloads.push(url);
  if (url === INSTALLER_URL) return INSTALLER;
  throw new Error(`Nothing else is downloaded: ${url}`);
};

/** The installer's client install: adds the profile the real one adds. */
const runJava: RunJava = async (_java, args) => {
  runs.push({ args });
  await writeFile(
    join(args.at(-1) ?? '', 'launcher_profiles.json'),
    JSON.stringify({
      profiles: {
        NeoForge: { name: 'NeoForge', type: 'custom', lastVersionId: `neoforge-${BUILD}` },
      },
    }),
  );
  return { code: 0, timedOut: false, tail: [] };
};

beforeEach(async () => {
  temp = await mkdtemp(join(tmpdir(), 'msm-test-mc-neoforge-'));
  downloads = [];
  runs = [];
  officialDir = await makeOfficialDir(join(temp, 'official'));
  prism = await makeMmcRoot(join(temp, 'prism'), {
    instances: [
      {
        folder: 'fabric-inst',
        name: 'Fabric Instance',
        mcVersion: VERSION,
        loader: { uid: 'net.fabricmc.fabric-loader', version: '0.20.1' },
      },
    ],
  });
  await writeFile(join(prism.root, 'prismlauncher'), '#!/bin/sh\n');
  const env = { platform: 'linux' as const, home: join(temp, 'home') };
  settings = createSettingsStore({ msmHome: join(temp, 'msm-home'), installEnv: env });
  await settings.set({
    minecraftDir: officialDir,
    launchers: { prismDataDirs: [prism.root], multimcRoots: [], curseForgeRoots: [] },
  });
  const fs = createNodeInstallFileSystem({ rename: true });
  service = createTestInMinecraftService({
    fs,
    env,
    locations: createLocationResolver({ fs, env, settings }),
    settings,
    cacheDir: join(temp, 'user-data', 'downloads'),
    download,
    facts: () => ({ mcVersion: VERSION, loader: '0.20.1', api: '0.1.0+9.9' }),
    neoforgeFacts: recipeFacts,
    findJava: async () =>
      ({ ok: true, java: { program: '/made-up/java', version: 25, source: 'path' } }) as never,
    runJava,
    spawnLauncher: async () => {},
    pickProgram: async () => null,
  });
});

afterEach(async () => {
  await rm(temp, { recursive: true, force: true });
});

describe('Test in Minecraft on NeoForge', () => {
  it('says NeoForge in the status and offers the NeoForge test instance', async () => {
    const status = await service.status('t', 'neoforge');
    expect(statusSchema.parse(status)).toEqual(status);
    expect(status).toMatchObject({
      mode: 'install-only',
      modLoader: 'neoforge',
      api: '',
      managedInstanceName: `MCSuperMods Test NeoForge (${VERSION})`,
      canCreateInstance: true,
    });
    // The Fabric status is as before.
    const fabric = await service.status('t');
    expect(fabric.modLoader).toBeUndefined();
    expect(fabric.managedInstanceName).toBe(`MCSuperMods Test (${VERSION})`);
  });

  it('makes the NeoForge test instance and installs the NeoForge jar alone', async () => {
    const made = await service.createInstance('t', 'neoforge');
    expect(made).toMatchObject({ mode: 'launch', managedInstanceSelected: true });
    const dir = prism.instanceDir(`MCSuperMods Test NeoForge (${VERSION})`);
    const pack = JSON.parse(await readFile(join(dir, 'mmc-pack.json'), 'utf8')) as {
      components: { uid: string; version?: string }[];
    };
    expect(pack.components).toContainEqual(expect.objectContaining({ uid: UID, version: BUILD }));
    const result = await service.run('t', 'ruby', NEOFORGE_JAR, undefined, 'neoforge');
    expect(result.launched).toBe(true);
    const mods = await readdir(join(dir, 'minecraft', 'mods'));
    expect(mods.filter((name) => name.endsWith('.jar'))).toEqual(['ruby.jar']);
    expect(downloads).toEqual([]);
  });

  it('refuses a Fabric instance in words', async () => {
    await settings.set({
      installTarget: { launcher: 'prism', root: prism.root, instance: 'fabric-inst' },
    });
    const status = await service.status('t', 'neoforge');
    expect(status.mode).toBe('blocked');
    expect(status.reason).toBe(
      `"Fabric Instance" does not run NeoForge. Choose a NeoForge instance for Minecraft ${VERSION} in Settings, or create the test instance.`,
    );
    await expect(service.run('t', 'ruby', NEOFORGE_JAR, undefined, 'neoforge')).rejects.toThrow(
      'does not run NeoForge',
    );
  });

  it("runs the pinned installer for the official launcher's folder, then puts the jar in", async () => {
    await writeFile(join(officialDir, 'launcher_profiles.json'), '{"profiles":{}}\n');
    const result = await service.run('t', 'ruby', NEOFORGE_JAR, undefined, 'neoforge');
    expect(result.launched).toBe(false);
    expect(downloads).toEqual([INSTALLER_URL]);
    expect(runs).toHaveLength(1);
    expect(runs[0]?.args.slice(2)).toEqual(['--install-client', officialDir]);
    expect(await readFile(join(officialDir, 'mods', 'ruby.jar'))).toEqual(
      Buffer.from(NEOFORGE_JAR),
    );
    // The second time the profile is there: nothing is run again.
    await service.run('t', 'ruby', NEOFORGE_JAR, undefined, 'neoforge');
    expect(runs).toHaveLength(1);
  });

  it("asks for the launcher's first start when its profile file is missing", async () => {
    await expect(service.run('t', 'ruby', NEOFORGE_JAR, undefined, 'neoforge')).rejects.toThrow(
      /Minecraft Launcher|launcher/,
    );
    expect(runs).toEqual([]);
  });
});

describe('Test in Minecraft on a NeoForge modpack', () => {
  it("makes the modpack's own instance on its own NeoForge build, without Fabric API", async () => {
    const result = await service.runModpack(
      't',
      [{ modId: 'ruby', data: NEOFORGE_JAR }],
      [],
      'Neo Pack',
      [],
      { loader: 'neoforge', neoforge: '9.9.0.7-beta' },
    );
    expect(result).toMatchObject({
      instanceName: `MCSuperMods Pack Neo Pack (${VERSION})`,
      installed: ['ruby.jar'],
      fabricApi: 'present',
      fabricApiFile: '',
      launched: true,
    });
    const dir = prism.instanceDir(`MCSuperMods Pack Neo Pack (${VERSION})`);
    const pack = JSON.parse(await readFile(join(dir, 'mmc-pack.json'), 'utf8')) as {
      components: { uid: string; version?: string }[];
    };
    expect(pack.components).toContainEqual(
      expect.objectContaining({ uid: UID, version: '9.9.0.7-beta' }),
    );
    expect(pack.components.some((component) => component.uid.includes('fabric'))).toBe(false);
    expect(
      (await readdir(join(dir, 'minecraft', 'mods'))).filter((name) => name.endsWith('.jar')),
    ).toEqual(['ruby.jar']);
    expect(downloads).toEqual([]);
  });

  it('runs on the pinned build when the modpack names none', async () => {
    await service.runModpack('t', [{ modId: 'ruby', data: NEOFORGE_JAR }], [], 'Pinned', [], {
      loader: 'neoforge',
    });
    const pack = JSON.parse(
      await readFile(
        join(prism.instanceDir(`MCSuperMods Pack Pinned (${VERSION})`), 'mmc-pack.json'),
        'utf8',
      ),
    ) as { components: { uid: string; version?: string }[] };
    expect(pack.components).toContainEqual(expect.objectContaining({ uid: UID, version: BUILD }));
  });

  it('refuses in words without Prism Launcher or a name', async () => {
    await expect(
      service.runModpack('t', [{ modId: 'ruby', data: NEOFORGE_JAR }], [], undefined, [], {
        loader: 'neoforge',
      }),
    ).rejects.toThrow(
      'A NeoForge modpack is tested in its own instance in Prism Launcher. Install Prism Launcher and start it once, then try again.',
    );
  });
});
