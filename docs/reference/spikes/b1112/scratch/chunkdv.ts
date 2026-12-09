// Throwaway (B1112): data versions of level.dat and of a few chunks in each dimension folder.
import { readFile, readdir } from 'node:fs/promises';
import { NbtFile } from 'deepslate/nbt';
import { decompressChunk, locateChunk } from '../../../../../packages/interop/src/world/region.ts';
const world = process.argv[2] as string;
const level = NbtFile.read(new Uint8Array(await readFile(`${world}/level.dat`))).root;
const data = level.getCompound('Data');
console.log('level.dat Data.DataVersion', data.getNumber('DataVersion'), 'version name', data.getCompound('Version').getString('Name'));
for (const dim of ['overworld', 'the_nether', 'the_end']) {
  const dir = `${world}/dimensions/minecraft/${dim}/region`;
  const counts = new Map<string, number>();
  for (const f of await readdir(dir)) {
    const bytes = new Uint8Array(await readFile(`${dir}/${f}`));
    for (let i = 0; i < 1024; i++) {
      const s = locateChunk(bytes, i & 31, i >> 5);
      if (s === null) continue;
      const root = NbtFile.read(decompressChunk(s.compression, s.payload), { compression: 'none' }).root;
      const key = `${root.getNumber('DataVersion')} ${root.getString('Status')}`;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }
  console.log(dim, [...counts].map(([k, v]) => `${k}: ${v}`).join('; '));
}
