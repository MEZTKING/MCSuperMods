/**
 * B1030 spike (throwaway): the overworld designs of S24, S25 and S28, lowered by the worldgen plugin's own
 * `lowerWorldDesign` (never edited here) into a scratch pack, namespace `b1030ow`:
 *
 * - S24 and S25 (carvers): Blank, Blank with caves many, a land kind of my own without and with carvers, and
 *   `c_board`, two lands of my own (carvers on and off) whose preset's biome source is rewritten after the lowering
 *   to a checkerboard of 512-block squares (the neighbour reading of S25).
 * - S28 (wider ranges): How tall are the mountains on Blank (`m_b_<top>`) and on a mountain world (`m_m_<top>`), and
 *   How jagged on the mountain world (`j_<jagged>`). After the lowering every `b1030ow:<id>/noise/` id is rewritten to
 *   `b1030ow:shared/noise/` so that all variants share their noises' random fields (one pack, as B928's groups).
 *
 * Usage (from the repository root): node docs/reference/spikes/b1030/spike-src/lower_overworld.ts <out dir> <target id>
 */
import '../../../../../tools/shared/workspace-hooks.ts';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const packages = join(here, '..', '..', '..', '..', '..', 'packages');
const worldgen = await import(join(packages, 'plugins/worldgen/src/index.ts'));
const { builtInTargets } = await import(join(packages, 'targets/all/src/index.ts'));
const { outputFileBytes } = await import(join(packages, 'exporters/src/contents.ts'));

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
type JsonObject = { [key: string]: Json };
interface OutputFile {
  path: string;
  contents: Json | Uint8Array;
  layer: string;
  merge?: string;
}

const [out, targetId] = process.argv.slice(2);
if (!out || !targetId) throw new Error('usage: lower_overworld.ts <out dir> <target id>');
const target = builtInTargets.find((b: { target: { id: string } }) => b.target.id === targetId)?.target;
if (!target) throw new Error(`no target ${targetId}`);

const NS = 'b1030ow';
const BLANK = worldgen.WORLD_DESIGN_BLANK as JsonObject;

function merge(base: Json, over: Json): Json {
  if (typeof base === 'object' && base !== null && !Array.isArray(base) && typeof over === 'object' && over !== null && !Array.isArray(over)) {
    const o: JsonObject = { ...base };
    for (const [k, v] of Object.entries(over)) o[k] = merge(base[k] ?? null, v);
    return o;
  }
  return structuredClone(over);
}
const blank = (changes: JsonObject = {}): JsonObject => merge(structuredClone(BLANK), changes) as JsonObject;

const MOUNTAINS: JsonObject = {
  land_and_sea: { continents: { how_much_land: 0.35 } },
  hills_and_mountains: { mountain_top: 290 },
};
const ownLand = (lands: JsonObject[], list: JsonObject[]): JsonObject =>
  blank({
    land_and_sea: { continents: { how_much_land: 0.35 } },
    biomes: { layout: 'mix', list, sea_biomes: false },
    lands,
  });
const land = (id: string, carvers: boolean): JsonObject => ({ id, name: id, look: 'plains', carvers, ores: { diamond: 'normal' } });

