/**
 * The World designer parity test (ADR 0139 D13; plan brief B928): `fixtures/world-designer-parity`,
 * the designs lowered by the worldgen plugin and measured on the real game by `engine-mod/parity`'s
 * `WorldDesignerParityTest` (each target's `expectations.json`), read here twice:
 *
 * 1. **Directions** (the game alone): each control moves its measure (B920 S1, the spike's
 *    `analyse.py`) the way it promises, on both targets. The two ends of a control share an
 *    element id (a design's noise ids are fixed, ADR 0139 D2), so they sit in the fixture's two
 *    groups `a` and `b`; a control at one end is compared with its own twin, never with another
 *    pair's Blank.
 * 2. **Floors** (the game against `@msm/terrain`, ADR 0119 D13's measures): biome cells 99.5 %,
 *    cells of the same class 99 %, surface height exact 95 % and within one 98 %, the top four
 *    blocks 95 % where the heights match. Biome cells are gated on the default target and
 *    reported on the other (B920 S10: the same design stores slightly different biomes on the
 *    newer version), with each design's rate there recorded in that target's `expectations.json`
 *    under `reported` (rewritten with
 *    `UPDATE_DESIGN_PARITY=1`; the GameTest keeps the key when it rewrites its groups). Heights and
 *    the top four are gated on both targets. A design whose files name vanilla files (aquifer
 *    noises, vein rules, the bedrock floor, Minecraft's land) needs the Loom cache's client jar of
 *    the target's version (`vanilla-jar.ts`, read at test time, never kept): without it that
 *    design's floors are skipped, as in the engine-mod CI job they run with it.
 *
 * Also: no design's files carry a cell cache (ADR 0139 D2, option (a) since B936: B928 measured
 * on the game that the target's cache changes Blank's land, heights exact in 82.06 % of columns),
 * so group `a`'s Blank and its twin in group `b` lower the same; and How flat are the lowlands'
 * change of `landRelief` (ADR 0139 D4: under 10 % it is dropped).
 *
 * Part 2 (B1041; ADR 0139 D16, D17, D19, D24, D26): the Nether and End designs, read in their own
 * dimension (`designs.json`'s `dimension`): each MCSuperMods Nether control's direction, the Nether
 * mixes' shares, a roof above 256 in its own type; every End's middle `the_end`, its pillars and
 * crystals, and How much outer island land's direction. The Nether's floors are D13's (biome cells
 * gated on the default target); the End's are reported (WL16, L17), its outer biomes apart. How tall
 * are the mountains (60 to 290) and How jagged (0 to 16) are read on B920's grid of 100 chunks (S28)
 * and must move by 10 % or more. Carved cells (`carve` on, the views' own carving path) are scored
 * for every terrain and Nether design at D19's gate (`parity-fixture.ts`): the mean within 25 %, the
 * 90th percentile within 40 %, the fill agreement 85 %, the cell match reported; Blank and caves
 * many also at ten seeds, their long-run ratio between 0.75 and 1.33 (B1036's note). Misses are held
 * in `CARVED_HELD` and `LONG_RUN_HELD` and reported. With `DESIGN_PARITY=1` the designs of
 * `BELOW_FLOOR` are also scored with the engine's carvers against the game's carved columns.
 */

import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { TerrainTargetFacts, TerrainWorld, Unsupported, WorldgenFileMap } from '../src/api';
import { buildColumns, createTerrainWorld, sampleBiomes, sampleHeights } from '../src/api';
import { forgetRegistries } from '../src/registries';
import {
  type CarvedReading,
  type CarvedScore,
  carvedLine,
  carvedMisses,
  carvedOff,
  LONG_RUN_BAND,
  scoreCarved,
} from './parity-fixture';
import { loomJars, readJarWorldgen } from './vanilla-jar';

const FIXTURE = join(import.meta.dirname, '..', '..', '..', 'fixtures', 'world-designer-parity');
const TARGET_SOURCES = join(import.meta.dirname, '..', '..', 'targets');
const FLOORS = { biomes: 0.995, cells: 0.99, heightExact: 0.95, heightNear: 0.98, top4: 0.95 };

/**
 * The rates below D13's floors, by group and design (the same on both targets), each held at
 * what B928 measured (2026-12-06, rounded down to four places) so that a change for the worse
 * still fails; reported to the orchestrator, not fixed here (product code). The cells and heights
 * are scored against the game's base column (before the carvers, which the engine does not draw:
 * reserve B593), so what is left is:
 * - `heightExact`, `heightNear`: the engine's aquifers within a few blocks of the sea level at a
 *   shore (an aquifer barrier or a local fluid level the game keeps solid or dry where the engine
 *   fills water, or the reverse); a design with Underground water None meets every floor;
 * - `top4`: the surface rule's biome near a biome border (sand of a beach against grass and dirt
 *   of the land beside it; ADR 0119's limit WL18).
 * Like Minecraft's biomes (the `minecraft:overworld` multi-noise preset, which no data file holds)
 * are not drawn without the runtime's biome lists (WS9), so its biome cells are not gated.
 */
const BELOW_FLOOR: Readonly<
  Record<
    string,
    Partial<Record<'biomes' | 'cells' | 'heightExact' | 'heightNear' | 'top4', number>>
  >
> = {
  'a wdp:world': { heightExact: 0.9375, heightNear: 0.9583 },
  'b wdp:world': { heightExact: 0.9375, heightNear: 0.9583 },
  'b wdp:land': { top4: 0.9273 },
  'a wdp:mountains': { heightNear: 0.9635 },
  'b wdp:mountains': { heightNear: 0.9635 },
  'a wdp:caves': { top4: 0.9424 },
  'b wdp:caves': { top4: 0.9417 },
  'a wdp:aquifers': { heightExact: 0.9427, heightNear: 0.9531, top4: 0.9186 },
  'a wdp:lowlands': { heightExact: 0.9479, heightNear: 0.9739, top4: 0.9294 },
  // Minecraft's Nether land with a mix of my own over vanilla's Nether climate (B1041): biome
  // cells on the default target (gated there) at 97.50 %; every MCSuperMods Nether meets 99.5 %.
  'a wdp:nether_mix': { biomes: 0.975 },
};
/**
 * The terrain designs whose game readings in `expectations.json` were taken by B928 with the
 * target's cell cache in their files (every MCSuperMods land design sampled for terrain but
 * group `b`'s Blank, which had it taken out). B936 took the cache out of every design, so the
 * engine now draws them without it while the readings still have it: their cells, heights and
 * top four are not scored against those readings (biome cells are, which the cache never moved)
 * until the GameTest re-measures them (`-PupdateWorldDesignerParity` on both targets). The test
 * below notices the re-measure (Blank's readings in groups `a` and `b` become the same) and then
 * fails until this list is emptied and `BELOW_FLOOR` reviewed.
 */
const READ_WITH_CACHE: ReadonlySet<string> = new Set<string>([]);

/**
 * The designs whose carved cells miss D19's gate (B1041), by target and design, each held at what B1041 measured (the
 * mean's and the 90th percentile's distance from the game's, the fill agreement), rounded so that
 * a change for the worse still fails; reported to the orchestrator for a recalibration brief, not
 * fixed here (the engine is product code).
 */
