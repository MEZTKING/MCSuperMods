/**
 * The carvers stage (ADR 0139 D19 as amended, D20; B1030 S24 to S27; closes ADR 0119's reserve
 * B593 and limit WL4 for the two carver types): carved caves and ravines cut into a world's land
 * after its surface, as the game orders the stages, **about right** (the notes say so).
 *
 * What it does, as observed on the game (S24 to S26):
 * - carving in a chunk is decided per **source chunk** within `SOURCE_RADIUS` chunks, each by the
 *   carver list of the **source chunk's biome** (read at the source chunk's middle at the sea
 *   level: every biome the world lays, vanilla's river included, not only a design's own), a pure
 *   function of the world seed, the chunk and the carver files, so one stage serves both targets;
 * - carvers replace **only solid cells** (never air, water, lava or bedrock);
 * - a carved cell takes what the noise settings' fluid rules give there: the engine's aquifer
 *   (`ChunkFill.fluid`), with the global lava line (lava below y -54, the overworld's min_y + 10)
 *   and the Nether's lava sea below its sea level; no `lava_level` is read (26.x has none).
 *
 * Clean room: MSM's own walks (`walk.ts`) from the data format's fields and B1030's observations;
 * no Mojang method body was read. Carver types other than `cave` and `canyon` are named in the
 * notes, never dropped silently. Pure: no DOM, no Node APIs, deterministic for the same files and
 * seed (every cache below is keyed by what decides its contents).
 */

import type { BlockState, Identifier, WorldgenContext } from 'deepslate/worldgen';
import type { Unsupported } from '../api';
import { seedWords } from '../features/random';
import { FOLDERS, withNamespace } from '../registries';
import type { EngineWorld, NoiseParts } from '../world';
import { type CarverConfig, carverType, readCarver } from './config';
import { SOURCE_RADIUS, SPHERE, walkSource } from './walk';

export { CARVER_TYPES } from './config';
export { CANYON_STEPS, CAVE_STEPS, SOURCE_RADIUS, START_EASE } from './walk';

/** The note every carving request carries (labelled as the features' note is, ADR 0119 D6). */
export const CARVED_ABOUT_RIGHT: Unsupported = Object.freeze({
  kind: 'carver',
  type: 'about_right',
  where: 'carvers',
  drawnInstead:
    'Carved caves and ravines are about right here: the right amount and size, but the game carves them in other places.',
  aboutRight: true,
});

const WORDS = Object.freeze({
  type: 'Nothing: this kind of carver is not drawn in the preview.',
  file: 'No carved caves from it: the file is missing.',
  biomes:
    "No carved caves: they follow the biomes, and this world's list of biomes is not in your Minecraft files yet (it shows after you have pressed Play once).",
});

type Json = Record<string, unknown>;

function isObject(value: unknown): value is Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** What one source chunk's biome carves with, and the notes its files gave. */
interface SourceList {
  readonly carvers: readonly CarverConfig[];
  readonly notes: readonly Unsupported[];
}

/** One chunk's spheres (those that reach it) and the notes of the sources that made them. */
interface ChunkCut {
  readonly spheres: Float64Array;
  readonly notes: readonly Unsupported[];
}

const WALKS_KEPT = 20000;
const CHUNKS_KEPT = 1024;
const NO_NOTES: readonly Unsupported[] = Object.freeze([]);
const EMPTY_LIST: SourceList = Object.freeze({ carvers: [], notes: NO_NOTES });
/** A world drawn with one stand-in biome (an unknown preset): its carvers would be the stand-in's. */
const UNKNOWN_BIOMES: SourceList = Object.freeze({
  carvers: [],
  notes: Object.freeze([
    Object.freeze({
      kind: 'carver',
      type: 'biomes_unknown',
      where: 'carvers',
      drawnInstead: WORDS.biomes,
    }) as Unsupported,
  ]),
});

/** A chunk's key (chunk coordinates up to 2^21 either way). */
function chunkKey(cx: number, cz: number): number {
  return (cx + 2097152) * 4194304 + (cz + 2097152);
}

/** One world's carvers: the walks of its source chunks, kept between requests. */
export class CarveStage {
  private readonly world: EngineWorld;
  private readonly parts: NoiseParts;
  private readonly seed: readonly [number, number];
  private readonly context: WorldgenContext;
  private readonly lowest: number;
  private readonly highest: number;
  private readonly qy: number;
  private readonly byBiome = new Map<Identifier, SourceList>();
  private readonly byBiomeName = new Map<string, SourceList>();
  private readonly walks = new Map<number, { spheres: Float64Array; list: SourceList }>();
  private readonly chunks = new Map<number, ChunkCut>();

