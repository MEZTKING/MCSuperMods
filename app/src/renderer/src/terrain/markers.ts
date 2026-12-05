/**
 * Structure start markers on the live world map (ADR 0119 D6, D7; limit WL5; B585): the chunks
 * where a structure of a `random_spread` structure set may start, worked out from the set's
 * placement by deepslate's `StructurePlacement` (exact in the spike: 136 of 136 starts, B574),
 * with its frequency, its frequency reduction and its exclusion zone. A marker says "may start
 * here": whether a structure really does is the game's (its biome check at the exact start, the
 * land, its pieces). Markers whose chunk centre lies in a biome none of the set's structures
 * accepts are left out when the view's biomes are known. `concentric_rings` (strongholds) and any
 * other placement are not marked, and the notes name them.
 *
 * This is no noise sampling (a few random numbers a region), so it runs on the main thread.
 */

import { StructurePlacement } from 'deepslate/worldgen';
import type { WorldgenFileMap } from './client';
import { withNamespace } from './hosts';
import { biomesNamed } from './views';

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** One place a structure may start. */
export interface StructureMarker {
  /** The structure set's id. */
  readonly set: string;
  /** The structures the set can place there (ids). */
  readonly structures: readonly string[];
  readonly chunkX: number;
  readonly chunkZ: number;
  /** The chunk's centre block. */
  readonly x: number;
  readonly z: number;
}

/** The markers of a region and the notes that say what was not marked. */
export interface MarkerResult {
  readonly markers: readonly StructureMarker[];
  readonly notes: readonly string[];
}

/** At most this many markers a view (a set with a tiny spacing would mark every chunk). */
export const MAX_MARKERS = 1500;

/** The words that say what a marker means (plan, limit WL5). */
export const MARKER_WORDS =
  "Markers show where a structure may start; whether it does is the game's (its exact biome check, the land and its pieces).";

/** What {@link structureMarkers} reads. */
export interface MarkerInput {
  readonly project: WorldgenFileMap;
  readonly vanilla: WorldgenFileMap | null;
  /** The world's seed (`WorldSummary.seed`). */
  readonly seed: bigint;
  /** The region in blocks. */
  readonly region: {
    readonly x0: number;
    readonly z0: number;
    readonly width: number;
    readonly depth: number;
  };
  /**
   * The biome at a block, when the view has sampled it; `undefined` where it has not. Leave it
   * out when the world's biomes are not known (WL7): markers are then not checked by biome.
   */
  readonly biomeAt?: (x: number, z: number) => string | undefined;
}

/** A placement and the set it belongs to, made once per JSON value. */
interface Placement {
  readonly placement: StructurePlacement;
  readonly spacing: number;
  readonly exclusion: { readonly other: string; readonly chunks: number } | null;
}

const placements = new WeakMap<object, Placement | null>();

/** A `random_spread` placement of a set's JSON, or `null` for any other type. */
function placementOf(set: Json): Placement | null {
  const json = set.placement;
  if (!isObject(json)) return null;
  const known = placements.get(json);
  if (known !== undefined) return known;
  let made: Placement | null = null;
  if (typeOf(json) === 'random_spread') {
    // The exclusion zone is checked here, against the files' other set (deepslate's reads its
    // own static registry, which this view does not fill).
    const { exclusion_zone: zone, ...rest } = json;
    const placement = StructurePlacement.fromJson(rest);
    const spacing = typeof json.spacing === 'number' ? Math.max(1, Math.floor(json.spacing)) : 1;
    made = {
      placement,
      spacing,
      exclusion:
        isObject(zone) && typeof zone.other_set === 'string'
          ? {
              other: withNamespace(zone.other_set),
              chunks: typeof zone.chunk_count === 'number' ? zone.chunk_count : 1,
            }
          : null,
    };
  }
  placements.set(json, made);
  return made;
}

function typeOf(placement: Json): string {
  return typeof placement.type === 'string' ? placement.type.replace(/^minecraft:/, '') : '';
}

/** Every structure set of the files, vanilla's with the project's laid over them. */
export function structureSets(
  project: WorldgenFileMap,
  vanilla: WorldgenFileMap | null,
): Map<string, Json> {
  const out = new Map<string, Json>();
  for (const files of [vanilla?.['worldgen/structure_set'], project['worldgen/structure_set']]) {
    for (const [id, json] of Object.entries(files ?? {})) {
      if (isObject(json)) out.set(withNamespace(id), json);
    }
  }
  return out;
}