const CARVED_HELD: Readonly<Record<string, { mean: number; p90: number; fill: number }>> = {
  // MCSuperMods Nether with The roof at 96, 256 or 320 (the base is 128): the engine carves 30 to
  // 46 % more than the game over the three seeds.
  'mc-26.3 a wdp:nether_roof': { mean: 0.458, p90: 0.626, fill: 0.85 }, // msm-allow-version
  'mc-26.3 b wdp:nether_roof': { mean: 0.299, p90: 0.4, fill: 0.85 }, // msm-allow-version
  'mc-26.3 b wdp:nether_tall': { mean: 0.351, p90: 0.477, fill: 0.85 }, // msm-allow-version
  'mc-26.4 a wdp:nether_roof': { mean: 0.338, p90: 0.476, fill: 0.85 }, // msm-allow-version
  'mc-26.4 b wdp:nether_roof': { mean: 0.299, p90: 0.4, fill: 0.85 }, // msm-allow-version
  'mc-26.4 b wdp:nether_tall': { mean: 0.351, p90: 0.477, fill: 0.85 }, // msm-allow-version
  // How open 0.25: the game's 90th percentile is 2.80 % on the newer target, 1.88 % on the default.
  'mc-26.4 b wdp:nether_open': { mean: 0.25, p90: 0.413, fill: 0.85 }, // msm-allow-version
};

/**
 * The long-run carved ratios (the engine's mean share over the game's, every long-run seed)
 * outside `LONG_RUN_BAND`, by target and design, each held at what B1041 measured.
 */
const LONG_RUN_HELD: Readonly<Record<string, { low: number; high: number }>> = {
  // Blank: 0 to 15 % over the game on the three seeds, 1.458 times its mean over all ten (as the
  // vanilla test dimensions of fixtures/worldgen-parity, 1.40 to 1.44): a recalibration brief.
  'mc-26.3 a wdp:world': { low: 0.75, high: 1.46 }, // msm-allow-version
  'mc-26.4 a wdp:world': { low: 0.75, high: 1.46 }, // msm-allow-version
};

/** Whether a target's readings predate B936: Blank's surface heights differ between the groups. */
function readCachedBlank(e: Expectations): boolean {
  const a = e.groups.a?.designs['wdp:world'];
  const b = e.groups.b?.designs['wdp:world'];
  if (a === undefined || b === undefined) return false;
  return Object.entries(a.seeds).some(
    ([seed, s]) => JSON.stringify(s.h ?? []) !== JSON.stringify(b.seeds[seed]?.h ?? []),
  );
}

const report = process.env.DESIGN_PARITY === '1';
const update = process.env.UPDATE_DESIGN_PARITY === '1';

// --- the files --------------------------------------------------------------------------------

interface DesignEntry {
  readonly id: string;
  readonly group: 'a' | 'b';
  readonly number: string;
  readonly sample: 'terrain' | 'biomes' | 'ores' | 'nether' | 'end';
  /** The dimension the design is read in (B1041: the Nether and the End besides the overworld). */
  readonly dimension: string;
  /** Base heights on B920's grid of 100 chunks (`hg`, B1030 S28). */
  readonly grid?: boolean;
  /** Carved counts at the long-run seeds (`longRun`, B1036's note). */
  readonly longRun?: boolean;
  readonly about: string;
}

interface SeedMeasures {
  readonly grid: readonly number[];
  readonly tx: readonly number[];
  readonly tz: readonly number[];
  readonly h?: readonly number[];
  readonly top?: readonly number[];
  readonly wet?: readonly number[];
  readonly deep?: readonly number[];
  readonly columns?: readonly (readonly number[])[];
  /** The same columns before the surface rule and the carvers: runs of class and length. */
  readonly base?: readonly (readonly number[])[];
  readonly cave?: {
    readonly air: number;
    readonly water: number;
    readonly lava: number;
    readonly cells: number;
  };
  readonly veins?: number;
  readonly diamond?: number;
  readonly villagePotential?: number;
  readonly villageBiome?: number;
  readonly villageTried?: number;
  readonly villageStarts?: number;
  /** The carved cells of each terrain chunk against a twin without carvers (B1030 S24). */
  readonly carved?: readonly number[];
  /** The centre chunks' carved cells as runs (column, lowest y, length, class taken). */
  readonly carvedRuns?: readonly (readonly number[])[];
  /** Base heights on the layout's `gridChunks`, 16 columns a chunk. */
  readonly hg?: readonly number[];
  /** The Nether's columns (the terrain columns' order): roof top, ceiling, floor, lava sea's top. */
  readonly roof?: readonly number[];
  readonly ceiling?: readonly number[];
  readonly floor?: readonly number[];
  readonly lavaTop?: readonly number[];
  readonly band?: { readonly air: number; readonly lava: number; readonly cells: number };
  readonly solids?: Readonly<Record<string, number>>;
  /** The End: the middle's biomes, its base heights over the middle and the outer islands. */
  readonly middle?: readonly number[];
  readonly midTop?: readonly number[];
  readonly outerTop?: readonly number[];
  readonly fight?: {
    readonly spikes: number;
    readonly spikesWithObsidian: number;
    readonly crystals: number;
  };
}

interface DesignMeasures {
  readonly sample: string;
  readonly minY: number;
  readonly height: number;
  readonly sea: number;
  readonly qy: number;
  readonly biomes: readonly string[];
  readonly biomeInfo: Readonly<Record<string, { kind: string; temperature: number }>>;
  readonly blocks: readonly string[];
  readonly seeds: Readonly<Record<string, SeedMeasures>>;
  /** The carved counts of the terrain chunks at the long-run seeds not in `seeds`. */
  readonly longRun?: Readonly<Record<string, readonly number[]>>;
}

interface Layout {
  readonly terrainGrid: { n: number; step: number };
  readonly biomesGrid: { n: number; step: number };
  readonly transect: { points: number; step: number; start: number };
  readonly terrainChunks: readonly (readonly [number, number])[];
  readonly gridChunks: readonly (readonly [number, number])[];
  readonly longRunSeeds: readonly string[];
  readonly end: {
    readonly middlePoints: number;
    readonly middleStep: number;
    readonly middleRadius: number;
    readonly midStep: number;
    readonly midSpan: number;
    readonly outerStep: number;
    readonly outerSpan: number;
  };
  readonly columnsPerChunk: number;
}

interface Reported {
  readonly about: string;
  readonly biomeCells: Readonly<
    Record<
      string,
      { cells: number; match: number; outer?: { cells: number; match: number } | undefined }
    >
  >;
}

interface Expectations {
  readonly format: number;
  readonly target: string;
  readonly seeds: readonly string[];
  readonly layout: Layout;
  readonly groups: Readonly<Record<string, { designs: Readonly<Record<string, DesignMeasures>> }>>;
  readonly reported?: Reported;
}

const designs = (
  JSON.parse(readFileSync(join(FIXTURE, 'designs.json'), 'utf8')) as { designs: DesignEntry[] }
).designs;

/** The target packages (`packages/targets/mc-*`): the fixture has a folder for each. */
const TARGET_IDS = readdirSync(TARGET_SOURCES)
  .filter((name) => name.startsWith('mc-'))
  .sort();
const TARGETS = TARGET_IDS.filter((t) => existsSync(join(FIXTURE, t, 'expectations.json')));
/** The target whose biome cells are gated (the default; B920 S10). */
const BIOMES_GATED_ON = 'mc-26.3'; // msm-allow-version

function readExpectations(target: string): Expectations {
  return JSON.parse(
    readFileSync(join(FIXTURE, target, 'expectations.json'), 'utf8'),
  ) as Expectations;
}

/** The folders of a data pack the engine reads (as `parity-fixture.ts`). */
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
  'worldgen/carver',
  'tags/worldgen/carver',
];

function walk(dir: string, prefix: string, out: string[]): string[] {
  for (const entry of readdirSafe(dir)) {
    const path = join(dir, entry.name);
    const rel = prefix === '' ? entry.name : `${prefix}/${entry.name}`;
    if (entry.isDirectory()) walk(path, rel, out);
    else if (entry.name.endsWith('.json')) out.push(rel);
  }
  return out;
}

function readdirSafe(dir: string) {
  return existsSync(dir) ? readdirSync(dir, { withFileTypes: true }) : [];
}

