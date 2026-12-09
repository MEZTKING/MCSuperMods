// Throwaway (B1112, CQ6 follow-up): run after cq4to7.ts on the same world. One villager is summoned
// in each of the houses D (written, stale POI kept), E (written, POI section marked Valid 0),
// S (written, POI section removed) and REF (built by the game with setblock), and the server runs
// until they have claimed beds and bells. Which beds and bells are claimed is read from the villagers'
// memories and from the POI file after a save.
import { writeFile } from 'node:fs/promises';
import { DONE, ANY, start, stop } from './server.ts';
import { readChunkNbt } from './nbtutil.ts';

const version = process.argv[2] ?? '26.3';
const dir = `/tmp/claude-0/s/250447040010/scratchpad/b1112-runs/writer-${version}`;
const ow = `${dir}/world/dimensions/minecraft/overworld`;
const houses = [{ name: 'D', cx: 4 }, { name: 'E', cx: 5 }, { name: 'S', cx: 6 }, { name: 'REF', cx: 7 }];
const s = start(dir);
await s.waitFor(DONE, 0, 300);
await s.run('forceload add 48 0 143 47', ANY);
await new Promise((r) => setTimeout(r, 2000));
for (const h of houses) await s.run(`summon minecraft:villager ${h.cx * 16 + 5.5} -60 ${16 + 9.5} {PersistenceRequired:1b,VillagerData:{profession:"minecraft:none",level:1,type:"minecraft:plains"},CustomName:"${h.name}"}`, ANY);
const memories: Record<string, unknown> = {};
for (const wait of [20, 40, 60]) {
  await new Promise((r) => setTimeout(r, 20_000));
  const lines: Record<string, string | undefined> = {};
  for (const h of houses) {
    lines[`${h.name} home`] = (await s.run(`data get entity @e[type=minecraft:villager,name=${h.name},limit=1] Brain.memories."minecraft:home".value.pos`, ANY))?.replace(/^.*?chat: /, '');
    lines[`${h.name} meeting`] = (await s.run(`data get entity @e[type=minecraft:villager,name=${h.name},limit=1] Brain.memories."minecraft:meeting_point".value.pos`, ANY))?.replace(/^.*?chat: /, '');
    lines[`${h.name} at`] = (await s.run(`data get entity @e[type=minecraft:villager,name=${h.name},limit=1] Pos`, ANY))?.replace(/^.*?chat: /, '');
  }
  memories[`after ${wait} s`] = lines;
}
await s.run('save-all flush', /Saved the game/, 60);
await stop(s);
const poi: Record<string, string> = {};
for (const h of houses) poi[h.name] = (await readChunkNbt(`${ow}/poi`, h.cx, 1))?.get('Sections')?.toString() ?? 'none';
const out = { version, beds: Object.fromEntries(houses.map((h) => [h.name, `bed head ${h.cx * 16 + 9} -60 23, bell ${h.cx * 16 + 11} -60 27`])), memories, poiAfter: poi };
await writeFile(`/tmp/claude-0/s/250447040010/scratchpad/wt-b1112/docs/reference/spikes/b1112/results/cq6-villagers-${version}.json`, JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
