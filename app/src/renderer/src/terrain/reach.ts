/**
 * What a world's files reach (B1048): small walks over the engine's map of folder to id to JSON,
 * run on the main thread over files already lowered (no sampling, nothing of the engine).
 *
 * - {@link namesReached}: the names a world's own files name, following ids from the world's
 *   dimension. Try it's ground and the preview panel's map say the land is drawn with
 *   MCSuperMods' stand-ins only when the dimension they draw reaches one of the stand-in ids
 *   (`stand-ins.ts`); a design's own MCSuperMods Nether names none, so its ground carries no
 *   stand-in note though the design's overworld does.
 * - {@link projectFilesForDesign}: the project's own biome, carver and carver tag files a
 *   design's lowered files reach and do not have themselves, laid under the design's files on the
 *   World designer's map, as the preview panel's map reads the whole project (`files.ts`).
 * - {@link carvingCheck}: which carvers the biomes of a dimension name, and which of those (or of
 *   the biomes) have no file, so the Side cut can say why nothing is carved instead of calling
 *   the caves about right (the engine's own words for a missing carver file).
 */

import type { Unsupported, WorldgenFileMap } from './client';

type JsonRecord = Record<string, unknown>;

function isObject(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The biome folder key. */
export const BIOME_FOLDER = 'worldgen/biome';
/** The carver folder key. */
export const CARVER_FOLDER_KEY = 'worldgen/carver';
/** The carver tag folder key (project only: the jar's own data has none, B1037). */
export const CARVER_TAG_FOLDER = 'tags/worldgen/carver';
const BIOME_TAG_FOLDER = 'tags/worldgen/biome';

/** The engine's words for a missing file in the carvers stage (`@msm/terrain` `carvers/index.ts`). */
export const MISSING_CARVER_FILE = 'No carved caves from it: the file is missing.';

/** Every string value in `value` (a `random_name` left out: it names a random, not a file). */
function strings(value: unknown, out: string[]): void {
  if (typeof value === 'string') {
    out.push(value);
    return;
  }
  if (Array.isArray(value)) {
    for (const entry of value) strings(entry, out);
    return;
  }
  if (!isObject(value)) return;
  for (const [key, entry] of Object.entries(value)) if (key !== 'random_name') strings(entry, out);
}

/** The files of every folder with `id` (`#tag` ids look in the `tags/` folders). */
function filesNamed(files: WorldgenFileMap, name: string): unknown[] {
  const tag = name.startsWith('#');
  const id = tag ? name.slice(1) : name;
  const found: unknown[] = [];
  for (const [folder, entries] of Object.entries(files)) {
    if (folder.startsWith('tags/') !== tag) continue;
    const json = entries[id];
    if (json !== undefined) found.push(json);
  }
  return found;
}

/**
 * Which of `names` the files reached from `root` name: its strings, and the strings of every file
 * in `files` one of them names (by id, or `#id` for a tag), on and on.
 */
export function namesReached(
  root: unknown,
  files: WorldgenFileMap,
  names: readonly string[],
): string[] {
  if (names.length === 0 || root === null || root === undefined) return [];
  const wanted = new Set(names);
  const found = new Set<string>();
  const seen = new Set<string>();
  const queue: unknown[] = [root];
  while (queue.length > 0) {
    const list: string[] = [];
    strings(queue.pop(), list);
    for (const name of list) {
      if (wanted.has(name)) found.add(name);
      if (seen.has(name)) continue;
      seen.add(name);
      queue.push(...filesNamed(files, name));
    }
  }
  return names.filter((name) => found.has(name));
}

/** Whether `id` is one of the design's own (`<ns>:<path>` or below it). */
function ownedBy(id: string, designId: string): boolean {
  return id === designId || id.startsWith(`${designId}/`) || id.startsWith(`${designId}_`);
}

/**
 * The project's own biome, carver and carver tag files `design` reaches and has not itself: a
 * biome the design names by id (one of Minecraft's the project replaces), the carvers those
 * biomes and the design's own biomes name, and the carver tags they name, as a map to lay under
 * the design's files. The design's own ids (`designId` and below) are never taken from the
 * project: the design's lowered files are the ones drawn.
 */
export function projectFilesForDesign(
  design: WorldgenFileMap,
  project: WorldgenFileMap,
  designId: string,
): WorldgenFileMap {
  const out: Record<string, Record<string, unknown>> = {};
  const seen = new Set<string>();
  const queue: unknown[] = Object.values(design).flatMap((folder) => Object.values(folder));
  const take = (folder: string, id: string): void => {
    const json = project[folder]?.[id];
    if (json === undefined || design[folder]?.[id] !== undefined || ownedBy(id, designId)) return;
    out[folder] ??= {};
    if ((out[folder] as JsonRecord)[id] !== undefined) return;
    (out[folder] as JsonRecord)[id] = json;
    queue.push(json);
  };
  while (queue.length > 0) {
    const list: string[] = [];
    strings(queue.pop(), list);
    for (const name of list) {
      if (seen.has(name)) continue;
      seen.add(name);
      if (name.startsWith('#')) take(CARVER_TAG_FOLDER, name.slice(1));
      else {
        take(BIOME_FOLDER, name);
        take(CARVER_FOLDER_KEY, name);
      }
    }
  }
  return out;
}

/**
 * The part of the project's files {@link projectFilesForDesign} may take from, the design's own
 * ids left out: a key for it tells when the map should draw again for the project's files.
 */
export function designReachableFolders(project: WorldgenFileMap, designId: string): JsonRecord {
  const out: JsonRecord = {};
  for (const folder of [BIOME_FOLDER, CARVER_FOLDER_KEY, CARVER_TAG_FOLDER]) {
    const entries = project[folder];
    if (entries === undefined) continue;
    const kept = Object.entries(entries).filter(([id]) => !ownedBy(id, designId));
    if (kept.length > 0) out[folder] = Object.fromEntries(kept);
  }
  return out;
}

/** Two maps, `over`'s files over `under`'s. */
export function layFiles(under: WorldgenFileMap, over: WorldgenFileMap): WorldgenFileMap {
  if (Object.keys(under).length === 0) return over;
  const out: Record<string, Readonly<Record<string, unknown>>> = { ...under };
  for (const [folder, entries] of Object.entries(over)) {
    out[folder] = { ...(under[folder] ?? {}), ...entries };
  }
  return out;
}

/** What {@link carvingCheck} found. */
export interface CarvingCheck {
  /** False when the dimension's biomes cannot be listed from its files (a preset's list). */
  readonly known: boolean;
  /** The carver ids named by the biomes whose files are there. */
  readonly carvers: readonly string[];
  /** The biome and carver files named but missing, in the engine's words. */
  readonly missing: readonly Unsupported[];
}

/** The files a world reads: the project's over vanilla's (or the stand-ins). */
interface WorldFiles {
  readonly project: WorldgenFileMap;
  readonly vanilla: WorldgenFileMap | null;
}

function fileOf(files: WorldFiles, folder: string, id: string): unknown {
  return files.project[folder]?.[id] ?? files.vanilla?.[folder]?.[id];
}

/** A tag's entries (`values`, ids or `{ id }`), nested tags followed; `null` when it is missing. */
function tagEntries(
  files: WorldFiles,
  folder: string,
  id: string,
  seen = new Set<string>(),
): string[] | null {
  if (seen.has(id)) return [];
  seen.add(id);
  const tag = fileOf(files, folder, id);
  if (!isObject(tag) || !Array.isArray(tag.values)) return null;
  const out: string[] = [];
  for (const entry of tag.values) {
    const name = typeof entry === 'string' ? entry : isObject(entry) ? entry.id : undefined;
    if (typeof name !== 'string') continue;
    if (name.startsWith('#')) out.push(...(tagEntries(files, folder, name.slice(1), seen) ?? []));
    else out.push(name);
  }
  return out;
}

/** `minecraft:` added to an id without a namespace. */
function withNamespace(id: string): string {
  return id.includes(':') ? id : `minecraft:${id}`;
}

/**
 * A biome's carver ids from its `carvers` field, as the engine's carvers stage reads it: an id, a
 * `#tag` (a missing tag names nothing), a list, or the older shape by step.
 */
function collectCarvers(value: unknown, files: WorldFiles, out: string[], seen: Set<string>): void {
  if (typeof value === 'string') {
    if (value.startsWith('#')) {
      const tag = withNamespace(value.slice(1));
      if (seen.has(`#${tag}`)) return;
      seen.add(`#${tag}`);
      const json = fileOf(files, CARVER_TAG_FOLDER, tag);
      const values = isObject(json) && Array.isArray(json.values) ? json.values : [];
      for (const entry of values) {
        collectCarvers(isObject(entry) ? entry.id : entry, files, out, seen);
      }
      return;
    }
    const id = withNamespace(value);
    if (!seen.has(id)) {
      seen.add(id);
      out.push(id);
    }
    return;
  }
  if (Array.isArray(value)) {
    for (const entry of value) collectCarvers(entry, files, out, seen);
    return;
  }
  if (isObject(value))
    for (const entry of Object.values(value)) collectCarvers(entry, files, out, seen);
}

/** The biome ids a dimension's biome source names, or `null` when they cannot be listed. */
function biomesOf(dimension: unknown, files: WorldFiles): string[] | null {
  const generator = isObject(dimension) && isObject(dimension.generator) ? dimension.generator : {};
  if (generator.type !== undefined && !String(generator.type).endsWith('noise')) return null;
  const source = isObject(generator.biome_source) ? generator.biome_source : null;
  if (source === null) return null;
  const type = String(source.type ?? '').replace(/^minecraft:/, '');
  const names: string[] = [];
  if (type === 'fixed') {
    if (typeof source.biome === 'string') names.push(source.biome);
  } else if (type === 'multi_noise' || type === 'checkerboard') {
    if (!Array.isArray(source.biomes)) {
      if (typeof source.biomes !== 'string') return null;
      names.push(source.biomes);
    } else {
      for (const entry of source.biomes) {
        if (typeof entry === 'string') names.push(entry);
        else if (isObject(entry) && typeof entry.biome === 'string') names.push(entry.biome);
      }
    }
  } else return null;
  const out: string[] = [];
  for (const name of names) {
    if (!name.startsWith('#')) out.push(name);
    else {
      const entries = tagEntries(files, BIOME_TAG_FOLDER, name.slice(1));
      if (entries === null) return null;
      out.push(...entries);
    }
  }
  return [...new Set(out)];
}

/**
 * The carvers the biomes of `dimension` name, and the biome and carver files missing (named as
 * the engine's carvers stage names them, ADR 0119 D6).
 */
export function carvingCheck(dimension: unknown, files: WorldFiles): CarvingCheck {
  const biomes = biomesOf(dimension, files);
  if (biomes === null) return { known: false, carvers: [], missing: [] };
  const carvers = new Set<string>();
  const missing = new Map<string, Unsupported>();
  const miss = (type: string, where: string): void => {
    const key = `${type}|${where}`;
    if (!missing.has(key)) {
      missing.set(key, { kind: 'file', type, where, drawnInstead: MISSING_CARVER_FILE });
    }
  };
  for (const name of biomes) {
    const biome = withNamespace(name);
    const json = fileOf(files, BIOME_FOLDER, biome);
    if (!isObject(json)) {
      miss(`${BIOME_FOLDER}/${biome}`, 'carvers');
      continue;
    }
    const ids: string[] = [];
    collectCarvers(json.carvers, files, ids, new Set());
    for (const id of ids) {
      if (fileOf(files, CARVER_FOLDER_KEY, id) === undefined) {
        miss(`${CARVER_FOLDER_KEY}/${id}`, biome);
      } else carvers.add(id);
    }
  }
  return { known: true, carvers: [...carvers], missing: [...missing.values()] };
}
