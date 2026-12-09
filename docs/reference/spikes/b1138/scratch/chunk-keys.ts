// Throwaway (B1138): the top-level keys of the first chunks of a region folder, with their status.
//   node --import ./register.mjs chunk-keys.ts <region dir> [how many]
import { readdirSync, readFileSync } from 'node:fs';
import { NbtFile } from 'deepslate/nbt';
import { decompressChunk, REGION_SECTOR_BYTES } from '../../../../../packages/interop/src/world/region.ts';
const [dir, many] = process.argv.slice(2);
const seen = new Map<string, number>();
for (const file of readdirSync(dir as string).filter((f) => f.endsWith('.mca'))) {
  const region = new Uint8Array(readFileSync(`${dir}/${file}`));
  const view = new DataView(region.buffer);
  for (let i = 0; i < 1024; i++) {
    const loc = view.getUint32(i * 4);
    if (!loc) continue;
    const start = (loc >>> 8) * REGION_SECTOR_BYTES;
    const root = NbtFile.read(decompressChunk(view.getUint8(start + 4), region.subarray(start + 5, start + 4 + view.getUint32(start))), { compression: 'none' }).root;
    const status = ['Status', 'status'].filter((k) => root.has(k)).map((k) => `${k}=${root.getString(k)}`).join(' ');
    const key = `${[...root.keys()].sort().join(',')} | ${status} | DataVersion ${root.getNumber('DataVersion')}`;
    seen.set(key, (seen.get(key) ?? 0) + 1);
  }
}
for (const [k, n] of [...seen].sort((a, b) => b[1] - a[1]).slice(0, Number(many ?? 8))) console.log(n, k);
