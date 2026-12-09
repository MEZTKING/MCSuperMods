/**
 * B1139 spike, throwaway: reads a whole Bedrock world and says what is in it.
 *
 *   node census.ts <bedrock world folder> [out.json]
 *
 * Counts every key by kind, every chunk record by tag and dimension, sub-chunk versions, bits a
 * block, layers, blocks by name, biome ids, block entities and entities by id, and `level.dat`.
 */
import { writeFileSync } from 'node:fs';
import {
  CHUNK_TAGS,
  decodeData2d,
  decodeData3d,
  decodeSubChunk,
  parseKey,
  readActorDigest,
  readBlockEntities,
  readLevelDat,
  summariseLevel,
  TAG_BLOCK_ENTITY,
  TAG_DATA2D,
  TAG_DATA3D,
  TAG_ENTITY,
  TAG_SUBCHUNK,
  TAG_VERSION,
  TAG_LEGACY_VERSION,
} from './bedrock.ts';
import { plain, readNbt, readNbtSequence } from './nbt-le.ts';
import { openFolder } from './open.ts';

const bump = (map: Record<string, number>, key: string | number, by = 1): void => {
  map[key] = (map[key] ?? 0) + by;
};
const sorted = (map: Record<string, number>): Record<string, number> =>
  Object.fromEntries(Object.entries(map).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])));

