// Throwaway (B1112, CQ4 to CQ7): run after sample.ts on the same target. Writes the groups of
// writer.ts into the closed world, restarts the server twice and compares every group with a
// reference house the game itself built (blocks, block entities, entities, light, height maps,
// points of interest).
import { cp, readFile, rm, writeFile } from 'node:fs/promises';
import { NbtCompound, NbtFile, NbtInt, NbtIntArray, NbtList, NbtLongArray, NbtString, NbtTag, NbtByte } from 'deepslate/nbt';
import { DONE, ANY, start, stop } from './server.ts';
import { batch } from './batch.ts';
import { readChunkNbt } from './nbtutil.ts';
import { type Block, clone, decodeSection, house, moveCompound, platform, relightOnly, putChunk, readRegion, writeBlocks, writeRegion, type WriteMode } from './writer.ts';

const version = process.argv[2] ?? '26.3';
const dir = `/tmp/claude-0/s/250447040010/scratchpad/b1112-runs/writer-${version}`;
const ow = `${dir}/world/dimensions/minecraft/overworld`;
const out: Record<string, unknown> = { version };

const GROUPS: { name: string; cx: number; cz: number; mode: WriteMode; poi?: 'invalid' | 'remove'; relightEast?: boolean; shape?: string }[] = [
  { name: 'A', cx: 1, cz: 1, mode: { light: 'keep', isLightOn: 'keep', heightmaps: 'keep', style: 'game' } },
  { name: 'B', cx: 2, cz: 1, mode: { light: 'drop', isLightOn: 0, heightmaps: 'drop', style: 'id' } },
  { name: 'C', cx: 3, cz: 1, mode: { light: 'drop', isLightOn: 'keep', heightmaps: 'drop', style: 'game' } },
  { name: 'D', cx: 4, cz: 1, mode: { light: 'drop', isLightOn: 0, heightmaps: 'drop', style: 'game' } },
  { name: 'E', cx: 5, cz: 1, mode: { light: 'drop', isLightOn: 0, heightmaps: 'drop', style: 'game' }, poi: 'invalid' },
  { name: 'S', cx: 6, cz: 1, mode: { light: 'drop', isLightOn: 0, heightmaps: 'drop', style: 'game' }, poi: 'remove' },
  { name: 'H', cx: 1, cz: 2, mode: { light: 'keep', isLightOn: 0, heightmaps: 'drop', style: 'game' } },
  { name: 'I', cx: 2, cz: 2, mode: { light: 'drop', isLightOn: 0, heightmaps: 'keep', style: 'game' } },
  // Neighbours (row 4): K's east neighbour (2, 4) is relit without a block change; L's (5, 4) is left alone.
  { name: 'K', cx: 1, cz: 4, mode: { light: 'drop', isLightOn: 0, heightmaps: 'drop', style: 'game' }, relightEast: true },
  { name: 'L', cx: 4, cz: 4, mode: { light: 'drop', isLightOn: 0, heightmaps: 'drop', style: 'game' } },
  // Sky shadow under a floating platform (row 3): M drops the touched section and the one above, N every section.
  { name: 'M', cx: 1, cz: 3, mode: { light: 'drop', isLightOn: 0, heightmaps: 'drop', style: 'game' }, shape: 'platform' },
  { name: 'N', cx: 4, cz: 3, mode: { light: 'all', isLightOn: 0, heightmaps: 'drop', style: 'game' }, shape: 'platform' },
];
const REF3 = { cx: 7, cz: 4 };
const REF2 = { cx: 7, cz: 3 };
const shapeOf = (g: { shape?: string }, ox: number, oz: number) => (g.shape === 'platform' ? platform(ox, oz) : house(ox, oz));
const STATUS_ORDER = ['empty', 'structure_starts', 'structure_references', 'biomes', 'noise', 'terrain', 'surface', 'carvers', 'features', 'initialize_light', 'light', 'spawn', 'full'].map((s) => `minecraft:${s}`);
const REF = { cx: 7, cz: 1 };

