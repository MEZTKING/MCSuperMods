/**
 * The B1288 spike's collector (ADR 0154; `docs/PLAN-datapack-performance.md`): turns the `[msm_perf_probe] <key> =
 * <value>` lines of `PerfProbeTest`'s server logs into `measurements.json` beside this file. Only numbers are kept
 * (times in microseconds or milliseconds, counts, results); the `note` lines (the game's answers in words, file
 * names) are printed for the README and never written.
 *
 *   node docs/reference/spikes/b1288/collect.ts mc-26.3=<run 1 log> mc-26.3=<run 2 log> mc-26.4=<log> ...
 *
 * Each target gets its runs in order and, per key, the median over the runs (`median`). Node >= 22.18 strips types.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const LINE = /\[msm_perf_probe\] (note )?(\S+) = (.*)$/;

type Readings = Record<string, number>;

async function readRun(file: string): Promise<{ readings: Readings; notes: string[] }> {
  const readings: Readings = {};
  const notes: string[] = [];
  for (const line of (await readFile(file, 'utf8')).split('\n')) {
    const m = LINE.exec(line);
    if (m === null) continue;
    const [, note, key, value] = m;
    if (note !== undefined) {
      notes.push(`${key} = ${value}`);
      continue;
    }
    const n = Number(value);
    if (value.trim() === '' || !Number.isFinite(n)) continue;
    // The warm-up pass is not kept; nor are the line counts of the profile's other files.
    if (key.startsWith('warm.') || /\.entry\d+\.lines$/.test(key)) continue;
    if (key.endsWith('naming_lines') && n === 0) continue;
    readings[key] = n;
  }
  return { readings, notes };
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function sortKeys(readings: Readings): Readings {
  return Object.fromEntries(Object.entries(readings).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}

async function main(): Promise<void> {
  const byTarget = new Map<string, Readings[]>();
  for (const arg of process.argv.slice(2)) {
    const at = arg.indexOf('=');
    if (at < 0) throw new Error(`expected <target>=<log file>, got ${arg}`);
    const target = arg.slice(0, at);
    const { readings, notes } = await readRun(arg.slice(at + 1));
    if (readings['probe.done'] !== 1) throw new Error(`${arg}: the probe did not finish (no probe.done)`);
    for (const note of notes) console.log(`${target} note ${note}`);
    const runs = byTarget.get(target) ?? [];
    runs.push(readings);
    byTarget.set(target, runs);
  }
  const out: Record<string, { median: Readings; runs: Readings[] }> = {};
  for (const [target, runs] of [...byTarget].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const keys = new Set(runs.flatMap((r) => Object.keys(r)));
    const mid: Readings = {};
    for (const key of keys) {
      const values = runs.map((r) => r[key]).filter((v) => v !== undefined);
      mid[key] = Math.round(median(values) * 100) / 100;
    }
    out[target] = { median: sortKeys(mid), runs: runs.map(sortKeys) };
  }
  const file = join(HERE, 'measurements.json');
  await writeFile(file, `${JSON.stringify(out, null, 2)}\n`);
  console.log(`wrote ${file}`);
}

await main();
