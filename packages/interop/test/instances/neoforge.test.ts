/**
 * B1406 (ADR 0159 D6): NeoForge instances by launcher, from made-up facts. Prism and MultiMC name
 * NeoForge's component one way and PolyMC another (B1400 NQ10), so the made-up uids differ too and
 * nothing here may hold a uid literal of its own; a launcher whose metadata lacks the pinned build
 * is refused in words naming Prism; the official launcher's route is the pinned installer's
 * client install.
 */

import { describe, expect, it } from 'vitest';
import {
  describeRecipe,
  type EnsureInstanceDeps,
  ensureInstance,
  findNeoForgeOfficialProfile,
  InstanceError,
  listManaged,
  listMmcInstances,
  neoforgeClientInstall,
  neoforgeClientReadiness,
  neoforgeLauncherRefusal,
  parseInstanceMarker,
  type RecipeNeoForgeFacts,
  type RecipeProjectFacts,
  type RecipeTargetFacts,
  recipeFor,
  recipeMmcPack,
} from '../../src/index';
import { MemoryInstallFileSystem } from '../helpers/memory-install-fs';
import { bytesOf, RELEASE, ROOT, StagingMemoryFs, sha512, stagingIds, text } from './helpers';

const BUILD = '99.0.1-beta';
const PRISM_UID = 'msm.made-up.neoforge';
const POLYMC_UID = 'msm.made-up.neoforge.polymc';

function neoforgeFacts(overrides: Partial<RecipeNeoForgeFacts['launchers']> = {}) {
  const facts: RecipeNeoForgeFacts = {
    version: BUILD,
    channel: 'beta',
    installer: {
      url: `https://msm-made-up.invalid/neoforge/${BUILD}/neoforge-${BUILD}-installer.jar`,
      sha256: 'ab'.repeat(32),
      bytes: 1234,
    },
    launchers: {
      checked: '2026-12-16',
      prism: { uid: PRISM_UID, offersPinned: true },
      multimc: { uid: PRISM_UID, offersPinned: true },
      polymc: { uid: POLYMC_UID, offersPinned: true },
      official: {
        installClientArgument: '--install-client',
        profileFile: 'launcher_profiles.json',
      },
      ...overrides,
    },
  };
  return facts;
}

/** A made-up target with NeoForge's test build. */
const NEO: RecipeTargetFacts = {
  mcVersion: '99.0',
  channel: 'release',
  java: 25,
  fabric: RELEASE.fabric as NonNullable<RecipeTargetFacts['fabric']>,
  neoforge: neoforgeFacts(),
};

/** The same target, but MultiMC lags behind and PolyMC has no build (B1400 NQ10). */
const LAGGING: RecipeTargetFacts = {
  ...NEO,
  neoforge: neoforgeFacts({
    multimc: { uid: PRISM_UID, offersPinned: false, newest: '99.0.0-beta' },
    polymc: { uid: POLYMC_UID, offersPinned: false },
  }),
};

const modded: RecipeProjectFacts = { namespace: 'gems', modId: 'gems', playsWithoutMods: false };

function launcherRoot(config: string): StagingMemoryFs {
  const fs = new StagingMemoryFs();
  fs.seed(`${ROOT}/${config}`, 'InstanceDir=instances\n');
  fs.markForeign();
  return fs;
}

function deps(fs: MemoryInstallFileSystem): EnsureInstanceDeps {
  return { fs, sha512, bytesOf, stagingId: stagingIds() };
}

async function codeOf(run: () => unknown): Promise<string | undefined> {
  try {
    await run();
  } catch (error) {
    return error instanceof InstanceError ? error.code : `other: ${String(error)}`;
  }
  return undefined;
}