// The game's own compounds from the sample chunk (6, 1), read before anything is written.
const sampleChunk = (await readChunkNbt(`${ow}/region`, 6, 1)) as NbtCompound;
const bes = sampleChunk.getList('block_entities').getItems() as NbtCompound[];
const be = (id: string) => bes.find((b) => b.getString('id') === id) as NbtCompound;
const sampleEntities = ((await readChunkNbt(`${ow}/entities`, 6, 1)) as NbtCompound).getList('Entities').getItems() as NbtCompound[];
const ent = (id: string) => sampleEntities.find((e) => e.getString('id') === id) as NbtCompound;

function extras(ox: number, oz: number): { blockEntities: NbtCompound[]; entities: NbtCompound[] } {
  return {
    blockEntities: [
      moveCompound(be('minecraft:chest'), ox + 5 - 101, 0, oz + 5 - 21),
      moveCompound(be('minecraft:sign'), ox + 6 - 102, 0, oz + 5 - 21),
      moveCompound(be('minecraft:bell'), ox + 11 - 105, 0, oz + 11 - 22),
    ],
    entities: [
      moveCompound(ent('minecraft:item_frame'), ox + 6 - 106, 1, oz + 3 - 21),
      moveCompound(ent('minecraft:armor_stand'), ox + 10.5 - 107.5, 0, oz + 4.5 - 22.5),
      moveCompound(ent('minecraft:painting'), ox + 3 - 104, 1, oz + 9 - 21),
    ],
  };
}

function entityChunk(cx: number, cz: number, entities: NbtCompound[]): NbtCompound {
  const c = new NbtCompound();
  c.set('DataVersion', new NbtInt(sampleChunk.getNumber('DataVersion')));
  c.set('Position', new NbtIntArray([cx, cz]));
  c.set('Entities', new NbtList(entities));
  return c;
}

// Find chunks below full status (CQ7): the latest and the earliest status that hold sections.
let fChunk: { cx: number; cz: number; status: string } | undefined;
let f2Chunk: { cx: number; cz: number; status: string } | undefined;
const statusCounts: Record<string, number> = {};
for (const [rx, rz] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) {
  const region = await readRegion(`${ow}/region/r.${rx}.${rz}.mca`);
  for (const [cx, cz] of region.getChunkPositions()) {
    const root = region.findChunk(cx, cz)?.getRoot();
    const status = root?.has('Status') ? root.getString('Status') : (root?.getString('status') ?? '');
    statusCounts[status] = (statusCounts[status] ?? 0) + 1;
    const hasStates = (root?.getList('sections').getItems() ?? []).some((sec) => sec.isCompound() && sec.has('block_states'));
    if (status !== 'minecraft:full' && hasStates) {
      const wx = rx * 32 + cx, wz = rz * 32 + cz;
      if (!fChunk || STATUS_ORDER.indexOf(status) > STATUS_ORDER.indexOf(fChunk.status)) fChunk = { cx: wx, cz: wz, status };
      if (!f2Chunk || STATUS_ORDER.indexOf(status) < STATUS_ORDER.indexOf(f2Chunk.status)) f2Chunk = { cx: wx, cz: wz, status };
    }
  }
}
out.fChunk = fChunk;
out.f2Chunk = f2Chunk;
out.statusCounts = statusCounts;
const G = { cx: 40, cz: 40 };

