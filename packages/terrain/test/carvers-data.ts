/**
 * Test helper: B1030's carved cells (`docs/reference/spikes/b1030/results/<target>/carvers-*.json`,
 * S24, measured on the real game by the spike's GameTest against a twin level without carvers)
 * played through the engine's carvers stage, and scored at ADR 0139 D19's measures as amended:
 *
 * - the per-chunk carved share (carved cells over the chunk's cells), pooled over the three seeds
 *   and 36 chunks of each (four clusters of 3 by 3 chunks): its mean and 90th percentile (the
 *   spike's `score.ts` reading: the sorted shares at `round(0.9 * (n - 1))`);
 * - over the 18 chunks a seed whose cells the spike kept: the cell match (cells carved in both
 *   over cells carved in either) and the fill agreement of the cells both carve (air, water,
 *   lava).
 *
 * Sources: the five carver designs of the spike (`fixtures/carvers/<target>.json`, as the worldgen
 * plugin lowered them that day, namespace `b1030ow`), `fixtures/worldgen-parity`'s vanilla
 * dimensions and Minecraft's Nether; vanilla files come from the Loom cache's client jar of the
 * target's version (`vanilla-jar.ts`, read at test time, never kept). No version is named here.
 */

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import type { TerrainSource, WorldgenFileMap } from '../src/api';
import { createTerrainWorld } from '../src/api';
import { carvedCells } from '../src/columns';
import { RESOLVED_BIOME_LISTS_FOLDER } from '../src/presets';
import type { EngineWorld } from '../src/world';
import { loomJars, readJarWorldgen } from './vanilla-jar';

const ROOT = join(import.meta.dirname, '..', '..', '..');
export const RESULTS = join(ROOT, 'docs', 'reference', 'spikes', 'b1030', 'results');
const DESIGNS = join(import.meta.dirname, 'fixtures', 'carvers');
const VANILLA_DIMENSIONS = join(ROOT, 'fixtures', 'worldgen-parity', 'vanilla', 'data');

/** Classes as the spike wrote them. */
export const SOLID = 0;
export const WATER = 1;
export const LAVA = 2;
export const AIR = 3;

/** One source of the datasets. */
export interface CarverSource {
  readonly target: string;
  readonly file: string;
  /** The spike's name (`p:<preset>#<dimension>` or `d:<dimension>`). */
  readonly source: string;
  readonly seeds: Readonly<
    Record<
      string,
      {
        readonly minY: number;
        readonly height: number;
        readonly chunks: Readonly<Record<string, { changed: number; runs?: number[] }>>;
      }
    >
  >;
}

/** The targets the datasets were measured on (their folder names). */
export function datasetTargets(): string[] {
  return readdirSync(RESULTS)
    .filter((name) => statSync(join(RESULTS, name)).isDirectory())
    .sort();
}

/** Every carvers dataset of a target, by file name. */
export function readSources(target: string): CarverSource[] {
  const dir = join(RESULTS, target);
  return readdirSync(dir)
    .filter((name) => name.startsWith('carvers-') && name.endsWith('.json'))
    .sort()
    .map((file) => {
      const json = JSON.parse(readFileSync(join(dir, file), 'utf8')) as Omit<
        CarverSource,
        'file' | 'target'
      >;
      return { target, file, source: json.source, seeds: json.seeds };
    });
}

/** The Loom jar of a target's version, if the cache has one. */
export function jarOf(target: string): string | undefined {
  const version = target.replace(/^mc-/, '');
  return loomJars().find((j) => j.version === version || j.version.startsWith(`${version}-`))?.path;
}

function walk(dir: string, out: string[]): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, out);
    else if (name.endsWith('.json')) out.push(path);
  }
  return out;
}

/** `fixtures/worldgen-parity`'s vanilla dimensions (files that name vanilla's by id). */
function vanillaDimensions(): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const path of walk(VANILLA_DIMENSIONS, [])) {
    const parts = relative(VANILLA_DIMENSIONS, path).split(sep);
    const id = `${parts[0]}:${parts
      .slice(2)
      .join('/')
      .replace(/\.json$/, '')}`;
    out[id] = JSON.parse(readFileSync(path, 'utf8'));
  }
  return out;
}

/** The spike's carver designs for a target, as the engine's file map. */
function designFiles(target: string): WorldgenFileMap {
  const json = JSON.parse(readFileSync(join(DESIGNS, `${target}.json`), 'utf8')) as {
    files: WorldgenFileMap;
  };
  return json.files;
}

/**
 * Minecraft's Nether names the preset `minecraft:nether`, whose biome list the runtime writes
 * after one Play (`presets.ts`). The test lays a list of one point, `nether_wastes` everywhere:
 * every Nether biome carves with the same list (checked by `netherCarverLists`), so the source
 * chunks' carvers are the game's; the Nether's terrain does not read its biomes.
 */
const NETHER_LIST = {
  biomes: ['minecraft:nether_wastes'],
  points: [
    [
      0, -10000, 10000, -10000, 10000, -10000, 10000, -10000, 10000, -10000, 10000, -10000, 10000,
      0,
    ],
  ],
};

