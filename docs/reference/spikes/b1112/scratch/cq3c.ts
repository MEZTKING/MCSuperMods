// Throwaway (B1112, CQ3 method check): the chunk route for renames. Full chunks of a closed world are
// given old block names and stamped with the data version of a release that had those names (all in
// the 1.18 chunk layout, data version 2860 or above); the server loads them (no neighbour updates, so
// lone door halves stay) and the blocks are checked in game and read back from the save.
import { NbtInt } from 'deepslate/nbt';
import { ANY, DONE, start, stop } from './server.ts';
import { batch } from './batch.ts';
import { putChunk, readRegion, writeBlocks, writeRegion } from './writer.ts';
import { writeFile } from 'node:fs/promises';

const version = process.argv[2] ?? '26.3';
const dir = `/tmp/claude-0/s/250447040010/scratchpad/b1112-runs/writer-${version}`;
const ow = `${dir}/world/dimensions/minecraft/overworld`;
const cases: { cx: number; dv: number; release: string; names: string[]; expect: string[] }[] = [
  { cx: 1, dv: 2975, release: '1.18.2', names: ['minecraft:grass_path', 'minecraft:grass', 'minecraft:oak_door[facing=north,half=lower,hinge=left,open=false,powered=false]', 'minecraft:stone_slab[type=bottom,waterlogged=false]'], expect: ['minecraft:dirt_path', 'minecraft:short_grass', 'minecraft:oak_door[facing=north,half=lower,hinge=left,open=false,powered=false]', 'minecraft:stone_slab[type=bottom,waterlogged=false]'] },
  { cx: 2, dv: 3578, release: '1.20.2', names: ['minecraft:grass', 'minecraft:chain[axis=y,waterlogged=false]'], expect: ['minecraft:short_grass', 'minecraft:iron_chain[axis=y,waterlogged=false]'] },
  { cx: 3, dv: 4440, release: '1.21.8', names: ['minecraft:chain[axis=x,waterlogged=false]', 'minecraft:short_grass'], expect: ['minecraft:iron_chain[axis=x,waterlogged=false]', 'minecraft:short_grass'] },
];
const CZ = 4;
const region = await readRegion(`${ow}/region/r.0.0.mca`);
const mode = { light: 'all' as const, isLightOn: 0 as const, heightmaps: 'drop' as const, style: 'Name' as const };
for (const c of cases) {
  const chunk = region.findChunk(c.cx, CZ)?.getRoot();
  if (!chunk) throw new Error(`no chunk ${c.cx},${CZ}`);
  writeBlocks(chunk, c.names.map((n, i) => [c.cx * 16 + i * 2, -60, CZ * 16 + 4, n]), mode);
  chunk.set('DataVersion', new NbtInt(c.dv));
  if (chunk.has('status')) { const st = chunk.getString('status'); chunk.delete('status'); chunk.set('Status', new (await import('deepslate/nbt')).NbtString(st)); }
  putChunk(region, c.cx, CZ, chunk);
}
await writeRegion(`${ow}/region/r.0.0.mca`, region);
const s = start(dir);
await s.waitFor(DONE, 0, 300);
await s.run(`forceload add 0 ${CZ * 16} 63 ${CZ * 16 + 15}`, ANY);
await new Promise((r) => setTimeout(r, 2000));
const results = [];
for (const c of cases) {
  const a = await batch(s, c.expect.map((e, i) => `execute if block ${c.cx * 16 + i * 2} -60 ${CZ * 16 + 4} ${e}`), /Test (passed|failed)|not loaded/);
  results.push({ release: c.release, dataVersion: c.dv, checks: c.names.map((n, i) => ({ written: n, expected: c.expect[i], answer: a[i]?.replace(/^.*?chat: /, '') })) });
}
await stop(s);
const problems = s.lines.filter((l) => /\/(WARN|ERROR)\]/.test(l) && !/OFFLINE|authenticate|hackers|online-mode|No key layers/.test(l)).map((l) => l.replace(/^.*?\]: /, ''));
await writeFile(`/tmp/claude-0/s/250447040010/scratchpad/wt-b1112/docs/reference/spikes/b1112/results/cq3-chunk-route-${version}.json`, JSON.stringify({ version, results, problems }, null, 1));
console.log(JSON.stringify({ results, problems }, null, 1));