describe('a NeoForge recipe', () => {
  it('runs the content jar alone in its own test instance, the build from the facts', () => {
    const recipe = recipeFor({ kind: 'test', loader: 'neoforge' }, modded, NEO);
    expect(recipe.loader).toEqual({
      kind: 'neoforge',
      version: BUILD,
      channel: 'beta',
      launchers: {
        prism: { uid: PRISM_UID, offersPinned: true },
        multimc: { uid: PRISM_UID, offersPinned: true },
        polymc: { uid: POLYMC_UID, offersPinned: true },
      },
    });
    expect(recipe.place).toEqual({
      kind: 'instance',
      role: 'test',
      owner: null,
      name: 'MCSuperMods Test NeoForge (99.0)',
    });
    expect(recipe.mods).toEqual([{ role: 'content', fileName: 'gems.jar', modId: 'gems' }]);
  });

  it('leaves the Fabric recipe as it was when no loader is asked for', () => {
    expect(recipeFor({ kind: 'test' }, modded, NEO)).toEqual(
      recipeFor({ kind: 'test', loader: 'fabric' }, modded, NEO),
    );
    expect(recipeFor({ kind: 'test' }, modded, NEO).place).toMatchObject({
      name: 'MCSuperMods Test (99.0)',
    });
  });

  it('makes modpacks and maps on NeoForge without Fabric API', () => {
    const pack = recipeFor(
      {
        kind: 'modpack',
        name: 'Adventure',
        modIds: ['gems'],
        extraMods: [{ fileName: 'other.jar', projectId: 'AbCd1234' }],
        loader: 'neoforge',
      },
      modded,
      NEO,
    );
    expect(pack.loader.kind).toBe('neoforge');
    expect(pack.mods.map((mod) => mod.role)).toEqual(['content', 'extra']);
    const map = recipeFor(
      {
        kind: 'map',
        name: 'Gem hunt',
        world: { folder: 'Gem hunt', source: '/msm/worlds/sky' },
        loader: 'neoforge',
      },
      modded,
      NEO,
    );
    expect(map.loader.kind).toBe('neoforge');
    expect(map.mods.map((mod) => mod.role)).toEqual(['content']);
  });

  it('is refused in words on a target without NeoForge', () => {
    const run = () => recipeFor({ kind: 'test', loader: 'neoforge' }, modded, RELEASE);
    expect(run).toThrow('NeoForge has no build for Minecraft 9.1 yet.');
    expect(codeOfSync(run)).toBe('recipe.no-neoforge');
  });

  it("says NeoForge's test build on the offer card", () => {
    const recipe = recipeFor({ kind: 'test', loader: 'neoforge' }, modded, NEO);
    expect(describeRecipe(recipe).sentences[0]).toBe(
      `A Prism Launcher instance named MCSuperMods Test NeoForge (99.0), with Minecraft 99.0, NeoForge's test build ${BUILD} and your mod.`,
    );
    const stable = recipeFor({ kind: 'test', loader: 'neoforge' }, modded, {
      ...NEO,
      neoforge: { ...neoforgeFacts(), version: '99.0.2', channel: 'stable' },
    });
    expect(describeRecipe(stable).sentences[0]).toContain(
      'with Minecraft 99.0, NeoForge 99.0.2 and',
    );
  });
});

function codeOfSync(run: () => unknown): string | undefined {
  try {
    run();
  } catch (error) {
    return error instanceof InstanceError ? error.code : `other: ${String(error)}`;
  }
  return undefined;
}

describe("NeoForge's component by launcher", () => {
  it('writes the uid each launcher names, never Fabric Loader beside it', () => {
    const { loader } = recipeFor({ kind: 'test', loader: 'neoforge' }, modded, NEO);
    for (const [launcher, uid] of [
      ['prism', PRISM_UID],
      ['multimc', PRISM_UID],
      ['polymc', POLYMC_UID],
    ] as const) {
      expect(JSON.parse(recipeMmcPack('99.0', loader, launcher))).toEqual({
        components: [
          { important: true, uid: 'net.minecraft', version: '99.0' },
          { uid, version: BUILD },
        ],
        formatVersion: 1,
      });
    }
  });

  it('refuses a launcher whose metadata lacks the build, naming Prism', () => {
    const { loader } = recipeFor({ kind: 'test', loader: 'neoforge' }, modded, LAGGING);
    expect(neoforgeLauncherRefusal('99.0', loader, 'prism')).toBeNull();
    expect(neoforgeLauncherRefusal('99.0', loader, 'multimc')).toBe(
      'MultiMC has no NeoForge build for Minecraft 99.0 yet: use Prism Launcher.',
    );
    expect(neoforgeLauncherRefusal('99.0', loader, 'polymc')).toBe(
      'PolyMC has no NeoForge build for Minecraft 99.0 yet: use Prism Launcher.',
    );
    expect(() => recipeMmcPack('99.0', loader, 'multimc')).toThrow(/use Prism Launcher/);
    const fabric = recipeFor({ kind: 'test' }, modded, LAGGING).loader;
    expect(neoforgeLauncherRefusal('99.0', fabric, 'polymc')).toBeNull();
  });

  it('refuses a NeoForge loader without the launchers named', () => {
    expect(() => recipeMmcPack('99.0', { kind: 'neoforge', version: BUILD })).toThrow(
      /do not name the launchers/,
    );
  });
});