/** The carver lists of every jar biome that carves with `minecraft:nether_cave`. */
export function netherCarverLists(target: string): unknown[] {
  const jar = jarOf(target);
  if (!jar) return [];
  const biomes = readJarWorldgen(jar)['worldgen/biome'] ?? {};
  return Object.values(biomes)
    .map((b) => (b as { carvers?: unknown }).carvers)
    .filter((c) => JSON.stringify(c).includes('minecraft:nether_cave'));
}

/** The world input of a source at a seed (undefined without the target's jar). */
export function sourceWorld(source: CarverSource, seed: string): EngineWorld | undefined {
  const jar = jarOf(source.target);
  if (!jar) return undefined;
  const vanilla = readJarWorldgen(jar);
  let project: WorldgenFileMap = {};
  let at: TerrainSource;
  let lists: Record<string, unknown> = {};
  const match = /^p:([^#]+)#(.+)$/.exec(source.source);
  if (match) {
    const [, preset, dimension] = match as unknown as [string, string, string];
    if (preset.startsWith('b1030ow:')) {
      project = designFiles(source.target);
      at = { preset, dimension };
    } else {
      // `b1030:n_vanilla` is Minecraft's Nether by id: the normal world type's Nether.
      at = { preset: 'minecraft:normal', dimension };
      lists = { 'minecraft:nether': NETHER_LIST };
    }
  } else {
    project = { dimension: vanillaDimensions() };
    at = { dimension: source.source.replace(/^d:/, '') };
  }
  return createTerrainWorld({
    files: { vanilla: { ...vanilla, [RESOLVED_BIOME_LISTS_FOLDER]: lists }, project },
    source: at,
    seed: BigInt(seed),
    facts: { dataFolders: [], approximate: [] },
  }) as EngineWorld;
}

/** The class of a block as the spike's datasets write it. */
export function classOf(name: string): number {
  if (name.startsWith('minecraft:water')) return WATER;
  if (name.startsWith('minecraft:lava')) return LAVA;
  if (name.endsWith('air')) return AIR;
  return SOLID;
}

/**
 * Engine carved cells of one chunk: key `column * height + (y - minY)` (the level's range, as
 * the dataset writes it; the Nether's noise is half its level's height) to the class it takes.
 */
export function engineChunk(
  world: EngineWorld,
  cx: number,
  cz: number,
  minY: number,
  height: number,
): Map<number, number> {
  const out = new Map<number, number>();
  carvedCells(world, cx, cz, (x, y, z, _before, after) => {
    const column = (x - cx * 16) * 16 + (z - cz * 16);
    out.set(column * height + (y - minY), classOf(after.getName().toString()));
  });
  return out;
}

/** The game's carved cells of one chunk from its runs, keyed as `engineChunk`'s. */
export function gameChunk(
  runs: readonly number[],
  minY: number,
  height: number,
): Map<number, number> {
  const out = new Map<number, number>();
  for (let i = 0; i + 4 < runs.length; i += 5) {
    const column = runs[i] as number;
    const y0 = runs[i + 1] as number;
    const length = runs[i + 2] as number;
    const to = runs[i + 4] as number;
    for (let k = 0; k < length; k += 1) out.set(column * height + (y0 - minY) + k, to);
  }
  return out;
}

/** A sorted list's value at the spike's quantile reading. */
export function quantile(values: readonly number[], p: number): number {
  const v = [...values].sort((a, b) => a - b);
  return v[Math.min(v.length - 1, Math.round(p * (v.length - 1)))] ?? 0;
}

export interface SourceScore {
  readonly chunks: number;
  readonly game: { readonly mean: number; readonly p90: number };
  readonly engine: { readonly mean: number; readonly p90: number };
  readonly cellMatch: number;
  readonly fillAgreement: number;
  readonly shared: number;
  readonly ms: number;
}

/** Plays one source through the engine at every seed and chunk of its dataset. */
export function scoreSource(source: CarverSource): SourceScore | undefined {
  const gameShares: number[] = [];
  const engineShares: number[] = [];
  let both = 0;
  let either = 0;
  let same = 0;
  const t0 = performance.now();
  for (const [seed, one] of Object.entries(source.seeds)) {
    const world = sourceWorld(source, seed);
    if (!world) return undefined;
    const total = 256 * one.height;
    for (const [key, chunk] of Object.entries(one.chunks)) {
      const [cx, cz] = key.split(',').map(Number) as [number, number];
      const engine = engineChunk(world, cx, cz, one.minY, one.height);
      gameShares.push(chunk.changed / total);
      engineShares.push(engine.size / total);
      if (!chunk.runs) continue;
      const game = gameChunk(chunk.runs, one.minY, one.height);
      let shared = 0;
      for (const [cell, to] of engine) {
        const g = game.get(cell);
        if (g === undefined) continue;
        shared += 1;
        if (g === to) same += 1;
      }
      both += shared;
      either += game.size + engine.size - shared;
    }
  }
  const mean = (v: readonly number[]) => v.reduce((a, b) => a + b, 0) / Math.max(1, v.length);
  return {
    chunks: gameShares.length,
    game: { mean: mean(gameShares), p90: quantile(gameShares, 0.9) },
    engine: { mean: mean(engineShares), p90: quantile(engineShares, 0.9) },
    cellMatch: either ? both / either : 1,
    fillAgreement: both ? same / both : 1,
    shared: both,
    ms: performance.now() - t0,
  };
}
