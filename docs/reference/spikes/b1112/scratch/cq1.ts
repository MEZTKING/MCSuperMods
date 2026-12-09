// Throwaway (B1112, CQ1): three regions (one with negative sizes; palettes of 5, 20 and 300
// states, so 3, 5 and 9 bits an entry and entries spanning longs) written as a .litematic, read
// back by the independent reader, joined into one structure template, placed by the game and
// checked block for block, with a chest's items and an armour stand.
import { mkdir, rm, writeFile, readFile } from 'node:fs/promises';
import { NbtCompound, NbtDouble, NbtInt, NbtList, NbtTag } from 'deepslate/nbt';
import { DONE, ANY, prepare, start, stop } from './server.ts';
import { batch } from './batch.ts';
import { templateBytes, type TemplateBlock, type TemplateEntity } from './template.ts';
import { bitsFor, dims, type LitRegion, minCorner, packBits, readLitematic, unpackAt, writeLitematic } from './litematic.ts';

const version = process.argv[2] ?? '26.3';
const DV: Record<string, number> = { '26.3': 5023, '26.4': 5127 };
const FMT: Record<string, number> = { '26.3': 121, '26.4': 126 };
const BLOCKS: Record<string, string> = { '26.3': '26.3', '26.4': '26.4-snapshot-7' };
const dv = DV[version] as number;
const out: Record<string, unknown> = { version };

// A test vector for the packing: 22 entries of 3 bits (66 bits), the last spans two longs.
const vector = Array.from({ length: 22 }, (_, i) => i % 5);
const packed = packBits(vector, 3);
out.vector = { entries: vector, bits: 3, longs: packed.map(String), readBack: vector.map((_, i) => unpackAt(packed, 3, i)) };

// States: simple full blocks, axis blocks and glazed terracotta of the target (mcmeta summary).
const summary = JSON.parse(await readFile(`/tmp/claude-0/s/250447040010/scratchpad/b1112-dl/blocks-${BLOCKS[version]}.json`, 'utf8')) as Record<string, [Record<string, string[]>, Record<string, string>]>;
const states: string[] = [];
for (const [n, [props]] of Object.entries(summary)) {
  const keys = Object.keys(props);
  if (keys.length === 0 && /(_planks|_wool|_concrete|_terracotta|_stained_glass|_ore|bricks|_block)$/.test(n) && !/sand|gravel|powder|anvil|slime|honey|redstone_block|target|scaffold|command|structure|jigsaw|tnt|test/.test(n)) states.push(`minecraft:${n}`);
  if (keys.length === 1 && keys[0] === 'axis' && n !== 'nether_portal') for (const a of props.axis) states.push(`minecraft:${n}[axis=${a}]`);
  if (n.endsWith('glazed_terracotta')) for (const f of ['north', 'south', 'west', 'east']) states.push(`minecraft:${n}[facing=${f}]`);
}
let seed = 5;
const rnd = (n: number) => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return (seed >>> 7) % n; };
const fill = (size: [number, number, number], pal: string[], airShare: number) => {
  const [sx, sy, sz] = dims(size);
  const m = new Map<string, string>();
  for (let y = 0; y < sy; y++) for (let z = 0; z < sz; z++) for (let x = 0; x < sx; x++) if (rnd(100) >= airShare) m.set(`${x},${y},${z}`, pal[rnd(pal.length)] as string);
  return m;
};
const chest = NbtTag.fromString('{id:"minecraft:chest",x:2,y:1,z:3,Items:[{Slot:4b,id:"minecraft:gold_ingot",count:7}]}') as NbtCompound;
const stand = NbtTag.fromString('{id:"minecraft:armor_stand",Pos:[-2.5d,-1.0d,-3.5d],Rotation:[0f,0f],UUID:[I;1,2,3,4]}') as NbtCompound;
const neg: LitRegion = { name: 'negative sizes', position: [30, 5, 25], size: [-7, -3, -9], blocks: fill([-7, -3, -9], states.slice(0, 19), 30), tileEntities: [chest], entities: [stand] };
neg.blocks.set('2,1,3', 'minecraft:chest[facing=north,type=single,waterlogged=false]');
const regions: LitRegion[] = [
  { name: 'main', position: [0, 0, 0], size: [20, 6, 15], blocks: fill([20, 6, 15], states.slice(19, 23), 20), tileEntities: [], entities: [] },
  neg,
  { name: 'big', position: [0, 10, 0], size: [13, 9, 11], blocks: fill([13, 9, 11], states.slice(23, 323), 5), tileEntities: [], entities: [] },
];
const bytes = writeLitematic(regions, dv, 'b1112 test', 'MSM spike');
const dir = `/tmp/claude-0/s/250447040010/scratchpad/b1112-runs/litematic-${version}`;
await rm(dir, { recursive: true, force: true });
await mkdir(dir, { recursive: true });
await writeFile(`${dir}/test.litematic`, bytes);
const back = readLitematic(bytes);
out.file = { bytes: bytes.length, version: back.version, subVersion: back.subVersion, dataVersion: back.dataVersion, regions: back.regions.map((r) => ({ name: r.name, position: r.position, size: r.size, min: minCorner(r.position, r.size), paletteBits: bitsFor(new Set(['minecraft:air', ...r.blocks.values()]).size), blocks: r.blocks.size })) };
// Round trip: every block equal.
let same = 0, total = 0;
for (const [i, r] of regions.entries()) for (const [k, v] of r.blocks) { total++; if (back.regions[i]?.blocks.get(k) === v) same++; }
out.roundTrip = `${same} of ${total} blocks; region count ${back.regions.length}`;