interface Design {
  id: string;
  group: 'carvers' | 'mountains';
  about: string;
  control?: string;
  value?: number;
  base?: string;
  data: JsonObject;
}
const designs: Design[] = [
  { id: 'c_blank', group: 'carvers', about: 'Blank', data: blank() },
  { id: 'c_caves', group: 'carvers', about: 'Blank with caves many (1)', data: blank({ underground: { caves: 1 } }) },
  { id: 'c_own_off', group: 'carvers', about: 'A land kind of my own without carvers', data: ownLand([land('deep', false)], [{ land: 'deep', share: 100 }]) },
  {
    id: 'c_own_off_dry',
    group: 'carvers',
    about: 'A land kind of my own without carvers and without rivers (the control: no carver anywhere)',
    data: merge(ownLand([land('deep', false)], [{ land: 'deep', share: 100 }]), { hills_and_mountains: { rivers: 'none' } }) as JsonObject,
  },
  { id: 'c_own_on', group: 'carvers', about: 'A land kind of my own with carvers', data: ownLand([land('deep', true)], [{ land: 'deep', share: 100 }]) },
  {
    id: 'c_board',
    group: 'carvers',
    about: 'Two lands of my own, carvers on and off, on a checkerboard of 512-block squares',
    data: ownLand([land('on', true), land('off', false)], [{ land: 'on', share: 50 }, { land: 'off', share: 50 }]),
  },
];
for (const top of [60, 110, 200, 290, 350, 400, 520, 640]) {
  designs.push({ id: `m_b_${top}`, group: 'mountains', control: 'mountain_top', value: top, base: 'blank', about: `Blank, mountain_top ${top}`, data: blank({ hills_and_mountains: { mountain_top: top } }) });
  designs.push({ id: `m_m_${top}`, group: 'mountains', control: 'mountain_top', value: top, base: 'mountains', about: `Mountain world, mountain_top ${top}`, data: blank({ ...MOUNTAINS, hills_and_mountains: { mountain_top: top } }) });
}
for (const jagged of [0, 0.6, 3, 6, 10, 16]) {
  const id = `j_${String(jagged).replace('.', 'p')}`;
  designs.push({ id, group: 'mountains', control: 'jagged', value: jagged, base: 'mountains', about: `Mountain world, jagged ${jagged}`, data: blank({ ...MOUNTAINS, hills_and_mountains: { mountain_top: 290, jagged } }) });
  designs.push({ id: `jb_${String(jagged).replace('.', 'p')}`, group: 'mountains', control: 'jagged', value: jagged, base: 'blank', about: `Blank, jagged ${jagged}`, data: blank({ hills_and_mountains: { jagged } }) });
}

const sortKeys = (v: unknown): unknown => {
  if (Array.isArray(v)) return v.map(sortKeys);
  if (typeof v === 'object' && v !== null) {
    return Object.fromEntries(Object.keys(v as object).sort().map((k) => [k, sortKeys((v as Record<string, unknown>)[k])]));
  }
  return v;
};
const text = (v: unknown) => `${JSON.stringify(sortKeys(v), null, 2)}\n`;
async function put(path: string, data: string | Uint8Array) {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, data);
}

const files = new Map<string, string>();
const tags = new Map<string, Set<string>>();
for (const d of designs) {
  const el = { data: d.data, formatVersion: 1, id: `${NS}:${d.id}`, kind: worldgen.WORLD_DESIGN_KIND_ID, meta: { createdAt: '2026-12-07T00:00:00.000Z' } };
  for (const f of worldgen.lowerWorldDesign(el, target) as OutputFile[]) {
    if (f.layer !== 'datapack') continue;
    if (f.merge === 'tag') {
      const s = tags.get(f.path) ?? new Set<string>();
      for (const v of (f.contents as { values: string[] }).values) s.add(v);
      tags.set(f.path, s);
      continue;
    }
    let body = new TextDecoder().decode(outputFileBytes(f));
    let path = f.path;
    if (d.group === 'mountains') {
      body = body.replaceAll(`${NS}:${d.id}/noise/`, `${NS}:shared/noise/`);
      path = path.replace(`worldgen/noise/${d.id}/noise/`, 'worldgen/noise/shared/noise/');
    }
    if (d.id === 'c_board' && path.endsWith(`world_preset/${d.id}.json`)) {
      const preset = JSON.parse(body);
      const ow = preset.dimensions['minecraft:overworld'];
      ow.generator.biome_source = { type: 'minecraft:checkerboard', scale: 5, biomes: [`${NS}:c_board/on`, `${NS}:c_board/off`] };
      body = text(preset);
    }
    const prev = files.get(path);
    if (prev !== undefined && prev !== body) throw new Error(`two different files at ${path}`);
    files.set(path, body);
  }
}
for (const [path, values] of tags) files.set(path, text({ replace: false, values: [...values].sort() }));
// The twin levels' biome (B1030SpikeTest): the land kind without carvers, under an id of its own.
const plain = files.get(`data/${NS}/worldgen/biome/c_own_off/deep.json`);
if (plain === undefined) throw new Error('no c_own_off biome');
files.set(`data/${NS}/worldgen/biome/nocarve.json`, plain);
for (const [path, body] of files) await put(join(out, ...path.split('/')), body);
await put(join(out, 'overworld.json'), text({ target: targetId, designs }));
console.log(`${files.size} files, ${designs.length} designs in ${out}`);