describe('ensureInstance on NeoForge', () => {
  for (const [config, launcher, uid] of [
    ['prismlauncher.cfg', 'prism', PRISM_UID],
    ['multimc.cfg', 'multimc', PRISM_UID],
    ['polymc.cfg', 'polymc', POLYMC_UID],
  ] as const) {
    it(`writes a NeoForge instance for ${launcher} and reads it back`, async () => {
      const fs = launcherRoot(config);
      const recipe = recipeFor({ kind: 'test', loader: 'neoforge' }, modded, NEO);
      const made = await ensureInstance(deps(fs), ROOT, recipe);
      expect(fs.violations).toEqual([]);
      expect(made.folder).toBe('MCSuperMods Test NeoForge (99.0)');
      expect(made.mods.files).toEqual(['gems.jar']);
      expect(JSON.parse(text(await fs.readFile(`${made.instanceDir}/mmc-pack.json`)))).toEqual({
        components: [
          { important: true, uid: 'net.minecraft', version: '99.0' },
          { uid, version: BUILD },
        ],
        formatVersion: 1,
      });
      expect(
        parseInstanceMarker(text(await fs.readFile(`${made.instanceDir}/.msm-managed.json`))),
      ).toMatchObject({ role: 'test', loaderKind: 'neoforge', loader: BUILD, minecraft: '99.0' });
      const [managed] = await listManaged(fs, [ROOT]);
      expect(managed).toMatchObject({
        loaderKind: 'neoforge',
        loaderVersion: BUILD,
        mcVersion: '99.0',
      });
      // A second run finds the same instance and changes nothing.
      const again = await ensureInstance(deps(fs), ROOT, recipe);
      expect(again).toMatchObject({ folder: made.folder, created: false, updated: false });
    });
  }

  it('is read back as NeoForge by discovery with the launchers metadata uid', async () => {
    const fs = launcherRoot('prismlauncher.cfg');
    const facts = neoforgeFacts({ prism: { uid: 'net.neoforged', offersPinned: true } });
    const recipe = recipeFor({ kind: 'test', loader: 'neoforge' }, modded, {
      ...NEO,
      neoforge: facts,
    });
    await ensureInstance(deps(fs), ROOT, recipe);
    const [found] = await listMmcInstances(fs, ROOT, 'prism');
    expect(found).toMatchObject({
      displayName: 'MCSuperMods Test NeoForge (99.0)',
      loader: { kind: 'neoforge', version: BUILD },
    });
  });

  it('keeps the Fabric test instance apart from the NeoForge one', async () => {
    const fs = launcherRoot('prismlauncher.cfg');
    const fabric = await ensureInstance(deps(fs), ROOT, recipeFor({ kind: 'test' }, modded, NEO));
    const neo = await ensureInstance(
      deps(fs),
      ROOT,
      recipeFor({ kind: 'test', loader: 'neoforge' }, modded, NEO),
    );
    expect([fabric.folder, neo.folder]).toEqual([
      'MCSuperMods Test (99.0)',
      'MCSuperMods Test NeoForge (99.0)',
    ]);
    expect(fabric.mods.files).toContain('gems.jar');
    expect(fabric.mods.files.some((file) => file.startsWith('fabric-api-'))).toBe(true);
    expect(neo.mods.files).toEqual(['gems.jar']);
  });

  it('refuses MultiMC and PolyMC in words before writing anything when they lack the build', async () => {
    for (const config of ['multimc.cfg', 'polymc.cfg']) {
      const fs = launcherRoot(config);
      const before = fs.files.size;
      const recipe = recipeFor({ kind: 'test', loader: 'neoforge' }, modded, LAGGING);
      const error = await ensureInstance(deps(fs), ROOT, recipe).catch((caught) => caught);
      expect(error).toBeInstanceOf(InstanceError);
      expect((error as InstanceError).code).toBe('instance.launcher-lacks-loader');
      expect((error as InstanceError).message).toMatch(
        /^(MultiMC|PolyMC) has no NeoForge build for Minecraft 99\.0 yet: use Prism Launcher\.$/,
      );
      expect(fs.files.size).toBe(before);
    }
    // Prism has it, so the same recipe is made there.
    const prism = launcherRoot('prismlauncher.cfg');
    const recipe = recipeFor({ kind: 'test', loader: 'neoforge' }, modded, LAGGING);
    expect((await ensureInstance(deps(prism), ROOT, recipe)).created).toBe(true);
  });

  it('never puts Fabric API into a NeoForge instance', async () => {
    const fs = launcherRoot('prismlauncher.cfg');
    const fabricRecipe = recipeFor({ kind: 'test' }, modded, NEO);
    const recipe = {
      ...recipeFor({ kind: 'test', loader: 'neoforge' }, modded, NEO),
      mods: fabricRecipe.mods,
    };
    expect(await codeOf(() => ensureInstance(deps(fs), ROOT, recipe))).toBe('recipe.bad-input');
  });
});

