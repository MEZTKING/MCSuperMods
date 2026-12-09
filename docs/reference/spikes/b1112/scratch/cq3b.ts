// Throwaway (B1112, CQ2 and CQ3 follow-up): 1.12 named block states (the form a pre-1.13 structure
// template or a Sponge v1 file names its blocks in) in a template stamped with 1.12.2's data version
// (1343), and names that a later release gave to another block (stone_slab) stamped with 1.13.2's
// (1631). The server places the templates, saves, and the save is read back.
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { NbtFile } from 'deepslate/nbt';
import { DONE, ANY, prepare, start, stop } from './server.ts';
import { batch } from './batch.ts';
import { templateBytes } from './template.ts';
import { readChunkNbt } from './nbtutil.ts';
import { parseChunk, sectionIndexAt } from '../../../../../packages/interop/src/world/chunk.ts';

const version = process.argv[2] ?? '26.3';
const fmt = version === '26.3' ? 121 : 126;
const groups: { label: string; dv: number; names: string[] }[] = [
  { label: '1.12.2 named states', dv: 1343, names: [
    'minecraft:stone[variant=granite]', 'minecraft:log[axis=x,variant=birch]', 'minecraft:log2[axis=y,variant=dark_oak]', 'minecraft:planks[variant=spruce]',
    'minecraft:wool[color=red]', 'minecraft:stained_hardened_clay[color=blue]', 'minecraft:stone_slab[half=bottom,variant=stone]', 'minecraft:stone_slab[half=top,variant=cobblestone]',
    'minecraft:double_stone_slab[seamless=false,variant=stone]', 'minecraft:red_flower[type=allium]', 'minecraft:tallgrass[type=tall_grass]', 'minecraft:grass[snowy=false]',
    'minecraft:lit_furnace[facing=east]', 'minecraft:wooden_door[facing=east,half=lower,hinge=left,open=false,powered=false]', 'minecraft:fence[east=false,north=false,south=false,west=false]',
    'minecraft:stained_glass[color=lime]', 'minecraft:leaves[check_decay=false,decayable=true,variant=jungle]', 'minecraft:monster_egg[variant=stone_brick]', 'minecraft:standing_sign[rotation=4]',
    'minecraft:double_plant[facing=north,half=lower,variant=paeonia]', 'minecraft:quartz_block[variant=chiseled]', 'minecraft:sandstone[type=smooth_sandstone]', 'minecraft:silver_glazed_terracotta[facing=north]',
  ] },
  { label: '1.13.2 names later given to another block', dv: 1631, names: [
    'minecraft:stone_slab[type=bottom,waterlogged=false]', 'minecraft:stone_slab[type=double,waterlogged=false]', 'minecraft:sign[rotation=4,waterlogged=false]', 'minecraft:wall_sign[facing=east,waterlogged=false]',
  ] },
  { label: '1.14.4 names', dv: 1976, names: ['minecraft:stone_slab[type=bottom,waterlogged=false]', 'minecraft:smooth_stone_slab[type=bottom,waterlogged=false]', 'minecraft:oak_sign[rotation=4,waterlogged=false]'] },
];

const dir = `/tmp/claude-0/s/250447040010/scratchpad/b1112-runs/named-${version}`;
const pack = `${dir}/world/datapacks/b1112`;
await rm(dir, { recursive: true, force: true });
await prepare(dir, version);
await mkdir(`${pack}/data/b/structure`, { recursive: true });
await writeFile(`${pack}/pack.mcmeta`, JSON.stringify({ pack: { description: 'b1112', min_format: [fmt, 0], max_format: [fmt, 0] } }));
for (const [gi, g] of groups.entries()) {
  const blocks = g.names.flatMap((n, i) => [
    { pos: [i * 2, 1, 0] as [number, number, number], state: n },
    { pos: [i * 2, 0, 0] as [number, number, number], state: 'minecraft:dirt' },
  ]);
  await writeFile(`${pack}/data/b/structure/n${gi}.nbt`, templateBytes(g.dv, [g.names.length * 2, 2, 1], blocks, [], 'Name'));
}
const s = start(dir);
await s.waitFor(DONE, 0, 300);
await s.run(`forceload add 0 0 64 ${groups.length * 4}`, ANY);
await new Promise((r) => setTimeout(r, 2000));
const answers = await batch(s, groups.map((_, gi) => `place template b:n${gi} 0 -60 ${gi * 4}`), /Loaded template|System chat: (?!Marked)|not loaded|Failed/);
await s.run('save-all flush', /Saved the game/, 60);
await stop(s);
const problems = s.lines.filter((l) => /\/(WARN|ERROR)\]/.test(l) && !/OFFLINE|authenticate|hackers|online-mode|No key layers/.test(l)).map((l) => l.replace(/^.*?\]: /, ''));
const ow = `${dir}/world/dimensions/minecraft/overworld`;
const chunks = await Promise.all([0, 1, 2].map(async (cx) => parseChunk(new NbtFile('', (await readChunkNbt(`${ow}/region`, cx, 0))!, 'none', false, undefined).write())));
const stateAt = (x: number, y: number, z: number) => {
  const sec = chunks[x >> 4]?.sections.get(y >> 4);
  return sec ? (sec.palette[sectionIndexAt(sec, x & 15, y & 15, z & 15)] as string) : 'none';
};
const table = groups.map((g, gi) => ({ label: g.label, dataVersion: g.dv, placed: answers[gi]?.replace(/^.*?\]: /, ''), map: g.names.map((n, i) => [n, stateAt(i * 2, -59, gi * 4)]) }));
await writeFile(`/tmp/claude-0/s/250447040010/scratchpad/wt-b1112/docs/reference/spikes/b1112/results/cq3-named-${version}.json`, JSON.stringify({ version, groups: table, problems: problems.slice(0, 40) }, null, 1));
for (const g of table) { console.log(g.label, g.placed); for (const [a, b] of g.map) console.log('  ', a, '->', b); }
console.log(problems.slice(0, 10));
