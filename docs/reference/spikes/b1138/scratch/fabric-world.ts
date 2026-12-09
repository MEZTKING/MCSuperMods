// Throwaway (B1138): a world with project blocks in it (WQ7). A Fabric dedicated server with the
// sample mod's content jar (fixtures/sample-mod, exported by sample-mod.golden.test.ts with
// MSM_RUNTIME_JAR and MSM_SAMPLE_MOD_OUT) places every block of the project it can, a chest and an
// item frame holding project items, and vanilla blocks beside them as markers.
//
//   node --import ./register.mjs fabric-world.ts <server dir>
//
// The server dir must already hold fabric-server-launch.jar (and, to save the downloads, the
// launcher's libraries/ and versions/ folders) and mods/ with Fabric API and msm_sample_mod.jar.
import { readdirSync, writeFileSync } from 'node:fs';
import { DONE, prepare, type Server, sleep, start, stop } from './server.ts';

const [dir, fixture] = process.argv.slice(2) as [string, string];
const NS = 'msm_sample_mod';
const blockIds = readdirSync(`${fixture}/content/${NS}/block`).map((f) => f.replace(/\.json$/, '')).sort();

const port = await prepare(dir, 'fabric', { 'level-seed': '1138', 'level-type': 'minecraft\\:flat', 'generate-structures': 'false', difficulty: 'peaceful' });
const s: Server = start(dir, port, { jar: 'fabric-server-launch.jar' });
if (!(await s.waitFor(DONE, 0, 600))) throw new Error('server did not start');
await sleep(1000);
const runtime = s.lines.filter((l) => /msm_runtime/.test(l)).map((l) => l.replace(/^.*?\]: /, ''));

let counter = 0;
async function run(command: string): Promise<string[]> {
  const mark = `~${++counter}~`;
  const from = s.lines.length;
  s.send(command);
  s.send(`say ${mark}`);
  await s.waitFor(new RegExp(`\\[Server\\] ${mark}`), from, 60);
  return s.lines
    .slice(from)
    .filter((l) => /System chat: /.test(l) || /\/(WARN|ERROR)\]/.test(l))
    .map((l) => l.replace(/^.*?(System chat: |\/WARN\]: |\/ERROR\]: )/, ''));
}

await run('forceload add 0 0 47 47');
await sleep(3000);
await run('fill 0 -60 0 47 -60 47 minecraft:stone');
const placed: Record<string, { at: [number, number, number]; state: string; ok: boolean }> = {};
let i = 0;
for (const id of blockIds) {
  const x = 2 + 3 * (i % 12);
  const z = 2 + 3 * Math.floor(i / 12);
  i++;
  // What the block needs under it: farmland for the crop, dirt for the plants, stone otherwise.
  if (/crop/.test(id)) await run(`setblock ${x} -60 ${z} minecraft:farmland`);
  else if (/sapling|sprout|bloom/.test(id)) await run(`setblock ${x} -60 ${z} minecraft:dirt`);
  const state = /door/.test(id) && !/trap/.test(id) ? `${NS}:${id}[half=lower]` : `${NS}:${id}`;
  await run(`setblock ${x} -59 ${z} ${state}`);
  if (/door/.test(id) && !/trap/.test(id)) await run(`setblock ${x} -58 ${z} ${NS}:${id}[half=upper]`);
  const check = await run(`execute if block ${x} -59 ${z} ${NS}:${id}`);
  placed[id] = { at: [x, -59, z], state, ok: check.some((a) => /Test passed/.test(a)) };
  // A vanilla marker two blocks above, so a result can be read at a known place.
  await run(`setblock ${x} -56 ${z} minecraft:gold_block`);
}
// States on a few of them.
await run(`setblock 2 -59 20 ${NS}:maple_stairs[facing=east,half=top,shape=straight,waterlogged=false]`);
await run(`setblock 5 -59 20 ${NS}:maple_log[axis=x]`);
await run(`setblock 8 -59 20 ${NS}:ruby_bricks_slab[type=double]`);
await run(`setblock 11 -59 20 minecraft:farmland`);
await run(`setblock 11 -58 20 ${NS}:ruby_berries_crop[age=7]`);
// A solid 8 x 4 x 8 box of one project block, to count.
await run(`fill 20 -59 20 27 -56 27 ${NS}:ruby_bricks`);
// Project items in a chest, an item frame and a shulker box in the chest.
await run('setblock 2 -59 30 minecraft:chest');
await run(`item replace block 2 -59 30 container.0 with ${NS}:ruby 16`);
await run(`item replace block 2 -59 30 container.1 with ${NS}:ruby_pickaxe`);
await run(`item replace block 2 -59 30 container.2 with ${NS}:ruby_bricks 32`);
await run('item replace block 2 -59 30 container.3 with minecraft:diamond 5');
await run(`item replace block 2 -59 30 container.4 with minecraft:shulker_box[container=[{slot:0,item:{id:"${NS}:ruby_apple",count:3}}]]`);
await run('setblock 5 -59 31 minecraft:stone');
await run(`summon minecraft:item_frame 5 -59 30 {Facing:2b,Item:{id:"${NS}:ruby",count:1},Tags:["spike"]}`);
const chest = await run('data get block 2 -59 30');
await run('save-all flush');
await sleep(3000);
await stop(s);
const failed = Object.entries(placed).filter(([, v]) => !v.ok).map(([k]) => k);
writeFileSync(`${dir}/truth.json`, `${JSON.stringify({ runtime, blocks: blockIds.length, placedOk: blockIds.length - failed.length, failed, placed, chest }, null, 1)}\n`);
console.log(`placed ${blockIds.length - failed.length} of ${blockIds.length}; failed: ${failed.join(', ')}`);
console.log(runtime.join('\n'));
