/**
 * B1030 S27: writes the worker's input to a scratch file (never the repo): vanilla's worldgen folders read in memory
 * from the Loom cache's client jar, the overworld pack's Blank design (`b1030ow:c_blank`) as a project file map, and
 * the three overworld carver files from the same jar.
 *
 *   node prepare.ts <overworld pack data dir> <jar> <out.json>
 */
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { readJarWorldgen } from '../../../../../../packages/terrain/test/vanilla-jar.ts';

const [data, jar, out] = process.argv.slice(2) as [string, string, string];
const FOLDERS = ['worldgen/noise_settings', 'worldgen/density_function', 'worldgen/noise', 'worldgen/biome', 'worldgen/world_preset', 'dimension_type'];
const project: Record<string, Record<string, unknown>> = {};
const walk = (ns: string, dir: string) => {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) {
      walk(ns, p);
      continue;
    }
    const rel = relative(join(data, ns), p);
    const folder = FOLDERS.find((f) => rel.startsWith(`${f}/`));
    if (!folder) continue;
    const path = rel.slice(folder.length + 1, -5);
    if (!(path === 'c_blank' || path.startsWith('c_blank/') || path === 'nocarve')) continue;
    (project[folder] ??= {})[`${ns}:${path}`] = JSON.parse(readFileSync(p, 'utf8'));
  }
};
walk('b1030ow', join(data, 'b1030ow'));
const carvers = ['cave', 'cave_extra_underground', 'canyon'].map((c) =>
  JSON.parse(execFileSync('unzip', ['-p', jar, `data/minecraft/worldgen/carver/${c}.json`], { encoding: 'utf8' })),
);
writeFileSync(out, JSON.stringify({ vanilla: readJarWorldgen(jar), project, carvers }));
console.log('project files', Object.values(project).reduce((a, m) => a + Object.keys(m).length, 0));
