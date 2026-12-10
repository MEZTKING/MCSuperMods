/**
 * What each mod registered, as the running game reported it (ADR 0151 D10; B1240 reads, B1251
 * writes): the runtime's dev mode writes `<gameDir>/msm-dev/registered.json` in the managed Play
 * instance once its server has started, and this reads it as `worldgen-biome-lists.ts` reads the
 * biome lists: read only, through real paths that must stay inside the game folder, at most 8 MB,
 * every value checked, and the version equal to the target's. It is the game's own answer, never
 * a reading of a mod's code.
 *
 * Format 1 (both sides):
 *
 * ```json
 * { "formatVersion": 1, "mcVersion": "<the target's>",
 *   "namespaces": { "<ns>": {
 *     "blocks": [{ "id", "hardness", "resistance", "light" }],
 *     "items": [{ "id", "maxStack", "maxDamage", "food" }],
 *     "entities": [{ "id", "category", "width", "height" }],
 *     "sounds": ["<id>"] } } }
 * ```
 *
 * Minecraft's own namespace is left out by the writer, and left out here if it is there.
 *
 * @packageDocumentation
 */

import { readFile, realpath, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { isPathInside } from '@msm/interop';
import type {
  BringInRegistered,
  RegisteredBlock,
  RegisteredEntity,
  RegisteredFile,
  RegisteredItem,
  RegisteredNamespace,
} from '../../shared/bring-in';

/** The file's folder in the game folder (the dev session folder). */
export const REGISTERED_FOLDER = 'msm-dev';
/** The file's name in {@link REGISTERED_FOLDER}. */
export const REGISTERED_FILE = 'registered.json';
/** The only format read. */
export const REGISTERED_FORMAT = 1;
/** A larger file is not read (the writer cuts its lists before this). */
export const REGISTERED_MAX_BYTES = 8 * 1024 * 1024;
/** At most this many namespaces, and things of one kind in a namespace. */
const MAX_NAMESPACES = 4096;
const MAX_THINGS = 200_000;
/** A namespace. */
const NAMESPACE = /^[a-z0-9_.-]{1,64}$/;
/** A registry id's path. */
const PATH = /^[a-z0-9_./-]{1,256}$/;
/** A mob category as the game names it. */
const CATEGORY = /^[a-z0-9_]{1,64}$/;
/** Larger numbers than this are not the game's (resistance reaches 3,600,000). */
const MAX_NUMBER = 1e9;

/** What {@link readRegistered} is given. */
export interface RegisteredRequest {
  /** The target's Minecraft version; a file of another is not read. */
  mcVersion: string;
  /** The managed Play instance's game folder, when Play has reported it; else `null`. */
  managedGameDir: string | null;
}

/**
 * The file for `request.mcVersion`, or `null` when there is none (no Play yet, another version,
 * an unreadable, too large or malformed file). Never throws, never writes.
 */
export async function readRegistered(
  request: RegisteredRequest,
): Promise<BringInRegistered | null> {
  if (request.managedGameDir === null) return null;
  try {
    const gameDir = await realpath(request.managedGameDir);
    const file = await realpath(join(gameDir, REGISTERED_FOLDER, REGISTERED_FILE));
    if (!isPathInside(gameDir, file)) return null;
    const info = await stat(file);
    if (!info.isFile() || info.size > REGISTERED_MAX_BYTES) return null;
    const parsed = parseRegistered(await readFile(file, 'utf8'), request.mcVersion);
    return parsed === null ? null : { readAt: info.mtime.toISOString(), file: parsed };
  } catch {
    return null;
  }
}

/** The file in `text` when it is well formed, of format 1 and for `mcVersion`; else `null`. */
export function parseRegistered(text: string, mcVersion: string): RegisteredFile | null {
  if (text.length > REGISTERED_MAX_BYTES) return null;
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isRecord(json) || json.formatVersion !== REGISTERED_FORMAT) return null;
  if (json.mcVersion !== mcVersion || !isRecord(json.namespaces)) return null;
  const entries = Object.entries(json.namespaces);
  if (entries.length > MAX_NAMESPACES) return null;
  const namespaces: Record<string, RegisteredNamespace> = {};
  for (const [namespace, value] of entries) {
    if (!NAMESPACE.test(namespace)) return null;
    const read = readNamespace(namespace, value);
    if (read === null) return null;
    if (namespace !== 'minecraft') namespaces[namespace] = read;
  }
  return { formatVersion: 1, mcVersion, namespaces };
}

function readNamespace(namespace: string, value: unknown): RegisteredNamespace | null {
  if (!isRecord(value)) return null;
  const isId = (id: unknown): id is string =>
    typeof id === 'string' &&
    id.startsWith(`${namespace}:`) &&
    PATH.test(id.slice(namespace.length + 1));
  const blocks = listOf(value.blocks, (item): RegisteredBlock | null =>
    isRecord(item) &&
    isId(item.id) &&
    isNumber(item.hardness) &&
    isNumber(item.resistance) &&
    isWhole(item.light, 0, 15)
      ? { id: item.id, hardness: item.hardness, resistance: item.resistance, light: item.light }
      : null,
  );
  const items = listOf(value.items, (item): RegisteredItem | null =>
    isRecord(item) &&
    isId(item.id) &&
    isWhole(item.maxStack, 1, 99) &&
    isWhole(item.maxDamage, 0, MAX_NUMBER) &&
    typeof item.food === 'boolean'
      ? { id: item.id, maxStack: item.maxStack, maxDamage: item.maxDamage, food: item.food }
      : null,
  );
  const entities = listOf(value.entities, (item): RegisteredEntity | null =>
    isRecord(item) &&
    isId(item.id) &&
    typeof item.category === 'string' &&
    CATEGORY.test(item.category) &&
    isNumber(item.width) &&
    item.width >= 0 &&
    isNumber(item.height) &&
    item.height >= 0
      ? { id: item.id, category: item.category, width: item.width, height: item.height }
      : null,
  );
  const sounds = listOf(value.sounds, (item): string | null => (isId(item) ? item : null));
  if (blocks === null || items === null || entities === null || sounds === null) return null;
  return { blocks, items, entities, sounds };
}

/** Every item of `value` read by `read`, or `null` when it is not a list or one item is wrong. */
function listOf<T>(value: unknown, read: (item: unknown) => T | null): T[] | null {
  if (!Array.isArray(value) || value.length > MAX_THINGS) return null;
  const out: T[] = [];
  for (const item of value) {
    const one = read(item);
    if (one === null) return null;
    out.push(one);
  }
  return out;
}

function isNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= MAX_NUMBER;
}

function isWhole(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