/** The structures a set names, in its order. */
function structuresOf(set: Json): string[] {
  const list = Array.isArray(set.structures) ? set.structures : [];
  return list
    .map((entry) => (isObject(entry) ? entry.structure : undefined))
    .filter((id): id is string => typeof id === 'string')
    .map(withNamespace);
}

/** A set's name for people: its path, with spaces (`minecraft:villages` reads "villages"). */
export function setName(id: string): string {
  const path = id.includes(':') ? id.slice(id.indexOf(':') + 1) : id;
  return path.replace(/[_/]/g, ' ');
}

/** Whether the other set of an exclusion zone has a start within `chunks` of a chunk. */
function excluded(
  other: Placement,
  seed: bigint,
  chunkX: number,
  chunkZ: number,
  chunks: number,
): boolean {
  const placement = other.placement as StructurePlacement & {
    getPotentialStructureChunks(
      seed: bigint,
      minX: number,
      minZ: number,
      maxX: number,
      maxZ: number,
    ): [number, number][];
  };
  return placement
    .getPotentialStructureChunks(
      seed,
      chunkX - chunks,
      chunkZ - chunks,
      chunkX + chunks,
      chunkZ + chunks,
    )
    .some(
      ([x, z]) =>
        Math.abs(x - chunkX) <= chunks &&
        Math.abs(z - chunkZ) <= chunks &&
        placement.isStructureChunk(seed, x, z),
    );
}

/** The markers of a region; see the module comment. */
export function structureMarkers(input: MarkerInput): MarkerResult {
  const sets = structureSets(input.project, input.vanilla);
  const file = (folder: string, id: string): unknown =>
    input.project[folder]?.[id] ?? input.vanilla?.[folder]?.[id];
  const notes: string[] = [];
  const markers: StructureMarker[] = [];
  const { x0, z0, width, depth } = input.region;
  const minX = Math.floor(x0 / 16);
  const minZ = Math.floor(z0 / 16);
  const maxX = Math.floor((x0 + width - 1) / 16);
  const maxZ = Math.floor((z0 + depth - 1) / 16);
  const unmarked = new Map<string, string[]>();
  let tooMany = false;
  for (const [id, set] of [...sets].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
    const placement = placementOf(set);
    if (placement === null) {
      const type = isObject(set.placement) ? typeOf(set.placement) || 'unknown' : 'unknown';
      unmarked.set(type, [...(unmarked.get(type) ?? []), setName(id)]);
      continue;
    }
    const structures = structuresOf(set);
    // The biomes any of the set's structures accepts; `null` when a structure says nothing.
    let accepted: Set<string> | null = new Set();
    for (const structure of structures) {
      const json = file('worldgen/structure', structure);
      if (!isObject(json) || json.biomes === undefined) {
        accepted = null;
        break;
      }
      for (const biome of biomesNamed(json.biomes, file)) accepted.add(biome);
    }
    const other =
      placement.exclusion === null ? null : (sets.get(placement.exclusion.other) ?? null);
    const otherPlacement = other === null ? null : placementOf(other);
    const potential = (
      placement.placement as StructurePlacement & {
        getPotentialStructureChunks(
          seed: bigint,
          minX: number,
          minZ: number,
          maxX: number,
          maxZ: number,
        ): [number, number][];
      }
    ).getPotentialStructureChunks(input.seed, minX, minZ, maxX, maxZ);
    for (const [chunkX, chunkZ] of potential) {
      if (chunkX < minX || chunkX > maxX || chunkZ < minZ || chunkZ > maxZ) continue;
      if (!placement.placement.isStructureChunk(input.seed, chunkX, chunkZ)) continue;
      if (
        placement.exclusion !== null &&
        otherPlacement !== null &&
        excluded(otherPlacement, input.seed, chunkX, chunkZ, placement.exclusion.chunks)
      ) {
        continue;
      }
      const x = chunkX * 16 + 8;
      const z = chunkZ * 16 + 8;
      if (accepted !== null && input.biomeAt !== undefined) {
        const biome = input.biomeAt(x, z);
        if (biome !== undefined && !accepted.has(withNamespace(biome))) continue;
      }
      if (markers.length >= MAX_MARKERS) {
        tooMany = true;
        break;
      }
      markers.push({ set: id, structures, chunkX, chunkZ, x, z });
    }
    if (placement.exclusion !== null && otherPlacement === null) {
      notes.push(
        `The ${setName(id)} keep away from ${setName(placement.exclusion.other)}, which the preview does not check here.`,
      );
    }
  }
  for (const [type, names] of unmarked) {
    notes.push(
      `Not marked: ${names.join(', ')} (placed by ${type.replace(/_/g, ' ')}, which the preview does not work out).`,
    );
  }
  if (tooMany)
    notes.push(`Only the first ${MAX_MARKERS} places are marked: zoom in to see them all.`);
  if (input.biomeAt === undefined) {
    notes.push(
      'The markers are not checked against biomes here, so some may stand where none can start.',
    );
  }
  return { markers, notes };
}

