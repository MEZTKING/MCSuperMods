/**
 * What a brought-in thing is, from the files present at its root (ADR 0151 D2): a data pack, a
 * resource pack, both in one, a mod of each loader, a Modrinth modpack, a Bedrock pack, a world,
 * a template made with MCSuperMods (ADR 0161, B1456), or nothing MSM knows. A mod's marker wins over its `data/` and `assets/`, which every mod with
 * content has.
 *
 * @packageDocumentation
 */

import type { Json } from '@msm/plugin-api';

/** What a brought-in thing is. */
export type PackKind =
  | 'datapack'
  | 'resourcepack'
  | 'datapack-and-resourcepack'
  | 'fabric-mod'
  | 'quilt-mod'
  | 'forge-mod'
  | 'neoforge-mod'
  | 'modpack'
  | 'bedrock-pack'
  | 'world'
  /** A template made with MCSuperMods (`template.json` and `elements/` at the root; ADR 0161). */
  | 'msm-template'
  | 'unknown';

/** What {@link identifyPack} found. */
export interface PackIdentity {
  kind: PackKind;
  /** A `pack.mcmeta` at the root. */
  hasPackMeta: boolean;
  /** Files below `data/` (at the root or in an overlay's folder). */
  hasData: boolean;
  /** Files below `assets/` (at the root or in an overlay's folder). */
  hasAssets: boolean;
}

/** Root files {@link identifyPack} may need read first: a Bedrock pack's manifest. */
export const IDENTITY_FILES_TO_READ: readonly string[] = Object.freeze(['manifest.json']);

/** Options of {@link identifyPack}. */
export interface IdentifyPackOptions {
  /** `manifest.json` at the root, read and parsed leniently, when there is one. */
  manifest?: Json;
}

function isObject(value: unknown): value is { [key: string]: Json } {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Whether JSON is a Bedrock pack's manifest: a `format_version` and a `header`. */
export function isBedrockManifest(json: Json | undefined): boolean {
  return isObject(json) && json.format_version !== undefined && isObject(json.header);
}

/**
 * Names what the files at a pack's root make it.
 *
 * @param paths Every file's path relative to the root (`findPackRoot`'s entries).
 */
export function identifyPack(
  paths: Iterable<string>,
  options: IdentifyPackOptions = {},
): PackIdentity {
  const present = new Set<string>();
  let hasData = false;
  let hasAssets = false;
  let hasMetaInf = false;
  for (const path of paths) {
    present.add(path);
    const parts = path.split('/');
    if (parts[0] === 'META-INF') hasMetaInf = true;
    // `data/` or `assets/` at the root, or in a folder at the root (an overlay's).
    if (parts.length > 2 && parts[0] === 'data') hasData = true;
    else if (parts.length > 2 && parts[0] === 'assets') hasAssets = true;
    else if (parts.length > 3 && parts[1] === 'data') hasData = true;
    else if (parts.length > 3 && parts[1] === 'assets') hasAssets = true;
  }
  const hasPackMeta = present.has('pack.mcmeta');
  const answer = (kind: PackKind): PackIdentity => ({ kind, hasPackMeta, hasData, hasAssets });

  if (present.has('modrinth.index.json')) return answer('modpack');
  if (present.has('fabric.mod.json')) return answer('fabric-mod');
  if (present.has('quilt.mod.json')) return answer('quilt-mod');
  if (present.has('META-INF/neoforge.mods.toml')) return answer('neoforge-mod');
  if (present.has('META-INF/mods.toml')) return answer('forge-mod');
  if (present.has('level.dat')) return answer('world');
  // A template's zip (ADR 0161 D4 as found, B1456): Bring in hands it to Open a template….
  if (
    present.has('template.json') &&
    [...present].some((path) => path.startsWith('elements/')) &&
    !hasPackMeta
  ) {
    return answer('msm-template');
  }
  if (!hasPackMeta && present.has('manifest.json') && isBedrockManifest(options.manifest)) {
    return answer('bedrock-pack');
  }
  // A plain jar (a library, a Forge mod of the oldest kind) with no pack inside.
  if (hasMetaInf && !hasPackMeta) return answer('unknown');
  if (hasPackMeta || hasData || hasAssets) {
    if (hasData && hasAssets) return answer('datapack-and-resourcepack');
    if (hasData) return answer('datapack');
    if (hasAssets) return answer('resourcepack');
  }
  return answer('unknown');
}
