// Throwaway (B1112, CQ2): every numeric block id and data value (0..255 by 0..15) written as a
// 1.12.2 chunk (DataVersion 1343, Blocks/Data arrays) into a fresh 26.x flat world, plus chunks
// of legacy block entities (1.12.2 ids, and pre-1.9 ids in a chunk with no DataVersion); the
// server upgrades them with --forceUpgrade, and the save is read back.
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { NbtByte, NbtByteArray, NbtCompound, NbtFile, NbtInt, NbtIntArray, NbtList, NbtLong, NbtShort, NbtString, NbtTag } from 'deepslate/nbt';
import { DONE, prepare, start, stop } from './server.ts';
import { putChunk, readRegion, writeRegion } from './writer.ts';
import { readChunkNbt } from './nbtutil.ts';
import { parseChunk, sectionIndexAt } from '../../../../../packages/interop/src/world/chunk.ts';

const version = process.argv[2] ?? '26.3';
const dir = `/tmp/claude-0/s/250447040010/scratchpad/b1112-runs/legacy-${version}`;
const ow = `${dir}/world/dimensions/minecraft/overworld`;
const Y = 100;
const BASE = 100;
export const pairPos = (p: number): [number, number, number] => {
  const ci = Math.floor(p / 64), k = p % 64;
  return [(BASE + (ci % 8)) * 16 + (k % 8) * 2, Y, (BASE + Math.floor(ci / 8)) * 16 + Math.floor(k / 8) * 2];
};

function oldSection(sy: number, blocks: Uint8Array, data: Uint8Array): NbtCompound {
  const s = new NbtCompound();
  s.set('Y', new NbtByte(sy));
  s.set('Blocks', new NbtByteArray(Array.from(blocks, (b) => (b << 24) >> 24)));
  s.set('Data', new NbtByteArray(Array.from(data, (b) => (b << 24) >> 24)));
  s.set('BlockLight', new NbtByteArray(new Array(2048).fill(0)));
  s.set('SkyLight', new NbtByteArray(new Array(2048).fill(-1)));
  return s;
}

function oldChunk(cx: number, cz: number, sections: NbtCompound[], tileEntities: NbtCompound[], dataVersion: number | null): NbtCompound {
  const level = new NbtCompound();
  level.set('xPos', new NbtInt(cx));
  level.set('zPos', new NbtInt(cz));
  level.set('LastUpdate', new NbtLong(0n));
  level.set('InhabitedTime', new NbtLong(0n));
  level.set('LightPopulated', new NbtByte(1));
  level.set('TerrainPopulated', new NbtByte(1));
  level.set('V', new NbtByte(1));
  level.set('Biomes', new NbtByteArray(new Array(256).fill(1)));
  level.set('HeightMap', new NbtIntArray(new Array(256).fill(Y + 1)));
  level.set('Sections', new NbtList(sections));
  level.set('Entities', new NbtList([]));
  level.set('TileEntities', new NbtList(tileEntities));
  const root = new NbtCompound();
  if (dataVersion !== null) root.set('DataVersion', new NbtInt(dataVersion));
  root.set('Level', level);
  return root;
}

const setNibble = (arr: Uint8Array, i: number, v: number) => { arr[i >> 1] = i & 1 ? ((arr[i >> 1] as number) & 0x0f) | (v << 4) : ((arr[i >> 1] as number) & 0xf0) | v; };
const idx = (x: number, y: number, z: number) => ((y & 15) << 8) | ((z & 15) << 4) | (x & 15);