/** The marker nearest to block `(x, z)` within `reach` blocks, or `null`. */
export function markerNear(
  markers: readonly StructureMarker[],
  x: number,
  z: number,
  reach: number,
): StructureMarker | null {
  let best: StructureMarker | null = null;
  let bestDistance = reach * reach;
  for (const marker of markers) {
    const distance = (marker.x - x) ** 2 + (marker.z - z) ** 2;
    if (distance <= bestDistance) {
      bestDistance = distance;
      best = marker;
    }
  }
  return best;
}

// ---- Pieces where the markers stand (ADR 0122 D8; B642, taking over reserve B595) ------------

/** The most structures placed in one window of My world generation (each is assembled). */
export const MAX_GROUND_STARTS = 4;

/** The reach of a jigsaw structure that names none (the data's default, 80 blocks). */
const DEFAULT_REACH = 80;

/** A jigsaw structure that may start at a marker, and where its start stands. */
export interface MarkerStart {
  readonly marker: StructureMarker;
  /** The structure placed there (the set's first jigsaw structure). */
  readonly structure: string;
  /** Other structures the set may place there instead (the game picks; the preview does not). */
  readonly others: number;
  /**
   * The start's origin in world blocks: the start chunk's lowest corner, at the start height
   * (on the land's surface when the structure follows a heightmap).
   */
  readonly origin: readonly [number, number, number];
  /** How far the pieces may reach from the start, in blocks (`max_distance_from_center`). */
  readonly reach: number;
  /** True when the start height is a range or the surface was not known (about right). */
  readonly heightAboutRight: boolean;
}

/** What {@link markerStarts} reads. */
export interface MarkerStartsInput {
  readonly markers: readonly StructureMarker[];
  readonly project: WorldgenFileMap;
  readonly vanilla: WorldgenFileMap | null;
  /** The window of the ground, in world blocks. */
  readonly window: {
    readonly x0: number;
    readonly z0: number;
    readonly sizeX: number;
    readonly sizeZ: number;
  };
  /** The world's heights (for `above_bottom` and `below_top` anchors). */
  readonly heights: { readonly minY: number; readonly height: number; readonly seaLevel: number };
  /** The first free block above the land at a column, or `null` when not known. */
  readonly surfaceAt: (x: number, z: number) => number | null;
}

/** The starts to assemble for a window and the notes that say what was not placed. */
export interface MarkerStartsResult {
  readonly starts: readonly MarkerStart[];
  readonly notes: readonly string[];
}

/** The words of the pieces on generated land (limits 4L1, 4L2, 4L5). */
export const LAND_PIECE_WORDS = {
  aboutRight:
    'Buildings stand where the markers are: buildings your pools can make. The ones in your world will differ.',
  level:
    'Buildings stand level on the land: the game bends terrain-matched pieces to the ground and shapes the land around them, which the preview does not do yet.',
  height: 'A building’s height here is about right: the game may set it a few blocks off.',
} as const;

/** A vertical anchor (`{ absolute }`, `{ above_bottom }`, `{ below_top }`) as a y, or `null`. */
function anchorY(anchor: unknown, heights: MarkerStartsInput['heights']): number | null {
  if (!isObject(anchor)) return null;
  if (typeof anchor.absolute === 'number') return anchor.absolute;
  if (typeof anchor.above_bottom === 'number') return heights.minY + anchor.above_bottom;
  if (typeof anchor.below_top === 'number') {
    return heights.minY + heights.height - 1 - anchor.below_top;
  }
  return null;
}

/**
 * A structure's start height: a constant anchor exactly; a range (uniform and the biased ones) at
 * its middle, about right; `0` when the data names none.
 */
export function startHeightOf(
  provider: unknown,
  heights: MarkerStartsInput['heights'],
): { readonly y: number; readonly exact: boolean } {
  const direct = anchorY(provider, heights);
  if (direct !== null) return { y: direct, exact: true };
  if (!isObject(provider)) return { y: 0, exact: true };
  const type = typeof provider.type === 'string' ? provider.type.replace(/^minecraft:/, '') : '';
  if (type === 'constant') {
    const y = anchorY(provider.value, heights);
    return y === null ? { y: 0, exact: false } : { y, exact: true };
  }
  const low = anchorY(provider.min_inclusive, heights);
  const high = anchorY(provider.max_inclusive, heights);
  if (low !== null && high !== null) return { y: Math.floor((low + high) / 2), exact: false };
  return { y: 0, exact: false };
}

