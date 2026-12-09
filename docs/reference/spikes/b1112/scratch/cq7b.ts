// Throwaway (B1112, CQ7 follow-up): the same as cq4to7's groups F and F2 in a normal (noise) world.
// A house is written into chunks below full status, once high in the air (floor y 200) and once
// low (floor y 0, inside the land); the server then finishes those chunks and the save is read back.
import { rm, writeFile } from 'node:fs/promises';
import { DONE, ANY, prepare, start, stop } from './server.ts';
import { batch } from './batch.ts';
import { type Block, house, putChunk, readRegion, writeBlocks, writeRegion } from './writer.ts';

const version = process.argv[2] ?? '26.3';
const dir = `/tmp/claude-0/s/250447040010/scratchpad/b1112-runs/noise-${version}`;
const ow = `${dir}/world/dimensions/minecraft/overworld`;
await rm(dir, { recursive: true, force: true });
await prepare(dir, version, { 'level-type': 'minecraft\\:normal', 'level-seed': '2', 'generate-structures': 'true' });
let s = start(dir);
await s.waitFor(DONE, 0, 300);
await stop(s);
const ORDER = ['empty', 'structure_starts', 'structure_references', 'biomes', 'noise_biomes', 'noise', 'surface', 'carvers', 'features', 'initialize_light', 'light', 'spawn', 'full'];
const picked = new Map<string, { cx: number; cz: number; status: string; path: string }>();
const counts: Record<string, number> = {};
for (const [rx, rz] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) {
  const path = `${ow}/region/r.${rx}.${rz}.mca`;
  let region;
  try { region = await readRegion(path); } catch { continue; }
  for (const [cx, cz] of region.getChunkPositions()) {
    const root = region.findChunk(cx, cz)?.getRoot();
    const status = (root?.has('Status') ? root.getString('Status') : (root?.getString('status') ?? '')).replace('minecraft:', '');
    counts[status] = (counts[status] ?? 0) + 1;
    const ys = (root?.getList('sections').getItems() ?? []).map((x) => (x.isCompound() ? x.getNumber('Y') : 99));
    if (status !== 'full' && ys.includes(0) && ys.includes(12) && !picked.has(status)) picked.set(status, { cx: rx * 32 + cx, cz: rz * 32 + cz, status, path });
  }
}
const shift = (b: Block[], dy: number): Block[] => b.map(([x, y, z, st]) => [x, y + dy, z, st]);
const mode = { light: 'drop' as const, isLightOn: 0 as const, heightmaps: 'drop' as const, style: 'game' as const };
const written: { status: string; cx: number; cz: number; high: Block[]; low: Block[] }[] = [];
for (const p of picked.values()) {
  const region = await readRegion(p.path);
  const chunk = region.findChunk(p.cx & 31, p.cz & 31)?.getRoot();
  if (!chunk) continue;
  const all = house(p.cx * 16, p.cz * 16);
  const high = shift(all, 260), low = shift(all, 60);
  writeBlocks(chunk, [...high, ...low], mode);
  putChunk(region, p.cx, p.cz, chunk);
  await writeRegion(p.path, region);
  written.push({ status: p.status, cx: p.cx, cz: p.cz, high, low });
}
s = start(dir);
await s.waitFor(DONE, 0, 300);
for (const w of written) await s.run(`forceload add ${w.cx * 16} ${w.cz * 16}`, ANY);
await new Promise((r) => setTimeout(r, 4000));
const results: Record<string, unknown> = {};
for (const w of written) {
  const check = async (blocks: Block[]) => {
    const a = await batch(s, blocks.map(([x, y, z, st]) => `execute if block ${x} ${y} ${z} ${st}`), /Test (passed|failed)|not loaded/);
    const bad = blocks.filter((_, i) => !/passed/.test(a[i] ?? ''));
    return { kept: `${blocks.length - bad.length} of ${blocks.length}`, notAirLost: bad.filter((b) => b[3] !== 'minecraft:air').length, airFilled: bad.filter((b) => b[3] === 'minecraft:air').length };
  };
  results[w.status] = { chunk: [w.cx, w.cz], high: await check(w.high), low: await check(w.low) };
}
await stop(s);
const out = { version, statusCounts: counts, results };
await writeFile(`/tmp/claude-0/s/250447040010/scratchpad/wt-b1112/docs/reference/spikes/b1112/results/cq7-noise-${version}.json`, JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
