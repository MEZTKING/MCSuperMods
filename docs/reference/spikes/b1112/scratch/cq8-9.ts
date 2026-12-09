// Throwaway (B1112, CQ8 and CQ9): place template from a data pack: unloaded land, forceload in
// the same function or a scheduled one, sizes over 48, entities, turns, air, and the time of a
// dense 48-cube piece and of 220 pieces holding 500,000 blocks.
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { DONE, ANY, prepare, start, stop } from './server.ts';
import { batch } from './batch.ts';
import { snbt, templateBytes, type TemplateBlock } from './template.ts';

const version = process.argv[2] ?? '26.3';
const DV: Record<string, number> = { '26.3': 5023, '26.4': 5127 };
const FMT: Record<string, number> = { '26.3': 121, '26.4': 126 };
const dir = `/tmp/claude-0/s/250447040010/scratchpad/b1112-runs/place-${version}`;
const pack = `${dir}/world/datapacks/b1112`;
await rm(dir, { recursive: true, force: true });
await prepare(dir, version);
await mkdir(`${pack}/data/b/structure`, { recursive: true });
await mkdir(`${pack}/data/b/function`, { recursive: true });
await writeFile(`${pack}/pack.mcmeta`, JSON.stringify({ pack: { description: 'b1112', min_format: [FMT[version], 0], max_format: [FMT[version], 0] } }));
const dv = DV[version] as number;
const PALETTE = ['stone', 'oak_planks', 'stone_bricks', 'glass', 'white_wool', 'red_wool', 'bricks', 'oak_log[axis=y]', 'cobblestone', 'deepslate'].map((n) => `minecraft:${n}`);
let seed = 11;
const rnd = () => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return seed >>> 7; };
const structure = async (name: string, bytes: Uint8Array) => writeFile(`${pack}/data/b/structure/${name}.nbt`, bytes);
const fn = async (name: string, lines: string[]) => writeFile(`${pack}/data/b/function/${name}.mcfunction`, `${lines.join('\n')}\n`);

// dense48: every cell a block; one armour stand inside.
const dense: TemplateBlock[] = [];
for (let y = 0; y < 48; y++) for (let z = 0; z < 48; z++) for (let x = 0; x < 48; x++) dense.push({ pos: [x, y, z], state: PALETTE[rnd() % 10] as string });
await structure('dense48', templateBytes(dv, [48, 48, 48], dense));
// 220 sparse pieces, 2,273 blocks each (500,060 in all), each with air entries left out.
const pieces: TemplateBlock[][] = [];
for (let p = 0; p < 220; p++) {
  const used = new Set<number>();
  const blocks: TemplateBlock[] = [];
  while (blocks.length < 2273) {
    const i = rnd() % (48 * 48 * 48);
    if (used.has(i)) continue;
    used.add(i);
    blocks.push({ pos: [i % 48, Math.floor(i / 2304), Math.floor(i / 48) % 48], state: PALETTE[rnd() % 10] as string });
  }
  pieces.push(blocks);
  await structure(`p${p}`, templateBytes(dv, [48, 48, 48], blocks));
}
// wide: 160 by 8 by 160, a ring of blocks round its edge and one block in the middle.
const wide: TemplateBlock[] = [];
for (let i = 0; i < 160; i++) for (const [x, z] of [[i, 0], [i, 159], [0, i], [159, i]]) wide.push({ pos: [x as number, 0, z as number], state: 'minecraft:gold_block' });
wide.push({ pos: [80, 7, 80], state: 'minecraft:diamond_block' });
await structure('wide', templateBytes(dv, [160, 8, 160], wide));
// L: an asymmetric 3 by 1 by 2 to see where each turn and mirror puts a block; Lair has air entries.
const L: TemplateBlock[] = [
  { pos: [0, 0, 0], state: 'minecraft:red_wool' },
  { pos: [2, 0, 0], state: 'minecraft:blue_wool' },
  { pos: [0, 0, 1], state: 'minecraft:lime_wool' },
];
await structure('l', templateBytes(dv, [3, 1, 2], L));
await structure('lair', templateBytes(dv, [3, 1, 2], [...L, { pos: [1, 0, 0], state: 'minecraft:air' }, { pos: [1, 0, 1], state: 'minecraft:air' }, { pos: [2, 0, 1], state: 'minecraft:air' }]));
// ent: a chest with items, a sign, and an item frame and armour stand as template entities.
await structure('ent', templateBytes(dv, [4, 3, 4], [
  { pos: [0, 0, 0], state: 'minecraft:stone_bricks' },
  { pos: [1, 0, 1], state: 'minecraft:chest[facing=south,type=single,waterlogged=false]', nbt: snbt('{id:"minecraft:chest",Items:[{Slot:0b,id:"minecraft:diamond",count:2}]}') },
  { pos: [2, 0, 1], state: 'minecraft:oak_sign[rotation=0,waterlogged=false]', nbt: snbt('{id:"minecraft:sign",front_text:{messages:["a","b","c","d"]}}') },
  { pos: [0, 1, 0], state: 'minecraft:stone_bricks' },
], [
  { pos: [0.5, 1.5, 1.03125], nbt: snbt('{id:"minecraft:item_frame",Facing:3b,Item:{id:"minecraft:emerald",count:1},block_pos:[I;0,1,1]}') },
  { pos: [3.5, 0.0, 3.5], nbt: snbt('{id:"minecraft:armor_stand"}') },
]));

