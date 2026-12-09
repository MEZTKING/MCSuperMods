// Throwaway (B1138, WQ12): the counts the report needs from a Java world's Overworld (finished
// chunks, blocks by name, biome cells by name, block entities by id), read by walking the NBT
// bytes and skipping everything that is not counted (light arrays, height maps, structures,
// ticks), where count-java.ts builds every tag with deepslate first. One thread.
//
//   node count-fast.ts <region folder> [out.json]
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync, inflateSync } from 'node:zlib';

const [dir, out] = process.argv.slice(2) as [string, string | undefined];
let buf: Buffer = Buffer.alloc(0);
let p = 0;
const blocks = new Map<string, number>();
const biomes = new Map<string, number>();
const blockEntities = new Map<string, number>();
let chunks = 0;
let finished = 0;
let sections = 0;
// Chunker's rule (WQ8): a chunk is skipped when its status is one of these; every other chunk is converted.
const UNFINISHED = new Set(['empty', 'structure_starts', 'structure_references', 'biomes', 'noise_biomes', 'noise', 'surface', 'carvers', 'liquid_carvers', 'terrain']);
let inflatedBytes = 0;
const statuses = new Map<string, number>();
const add = (m: Map<string, number>, k: string, n: number) => m.set(k, (m.get(k) ?? 0) + n);
const str = (): string => {
  const n = buf.readUInt16BE(p);
  const s = buf.latin1Slice(p + 2, p + 2 + n);
  p += 2 + n;
  return s;
};
function skip(type: number): void {
  if (type === 1) p += 1;
  else if (type === 2) p += 2;
  else if (type === 3 || type === 5) p += 4;
  else if (type === 4 || type === 6) p += 8;
  else if (type === 7) p += 4 + buf.readInt32BE(p);
  else if (type === 8) p += 2 + buf.readUInt16BE(p);
  else if (type === 11) p += 4 + 4 * buf.readInt32BE(p);
  else if (type === 12) p += 4 + 8 * buf.readInt32BE(p);
  else if (type === 9) {
    const t = buf[p] as number;
    const n = buf.readInt32BE(p + 1);
    p += 5;
    if (t === 1) p += n;
    else if (t === 2) p += 2 * n;
    else if (t === 3 || t === 5) p += 4 * n;
    else if (t === 4 || t === 6) p += 8 * n;
    else for (let i = 0; i < n; i++) skip(t);
  } else if (type === 10) {
    for (;;) {
      const t = buf[p++] as number;
      if (t === 0) break;
      p += 2 + buf.readUInt16BE(p);
      skip(t);
    }
  }
}
const tally = new Uint32Array(4096);
// A paletted container: its palette's names and its packed data; `size` entries, at least `minBits` each.
function container(size: number, minBits: number, into: Map<string, number>): void {
  const names: string[] = [];
  let dataAt = -1;
  let longs = 0;
  for (;;) {
    const t = buf[p++] as number;
    if (t === 0) break;
    const k = str();
    if (k === 'palette' && t === 9) {
      const et = buf[p] as number;
      const n = buf.readInt32BE(p + 1);
      p += 5;
      for (let i = 0; i < n; i++) {
        if (et === 8) names.push(str());
        else {
          let name = '';
          for (;;) {
            const pt = buf[p++] as number;
            if (pt === 0) break;
            const pk = str();
            if ((pk === 'id' || pk === 'Name' || pk === '') && pt === 8) name = str();
            else skip(pt);
          }
          names.push(name);
        }
      }
    } else if (k === 'data' && t === 12) {
      longs = buf.readInt32BE(p);
      dataAt = p + 4;
      p += 4 + 8 * longs;
    } else skip(t);
  }
  if (names.length === 1 || dataAt < 0) {
    if (names.length > 0) add(into, names[0] as string, size);
    return;
  }
  const bits = Math.max(minBits, 32 - Math.clz32(names.length - 1));
  const perLong = Math.floor(64 / bits);
  const mask = bits === 32 ? 0xffffffff : (1 << bits) - 1;
  tally.fill(0, 0, names.length);
  let left = size;
  for (let l = 0; l < longs && left > 0; l++) {
    const hi = buf.readUInt32BE(dataAt + 8 * l);
    const lo = buf.readUInt32BE(dataAt + 8 * l + 4);
    const n = Math.min(perLong, left);
    for (let j = 0, shift = 0; j < n; j++, shift += bits) {
      const v = shift + bits <= 32 ? (lo >>> shift) & mask : shift >= 32 ? (hi >>> (shift - 32)) & mask : ((lo >>> shift) | (hi << (32 - shift))) & mask;
      tally[v] = (tally[v] as number) + 1;
    }
    left -= n;
  }
  for (let i = 0; i < names.length; i++) if (tally[i]) add(into, names[i] as string, tally[i] as number);
}
function chunk(): void {
  p = 1;
  p += 2 + buf.readUInt16BE(p);
  let status = '';
  let sectionsAt = -1;
  let entitiesAt = -1;
  for (;;) {
    const t = buf[p++] as number;
    if (t === 0) break;
    const k = str();
    if ((k === 'Status' || k === 'status') && t === 8) status = str();
    else {
      if (k === 'sections' && t === 9) sectionsAt = p;
      else if (k === 'block_entities' && t === 9) entitiesAt = p;
      skip(t);
    }
  }
  chunks++;
  add(statuses, status, 1);
  if (UNFINISHED.has(status.replace('minecraft:', ''))) return;
  finished++;
  if (sectionsAt >= 0) {
    p = sectionsAt;
    const n = buf.readInt32BE(p + 1);
    p += 5;
    for (let i = 0; i < n; i++) {
      sections++;
      for (;;) {
        const t = buf[p++] as number;
        if (t === 0) break;
        const k = str();
        if (k === 'block_states' && t === 10) container(4096, 4, blocks);
        else if (k === 'biomes' && t === 10) container(64, 1, biomes);
        else skip(t);
      }
    }
  }
  if (entitiesAt >= 0) {
    p = entitiesAt;
    const n = buf.readInt32BE(p + 1);
    p += 5;
    for (let i = 0; i < n; i++) {
      let id = '(no id)';
      for (;;) {
        const t = buf[p++] as number;
        if (t === 0) break;
        const k = str();
        if (k === 'id' && t === 8) id = str();
        else skip(t);
      }
      add(blockEntities, id, 1);
    }
  }
}
const began = performance.now();
for (const file of readdirSync(dir).filter((f) => f.endsWith('.mca'))) {
  const region = readFileSync(`${dir}/${file}`);
  if (region.length < 8192) continue;
  for (let i = 0; i < 1024; i++) {
    const loc = region.readUInt32BE(i * 4);
    if (!loc) continue;
    const start = (loc >>> 8) * 4096;
    const length = region.readUInt32BE(start);
    const body = region.subarray(start + 5, start + 4 + length);
    const kind = region[start + 4];
    buf = kind === 2 ? inflateSync(body) : kind === 1 ? gunzipSync(body) : Buffer.from(body);
    inflatedBytes += buf.length;
    chunk();
  }
}
const seconds = (performance.now() - began) / 1000;
const sorted = (m: Map<string, number>) => Object.fromEntries([...m].sort((a, b) => (a[0] < b[0] ? -1 : 1)));
const sum = (m: Map<string, number>) => [...m.values()].reduce((a, b) => a + b, 0);
const result = { folder: dir.replace(/^.*\/(out|res)\//, ''), seconds: Math.round(seconds * 10) / 10, chunks, finished, chunksPerSecond: Math.round(chunks / seconds), sections, inflatedMb: Math.round(inflatedBytes / 1048576), statuses: Object.fromEntries(statuses), blockNames: blocks.size, blocksCounted: sum(blocks), biomeCells: sum(biomes), blockEntitiesCounted: sum(blockEntities), blocks: sorted(blocks), biomes: sorted(biomes), blockEntities: sorted(blockEntities) };
if (out) writeFileSync(out, `${JSON.stringify(result, null, 1)}\n`);
const { blocks: _b, biomes: _i, blockEntities: _e, ...head } = result;
console.log(JSON.stringify(head));
