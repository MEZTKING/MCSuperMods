/**
 * Test helper: plays `fixtures/worldgen-parity/expectations.json` (format 1, measured on the real
 * game by B579's `WorldgenParityTest`) through the engine and scores it at ADR 0119 D13's measures.
 * The fixture's files are MSM's own (`<target>/lowered/data/`), so no jar is read: every world is
 * played with `vanilla: null`.
 *
 * Measures, per dimension and over its three seeds:
 * - biome cells: the stored biome of each quart cell against the engine's biome source;
 * - cells of the same class (solid, water, lava, air) over every block of the 100 columns;
 * - surface height: the highest solid block, exact and within one block;
 * - top four: where the heights are equal, the four blocks from the top solid one down (block names,
 *   properties left out) are the same.
 */

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import type { TerrainTargetFacts, TerrainWorld, Unsupported, WorldgenFileMap } from '../src/api';
import { buildColumns, createTerrainWorld, sampleBiomes } from '../src/api';
import { carvedCells } from '../src/columns';
import type { EngineWorld } from '../src/world';

export const FIXTURE = join(import.meta.dirname, '..', '..', '..', 'fixtures', 'worldgen-parity');
const TARGETS = join(import.meta.dirname, '..', '..', 'targets');

/** One dimension of one target in `expectations.json`. */
interface DimensionExpectations {
  readonly minY: number;
  readonly height: number;
  readonly columns: readonly (readonly [number, number])[];
  readonly biomeCells: readonly (readonly [number, number, number])[];
  readonly blocks: readonly string[];
  readonly biomes: readonly string[];
  readonly seeds: Readonly<
    Record<string, { readonly biomes: readonly number[]; readonly columns: readonly number[][] }>
  >;
}

interface Expectations {
  readonly format: number;
  readonly seeds: readonly string[];
  readonly targets: Readonly<
    Record<
      string,
      {
        readonly dimensions: Readonly<Record<string, DimensionExpectations>>;
        readonly carved?: CarvedExpectations;
      }
    >
  >;
}

/**
 * A target's carved cells (B1041): the `worldgen_vanilla` test dimensions (vanilla's noise
 * settings and biomes, so its carvers) at the long-run seeds, against a twin without carvers.
 */
export interface CarvedExpectations {
  readonly seeds: readonly string[];
  readonly chunks: readonly (readonly [number, number])[];
  readonly uncarved: string;
  readonly dimensions: Readonly<
    Record<
      string,
      {
        readonly minY: number;
        readonly height: number;
        readonly seeds: Readonly<
          Record<
            string,
            { readonly counts: readonly number[]; readonly runs?: readonly (readonly number[])[] }
          >
        >;
      }
    >
  >;
}

/** The folders of a data pack the engine reads, by key (as the jar cache's `WorldgenFileMap`). */
const FOLDERS = [
  'worldgen/noise_settings',
  'worldgen/density_function',
  'worldgen/noise',
  'worldgen/material_rule',
  'worldgen/material_condition',
  'worldgen/biome',
  'worldgen/world_preset',
  'worldgen/multi_noise_biome_source_parameter_list',
  'worldgen/flat_level_generator_preset',
  'dimension_type',
  'dimension',
  'tags/worldgen/biome',
];

export function readExpectations(): Expectations {
  return JSON.parse(readFileSync(join(FIXTURE, 'expectations.json'), 'utf8')) as Expectations;
}

function walk(dir: string, out: string[]): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, out);
    else if (name.endsWith('.json')) out.push(path);
  }
  return out;
}

/** A target's lowered data pack as the engine's file map. */
export function loweredFiles(target: string): WorldgenFileMap {
  const root = join(FIXTURE, target, 'lowered', 'data');
  const out: Record<string, Record<string, unknown>> = {};
  for (const path of walk(root, [])) {
    const parts = relative(root, path).split(sep);
    const ns = parts[0] as string;
    const rest = parts
      .slice(1)
      .join('/')
      .replace(/\.json$/, '');
    const folder = FOLDERS.filter((f) => rest.startsWith(`${f}/`)).sort(
      (a, b) => b.length - a.length,
    )[0];
    if (!folder) continue;
    const files = out[folder] ?? {};
    out[folder] = files;
    files[`${ns}:${rest.slice(folder.length + 1)}`] = JSON.parse(readFileSync(path, 'utf8'));
  }
  return out;
}

/**
 * The target's `worldgen.terrainPreview.approximate` fact, read from its source in
 * `packages/targets` (the engine's tests do not depend on the targets package).
 */