// The legacy block entities: [x, z (chunk-local cell), id, data, TE SNBT].
const TE_1343: [string, number, number, string][] = [
  ['chest', 54, 3, '{id:"minecraft:chest",Items:[{Slot:0b,id:"minecraft:wool",Count:5b,Damage:14s},{Slot:1b,id:"minecraft:diamond",Count:2b,Damage:0s}]}'],
  ['sign', 63, 8, '{id:"minecraft:sign",Text1:"{\\"text\\":\\"Old\\"}",Text2:"{\\"text\\":\\"sign\\"}",Text3:"\\"\\"",Text4:"\\"\\""}'],
  ['flower_pot', 140, 0, '{id:"minecraft:flower_pot",Item:"minecraft:red_flower",Data:2}'],
  ['skull', 144, 1, '{id:"minecraft:skull",SkullType:1b,Rot:4b}'],
  ['bed_foot', 26, 0, '{id:"minecraft:bed",color:14}'],
  ['banner', 176, 0, '{id:"minecraft:banner",Base:1,Patterns:[{Pattern:"bri",Color:15}]}'],
  ['noteblock', 25, 0, '{id:"minecraft:noteblock",note:12b,powered:0b}'],
  ['spawner', 52, 0, '{id:"minecraft:mob_spawner",SpawnData:{id:"minecraft:zombie"},Delay:20s}'],
];
const TE_99: [string, number, number, string][] = [
  ['Chest', 54, 3, '{id:"Chest",Items:[{Slot:0b,id:264s,Count:3b,Damage:0s},{Slot:1b,id:"minecraft:wool",Count:1b,Damage:11s}]}'],
  ['Sign', 63, 8, '{id:"Sign",Text1:"Plain",Text2:"old text",Text3:"",Text4:""}'],
  ['MobSpawner', 52, 0, '{id:"MobSpawner",EntityId:"Zombie",Delay:20s}'],
  ['FlowerPot', 140, 0, '{id:"FlowerPot",Item:38,Data:0}'],
  ['Skull', 144, 1, '{id:"Skull",SkullType:4b,Rot:0b}'],
  ['Banner', 176, 0, '{id:"Banner",Base:4}'],
];
const teChunk = (cx: number, cz: number, list: typeof TE_1343, dv: number | null) => {
  const blocks = new Uint8Array(4096), data = new Uint8Array(2048);
  const tes: NbtCompound[] = [];
  list.forEach(([, id, d, s], i) => {
    const lx = (i % 8) * 2, lz = Math.floor(i / 8) * 2;
    blocks[idx(lx, Y, lz)] = id;
    setNibble(data, idx(lx, Y, lz), d);
    blocks[idx(lx, Y - 1, lz)] = 3;
    const te = NbtTag.fromString(s) as NbtCompound;
    te.set('x', new NbtInt(cx * 16 + lx));
    te.set('y', new NbtInt(Y));
    te.set('z', new NbtInt(cz * 16 + lz));
    tes.push(te);
  });
  return oldChunk(cx, cz, [oldSection(Y >> 4, blocks, data)], tes, dv);
};

if (process.argv[3] !== 'read') {
  await rm(dir, { recursive: true, force: true });
  await prepare(dir, version);
  // First start: let the server make its world, then stop.
  const s0 = start(dir);
  await s0.waitFor(DONE, 0, 300);
  await stop(s0);
  const region = await readRegion(`${ow}/region/r.3.3.mca`);
  for (let ci = 0; ci < 64; ci++) {
    const blocks = new Uint8Array(4096), data = new Uint8Array(2048);
    for (let k = 0; k < 64; k++) {
      const p = ci * 64 + k;
      const [x, , z] = pairPos(p);
      blocks[idx(x, Y, z)] = p >> 4;
      setNibble(data, idx(x, Y, z), p & 15);
      blocks[idx(x, Y - 1, z)] = 3; // dirt underneath
    }
    putChunk(region, BASE + (ci % 8), BASE + Math.floor(ci / 8), oldChunk(BASE + (ci % 8), BASE + Math.floor(ci / 8), [oldSection(Y >> 4, blocks, data)], [], 1343));
  }
  putChunk(region, 110, 100, teChunk(110, 100, TE_1343, 1343));
  putChunk(region, 111, 100, teChunk(111, 100, TE_99, null));
  await writeRegion(`${ow}/region/r.3.3.mca`, region);
  const t0 = performance.now();
  const s = start(dir, ['--forceUpgrade']);
  const done = await s.waitFor(DONE, 0, 900);
  console.log('forceUpgrade + start', Math.round(performance.now() - t0), 'ms', done);
  console.log('upgrade lines', s.lines.filter((l) => /pgrad|rror|xception|WARN/.test(l) && !/OFFLINE|authenticate|hackers|online-mode/.test(l)).slice(0, 30).join('\n'));
  for (const [cx, cz] of [[110, 100], [111, 100]]) {
    await s.run(`forceload add ${cx! * 16} ${cz! * 16}`, /System chat/);
  }
  await new Promise((r) => setTimeout(r, 3000));
  const be: Record<string, string | undefined> = {};
  for (const [list, cx] of [[TE_1343, 110], [TE_99, 111]] as const) {
    for (let i = 0; i < list.length; i++) {
      const x = cx * 16 + (i % 8) * 2, z = 100 * 16 + Math.floor(i / 8) * 2;
      be[`${cx}:${list[i]?.[0]}`] = (await s.run(`data get block ${x} ${Y} ${z}`, /has the following|not a block entity|not loaded/))?.replace(/^.*?System chat: /, '');
    }
  }
  console.log(JSON.stringify(be, null, 1));
  await writeFile(`${dir}/be.json`, JSON.stringify(be, null, 1));
  await s.run('save-all flush', /Saved the game/, 120);
  console.log('exit', await stop(s));
  await writeFile(`${dir}/upgrade.log`, s.lines.join('\n'));
}