/** The horizontal reach of a structure's pieces (`max_distance_from_center`). */
function reachOf(json: Json): number {
  const distance = json.max_distance_from_center;
  if (typeof distance === 'number') return distance;
  if (isObject(distance) && typeof distance.horizontal === 'number') return distance.horizontal;
  return DEFAULT_REACH;
}

/** Whether a structure's JSON is a jigsaw structure (4L2: the others are the game's code). */
function isJigsaw(json: Json): boolean {
  return typeof json.type === 'string' && withNamespace(json.type) === 'minecraft:jigsaw';
}

/**
 * The jigsaw structures to place on a window of My world generation: the markers whose pieces
 * can reach the window (the start chunk within the structure's reach), nearest the window's
 * middle first, at most {@link MAX_GROUND_STARTS}. Each starts at its chunk's lowest corner, at
 * its start height, on the surface when it follows a heightmap (measured at the chunk's middle,
 * about right). Structures of other types are named in the notes (4L2).
 */
export function markerStarts(input: MarkerStartsInput): MarkerStartsResult {
  const file = (folder: string, id: string): unknown =>
    input.project[folder]?.[id] ?? input.vanilla?.[folder]?.[id];
  const { x0, z0, sizeX, sizeZ } = input.window;
  const middleX = x0 + sizeX / 2;
  const middleZ = z0 + sizeZ / 2;
  const notJigsaw = new Set<string>();
  const found: (MarkerStart & { readonly distance: number })[] = [];
  for (const marker of input.markers) {
    const inWindow =
      marker.x >= x0 && marker.x < x0 + sizeX && marker.z >= z0 && marker.z < z0 + sizeZ;
    const jigsaws = marker.structures.filter((id) => {
      const json = file('worldgen/structure', id);
      if (isObject(json) && isJigsaw(json)) return true;
      // Named only where its start is on this land.
      if (isObject(json) && inWindow) notJigsaw.add(id);
      return false;
    });
    const structure = jigsaws[0];
    if (structure === undefined) continue;
    const json = file('worldgen/structure', structure) as Json;
    const reach = reachOf(json);
    const startX = marker.chunkX * 16;
    const startZ = marker.chunkZ * 16;
    // The pieces stay within `reach` of the start (plus the start chunk itself).
    if (
      startX + 16 + reach < x0 ||
      startX - reach > x0 + sizeX ||
      startZ + 16 + reach < z0 ||
      startZ - reach > z0 + sizeZ
    ) {
      continue;
    }
    const height = startHeightOf(json.start_height, input.heights);
    let y = height.y;
    let aboutRight = !height.exact;
    if (typeof json.project_start_to_heightmap === 'string') {
      // The game reads the height map at the start piece's middle; the start corner is inside
      // or beside that piece, so its column stands in for it before the piece is turned.
      const surface = input.surfaceAt(startX, startZ);
      y += surface ?? input.heights.seaLevel;
      aboutRight = true;
    }
    found.push({
      marker,
      structure,
      others: marker.structures.length - 1,
      origin: [startX, y, startZ],
      reach,
      heightAboutRight: aboutRight,
      distance: (marker.x - middleX) ** 2 + (marker.z - middleZ) ** 2,
    });
  }
  found.sort((a, b) => a.distance - b.distance || a.marker.set.localeCompare(b.marker.set));
  const starts = found.slice(0, MAX_GROUND_STARTS).map(({ distance: _d, ...start }) => start);
  const notes: string[] = [];
  if (starts.length > 0) notes.push(LAND_PIECE_WORDS.aboutRight, LAND_PIECE_WORDS.level);
  if (starts.some((start) => start.heightAboutRight)) notes.push(LAND_PIECE_WORDS.height);
  if (found.length > MAX_GROUND_STARTS) {
    notes.push(
      `Only the ${MAX_GROUND_STARTS} buildings nearest the middle are placed here; ${found.length - MAX_GROUND_STARTS} more could reach this land.`,
    );
  }
  const several = starts.filter((start) => start.others > 0);
  for (const start of several) {
    notes.push(
      `The ${setName(start.marker.set)} could place another structure at X ${start.marker.x}, Z ${start.marker.z}; the preview places ${setName(start.structure)}.`,
    );
  }
  if (notJigsaw.size > 0) {
    notes.push(
      `Built by the game itself, so not placed here: ${[...notJigsaw].sort().map(setName).join(', ')}.`,
    );
  }
  return { starts, notes };
}
