/**
 * The picture quality goldens and thresholds (ADR 0140 D11, B941): the recipes MSM draws with
 * Blockloom (the block faces and, since core 1.17.0, B950, the items, plants, worn layers, masks,
 * effect icon and particles, each family a group of its own) and the core's materials (Blockloom only: MSM's Classic drawer is being
 * removed), measured by the checks of `art/quality/` over four theme
 * colours and seeds 0 to 3 (`art-quality-measure.ts`), must stay within its group's thresholds
 * (unless waived until a named brief fixes it) and must not get worse than its golden by more
 * than the tolerance. `UPDATE_GOLDENS=1` accepts a measured change; the report tool
 * (`node tools/art-quality/index.ts`) lists what moved. No Minecraft file is read.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { BLOCKLOOM_RECIPE_IDS } from '../src/art/blockloom/style';
import {
  measureQuality,
  movedSinceGolden,
  pastBound,
  QUALITY_METRICS,
  type QualityMetric,
  type QualityMetricsFile,
  type QualityThresholdsFile,
  qualityCases,
  stableJson,
  thresholdFindings,
} from './art-quality-measure';

const here = dirname(fileURLToPath(import.meta.url));
const fixtures = join(here, 'fixtures', 'art-quality');
const metricsFile = join(fixtures, 'metrics.json');
const thresholdsFile = join(fixtures, 'thresholds.json');
const update = process.env.UPDATE_GOLDENS === '1';

const readJson = <T>(path: string): T => JSON.parse(readFileSync(path, 'utf8')) as T;

// Drawing and measuring every case takes 5 to 10 s.
const HEAVY_TIMEOUT = 120_000;

let measured: QualityMetricsFile;
const thresholds = readJson<QualityThresholdsFile>(thresholdsFile);

beforeAll(() => {
  measured = measureQuality();
  if (update) {
    mkdirSync(fixtures, { recursive: true });
    writeFileSync(metricsFile, stableJson(measured));
  }
}, HEAVY_TIMEOUT);

describe('the picture quality report', () => {
  it('measures every Blockloom recipe and every core material, and nothing of Classic', () => {
    const ids = Object.keys(measured.cases);
    // Every slot Blockloom draws since core 1.17.0 (B950): every slot but the lucky block.
    expect(ids.filter((id) => id.startsWith('blockloom/'))).toHaveLength(
      BLOCKLOOM_RECIPE_IDS.length,
    );
    expect(BLOCKLOOM_RECIPE_IDS).toHaveLength(100);
    // 96 materials, on side and top, in three finishes.
    expect(ids.filter((id) => id.startsWith('material/'))).toHaveLength(96 * 2 * 3);
    // The mob skins on the six preset models (B955).
    expect(ids.filter((id) => id.startsWith('skin/'))).toHaveLength(6);
    expect(qualityCases({ recipe: 'mob_skin' })).toHaveLength(6);
    expect(ids).toHaveLength(100 + 6 + 96 * 2 * 3);
    expect(qualityCases({ recipe: 'planks' }).map((entry) => entry.id)).toEqual([
      'blockloom/planks',
    ]);
    expect(qualityCases({ recipe: 'oak_planks' })).toHaveLength(6);
  });

  it('gives each case a number for every check that applies to it', () => {
    for (const [id, entry] of Object.entries(measured.cases)) {
      for (const metric of ['colours.fewest', 'values.spread', 'speckle.share'] as const) {
        expect(entry.metrics[metric], `${id} ${metric}`).toBeTypeOf('number');
      }
    }
    expect(measured.cases['blockloom/grass_side']?.metrics['seam.score']).toBeTypeOf('number');
    expect(measured.cases['blockloom/grass_top']?.metrics['coherence.overlap']).toBeTypeOf(
      'number',
    );
    expect(measured.cases['blockloom/dirt']?.metrics['coherence.overlap']).toBeUndefined();
    expect(measured.cases['blockloom/ore']?.metrics['tint.error']).toBeUndefined();
    expect(measured.cases['material/stone/side/balanced']?.metrics['tint.error']).toBeTypeOf(
      'number',
    );
  });

  it('keeps every case within its group thresholds, past them only where waived', () => {
    const open = thresholdFindings(measured, thresholds)
      .filter((finding) => finding.waiver === undefined)
      .map(
        (finding) =>
          `${finding.id} ${finding.metric} ${finding.value} past ${finding.bound} (${finding.group})`,
      );
    expect(open).toEqual([]);
  });

  it('has a threshold for every group and a waiver only where a case is past its bound', () => {
    const groups = new Set(Object.values(measured.cases).map((entry) => entry.group));
    expect([...groups].filter((group) => thresholds.groups[group] === undefined)).toEqual([]);
    const stale: string[] = [];
    for (const [id, metrics] of Object.entries(thresholds.waivers)) {
      const entry = measured.cases[id];
      for (const metric of Object.keys(metrics) as QualityMetric[]) {
        const value = entry?.metrics[metric];
        const bound = entry === undefined ? undefined : thresholds.groups[entry.group]?.[metric];
        if (value === undefined || bound === undefined || !pastBound(metric, value, bound)) {
          stale.push(`${id} ${metric}: within its bound now, remove the waiver`);
        }
      }
    }
    expect(stale).toEqual([]);
  });

  it('gets no worse than the goldens by more than the tolerance', () => {
    const golden = readJson<QualityMetricsFile>(metricsFile);
    const worse = movedSinceGolden(golden, measured, thresholds.tolerance)
      .filter((move) => move.pastTolerance)
      .map(
        (move) =>
          `${move.id} ${move.metric}: ${move.before ?? 'none'} -> ${move.after ?? 'none'} (${move.change})`,
      );
    expect(worse, 'run UPDATE_GOLDENS=1 to accept a measured change').toEqual([]);
    expect(golden.engineVersion).toBe(measured.engineVersion);
  });

  it('names a tolerance for every check', () => {
    for (const info of QUALITY_METRICS) expect(thresholds.tolerance[info.id]).toBeGreaterThan(0);
  });
});

describe('the comparisons', () => {
  const file = (value: number): QualityMetricsFile => ({
    version: 1,
    engineVersion: 'test',
    colours: [],
    seeds: [],
    cases: { 'blockloom/x': { group: 'blockloom:stone', metrics: { 'seam.score': value } } },
  });

  it('reads a bound as a floor or a ceiling by the check', () => {
    expect(pastBound('seam.score', 0.4, 0.5)).toBe(true);
    expect(pastBound('seam.score', 0.6, 0.5)).toBe(false);
    expect(pastBound('speckle.share', 0.2, 0.1)).toBe(true);
    expect(pastBound('speckle.share', 0.1, 0.1)).toBe(false);
  });

  it('tells a worse number past the tolerance from one within it', () => {
    const tolerance = { 'seam.score': 0.05 };
    expect(movedSinceGolden(file(0.6), file(0.58), tolerance)).toMatchObject([
      { change: 'worse', pastTolerance: false },
    ]);
    expect(movedSinceGolden(file(0.6), file(0.5), tolerance)).toMatchObject([
      { change: 'worse', pastTolerance: true },
    ]);
    expect(movedSinceGolden(file(0.6), file(0.7), tolerance)).toMatchObject([
      { change: 'better', pastTolerance: false },
    ]);
    expect(movedSinceGolden(file(0.6), file(0.6), tolerance)).toEqual([]);
  });

  it('finds a case past its bound and carries its waiver', () => {
    const limits: QualityThresholdsFile = {
      version: 1,
      groups: { 'blockloom:stone': { 'seam.score': 0.5 } },
      tolerance: {},
      waivers: { 'blockloom/x': { 'seam.score': 'B945' } },
    };
    expect(thresholdFindings(file(0.4), limits)).toMatchObject([
      { id: 'blockloom/x', metric: 'seam.score', bound: 0.5, waiver: 'B945' },
    ]);
    expect(thresholdFindings(file(0.5), limits)).toEqual([]);
  });
});
