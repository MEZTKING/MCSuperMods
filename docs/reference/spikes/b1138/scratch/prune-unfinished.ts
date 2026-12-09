// Throwaway (B1138): in a COPY of a 26.4 snapshot world, forget every chunk that is not finished,
// by zeroing its entry in the region file's header (the chunk's bytes stay; nothing is rewritten).
// Chunker 1.21.0 reads a chunk's `Status`; 26.4-snapshot-7 writes `status`, so without this every
// part-made chunk at the edge of the explored land is converted as if it were finished.
//   node --import ./register.mjs prune-unfinished.ts <world copy>
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { NbtFile } from 'deepslate/nbt';
import { decompressChunk, REGION_SECTOR_BYTES } from '../../../../../packages/interop/src/world/region.ts';

const UNFINISHED = new Set(['empty', 'structure_starts', 'structure_references', 'biomes', 'noise_biomes', 'noise', 'surface', 'carvers', 'liquid_carvers', 'terrain']);
const world = process.argv[2] as string;
let kept = 0;
let dropped = 0;
for (const dim of readdirSync(`${world}/dimensions/minecraft`)) {
  const dir = `${world}/dimensions/minecraft/${dim}/region`;
  if (!existsSync(dir)) continue;
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.mca'))) {
    const region = readFileSync(`${dir}/${file}`);
    if (region.length < 2 * REGION_SECTOR_BYTES) continue;
    let changed = false;
    for (let i = 0; i < 1024; i++) {
      const loc = region.readUInt32BE(i * 4);
      if (!loc) continue;
      const start = (loc >>> 8) * REGION_SECTOR_BYTES;
      const root = NbtFile.read(decompressChunk(region[start + 4] as number, new Uint8Array(region.subarray(start + 5, start + 4 + region.readUInt32BE(start)))), { compression: 'none' }).root;
      const status = (root.hasString('Status') ? root.getString('Status') : root.hasString('status') ? root.getString('status') : 'full').replace('minecraft:', '');
      if (UNFINISHED.has(status)) {
        region.writeUInt32BE(0, i * 4);
        changed = true;
        dropped++;
      } else kept++;
    }
    if (changed) writeFileSync(`${dir}/${file}`, region);
  }
}
console.log(`kept ${kept} chunks, forgot ${dropped} unfinished ones`);
