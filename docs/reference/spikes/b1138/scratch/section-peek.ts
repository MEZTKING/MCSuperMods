// Throwaway (B1138): the first section with more than one biome in a region folder, in full.
import { readdirSync, readFileSync } from 'node:fs';
import { NbtFile, type NbtCompound } from 'deepslate/nbt';
import { decompressChunk, REGION_SECTOR_BYTES } from '../../../../../packages/interop/src/world/region.ts';
import { text } from './nbtdump.ts';
const dir = process.argv[2] as string;
outer: for (const file of readdirSync(dir).filter((f) => f.endsWith('.mca'))) {
  const region = new Uint8Array(readFileSync(`${dir}/${file}`));
  const view = new DataView(region.buffer);
  for (let i = 0; i < 1024; i++) {
    const loc = view.getUint32(i * 4);
    if (!loc) continue;
    const start = (loc >>> 8) * REGION_SECTOR_BYTES;
    const root = NbtFile.read(decompressChunk(view.getUint8(start + 4), region.subarray(start + 5, start + 4 + view.getUint32(start))), { compression: 'none' }).root;
    if (!root.has('isLightOn')) continue;
    for (const s of root.getList('sections').getItems() as NbtCompound[]) {
      const b = s.getCompound('biomes');
      if (b.getList('palette').length > 1) {
        console.log(file, i, 'Y', s.getNumber('Y'), text(b, 0, 4), 'block_states keys', [...s.getCompound('block_states').keys()], 'section keys', [...s.keys()]);
        console.log(JSON.stringify(b.toSimplifiedJson(), (_, v) => (typeof v === 'bigint' ? String(v) : v)));
        break outer;
      }
    }
  }
}