/** A group's lowered data pack as the engine's file map. */
function groupFiles(target: string, group: string): WorldgenFileMap {
  const root = join(FIXTURE, target, group, 'lowered', 'data');
  const out: Record<string, Record<string, unknown>> = {};
  for (const rel of walk(root, '', [])) {
    const [ns, ...rest] = rel.split('/');
    const path = rest.join('/').replace(/\.json$/, '');
    const folder = FOLDERS.filter((f) => path.startsWith(`${f}/`)).sort(
      (x, y) => y.length - x.length,
    )[0];
    if (folder === undefined) continue;
    const files = out[folder] ?? {};
    out[folder] = files;
    files[`${ns}:${path.slice(folder.length + 1)}`] = JSON.parse(
      readFileSync(join(root, rel), 'utf8'),
    );
  }
  return out;
}

/** `worldgen.terrainPreview.approximate`, read from the target's source (as `parity-fixture.ts`). */
function targetFacts(target: string): TerrainTargetFacts {
  const source = readFileSync(join(TARGET_SOURCES, target, 'src', 'target.ts'), 'utf8');
  const match = /terrainPreview:\s*\{[^}]*?approximate:\s*\[([^\]]*)\]/s.exec(source);
  const approximate = [...(match?.[1] ?? '').matchAll(/'([a-z_]+)'/g)].map((m) => m[1]) as (
    | 'biome_layout'
    | 'end'
  )[];
  return { dataFolders: [], approximate };
}

/** The Loom jar of a target's version, if the cache has one. */
function jarOf(target: string): string | null {
  const version = target.replace(/^mc-/, '');
  const jar = loomJars().find((j) => j.version === version || j.version.startsWith(`${version}-`));
  return jar === undefined ? null : jar.path;
}

// --- the measures (B920 S1, `analyse.py`) -------------------------------------------------------

function pct(xs: readonly number[], q: number): number {
  const s = [...xs].sort((x, y) => x - y);
  const k = (s.length - 1) * q;
  const lo = Math.floor(k);
  const hi = Math.ceil(k);
  return (s[lo] as number) + ((s[hi] as number) - (s[lo] as number)) * (k - lo);
}