export function census(worldDir: string, verifyChecksums = false): Record<string, unknown> {
  const started = performance.now();
  const world = openFolder(worldDir, { verifyChecksums });
  const level = readLevelDat(world.levelDat);
  const keysByKind: Record<string, number> = {};
  const textKeys: Record<string, number> = {};
  const chunkRecords: Record<string, Record<string, number>> = {};
  const chunks: Record<string, Set<string>> = {};
  const subChunkVersions: Record<string, number> = {};
  const subChunkYRange: Record<string, [number, number]> = {};
  const bitsPerBlock: Record<string, number> = {};
  const layerCounts: Record<string, number> = {};
  const zeroBits: Record<string, number> = {};
  const paletteVersions: Record<string, number> = {};
  const blocks: Record<string, Record<string, number>> = {};
  const secondLayerBlocks: Record<string, number> = {};
  const biomeIds: Record<string, Record<string, number>> = {};
  const biomeBits: Record<string, number> = {};
  const biomeSectionCounts: Record<string, number> = {};
  const chunkVersions: Record<string, number> = {};
  const blockEntities: Record<string, Record<string, number>> = {};
  const entities: Record<string, Record<string, number>> = {};
  const entityStorage: Record<string, number> = {};
  const valueBytes: Record<string, number> = {};
  const samples: Record<string, unknown> = {};
  const unknownKeys: string[] = [];
  const actors = new Map<string, string>();
  let digestIds = 0;
  let keys = 0;
  let bytes = 0;

  for (const [key, value] of world.db.entries()) {
    keys += 1;
    bytes += key.length + value.length;
    const parsed = parseKey(key);
    if (parsed.kind === 'chunk') {
      const dim = String(parsed.dimension);
      const tagName = CHUNK_TAGS[parsed.tag];
      bump(keysByKind, 'chunk record');
      bump((chunkRecords[dim] ??= {}), `${parsed.tag} ${tagName}`);
      bump(valueBytes, `${parsed.tag} ${tagName}`, value.length);
      (chunks[dim] ??= new Set()).add(`${parsed.x},${parsed.z}`);
      if (parsed.tag === TAG_SUBCHUNK) {
        const sub = decodeSubChunk(value);
        bump(subChunkVersions, sub.version);
        bump(layerCounts, sub.layers.length);
        const y = parsed.subChunk as number;
        if (sub.yIndex !== undefined && sub.yIndex !== y) bump(subChunkVersions, 'y index differs from key');
        const range = (subChunkYRange[dim] ??= [y, y]);
        range[0] = Math.min(range[0], y);
        range[1] = Math.max(range[1], y);
        sub.layers.forEach((layer, index) => {
          bump(bitsPerBlock, layer.bitsPerBlock);
          if (layer.zeroBitsHadLength !== undefined) {
            bump(zeroBits, layer.zeroBitsHadLength ? 'with a length' : 'no length');
          }
          const counts = new Uint32Array(layer.palette.length);
          for (let i = 0; i < 4096; i += 1) counts[layer.indices[i]] += 1;
          layer.palette.forEach((block, p) => {
            if (block.version !== undefined) bump(paletteVersions, block.version);
            if (index === 0) bump((blocks[dim] ??= {}), block.name, counts[p]);
            else if (block.name !== 'minecraft:air') bump(secondLayerBlocks, block.name, counts[p]);
          });
        });
      } else if (parsed.tag === TAG_DATA3D) {
        const data = decodeData3d(value);
        bump(biomeSectionCounts, data.sections.length);
        if (data.bytesLeft !== 0) bump(biomeSectionCounts, 'bytes left over');
        for (const section of data.sections) {
          bump(biomeBits, section.repeated ? 'repeat (0xff)' : section.bitsPerBlock);
          const counts = new Uint32Array(section.palette.length);
          for (let i = 0; i < 4096; i += 1) counts[section.indices[i]] += 1;
          section.palette.forEach((id, p) => bump((biomeIds[dim] ??= {}), id, counts[p]));
        }
      } else if (parsed.tag === TAG_DATA2D) {
        const data = decodeData2d(value);
        for (const id of data.biomes) bump((biomeIds[dim] ??= {}), id);
        bump(biomeSectionCounts, `2D ${value.length} bytes`);
      } else if (parsed.tag === TAG_VERSION || parsed.tag === TAG_LEGACY_VERSION) {
        bump(chunkVersions, `${tagName} ${value[0]} (${value.length} byte)`);
      } else if (parsed.tag === TAG_BLOCK_ENTITY) {
        for (const entity of readBlockEntities(value)) {
          const data = plain(entity) as Record<string, unknown>;
          bump((blockEntities[dim] ??= {}), String(data.id));
          samples[`block entity ${data.id}`] ??= data;
        }
      } else if (parsed.tag === TAG_ENTITY) {
        for (const entity of readNbtSequence(value)) {
          const data = plain(entity) as Record<string, unknown>;
          bump((entities[dim] ??= {}), String(data.identifier ?? data.id));
          bump(entityStorage, 'chunk record 50');
          samples[`entity ${data.identifier ?? data.id}`] ??= data;
        }
      }
    } else if (parsed.kind === 'actor') {
      bump(keysByKind, 'actorprefix');
      const data = plain(readNbt(value).root) as Record<string, unknown>;
      actors.set(parsed.id, String(data.identifier));
      samples[`entity ${data.identifier}`] ??= data;
    } else if (parsed.kind === 'actorDigest') {
      bump(keysByKind, 'digp');
      const ids = readActorDigest(value);
      digestIds += ids.length;
      (samples.digp as unknown[] | undefined) ?? (samples.digp = []);
      (samples.digp as unknown[]).push({ ...parsed, ids });
    } else if (parsed.kind === 'text') {
      bump(keysByKind, `text: ${parsed.family}`);
      bump(textKeys, parsed.name);
      bump(valueBytes, parsed.name, value.length);
      try {
        samples[`key ${parsed.name}`] = plain(readNbt(value).root);
      } catch {
        samples[`key ${parsed.name}`] = `${value.length} bytes, not NBT`;
      }
    } else {
      bump(keysByKind, 'unknown');
      unknownKeys.push(Buffer.from(key).toString('hex'));
    }
  }
  // Entities in the newer storage: each digp id must have its actorprefix record.
  let digestMissing = 0;
  for (const digest of (samples.digp as { dimension: number; ids: string[] }[] | undefined) ?? []) {
    if (digest.ids.length === 0) bump(entityStorage, 'empty digp records');
    for (const id of digest.ids) {
      const identifier = actors.get(id);
      if (identifier === undefined) digestMissing += 1;
      else {
        bump((entities[String(digest.dimension)] ??= {}), identifier);
        bump(entityStorage, 'actorprefix through digp');
      }
    }
  }
  // Keep only the digests that list an entity in the samples.
  if (Array.isArray(samples.digp)) {
    const all = samples.digp as { ids: string[] }[];
    samples.digp = { records: all.length, withEntities: all.filter((digest) => digest.ids.length > 0) };
  }
  const stringify = (value: unknown): unknown =>
    JSON.parse(JSON.stringify(value, (_k, v) => (typeof v === 'bigint' ? `${v}L` : v)));
  return {
    world: worldDir.split('/').pop(),
    files: world.files,
    levelDat: {
      storageVersionHeader: level.storageVersion,
      declaredLength: level.declaredLength,
      actualLength: level.actualLength,
      fileBytes: world.levelDat.length,
      summary: stringify(summariseLevel(level)),
      keys: Object.keys(level.root.v).length,
    },
    levelNameTxt: world.levelName ?? null,
    db: world.db.stats,
    milliseconds: Math.round(performance.now() - started),
    keys,
    keyAndValueBytes: bytes,
    keysByKind: sorted(keysByKind),
    textKeys,
    unknownKeys,
    chunks: Object.fromEntries(Object.entries(chunks).map(([dim, set]) => [dim, set.size])),
    chunkRecordsByDimension: chunkRecords,
    valueBytes: sorted(valueBytes),
    chunkVersions,
    subChunkVersions,
    subChunkYRange,
    layerCounts,
    bitsPerBlock,
    zeroBitPalettes: zeroBits,
    paletteVersions,
    blockNames: Object.fromEntries(Object.entries(blocks).map(([dim, map]) => [dim, Object.keys(map).length])),
    blocksTop: Object.fromEntries(
      Object.entries(blocks).map(([dim, map]) => [dim, Object.fromEntries(Object.entries(sorted(map)).slice(0, 12))]),
    ),
    secondLayerBlocks: sorted(secondLayerBlocks),
    biomeSectionCounts,
    biomeBits,
    biomeIds: Object.fromEntries(Object.entries(biomeIds).map(([dim, map]) => [dim, sorted(map)])),
    blockEntities,
    entities,
    entityStorage,
    actorRecords: actors.size,
    digestIds,
    digestIdsWithoutActor: digestMissing,
    samples: stringify(samples),
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [dir, out] = process.argv.slice(2);
  const result = census(dir, process.env.B1139_VERIFY === '1');
  if (out) writeFileSync(out, `${JSON.stringify(result, null, 2)}\n`);
  const { samples: _samples, ...brief } = result;
  console.log(JSON.stringify(brief, null, 1));
}