// Write.
const regions = new Map<string, Awaited<ReturnType<typeof readRegion>>>();
const region = async (sub: string, cx: number, cz: number) => {
  const path = `${ow}/${sub}/r.${cx >> 5}.${cz >> 5}.mca`;
  if (!regions.has(path)) regions.set(path, await readRegion(path));
  return regions.get(path) as Awaited<ReturnType<typeof readRegion>>;
};
const pristineA = clone((await region('region', 1, 1)).findChunk(1, 1)?.getRoot() as NbtCompound);
const all = [...GROUPS, ...(fChunk ? [{ name: 'F', cx: fChunk.cx, cz: fChunk.cz, mode: GROUPS[1]?.mode as WriteMode }] : []), ...(f2Chunk && f2Chunk.status !== fChunk?.status ? [{ name: 'F2', cx: f2Chunk.cx, cz: f2Chunk.cz, mode: GROUPS[1]?.mode as WriteMode }] : []), { name: 'G', cx: G.cx, cz: G.cz, mode: GROUPS[3]?.mode as WriteMode }];
for (const g of all) {
  const ox = g.cx * 16, oz = g.cz * 16;
  const r = await region('region', g.cx, g.cz);
  let chunk = r.findChunk(g.cx & 31, g.cz & 31)?.getRoot();
  if (g.name === 'G') {
    chunk = clone(pristineA);
    chunk.set('xPos', new NbtInt(g.cx));
    chunk.set('zPos', new NbtInt(g.cz));
  }
  if (!chunk) throw new Error(`no chunk for ${g.name}`);
  const touched = writeBlocks(chunk, shapeOf(g, ox, oz), g.mode);
  if (g.shape !== 'platform') {
    const x = extras(ox, oz);
    chunk.set('block_entities', new NbtList(x.blockEntities));
    const er = await region('entities', g.cx, g.cz);
    putChunk(er, g.cx, g.cz, entityChunk(g.cx, g.cz, x.entities));
  }
  putChunk(r, g.cx, g.cz, chunk);
  if ('relightEast' in g && g.relightEast) {
    const n = r.findChunk((g.cx + 1) & 31, g.cz & 31)?.getRoot() as NbtCompound;
    relightOnly(n);
    putChunk(r, g.cx + 1, g.cz, n);
  }
  if ('poi' in g && g.poi) {
    const pr = await region('poi', g.cx, g.cz);
    const p = pr.findChunk(g.cx & 31, g.cz & 31)?.getRoot();
    const secs = p?.getCompound('Sections');
    for (const sy of touched) {
      const sec = secs?.get(String(sy));
      if (!sec?.isCompound()) continue;
      if (g.poi === 'invalid') sec.set('Valid', new NbtByte(0));
      else secs?.delete(String(sy));
    }
    if (p) putChunk(pr, g.cx, g.cz, p);
  }
  console.log(`wrote ${g.name} at chunk ${g.cx},${g.cz}, sections ${[...touched].join(',')}`);
}
for (const [path, r] of regions) await writeRegion(path, r);

// CQ9 and D14: time a dense 48 by 48 by 48 write (chunks 8 to 10 by 0 to 2) with the throwaway writer.
const dense: Block[] = [];
const PALETTE = ['stone', 'oak_planks', 'stone_bricks', 'glass', 'white_wool', 'red_wool', 'bricks', 'oak_log[axis=y]', 'cobblestone', 'deepslate'].map((n) => `minecraft:${n}`);
let seed = 7;
const rnd = () => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return seed; };
for (let y = -60; y < -12; y++) for (let z = 0; z < 48; z++) for (let x = 128; x < 176; x++) dense.push([x, y, z, PALETTE[rnd() % PALETTE.length] as string]);
const t0 = performance.now();
const denseRegions = new Map<string, Awaited<ReturnType<typeof readRegion>>>();
for (let cx = 8; cx <= 10; cx++) for (let cz = 0; cz <= 2; cz++) {
  const path = `${ow}/region/r.0.0.mca`;
  if (!denseRegions.has(path)) denseRegions.set(path, await readRegion(path));
  const r = denseRegions.get(path) as Awaited<ReturnType<typeof readRegion>>;
  const chunk = r.findChunk(cx, cz)?.getRoot() as NbtCompound;
  writeBlocks(chunk, dense.filter(([x, , z]) => x >> 4 === cx && z >> 4 === cz), { light: 'drop', isLightOn: 0, heightmaps: 'drop', style: 'game' });
  putChunk(r, cx, cz, chunk);
}
for (const [path, r] of denseRegions) await writeRegion(path, r);
out.denseWriteMs = Math.round(performance.now() - t0);
console.log('dense 48-cube write ms', out.denseWriteMs);
await cp(`${dir}/world`, `${dir}/world-as-written`, { recursive: true });

