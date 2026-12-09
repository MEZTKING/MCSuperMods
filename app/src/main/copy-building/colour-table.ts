/**
 * The block colour table from the user's own Minecraft files (ADR 0145 D5, A7, A8): for every
 * block of the target, the textures its model shows on its sides and on its top, read from the
 * asset cache and averaged by `@msm/buildings`. Runs in main's worker. Nothing of the table is
 * stored in a project or an export: it is kept only as a derived file beside the cache, named
 * for the jar it came from, and made again when that jar changes.
 *
 * Textures the game colours itself (a face with a `tintindex`: grass, leaves, vines, lily
 * pads) are grey in the jar. Their colour comes from the block's item file in the same cache
 * (`tints`), a constant where the game uses one; where the game takes the colour from the
 * biome, and for water, the table uses a colour of MSM's own choosing for a mild climate, so
 * land does not come out grey.
 */
import {
  type BlockColourTable,
  type BlockTextures,
  buildBlockColourTable,
  type RgbaPixels,
} from '@msm/buildings';
import { type DecodedPng, decodePng } from './png';

/** Reads one file of the asset cache by its path in the jar; `null` when it is not there. */
export type AssetReader = (path: string) => Uint8Array | null;

type Rgb = readonly [number, number, number];

/** MSM's own picks for what the game colours by biome (never read from or compared with the game). */
const GRASS_TINT: Rgb = [124, 189, 96];
const FOLIAGE_TINT: Rgb = [92, 170, 52];
const WATER_TINT: Rgb = [60, 112, 222];

/** The version of the derived file's layout. */
export const COLOUR_TABLE_SCHEMA = 1;

const SIDES = ['north', 'south', 'east', 'west'] as const;

type Json = Record<string, unknown>;

const isRecord = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function parseJson(bytes: Uint8Array | null): Json | undefined {
  if (bytes === null) return undefined;
  try {
    const parsed: unknown = JSON.parse(new TextDecoder().decode(bytes));
    return isRecord(parsed) ? parsed : undefined;
  } catch {
    return undefined;
  }
}

/** `minecraft:block/stone` or `block/stone` to `assets/minecraft/<folder>/block/stone<ending>`. */
function assetPath(id: string, folder: string, ending: string): string | undefined {
  const colon = id.indexOf(':');
  const namespace = colon < 0 ? 'minecraft' : id.slice(0, colon);
  const path = colon < 0 ? id : id.slice(colon + 1);
  if (!/^[a-z0-9_.-]+$/.test(namespace) || !/^[a-z0-9_./-]+$/.test(path) || path.includes('..')) {
    return undefined;
  }
  return `assets/${namespace}/${folder}/${path}${ending}`;
}

/** The first model a block state file names. */
function modelOfBlockstate(state: Json): string | undefined {
  const first = (value: unknown): string | undefined => {
    const one = Array.isArray(value) ? value[0] : value;
    return isRecord(one) && typeof one.model === 'string' ? one.model : undefined;
  };
  if (isRecord(state.variants)) {
    for (const variant of Object.values(state.variants)) {
      const model = first(variant);
      if (model !== undefined) return model;
    }
  }
  if (Array.isArray(state.multipart)) {
    for (const part of state.multipart) {
      const model = isRecord(part) ? first(part.apply) : undefined;
      if (model !== undefined) return model;
    }
  }
  return undefined;
}

interface Face {
  texture: string;
  tinted: boolean;
}

interface ResolvedModel {
  side: Face[];
  top: Face[];
}