  constructor(world: EngineWorld, parts: NoiseParts) {
    this.world = world;
    this.parts = parts;
    this.seed = seedWords(world.seed);
    this.context = { minY: world.minY, height: world.height, seaLevel: world.seaLevel };
    // Observed (S24): nothing carved in the bottom row or the top seven (the Nether's highest
    // carved cell is y 120 of 127).
    this.lowest = world.minY + 1;
    this.highest = world.minY + world.height - 8;
    this.qy = Math.floor(world.seaLevel) >> 2;
  }

  /** The carver list of a source chunk: its biome's, read at its middle at the sea level. */
  private sourceList(sx: number, sz: number): SourceList {
    if (!this.world.biomesKnown) return UNKNOWN_BIOMES;
    const biome = this.parts.biomeSource.getBiome(
      sx * 4 + 2,
      this.qy,
      sz * 4 + 2,
      this.parts.sampler,
    );
    let list = this.byBiome.get(biome);
    if (!list) {
      const name = biome.toString();
      list = this.byBiomeName.get(name) ?? this.readList(name);
      this.byBiomeName.set(name, list);
      this.byBiome.set(biome, list);
    }
    return list;
  }

  /** A biome's carvers from its `carvers` field (an id, a `#tag` or a list of them). */
  private readList(biomeId: string): SourceList {
    const files = this.world.files;
    const biome = files.get(FOLDERS.biome, biomeId);
    const notes: Unsupported[] = [];
    if (!isObject(biome)) {
      notes.push({
        kind: 'file',
        type: `${FOLDERS.biome}/${biomeId}`,
        where: 'carvers',
        drawnInstead: WORDS.file,
      });
      return { carvers: [], notes };
    }
    const ids: string[] = [];
    this.collect(biome.carvers, ids, new Set());
    if (ids.length === 0) return EMPTY_LIST;
    const carvers: CarverConfig[] = [];
    for (const id of ids) {
      const json = files.get(FOLDERS.carver, id);
      if (json === undefined) {
        notes.push({
          kind: 'file',
          type: `${FOLDERS.carver}/${id}`,
          where: biomeId,
          drawnInstead: WORDS.file,
        });
        continue;
      }
      const carver = readCarver(json);
      if (carver) carvers.push(carver);
      else
        notes.push({
          kind: 'carver',
          type: carverType(json) || 'unknown',
          where: id,
          drawnInstead: WORDS.type,
        });
    }
    return { carvers, notes };
  }

