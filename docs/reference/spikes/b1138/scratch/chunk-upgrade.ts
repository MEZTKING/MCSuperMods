// Throwaway (B1138): per chunk status of a region folder: chunks, sections, sections that are not all air,
// palette entries, a retrogen tag if there is one, and how many longs the biome data of a section has.
//   node --import ./register.mjs chunk-upgrade.ts <region dir>
import { readdirSync, readFileSync } from 'node:fs';
import { NbtFile, type NbtCompound } from 'deepslate/nbt';
import { blockStateString } from '../../../../../packages/interop/src/world/chunk.ts';
import { decompressChunk, REGION_SECTOR_BYTES } from '../../../../../packages/interop/src/world/region.ts';
const dir = process.argv[2] as string;
const by = new Map<string, { chunks: number; sections: number; nonAirSections: number; palette: number; retro: string; biomeLongs: Map<number, number> }>();
for (const file of readdirSync(dir).filter((f) => f.endsWith('.mca'))) {
  const region = new Uint8Array(readFileSync(`${dir}/${file}`));
  const view = new DataView(region.buffer);
  for (let i = 0; i < 1024; i++) {
    const loc = view.getUint32(i * 4);
    if (!loc) continue;
    const start = (loc >>> 8) * REGION_SECTOR_BYTES;
    const root = NbtFile.read(decompressChunk(view.getUint8(start + 4), region.subarray(start + 5, start + 4 + view.getUint32(start))), { compression: 'none' }).root;
    const status = root.has('status') ? root.getString('status') : root.getString('Status');
    const key = `${status}${root.has('retrogen') ? ' +retrogen' : ''}${root.has('below_zero_retrogen') ? ' +below_zero_retrogen' : ''}`;
    const e = by.get(key) ?? { chunks: 0, sections: 0, nonAirSections: 0, palette: 0, retro: '', biomeLongs: new Map() };
    by.set(key, e);
    e.chunks++;
    if (root.has('retrogen') && !e.retro) e.retro = JSON.stringify(root.getCompound('retrogen').toSimplifiedJson()).slice(0, 300);
    for (const s of (root.has('sections') ? root.getList('sections').getItems() : []) as NbtCompound[]) {
      e.sections++;
      if (s.has('block_states')) {
        const p = s.getCompound('block_states').getList('palette').getItems();
        e.palette += p.length;
        if (p.length > 1 || blockStateString(p[0] as never) !== 'minecraft:air') e.nonAirSections++;
      }
      if (s.has('biomes')) { const b = s.getCompound('biomes'); const n = b.has('data') ? b.getLongArray('data').length : 0; e.biomeLongs.set(n, (e.biomeLongs.get(n) ?? 0) + 1); }
    }
  }
}
for (const [k, e] of by) console.log(k, JSON.stringify({ ...e, biomeLongs: [...e.biomeLongs].sort((a, b) => b[1] - a[1]).slice(0, 6) }));