/** A block model with its parents: the faces its sides and its top show. */
function resolveModel(read: AssetReader, id: string): ResolvedModel | undefined {
  const textures = new Map<string, string>();
  let elements: unknown[] | undefined;
  let next: string | undefined = id;
  for (let depth = 0; next !== undefined && depth < 12; depth += 1) {
    const path = assetPath(next, 'models', '.json');
    const model = path === undefined ? undefined : parseJson(read(path));
    if (model === undefined) break;
    if (isRecord(model.textures)) {
      for (const [key, value] of Object.entries(model.textures)) {
        // A child's texture wins over its parent's.
        if (typeof value === 'string' && !textures.has(key)) textures.set(key, value);
      }
    }
    if (elements === undefined && Array.isArray(model.elements)) elements = model.elements;
    next = typeof model.parent === 'string' ? model.parent : undefined;
  }
  const resolve = (name: string): string | undefined => {
    let value: string | undefined = name;
    for (let depth = 0; value?.startsWith('#') === true && depth < 8; depth += 1) {
      value = textures.get(value.slice(1));
    }
    return value === undefined || value.startsWith('#') ? undefined : value;
  };
  const side: Face[] = [];
  const top: Face[] = [];
  const add = (list: Face[], face: unknown): void => {
    if (!isRecord(face) || typeof face.texture !== 'string') return;
    const texture = resolve(face.texture);
    if (texture === undefined) return;
    const tinted = typeof face.tintindex === 'number' && face.tintindex >= 0;
    if (!list.some((other) => other.texture === texture && other.tinted === tinted)) {
      list.push({ texture, tinted });
    }
  };
  for (const element of elements ?? []) {
    if (!isRecord(element) || !isRecord(element.faces)) continue;
    add(top, element.faces.up);
    for (const direction of SIDES) add(side, element.faces[direction]);
  }
  if (side.length === 0) {
    // A model the game draws by code (a liquid, a chest): the picture it names, if any.
    for (const key of ['side', 'all', 'texture', 'particle']) {
      const texture = resolve(`#${key}`);
      if (texture !== undefined) {
        side.push({ texture, tinted: false });
        break;
      }
    }
  }
  if (side.length === 0 && top.length === 0) return undefined;
  return { side: side.length > 0 ? side : top, top };
}

/** The first `tints` list of an item file's model. */
function tintsOf(value: unknown, depth = 0): unknown[] | undefined {
  if (depth > 6) return undefined;
  if (Array.isArray(value)) {
    for (const entry of value) {
      const found = tintsOf(entry, depth + 1);
      if (found !== undefined) return found;
    }
    return undefined;
  }
  if (!isRecord(value)) return undefined;
  if (Array.isArray(value.tints)) return value.tints;
  for (const entry of Object.values(value)) {
    const found = tintsOf(entry, depth + 1);
    if (found !== undefined) return found;
  }
  return undefined;
}

/** The colour the game gives a block's tinted faces, or `undefined` for none. */
function tintOf(read: AssetReader, name: string): Rgb | undefined {
  const item = parseJson(read(`assets/minecraft/items/${name}.json`));
  const tint = item === undefined ? undefined : tintsOf(item.model)?.[0];
  if (isRecord(tint)) {
    const type = typeof tint.type === 'string' ? tint.type.replace(/^minecraft:/, '') : '';
    if (type === 'constant') {
      if (typeof tint.value === 'number') {
        return [(tint.value >> 16) & 255, (tint.value >> 8) & 255, tint.value & 255];
      }
      if (Array.isArray(tint.value) && tint.value.length >= 3) {
        const [r, g, b] = tint.value.map((part) => Math.round(Number(part) * 255));
        return [r ?? 0, g ?? 0, b ?? 0];
      }
    }
    if (type === 'grass') return GRASS_TINT;
  }
  if (name.endsWith('leaves') || name.includes('vine')) return FOLIAGE_TINT;
  if (name.includes('grass') || name.includes('fern') || name === 'sugar_cane') return GRASS_TINT;
  return undefined;
}

/**
 * Makes the block colour table from the files of an asset cache.
 *
 * @param read - Reads a cached file by its path in the jar.
 * @param blocks - The target's blocks, without their namespace.
 * @returns The table; a block with no model or picture of its own is left out.
 */
