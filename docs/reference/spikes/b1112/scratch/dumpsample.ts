// Throwaway (B1112): print the game's own NBT of the sample block entities, entities and POI.
import { readChunkNbt } from './nbtutil.ts';
const world = process.argv[2] as string;
const base = `${world}/dimensions/minecraft/overworld`;
const r = await readChunkNbt(`${base}/region`, 6, 1);
console.log('palette sample', r?.getList('sections').getItems().find((s) => s.isCompound() && s.getNumber('Y') === -4)?.toString().slice(0, 600));
for (const be of r?.getList('block_entities').getItems() ?? []) console.log('BE', be.toString());
const e = await readChunkNbt(`${base}/entities`, 6, 1);
console.log('ENTITY CHUNK keys', e ? [...e.keys()].join(',') : 'none', e?.get('Position')?.toString(), e?.get('DataVersion')?.toString());
for (const en of e?.getList('Entities').getItems() ?? []) console.log('E', en.toString());
for (const cx of [4, 6]) {
  const p = await readChunkNbt(`${base}/poi`, cx, 1);
  console.log(`POI chunk ${cx},1`, p?.toString() ?? 'none');
}
