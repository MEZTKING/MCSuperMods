/**
 * Mod loaders in words (ADR 0151 D10; B1250): the loader's name, the line a Quilt or Forge mod's
 * card says (MSM shows and changes its files; Play runs Fabric and NeoForge mods only, ADR 0159
 * D7, B1416), the kinds of entry point a mod names, and the mods it needs. Pure.
 *
 * @packageDocumentation
 */

import type { ModDependency, ModLoader } from '@msm/interop';
import type { TargetFacts } from '@msm/plugin-api';

/** A loader's name in words. */
export function loaderWords(loader: ModLoader): string {
  switch (loader) {
    case 'fabric':
      return 'Fabric';
    case 'quilt':
      return 'Quilt';
    case 'forge':
      return 'Forge';
    case 'neoforge':
      return 'NeoForge';
  }
}

/**
 * The card's line for a mod Play does not run, or `undefined` for one it runs: a Fabric mod, and
 * a NeoForge mod on a version with NeoForge (ADR 0159 D7: Play runs it in a NeoForge instance).
 * A NeoForge mod on a version without NeoForge says so; a Quilt or Forge mod says Play runs
 * Fabric and NeoForge mods only (D10).
 */
export function loaderLine(
  loader: ModLoader,
  target?: Pick<TargetFacts, 'mcVersion' | 'neoforge'>,
): string | undefined {
  if (loader === 'fabric') return undefined;
  const name = loaderWords(loader);
  if (loader === 'neoforge') {
    if (target === undefined || target.neoforge !== undefined) return undefined;
    return `This is a NeoForge mod: MSM shows and changes its files; NeoForge has no build for Minecraft ${target.mcVersion} yet, so test your changes in a NeoForge game.`;
  }
  return `This is a ${name} mod: MSM shows and changes its files; Play runs Fabric and NeoForge mods only, so test your changes in a ${name} game.`;
}

/** Entry point kinds of the loaders themselves, in words. */
const OWN_ENTRY_KINDS: Readonly<Record<string, string>> = Object.freeze({
  main: 'When the game starts, on players’ computers and on servers',
  init: 'When the game starts, on players’ computers and on servers',
  client: 'When the game starts on a player’s computer',
  client_init: 'When the game starts on a player’s computer',
  server: 'When a dedicated server starts',
  server_init: 'When a dedicated server starts',
  preLaunch: 'Before the game itself loads',
  'fabric-datagen': 'When its author makes its files (never in a game)',
  'fabric-gametest': 'In its author’s tests (never in a game)',
  'fabric-client-gametest': 'In its author’s tests (never in a game)',
});

/** Entry point kinds read by other mods, by the mod's name. */
const OTHER_MODS_ENTRY_KINDS: Readonly<Record<string, string>> = Object.freeze({
  modmenu: 'Mod Menu',
  jei_mod_plugin: 'JEI',
  rei_client: 'REI',
  rei_common: 'REI',
  rei_server: 'REI',
  emi: 'EMI',
  jade: 'Jade',
  wthit: 'WTHIT',
  waila: 'WTHIT',
  sodium: 'Sodium',
  iris: 'Iris',
  terrablender: 'TerraBlender',
  appleskin: 'AppleSkin',
  mixinsquared: 'MixinSquared',
  'mm:early_risers': 'Manningham Mills',
});

/** Whether an entry point kind is the loader's own (main, client, server and so on). */
export function isOwnEntryKind(kind: string): boolean {
  return Object.hasOwn(OWN_ENTRY_KINDS, kind);
}

/** When an entry point of a kind runs, or which other mod reads it, in words. */
export function entryKindWords(kind: string): string {
  if (Object.hasOwn(OWN_ENTRY_KINDS, kind)) return OWN_ENTRY_KINDS[kind] as string;
  const mod = Object.hasOwn(OTHER_MODS_ENTRY_KINDS, kind)
    ? OTHER_MODS_ENTRY_KINDS[kind]
    : kind.startsWith('cardinal-components')
      ? 'Cardinal Components'
      : undefined;
  return mod === undefined
    ? `For another mod that reads “${kind}”`
    : `For ${mod}, when you have it`;
}

/** Ids of what a mod needs that are not mods on Modrinth: the game, the loader, Java. */
const PLATFORM_IDS: Readonly<Record<string, string>> = Object.freeze({
  minecraft: 'Minecraft',
  java: 'Java',
  fabricloader: 'Fabric Loader',
  'fabric-loader': 'Fabric Loader',
  quilt_loader: 'Quilt Loader',
  forge: 'Forge',
  neoforge: 'NeoForge',
});

/** Mods with a name of their own on the card, by id. */
const KNOWN_MODS: Readonly<Record<string, string>> = Object.freeze({
  'fabric-api': 'Fabric API',
  fabric: 'Fabric API',
  'fabric-language-kotlin': 'Fabric Language Kotlin',
  qsl: 'Quilt Standard Libraries',
  quilted_fabric_api: 'Quilted Fabric API',
  geckolib: 'GeckoLib',
  cloth_config: 'Cloth Config',
  'cloth-config': 'Cloth Config',
  'cloth-config2': 'Cloth Config',
  modmenu: 'Mod Menu',
  architectury: 'Architectury API',
});

/** One thing a mod needs, recommends, suggests or does not work with, in words. */
export interface NeedLine {
  /** The other mod's id, as the mod wrote it (for More options and **Find on Modrinth**). */
  readonly id: string;
  /** Its name in words. */
  readonly name: string;
  /** The versions, in words ("any version", "~1.0 or ~2.0"); empty for any. */
  readonly versions: string;
  /** The game, its loader or Java: not a mod to find on Modrinth. */
  readonly platform: boolean;
}

/** A mod id in words: its known name, else its id with the separators as spaces. */
export function modIdWords(id: string): string {
  const known = Object.hasOwn(PLATFORM_IDS, id)
    ? PLATFORM_IDS[id]
    : Object.hasOwn(KNOWN_MODS, id)
      ? KNOWN_MODS[id]
      : undefined;
  if (known !== undefined) return known;
  const words = id.replace(/[-_.:]+/g, ' ').trim();
  return words === '' ? id : `${words.charAt(0).toUpperCase()}${words.slice(1)}`;
}

/** Versions as written, in words: empty for any version. */
export function versionsWords(versions: readonly string[]): string {
  const named = versions.map((each) => each.trim()).filter((each) => each !== '' && each !== '*');
  if (named.length === 0) return '';
  if (named.length === 1) return named[0] as string;
  return `${named.slice(0, -1).join(', ')} or ${named[named.length - 1]}`;
}

/** The lines of a list of dependencies, the game, the loader and Java first. */
export function needLines(dependencies: readonly ModDependency[]): NeedLine[] {
  const lines = dependencies.map((dependency) => ({
    id: dependency.id,
    name: modIdWords(dependency.id),
    versions: versionsWords(dependency.versions),
    platform: Object.hasOwn(PLATFORM_IDS, dependency.id),
  }));
  return lines.sort((a, b) =>
    a.platform === b.platform ? a.name.localeCompare(b.name) : a.platform ? -1 : 1,
  );
}

/** The web address of a Modrinth search for a mod id (opened in the browser on a press). */
export function modrinthSearchLink(id: string): string {
  return `https://modrinth.com/mods?q=${encodeURIComponent(id)}`;
}
