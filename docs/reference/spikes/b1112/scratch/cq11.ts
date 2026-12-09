// Throwaway (B1112, CQ11): a world made by an older server (1.18 or 1.21.11), its folders, read
// as it is, then opened by a 26.x server: where the dimensions go, and whether marker blocks stay.
import { cp, readdir, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { DONE, JAVA21, prepare, start, stop } from './server.ts';
import { readChunkNbt } from './nbtutil.ts';
import { parseChunk, sectionIndexAt } from '../../../../../packages/interop/src/world/chunk.ts';

const old = process.argv[2] ?? '1.18';
const target = process.argv[3] ?? '26.3';
const root = '/tmp/claude-0/s/250447040010/scratchpad/b1112-runs';
const oldDir = `${root}/cq11-${old}`;
const newDir = `${root}/cq11-${old}-in-${target}`;
const MARKS: [string, number, number, number][] = [
  ['minecraft:overworld', 5, 200, 5],
  ['minecraft:the_nether', 5, 100, 5],
  ['minecraft:the_end', 5, 100, 5],
];

async function walk(d: string, prefix = '', depth = 0): Promise<string[]> {
  const out: string[] = [];
  for (const e of await readdir(d, { withFileTypes: true })) {
    const p = join(d, e.name);
    if (e.isDirectory()) {
      if (depth < 4) out.push(...(await walk(p, `${prefix}${e.name}/`, depth + 1)));
    } else if (/\.mca$/.test(e.name) || e.name === 'level.dat') out.push(`${prefix}${e.name}`);
  }
  return out;
}

if (process.argv[4] !== 'reuse') {
  await rm(oldDir, { recursive: true, force: true });
  await prepare(oldDir, old, { 'level-type': 'flat', 'level-seed': '2' });
  const s = start(oldDir, [], false, JAVA21);
  console.log(old, 'done', (await s.waitFor(DONE, 0, 300)) !== undefined);
  for (const [dim, x, y, z] of MARKS) {
    console.log(await s.run(`execute in ${dim} run forceload add 0 0`, /System chat|Marked|chunk|Chunk/i));
    console.log(await s.run(`execute in ${dim} run setblock ${x} ${y} ${z} minecraft:gold_block`, /System chat|Changed|placed|Could not|not loaded/i));
  }
  console.log(await s.run('save-all flush', /Saved the game|System chat/, 60));
  console.log('exit', await stop(s));
}
console.log(`== ${old} world files:\n${(await walk(join(oldDir, 'world'))).join('\n')}`);

// Read the markers as they are, through the interop chunk reader.
const legacyRegion: Record<string, string> = {
  'minecraft:overworld': 'region',
  'minecraft:the_nether': 'DIM-1/region',
  'minecraft:the_end': 'DIM1/region',
};
for (const [dim, x, y, z] of MARKS) {
  const nbt = await readChunkNbt(join(oldDir, 'world', legacyRegion[dim] as string), 0, 0);
  if (nbt === null) { console.log(dim, 'no chunk'); continue; }
  const { NbtFile } = await import('deepslate/nbt');
  const bytes = new NbtFile('', nbt, 'none', false, undefined).write();
  try {
    const chunk = parseChunk(bytes);
    const sec = chunk.sections.get(y >> 4);
    const state = sec ? sec.palette[sectionIndexAt(sec, x & 15, y & 15, z & 15)] : 'no section';
    console.log(`interop reads ${dim} as written by ${old}: DataVersion ${chunk.dataVersion}, Status ${chunk.status}, block ${state}`);
  } catch (e) {
    console.log(`interop refuses ${dim} of ${old}: ${String(e)}`);
  }
}

// Open a copy with the 26.x server.
await rm(newDir, { recursive: true, force: true });
await prepare(newDir, target, { 'level-type': 'minecraft\\:flat' });
await cp(join(oldDir, 'world'), join(newDir, 'world'), { recursive: true });
await rm(join(newDir, 'world', 'session.lock'), { force: true });
const t = start(newDir);
const done = await t.waitFor(DONE, 0, 600);
console.log(target, 'done', done ?? 'never', t.lines.filter((l) => /upgrad|migrat|convert|Moving|move|legacy|Fixer|old/i.test(l)).slice(0, 20).join('\n'));
for (const [dim, x, y, z] of MARKS) {
  await t.run(`execute in ${dim} run forceload add 0 0`, /System chat|chunk/i);
  await new Promise((r) => setTimeout(r, 2000));
  console.log(dim, await t.run(`execute in ${dim} if block ${x} ${y} ${z} minecraft:gold_block`, /Test (passed|failed)|not loaded|System chat/));
}
console.log(await t.run('save-all flush', /Saved the game|System chat/, 60));
console.log('exit', await stop(t));
console.log(`== after ${target}:\n${(await walk(join(newDir, 'world'))).join('\n')}`);
for (const f of ['region', 'DIM-1', 'DIM1']) {
  try { await stat(join(newDir, 'world', f)); console.log(`old folder ${f} still there`); } catch { console.log(`old folder ${f} gone`); }
}
