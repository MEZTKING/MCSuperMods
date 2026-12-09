// Throwaway (B1138): gather the evidence of a scratch folder into results/. Console output goes to
// results/logs/<run>.txt with the scratch path masked; the timings of every run go to runs.json;
// the counters' and comparisons' JSON are copied as they are (their paths are relative already).
//
//   node --import ./register.mjs collect-results.ts <scratch folder> <results folder>
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';

const [scratch, results] = process.argv.slice(2) as [string, string];
mkdirSync(`${results}/logs`, { recursive: true });
const mask = (text: string) => text.split(scratch).join('<scratch>').replace(/\/tmp\/[^\s"':]*scratchpad/g, '<scratchpad>');

// Every run: its console output and its figures.
const runs: Record<string, unknown>[] = [];
for (const file of readdirSync(`${scratch}/out`).filter((f) => f.endsWith('.time')).sort()) {
  const name = file.slice(0, -5);
  const figures = Object.fromEntries(
    readFileSync(`${scratch}/out/${file}`, 'utf8')
      .trim()
      .split('\n')
      .map((l) => l.split(' ') as [string, string])
      .map(([k, v]) => [k, Number(v)]),
  );
  const log = mask(readFileSync(`${scratch}/out/${name}.log`, 'utf8').replace(/\r/g, '\n'));
  writeFileSync(`${results}/logs/${name}.txt`, log);
  const lines = log.split('\n').filter((l) => l.length > 0);
  const missing = (pattern: RegExp) => lines.filter((l) => pattern.test(l)).length;
  runs.push({
    run: name,
    firstLine: lines.find((l) => /^Converting from/.test(l)) ?? lines[0],
    lastLine: lines.filter((l) => !/%$/.test(l)).at(-1)?.slice(0, 120),
    ...figures,
    missingEntityKinds: missing(/^Missing entity mapping/),
    missingBlockKinds: missing(/^Missing block mapping/),
    missingBlockEntityKinds: missing(/^Missing block entity mapping/),
  });
}
const extra = existsSync(`${scratch}/res/runs-extra.json`) ? JSON.parse(readFileSync(`${scratch}/res/runs-extra.json`, 'utf8')) : {};
writeFileSync(`${results}/runs.json`, `${JSON.stringify({ note: 'wall_seconds and peak_rss_mb (the process\'s VmHWM, polled) are from scratch/run-chunker.sh; a 4-core, 16 GB shared Linux machine with other work running, so the times vary run to run', ...extra, runs }, null, 1)}\n`);

// The counters' output and the comparisons.
for (const file of readdirSync(`${scratch}/res`).filter((f) => f.endsWith('.json') && f !== 'runs-extra.json').sort()) {
  // The per-block-entity details of the sources are large and are all in the comparisons already.
  if (/-detail\.json$/.test(file)) continue;
  writeFileSync(`${results}/${file}`, mask(readFileSync(`${scratch}/res/${file}`, 'utf8')));
}
for (const file of readdirSync(`${scratch}/out`).filter((f) => f.endsWith('.stamps.json'))) cpSync(`${scratch}/out/${file}`, `${results}/${file}`);
// What was put into each world.
for (const [dir, name] of [['a263', 'exhibit-26.3-truth.json'], ['a264', 'exhibit-26.4-truth.json'], ['fab', 'project-world-truth.json']] as const) {
  if (existsSync(`${scratch}/${dir}/truth.json`)) writeFileSync(`${results}/${name}`, mask(readFileSync(`${scratch}/${dir}/truth.json`, 'utf8')));
}
for (const file of ['formats.txt', 'wq1-jar.txt', 'wq7-states.txt', 'open-264-upgrade.txt']) if (existsSync(`${scratch}/res/${file}`)) cpSync(`${scratch}/res/${file}`, `${results}/${file}`);
console.log(`${runs.length} runs; ${readdirSync(results).length} files in results/, ${readdirSync(`${results}/logs`).length} logs`);
