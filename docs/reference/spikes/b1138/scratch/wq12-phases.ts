// Throwaway (B1138): where the time goes when a Java world's chunks are read (WQ12). For every
// chunk of a region folder: reading the file, inflating the chunk (Node's zlib), finding its status
// by scanning the inflated bytes without parsing, and parsing the NBT with deepslate.
//
//   node --import ./register.mjs wq12-phases.ts <region folder> [out.json]
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { NbtFile } from 'deepslate/nbt';
import { REGION_SECTOR_BYTES } from '../../../../../packages/interop/src/world/region.ts';

const [dir, out] = process.argv.slice(2) as [string, string | undefined];
const UNFINISHED = new Set(['empty', 'structure_starts', 'structure_references', 'biomes', 'noise_biomes', 'noise', 'surface', 'carvers', 'liquid_carvers', 'terrain']);
const needle = Buffer.from([8, 0, 6, ...Buffer.from('Status')]);
const needleLower = Buffer.from([8, 0, 6, ...Buffer.from('status')]);
let chunks = 0, finished = 0, finishedByParse = 0, files = 0, fileBytes = 0, rawBytes = 0;
let tRead = 0, tInflate = 0, tScan = 0, tParse = 0;
const now = () => performance.now();
for (const file of readdirSync(dir).filter((f) => f.endsWith('.mca'))) {
  let t = now();
  const region = readFileSync(`${dir}/${file}`);
  tRead += now() - t;
  files++;
  fileBytes += region.length;
  if (region.length < 8192) continue;
  for (let i = 0; i < 1024; i++) {
    const loc = region.readUInt32BE(i * 4);
    if (!loc) continue;
    const start = (loc >>> 8) * REGION_SECTOR_BYTES;
    const length = region.readUInt32BE(start);
    if (region[start + 4] !== 2) continue;
    t = now();
    const raw = inflateSync(region.subarray(start + 5, start + 4 + length));
    tInflate += now() - t;
    chunks++;
    rawBytes += raw.length;
    t = now();
    let at = raw.indexOf(needle);
    if (at < 0) at = raw.indexOf(needleLower);
    if (at >= 0) {
      const len = raw.readUInt16BE(at + 9);
      const status = raw.toString('utf8', at + 11, at + 11 + len).replace(/^minecraft:/, '');
      if (!UNFINISHED.has(status)) finished++;
    }
    tScan += now() - t;
    t = now();
    const root = NbtFile.read(raw, { compression: 'none' }).root;
    tParse += now() - t;
    const status = (root.has('Status') ? root.getString('Status') : root.getString('status')).replace(/^minecraft:/, '');
    if (!UNFINISHED.has(status)) finishedByParse++;
  }
}
const result = { folder: dir.replace(/^.*\/(big|out)/, '$1'), files, fileMb: +(fileBytes / 1e6).toFixed(1), chunks, finishedByScan: finished, finishedByParse, inflatedMb: +(rawBytes / 1e6).toFixed(1), seconds: { readFiles: +(tRead / 1000).toFixed(2), inflate: +(tInflate / 1000).toFixed(2), statusByScan: +(tScan / 1000).toFixed(3), parseNbt: +(tParse / 1000).toFixed(2) } };
if (out) writeFileSync(out, `${JSON.stringify(result, null, 1)}\n`);
console.log(JSON.stringify(result));
