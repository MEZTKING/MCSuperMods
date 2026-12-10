// B1215 scratch: the handover facts of a saved world (data versions, the status key, how a
// section's biomes are stored), read with tools/measure-building-facts' own NBT and region readers.
// node docs/reference/spikes/b1215/src/save_check.ts <repository> <world folder>
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';

const [repo, world] = process.argv.slice(2) as [string, string];
const nbt = await import(join(repo, 'tools/measure-building-facts/nbt.ts'));
const region = await import(join(repo, 'tools/measure-building-facts/region.ts'));

const level = nbt.readNbt(gunzipSync(readFileSync(join(world, 'level.dat'))));
const data = nbt.compoundAt(level, 'Data');
console.log('level.dat DataVersion', nbt.numberAt(data, 'DataVersion'), 'root', nbt.numberAt(level, 'DataVersion'));
const version = nbt.compoundAt(data, 'Version');
console.log('level.dat Version', nbt.stringAt(version, 'Name'), nbt.numberAt(version, 'Id'));

const folders = ['region', 'dimensions/minecraft/overworld/region'];
const counts = new Map<string, number>();
for (const folder of folders) {
  let files: string[] = [];
  try {
    files = readdirSync(join(world, folder)).filter((f) => f.endsWith('.mca'));
  } catch {
    continue;
  }
  for (const file of files) {
    const [, rx, rz] = /^r\.(-?\d+)\.(-?\d+)\.mca$/.exec(file) as unknown as [string, string, string];
    const bytes = new Uint8Array(readFileSync(join(world, folder, file)));
    for (let i = 0; i < 1024; i++) {
      const cx = Number(rx) * 32 + (i % 32);
      const cz = Number(rz) * 32 + Math.floor(i / 32);
      const chunk = region.chunkInRegion(bytes, cx, cz);
      if (chunk === null) continue;
      const keys = [...chunk.value.keys()].filter((k: string) => /status/i.test(k)).join(',');
      const status = nbt.stringAt(chunk, 'status') ?? nbt.stringAt(chunk, 'Status');
      const add = (key: string): void => {
        counts.set(key, (counts.get(key) ?? 0) + 1);
      };
      add(`${folder} DataVersion ${nbt.numberAt(chunk, 'DataVersion')}`);
      add(`${folder} status keys [${keys}] ${status}`);
      if (status !== 'minecraft:full') continue;
      for (const section of nbt.listAt(chunk, 'sections')) {
        const biomes = nbt.compoundAt(section, 'biomes');
        const palette = nbt.listAt(biomes, 'palette');
        const dataTag = nbt.member(biomes, 'data');
        if (palette.length < 2 || dataTag === undefined) continue;
        const longs = (dataTag.value as BigInt64Array).length;
        const bits = Math.max(1, Math.ceil(Math.log2(palette.length)));
        const perLong = Math.floor(64 / bits);
        const kind =
          longs === Math.ceil(64 / perLong) ? 'cells (64)' : longs === Math.ceil(4096 / perLong) ? 'blocks (4096)' : `other (${longs} longs, ${bits} bits)`;
        add(`${folder} section biomes ${kind}`);
      }
    }
  }
}
for (const [key, n] of [...counts].sort()) console.log(n, key);
