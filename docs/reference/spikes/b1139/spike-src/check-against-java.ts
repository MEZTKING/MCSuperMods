/**
 * B1139 spike, throwaway: is what the reader decodes from Chunker's Bedrock world what the Java
 * world held? Compares the two block by block, biome cell by biome cell.
 *
 *   node check-against-java.ts <java world> <bedrock world> [out.json] [sub-chunk shift]
 */
import { writeFileSync } from 'node:fs';
import { javaBlockAt, readJavaChunk } from './anvil.ts';
import { chunkKey, decodeData3d, parseKey, TAG_DATA3D, TAG_LEGACY_VERSION } from './bedrock.ts';
import { plain } from './nbt-le.ts';
import { openFolder } from './open.ts';
import { BedrockWorld, bedrockState } from './world.ts';

const [javaDir, bedrockDir, out, shift] = process.argv.slice(2);
const opened = openFolder(bedrockDir);
const world = new BedrockWorld(opened.db);
world.subChunkShift = Number(shift ?? 0);

// 1. The marker blocks, at the coordinates the commands gave.
const markers: [number, number, number, number, string, number?][] = [
  [0, 1, 100, 2, 'minecraft:gold_block'],
  [0, 2, 100, 1, 'minecraft:iron_block'],
  [0, 3, 101, 5, 'minecraft:emerald_block'],
  [0, 5, 103, 3, 'minecraft:lapis_block'],
  [0, 15, 100, 0, 'minecraft:redstone_block'],
  [0, 0, 100, 15, 'minecraft:coal_block'],
  [0, 16, 100, 16, 'minecraft:copper_block'],
  [0, 4, -60, 4, 'minecraft:diamond_block'],
  [0, 4, 310, 4, 'minecraft:netherite_block'],
  [0, 7, 100, 7, 'minecraft:oak_stairs'],
  [0, 7, 100, 7, 'minecraft:water', 1],
  [0, 8, 100, 7, 'minecraft:oak_stairs'],
  [0, 8, 100, 7, 'minecraft:air', 1],
  [0, 12, 100, 7, 'minecraft:sea_pickle'],
  [0, 12, 100, 7, 'minecraft:water', 1],
  [0, 2, 100, 10, 'minecraft:chest'],
  [1, 3, 64, 5, 'minecraft:gold_block'],
  [2, 3, 70, 5, 'minecraft:gold_block'],
];
const markerRows = markers.map(([dimension, x, y, z, expected, layer]) => {
  const block = world.block(dimension, x, y, z, layer ?? 0);
  const found = block === undefined ? '(no sub-chunk or layer)' : bedrockState(block);
  const ok = block?.name === expected || (block === undefined && expected === 'minecraft:air');
  return { dimension, x, y, z, layer: layer ?? 0, expected, found, ok };
});

// 2. Every block of every chunk both worlds have.
const chunks: { dimension: number; x: number; z: number }[] = [];
for (const [key] of opened.db.entries()) {
  const parsed = parseKey(key);
  if (parsed.kind === 'chunk' && parsed.tag === TAG_LEGACY_VERSION) chunks.push(parsed);
}
let positions = 0;
let sameName = 0;
const renamed = new Map<string, number>();
const biomePairs = new Map<string, Map<number, number>>();
let biomeCells = 0;
const heights: { columns: number; storedMinusHighestBlock: Record<string, number> } = {
  columns: 0,
  storedMinusHighestBlock: {},
};
const yRange: [number, number][] = [
  [-64, 319],
  [0, 255],
  [0, 255],
];
for (const { dimension, x: cx, z: cz } of chunks) {
  const java = readJavaChunk(javaDir, dimension, cx, cz);
  if (java === undefined || java.status !== 'minecraft:full') continue;
  const [minY, maxY] = yRange[dimension];
  const stored = opened.db.get(chunkKey(cx, cz, dimension, TAG_DATA3D));
  const data3d = stored === undefined ? undefined : decodeData3d(stored);
  for (let lx = 0; lx < 16; lx += 1) {
    for (let lz = 0; lz < 16; lz += 1) {
      const x = cx * 16 + lx;
      const z = cz * 16 + lz;
      let top = minY - 1;
      for (let y = minY; y <= maxY; y += 1) {
        const javaName = javaBlockAt(java, x, y, z)?.name ?? 'minecraft:air';
        const bedrockName = world.block(dimension, x, y, z)?.name ?? 'minecraft:air';
        positions += 1;
        if (javaName === bedrockName) sameName += 1;
        else {
          const pair = `${javaName} -> ${bedrockName}`;
          renamed.set(pair, (renamed.get(pair) ?? 0) + 1);
        }
        if (bedrockName !== 'minecraft:air') top = y;
      }
      // What is the stored height, against the highest block the sub-chunks hold in the column?
      if (data3d === undefined) continue;
      heights.columns += 1;
      const offset = String(data3d.heights[lz * 16 + lx] - top);
      heights.storedMinusHighestBlock[offset] = (heights.storedMinusHighestBlock[offset] ?? 0) + 1;
    }
  }
  // Biomes: Java stores 4 by 4 by 4 cells; Bedrock stores every block.
  for (const section of java.sections.values()) {
    if (section.y * 16 < minY || section.y * 16 > maxY) continue;
    for (let cell = 0; cell < 64; cell += 1) {
      const name = section.biomePalette[section.biomeIndices[cell]];
      const x = cx * 16 + (cell & 3) * 4 + 1;
      const z = cz * 16 + ((cell >> 2) & 3) * 4 + 1;
      const y = section.y * 16 + (cell >> 4) * 4 + 1;
      const id = world.biome(dimension, x, y, z);
      if (id === undefined) continue;
      biomeCells += 1;
      const ids = biomePairs.get(name) ?? new Map<number, number>();
      ids.set(id, (ids.get(id) ?? 0) + 1);
      biomePairs.set(name, ids);
    }
  }
}

// 3. Block entities, by position.
const javaBlockEntities: Record<string, number> = {};
for (const { dimension, x, z } of chunks) {
  for (const entity of readJavaChunk(javaDir, dimension, x, z)?.blockEntities ?? []) {
    const id = String((plain(entity) as Record<string, unknown>).id);
    javaBlockEntities[id] = (javaBlockEntities[id] ?? 0) + 1;
  }
}

const result = {
  java: javaDir.split('/').slice(-2).join('/'),
  bedrock: bedrockDir.split('/').pop(),
  markers: markerRows,
  markersRight: markerRows.filter((row) => row.ok).length,
  chunksCompared: chunks.length,
  positions,
  sameName,
  sameNameShare: positions === 0 ? 0 : sameName / positions,
  differentNames: [...renamed.entries()].sort((a, b) => b[1] - a[1]).slice(0, 60),
  differentNamePairs: renamed.size,
  heights: {
    columns: heights.columns,
    storedMinusHighestBlock: Object.fromEntries(
      Object.entries(heights.storedMinusHighestBlock)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8),
    ),
  },
  biomeCells,
  biomes: Object.fromEntries(
    [...biomePairs.entries()].sort().map(([name, ids]) => [name, Object.fromEntries(ids)]),
  ),
  biomesOneToOne: [...biomePairs.values()].every((ids) => ids.size === 1),
  javaBlockEntities,
};
if (out) writeFileSync(out, `${JSON.stringify(result, null, 2)}\n`);
console.log(JSON.stringify({ ...result, differentNames: result.differentNames.slice(0, 25) }, null, 1));
