/**
 * A Bedrock resource pack's picture lists read (ADR 0151 R4) with the field names the add-on
 * writes them with (the facts' `textures.listFields` and `textures.flipbook`, ADR 0155 D16):
 * `terrain_texture.json` and `item_texture.json` give each picture its short name, and
 * `flipbook_textures.json` says which pictures move and how fast. A picture is named by its path
 * without its ending, as Bedrock names it; a list entry may name one path, several, an object
 * with a path or variations, and every path is read. Fields the facts do not name are listed by
 * name, never read. Pure.
 *
 * @packageDocumentation
 */

import type { BedrockAddonFacts, Json } from '@msm/plugin-api';

type JsonObject = { [key: string]: Json };

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** One short name of a texture list and the pictures it names. */
export interface BedrockTextureListEntry {
  name: string;
  /** The pictures' paths in the pack, without their ending. */
  paths: string[];
}

/** A terrain or item texture list. */
export interface BedrockTextureList {
  /** `texture_name` (the atlas), when written. */
  atlas: string | null;
  /** The entries, sorted by short name. */
  entries: BedrockTextureListEntry[];
}

/** One flipbook entry. */
export interface BedrockFlipbook {
  /** The picture's path without its ending. */
  texture: string;
  /** The short name of the block picture it moves, when written. */
  tile: string | null;
  /** Ticks each frame shows, when written. */
  ticksPerFrame: number | null;
  /** Fields the facts do not name (Java has none to take them), sorted. */
  otherFields: string[];
}

/** Every path a `textures` value names: a string, a list, or objects with `path` or `variations`. */
function pathsOf(value: Json | undefined, out: string[], depth = 0): void {
  if (depth > 4 || value === undefined) return;
  if (typeof value === 'string') {
    if (!out.includes(value)) out.push(value);
  } else if (Array.isArray(value)) {
    for (const item of value) pathsOf(item, out, depth + 1);
  } else if (isObject(value)) {
    if (typeof value.path === 'string') pathsOf(value.path, out, depth + 1);
    if (Array.isArray(value.variations)) pathsOf(value.variations, out, depth + 1);
  }
}

/** Reads `terrain_texture.json` or `item_texture.json` (already parsed). */
export function readBedrockTextureList(json: Json, facts: BedrockAddonFacts): BedrockTextureList {
  const fields = facts.textures.listFields;
  if (!isObject(json)) return { atlas: null, entries: [] };
  const data = json[fields.data];
  const entries: BedrockTextureListEntry[] = [];
  if (isObject(data)) {
    for (const name of Object.keys(data).sort()) {
      const value = data[name];
      const paths: string[] = [];
      pathsOf(isObject(value) ? value.textures : value, paths);
      if (paths.length > 0) entries.push({ name, paths });
    }
  }
  const atlas = json[fields.atlas];
  return { atlas: typeof atlas === 'string' ? atlas : null, entries };
}

/** Each picture path of a list and the short names that name it. */
export function bedrockShortNames(list: BedrockTextureList): Map<string, string[]> {
  const byPath = new Map<string, string[]>();
  for (const entry of list.entries) {
    for (const path of entry.paths) {
      const names = byPath.get(path) ?? [];
      if (!names.includes(entry.name)) names.push(entry.name);
      byPath.set(path, names);
    }
  }
  return byPath;
}

/** Reads `flipbook_textures.json` (already parsed): a list of entries. */
export function readBedrockFlipbooks(json: Json, facts: BedrockAddonFacts): BedrockFlipbook[] {
  const fields = facts.textures.flipbook;
  const named = new Set<string>([fields.texture, fields.tile, fields.ticksPerFrame]);
  const out: BedrockFlipbook[] = [];
  for (const item of Array.isArray(json) ? json : []) {
    if (!isObject(item)) continue;
    const texture = item[fields.texture];
    if (typeof texture !== 'string' || texture === '') continue;
    const tile = item[fields.tile];
    const ticks = item[fields.ticksPerFrame];
    out.push({
      texture,
      tile: typeof tile === 'string' ? tile : null,
      ticksPerFrame:
        typeof ticks === 'number' && Number.isFinite(ticks) && ticks > 0 ? ticks : null,
      otherFields: Object.keys(item)
        .filter((key) => !named.has(key))
        .sort(),
    });
  }
  return out;
}
