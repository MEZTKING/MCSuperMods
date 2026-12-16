/**
 * Play, Test in Minecraft and Play without mods on an older built-in target (ADR 0158 D8,
 * B1382): its Fabric facts make the test instance (Fabric Loader, Fabric API and the runtime on
 * the target's version), and every recipe carries the Java the target's game needs, which a
 * launcher that brings no Java is told in words. Chosen by fact (`support: 'older'`), never by a
 * version written here.
 */
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { flavourSentences, recipeFor } from '@msm/interop';
import { createNodeInstallFileSystem } from '@msm/interop/node';
import { builtInTargets } from '@msm/targets';
import { afterEach, describe, expect, it } from 'vitest';
import { builtInRecipeFacts } from '../../src/main/platform/instances';
import { createLocationResolver } from '../../src/main/platform/locations';
import { createSettingsStore } from '../../src/main/platform/settings';
import {
  builtInFabricFacts,
  createTestInMinecraftService,
} from '../../src/main/platform/test-in-minecraft';
import { makeMmcRoot, makeOfficialDir } from '../helpers/fake-launchers';

const older = builtInTargets.filter((bundle) => bundle.target.support === 'older');
const project = { namespace: 'demo', modId: 'demo', playsWithoutMods: false };

let temp: string | undefined;

afterEach(async () => {
  if (temp !== undefined) await rm(temp, { recursive: true, force: true });
  temp = undefined;
});

it('has an older built-in target with Fabric facts', () => {
  expect(older.length).toBeGreaterThan(0);
  for (const bundle of older) expect(bundle.target.fabric, bundle.target.id).toBeDefined();
});

describe.each(older.map((bundle) => [bundle.target.id, bundle.target] as const))(
  '%s',
  (id, target) => {
    const fabric = target.fabric;
    if (fabric === undefined) throw new Error(`${id} has no Fabric facts`);

    it('gives Test in Minecraft its Fabric facts instead of saying it has none', () => {
      expect(builtInFabricFacts(id)).toEqual({
        mcVersion: target.mcVersion,
        loader: fabric.loader,
        api: fabric.api,
      });
    });

    it('plays and tests the mod with Fabric on its version and its own Java', () => {
      const facts = builtInRecipeFacts(id);
      expect(facts).toMatchObject({ mcVersion: target.mcVersion, java: target.java, fabric });
      for (const kind of ['test', 'game'] as const) {
        const recipe = recipeFor({ kind }, project, facts);
        expect(recipe.mcVersion).toBe(target.mcVersion);
        expect(recipe.java).toBe(target.java);
        expect(recipe.loader).toEqual({ kind: 'fabric', version: fabric.loader });
        expect(recipe.mods.map((mod) => mod.role)).toEqual(['content', 'fabric-api']);
      }
    });

    it('plays without mods on its version with its own Java, said where the launcher brings none', () => {
      const recipe = recipeFor(
        { kind: 'plain' },
        { namespace: 'demo', modId: null, playsWithoutMods: true },
        builtInRecipeFacts(id),
      );
      expect(recipe.loader).toEqual({ kind: 'none', version: null });
      expect(recipe.mods).toEqual([]);
      expect(recipe.java).toBe(target.java);
      expect(flavourSentences(recipe, 'multimc')[0]).toBe(
        `Minecraft ${target.mcVersion} needs Java ${target.java}. MultiMC does not download it, so if the game does not start, choose a Java ${target.java} in the instance's settings there.`,
      );
      expect(flavourSentences(recipe, 'prism')).toEqual([]);
    });

    it('creates the managed test instance on its version with its Fabric Loader', async () => {
      temp = await mkdtemp(join(tmpdir(), 'msm-older-play-'));
      const api = new TextEncoder().encode('fake fabric api');
      const prism = await makeMmcRoot(join(temp, 'prism'), { instances: [] });
      const env = { platform: 'linux', home: join(temp, 'home') };
      const settings = createSettingsStore({ msmHome: join(temp, 'msm-home'), installEnv: env });
      await settings.set({
        minecraftDir: await makeOfficialDir(join(temp, 'official')),
        launchers: { prismDataDirs: [prism.root], multimcRoots: [], curseForgeRoots: [] },
      });
      const fs = createNodeInstallFileSystem();
      const service = createTestInMinecraftService({
        fs,
        env,
        locations: createLocationResolver({ fs, env, settings }),
        settings,
        cacheDir: join(temp, 'downloads'),
        download: async (url) =>
          url.endsWith('.sha512')
            ? new TextEncoder().encode(createHash('sha512').update(api).digest('hex'))
            : api,
        facts: () => builtInFabricFacts(id),
        spawnLauncher: async () => {},
        pickProgram: async () => null,
      });
      const status = await service.createInstance(id);
      expect(status).toMatchObject({ mode: 'launch', managedInstanceSelected: true });
      const name = `MCSuperMods Test (${target.mcVersion})`;
      const pack = JSON.parse(
        await readFile(join(prism.instancesDir, name, 'mmc-pack.json'), 'utf8'),
      ) as { components: { uid: string; version?: string }[] };
      expect(pack.components.map(({ uid, version }) => [uid, version])).toEqual([
        ['net.minecraft', target.mcVersion],
        ['net.fabricmc.fabric-loader', fabric.loader],
      ]);
    });
  },
);
