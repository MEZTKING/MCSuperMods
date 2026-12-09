// Throwaway (B1112, CQ3): which old block names the target's game renames on load. Each old name
// (a name of an earlier release missing from the target) goes into a structure template stamped
// with the data version of the last release that had it; the server places every template, saves,
// and the save is read back. 1.13's names come from the game's own flattening table class
// (BlockStateData's string constants), stamped with 1.13.2's data version.
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { NbtFile } from 'deepslate/nbt';
import { DONE, ANY, prepare, start, stop } from './server.ts';
import { batch } from './batch.ts';
import { templateBytes } from './template.ts';
import { readChunkNbt } from './nbtutil.ts';
import { parseChunk, sectionIndexAt } from '../../../../../packages/interop/src/world/chunk.ts';

const version = process.argv[2] ?? '26.3';
const DL = '/tmp/claude-0/s/250447040010/scratchpad/b1112-dl';
const TARGET: Record<string, { dv: number; fmt: number; reg: string; flattening: string }> = {
  '26.3': { dv: 5023, fmt: 121, reg: '26.3', flattening: 'blockstatedata-names-26.3.txt' },
  '26.4': { dv: 5127, fmt: 126, reg: '26.4-snapshot-7', flattening: 'blockstatedata-names-26.3.txt' },
};
const t = TARGET[version] as (typeof TARGET)[string];
const versions = (JSON.parse(await readFile(`${DL}/versions.json`, 'utf8')) as { id: string; type: string; data_version: number }[])
  .filter((v) => v.type === 'release' && v.data_version < t.dv)
  .sort((a, b) => a.data_version - b.data_version);
const reg = async (id: string) => new Set((JSON.parse(await readFile(`${DL}/reg/${id}.json`, 'utf8')) as string[]).map((n) => `minecraft:${n}`));
const target = await reg(t.reg);
const groups: { label: string; dv: number; names: string[] }[] = [];
// 1.13.2: the game's flattening table names.
const flat = (await readFile(`${DL}/${t.flattening}`, 'utf8')).split('\n').filter((n) => n && !target.has(n));
groups.push({ label: '1.13.2 (flattening table)', dv: 1631, names: flat });
const regs = await Promise.all(versions.map(async (v) => ({ v, names: await reg(v.id) })));
regs.forEach(({ v, names }, i) => {
  const later = regs.slice(i + 1).map((r) => r.names);
  const lastSeen = [...names].filter((n) => !target.has(n) && !later.some((l) => l.has(n)));
  if (lastSeen.length > 0) groups.push({ label: v.id, dv: v.data_version, names: lastSeen });
});
console.log(groups.map((g) => `${g.label} (${g.dv}): ${g.names.length}`).join('\n'));

const dir = `/tmp/claude-0/s/250447040010/scratchpad/b1112-runs/renames-${version}`;
const pack = `${dir}/world/datapacks/b1112`;
await rm(dir, { recursive: true, force: true });
await prepare(dir, version);
await mkdir(`${pack}/data/b/structure`, { recursive: true });
await writeFile(`${pack}/pack.mcmeta`, JSON.stringify({ pack: { description: 'b1112', min_format: [t.fmt, 0], max_format: [t.fmt, 0] } }));
for (const [gi, g] of groups.entries()) {
  const blocks = g.names.flatMap((n, i) => [
    { pos: [i * 2, 1, 0] as [number, number, number], state: n },
    { pos: [i * 2, 0, 0] as [number, number, number], state: 'minecraft:dirt' },
  ]);
  await writeFile(`${pack}/data/b/structure/g${gi}.nbt`, templateBytes(g.dv, [g.names.length * 2, 2, 1], blocks, [], g.dv >= 5006 ? 'id' : 'Name'));
}
const s = start(dir);
await s.waitFor(DONE, 0, 300);
const maxLen = Math.max(...groups.map((g) => g.names.length)) * 2;
await s.run(`forceload add 0 0 ${maxLen} ${groups.length * 4}`, ANY);
await new Promise((r) => setTimeout(r, 2000));
const answers = await batch(s, groups.map((_, gi) => `place template b:g${gi} 0 -60 ${gi * 4}`), /Loaded template|System chat: (?!Marked)|not loaded|Failed/);
await s.run('save-all flush', /Saved the game/, 60);
await stop(s);
const problems = s.lines.filter((l) => /\/(WARN|ERROR)\]/.test(l) && !/OFFLINE|authenticate|hackers|online-mode|No key layers/.test(l)).map((l) => l.replace(/^.*?\]: /, ''));

const ow = `${dir}/world/dimensions/minecraft/overworld`;
const cache = new Map<string, ReturnType<typeof parseChunk> | null>();
const stateAt = async (x: number, y: number, z: number) => {
  const key = `${x >> 4},${z >> 4}`;
  if (!cache.has(key)) {
    const root = await readChunkNbt(`${ow}/region`, x >> 4, z >> 4);
    cache.set(key, root === null ? null : parseChunk(new NbtFile('', root, 'none', false, undefined).write()));
  }
  const c = cache.get(key);
  const sec = c?.sections.get(y >> 4);
  return sec ? (sec.palette[sectionIndexAt(sec, x & 15, y & 15, z & 15)] as string) : 'no chunk';
};
const renames: Record<string, { from: string; to: string; stampedAt: string }[]> = {};
const gone: Record<string, string[]> = {};
for (const [gi, g] of groups.entries()) {
  for (const [i, n] of g.names.entries()) {
    const st = await stateAt(i * 2, -59, gi * 4);
    const name = st.replace(/\[.*$/, '');
    if (name === 'minecraft:air') (gone[g.label] ??= []).push(n);
    else (renames[g.label] ??= []).push({ from: n, to: st, stampedAt: String(g.dv) });
  }
}
const out = { version, groups: groups.map((g, gi) => ({ label: g.label, dataVersion: g.dv, names: g.names.length, placed: answers[gi]?.replace(/^.*?\]: /, '') })), renames, gone, problems: problems.slice(0, 40) };
await writeFile(`/tmp/claude-0/s/250447040010/scratchpad/wt-b1112/docs/reference/spikes/b1112/results/cq3-renames-${version}.json`, JSON.stringify(out, null, 1));
console.log(JSON.stringify({ renamed: Object.fromEntries(Object.entries(renames).map(([k, v]) => [k, v.length])), gone: Object.fromEntries(Object.entries(gone).map(([k, v]) => [k, v.length])), problems: problems.length }, null, 1));