export function targetFacts(target: string): TerrainTargetFacts {
  const source = readFileSync(join(TARGETS, target, 'src', 'target.ts'), 'utf8');
  const match = /terrainPreview:\s*\{[^}]*?approximate:\s*\[([^\]]*)\]/s.exec(source);
  const approximate = [...(match?.[1] ?? '').matchAll(/'([a-z_]+)'/g)].map((m) => m[1]) as (
    | 'biome_layout'
    | 'end'
  )[];
  return { dataFolders: [], approximate };
}

/** A dimension's scores (counts, so dimensions can be summed). */
export interface Score {
  biomeCells: number;
  biomeMatch: number;
  cells: number;
  cellMatch: number;
  columns: number;
  heightExact: number;
  heightNear: number;
  top4Columns: number;
  top4Match: number;
  /** A few top-four misses, for the report. */
  samples: string[];
  /** What the worlds of the dimension report (once each). */
  unsupported: Unsupported[];
}

export function emptyScore(): Score {
  return {
    biomeCells: 0,
    biomeMatch: 0,
    cells: 0,
    cellMatch: 0,
    columns: 0,
    heightExact: 0,
    heightNear: 0,
    top4Columns: 0,
    top4Match: 0,
    samples: [],
    unsupported: [],
  };
}

const rate = (n: number, d: number) => (d === 0 ? 1 : n / d);

export function rates(s: Score) {
  return {
    biomes: rate(s.biomeMatch, s.biomeCells),
    cells: rate(s.cellMatch, s.cells),
    heightExact: rate(s.heightExact, s.columns),
    heightNear: rate(s.heightNear, s.columns),
    top4: rate(s.top4Match, s.top4Columns),
  };
}

function nameOf(state: string): string {
  const i = state.indexOf('[');
  return i < 0 ? state : state.slice(0, i);
}

/** S (solid), W (water), L (lava) or A (air). */
function classOf(state: string): 'S' | 'W' | 'L' | 'A' {
  const name = nameOf(state);
  if (name === 'minecraft:air' || name === 'minecraft:cave_air' || name === 'minecraft:void_air') {
    return 'A';
  }
  if (name === 'minecraft:water') return 'W';
  if (name === 'minecraft:lava') return 'L';
  return 'S';
}

function expand(runs: readonly number[], palette: readonly string[]): string[] {
  const out: string[] = [];
  for (let i = 0; i + 1 < runs.length; i += 2) {
    const state = palette[runs[i] as number] ?? 'minecraft:air';
    for (let n = runs[i + 1] as number; n > 0; n -= 1) out.push(state);
  }
  return out;
}

/** Plays one dimension of one target through the engine. */
export function scoreDimension(
  files: WorldgenFileMap,
  facts: TerrainTargetFacts,
  id: string,
  dim: DimensionExpectations,
): Score {
  const score = emptyScore();
  const unsupported = new Map<string, Unsupported>();
  for (const [seedText, measured] of Object.entries(dim.seeds)) {
    const world = createTerrainWorld({
      files: { vanilla: null, project: files },
      source: { dimension: id },
      seed: BigInt(seedText),
      facts,
    });
    for (const u of world.unsupported()) unsupported.set(`${u.kind}|${u.type}|${u.where}`, u);
    dim.biomeCells.forEach(([qx, qy, qz], i) => {
      const grid = sampleBiomes(world, {
        x0: qx * 4,
        z0: qz * 4,
        width: 4,
        depth: 4,
        step: 4,
        y: qy * 4,
      });
      const engine = grid.palette[grid.cells[0] as number];
      const game = dim.biomes[measured.biomes[i] as number];
      score.biomeCells += 1;
      if (engine === game) score.biomeMatch += 1;
    });
    // The columns lie in four chunks; one window per chunk over the whole height.
    const byChunk = new Map<string, number[]>();
    dim.columns.forEach(([x, z], i) => {
      const key = `${x >> 4},${z >> 4}`;
      const list = byChunk.get(key) ?? [];
      list.push(i);
      byChunk.set(key, list);
    });
    for (const indexes of byChunk.values()) {
      const xs = indexes.map((i) => (dim.columns[i] as readonly number[])[0] as number);
      const zs = indexes.map((i) => (dim.columns[i] as readonly number[])[1] as number);
      const x0 = Math.min(...xs);
      const z0 = Math.min(...zs);
      const sizeX = Math.max(...xs) - x0 + 1;
      const sizeZ = Math.max(...zs) - z0 + 1;
      const window = { x0, z0, y0: dim.minY, sizeX, sizeY: dim.height, sizeZ };
      const built = buildColumns(world, window, 'surface');
      for (const i of indexes) {
        const [x, z] = dim.columns[i] as readonly [number, number];
        const game = expand(measured.columns[i] as number[], dim.blocks);
        const engine: string[] = [];
        for (let y = 0; y < dim.height; y += 1) {
          const b = built.blocks[(y * sizeZ + (z - z0)) * sizeX + (x - x0)] as number;
          engine.push(built.palette[b] ?? 'minecraft:air');
        }
        let topGame = -1;
        let topEngine = -1;
        for (let y = dim.height - 1; y >= 0; y -= 1) {
          const g = classOf(game[y] ?? 'minecraft:air');
          const e = classOf(engine[y] as string);
          score.cells += 1;
          if (g === e) score.cellMatch += 1;
          if (topGame < 0 && g === 'S') topGame = y;
          if (topEngine < 0 && e === 'S') topEngine = y;
        }
        score.columns += 1;
        if (topGame === topEngine) score.heightExact += 1;
        if (Math.abs(topGame - topEngine) <= 1) score.heightNear += 1;
        if (topGame === topEngine && topGame >= 3) {
          score.top4Columns += 1;
          const g4: string[] = [];
          const e4: string[] = [];
          for (let y = topGame; y > topGame - 4; y -= 1) {
            g4.push(nameOf(game[y] ?? 'minecraft:air').replace('minecraft:', ''));
            e4.push(nameOf(engine[y] as string).replace('minecraft:', ''));
          }
          if (g4.join() === e4.join()) score.top4Match += 1;
          else if (score.samples.length < 6) {
            score.samples.push(
              `seed ${seedText} (${x}, ${topGame + dim.minY}, ${z}): game ${g4.join(' ')} | engine ${e4.join(' ')}`,
            );
          }
        }
      }
    }
  }
  score.unsupported = [...unsupported.values()];
  return score;
}

