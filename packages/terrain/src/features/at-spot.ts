/**
 * One configured feature at a spot, on demand (ADR 0147 D12 as amended by A17; B1172): Try it's
 * Grow on a sapling at its last stage asks for its tree here, through the terrain worker.
 *
 * The caller hands over a window of its own blocks (Try it's area), the feature (an id or written
 * out), the spot and the feature files (the project's laid over vanilla's). The feature is placed
 * by the engine's own feature code (`kinds.ts` `placeConfigured` over a `FeatureLevel`) with a
 * `FeatureRandom` seeded by the caller's seed and the spot, so the same spot grows the same tree.
 * Like every feature of the engine it is about right, not block for block (ADR 0119 D6).
 *
 * - The spot's own block (the sapling) is taken away first, as the game does before it grows the
 *   tree; when nothing is placed, nothing changes.
 * - Outside the window there is air, but for one row under it: `floor` (Try it's drawn floor,
 *   which is solid but holds no block). The world's top is the window's top, so a tree that does
 *   not fit under it is refused for want of room.
 * - A tree needs solid ground under the spot (no soil: refused) and room for its trunk.
 * - An id names a configured feature; a placed feature's id is followed to its feature (its
 *   placement modifiers are not used: the spot is given).
 * - Huge mushrooms and huge fungi are not among the engine's types: they are said, not grown
 *   ({@link HUGE_WORDS}, TL9); mangrove roots and the pale oak's pale moss are left out with
 *   their notes (`trees.ts`).
 */

import type { Unsupported, WorldgenFiles } from '../api';
import { WorldFiles, withNamespace } from '../registries';
import type { EngineWorld } from '../world';
import { AIR, BlockTags, isObject } from './blocks';
import { type FeatureContext, NoteSink } from './context';
import { placeConfigured } from './kinds';
import { FeatureLevel } from './level';
import { FEATURE_FOLDERS } from './providers';
import { FeatureRandom, seedWords } from './random';

/** The caller's blocks: a box of the world, palette index 0 air, in y, then z, then x order. */
export interface FeatureAtSpotWindow {
  readonly x0: number;
  readonly y0: number;
  readonly z0: number;
  readonly sizeX: number;
  readonly sizeY: number;
  readonly sizeZ: number;
  /** Block state strings (`minecraft:oak_log[axis=y]`); index 0 is air. */
  readonly palette: readonly string[];
  /** `((y - y0) * sizeZ + (z - z0)) * sizeX + (x - x0)` gives a block's palette index. */
  readonly blocks: Uint16Array;
}

/** What {@link placeFeatureAt} is asked. */
export interface FeatureAtSpotRequest {
  /** A configured feature's id, or one written out (`{ type, config }`). */
  readonly feature: string | Readonly<Record<string, unknown>>;
  /** The spot (a sapling's position), inside the window. */
  readonly spot: readonly [number, number, number];
  readonly window: FeatureAtSpotWindow;
  /** The feature files: the project's laid over vanilla's (`worldgen/feature`, `tags/block`, ...). */
  readonly files: WorldgenFiles;
  /** The caller's seed; the feature's random is seeded by it and the spot. */
  readonly seed: number;
  /** The block standing for the row under the window (Try it's floor); air when left out. */
  readonly floor?: string;
  /** The biome the providers and predicates see; `minecraft:plains` when left out. */
  readonly biome?: string;
}

/** Why a feature was placed or not. */
export type FeatureAtSpotOutcome =
  /** Placed: `changes` holds its blocks. */
  | 'placed'
  /** No room, no soil, or the spot is outside the window. */
  | 'no_room'
  /** The feature's file is missing. */
  | 'no_feature'
  /** The feature's type is not drawn by the engine (the notes say which). */
  | 'not_drawn';

/** One block the feature changed inside the window. */
export interface FeatureAtSpotChange {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** The new block state string (`minecraft:air` where the sapling was taken away). */
  readonly state: string;
}

/** What {@link placeFeatureAt} answers. */
export interface FeatureAtSpotResult {
  readonly placed: boolean;
  readonly outcome: FeatureAtSpotOutcome;
  /** The blocks changed inside the window, in the window's order; empty unless placed. */
  readonly changes: readonly FeatureAtSpotChange[];
  /** What was left out or drawn about right. */
  readonly notes: readonly Unsupported[];
}

/** The words for a huge mushroom or fungus (TL9). */
export const HUGE_WORDS = 'Huge mushrooms and fungi grow only in Minecraft.';

const HUGE_TYPES = new Set(['huge_red_mushroom', 'huge_brown_mushroom', 'huge_fungus']);

function shortType(value: unknown): string {
  return typeof value === 'string' ? value.replace(/^minecraft:/, '') : '';
}

/** The feature files as the engine reads them, kept per files object (the worker keeps one). */
const filesByInput = new WeakMap<WorldgenFiles, WorldFiles>();