// Read the upgraded save.
const table: Record<string, string> = {};
let dvs = new Set<number>();
const rawChunk = async (cx: number, cz: number) => {
  const root = await readChunkNbt(`${ow}/region`, cx, cz);
  if (root === null) return null;
  return parseChunk(new NbtFile('', root, 'none', false, undefined).write());
};
for (let p = 0; p < 4096; p++) {
  const [x, y, z] = pairPos(p);
  const chunk = await rawChunk(x >> 4, z >> 4);
  if (chunk === null) { table[`${p >> 4}:${p & 15}`] = 'NO CHUNK'; continue; }
  dvs.add(chunk.dataVersion);
  const sec = chunk.sections.get(y >> 4);
  table[`${p >> 4}:${p & 15}`] = sec ? (sec.palette[sectionIndexAt(sec, x & 15, y & 15, z & 15)] as string) : 'no section';
}
const teStates: Record<string, string> = {};
for (const [list, cx] of [[TE_1343, 110], [TE_99, 111]] as const) {
  const chunk = await rawChunk(cx, 100);
  const root = await readChunkNbt(`${ow}/region`, cx, 100);
  list.forEach(([name], i) => {
    const lx = (i % 8) * 2, lz = Math.floor(i / 8) * 2;
    const sec = chunk?.sections.get(Y >> 4);
    teStates[`${cx}:${name}`] = sec ? (sec.palette[sectionIndexAt(sec, lx, Y & 15, lz)] as string) : 'none';
  });
  teStates[`${cx}:block_entities`] = root?.get('block_entities')?.toString() ?? 'none';
}
const values = Object.values(table);
const nonAir = values.filter((v) => v !== 'minecraft:air').length;
const byId = new Map<number, Set<string>>();
for (const [k, v] of Object.entries(table)) { const id = Number(k.split(':')[0]); if (!byId.has(id)) byId.set(id, new Set()); byId.get(id)?.add(v); }
const fallback = Object.entries(table).filter(([k, v]) => !k.endsWith(':0') && v === table[`${k.split(':')[0]}:0`]).length;
const summary = { version, chunkDataVersions: [...dvs], pairs: values.length, nonAir, distinctStates: new Set(values).size, idsWithAnyBlock: [...byId].filter(([, s]) => [...s].some((v) => v !== 'minecraft:air')).length, pairsSameAsData0: fallback, teStates };
console.log(JSON.stringify(summary, null, 1));
await writeFile(`/tmp/claude-0/s/250447040010/scratchpad/wt-b1112/docs/reference/spikes/b1112/results/cq2-legacy-${version}.json`, JSON.stringify({ summary, table }, null, 1));