/** Percent with one decimal, for the report. */
export function pct(r: number): string {
  return `${(r * 100).toFixed(2)} %`;
}

// --- carved cells (B1041; ADR 0139 D19 and D26) -------------------------------------------------

/**
 * The carvers' gate of ADR 0139 D19 as amended (B1030 S25): the per-chunk carved share's mean
 * within 25 % and its 90th percentile within 40 % of the game's, the fill agreement of the cells
 * both carve at 85 % or more; the cell match reported, not gated.
 */
export const CARVED_GATE = { mean: 0.25, p90: 0.4, fill: 0.85 } as const;

/**
 * The band the engine's long-run carved share must keep to the game's: the engine's mean over
 * every long-run seed against the game's, between 0.85 and 1.18 times (B1046, tightened from
 * B1036's 0.75 to 1.33 once the carvers were fitted on the long-run seeds). A source outside it is
 * held at its reading with a reason and reported for a recalibration brief, never fixed here (the
 * engine is not this fixture's to change).
 */
export const LONG_RUN_BAND = { low: 0.85, high: 1.18 } as const;

/** One chunk the game measured: its carved count and, for a few, its carved cells as runs. */
export interface CarvedReading {
  readonly cx: number;
  readonly cz: number;
  readonly count: number;
  /** Runs of (column = local x * 16 + local z, lowest y, length, class taken: 1 water, 2 lava, 3 air). */
  readonly runs?: readonly number[];
}

export interface CarvedScore {
  readonly chunks: number;
  readonly game: { readonly mean: number; readonly p90: number };
  readonly engine: { readonly mean: number; readonly p90: number };
  /** Cells carved in both over cells carved in either (of the chunks with runs). */
  readonly cellMatch: number;
  /** Of the cells both carve, those that took the same class. */
  readonly fillAgreement: number;
  readonly shared: number;
}

/** The class a block takes in the game's runs (1 water, 2 lava, 3 air; 0 solid). */
export function carvedClassOf(name: string): number {
  const c = classOf(name);
  return c === 'W' ? 1 : c === 'L' ? 2 : c === 'A' ? 3 : 0;
}

/** A sorted list's value at the spike's quantile reading (`round(p * (n - 1))`). */
export function quantileAt(values: readonly number[], p: number): number {
  const v = [...values].sort((a, b) => a - b);
  return v[Math.min(v.length - 1, Math.round(p * (v.length - 1)))] ?? 0;
}

/**
 * The engine's carved cells of one chunk, keyed `column * height + (y - minY)`, to the class each
 * takes (`carvedCells`, the views' own carving path).
 */
export function engineCarved(
  world: TerrainWorld,
  cx: number,
  cz: number,
  minY: number,
  height: number,
): Map<number, number> {
  const out = new Map<number, number>();
  carvedCells(world as EngineWorld, cx, cz, (x, y, z, _before, after) => {
    const column = (x - cx * 16) * 16 + (z - cz * 16);
    out.set(column * height + (y - minY), carvedClassOf(after.getName().toString()));
  });
  return out;
}

