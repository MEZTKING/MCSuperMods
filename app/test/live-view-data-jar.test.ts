import { existsSync } from 'node:fs';
import { copyFile, mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { createNodeInstallFileSystem } from '@msm/interop/node';
import { builtInTargets } from '@msm/targets';
import { unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { createLocationResolver } from '../src/main/platform/locations';
import { createMinecraftService } from '../src/main/platform/minecraft';
import { createSettingsStore, resolveMsmHome } from '../src/main/platform/settings';
import { LIVE_VIEW_DATA_FOLDERS } from '../src/shared/platform';

/**
 * The live views' folders against the client jar Fabric Loom caches for the engine-mod build
 * (`<gradle user home>/caches/fabric-loom/<mc version>/minecraft-client.jar`): entry names only,
 * no file is read or kept. Skipped without a jar: MSM never bundles Mojang files.
 */
function loomJar(mcVersion: string): string | undefined {
  const gradleHome = process.env.GRADLE_USER_HOME ?? join(homedir(), '.gradle');
  const path = join(gradleHome, 'caches', 'fabric-loom', mcVersion, 'minecraft-client.jar');
  return existsSync(path) ? path : undefined;
}

/**
 * The `data/minecraft/` folders the target's vendored `files.json` lists JSON files in: a folder a
 * version's game lacks (1.21.11 has no `block_transformer` or `context_int_provider`, ADR 0158
 * A4) or fills with no vanilla file (its `predicate`) is not asked of its jar, and its view says
 * the file was not found (B1378).
 */
async function vendoredFolders(bundle: (typeof builtInTargets)[number]): Promise<Set<string>> {
  const url = new URL('files.json', bundle.vendored.mcmetaVersion);
  const files = JSON.parse(await readFile(url, 'utf8')) as { files: Record<string, string> };
  const out = new Set<string>();
  for (const path of Object.keys(files.files)) {
    if (!path.startsWith('data/minecraft/') || !path.endsWith('.json')) continue;
    const parts = path.slice('data/minecraft/'.length).split('/');
    for (let n = 1; n < parts.length; n += 1) out.add(parts.slice(0, n).join('/'));
  }
  return out;
}

/** How many JSON files the target's vendored `files.json` lists in `folders`. */
async function vendoredCount(
  bundle: (typeof builtInTargets)[number],
  folders: readonly string[],
): Promise<number> {
  const url = new URL('files.json', bundle.vendored.mcmetaVersion);
  const files = JSON.parse(await readFile(url, 'utf8')) as { files: Record<string, string> };
  return Object.keys(files.files).filter(
    (path) =>
      path.endsWith('.json') &&
      folders.some((folder) => path.startsWith(`data/minecraft/${folder}/`)),
  ).length;
}

describe('the live views data folders in the client jar (ADR 0120 D11)', () => {
  for (const bundle of builtInTargets) {
    const { target } = bundle;
    const jar = loomJar(target.mcVersion);
    it.skipIf(jar === undefined)(`each has JSON files in the ${target.mcVersion} jar`, async () => {
      const vendored = await vendoredFolders(bundle);
      const names: string[] = [];
      unzipSync(new Uint8Array(await readFile(jar as string)), {
        filter: (file) => {
          names.push(file.name);
          return false;
        },
      });
      const worldgen = target.worldgen.terrainPreview?.dataFolders ?? [];
      let total = 0;
      for (const folder of LIVE_VIEW_DATA_FOLDERS) {
        // Not already a world generation folder, nor inside or around one.
        for (const other of worldgen) {
          expect(folder === other || folder.startsWith(`${other}/`), folder).toBe(false);
          expect(other.startsWith(`${folder}/`), folder).toBe(false);
        }
        const count = names.filter(
          (name) => name.startsWith(`data/minecraft/${folder}/`) && name.endsWith('.json'),
        ).length;
        if (vendored.has(folder)) expect(count, folder).toBeGreaterThan(0);
        else expect(count, folder).toBe(0);
        total += count;
      }
      if (target.support === 'older') {
        // An older version has fewer (1.21.11: 4,846, B1378): as many as its files.json lists.
        expect(total).toBe(await vendoredCount(bundle, LIVE_VIEW_DATA_FOLDERS));
      } else {
        // B600 counted 3,875 more files on 26.3 and B1157 2,042 recipes; a new snapshot may add some.
        expect(total).toBeGreaterThan(5000);
        expect(total).toBeLessThan(8000);
      }
      expect(names.some((name) => name.startsWith('data/minecraft/item_modifier/'))).toBe(false);
    });
  }
});

describe("the jar's recipes through the asset cache (B1165, B1157 TQ18)", () => {
  const jar = loomJar('26.3');
  it.skipIf(jar === undefined)(
    'extracts the recipe folder and reads 2,042 files on a 26.3 jar',
    async () => {
      const temp = await mkdtemp(join(tmpdir(), 'msm-recipes-'));
      try {
        const installEnv = { platform: 'linux', home: join(temp, 'home') };
        const msmHome = resolveMsmHome({ MSM_HOME: join(temp, 'msm-home') }, installEnv.home);
        const minecraftDir = join(temp, 'minecraft');
        await mkdir(join(minecraftDir, 'versions', '26.3'), { recursive: true });
        await copyFile(jar as string, join(minecraftDir, 'versions', '26.3', '26.3.jar'));
        const settings = createSettingsStore({ msmHome, installEnv });
        await settings.set({ minecraftDir });
        const fs = createNodeInstallFileSystem();
        const service = createMinecraftService({
          msmHome,
          fs,
          locations: createLocationResolver({ fs, env: installEnv, settings }),
          dataFoldersFor: () => null,
          liveViewDataFoldersFor: () => ['recipe'],
        });
        expect((await service.extract('26.3')).dataFolders).toEqual(['recipe']);
        const answer = await service.readDataFiles('26.3', ['recipe']);
        expect(answer?.fileCount).toBe(2042);
        expect(Object.keys(answer?.folders.recipe ?? {})).toHaveLength(2042);
        expect(answer?.folders.recipe?.['minecraft:crafting_table']).toMatchObject({
          type: 'minecraft:crafting_shaped',
        });
      } finally {
        await rm(temp, { recursive: true, force: true });
      }
    },
    120_000,
  );
});