// Functions.
await fn('one', ['place template b:dense48 0 -60 0']);
const all: string[] = [];
pieces.forEach((_, p) => {
  const gx = p % 11, gy = Math.floor(p / 110), gz = Math.floor(p / 11) % 10;
  all.push(`place template b:p${p} ${gx * 48} ${-60 + gy * 48} ${200 + gz * 48}`);
});
await fn('all', all);
await fn('unloaded', ['place template b:l 5000 -60 5000']);
await fn('fl_same', ['forceload add 6000 6000', 'place template b:l 6000 -60 6000']);
await fn('fl_sched', ['forceload add 7000 7000', 'schedule function b:place7000 1t']);
await fn('place7000', ['place template b:l 7000 -60 7000', 'say placed7000']);
await fn('fl_sched20', ['forceload add 7100 7100', 'schedule function b:place7100 20t']);
await fn('place7100', ['place template b:l 7100 -60 7100', 'say placed7100']);
await fn('half_loaded', ['place template b:wide 6000 -40 6000']);
await fn('wide', ['place template b:wide 600 -40 0']);
const turns = ['none', 'clockwise_90', '180', 'counterclockwise_90'];
await fn('turns', turns.map((t, i) => `place template b:l ${-200 + i * 10} -60 -200 ${t}`));
await fn('mirrors', ['none', 'left_right', 'front_back'].map((m, i) => `place template b:l ${-200 + i * 10} -60 -180 none ${m}`));

