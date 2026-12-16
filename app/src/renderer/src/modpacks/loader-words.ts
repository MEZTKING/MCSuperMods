/**
 * A modpack's mod loader in the Modpack Studio (ADR 0159 D6; B1415): Fabric or NeoForge, the
 * choice a version without NeoForge greys, and the sentences the Studio says when the loader
 * matters. Pure; no DOM.
 *
 * @packageDocumentation
 */

import type { Modpack, ModpackLoader } from '@msm/core';
import type { TargetFacts } from '@msm/plugin-api';

/** Each loader's name in words. */
export const MODPACK_LOADER_NAMES: Readonly<Record<ModpackLoader, string>> = {
  fabric: 'Fabric',
  neoforge: 'NeoForge',
};

/**
 * A modpack's loader, as `@msm/core`'s `modpackLoader` reads it. Written here, not imported, so
 * the core chunk in the window's first paint does not carry it (ADR 0126 D4).
 */
export function loaderOf(modpack: Pick<Modpack, 'loader'>): ModpackLoader {
  return modpack.loader === 'neoforge' ? 'neoforge' : 'fabric';
}

/** `modpack` on `loader`, as `@msm/core`'s `withModpackLoader` makes it (the same rule). */
export function onLoader(modpack: Modpack, loader: ModpackLoader): Modpack {
  const { loader: _loader, fabricLoader, neoforge, ...rest } = modpack;
  if (loader === 'neoforge') {
    return { ...rest, loader, ...(neoforge === undefined ? {} : { neoforge }) };
  }
  return { ...rest, ...(fabricLoader === undefined ? {} : { fabricLoader }) };
}

/** The words of the Studio's loader field. */
export const MODPACK_LOADER_WORDS = {
  label: 'Mod loader',
  testBuild: "Made with NeoForge's test build.",
  /** A NeoForge modpack's own instance waits for Play on NeoForge in main (B1414). */
  testNeoForge:
    'A NeoForge modpack cannot be tested in its own instance from here yet. Export it as a modpack file and open that in Prism Launcher.',
} as const;

/** One loader as the Studio offers it. */
export interface ModpackLoaderOption {
  readonly loader: ModpackLoader;
  readonly name: string;
  /** Whether it can be chosen for the modpack's Minecraft version. */
  readonly offered: boolean;
}

/** The plan's sentence for a version without NeoForge. */
export function noNeoForgeLine(mcVersion: string): string {
  return `NeoForge has no build for Minecraft ${mcVersion} yet.`;
}

/** Fabric, and NeoForge where the target has a NeoForge build. */
export function modpackLoaderOptions(target: TargetFacts | undefined): ModpackLoaderOption[] {
  return [
    { loader: 'fabric', name: MODPACK_LOADER_NAMES.fabric, offered: true },
    {
      loader: 'neoforge',
      name: MODPACK_LOADER_NAMES.neoforge,
      offered: target?.neoforge !== undefined,
    },
  ];
}

/** The line under the loader field: why NeoForge is greyed, or that it is a test build. */
export function modpackLoaderNote(
  loader: ModpackLoader,
  target: TargetFacts | undefined,
): string | null {
  if (target === undefined) return null;
  if (target.neoforge === undefined) return noNeoForgeLine(target.mcVersion);
  return loader === 'neoforge' && target.neoforge === 'beta'
    ? MODPACK_LOADER_WORDS.testBuild
    : null;
}

/** What the Studio says once the loader changed. */
export function loaderChangedLine(loader: ModpackLoader, pinned: number): string {
  const name = MODPACK_LOADER_NAMES[loader];
  return pinned === 0
    ? `The modpack is now a ${name} one: your mods in it are built for ${name}.`
    : `The modpack is now a ${name} one: choose Update mods to get each Modrinth mod's ${name} version.`;
}

/** What Update mods says of the mods without a build for the version and loader. */
export function missingModsLine(loader: ModpackLoader, missing: readonly string[]): string {
  const which = loader === 'fabric' ? 'No version' : `No ${MODPACK_LOADER_NAMES[loader]} version`;
  return ` ${which} for this Minecraft version was found for: ${missing.join(', ')}. Remove them or try again later.`;
}