const mean = (xs: readonly number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;

/** One design's measures, the mean of its three seeds. */
interface Measures {
  landColumns: number;
  coastCrossingsPerKm: number;
  h50: number;
  h95: number;
  landRoughness: number;
  landRelief: number;
  riverShare: number;
  oceanShare: number;
  biomeChangesPerKm: number;
  meanTemperature: number;
  caveAir: number;
  caveWater: number;
  deepslateTop50: number;
  veinsPerColumn: number;
  diamond: number;
  villageBiome: number;
  villageStarts: number;
  /** B920's grid of 100 chunks (B1041): the 95th percentile of its base heights. */
  gridH95: number;
  /** The same grid's land roughness (as `landRoughness`). */
  gridRoughness: number;
  /** The Nether (B1041): air over the cells between the floor and the ceiling. */
  netherAir: number;
  /** The median top of the lava sea. */
  lavaTop50: number;
  /** The median top of the roof. */
  roofTop50: number;
  /** Netherrack's share of the solid cells (bedrock left out). */
  netherrackShare: number;
  /** The End (B1041): the share of the outer grid's points at least 1,100 blocks out with land. */
  outerLand: number;
  /** Shares of the land points of the grid, by biome. */
  landShares: Record<string, number>;
}

/** The mean step between neighbours of each chunk's 4 x 4 columns of land (B920 S1). */
function roughness(h: readonly number[], sea: number): number {
  const diffs: number[] = [];
  for (let c = 0; c < h.length; c += 16) {
    const g = h.slice(c, c + 16);
    if (Math.min(...g) < sea) continue;
    for (let i = 0; i < 15; i += 1) {
      if (i % 4 !== 3) diffs.push(Math.abs((g[i] as number) - (g[i + 1] as number)));
    }
  }
  return diffs.length > 0 ? mean(diffs) : Number.NaN;
}

/** The End's outer islands start past 1,024 blocks; the measure reads from 1,100 out. */
const END_OUTER_FROM = 1100;

function measures(d: DesignMeasures, layout: Layout): Measures {
  const transectStep = layout.transect.step;
  const per: Partial<Record<keyof Measures, number[]>> = {};
  const add = (k: keyof Measures, v: number) => {
    if (Number.isNaN(v)) return;
    const list = per[k] ?? [];
    list.push(v);
    per[k] = list;
  };
  const landCounts: Record<string, number> = {};
  let landPoints = 0;
  for (const seed of Object.values(d.seeds)) {
    const names = seed.grid.map((i) => d.biomes[i] as string);
    const kinds = names.map((n) => d.biomeInfo[n]?.kind ?? 'land');
    add('oceanShare', kinds.filter((k) => k === 'ocean').length / kinds.length);
    add('riverShare', kinds.filter((k) => k === 'river').length / kinds.length);
    const land = names.filter((_, i) => kinds[i] === 'land');
    for (const n of land) landCounts[n] = (landCounts[n] ?? 0) + 1;
    landPoints += land.length;
    if (land.length > 0) {
      add('meanTemperature', mean(land.map((n) => d.biomeInfo[n]?.temperature ?? 0)));
    }
    const km = (2 * (seed.tx.length - 1) * transectStep) / 1000;
    let changes = 0;
    let crossings = 0;
    for (const line of [seed.tx, seed.tz]) {
      for (let i = 1; i < line.length; i += 1) {
        const x = d.biomes[line[i - 1] as number] as string;
        const y = d.biomes[line[i] as number] as string;
        if (x !== y) changes += 1;
        if ((d.biomeInfo[x]?.kind === 'ocean') !== (d.biomeInfo[y]?.kind === 'ocean')) {
          crossings += 1;
        }
      }
    }
    add('biomeChangesPerKm', changes / km);
    add('coastCrossingsPerKm', crossings / km);
    if (seed.h !== undefined) {
      const h = seed.h;
      add('landColumns', h.filter((y) => y >= d.sea).length / h.length);
      add('h50', pct(h, 0.5));
      add('h95', pct(h, 0.95));
      add('landRoughness', roughness(h, d.sea));
      const landH = h.filter((y) => y >= d.sea);
      if (landH.length > 10) add('landRelief', pct(landH, 0.9) - pct(landH, 0.1));
      const deep = (seed.deep ?? []).filter((y) => y >= d.minY);
      if (deep.length > 0) add('deepslateTop50', pct(deep, 0.5));
      const cave = seed.cave;
      if (cave !== undefined && cave.cells > 0) {
        add('caveAir', cave.air / cave.cells);
        add('caveWater', cave.water / cave.cells);
      }
      add('veinsPerColumn', (seed.veins ?? 0) / h.length);
    }
    if (seed.hg !== undefined) {
      add('gridH95', pct(seed.hg, 0.95));
      add('gridRoughness', roughness(seed.hg, d.sea));
    }
    if (seed.band !== undefined && seed.band.cells > 0) {
      add('netherAir', seed.band.air / seed.band.cells);
    }
    const lava = (seed.lavaTop ?? []).filter((y) => y >= d.minY);
    if (lava.length > 0) add('lavaTop50', pct(lava, 0.5));
    if (seed.roof !== undefined) add('roofTop50', pct(seed.roof, 0.5));
    if (seed.solids !== undefined) {
      const all = Object.values(seed.solids).reduce((x, y) => x + y, 0);
      if (all > 0) add('netherrackShare', (seed.solids['minecraft:netherrack'] ?? 0) / all);
    }
    if (seed.outerTop !== undefined) {
      const { outerStep, outerSpan } = layout.end;
      const n = (2 * outerSpan) / outerStep + 1;
      let points = 0;
      let land = 0;
      seed.outerTop.forEach((y, k) => {
        const x = -outerSpan + Math.floor(k / n) * outerStep;
        const z = -outerSpan + (k % n) * outerStep;
        if (x * x + z * z < END_OUTER_FROM * END_OUTER_FROM) return;
        points += 1;
        if (y >= d.minY) land += 1;
      });
      add('outerLand', land / points);
    }
    if (seed.diamond !== undefined) add('diamond', seed.diamond);
    if (seed.villageBiome !== undefined) add('villageBiome', seed.villageBiome);
    if (seed.villageStarts !== undefined) add('villageStarts', seed.villageStarts);
  }
  const out = { landShares: {} } as unknown as Measures;
  for (const [k, list] of Object.entries(per)) {
    (out as unknown as Record<string, number>)[k] = mean(list as number[]);
  }
  for (const [n, c] of Object.entries(landCounts)) out.landShares[n] = c / landPoints;
  return out;
}

// --- the controls -------------------------------------------------------------------------------

type Key = Exclude<keyof Measures, 'landShares'>;

/** A control: the pair's id, which group holds its low and its high end, the measure, the way. */
interface Control {
  readonly name: string;
  readonly pair: string;
  readonly low: 'a' | 'b';
  readonly key: Key;
  readonly way: 'up' | 'down';
  /** A second measure the control promises (B920 S11's table). */
  readonly also?: { readonly key: Key; readonly way: 'up' | 'down' };
  /** The least change of the first measure, as a fraction of the low end's (B1041). */
  readonly atLeast?: number;
}

const CONTROLS: readonly Control[] = [
  { name: 'How much land (-0.35 to 0.35)', pair: 'land', low: 'a', key: 'landColumns', way: 'up' },
  {
    name: 'Bigger continents (Blank to size -11)',
    pair: 'continents',
    low: 'a',
    key: 'coastCrossingsPerKm',
    way: 'down',
  },
  {
    name: 'How tall are the mountains (60 to 290, on the grid of 100 chunks)',
    pair: 'mountains',
    low: 'a',
    key: 'gridH95',
    way: 'up',
    also: { key: 'h95', way: 'up' },
    atLeast: 0.1,
  },
  { name: 'Rivers (Blank to many)', pair: 'rivers', low: 'a', key: 'riverShare', way: 'up' },
  { name: 'Caves (none to many)', pair: 'caves', low: 'a', key: 'caveAir', way: 'up' },
  {
    name: 'Underground water (Blank to None)',
    pair: 'aquifers',
    low: 'a',
    key: 'caveWater',
    way: 'up',
    also: { key: 'caveAir', way: 'down' },
  },
  { name: 'Ore veins (Blank to off)', pair: 'veins', low: 'a', key: 'veinsPerColumn', way: 'down' },
  {
    name: 'How jagged (0 to 16, mountains, on the grid of 100 chunks)',
    pair: 'jagged',
    low: 'a',
    key: 'gridRoughness',
    way: 'up',
    also: { key: 'landRoughness', way: 'up' },
    atLeast: 0.1,
  },
  {
    name: 'How flat are the lowlands (hills 0 to 40)',
    pair: 'lowlands',
    low: 'a',
    key: 'landRelief',
    way: 'up',
  },
  {
    name: "Minecraft's land (normal, sea 63 to large biomes, sea 90)",
    pair: 'minecraft',
    low: 'a',
    key: 'landColumns',
    way: 'down',
    also: { key: 'coastCrossingsPerKm', way: 'down' },
  },
  {
    name: 'Like Minecraft (to warmer 0.3)',
    pair: 'like',
    low: 'a',
    key: 'meanTemperature',
    way: 'up',
  },
  {
    name: 'A land kind of my own (to ores more and a village tag)',
    pair: 'own',
    low: 'a',
    key: 'diamond',
    way: 'up',
    also: { key: 'villageStarts', way: 'up' },
  },
  // The Nether's controls over MCSuperMods' Nether (B1041, ADR 0139 D21): each at both ends.
  {
    name: 'Nether: how open (-0.25 to 0.25)',
    pair: 'nether_open',
    low: 'a',
    key: 'netherAir',
    way: 'up',
  },
  {
    name: 'Nether: the lava sea (16 to 48)',
    pair: 'nether_lava',
    low: 'a',
    key: 'lavaTop50',
    way: 'up',
  },
  {
    name: 'Nether: the roof (96 to 256)',
    pair: 'nether_roof',
    low: 'a',
    key: 'roofTop50',
    way: 'up',
  },
  {
    name: 'Nether: the rock (netherrack to blackstone)',
    pair: 'nether_rock',
    low: 'a',
    key: 'netherrackShare',
    way: 'down',
  },
  {
    name: 'Nether: biome size (-7 to -11)',
    pair: 'nether_size',
    low: 'a',
    key: 'biomeChangesPerKm',
    way: 'down',
  },
];

/** The shares the five-biome mix asks for (design 12), within 5 points (B920 S11). */
const MIX: Readonly<Record<string, number>> = {
  'minecraft:plains': 0.4,
  'minecraft:forest': 0.25,
  'minecraft:desert': 0.15,
  'minecraft:taiga': 0.1,
  'minecraft:savanna': 0.1,
};

/** The Nether control pairs, each over the three-biome mix (B1041). */
const NETHER_PAIRS = ['nether_open', 'nether_lava', 'nether_roof', 'nether_rock', 'nether_size'];

/** The three-biome Nether mix (50, 30, 20) of the pairs and of Minecraft's Nether land. */
const NETHER_MIX: Readonly<Record<string, number>> = {
  'minecraft:nether_wastes': 0.5,
  'minecraft:crimson_forest': 0.3,
  'minecraft:soul_sand_valley': 0.2,
};

/** MCSuperMods Nether at its base: the five biomes in equal shares. */
const FIVE_NETHER: Readonly<Record<string, number>> = {
  'minecraft:nether_wastes': 0.2,
  'minecraft:crimson_forest': 0.2,
  'minecraft:warped_forest': 0.2,
  'minecraft:soul_sand_valley': 0.2,
  'minecraft:basalt_deltas': 0.2,
};

// --- the floors ---------------------------------------------------------------------------------

interface Score {
  biomeCells: number;
  biomeMatch: number;
  /** The End's outer biomes, past the middle's radius: reported (B1041, ADR 0139 L17). */
  outerBiomeCells: number;
  outerBiomeMatch: number;
  cells: number;
  /** Against the base column (before the carvers, which the engine does not draw). */
  cellMatch: number;
  /** Against the carved game column, reported. */
  rawCellMatch: number;
  columns: number;
  heightExact: number;
  rawHeightExact: number;
  heightNear: number;
  top4Columns: number;
  top4Match: number;
  samples: string[];
  notes: Unsupported[];
  biomesKnown: boolean;
  /** The carved cells at D19's gate (B1041): the three seeds, and with the long-run seeds. */
  carved?: CarvedScore;
  longRun?: CarvedScore;
  /** The columns with the engine's carvers against the game's carved columns (reported). */
  carvedColumns?: CarvedColumns;
  /** The End's base heights exact, over the middle island and over the outer islands (reported). */
  endHeights?: { mid: [number, number]; outer: [number, number] };
}

const rate = (n: number, d: number) => (d === 0 ? 1 : n / d);
const percent = (r: number) => `${(r * 100).toFixed(2)} %`;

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

const CLASSES = ['S', 'W', 'L', 'A'] as const;

/** A base column's class runs (0 solid, 1 water, 2 lava, 3 air) as one class a block. */
function expandClasses(runs: readonly number[]): ('S' | 'W' | 'L' | 'A')[] {
  const out: ('S' | 'W' | 'L' | 'A')[] = [];
  for (let i = 0; i + 1 < runs.length; i += 2) {
    const c = CLASSES[runs[i] as number] ?? 'A';
    for (let n = runs[i + 1] as number; n > 0; n -= 1) out.push(c);
  }
  return out;
}

function expand(runs: readonly number[], palette: readonly string[]): string[] {
  const out: string[] = [];
  for (let i = 0; i + 1 < runs.length; i += 2) {
    const state = palette[runs[i] as number] ?? 'minecraft:air';
    for (let n = runs[i + 1] as number; n > 0; n -= 1) out.push(state);
  }
  return out;
}

/** The grid and transect points of a design, in the order the GameTest wrote them. */
function biomePoints(
  layout: Layout,
  sample: string,
): { grid: [number, number][]; tx: [number, number][]; tz: [number, number][] } {
  const g = sample === 'biomes' ? layout.biomesGrid : layout.terrainGrid;
  const grid: [number, number][] = [];
  for (let i = 0; i < g.n; i += 1) {
    for (let j = 0; j < g.n; j += 1) {
      grid.push([(i - g.n / 2) * g.step + 8, (j - g.n / 2) * g.step + 8]);
    }
  }
  const tx: [number, number][] = [];
  const tz: [number, number][] = [];
  for (let k = 0; k < layout.transect.points; k += 1) {
    const a = layout.transect.start + layout.transect.step * k + 8;
    tx.push([a, 8]);
    tz.push([8, a]);
  }
  return { grid, tx, tz };
}

/** The game's carved readings of a design, by seed, in `scoreCarved`'s shape (B1041). */
function carvedReadings(
  layout: Layout,
  d: DesignMeasures,
  longRun: boolean,
): Record<string, CarvedReading[]> {
  const out: Record<string, CarvedReading[]> = {};
  const add = (seed: string, counts: readonly number[], runs?: readonly (readonly number[])[]) => {
    out[seed] = layout.terrainChunks.map(([cx, cz], c) => ({
      cx,
      cz,
      count: counts[c] as number,
      ...(runs !== undefined && c % 9 === 0 ? { runs: runs[c / 9] as readonly number[] } : {}),
    }));
  };
  for (const [seed, s] of Object.entries(d.seeds)) {
    if (s.carved !== undefined) add(seed, s.carved, s.carvedRuns);
  }
  if (longRun) for (const [seed, counts] of Object.entries(d.longRun ?? {})) add(seed, counts);
  return out;
}

/** The score of a design's columns against the game's carved columns, with the engine's carvers. */
interface CarvedColumns {
  cells: number;
  cellMatch: number;
  columns: number;
  heightExact: number;
  heightNear: number;
  top4Columns: number;
  top4Match: number;
}

/** Plays one design of one group through the engine at the GameTest's samples. */
function scoreDesign(
  files: { vanilla: WorldgenFileMap | null; project: WorldgenFileMap },
  facts: TerrainTargetFacts,
  layout: Layout,
  entry: DesignEntry,
  d: DesignMeasures,
  options: { carved: boolean; carvedColumns: boolean },
): Score {
  const id = entry.id;
  const score: Score = {
    biomeCells: 0,
    biomeMatch: 0,
    outerBiomeCells: 0,
    outerBiomeMatch: 0,
    cells: 0,
    cellMatch: 0,
    rawCellMatch: 0,
    columns: 0,
    heightExact: 0,
    rawHeightExact: 0,
    heightNear: 0,
    top4Columns: 0,
    top4Match: 0,
    samples: [],
    notes: [],
    biomesKnown: true,
  };
  const carvedColumns: CarvedColumns = {
    cells: 0,
    cellMatch: 0,
    columns: 0,
    heightExact: 0,
    heightNear: 0,
    top4Columns: 0,
    top4Match: 0,
  };
  const notes = new Map<string, Unsupported>();
  const points = biomePoints(layout, d.sample);
  const centres = layout.terrainChunks.filter((_, i) => i % 9 === 0);
  const worlds = new Map<string, TerrainWorld>();
  const worldOf = (seedText: string) => {
    let world = worlds.get(seedText);
    if (world === undefined) {
      world = createTerrainWorld({
        files,
        source: { preset: id, dimension: entry.dimension },
        seed: BigInt(seedText),
        facts,
      });
      worlds.set(seedText, world);
    }
    return world;
  };
  const isEnd = entry.dimension === 'minecraft:the_end';
  const outer = (x: number, z: number) =>
    isEnd && x * x + z * z > layout.end.middleRadius * layout.end.middleRadius;
  for (const [seedText, measured] of Object.entries(d.seeds)) {
    const world = worldOf(seedText);
    for (const u of world.unsupported()) notes.set(`${u.kind}|${u.type}|${u.where}`, u);
    if (!world.biomesKnown) score.biomesKnown = false;
    const lines: [readonly [number, number][], readonly number[]][] = [
      [points.grid, measured.grid],
      [points.tx, measured.tx],
      [points.tz, measured.tz],
    ];
    if (measured.middle !== undefined) {
      const { middlePoints: n, middleStep: step } = layout.end;
      const middle: [number, number][] = [];
      for (let i = 0; i < n; i += 1) {
        for (let j = 0; j < n; j += 1) {
          middle.push([(i - Math.floor(n / 2)) * step + 8, (j - Math.floor(n / 2)) * step + 8]);
        }
      }
      lines.push([middle, measured.middle]);
    }
    for (const [pts, game] of lines) {
      pts.forEach(([x, z], i) => {
        const grid = sampleBiomes(world, {
          x0: (x >> 2) << 2,
          z0: (z >> 2) << 2,
          width: 4,
          depth: 4,
          step: 4,
          y: d.qy * 4,
        });
        const same = grid.palette[grid.cells[0] as number] === d.biomes[game[i] as number];
        if (outer(x, z)) {
          score.outerBiomeCells += 1;
          if (same) score.outerBiomeMatch += 1;
          return;
        }
        score.biomeCells += 1;
        if (same) score.biomeMatch += 1;
      });
    }
    // The End's base heights (B1041): the middle island and the outer islands, every point.
    for (const [tops, step, span, part] of [
      [measured.midTop, layout.end.midStep, layout.end.midSpan, 'mid'],
      [measured.outerTop, layout.end.outerStep, layout.end.outerSpan, 'outer'],
    ] as const) {
      if (tops === undefined) continue;
      score.endHeights ??= { mid: [0, 0], outer: [0, 0] };
      const tally = score.endHeights[part];
      const n = (2 * span) / step + 1;
      const engine = sampleHeights(
        world,
        { x0: -span, z0: -span, width: 2 * span + 1, depth: 2 * span + 1, step },
        'ocean_floor',
      );
      tops.forEach((game, k) => {
        // The game's list is x outer; the engine's rows are z.
        const e = engine[(k % n) * n + Math.floor(k / n)] as number;
        score.columns += 1;
        tally[1] += 1;
        if (e === game) {
          score.heightExact += 1;
          tally[0] += 1;
        }
        if (Math.abs(e - game) <= 1) score.heightNear += 1;
      });
    }
    if (measured.columns === undefined) continue;
    // The whole columns: the centre chunk of each cluster, 16 a chunk, one window a chunk.
    centres.forEach(([cx, cz], c) => {
      const x0 = cx * 16 + 1;
      const z0 = cz * 16 + 1;
      const window = { x0, z0, y0: d.minY, sizeX: 13, sizeY: d.height, sizeZ: 13 };
      const built = buildColumns(world, window, 'surface');
      const carvedBuilt = options.carvedColumns ? buildColumns(world, window, 'carvers') : null;
      for (const n of built.notes) notes.set(`${n.kind}|${n.type}|${n.where}`, n);
      for (let i = 0; i < 4; i += 1) {
        for (let j = 0; j < 4; j += 1) {
          const runs = measured.columns?.[c * 16 + i * 4 + j] as readonly number[];
          const game = expand(runs, d.blocks);
          const base = expandClasses(measured.base?.[c * 16 + i * 4 + j] as readonly number[]);
          const engine: string[] = [];
          for (let y = 0; y < d.height; y += 1) {
            const b = built.blocks[(y * 13 + 4 * j) * 13 + 4 * i] as number;
            engine.push(built.palette[b] ?? 'minecraft:air');
          }
          let topGame = -1;
          let topBase = -1;
          let topEngine = -1;
          for (let y = d.height - 1; y >= 0; y -= 1) {
            const g = classOf(game[y] ?? 'minecraft:air');
            const b = base[y] ?? 'A';
            const e = classOf(engine[y] as string);
            score.cells += 1;
            if (b === e) score.cellMatch += 1;
            if (g === e) score.rawCellMatch += 1;
            if (topGame < 0 && g === 'S') topGame = y;
            if (topBase < 0 && b === 'S') topBase = y;
            if (topEngine < 0 && e === 'S') topEngine = y;
          }
          score.columns += 1;
          if (topBase === topEngine) score.heightExact += 1;
          if (Math.abs(topBase - topEngine) <= 1) score.heightNear += 1;
          if (topGame === topEngine) score.rawHeightExact += 1;
          // The top four where the carvers left the surface alone: the game's top is the base
          // column's and its four blocks are solid in both.
          let uncarved = topGame === topBase && topGame >= 3;
          for (let y = topGame; uncarved && y > topGame - 4; y -= 1) {
            uncarved = base[y] === 'S' && classOf(game[y] ?? 'minecraft:air') === 'S';
          }
          if (uncarved && topGame === topEngine) {
            score.top4Columns += 1;
            const g4: string[] = [];
            const e4: string[] = [];
            for (let y = topGame; y > topGame - 4; y -= 1) {
              g4.push(nameOf(game[y] ?? 'minecraft:air').replace('minecraft:', ''));
              e4.push(nameOf(engine[y] as string).replace('minecraft:', ''));
            }
            if (g4.join() === e4.join()) score.top4Match += 1;
            else if (score.samples.length < 4) {
              score.samples.push(
                `seed ${seedText} (${cx * 16 + 1 + 4 * i}, ${topGame + d.minY}, ${cz * 16 + 1 + 4 * j}): game ${g4.join(' ')} | engine ${e4.join(' ')}`,
              );
            }
          }
          // With the engine's carvers against the game's carved column (B1041, reported).
          if (carvedBuilt === null) continue;
          let topCarved = -1;
          const carved: string[] = [];
          for (let y = 0; y < d.height; y += 1) {
            const b = carvedBuilt.blocks[(y * 13 + 4 * j) * 13 + 4 * i] as number;
            carved.push(carvedBuilt.palette[b] ?? 'minecraft:air');
          }
          for (let y = d.height - 1; y >= 0; y -= 1) {
            const e = classOf(carved[y] as string);
            carvedColumns.cells += 1;
            if (classOf(game[y] ?? 'minecraft:air') === e) carvedColumns.cellMatch += 1;
            if (topCarved < 0 && e === 'S') topCarved = y;
          }
          carvedColumns.columns += 1;
          if (topGame === topCarved) carvedColumns.heightExact += 1;
          if (Math.abs(topGame - topCarved) <= 1) carvedColumns.heightNear += 1;
          if (topGame === topCarved && topGame >= 3) {
            carvedColumns.top4Columns += 1;
            let same = true;
            for (let y = topGame; same && y > topGame - 4; y -= 1) {
              same = nameOf(game[y] ?? 'minecraft:air') === nameOf(carved[y] as string);
            }
            if (same) carvedColumns.top4Match += 1;
          }
        }
      }
    });
  }
  if (options.carved && (entry.sample === 'terrain' || entry.sample === 'nether')) {
    score.carved = scoreCarved(worldOf, carvedReadings(layout, d, false), d.minY, d.height);
    if (entry.longRun === true) {
      score.longRun = scoreCarved(worldOf, carvedReadings(layout, d, true), d.minY, d.height);
    }
  }
  if (options.carvedColumns) score.carvedColumns = carvedColumns;
  score.notes = [...notes.values()];
  return score;
}

/** A note that says a vanilla file was missing: the design needs the jar. */
const missingVanilla = (n: Unsupported) => n.kind === 'file' && /(^|\/)minecraft:/.test(n.type);

/** Rewrites only the top-level `reported` key of an expectations file, keeping the rest's text. */
function writeReported(target: string, reported: Reported): void {
  const path = join(FIXTURE, target, 'expectations.json');
  const text = readFileSync(path, 'utf8');
  const body = JSON.stringify(reported, null, 2).replaceAll('\n', '\n  ');
  const entry = `\n  "reported": ${body},`;
  const start = text.indexOf('\n  "reported": ');
  const seeds = text.indexOf('\n  "seeds": ');
  const out =
    start >= 0
      ? text.slice(0, start) + entry + text.slice(seeds)
      : text.slice(0, seeds) + entry + text.slice(seeds);
  writeFileSync(path, out);
}

// --- the tests ----------------------------------------------------------------------------------

describe('the World designer parity fixture (ADR 0139 D13)', () => {
  it('has both targets, two groups each, and every design of designs.json', () => {
    expect(TARGETS).toEqual(TARGET_IDS);
    for (const target of TARGETS) {
      const e = readExpectations(target);
      expect(e.format).toBe(1);
      expect(e.target).toBe(target);
      expect(e.seeds).toEqual(['0', '12345', '-7046235981325167892']);
      for (const group of ['a', 'b'] as const) {
        const ids = designs
          .filter((d) => d.group === group)
          .map((d) => d.id)
          .sort();
        expect(Object.keys(e.groups[group]?.designs ?? {}).sort()).toEqual(ids);
      }
    }
  });

  it('holds no vanilla file: every lowered file is in the fixture namespace or a tag', () => {
    for (const target of TARGETS) {
      for (const group of ['a', 'b']) {
        const root = join(FIXTURE, target, group, 'lowered', 'data');
        for (const rel of walk(root, '', [])) {
          const [ns, folder] = rel.split('/');
          if (ns === 'wdp') continue;
          // Vanilla's namespace holds only tag files the designs add to (replace: false).
          expect(`${ns}/${folder}`).toBe('minecraft/tags');
          const json = JSON.parse(readFileSync(join(root, rel), 'utf8')) as { replace?: boolean };
          expect(json.replace).toBe(false);
        }
      }
    }
  });
});

describe.each(TARGETS)('the World designer on the game, %s: directions', (target) => {
  const e = readExpectations(target);
  const of = (group: string, pair: string) => {
    const d = e.groups[group]?.designs[`wdp:${pair}`];
    if (d === undefined) throw new Error(`no wdp:${pair} in group ${group}`);
    return d;
  };
  const m = (group: string, pair: string) => measures(of(group, pair), e.layout);

  it.each(CONTROLS.map((c) => [c.name, c] as const))('%s moves its measure', (_name, c) => {
    const low = m(c.low, c.pair);
    const high = m(c.low === 'a' ? 'b' : 'a', c.pair);
    for (const { key, way } of [{ key: c.key, way: c.way }, ...(c.also ? [c.also] : [])]) {
      const from = low[key];
      const to = high[key];
      if (report) {
        const change =
          from === 0 ? 'from 0' : `${(((to - from) / Math.abs(from)) * 100).toFixed(1)} %`;
        console.log(
          `${target} ${c.name}: ${key} ${from.toFixed(4)} to ${to.toFixed(4)} (${change})`,
        );
      }
      expect(Number.isFinite(from) && Number.isFinite(to)).toBe(true);
      if (way === 'up') expect(to).toBeGreaterThan(from);
      else expect(to).toBeLessThan(from);
    }
    if (c.atLeast !== undefined) {
      const from = low[c.key];
      expect(Math.abs(high[c.key] - from) / Math.abs(from)).toBeGreaterThanOrEqual(c.atLeast);
    }
  });

  it('How flat are the lowlands moves landRelief by 10 % or more (ADR 0139 D4)', () => {
    const from = m('a', 'lowlands').landRelief;
    const to = m('b', 'lowlands').landRelief;
    expect((to - from) / from).toBeGreaterThanOrEqual(0.1);
  });

  it('ore veins off leave no vein block; a land kind without the tag starts no village', () => {
    expect(m('b', 'veins').veinsPerColumn).toBe(0);
    expect(m('a', 'veins').veinsPerColumn).toBeGreaterThan(0);
    expect(m('a', 'own').villageBiome).toBe(0);
    expect(m('a', 'own').villageStarts).toBe(0);
    expect(m('b', 'own').villageBiome).toBeGreaterThan(0);
  });

  it('the tall world has its own height and the same land as its twin', () => {
    const tall = of('a', 'tall');
    const twin = of('b', 'tall');
    expect([tall.minY, tall.height, twin.minY, twin.height]).toEqual([-128, 512, -64, 384]);
    let same = 0;
    let all = 0;
    for (const [seed, s] of Object.entries(tall.seeds)) {
      const t = twin.seeds[seed]?.h ?? [];
      (s.h ?? []).forEach((y, i) => {
        all += 1;
        if (Math.abs(y - (t[i] as number)) <= 1) same += 1;
      });
    }
    if (report)
      console.log(`${target} tall against its twin: heights within one ${percent(same / all)}`);
    expect(same / all).toBeGreaterThanOrEqual(FLOORS.heightNear);
    // The tall world's whole columns reach below the old floor: its bottom block is solid.
    for (const s of Object.values(tall.seeds)) {
      for (const runs of s.columns ?? []) {
        expect(classOf(tall.blocks[runs[0] as number] as string)).toBe('S');
      }
    }
  });

  it('the five-biome mix gives each biome its share of the land within 5 points', () => {
    const shares = m('a', 'mix').landShares;
    if (report) console.log(`${target} mix shares: ${JSON.stringify(shares)}`);
    for (const [biome, want] of Object.entries(MIX)) {
      expect(Math.abs((shares[biome] ?? 0) - want)).toBeLessThanOrEqual(0.05);
    }
  });

  it('each Nether mix gives each biome its share within 5 points', () => {
    const want: [string, string, Record<string, number>][] = [
      ['a', 'nether_msm', FIVE_NETHER],
      ['a', 'nether_mix', NETHER_MIX],
      ...NETHER_PAIRS.flatMap(
        (pair) =>
          [
            ['a', pair, NETHER_MIX],
            ['b', pair, NETHER_MIX],
          ] as [string, string, Record<string, number>][],
      ),
    ];
    for (const [group, pair, shares] of want) {
      const got = m(group, pair).landShares;
      if (report) console.log(`${target} ${group} ${pair} shares: ${JSON.stringify(got)}`);
      for (const [biome, share] of Object.entries(shares)) {
        expect(
          Math.abs((got[biome] ?? 0) - share),
          `${group} ${pair} ${biome}`,
        ).toBeLessThanOrEqual(0.05);
      }
    }
    expect(Object.keys(m('b', 'nether_one').landShares)).toEqual(['minecraft:warped_forest']);
  });

  it('a Nether roof above 256 has its own height; every other Nether keeps 256', () => {
    const tall = of('b', 'nether_tall');
    expect([tall.minY, tall.height]).toEqual([0, 320]);
    expect(m('b', 'nether_tall').roofTop50).toBeGreaterThan(256);
    for (const entry of designs.filter(
      (d) => d.sample === 'nether' && d.id !== 'wdp:nether_tall',
    )) {
      const d = e.groups[entry.group]?.designs[entry.id] as DesignMeasures;
      expect([entry.id, d.minY, d.height]).toEqual([entry.id, 0, 256]);
    }
  });

  it('the End: the middle is the_end, its pillars and crystals stand, the outer land follows its term', () => {
    const r = e.layout.end.middleRadius;
    const n = e.layout.end.middlePoints;
    const step = e.layout.end.middleStep;
    for (const entry of designs.filter((d) => d.sample === 'end')) {
      const d = e.groups[entry.group]?.designs[entry.id] as DesignMeasures;
      for (const seed of Object.values(d.seeds)) {
        expect(seed.fight).toEqual({ spikes: 10, spikesWithObsidian: 10, crystals: 10 });
        (seed.middle ?? []).forEach((b, k) => {
          const x = (Math.floor(k / n) - Math.floor(n / 2)) * step + 8;
          const z = ((k % n) - Math.floor(n / 2)) * step + 8;
          if (x * x + z * z <= r * r)
            expect(d.biomes[b], `${entry.id} (${x}, ${z})`).toBe('minecraft:the_end');
        });
      }
    }
    const fewer = m('a', 'end_fewer').outerLand;
    const own = m('a', 'end_own').outerLand;
    const bigger = m('b', 'end_bigger').outerLand;
    if (report) {
      console.log(
        `${target} the End's outer land (-0.1, none, 0.1): ${fewer.toFixed(4)}, ${own.toFixed(4)}, ${bigger.toFixed(4)}`,
      );
    }
    expect(fewer).toBeLessThan(own);
    expect(bigger).toBeGreaterThan(own);
    // One outer biome: every outer point of the grid is end highlands.
    const big = of('b', 'end_bigger');
    for (const seed of Object.values(big.seeds)) {
      biomePoints(e.layout, 'end').grid.forEach(([x, z], i) => {
        if (x * x + z * z > r * r)
          expect(big.biomes[seed.grid[i] as number]).toBe('minecraft:end_highlands');
      });
    }
  });

  it('no design carries a cell cache; Blank and its twin lower the same (B936)', () => {
    const CACHE = /"minecraft:(interpolated|upscale)"/;
    const files = (group: string, folder: string) => {
      const root = join(FIXTURE, target, group, 'lowered', 'data', 'wdp', folder);
      return Object.fromEntries(
        walk(root, '', []).map((rel) => [rel, readFileSync(join(root, rel), 'utf8')]),
      );
    };
    // An own End's terrain names vanilla's End functions, which carry the cache as Minecraft's
    // own End does (B1034); every other file is the design's own and carries none.
    const ownEnd = (rel: string) => /\/end\/terrain\.json$/.test(rel);
    for (const group of ['a', 'b']) {
      for (const [rel, text] of Object.entries(files(group, 'worldgen'))) {
        if (ownEnd(rel)) continue;
        expect(CACHE.test(text), `${group} ${rel}`).toBe(false);
      }
    }
    const world = (group: string) =>
      Object.fromEntries(
        Object.entries(files(group, 'worldgen')).filter(([rel]) =>
          /(^|\/)world(\/|\.json$)/.test(rel),
        ),
      );
    expect(Object.keys(world('a')).length).toBeGreaterThan(0);
    expect(world('b')).toEqual(world('a'));
  });

  it('readings taken with the cell cache are listed until the GameTest re-measures them', () => {
    if (readCachedBlank(e)) {
      if (report) console.log(`${target}: ${READ_WITH_CACHE.size} designs await the re-measure`);
      expect(READ_WITH_CACHE.size).toBeGreaterThan(0);
    } else {
      // Re-measured: Blank and its twin read the same, so empty READ_WITH_CACHE.
      expect([...READ_WITH_CACHE]).toEqual([]);
    }
  });
});

// Heavy: each design makes three worlds and samples 640 to 1,408 biome cells and 64 whole columns
// a seed (four 13 x 13 windows over the whole height), and since B1041 carves the 36 cluster chunks
// a seed (ten seeds for Blank and caves many). Measured here on 4 shared cores (2026-12-07): 1 to
// 27 s a design, 343 s for both targets with the jars. An explicit timeout, never a retry, with
// room for CI's slower runner.
describe.each(TARGETS)(
  'the World designer through @msm/terrain, %s: floors',
  { timeout: 300_000 },
  (target) => {
    const e = readExpectations(target);
    const facts = targetFacts(target);
    const jar = jarOf(target);
    const gateBiomes = target === BIOMES_GATED_ON;
    const cachedReadings = readCachedBlank(e);
    const recorded: Record<
      string,
      { cells: number; match: number; outer?: { cells: number; match: number } }
    > = {};

    const entries = designs.map((d) => [`${d.group} ${d.id} (${d.number})`, d] as const);
    it.each(entries)('%s meets the floors', (_name, entry) => {
      forgetRegistries();
      const project = groupFiles(target, entry.group);
      const d = e.groups[entry.group]?.designs[entry.id] as DesignMeasures;
      // With the jar, every design plays over vanilla's files (as in the app, which reads the
      // user's own jar). Without it, a design that names a vanilla file is skipped.
      if (jar === null) {
        const probe = createTerrainWorld({
          files: { vanilla: null, project },
          source: { preset: entry.id, dimension: entry.dimension },
          seed: 0n,
          facts,
        });
        if (probe.unsupported().some(missingVanilla)) {
          if (report) console.log(`${target} ${entry.group} ${entry.id}: needs the jar, skipped`);
          return;
        }
        forgetRegistries();
      }
      const vanilla = jar === null ? null : readJarWorldgen(jar);
      const name = `${entry.group} ${entry.id}`;
      // The End is drawn about right (WL16): its rates are reported, not gated (B1041).
      const isEnd = entry.sample === 'end';
      const score = scoreDesign({ vanilla, project }, facts, e.layout, entry, d, {
        carved: true,
        carvedColumns: report && name in BELOW_FLOOR,
      });
      const r = {
        biomes: rate(score.biomeMatch, score.biomeCells),
        cells: rate(score.cellMatch, score.cells),
        heightExact: rate(score.heightExact, score.columns),
        heightNear: rate(score.heightNear, score.columns),
        top4: rate(score.top4Match, score.top4Columns),
      };
      recorded[name] = {
        cells: score.biomeCells,
        match: score.biomeMatch,
        ...(score.outerBiomeCells > 0
          ? { outer: { cells: score.outerBiomeCells, match: score.outerBiomeMatch } }
          : {}),
      };
      if (report) {
        console.log(
          `${target} ${entry.group} ${entry.id} (${entry.number}): biomes ${percent(r.biomes)}${score.biomesKnown ? '' : ' (biomes not drawn)'}, cells ${percent(r.cells)}, heights ${percent(r.heightExact)} exact, ${percent(r.heightNear)} within one, top four ${percent(r.top4)} of ${score.top4Columns}${score.cells > 0 ? `; against the carved game column cells ${percent(rate(score.rawCellMatch, score.cells))}, heights ${percent(rate(score.rawHeightExact, score.columns))} exact` : ''}${isEnd ? " (the End's base heights over the middle and the outer islands; reported, WL16)" : ''}${score.samples.length > 0 ? `; ${score.samples.join('; ')}` : ''}${score.notes.length > 0 ? `; notes ${score.notes.map((n) => `${n.kind} ${n.type} in ${n.where}`).join(', ')}` : ''}`,
        );
      }
      if (report && score.outerBiomeCells > 0) {
        const h = score.endHeights ?? { mid: [0, 0], outer: [0, 0] };
        console.log(
          `${target} ${name}: the End's outer biomes ${percent(rate(score.outerBiomeMatch, score.outerBiomeCells))} of ${score.outerBiomeCells} (reported, L17); base heights exact over the middle island ${percent(rate(...h.mid))}, over the outer islands ${percent(rate(...h.outer))}`,
        );
      }
      const cc = score.carvedColumns;
      if (report && cc !== undefined) {
        console.log(
          `${target} ${name} with the engine's carvers against the game's carved columns: cells ${percent(rate(cc.cellMatch, cc.cells))}, heights ${percent(rate(cc.heightExact, cc.columns))} exact, ${percent(rate(cc.heightNear, cc.columns))} within one, top four ${percent(rate(cc.top4Match, cc.top4Columns))} of ${cc.top4Columns}`,
        );
      }
      if (score.carved !== undefined) {
        if (report) console.log(`${target} ${name} carved: ${carvedLine(score.carved)}`);
        const held = CARVED_HELD[`${target} ${name}`];
        const misses = carvedMisses(score.carved);
        if (held === undefined)
          expect(misses, `carved cells: ${carvedLine(score.carved)}`).toEqual([]);
        else {
          // Held at what B1041 measured: the mean and the 90th percentile no further off, the
          // fill agreement no lower.
          const c = score.carved;
          expect(Math.abs(carvedOff(c.engine.mean, c.game.mean))).toBeLessThanOrEqual(held.mean);
          expect(Math.abs(carvedOff(c.engine.p90, c.game.p90))).toBeLessThanOrEqual(held.p90);
          expect(c.fillAgreement).toBeGreaterThanOrEqual(held.fill);
        }
      }
      if (score.longRun !== undefined) {
        const ratio = score.longRun.engine.mean / score.longRun.game.mean;
        if (report) {
          console.log(
            `${target} ${name} carved over ${Object.keys(d.longRun ?? {}).length + Object.keys(d.seeds).length} seeds: ${carvedLine(score.longRun)}; engine/game ${ratio.toFixed(3)}`,
          );
        }
        const band = LONG_RUN_HELD[`${target} ${name}`] ?? LONG_RUN_BAND;
        expect(ratio).toBeGreaterThanOrEqual(band.low);
        expect(ratio).toBeLessThanOrEqual(band.high);
      }
      expect(score.notes.filter(missingVanilla)).toEqual([]);
      if (gateBiomes && score.biomesKnown && !isEnd) {
        const floor = Math.min(FLOORS.biomes, BELOW_FLOOR[name]?.biomes ?? FLOORS.biomes);
        expect(r.biomes, `biomes (floor ${floor})`).toBeGreaterThanOrEqual(floor);
      }
      const readWithCache = cachedReadings && READ_WITH_CACHE.has(`${entry.group} ${entry.id}`);
      if (report && readWithCache) {
        console.log(
          `${target} ${entry.group} ${entry.id}: read with the cell cache, columns not scored`,
        );
      }
      if (score.columns > 0 && !readWithCache && !isEnd) {
        const below = BELOW_FLOOR[`${entry.group} ${entry.id}`] ?? {};
        for (const key of ['cells', 'heightExact', 'heightNear', 'top4'] as const) {
          const floor = Math.min(FLOORS[key], below[key] ?? FLOORS[key]);
          expect(r[key], `${key} (floor ${floor})`).toBeGreaterThanOrEqual(floor);
        }
      }
      if (!gateBiomes) {
        const known = e.reported?.biomeCells[`${entry.group} ${entry.id}`];
        if (!update) {
          expect(
            known,
            `run with UPDATE_DESIGN_PARITY=1 to record ${target}'s biome cells`,
          ).toEqual(recorded[name]);
        }
      }
    });

    it.runIf(update && target !== BIOMES_GATED_ON)(
      'records the biome cells (UPDATE_DESIGN_PARITY=1)',
      () => {
        expect(Object.keys(recorded)).toHaveLength(designs.length);
        writeReported(target, {
          about:
            "The biome cells of each design (group, id) the preview engine draws as the game stores them on this target: reported, not gated (B920 S10, ADR 0139 D13). Written by packages/terrain/test/design-parity.test.ts with UPDATE_DESIGN_PARITY=1 and the target's Loom jar; the GameTest keeps this key.",
          biomeCells: Object.fromEntries(
            Object.entries(recorded).sort(([x], [y]) => x.localeCompare(y)),
          ),
        });
      },
    );
  },
);
