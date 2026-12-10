/**
 * The command line of the coverage check: loads the built-in plugins, the built-in targets and
 * `reasons.json`, prints the table (or `--json`) and the problems, and returns the exit code.
 *
 * @packageDocumentation
 */

import { readFile } from 'node:fs/promises';
import { builtInTargets } from '@msm/targets';
import { builtInPlugins } from '../../app/src/renderer/src/plugins/built-in.ts';
import {
  type CoverageResult,
  checkCoverage,
  formatTable,
  loadTargetInput,
  type Reason,
  reasonCounts,
} from './check.ts';

/** The reasons file beside this module. */
export const REASONS_URL = new URL('./reasons.json', import.meta.url);

/** Reads `reasons.json`. */
export async function readReasons(): Promise<Reason[]> {
  const parsed = JSON.parse(await readFile(REASONS_URL, 'utf8')) as { reasons: Reason[] };
  return parsed.reasons;
}

/** Runs the check over every built-in target and plugin. */
export async function runCoverage(): Promise<CoverageResult> {
  const inputs = await Promise.all(builtInTargets.map((bundle) => loadTargetInput(bundle)));
  return checkCoverage(inputs, builtInPlugins, await readReasons());
}

/** The problems of a result, one line each. */
export function problemLines(result: CoverageResult): string[] {
  return [
    ...result.unexplained.map((entry) => `No kind and no reason: ${entry}`),
    ...result.stale.map((entry) => `Reason no longer needed (gone or now matched): ${entry}`),
    ...result.invalid.map((line) => `Bad reason: ${line}`),
  ];
}

/** Runs the command; returns the exit code (0 clean, 1 problems, 2 bad arguments). */
export async function main(argv: readonly string[]): Promise<number> {
  const json = argv.includes('--json');
  const unknown = argv.filter((arg) => arg !== '--json');
  if (unknown.length > 0) {
    console.error(
      `Unknown argument ${unknown[0]}.\nUsage: node tools/coverage-check/index.ts [--json]`,
    );
    return 2;
  }
  const result = await runCoverage();
  const problems = problemLines(result);
  if (json) {
    console.log(JSON.stringify({ ...result, counts: reasonCounts(result.rows) }, null, 2));
  } else {
    console.log(formatTable(result));
    console.log('');
    for (const [target, counts] of Object.entries(reasonCounts(result.rows))) {
      const parts = Object.entries(counts).map(([reason, count]) => `${reason} ${count}`);
      console.log(`${target}: ${parts.join(', ')}`);
    }
    for (const line of problems) console.log(line);
  }
  return problems.length === 0 ? 0 : 1;
}