function worldFilesOf(files: WorldgenFiles): WorldFiles {
  let made = filesByInput.get(files);
  if (made === undefined) {
    made = new WorldFiles(files);
    filesByInput.set(files, made);
  }
  return made;
}

/** The configured feature an id names (a placed feature's id followed to its feature). */
function resolveFeature(files: WorldFiles, feature: FeatureAtSpotRequest['feature']): unknown {
  if (typeof feature !== 'string') return feature;
  const id = withNamespace(feature);
  if (files.has(FEATURE_FOLDERS.configured, id)) return id;
  const placed = files.get(FEATURE_FOLDERS.placed, id);
  if (isObject(placed) && placed.feature !== undefined) return placed.feature;
  return id;
}

/** The type of a feature reference, when it can be read without placing it. */
function typeOf(files: WorldFiles, ref: unknown): string {
  const json = typeof ref === 'string' ? files.get(FEATURE_FOLDERS.configured, ref) : ref;
  return isObject(json) ? shortType(json.type) : '';
}

function refused(
  outcome: Exclude<FeatureAtSpotOutcome, 'placed'>,
  notes: readonly Unsupported[],
): FeatureAtSpotResult {
  return { placed: false, outcome, changes: [], notes };
}

function hugeNote(where: string, type: string): Unsupported {
  return { kind: 'feature', type: withNamespace(type), where, drawnInstead: HUGE_WORDS };
}

/** Places one configured feature at a spot of the caller's window; see the module comment. */
export function placeFeatureAt(request: FeatureAtSpotRequest): FeatureAtSpotResult {
  const { window, spot } = request;
  const files = worldFilesOf(request.files);
  const ref = resolveFeature(files, request.feature);
  const where = typeof ref === 'string' ? ref : 'feature';
  const topType = typeOf(files, ref);
  if (HUGE_TYPES.has(topType)) return refused('not_drawn', [hugeNote(where, topType)]);
  const [x, y, z] = spot;
  const inside =
    x >= window.x0 &&
    x < window.x0 + window.sizeX &&
    y >= window.y0 &&
    y < window.y0 + window.sizeY &&
    z >= window.z0 &&
    z < window.z0 + window.sizeZ;
  if (!inside) return refused('no_room', []);

  // A world of the window alone: one row of floor under it, air around it, its top the world's.
  const minY = window.y0 - 1;
  const height = window.sizeY + 1;
  const world = {
    minY,
    height,
    seaLevel: minY,
    noise: undefined,
    flat: {
      minY,
      height,
      seaLevel: minY,
      biome: request.biome ?? 'minecraft:plains',
      layers: request.floor === undefined ? [] : [request.floor],
    },
    // `FeatureLevel` reads only the heights, `noise` and `flat` of its world.
  } as unknown as EngineWorld;
  const palette = window.palette.length > 0 ? window.palette : [AIR];
  const level = new FeatureLevel(
    world,
    {
      x0: window.x0,
      y0: window.y0,
      z0: window.z0,
      sizeX: window.sizeX,
      sizeY: window.sizeY,
      sizeZ: window.sizeZ,
    },
    palette,
    window.blocks.slice(),
  );
  const notes = new NoteSink();
  const ctx: FeatureContext = {
    level,
    files,
    tags: new BlockTags((id) => files.get(FEATURE_FOLDERS.blockTags, id)),
    worldgen: { minY, height, seaLevel: minY },
    notes,
    random: FeatureRandom.forFeature(seedWords(BigInt(Math.trunc(request.seed))), x, z, y, 0),
    chunkX: x >> 4,
    chunkZ: z >> 4,
    topFeature: where,
    biomeHas: () => true,
    reaches: new Map(),
  };
  // The sapling goes first, as in the game.
  level.set(x, y, z, AIR);
  const placed = placeConfigured(ctx, ref, [x, y, z], where, 0);
  const said = notes.list.map((note) =>
    note.kind === 'feature' && HUGE_TYPES.has(shortType(note.type))
      ? { ...note, drawnInstead: HUGE_WORDS }
      : note,
  );
  if (!placed) {
    if (said.some((note) => note.kind === 'file')) return refused('no_feature', said);
    if (said.some((note) => note.kind === 'feature' && note.where === where)) {
      return refused('not_drawn', said);
    }
    return refused('no_room', said);
  }
  const changes: FeatureAtSpotChange[] = [];
  const before = window.blocks;
  const after = level.blocks;
  for (let i = 0; i < after.length; i += 1) {
    const now = after[i] as number;
    const was = before[i] as number;
    if (now === was || level.palette[now] === palette[was]) continue;
    const lx = i % window.sizeX;
    const lz = Math.floor(i / window.sizeX) % window.sizeZ;
    const ly = Math.floor(i / (window.sizeX * window.sizeZ));
    changes.push({
      x: window.x0 + lx,
      y: window.y0 + ly,
      z: window.z0 + lz,
      state: level.palette[now] ?? AIR,
    });
  }
  return { placed: true, outcome: 'placed', changes, notes: said };
}
