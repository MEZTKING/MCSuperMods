// Throwaway (B1112, CQ4 to CQ7 step 0): make a fresh flat world on a target and let the game
// itself write one of each block entity and entity the writer copies (their NBT is then read
// from the save, so the writer copies the game's own layout), plus a bed claimed as a point of
// interest in chunk D.
import { rm } from 'node:fs/promises';
import { DONE, ANY, prepare, start, stop } from './server.ts';

const version = process.argv[2] ?? '26.3';
const dir = `/tmp/claude-0/s/250447040010/scratchpad/b1112-runs/writer-${version}`;
await rm(dir, { recursive: true, force: true });
await prepare(dir, version);
const s = start(dir);
console.log('done', (await s.waitFor(DONE, 0, 300)) !== undefined);
const commands = [
  'forceload add 0 0 175 79',
  'gamerule advance_time false',
  'time set noon',
  // Sample chunk S = (6, 1): x 96..111, z 16..31. A wall to hang things on.
  'fill 100 -60 20 108 -56 20 minecraft:stone_bricks',
  'setblock 101 -60 21 minecraft:chest[facing=south]{Items:[{Slot:0b,id:"minecraft:diamond",count:3},{Slot:5b,id:"minecraft:red_wool",count:64}]}',
  'setblock 102 -60 21 minecraft:oak_sign[rotation=8]{front_text:{messages:["Hello","from","the","game"]}}',
  'setblock 103 -60 22 minecraft:red_bed[facing=south,part=foot]',
  'setblock 103 -60 23 minecraft:red_bed[facing=south,part=head]',
  'setblock 105 -60 22 minecraft:bell[attachment=floor,facing=north]',
  'summon minecraft:item_frame 106 -59 21 {Facing:3b,Item:{id:"minecraft:diamond",count:1}}',
  'summon minecraft:armor_stand 107.5 -60 22.5 {equipment:{head:{id:"minecraft:iron_helmet",count:1}}}',
  'summon minecraft:painting 104 -58 21 {facing:3b,variant:"minecraft:kebab"}',
  // Chunk D = (4, 1): x 64..79, z 16..31. A bed the game registers as a point of interest.
  'setblock 70 -60 22 minecraft:red_bed[facing=south,part=foot]',
  'setblock 70 -60 23 minecraft:red_bed[facing=south,part=head]',
  // Chunk E = (5, 1): the same, for the writer that marks the POI section not valid.
  'setblock 86 -60 22 minecraft:red_bed[facing=south,part=foot]',
  'setblock 86 -60 23 minecraft:red_bed[facing=south,part=head]',
];
for (const c of commands) console.log(c.slice(0, 60), '->', await s.run(c, ANY));
await new Promise((r) => setTimeout(r, 3000));
console.log(await s.run('save-all flush', /Saved the game/, 60));
console.log('exit', await stop(s));