// Run 1: build the reference house, check every group against it, save.
const s = start(dir);
console.log('done', (await s.waitFor(DONE, 0, 300)) !== undefined);
const isProblem = (l: string) => /\/(WARN|ERROR)\]/.test(l) && !/OFFLINE|authenticate|hackers|online-mode/.test(l);
const errors = s.lines.filter(isProblem).slice(0, 40);
const forceChunks = [...all.map((g) => [g.cx, g.cz]), [REF.cx, REF.cz], [REF2.cx, REF2.cz], [REF3.cx, REF3.cz], [2, 4], [5, 4], [8, 4]];
await s.run('forceload add 128 0 175 47', ANY);
for (const [cx, cz] of forceChunks) await s.run(`forceload add ${cx! * 16} ${cz! * 16}`, ANY);
await s.run('weather clear', ANY);
const refBlocks = [...house(REF.cx * 16, REF.cz * 16), ...house(REF3.cx * 16, REF3.cz * 16), ...platform(REF2.cx * 16, REF2.cz * 16)];
await batch(s, refBlocks.map(([x, y, z, st]) => `setblock ${x} ${y} ${z} ${st} strict`), /Changed the block|Could not set|not loaded/);
await new Promise((r) => setTimeout(r, 8000));
const checks: Record<string, unknown> = {};
for (const g of all) {
  const ox = g.cx * 16, oz = g.cz * 16;
  const blocks = shapeOf(g, ox, oz);
  const answers = await batch(s, blocks.map(([x, y, z, st]) => `execute if block ${x} ${y} ${z} ${st}`), /Test (passed|failed)|not loaded/);
  const failed = blocks.filter((_, i) => !/Test passed/.test(answers[i] ?? '')).map((b, i) => `${b.join(' ')}: ${answers[i] ?? 'no answer'}`);
  const box = `x=${ox},y=-61,z=${oz},dx=15,dy=10,dz=15`;
  const ents = await batch(s, ['item_frame', 'armor_stand', 'painting'].map((t) => `execute if entity @e[type=minecraft:${t},${box}]`), /Test (passed|failed)/);
  const chest = await s.run(`data get block ${ox + 5} -60 ${oz + 5} Items`, /has the following|not a block entity|System chat/);
  const sign = await s.run(`data get block ${ox + 6} -60 ${oz + 5} front_text.messages`, /has the following|not a block entity|System chat/);
  const hm = await batch(s, ['world_surface', 'motion_blocking'].map((h) => `execute positioned ${ox + 7} 0 ${oz + 7} positioned over ${h} if block ~ ~-1 ~ minecraft:oak_planks`), /Test (passed|failed)/);
  checks[g.name] = { blocks: `${blocks.length - failed.length} of ${blocks.length}`, failedSample: failed.slice(0, 5), entities: ents, chest, sign, heightmapTopIsRoof: hm };
  console.log(g.name, JSON.stringify(checks[g.name]));
}
{
  const sample = dense.filter((_, i) => i % 55 === 0);
  const answers = await batch(s, sample.map(([x, y, z, st]) => `execute if block ${x} ${y} ${z} ${st}`), /Test (passed|failed)|not loaded/);
  checks.dense = `${answers.filter((a) => /Test passed/.test(a ?? '')).length} of ${sample.length} sampled blocks`;
  console.log('dense', checks.dense);
}
// Mark every chunk unsaved (a block at a far corner) so the game writes its light and height maps.
for (const [cx, cz] of forceChunks) await s.run(`setblock ${cx! * 16 + 15} -60 ${cz! * 16 + 15} minecraft:stone`, ANY);
await new Promise((r) => setTimeout(r, 3000));
await s.run('save-all flush', /Saved the game/, 60);
console.log('exit', await stop(s));
await writeFile(`${dir}/run1.log`, s.lines.join('\n'));
out.run1Warnings = s.lines.filter(isProblem).slice(0, 40);
out.checks = checks;

