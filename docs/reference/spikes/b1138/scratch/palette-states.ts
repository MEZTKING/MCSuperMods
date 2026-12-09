// Throwaway (B1138): every palette entry of a Java world's Overworld whose name matches a pattern,
// with its properties (WQ7: do a mapped block's states come through).
//   node --import ./register.mjs palette-states.ts <world> <pattern>
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { NbtFile, type NbtCompound } from 'deepslate/nbt';
import { blockStateString } from '../../../../../packages/interop/src/world/chunk.ts';
import { decompressChunk, REGION_SECTOR_BYTES } from '../../../../../packages/interop/src/world/region.ts';
const [world, pattern] = process.argv.slice(2) as [string, string];
const dir = existsSync(`${world}/dimensions/minecraft/overworld/region`) ? `${world}/dimensions/minecraft/overworld/region` : `${world}/region`;
const re = new RegExp(pattern);
const seen = new Set<string>();
for (const file of readdirSync(dir).filter((f) => f.endsWith('.mca'))) {
  const region = new Uint8Array(readFileSync(`${dir}/${file}`));
  const view = new DataView(region.buffer);
  if (region.length < 8192) continue;
  for (let i = 0; i < 1024; i++) {
    const loc = view.getUint32(i * 4);
    if (!loc) continue;
    const start = (loc >>> 8) * REGION_SECTOR_BYTES;
    const root = NbtFile.read(decompressChunk(view.getUint8(start + 4), region.subarray(start + 5, start + 4 + view.getUint32(start))), { compression: 'none' }).root;
    if (!root.has('sections')) continue;
    for (const s of root.getList('sections').getItems() as NbtCompound[]) {
      if (!s.has('block_states')) continue;
      const palette = s.getCompound('block_states').get('palette');
      if (!palette?.isList()) continue;
      for (const entry of palette.getItems()) {
        const state = blockStateString(entry);
        if (re.test(state)) seen.add(state);
      }
    }
  }
}
console.log([...seen].sort().join("\n") || `no match in ${dir}`);
