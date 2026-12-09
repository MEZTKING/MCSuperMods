/**
 * B1139 spike, throwaway: writes a `.mcstructure` from a box of a Bedrock world that Chunker made,
 * reads it back with the spike's reader and with deepslate, and compares it with the world.
 *
 *   node mcstructure.ts <bedrock world folder> <out file> [out.json]
 */
import { writeFileSync } from 'node:fs';
import {
  actorKey,
  chunkKey,
  type PaletteBlock,
  readActorDigest,
  readBlockEntities,
  TAG_BLOCK_ENTITY,
} from './bedrock.ts';
import { deepslateNbt, fflate } from './deps.ts';
import { readMcstructure, writeMcstructure } from './mcstructure-format.ts';
import { type NbtCompound, plain, readNbt } from './nbt-le.ts';
import { openFolder } from './open.ts';
import { BedrockWorld, bedrockState, bedrockStateTyped } from './world.ts';

const [worldDir, outFile, out] = process.argv.slice(2);
const opened = openFolder(worldDir, { cacheBlocks: 16 });
const world = new BedrockWorld(opened.db);
const origin: [number, number, number] = [0, 99, 0];
const size: [number, number, number] = [24, 6, 28];
const count = size[0] * size[1] * size[2];
const layers: [Int32Array, Int32Array] = [new Int32Array(count).fill(-1), new Int32Array(count).fill(-1)];
const palette: PaletteBlock[] = [];
const rawPalette: NbtCompound[] = [];
const ids = new Map<string, number>();
const idOf = (block: PaletteBlock): number => {
  const key = bedrockState(block);
  let id = ids.get(key);
  if (id === undefined) {
    id = palette.length;
    ids.set(key, id);
    palette.push(block);
    rawPalette.push(block.raw);
  }
  return id;
};
const flat = (x: number, y: number, z: number): number => (x * size[1] + y) * size[2] + z;
for (let x = 0; x < size[0]; x += 1) {
  for (let y = 0; y < size[1]; y += 1) {
    for (let z = 0; z < size[2]; z += 1) {
      for (const layer of [0, 1] as const) {
        const block = world.block(0, origin[0] + x, origin[1] + y, origin[2] + z, layer);
        if (block !== undefined && !(layer === 1 && block.name === 'minecraft:air')) {
          layers[layer][flat(x, y, z)] = idOf(block);
        }
      }
    }
  }
}
const inBox = (x: number, y: number, z: number): boolean =>
  x >= origin[0] && x < origin[0] + size[0] && y >= origin[1] && y < origin[1] + size[1] && z >= origin[2] && z < origin[2] + size[2];
const blockEntities = new Map<number, NbtCompound>();
const entities: NbtCompound[] = [];
for (let cx = origin[0] >> 4; cx <= (origin[0] + size[0] - 1) >> 4; cx += 1) {
  for (let cz = origin[2] >> 4; cz <= (origin[2] + size[2] - 1) >> 4; cz += 1) {
    const value = opened.db.get(chunkKey(cx, cz, 0, TAG_BLOCK_ENTITY));
    for (const entity of value === undefined ? [] : readBlockEntities(value)) {
      const at = plain(entity) as { x: number; y: number; z: number };
      if (inBox(at.x, at.y, at.z)) blockEntities.set(flat(at.x - origin[0], at.y - origin[1], at.z - origin[2]), entity);
    }
    const digestKey = new Uint8Array([...new TextEncoder().encode('digp'), ...chunkKey(cx, cz, 0, 0).subarray(0, 8)]);
    const digest = opened.db.get(digestKey);
    for (const id of digest === undefined ? [] : readActorDigest(digest)) {
      const actor = opened.db.get(actorKey(id));
      if (actor === undefined) continue;
      const { root } = readNbt(actor);
      const pos = (plain(root) as { Pos?: number[] }).Pos;
      if (pos !== undefined && inBox(Math.floor(pos[0]), Math.floor(pos[1]), Math.floor(pos[2]))) entities.push(root);
    }
  }
}
const structure = { formatVersion: 1, size, origin, palette, layers, blockEntities, entities };
const outputs: Record<string, Uint8Array> = {
  'version 1': writeMcstructure(structure, rawPalette),
  'version 2': writeMcstructure(structure, rawPalette, { version: 2 }),
  'version 2, compressed': writeMcstructure(structure, rawPalette, { version: 2, deflate: (data) => fflate.zlibSync(data) }),
};
writeFileSync(outFile, outputs['version 1']);

// Read each back with the spike's reader and compare with the world.
const variants: Record<string, unknown> = {};
for (const [label, bytes] of Object.entries(outputs)) {
  const back = readMcstructure(bytes, (data) => fflate.unzlibSync(data));
  let same = 0;
  let secondLayer = 0;
  for (let x = 0; x < size[0]; x += 1) {
    for (let y = 0; y < size[1]; y += 1) {
      for (let z = 0; z < size[2]; z += 1) {
        const index = flat(x, y, z);
        const first = back.layers[0][index];
        const second = back.layers[1][index];
        const worldFirst = world.block(0, origin[0] + x, origin[1] + y, origin[2] + z);
        const worldSecond = world.block(0, origin[0] + x, origin[1] + y, origin[2] + z, 1);
        const firstSame = first >= 0 && worldFirst !== undefined && bedrockStateTyped(back.palette[first]) === bedrockStateTyped(worldFirst);
        const secondSame = second < 0 ? worldSecond === undefined || worldSecond.name === 'minecraft:air' : worldSecond !== undefined && bedrockStateTyped(back.palette[second]) === bedrockStateTyped(worldSecond);
        if (firstSame && secondSame) same += 1;
        if (second >= 0) secondLayer += 1;
      }
    }
  }
  variants[label] = {
    bytes: bytes.length,
    formatVersion: back.formatVersion,
    positionsSameAsTheWorld: same,
    secondLayerBlocks: secondLayer,
    paletteEntries: back.palette.length,
    blockEntities: back.blockEntities.size,
    entities: back.entities.length,
  };
}
const back = readMcstructure(outputs['version 1']);
const viaDeepslate = deepslateNbt.NbtFile.read(outputs['version 1'], { littleEndian: true, compression: 'none' });
const result = {
  file: outFile.split('/').pop(),
  origin,
  size,
  positions: count,
  variants,
  blockEntities: [...back.blockEntities.entries()].map(([index, entity]) => `${index}: ${(plain(entity) as { id: string }).id}`),
  entities: back.entities.map((entity) => (plain(entity) as { identifier: string }).identifier),
  deepslateReadsVersion1: viaDeepslate.root.getCompound('structure').getCompound('palette').getCompound('default').getList('block_palette').length === back.palette.length,
  paletteSample: back.palette.slice(0, 10).map(bedrockStateTyped),
};
if (out) writeFileSync(out, `${JSON.stringify(result, null, 2)}\n`);
console.log(JSON.stringify(result, null, 1));