/** The game's carved cells of one chunk from its runs, keyed as `engineCarved`'s. */
export function gameCarved(
  runs: readonly number[],
  minY: number,
  height: number,
): Map<number, number> {
  const out = new Map<number, number>();
  for (let i = 0; i + 3 < runs.length; i += 4) {
    const column = runs[i] as number;
    const y0 = runs[i + 1] as number;
    const length = runs[i + 2] as number;
    const to = runs[i + 3] as number;
    for (let k = 0; k < length; k += 1) out.set(column * height + (y0 - minY) + k, to);
  }
  return out;
}

/**
 * Plays the game's carved readings through the engine's carvers: `worlds` gives the engine world
 * of a seed; every chunk is a share of `256 * height` cells.
 */
export function scoreCarved(
  worlds: (seed: string) => TerrainWorld,
  readings: Readonly<Record<string, readonly CarvedReading[]>>,
  minY: number,
  height: number,
): CarvedScore {
  const gameShares: number[] = [];
  const engineShares: number[] = [];
  let both = 0;
  let either = 0;
  let same = 0;
  const total = 256 * height;
  for (const [seed, chunks] of Object.entries(readings)) {
    const world = worlds(seed);
    for (const chunk of chunks) {
      const engine = engineCarved(world, chunk.cx, chunk.cz, minY, height);
      gameShares.push(chunk.count / total);
      engineShares.push(engine.size / total);
      if (chunk.runs === undefined) continue;
      const game = gameCarved(chunk.runs, minY, height);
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
    game: { mean: mean(gameShares), p90: quantileAt(gameShares, 0.9) },
    engine: { mean: mean(engineShares), p90: quantileAt(engineShares, 0.9) },
    cellMatch: either ? both / either : 1,
    fillAgreement: both ? same / both : 1,
    shared: both,
  };
}

/** How far the engine's value is from the game's (a fraction; the engine's own value at 0). */
export const carvedOff = (engine: number, game: number) =>
  game === 0 ? engine : engine / game - 1;

/** The gate's misses of a score, in words (none when it meets D19's gate). */
export function carvedMisses(s: CarvedScore): string[] {
  if (s.game.mean === 0) return s.engine.mean === 0 ? [] : ['the game carves nothing here'];
  const out: string[] = [];
  if (Math.abs(carvedOff(s.engine.mean, s.game.mean)) > CARVED_GATE.mean) out.push('mean share');
  if (Math.abs(carvedOff(s.engine.p90, s.game.p90)) > CARVED_GATE.p90) out.push('90th percentile');
  if (s.fillAgreement < CARVED_GATE.fill) out.push('fill agreement');
  return out;
}

/** One score's line for the report. */
export function carvedLine(s: CarvedScore): string {
  const p = (x: number, d = 3) => `${(x * 100).toFixed(d)} %`;
  return [
    `share mean ${p(s.game.mean)} game, ${p(s.engine.mean)} engine (${p(carvedOff(s.engine.mean, s.game.mean), 1)})`,
    `p90 ${p(s.game.p90)} game, ${p(s.engine.p90)} engine (${p(carvedOff(s.engine.p90, s.game.p90), 1)})`,
    `fill ${p(s.fillAgreement, 1)} of ${s.shared}`,
    `cell match ${p(s.cellMatch, 2)}`,
    `${s.chunks} chunks`,
  ].join('; ');
}

/** The `worldgen_vanilla` test dimensions (`vanilla/data/`) as the engine's project files. */
export function vanillaTestDimensions(): WorldgenFileMap {
  const root = join(FIXTURE, 'vanilla', 'data');
  const dimension: Record<string, unknown> = {};
  for (const ns of readdirSync(root)) {
    const dir = join(root, ns, 'dimension');
    if (!existsSync(dir)) continue;
    for (const name of readdirSync(dir)) {
      if (!name.endsWith('.json')) continue;
      dimension[`${ns}:${name.slice(0, -5)}`] = JSON.parse(readFileSync(join(dir, name), 'utf8'));
    }
  }
  return { dimension };
}

/**
 * The game's carved readings of one dimension in `scoreCarved`'s shape: the base seeds (with the
 * centre chunks' runs), or every long-run seed (counts only).
 */
export function carvedReadingsOf(
  carved: CarvedExpectations,
  id: string,
  seeds: readonly string[],
): Record<string, CarvedReading[]> {
  const dim = carved.dimensions[id];
  const out: Record<string, CarvedReading[]> = {};
  for (const seed of seeds) {
    const s = dim?.seeds[seed];
    if (s === undefined) continue;
    out[seed] = carved.chunks.map(([cx, cz], c) => ({
      cx,
      cz,
      count: s.counts[c] as number,
      ...(s.runs !== undefined && c % 9 === 0 ? { runs: s.runs[c / 9] as readonly number[] } : {}),
    }));
  }
  return out;
}
