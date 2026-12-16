/**
 * B768: the CurseForge profile file, checked against B760 N6's fields: `manifest.json` and
 * `overrides/` at the top, `manifestType` `minecraftModpack`, `manifestVersion` 1, the loader
 * as `fabric-<loader>` (primary), no CurseForge `files`, and the jars in `overrides/mods/`.
 */

import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import {
  buildCurseForgeProfile,
  CURSEFORGE_IMPORT_STEPS,
  describeCurseForgeProfile,
  InstanceError,
  parseCurseForgeLoaderName,
  type RecipeProjectFacts,
  type RecipeTargetFacts,
  recipeFor,
} from '../../src/index';
import { bytesOf, RELEASE, SNAPSHOT } from './helpers';

const modded: RecipeProjectFacts = { namespace: 'gems', modId: 'gems', playsWithoutMods: false };

/** The release target with made-up NeoForge facts. */
const NEO_TARGET: RecipeTargetFacts = {
  ...RELEASE,
  neoforge: {
    version: '9.1.0.1-beta',
    channel: 'beta',
    installer: {
      url: 'https://msm-made-up.invalid/neoforge-9.1.0.1-beta-installer.jar',
      sha256: 'ab'.repeat(32),
      bytes: 10,
    },
    launchers: {
      checked: '2026-12-16',
      prism: { uid: 'msm.made-up.neoforge', offersPinned: true },
      multimc: { uid: 'msm.made-up.neoforge', offersPinned: true },
      polymc: { uid: 'msm.made-up.neoforge.polymc', offersPinned: true },
      official: {
        installClientArgument: '--install-client',
        profileFile: 'launcher_profiles.json',
      },
    },
  },
};

describe('the CurseForge profile file (B760 N6)', () => {
  it('holds manifest.json and the two jars in overrides/mods/, with N6 fields', async () => {
    const recipe = recipeFor({ kind: 'test' }, modded, RELEASE);
    const profile = await buildCurseForgeProfile(recipe, { bytesOf });
    const entries = unzipSync(profile.bytes);
    expect(Object.keys(entries).sort()).toEqual([
      'manifest.json',
      'overrides/mods/fabric-api-0.165.2+9.1.jar',
      'overrides/mods/gems.jar',
    ]);
    const manifest = JSON.parse(strFromU8(entries['manifest.json'] as Uint8Array));
    expect(manifest).toEqual({
      author: 'MCSuperMods',
      files: [],
      manifestType: 'minecraftModpack',
      manifestVersion: 1,
      minecraft: { modLoaders: [{ id: 'fabric-0.20.1', primary: true }], version: '9.1' },
      name: 'MCSuperMods gems (9.1)',
      overrides: 'overrides',
      version: '1.0.0',
    });
    expect(profile.manifest).toEqual(manifest);
    // The loader id reads back through MSM's own CurseForge reader.
    expect(parseCurseForgeLoaderName(manifest.minecraft.modLoaders[0].id)).toEqual({
      kind: 'fabric',
      version: '0.20.1',
    });
    expect(strFromU8(entries['overrides/mods/gems.jar'] as Uint8Array)).toBe('content jar gems');
    expect(profile.mods).toEqual(['fabric-api-0.165.2+9.1.jar', 'gems.jar']);
    expect(profile.fileName).toBe('gems-9.1-curseforge.zip');
    expect(profile.name).toBe('MCSuperMods gems (9.1)');
  });

  it('gives the same bytes for the same recipe, and follows the snapshot target', async () => {
    const recipe = recipeFor({ kind: 'test' }, modded, SNAPSHOT);
    const a = await buildCurseForgeProfile(recipe, { bytesOf });
    const b = await buildCurseForgeProfile(recipe, { bytesOf });
    expect(a.bytes).toEqual(b.bytes);
    expect(a.manifest.minecraft.version).toBe('9.2-snapshot-7');
    expect(describeCurseForgeProfile(recipe).sentences.at(-1)).toMatch(/is a snapshot/);
  });

  it('refuses what is not a profile: no loader, a server, an unsafe version', async () => {
    const plain = recipeFor(
      { kind: 'plain' },
      { namespace: 'sky', modId: null, playsWithoutMods: true },
      RELEASE,
    );
    await expect(buildCurseForgeProfile(plain, { bytesOf })).rejects.toMatchObject({
      code: 'instance.loader-not-supported',
    });
    const server = recipeFor({ kind: 'server' }, modded, RELEASE);
    await expect(buildCurseForgeProfile(server, { bytesOf })).rejects.toBeInstanceOf(InstanceError);
    const recipe = recipeFor({ kind: 'test' }, modded, RELEASE);
    await expect(
      buildCurseForgeProfile(recipe, { bytesOf, version: '../1' }),
    ).rejects.toMatchObject({ code: 'recipe.bad-input' });
    await expect(
      buildCurseForgeProfile(
        { ...recipe, mods: [{ role: 'content', fileName: '../evil.jar', modId: 'gems' }] },
        { bytesOf },
      ),
    ).rejects.toMatchObject({ code: 'recipe.bad-input' });
  });

  it('names NeoForge when it refuses a NeoForge recipe (B1414)', async () => {
    const neoforge = recipeFor({ kind: 'test', loader: 'neoforge' }, modded, NEO_TARGET);
    await expect(buildCurseForgeProfile(neoforge, { bytesOf })).rejects.toMatchObject({
      code: 'instance.loader-not-supported',
      message:
        'A CurseForge profile from MCSuperMods carries your mod with Fabric Loader, not NeoForge. For a NeoForge mod, use Prism Launcher.',
    });
    expect(() => describeCurseForgeProfile(neoforge)).toThrow(/not NeoForge/);
  });

  it('says on the card what the file holds and the import steps, with All Files and its tick', () => {
    const card = describeCurseForgeProfile(recipeFor({ kind: 'test' }, modded, RELEASE));
    expect(card.title).toBe('Make a CurseForge profile');
    expect(card.sentences[0]).toBe(
      'A CurseForge profile file named MCSuperMods gems (9.1), with Minecraft 9.1, Fabric Loader 0.20.1, your mod and Fabric API.',
    );
    expect(card.sentences.join(' ')).toMatch(/writes nothing into the CurseForge app/);
    expect(card.steps).toBe(CURSEFORGE_IMPORT_STEPS);
    expect(card.steps.join(' ')).toMatch(/Import Profile \.zip/);
    expect(card.steps.join(' ')).toMatch(/All Files and tick/);
    for (const line of [...card.sentences, ...card.steps]) {
      expect(line).not.toMatch(/[/\\]|instance id/);
    }
  });
});