export function buildColourTableFromAssets(
  read: AssetReader,
  blocks: readonly string[],
): BlockColourTable {
  const decoded = new Map<string, DecodedPng | null>();
  const picture = (texture: string): DecodedPng | null => {
    let found = decoded.get(texture);
    if (found === undefined) {
      const path = assetPath(texture, 'textures', '.png');
      const bytes = path === undefined ? null : read(path);
      found = bytes === null ? null : decodePng(bytes);
      // An animated texture is its frames one under the other: the first frame.
      if (found !== null && found.height > found.width && found.height % found.width === 0) {
        found = {
          width: found.width,
          height: found.width,
          pixels: found.pixels.subarray(0, found.width * found.width * 4),
        };
      }
      decoded.set(texture, found);
    }
    return found;
  };
  const pixelsOf = (faces: readonly Face[], tint: Rgb | undefined): RgbaPixels[] => {
    const out: RgbaPixels[] = [];
    for (const face of faces) {
      const found = picture(face.texture);
      if (found === null) continue;
      if (!face.tinted || tint === undefined) {
        out.push(found.pixels);
        continue;
      }
      const tinted = new Uint8Array(found.pixels);
      for (let at = 0; at < tinted.length; at += 4) {
        tinted[at] = Math.round(((tinted[at] as number) * tint[0]) / 255);
        tinted[at + 1] = Math.round(((tinted[at + 1] as number) * tint[1]) / 255);
        tinted[at + 2] = Math.round(((tinted[at + 2] as number) * tint[2]) / 255);
      }
      out.push(tinted);
    }
    return out;
  };
  const entries: BlockTextures[] = [];
  for (const name of blocks) {
    if (!/^[a-z0-9_]+$/.test(name)) continue;
    const state = parseJson(read(`assets/minecraft/blockstates/${name}.json`));
    const modelId = state === undefined ? undefined : modelOfBlockstate(state);
    const model = modelId === undefined ? undefined : resolveModel(read, modelId);
    if (model === undefined) continue;
    const water = name === 'water';
    const tint = water ? WATER_TINT : tintOf(read, name);
    const faces = (list: readonly Face[]): readonly Face[] =>
      water ? list.map((face) => ({ ...face, tinted: true })) : list;
    const side = pixelsOf(faces(model.side), tint);
    if (side.length === 0) continue;
    const top = pixelsOf(faces(model.top), tint);
    entries.push({ block: `minecraft:${name}`, side, ...(top.length > 0 ? { top } : {}) });
  }
  return buildBlockColourTable(entries);
}

/** The derived file's text for a table made from the jar `jarSha1`. */
export function serialiseColourTable(table: BlockColourTable, jarSha1: string): string {
  return JSON.stringify({
    schema: COLOUR_TABLE_SCHEMA,
    jarSha1,
    blocks: table.blocks,
    side: Buffer.from(table.side).toString('base64'),
    top: Buffer.from(table.top).toString('base64'),
  });
}

/**
 * Reads a derived file back.
 *
 * @returns The table, or `null` when the text is not one made from the jar `jarSha1` in this
 *   layout, so the caller makes it again.
 */
export function parseColourTable(text: string, jarSha1: string): BlockColourTable | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isRecord(parsed) || parsed.schema !== COLOUR_TABLE_SCHEMA || parsed.jarSha1 !== jarSha1) {
    return null;
  }
  const { blocks, side, top } = parsed;
  if (
    !Array.isArray(blocks) ||
    !blocks.every((block) => typeof block === 'string') ||
    typeof side !== 'string' ||
    typeof top !== 'string'
  ) {
    return null;
  }
  const sideBytes = new Uint8Array(Buffer.from(side, 'base64'));
  const topBytes = new Uint8Array(Buffer.from(top, 'base64'));
  if (sideBytes.length !== blocks.length * 3 || topBytes.length !== blocks.length * 3) return null;
  return { blocks: blocks as string[], side: sideBytes, top: topBytes };
}
