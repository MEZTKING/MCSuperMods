/**
 * The picture quality report's command line (ADR 0140 D9): parses the arguments, measures the
 * cases, compares them with the goldens and thresholds and writes the sheets, `report.md` and
 * `metrics.json`.
 *
 * @packageDocumentation
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  measureQuality,
  movedSinceGolden,
  QualityDrawings,
  type QualityMetricsFile,
  type QualityThresholdsFile,
  qualityCases,
  stableJson,
  thresholdFindings,
} from '../../packages/plugins/library/test/art-quality-measure.ts';
import { buildReport } from './report.ts';
import { materialsSheet, recipesSheet } from './sheet.ts';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

/** Where the sheets are kept in the repository (ADR 0140 D9), and the default `--out`. */
export const DEFAULT_OUT = join(ROOT, 'docs', 'reference', 'art', 'quality');

/** The goldens and thresholds of `art-quality.test.ts`. */
export const FIXTURES = join(
  ROOT,
  'packages',
  'plugins',
  'library',
  'test',
  'fixtures',
  'art-quality',
);

/** The parsed command line. */
export interface Arguments {
  readonly out: string;
  readonly recipe?: string;
}

/** Parses the arguments, or returns a sentence saying what is wrong. */
export function parseArguments(args: readonly string[]): Arguments | string {
  let out = DEFAULT_OUT;
  let recipe: string | undefined;
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    const value = args[i + 1];
    if (arg === '--out' || arg === '--recipe') {
      if (value === undefined || value.startsWith('--')) return `${arg} needs a value.`;
      i += 1;
      if (arg === '--out') out = resolve(value);
      else recipe = value;
    } else {
      return `Unknown argument ${arg}.`;
    }
  }
  return { out, ...(recipe === undefined ? {} : { recipe }) };
}

function readJson<T>(path: string): T | undefined {
  return existsSync(path) ? (JSON.parse(readFileSync(path, 'utf8')) as T) : undefined;
}

const USAGE = 'Usage: node tools/art-quality/index.ts [--out <dir>] [--recipe <id>]';

/** Runs the tool; returns the exit code. */
export function main(args: readonly string[]): number {
  const parsed = parseArguments(args);
  if (typeof parsed === 'string') {
    console.error(`${parsed}\n${USAGE}`);
    return 2;
  }
  const started = performance.now();
  const cases = qualityCases({ recipe: parsed.recipe });
  if (cases.length === 0) {
    console.error(`No recipe or material is called ${parsed.recipe}.`);
    return 2;
  }
  const drawings = new QualityDrawings(cases);
  const measured = measureQuality(cases, drawings);
  const thresholds = readJson<QualityThresholdsFile>(join(FIXTURES, 'thresholds.json'));
  const golden = readJson<QualityMetricsFile>(join(FIXTURES, 'metrics.json'));
  const findings = thresholds === undefined ? [] : thresholdFindings(measured, thresholds);
  const narrowed = parsed.recipe !== undefined;
  const moved =
    golden === undefined
      ? []
      : movedSinceGolden(golden, measured, thresholds?.tolerance ?? {}, !narrowed);
  mkdirSync(parsed.out, { recursive: true });
  const sheets: string[] = [];
  if (cases.some((entry) => entry.engine !== 'material')) {
    writeFileSync(join(parsed.out, 'recipes.png'), recipesSheet(cases, drawings).png);
    sheets.push('recipes.png');
  }
  if (cases.some((entry) => entry.engine === 'material')) {
    writeFileSync(join(parsed.out, 'materials.png'), materialsSheet(cases, drawings).png);
    sheets.push('materials.png');
  }
  const selection = narrowed ? `recipe ${parsed.recipe}` : undefined;
  writeFileSync(
    join(parsed.out, 'report.md'),
    buildReport({ measured, thresholds, golden, findings, moved, sheets, selection }),
  );
  writeFileSync(join(parsed.out, 'metrics.json'), stableJson(measured));
  const seconds = ((performance.now() - started) / 1000).toFixed(1);
  const open = findings.filter((finding) => finding.waiver === undefined).length;
  console.log(
    `Measured ${cases.length} cases in ${seconds} s: ${findings.length} past a threshold ` +
      `(${open} not waived), ${moved.length} numbers moved since the goldens. ` +
      `Wrote ${[...sheets, 'report.md', 'metrics.json'].join(', ')} to ${relative(process.cwd(), parsed.out) || '.'}.`,
  );
  return 0;
}