  /** Carver ids of a `carvers` value, tags resolved (in order, each once). */
  private collect(value: unknown, out: string[], seen: Set<string>): void {
    if (typeof value === 'string') {
      if (value.startsWith('#')) {
        const tag = withNamespace(value.slice(1));
        if (seen.has(`#${tag}`)) return;
        seen.add(`#${tag}`);
        const json = this.world.files.get(FOLDERS.carverTags, tag);
        const values = isObject(json) && Array.isArray(json.values) ? json.values : [];
        for (const entry of values) {
          this.collect(isObject(entry) ? entry.id : entry, out, seen);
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
      for (const entry of value) this.collect(entry, out, seen);
      return;
    }
    // The older shape: carvers by step (`air`, `liquid`), each a list.
    if (isObject(value)) for (const entry of Object.values(value)) this.collect(entry, out, seen);
  }

  /** The spheres a source chunk's carvers carve. */
  private walk(sx: number, sz: number): { spheres: Float64Array; list: SourceList } {
    const key = chunkKey(sx, sz);
    let walked = this.walks.get(key);
    if (!walked) {
      const list = this.sourceList(sx, sz);
      const spheres =
        list.carvers.length === 0
          ? new Float64Array(0)
          : walkSource(this.seed, sx, sz, list.carvers, this.context);
      walked = { spheres, list };
      if (this.walks.size >= WALKS_KEPT) this.walks.clear();
      this.walks.set(key, walked);
    }
    return walked;
  }

  /** Every sphere that reaches chunk `(cx, cz)`, and the notes of the sources it came from. */
  chunk(cx: number, cz: number): ChunkCut {
    const key = chunkKey(cx, cz);
    let cut = this.chunks.get(key);
    if (cut) return cut;
    const x0 = cx * 16;
    const z0 = cz * 16;
    const kept: number[] = [];
    const notes = new Map<string, Unsupported>();
    for (let sx = cx - SOURCE_RADIUS; sx <= cx + SOURCE_RADIUS; sx += 1) {
      for (let sz = cz - SOURCE_RADIUS; sz <= cz + SOURCE_RADIUS; sz += 1) {
        const { spheres, list } = this.walk(sx, sz);
        for (const note of list.notes) notes.set(`${note.kind}|${note.type}|${note.where}`, note);
        for (let k = 0; k < spheres.length; k += SPHERE) {
          const x = spheres[k] as number;
          const z = spheres[k + 2] as number;
          const reach = (spheres[k + 3] as number) + 1;
          if (x + reach < x0 || x - reach > x0 + 16 || z + reach < z0 || z - reach > z0 + 16) {
            continue;
          }
          for (let i = 0; i < SPHERE; i += 1) kept.push(spheres[k + i] as number);
        }
      }
    }
    cut = { spheres: Float64Array.from(kept), notes: [...notes.values()] };
    if (this.chunks.size >= CHUNKS_KEPT) this.chunks.clear();
    this.chunks.set(key, cut);
    return cut;
  }

  /**
   * The carved spans of column `(x, z)`, as `[lo, hi]` pairs (inclusive, merged, from the bottom
   * up) written into `out`; returns how many numbers it wrote. Geometry only: whether a cell is
   * solid is the caller's (`carvable`).
   */
  column(x: number, z: number, out: number[]): number {
    out.length = 0;
    const { spheres } = this.chunk(x >> 4, z >> 4);
    const bx = x + 0.5;
    const bz = z + 0.5;
    for (let k = 0; k < spheres.length; k += SPHERE) {
      const hr = spheres[k + 3] as number;
      const dx = (bx - (spheres[k] as number)) / hr;
      const dz = (bz - (spheres[k + 2] as number)) / hr;
      const flat = dx * dx + dz * dz;
      if (flat >= 1) continue;
      const half = Math.sqrt(1 - flat);
      const floor = spheres[k + 5] as number;
      if (floor >= half) continue;
      const cy = spheres[k + 1] as number;
      const vr = spheres[k + 4] as number;
      // Cells whose middle is strictly inside: floor < (y + 0.5 - cy) / vr < half.
      const lo = Math.max(this.lowest, Math.floor(cy + vr * Math.max(-half, floor) - 0.5) + 1);
      const hi = Math.min(this.highest, Math.ceil(cy + vr * half - 0.5) - 1);
      if (lo <= hi) out.push(lo, hi);
    }
    if (out.length > 2) merge(out);
    return out.length;
  }
}

/** Sorts `[lo, hi]` pairs by `lo` and merges those that touch or overlap, in place. */
function merge(pairs: number[]): void {
  const list: [number, number][] = [];
  for (let i = 0; i < pairs.length; i += 2) list.push([pairs[i] as number, pairs[i + 1] as number]);
  list.sort((a, b) => a[0] - b[0]);
  pairs.length = 0;
  for (const [lo, hi] of list) {
    const last = pairs.length - 1;
    if (last > 0 && lo <= (pairs[last] as number) + 1) {
      pairs[last] = Math.max(pairs[last] as number, hi);
    } else pairs.push(lo, hi);
  }
}

/** Whether `y` is inside one of the spans `column` wrote. */
export function inSpans(spans: readonly number[], count: number, y: number): boolean {
  for (let i = 0; i < count; i += 2) {
    if (y < (spans[i] as number)) return false;
    if (y <= (spans[i + 1] as number)) return true;
  }
  return false;
}

const carvableKept = new Map<BlockState, boolean>();

/** Whether a carver replaces this block: solid, so not air, a fluid or bedrock (S26). */
export function carvable(state: BlockState): boolean {
  let known = carvableKept.get(state);
  if (known === undefined) {
    const name = state.getName().toString();
    known =
      !state.isFluid() &&
      name !== 'minecraft:air' &&
      name !== 'minecraft:cave_air' &&
      name !== 'minecraft:void_air' &&
      name !== 'minecraft:bedrock' &&
      !(state.getProperties().waterlogged === 'true');
    if (carvableKept.size > 4096) carvableKept.clear();
    carvableKept.set(state, known);
  }
  return known;
}

const stages = new WeakMap<EngineWorld, CarveStage | null>();

/** The world's carvers stage, kept with the world; none for a world without noise. */
export function carveStageOf(world: EngineWorld): CarveStage | undefined {
  let stage = stages.get(world);
  if (stage === undefined) {
    stage = world.noise ? new CarveStage(world, world.noise) : null;
    stages.set(world, stage);
  }
  return stage ?? undefined;
}

/** The notes of a carving request: the label, and the notes of the chunks it carved. */
export function carvingNotes(cuts: Iterable<ChunkCut>): Unsupported[] {
  const notes = new Map<string, Unsupported>([['label', CARVED_ABOUT_RIGHT]]);
  for (const cut of cuts) {
    for (const note of cut.notes) notes.set(`${note.kind}|${note.type}|${note.where}`, note);
  }
  return [...notes.values()];
}
