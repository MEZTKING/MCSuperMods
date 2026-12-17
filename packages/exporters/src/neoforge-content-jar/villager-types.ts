/**
 * NeoForge's villager types data map for a project's villager types (ADR 0159 F7, ADR 0163 D5;
 * B1493).
 *
 * NeoForge reads a biome's villager type from its data map `neoforge:villager_types` first
 * (`VillagerType.byBiome`, patched on every version NeoForge builds), and
 * falls back to vanilla's biome map only for a biome the data map does not name. NeoForge's own
 * file names vanilla's biomes, so a project type given to one of them (the mangrove swamp, by
 * tag) lost to NeoForge's entry while the runtime's change to vanilla's map was never read.
 *
 * The NeoForge content jar therefore writes the data map file
 * `data/neoforge/data_maps/worldgen/biome/villager_types.json` with one entry for each biome id and
 * each biome tag a project type names, without `replace`, so NeoForge's other entries stay. The
 * content mod depends on NeoForge, so its data pack loads after NeoForge's and its entries win
 * where both name a biome. NeoForge applies a file's entries in the order they are written, a
 * later one replacing an earlier one for the same biome, so the order gives the runtime's rules
 * (`VillagerTypes` in engine-mod): tags first, the last type's first, so an earlier type's tag
 * keeps a biome two tags share; then the biome ids, which beat any tag; a biome id named by two
 * types belongs to the first in the runtime's scan order (definition paths sorted). Types in the
 * `minecraft` namespace are not registered by the runtime and are left out, as are biome names
 * that are not resource locations (one bad key would make NeoForge drop the whole file).
 */
import { utf8 } from '@msm/core';
import type { OutputFile } from '@msm/plugin-api';

/** The data map file's path in a NeoForge jar's data pack. */
export const NEOFORGE_VILLAGER_TYPES_FILE =
  'data/neoforge/data_maps/worldgen/biome/villager_types.json';

/** A runtime villager type definition's path: `msm/<namespace>/villager_type/<path>.json`. */
const DEFINITION = /^msm\/([a-z0-9_.-]+)\/villager_type\/([a-z0-9_./-]+)\.json$/;
/** A biome id or `#` tag, with or without a namespace. */
const BIOME = /^(#?)(?:([a-z0-9_.-]+):)?([a-z0-9_./-]+)$/;

/** A definition's contents as JSON, or `undefined` when it cannot be read. */
function definitionJson(file: OutputFile): unknown {
  if (file.contents instanceof Uint8Array) {
    try {
      return JSON.parse(utf8.decode(file.contents));
    } catch {
      return undefined;
    }
  }
  return file.contents;
}

/** The biome names of a definition, normalised to `<ns>:<path>` or `#<ns>:<path>`. */
function biomesOf(json: unknown): string[] {
  if (typeof json !== 'object' || json === null || Array.isArray(json)) return [];
  const biomes = (json as { biomes?: unknown }).biomes;
  if (!Array.isArray(biomes)) return [];
  const out: string[] = [];
  for (const biome of biomes) {
    if (typeof biome !== 'string') continue;
    const match = BIOME.exec(biome.trim());
    if (match === null) continue;
    out.push(`${match[1]}${match[2] ?? 'minecraft'}:${match[3]}`);
  }
  return out;
}

/**
 * The data map entries for the project's villager type definitions among `files`, in the order
 * NeoForge must apply them, or an empty list when no type names a biome.
 *
 * @param files - The export's files (the runtime definitions are the `msm`-layer ones).
 */
export function villagerTypeDataMapEntries(
  files: readonly OutputFile[],
): [biome: string, type: string][] {
  const types = files
    .filter((file) => file.layer === 'msm' && DEFINITION.test(file.path))
    .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  const tags = new Map<string, string>();
  const ids = new Map<string, string>();
  for (const file of types) {
    const match = DEFINITION.exec(file.path) as RegExpExecArray;
    const namespace = match[1] as string;
    if (namespace === 'minecraft') continue;
    const type = `${namespace}:${match[2]}`;
    for (const biome of biomesOf(definitionJson(file))) {
      const claims = biome.startsWith('#') ? tags : ids;
      if (!claims.has(biome)) claims.set(biome, type);
    }
  }
  return [...[...tags].reverse(), ...ids];
}

/**
 * The data map file for the project's villager types, or `undefined` when no type names a biome
 * or the project writes that file itself (its own file is kept as it is).
 *
 * @param files - The export's files.
 */
export function villagerTypesDataMap(files: readonly OutputFile[]): OutputFile | undefined {
  if (
    files.some((file) => file.layer === 'datapack' && file.path === NEOFORGE_VILLAGER_TYPES_FILE)
  ) {
    return undefined;
  }
  const entries = villagerTypeDataMapEntries(files);
  if (entries.length === 0) return undefined;
  // Written by hand, not by the sorted-key writer: NeoForge applies the entries in this order.
  const values = entries
    .map(
      ([biome, type]) =>
        `    ${JSON.stringify(biome)}: {\n      "villager_type": ${JSON.stringify(type)}\n    }`,
    )
    .join(',\n');
  return {
    path: NEOFORGE_VILLAGER_TYPES_FILE,
    contents: utf8.encode(`{\n  "values": {\n${values}\n  }\n}\n`),
    layer: 'datapack',
  };
}