const s = start(dir);
console.log('done', (await s.waitFor(DONE, 0, 300)) !== undefined);
const out: Record<string, unknown> = { version };
out.packs = await s.run('datapack list enabled', /data pack/i);
await s.run('forceload add -220 -220 -150 -150', ANY, 60);
await s.run('forceload add 0 -60 47 47', ANY);
await new Promise((r) => setTimeout(r, 3000));
const say = async (c: string, pattern = /System chat|Running function|Executed|Could not|not loaded|Unknown|Failed|Function|function|<--\[HERE\]/) => {
  const t0 = performance.now();
  const a = await s.run(c, pattern, 300);
  const ms = Math.round(performance.now() - t0);
  console.log(`${c} -> ${a} (${ms} ms)`);
  return { answer: a?.replace(/^.*?(INFO|WARN|ERROR)\]: /, ''), ms };
};
// CQ8.
out.unloaded = await say('function b:unloaded');
out.flSame = await say('function b:fl_same');
await new Promise((r) => setTimeout(r, 1000));
out.flSameBlock = await say('execute if block 6000 -60 6000 minecraft:red_wool', /Test (passed|failed)|not loaded/);
out.flSched = await say('function b:fl_sched');
out.flSchedSaid = (await s.waitFor(/placed7000/, 0, 20))?.replace(/^.*?INFO\]: /, '') ?? 'never said';
out.flSchedBlock = await say('execute if block 7000 -60 7000 minecraft:red_wool', /Test (passed|failed)|not loaded/);
out.flSched20 = await say('function b:fl_sched20');
out.flSched20Said = (await s.waitFor(/placed7100/, 0, 20))?.replace(/^.*?INFO\]: /, '') ?? 'never said';
await new Promise((r) => setTimeout(r, 1000));
out.flSched20Block = await say('execute if block 7100 -60 7100 minecraft:red_wool', /Test (passed|failed)|not loaded/);
// The game's own messages for a scheduled place that failed are in the log; keep any.
out.halfLoaded = await say('function b:half_loaded');
await s.run('forceload add 600 0 759 159', ANY, 120);
await new Promise((r) => setTimeout(r, 4000));
out.wide = await say('function b:wide');
out.wideBlocks = await batch(s, ['execute if block 600 -40 0 minecraft:gold_block', 'execute if block 759 -40 159 minecraft:gold_block', 'execute if block 680 -33 80 minecraft:diamond_block'], /Test (passed|failed)|not loaded/);
// Turns and mirrors: read the 7 by 7 square round each origin.
out.turns = await say('function b:turns');
out.mirrors = await say('function b:mirrors');
const probe = async (ox: number, oz: number) => {
  const cells: string[] = [];
  const cmds: string[] = [];
  for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) for (const c of ['red', 'blue', 'lime']) { cmds.push(`execute if block ${ox + dx} -60 ${oz + dz} minecraft:${c}_wool`); cells.push(`${c}@${dx},${dz}`); }
  const ans = await batch(s, cmds, /Test (passed|failed)|not loaded/);
  return cells.filter((_, i) => /passed/.test(ans[i] ?? ''));
};
const turnCells: Record<string, string[]> = {};
for (const [i, t] of turns.entries()) turnCells[t] = await probe(-200 + i * 10, -200);
out.turnCells = turnCells;
const mirrorCells: Record<string, string[]> = {};
for (const [i, m] of ['none', 'left_right', 'front_back'].entries()) mirrorCells[m] = await probe(-200 + i * 10, -180);
out.mirrorCells = mirrorCells;
// Air entries: stone round the L, then l and lair.
await s.run('fill -215 -60 -165 -200 -60 -160 minecraft:stone', ANY);
await s.run('place template b:l -215 -60 -165', ANY);
await s.run('place template b:lair -205 -60 -165', ANY);
out.airLeftAlone = await batch(s, ['execute if block -214 -60 -165 minecraft:stone', 'execute if block -204 -60 -165 minecraft:air', 'execute if block -215 -60 -165 minecraft:red_wool', 'execute if block -205 -60 -165 minecraft:red_wool'], /Test (passed|failed)|not loaded/);
// Block entities and entities in a template.
await s.run('place template b:ent -170 -60 -170', ANY);
await new Promise((r) => setTimeout(r, 500));
out.ent = {
  chest: await say('data get block -169 -60 -169 Items', /has the following|not a block entity/),
  sign: await say('data get block -168 -60 -169 front_text.messages', /has the following|not a block entity/),
  frame: await say('execute if entity @e[type=minecraft:item_frame,x=-171,y=-62,z=-171,dx=6,dy=6,dz=6]', /Test (passed|failed)/),
  stand: await say('execute if entity @e[type=minecraft:armor_stand,x=-171,y=-62,z=-171,dx=6,dy=6,dz=6]', /Test (passed|failed)/),
};
// What the earlier calls left: the unloaded place and the half-loaded wide template.
await s.run('forceload add 5000 5000', ANY);
await s.run('forceload add 6159 6159', ANY);
await new Promise((r) => setTimeout(r, 1500));
out.unloadedBlock = await say('execute if block 5000 -60 5000 minecraft:red_wool', /Test (passed|failed)|not loaded/);
out.halfLoadedBlocks = await batch(s, ['execute if block 6000 -40 6000 minecraft:gold_block', 'execute if block 6159 -40 6159 minecraft:gold_block'], /Test (passed|failed)|not loaded/);
// CQ9: time, by a marker said after the function in the same tick.
const timed = async (c: string, mark: string) => {
  const from = s.lines.length;
  const t0 = performance.now();
  s.send(c);
  s.send(`say ${mark}`);
  const a = await s.waitFor(new RegExp(mark), from, 600);
  const ms = Math.round(performance.now() - t0);
  console.log(`${c} -> ${ms} ms ${a}`);
  return { ms, lines: s.lines.slice(from).filter((l) => !l.includes(mark)).slice(0, 5).map((l) => l.replace(/^.*?\]: /, '')) };
};
out.baseline = await timed('say nothing', 'T_base');
out.one = await timed('function b:one', 'T_one');
out.oneCheck = await batch(s, dense.filter((_, i) => i % 97 === 0).map((b) => `execute if block ${b.pos[0]} ${-60 + b.pos[1]} ${b.pos[2]} ${b.state}`), /Test (passed|failed)|not loaded/).then((a) => `${a.filter((x) => /passed/.test(x ?? '')).length} of ${a.length}`);
const t0 = performance.now();
for (let cx = 0; cx < 33; cx += 16) for (let cz = 12; cz < 43; cz += 16) {
  await s.run(`forceload add ${cx * 16} ${cz * 16} ${Math.min(cx + 15, 32) * 16} ${Math.min(cz + 15, 42) * 16}`, ANY, 300);
}
// Wait for every chunk to load: probe the far corner.
for (let i = 0; i < 120; i++) {
  const a = await s.run('execute if loaded 527 0 679', /Test (passed|failed)|<--/, 10);
  if (/passed/.test(a ?? '')) break;
  await new Promise((r) => setTimeout(r, 1000));
}
out.loadAll990Ms = Math.round(performance.now() - t0);
const lagFrom = s.lines.length;
out.all = await timed('function b:all', 'T_all');
await new Promise((r) => setTimeout(r, 2000));
out.allLag = s.lines.slice(lagFrom).filter((l) => /Can't keep up/.test(l)).map((l) => l.replace(/^.*?WARN\]: /, ''));
const sample: string[] = [];
pieces.forEach((blocks, p) => {
  const gx = p % 11, gy = Math.floor(p / 110), gz = Math.floor(p / 11) % 10;
  for (const b of blocks.slice(0, 5)) sample.push(`execute if block ${gx * 48 + b.pos[0]} ${-60 + gy * 48 + b.pos[1]} ${200 + gz * 48 + b.pos[2]} ${b.state}`);
});
out.allCheck = await batch(s, sample, /Test (passed|failed)|not loaded/).then((a) => `${a.filter((x) => /passed/.test(x ?? '')).length} of ${a.length}`);
out.problems = s.lines.filter((l) => /\/(WARN|ERROR)\]/.test(l) && !/OFFLINE|authenticate|hackers|online-mode/.test(l)).map((l) => l.replace(/^.*?\]: /, '')).slice(0, 30);
console.log('exit', await stop(s));
await writeFile(`/tmp/claude-0/s/250447040010/scratchpad/wt-b1112/docs/reference/spikes/b1112/results/cq8-9-${version}.json`, JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2));