// Compare light, height maps and points of interest with the reference house, from the save.
async function chunkFacts(cx: number, cz: number) {
  const c = (await readChunkNbt(`${ow}/region`, cx, cz)) as NbtCompound;
  const secs = new Map((c.getList('sections').getItems() as NbtCompound[]).map((s) => [s.getNumber('Y'), s]));
  const light = (kind: string, x: number, y: number, z: number) => {
    const sec = secs.get(y >> 4);
    const arr = sec?.get(kind);
    if (!arr?.isByteArray()) return kind === 'SkyLight' ? 'none' : 0;
    const i = ((y & 15) << 8) | ((z & 15) << 4) | (x & 15);
    const b = (arr.getItems()[i >> 1]?.getAsNumber() ?? 0) & 0xff;
    return i & 1 ? b >> 4 : b & 15;
  };
  const hmc = c.has('Heightmaps') ? c.getCompound('Heightmaps') : null;
  const hms = hmc ? [...hmc.keys()].sort().map((k) => `${k}:${(hmc.get(k) as NbtLongArray).getItems().map((l) => l.getAsPair().join('/')).join(',')}`) : [];
  const poi = await readChunkNbt(`${ow}/poi`, cx, cz);
  return { status: c.has('Status') ? c.getString('Status') : c.getString('status'), isLightOn: c.get('isLightOn')?.toString(), dv: c.getNumber('DataVersion'), light, hms, poi: poi?.get('Sections')?.toString() ?? 'none', blockEntities: c.getList('block_entities').length };
}
const refs = { house: await chunkFacts(REF.cx, REF.cz), platform: await chunkFacts(REF2.cx, REF2.cz), row4: await chunkFacts(REF3.cx, REF3.cz), row4East: await chunkFacts(8, 4) };
const compare: Record<string, unknown> = {};
const targets: { name: string; cx: number; cz: number; ref: keyof typeof refs }[] = [
  ...all.map((g) => ({ name: g.name, cx: g.cx, cz: g.cz, ref: (g.shape === 'platform' ? 'platform' : g.name === 'K' || g.name === 'L' ? 'row4' : 'house') as keyof typeof refs })),
  { name: 'K-east (relit)', cx: 2, cz: 4, ref: 'row4East' },
  { name: 'L-east (left alone)', cx: 5, cz: 4, ref: 'row4East' },
];
for (const g of targets) {
  const ref = refs[g.ref];
  const f = await chunkFacts(g.cx, g.cz);
  let sky = 0, blk = 0, n = 0;
  const diffs: string[] = [];
  for (let y = -61; y <= -36; y++) for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
    n++;
    const a = f.light('SkyLight', x, y, z), b = ref.light('SkyLight', x, y, z);
    const c = f.light('BlockLight', x, y, z), d = ref.light('BlockLight', x, y, z);
    if (a !== b) { sky++; if (diffs.length < 4) diffs.push(`sky ${x},${y},${z}: ${a} vs ${b}`); }
    if (c !== d) { blk++; if (diffs.length < 4) diffs.push(`block ${x},${y},${z}: ${c} vs ${d}`); }
  }
  compare[g.name] = { status: f.status, isLightOn: f.isLightOn, skyLightDiffers: `${sky} of ${n}`, blockLightDiffers: `${blk} of ${n}`, diffs, heightmapsSaved: f.hms.length, heightmapsEqualReference: f.hms.map((h, i) => h === ref.hms[i]), poi: f.poi, blockEntities: f.blockEntities };
  console.log(g.name, JSON.stringify(compare[g.name]));
}
compare.REF = { poi: refs.house.poi, hms: refs.house.hms.length };
out.compare = compare;

// Run 2: a second restart, blocks and entities still there.
const s2 = start(dir);
await s2.waitFor(DONE, 0, 300);
await new Promise((r) => setTimeout(r, 3000));
const run2: Record<string, unknown> = {};
for (const g of all) {
  const ox = g.cx * 16, oz = g.cz * 16;
  const blocks = shapeOf(g, ox, oz);
  const answers = await batch(s2, blocks.map(([x, y, z, st]) => `execute if block ${x} ${y} ${z} ${st}`), /Test (passed|failed)|not loaded/);
  const box = `x=${ox},y=-61,z=${oz},dx=15,dy=10,dz=15`;
  const ents = await batch(s2, ['item_frame', 'armor_stand', 'painting'].map((t) => `execute if entity @e[type=minecraft:${t},${box}]`), /Test (passed|failed)/);
  run2[g.name] = { blocks: `${answers.filter((a) => /Test passed/.test(a ?? '')).length} of ${blocks.length}`, entities: ents.map((e) => e?.replace(/^.*System chat: /, '')) };
}
console.log('run2', JSON.stringify(run2));
console.log('exit', await stop(s2));
out.run2 = run2;
await writeFile(`/tmp/claude-0/s/250447040010/scratchpad/wt-b1112/docs/reference/spikes/b1112/results/cq4-7-${version}.json`, JSON.stringify(out, null, 2));
