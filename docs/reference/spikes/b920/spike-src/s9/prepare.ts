/**
 * B920 S9: writes the worker's input to a scratch file (never the repo): vanilla's worldgen folders read in memory
 * from the Loom cache's client jar, and the spike pack's designs as project file maps. One design per "state"; the
 * states of one land kind share ids (the hi design's files renamed onto the base design's ids), so a state change
 * is one control changed under the same ids, as the Studio would do while dragging.
 *
 *   node prepare.ts <pack dir data/b920> <jar> <out.json>
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { readJarWorldgen } from '../../../../../../packages/terrain/test/vanilla-jar.ts';

const [packData, jar, out] = process.argv.slice(2) as [string, string, string];
const files: { rel: string; text: string }[] = [];
const walk = (d: string) => {
  for (const n of readdirSync(d)) {
    const p = join(d, n);
    if (statSync(p).isDirectory()) walk(p);
    else if (n.endsWith('.json')) files.push({ rel: relative(packData, p), text: readFileSync(p, 'utf8') });
  }
};
walk(packData);
const FOLDERS = ['worldgen/noise_settings', 'worldgen/density_function', 'worldgen/noise', 'worldgen/biome', 'dimension_type', 'dimension'];
/** The files of one design, renamed onto `as` (same ids as that design). */
function design(name: string, as = name): Record<string, Record<string, unknown>> {
  const map: Record<string, Record<string, unknown>> = {};
  for (const f of files) {
    const folder = FOLDERS.find((k) => f.rel.startsWith(`${k}/`));
    if (!folder) continue;
    const path = f.rel.slice(folder.length + 1, -5);
    const mine = path === name || path.startsWith(`${name}/`);
    const shared = folder === 'worldgen/biome' || folder === 'dimension_type' || path.startsWith('shared/');
    if (!mine && !shared) continue;
    const id = `b920:${path.replace(name, as)}`;
    (map[folder] ??= {})[id] = JSON.parse(f.text.split(`b920:${name}/`).join(`b920:${as}/`).split(`b920:${name}"`).join(`b920:${as}"`));
  }
  return map;
}
const states = {
  msm_base: design('msm_base'),
  msm_land_hi: design('msm_land_hi', 'msm_base'),
  msm_mountains_hi: design('msm_mountains_hi', 'msm_base'),
  msm_biome_size_hi: design('msm_biome_size_hi', 'msm_base'),
  mc_base: design('mc_base'),
  mc_warm: design('mc_warm', 'mc_base'),
  mc_amplified: design('mc_amplified', 'mc_base'),
  mix_twenty: design('mix_twenty'),
};
writeFileSync(out, JSON.stringify({ vanilla: readJarWorldgen(jar), states }));
console.log('states', Object.keys(states).map((k) => `${k}:${Object.values(states[k as keyof typeof states]).reduce((a, m) => a + Object.keys(m).length, 0)}`).join(' '));
