/** The Modpack Studio's loader words (ADR 0159 D6; B1415), over targets picked by their facts. */

import { describe, expect, it } from 'vitest';
import {
  loaderChangedLine,
  missingModsLine,
  modpackLoaderNote,
  modpackLoaderOptions,
} from '../../../src/renderer/src/modpacks/loader-words';
import { targetsWith, targetsWithout } from '../../helpers/target-with';

describe('the modpack loader field', () => {
  it('offers NeoForge where the version has a build, and says a test build', () => {
    for (const { target } of targetsWith((entry) => entry.neoforge)) {
      expect(modpackLoaderOptions(target).map((option) => [option.name, option.offered])).toEqual([
        ['Fabric', true],
        ['NeoForge', true],
      ]);
      expect(modpackLoaderNote('fabric', target)).toBeNull();
      expect(modpackLoaderNote('neoforge', target)).toBe(
        target.neoforge === 'beta' ? "Made with NeoForge's test build." : null,
      );
    }
  });

  it('greys NeoForge with the reason where the version has none', () => {
    for (const { target } of targetsWithout((entry) => entry.neoforge)) {
      expect(modpackLoaderOptions(target)[1]).toMatchObject({ name: 'NeoForge', offered: false });
      expect(modpackLoaderNote('fabric', target)).toBe(
        `NeoForge has no build for Minecraft ${target.mcVersion} yet.`,
      );
    }
  });

  it('says what a change of loader and Update mods mean', () => {
    expect(loaderChangedLine('neoforge', 0)).toBe(
      'The modpack is now a NeoForge one: your mods in it are built for NeoForge.',
    );
    expect(loaderChangedLine('fabric', 2)).toBe(
      "The modpack is now a Fabric one: choose Update mods to get each Modrinth mod's Fabric version.",
    );
    expect(missingModsLine('fabric', ['A'])).toBe(
      ' No version for this Minecraft version was found for: A. Remove them or try again later.',
    );
    expect(missingModsLine('neoforge', ['A', 'B'])).toBe(
      ' No NeoForge version for this Minecraft version was found for: A, B. Remove them or try again later.',
    );
  });
});