// Join into one template from the file's minimum corner.
const lo = [0, 1, 2].map((a) => Math.min(...back.regions.map((r) => minCorner(r.position, r.size)[a] as number)));
const hi = [0, 1, 2].map((a) => Math.max(...back.regions.map((r) => (minCorner(r.position, r.size)[a] as number) + (dims(r.size)[a] as number) - 1)));
const size = [0, 1, 2].map((a) => (hi[a] as number) - (lo[a] as number) + 1) as [number, number, number];
const tblocks: TemplateBlock[] = [];
const tents: TemplateEntity[] = [];
const expected: [number, number, number, string][] = [];
for (const r of back.regions) {
  const min = minCorner(r.position, r.size);
  const [sx, sy, sz] = dims(r.size);
  const tes = new Map(r.tileEntities.map((t) => [`${t.getNumber('x')},${t.getNumber('y')},${t.getNumber('z')}`, t]));
  for (let y = 0; y < sy; y++) for (let z = 0; z < sz; z++) for (let x = 0; x < sx; x++) {
    const st = r.blocks.get(`${x},${y},${z}`) ?? 'minecraft:air';
    const p: [number, number, number] = [(min[0] as number) - (lo[0] as number) + x, (min[1] as number) - (lo[1] as number) + y, (min[2] as number) - (lo[2] as number) + z];
    const te = tes.get(`${x},${y},${z}`);
    let nbt: NbtCompound | undefined;
    if (te) { nbt = NbtTag.fromString(te.toString()) as NbtCompound; nbt.delete('x'); nbt.delete('y'); nbt.delete('z'); }
    tblocks.push({ pos: p, state: st, nbt });
    expected.push([...p, st]);
  }
  for (const e of r.entities) {
    const pos = e.getList('Pos').getItems().map((t) => t.getAsNumber());
    const w: [number, number, number] = [r.position[0] - (lo[0] as number) + (pos[0] as number), r.position[1] - (lo[1] as number) + (pos[1] as number), r.position[2] - (lo[2] as number) + (pos[2] as number)];
    const nbt = NbtTag.fromString(e.toString()) as NbtCompound;
    nbt.delete('Pos'); nbt.delete('UUID');
    tents.push({ pos: w, nbt });
  }
}
out.template = { size, blocks: tblocks.length, entities: tents.length, entityPositions: tents.map((t) => t.pos) };

await prepare(dir, version);
const pack = `${dir}/world/datapacks/b1112`;
await mkdir(`${pack}/data/b/structure`, { recursive: true });
await writeFile(`${pack}/pack.mcmeta`, JSON.stringify({ pack: { description: 'b1112', min_format: [FMT[version], 0], max_format: [FMT[version], 0] } }));
await writeFile(`${pack}/data/b/structure/lit.nbt`, templateBytes(dv, size, tblocks, tents));
const s = start(dir);
await s.waitFor(DONE, 0, 300);
const O = [100, -50, 100];
await s.run(`forceload add ${O[0]} ${O[2]} ${O[0] + size[0]} ${O[2] + size[2]}`, ANY);
await new Promise((r) => setTimeout(r, 1500));
out.place = (await s.run(`place template b:lit ${O.join(' ')}`, ANY))?.replace(/^.*?\]: /, '');
const answers = await batch(s, expected.map(([x, y, z, st]) => `execute if block ${O[0] + x} ${O[1] + y} ${O[2] + z} ${st}`), /Test (passed|failed)|not loaded/);
const failed = expected.filter((_, i) => !/passed/.test(answers[i] ?? ''));
out.blocks = `${expected.length - failed.length} of ${expected.length} (air included)`;
out.failedSample = failed.slice(0, 5);
const ch = tblocks.find((b) => b.nbt);
out.chest = ch ? (await s.run(`data get block ${O[0] + ch.pos[0]} ${O[1] + ch.pos[1]} ${O[2] + ch.pos[2]} Items`, /has the following|not a block entity/))?.replace(/^.*?chat: /, '') : 'no chest';
const ep = tents[0]?.pos as [number, number, number];
out.stand = (await s.run(`execute if entity @e[type=minecraft:armor_stand,x=${O[0] + ep[0] - 0.5},y=${O[1] + ep[1] - 0.5},z=${O[2] + ep[2] - 0.5},dx=1,dy=1,dz=1]`, /Test (passed|failed)/))?.replace(/^.*?chat: /, '');
out.problems = s.lines.filter((l) => /\/(WARN|ERROR)\]/.test(l) && !/OFFLINE|authenticate|hackers|online-mode|No key layers/.test(l)).map((l) => l.replace(/^.*?\]: /, '')).slice(0, 20);
await stop(s);
await writeFile(`/tmp/claude-0/s/250447040010/scratchpad/wt-b1112/docs/reference/spikes/b1112/results/cq1-litematic-${version}.json`, JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1).slice(0, 3000));