describe("the official launcher's NeoForge route", () => {
  it('runs the pinned installer with its client argument into the game folder', () => {
    const install = neoforgeClientInstall(NEO, '/home/a/.minecraft', '/cache/neoforge.jar');
    expect(install).toEqual({
      version: BUILD,
      installer: {
        url: `https://msm-made-up.invalid/neoforge/${BUILD}/neoforge-${BUILD}-installer.jar`,
        sha256: 'ab'.repeat(32),
        bytes: 1234,
        fileName: `neoforge-${BUILD}-installer.jar`,
      },
      args: ['-jar', '/cache/neoforge.jar', '--install-client', '/home/a/.minecraft'],
      gameDir: '/home/a/.minecraft',
      profileFile: '/home/a/.minecraft/launcher_profiles.json',
      profile: { name: 'NeoForge', type: 'custom', lastVersionId: `neoforge-${BUILD}` },
    });
  });

  it('is refused on a target without NeoForge and for paths or facts it cannot use', () => {
    expect(() => neoforgeClientInstall(RELEASE, '/g', '/i.jar')).toThrow(
      'NeoForge has no build for Minecraft 9.1 yet.',
    );
    expect(() => neoforgeClientInstall(NEO, 'relative', '/i.jar')).toThrow(/full path/);
    expect(() => neoforgeClientInstall(NEO, '/g', 'i.jar')).toThrow(/full path/);
    const plainHttp = {
      ...NEO,
      neoforge: {
        ...neoforgeFacts(),
        installer: { ...neoforgeFacts().installer, url: 'http://msm-made-up.invalid/i.jar' },
      },
    };
    expect(() => neoforgeClientInstall(plainHttp, '/g', '/i.jar')).toThrow(/secure address/);
    const noHash = {
      ...NEO,
      neoforge: { ...neoforgeFacts(), installer: { ...neoforgeFacts().installer, sha256: 'x' } },
    };
    expect(() => neoforgeClientInstall(noHash, '/g', '/i.jar')).toThrow(/SHA-256/);
  });

  it("needs the launcher's profile file in the game folder", async () => {
    const fs = new MemoryInstallFileSystem();
    const install = neoforgeClientInstall(NEO, '/home/a/.minecraft', '/cache/neoforge.jar');
    expect(await neoforgeClientReadiness(fs, install)).toMatchObject({ reason: 'no-folder' });
    fs.seed('/home/a/.minecraft/options.txt', 'fov:0\n');
    expect(await neoforgeClientReadiness(fs, install)).toMatchObject({
      ok: false,
      reason: 'no-profile-file',
    });
    fs.seed('/home/a/.minecraft/launcher_profiles.json', '{"profiles":{}}');
    expect(await neoforgeClientReadiness(fs, install)).toEqual({ ok: true });
  });

  it('finds the profile the installer added, and only that one', () => {
    const install = neoforgeClientInstall(NEO, '/g', '/i.jar');
    const profiles = {
      profiles: {
        a1: { name: 'Latest release', type: 'latest-release', lastVersionId: 'latest-release' },
        b2: { name: 'NeoForge', type: 'custom', lastVersionId: `neoforge-${BUILD}` },
      },
    };
    expect(findNeoForgeOfficialProfile(JSON.stringify(profiles), install)).toBe('b2');
    expect(findNeoForgeOfficialProfile('{"profiles":{}}', install)).toBeNull();
    expect(findNeoForgeOfficialProfile('not json', install)).toBeNull();
    expect(findNeoForgeOfficialProfile('[]', install)).toBeNull();
  });
});
