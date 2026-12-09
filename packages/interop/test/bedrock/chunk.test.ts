import { describe, expect, it } from 'vitest';
import {
  BEDROCK_NO_BLOCK,
  type BedrockChunk,
  bedrockBiomeAt,
  bedrockBlockAt,
  bedrockBlockKey,
  bedrockTopBlocks,
  decodeBedrockSubChunk,
  listBedrockChunks,
  readBedrockBiomeSections,
  readBedrockChunk,
  readBedrockColumnBiomes,
  readBedrockSubChunkLayers,
  readBedrockTopBlocks,
  unpackBedrockIndices,
} from '../../src/bedrock/chunk';
import { BedrockReadError } from '../../src/bedrock/errors';
import { bedrockNbt, nbtString } from '../../src/bedrock/nbt';
import { TEST_FACTS } from './facts';
import {
  converterGround,
  converterWorld,
  FIXTURES,
  gameWorld,
  type ModelChunk,
  olderWorld,
} from './fixtures';
import { openDb, openFolder, refusal, value } from './helpers';
import { buildDb } from './leveldb-writer';
import {
  block,
  encodeData2d,
  encodeData3d,
  encodeSubChunk,
  fill,
  packIndices,
  WorldWrites,
} from './world-writer';

const AIR = 'minecraft:air';

function dimensionOf(model: ModelChunk): { minSubChunk: number; subChunks: number } {
  const facts = TEST_FACTS.dimensions.find((entry) => entry.id === model.dimension);
  if (facts === undefined) throw new Error('facts');
  return facts;
}

/** The top block of each column, straight from the model. */
function modelTop(model: ModelChunk): { heights: number[]; names: string[] } {
  const { minSubChunk, subChunks } = dimensionOf(model);
  const heights: number[] = new Array(256).fill(BEDROCK_NO_BLOCK);
  const names: string[] = new Array(256).fill('');
  for (let x = 0; x < 16; x += 1) {
    for (let z = 0; z < 16; z += 1) {
      search: for (let real = minSubChunk + subChunks - 1; real >= minSubChunk; real -= 1) {
        const layer = model.subChunks.get(real)?.[0];
        if (layer === undefined) continue;
        for (let y = 15; y >= 0; y -= 1) {
          const name = layer.names[layer.indices[(x << 8) | (z << 4) | y] as number] as string;
          if (name === AIR) continue;
          heights[z * 16 + x] = real * 16 + y;
          names[z * 16 + x] = name;
          break search;
        }
      }
    }
  }
  return { heights, names };
}

function code(work: () => unknown): string {
  try {
    work();
  } catch (thrown) {
    if (thrown instanceof BedrockReadError) return thrown.code;
    throw thrown;
  }
  return 'no error';
}

describe('bedrock/chunk: the fixture worlds', () => {
  for (const [name, build] of Object.entries(FIXTURES)) {
    it(`lists and reads every chunk of ${name} as it was meant`, async () => {
      const fixture = build();
      const db = await openDb(fixture.files);
      const listed = value(await listBedrockChunks(db, TEST_FACTS));
      const wanted = fixture.chunks
        .map((model) => ({
          dimension: model.dimension,
          x: model.x,
          z: model.z,
          finished: model.finalizedState === null || model.finalizedState >= 2,
        }))
        .sort((a, b) => a.dimension - b.dimension || a.x - b.x || a.z - b.z);
      expect(listed).toEqual(wanted);

      for (const model of fixture.chunks) {
        const result = await readBedrockChunk(db, TEST_FACTS, model);
        if (model.unread > 0) {
          expect(refusal(result)).toBe('sub-chunk-version');
          continue;
        }
        const chunk = value(result);
        if (chunk === null) throw new Error('the chunk is missing');
        const { minSubChunk, subChunks } = dimensionOf(model);
        expect(chunk.version).toBe(model.version);
        expect(chunk.finalizedState).toBe(model.finalizedState);
        expect(chunk.minSubChunk).toBe(minSubChunk);
        expect(chunk.subChunks.length).toBe(subChunks);
        for (let i = 0; i < subChunks; i += 1) {
          const meant = model.subChunks.get(minSubChunk + i);
          const got = chunk.subChunks[i];
          if (meant === undefined) {
            expect(got).toBeNull();
            continue;
          }
          if (got === null || got === undefined)
            throw new Error(`sub-chunk ${minSubChunk + i} is missing`);
          expect(got.layers.length).toBe(meant.length);
          meant.forEach((layer, at) => {
            expect(got.layers[at]?.palette.map((entry) => entry.name)).toEqual(layer.names);
            expect(got.layers[at]?.indices).toEqual(layer.indices);
          });
        }
        expect(chunk.blockEntities.map((entry) => nbtString(entry, 'id'))).toEqual(
          model.blockEntities,
        );
        expect(chunk.entities.map((entry) => nbtString(entry, 'identifier'))).toEqual(
          model.entities,
        );

        // The top blocks, three ways: from the model, from the chunk read, and read on their own.
        const meant = modelTop(model);
        const fromChunk = bedrockTopBlocks(chunk, TEST_FACTS);
        const direct = value(await readBedrockTopBlocks(db, TEST_FACTS, model));
        if (direct === null) throw new Error('the chunk is missing');
        for (const top of [fromChunk, direct]) {
          expect(Array.from(top.heights)).toEqual(meant.heights);
          expect(
            Array.from(top.blocks, (slot, column) =>
              meant.heights[column] === BEDROCK_NO_BLOCK ? '' : top.palette[slot]?.name,
            ),
          ).toEqual(meant.names);
        }
      }
    });
  }
});

describe("bedrock/chunk: a converter's habits", () => {
  it('finds the top block from the sub-chunks, not from the stored heights', async () => {
    const db = await openDb(converterWorld().files);
    const top = value(await readBedrockTopBlocks(db, TEST_FACTS, { dimension: 0, x: 1, z: 0 }));
    if (top === null) throw new Error('missing');
    // The stored heights say 320 everywhere.
    for (let x = 0; x < 16; x += 1) {
      for (let z = 0; z < 16; z += 1) {
        const glass = x === 3 && z === 7;
        expect(top.heights[z * 16 + x]).toBe(glass ? 165 : 64 + converterGround(1, x, z));
        expect(top.palette[top.blocks[z * 16 + x] as number]?.name).toBe(
          glass ? 'minecraft:glass' : 'minecraft:grass_block',
        );
      }
    }
    expect(top.palette.map((entry) => entry.name).sort()).toEqual([
      'minecraft:glass',
      'minecraft:grass_block',
    ]);
  });

  it('ignores the sub-chunk above the build limit and the biome section past the top', async () => {
    const db = await openDb(converterWorld().files);
    const chunk = value(
      await readBedrockChunk(db, TEST_FACTS, { dimension: 0, x: 0, z: 0 }),
    ) as BedrockChunk;
    expect(chunk.subChunks.length).toBe(24);
    expect(bedrockBlockAt(chunk, 0, 319, 0)?.name).toBe(AIR);
    expect(bedrockBlockAt(chunk, 0, 320, 0)).toBeNull();
    expect(bedrockBlockAt(chunk, 0, -64, 0)?.name).toBe('minecraft:bedrock');
    expect(bedrockBlockAt(chunk, 0, -65, 0)).toBeNull();
    if (chunk.biomes?.kind !== 'sections') throw new Error('biomes');
    expect(chunk.biomes.sections.length).toBe(24);
    expect(chunk.biomes.sections.some((section) => section?.palette.includes(99))).toBe(false);
    expect(bedrockBiomeAt(chunk, 0, -64, 0)).toBe(1);
    expect(bedrockBiomeAt(chunk, 7, 5, 0)).toBe(1);
    expect(bedrockBiomeAt(chunk, 8, 5, 0)).toBe(4);
    expect(bedrockBiomeAt(chunk, 8, 16, 0)).toBe(1);
    expect(bedrockBiomeAt(chunk, 0, 320, 0)).toBeNull();
  });

  it("reads the second layer and keeps each state's value type", async () => {
    const db = await openDb(converterWorld().files);
    const chunk = value(
      await readBedrockChunk(db, TEST_FACTS, { dimension: 0, x: 0, z: 0 }),
    ) as BedrockChunk;
    const stairs = bedrockBlockAt(chunk, 1, 49, 1);
    expect(stairs?.states).toEqual([
      ['upside_down_bit', 'byte', 0],
      ['weirdo_direction', 'int', 1],
    ]);
    expect(stairs?.version).toBe(18496512);
    expect(stairs === null ? '' : bedrockBlockKey(stairs)).toBe(
      'minecraft:oak_stairs[upside_down_bit=0b,weirdo_direction=1]',
    );
    const water = bedrockBlockAt(chunk, 1, 49, 1, 1);
    expect(water === null ? '' : bedrockBlockKey(water)).toBe('minecraft:water[liquid_depth=0]');
    expect(bedrockBlockAt(chunk, 2, 49, 1, 1)?.name).toBe(AIR);
    // A sub-chunk with one layer has no second one.
    expect(bedrockBlockAt(chunk, 1, 70, 1, 1)).toBeNull();
    const deepslate = bedrockBlockAt(chunk, 5, -60, 5);
    expect(deepslate === null ? '' : bedrockBlockKey(deepslate)).toBe(
      'minecraft:deepslate[pillar_axis="y"]',
    );
  });

  it('gathers the entities of a chunk from its digest, and those of the Nether and the End', async () => {
    const db = await openDb(converterWorld().files);
    const overworld = value(await readBedrockChunk(db, TEST_FACTS, { dimension: 0, x: 0, z: 0 }));
    expect(overworld?.entities.map((entry) => nbtString(entry, 'identifier'))).toEqual([
      'minecraft:cow',
      'minecraft:sheep',
    ]);
    // A digest that names an actor the database does not hold.
    expect(
      value(await readBedrockChunk(db, TEST_FACTS, { dimension: 0, x: 1, z: 0 }))?.entities,
    ).toEqual([]);
    const nether = value(await readBedrockChunk(db, TEST_FACTS, { dimension: 1, x: 0, z: 0 }));
    expect(nether?.subChunks.length).toBe(16);
    expect(nether?.entities.length).toBe(1);
    const end = value(await readBedrockChunk(db, TEST_FACTS, { dimension: 2, x: 2, z: -3 }));
    expect(end === null ? null : bedrockBlockAt(end, 0, 63, 0)?.name).toBe('minecraft:end_stone');
    expect(end === null ? null : bedrockBlockAt(end, 0, 64, 0)).toBeNull();
    expect(end === null ? null : bedrockBiomeAt(end, 0, 0, 0)).toBe(9);
    expect(end === null ? null : bedrockBiomeAt(end, 0, 64, 0)).toBeNull();
  });

  it('answers null for a chunk the world does not have, and refuses an unknown dimension', async () => {
    const db = await openDb(converterWorld().files);
    expect(
      value(await readBedrockChunk(db, TEST_FACTS, { dimension: 0, x: 99, z: 99 })),
    ).toBeNull();
    expect(value(await readBedrockChunk(db, TEST_FACTS, { dimension: 1, x: 1, z: 0 }))).toBeNull();
    expect(
      value(await readBedrockTopBlocks(db, TEST_FACTS, { dimension: 0, x: 99, z: 99 })),
    ).toBeNull();
    expect(refusal(await readBedrockChunk(db, TEST_FACTS, { dimension: 9, x: 0, z: 0 }))).toBe(
      'bad-chunk',
    );
  });
});

describe("bedrock/chunk: the game's own forms", () => {
  it('reads the one-layer layout, zero-bit palettes and missing sub-chunks as air', async () => {
    const db = await openDb(gameWorld().files);
    const chunk = value(
      await readBedrockChunk(db, TEST_FACTS, { dimension: 0, x: 0, z: 0 }),
    ) as BedrockChunk;
    expect(chunk.version).toBe(41);
    expect(chunk.finalizedState).toBe(2);
    expect(chunk.subChunks.map((sub) => (sub === null ? '-' : String(sub.version))).join('')).toBe(
      `991-89${'-'.repeat(18)}`,
    );
    expect(bedrockBlockAt(chunk, 4, -64, 4)?.name).toBe('minecraft:deepslate');
    expect(bedrockBlockAt(chunk, 4, -48, 4)?.name).toBe('minecraft:stone');
    expect(bedrockBlockAt(chunk, 4, -32, 4)?.name).toBe('minecraft:stone');
    expect(bedrockBlockAt(chunk, 4, -24, 4)?.name).toBe('minecraft:dirt');
    // Not stored: air, as a null.
    expect(bedrockBlockAt(chunk, 4, -10, 4)).toBeNull();
    expect(bedrockBlockAt(chunk, 2, 0, 3)?.name).toBe('minecraft:oak_fence');
    expect(bedrockBlockAt(chunk, 2, 0, 3, 1)?.name).toBe('minecraft:water');
    // The newest write of the top sub-chunk, not the older one a deeper level still holds.
    expect(bedrockBlockAt(chunk, 5, 16 + 5, 0)?.name).toBe('minecraft:grass_block');
    const top = bedrockTopBlocks(chunk, TEST_FACTS);
    expect(top.heights[5]).toBe(21);
  });

  it('repeats the biome section below where the record says so', async () => {
    const db = await openDb(gameWorld().files);
    const chunk = value(
      await readBedrockChunk(db, TEST_FACTS, { dimension: 0, x: 0, z: 0 }),
    ) as BedrockChunk;
    expect(bedrockBiomeAt(chunk, 0, -64, 0)).toBe(1);
    expect(bedrockBiomeAt(chunk, 0, -40, 15)).toBe(1);
    expect(bedrockBiomeAt(chunk, 0, -32, 0)).toBe(1);
    expect(bedrockBiomeAt(chunk, 0, -24, 0)).toBe(5);
    expect(bedrockBiomeAt(chunk, 0, 304, 0)).toBe(1);
    expect(bedrockBiomeAt(chunk, 0, 319, 0)).toBe(5);
  });

  it('reads a zero-bit palette with its count and without it', () => {
    const entry = block('minecraft:stone');
    for (const noCount of [true, false]) {
      const bytes = encodeSubChunk({
        version: 9,
        yIndex: -1,
        layers: [
          { palette: [entry], indices: new Uint16Array(4096), bits: 0, noCount },
          { palette: [block(AIR)], indices: new Uint16Array(4096), bits: 0, noCount },
        ],
      });
      const raw = readBedrockSubChunkLayers(bytes, TEST_FACTS);
      expect(raw.yIndex).toBe(-1);
      expect(raw.layers.map((layer) => layer.bits)).toEqual([0, 0]);
      const sub = decodeBedrockSubChunk(bytes, TEST_FACTS);
      expect(sub.layers[0]?.palette.map((item) => item.name)).toEqual(['minecraft:stone']);
      expect(sub.layers[0]?.indices.every((index) => index === 0)).toBe(true);
      expect(sub.layers[1]?.palette.map((item) => item.name)).toEqual([AIR]);
    }
  });

  it('refuses a sub-chunk of runtime ids, in the chunk read and by itself', async () => {
    const bytes = encodeSubChunk({
      version: 9,
      yIndex: 0,
      layers: [
        { palette: [block('minecraft:stone')], indices: new Uint16Array(4096), runtime: true },
      ],
    });
    expect(code(() => decodeBedrockSubChunk(bytes, TEST_FACTS))).toBe('runtime-ids');
    const w = new WorldWrites().chunk({ x: 0, z: 0, version: 41, subChunks: { 0: bytes } });
    const db = await openFolder(buildDb({ log: [w.writes] }));
    expect(refusal(await readBedrockChunk(db, TEST_FACTS, { dimension: 0, x: 0, z: 0 }))).toBe(
      'runtime-ids',
    );
    expect(refusal(await readBedrockTopBlocks(db, TEST_FACTS, { dimension: 0, x: 0, z: 0 }))).toBe(
      'runtime-ids',
    );
  });

  it('refuses layouts it does not know, by their code', () => {
    for (const version of [0, 2, 3, 7, 10, 255]) {
      expect(code(() => decodeBedrockSubChunk(Uint8Array.of(version, 1, 0, 0), TEST_FACTS))).toBe(
        'sub-chunk-version',
      );
    }
  });
});

describe('bedrock/chunk: an older tall world', () => {
  it('shifts the sub-chunks of a chunk numbered from 0, and no others', async () => {
    const db = await openDb(olderWorld().files);
    const tall = value(
      await readBedrockChunk(db, TEST_FACTS, { dimension: 0, x: 0, z: 0 }),
    ) as BedrockChunk;
    expect(tall.version).toBe(39);
    // Key index 0 is the sub-chunk at -64; key index 8 holds the ground at 64.
    expect(bedrockBlockAt(tall, 0, -64, 0)?.name).toBe('minecraft:stone');
    expect(bedrockBlockAt(tall, 0, 67, 0)?.name).toBe('minecraft:grass');
    expect(bedrockBlockAt(tall, 1, 67, 0)?.name).toBe(AIR);
    expect(bedrockBlockAt(tall, 1, 66, 0)).toMatchObject({
      name: 'minecraft:dirt',
      val: 1,
      states: [],
    });
    // Key index 24 would be 320: ignored.
    expect(bedrockBlockAt(tall, 0, 319, 0)?.name).toBe(AIR);
    expect(bedrockTopBlocks(tall, TEST_FACTS).heights[0]).toBe(67);
    expect(bedrockTopBlocks(tall, TEST_FACTS).heights[1]).toBe(66);

    const legacy = value(
      await readBedrockChunk(db, TEST_FACTS, { dimension: 0, x: 1, z: 0 }),
    ) as BedrockChunk;
    expect(legacy.version).toBe(37);
    expect(bedrockBlockAt(legacy, 0, 192, 0)?.name).toBe('minecraft:glass');
    expect(bedrockBlockAt(legacy, 0, 256, 0)).toBeNull();
    expect(bedrockBlockAt(legacy, 9, -64, 9)?.name).toBe('minecraft:stone');

    const short = value(
      await readBedrockChunk(db, TEST_FACTS, { dimension: 0, x: 3, z: 3 }),
    ) as BedrockChunk;
    expect(short.version).toBe(22);
    expect(bedrockBlockAt(short, 0, 0, 0)?.name).toBe('minecraft:stone');
    expect(bedrockBlockAt(short, 0, -64, 0)).toBeNull();
    expect(bedrockBlockAt(short, 0, 255, 0)).toMatchObject({ name: 'minecraft:wool', val: 14 });
    expect(bedrockTopBlocks(short, TEST_FACTS).heights[40]).toBe(255);
  });

  it('reads one biome a column, a byte or sixteen bits each, and the older entity record', async () => {
    const db = await openDb(olderWorld().files);
    const tall = value(
      await readBedrockChunk(db, TEST_FACTS, { dimension: 0, x: 0, z: 0 }),
    ) as BedrockChunk;
    expect(tall.biomes?.kind).toBe('columns');
    expect(bedrockBiomeAt(tall, 5, 0, 0)).toBe(2);
    expect(bedrockBiomeAt(tall, 0, 100, 1)).toBe(1);
    expect(tall.entities.map((entry) => nbtString(entry, 'identifier'))).toEqual([
      'minecraft:pig',
      'minecraft:pig',
      'minecraft:zombie',
    ]);
    const wide = value(
      await readBedrockChunk(db, TEST_FACTS, { dimension: 0, x: 1, z: 0 }),
    ) as BedrockChunk;
    expect(bedrockBiomeAt(wide, 15, 0, 15)).toBe(300);
    const nether = value(
      await readBedrockChunk(db, TEST_FACTS, { dimension: 1, x: -2, z: 5 }),
    ) as BedrockChunk;
    expect(nether.biomes).toBeNull();
    expect(bedrockBiomeAt(nether, 0, 0, 0)).toBeNull();
  });
});

describe('bedrock/chunk: packed storage and broken records', () => {
  it('unpacks every bit width the format has', () => {
    const out = new Uint16Array(4096);
    for (const bits of [1, 2, 3, 4, 5, 6, 8, 16]) {
      const indices = fill((x, y, z) => (x * 7 + y * 3 + z) % 2 ** Math.min(bits, 12));
      unpackBedrockIndices(packIndices(indices, bits), 0, bits, out);
      expect(out).toEqual(indices);
    }
    unpackBedrockIndices(new Uint8Array(0), 0, 0, out);
    expect(out.every((index) => index === 0)).toBe(true);
  });

  it('refuses a sub-chunk cut short at any length, and never with another error', () => {
    const bytes = encodeSubChunk({
      version: 9,
      yIndex: 3,
      layers: [
        {
          palette: [
            block('minecraft:stone'),
            block('minecraft:dirt', { kind: bedrockNbt.string('coarse') }),
          ],
          indices: fill((x) => x & 1),
        },
        {
          palette: [block(AIR), block('minecraft:water')],
          indices: fill((_x, y) => (y === 0 ? 1 : 0)),
        },
      ],
    });
    expect(decodeBedrockSubChunk(bytes, TEST_FACTS).layers.length).toBe(2);
    const codes = new Set<string>();
    for (let length = 0; length < bytes.length; length += 1) {
      codes.add(code(() => decodeBedrockSubChunk(bytes.subarray(0, length), TEST_FACTS)));
    }
    expect([...codes].sort()).toEqual(['bad-chunk', 'bad-nbt']);
  });

  it('refuses an index outside its palette and a palette that cannot be', () => {
    const outside = encodeSubChunk({
      version: 8,
      layers: [
        {
          palette: [block('minecraft:stone'), block(AIR), block('minecraft:dirt')],
          indices: fill(() => 3),
        },
      ],
    });
    expect(code(() => decodeBedrockSubChunk(outside, TEST_FACTS))).toBe('bad-chunk');
    // Seventeen bits an index.
    expect(code(() => decodeBedrockSubChunk(Uint8Array.of(8, 1, 34, 0, 0), TEST_FACTS))).toBe(
      'bad-chunk',
    );
    // A palette of no entries.
    const empty = new Uint8Array(2 + 1 + 512 + 4);
    empty.set([8, 1, 2]);
    expect(code(() => decodeBedrockSubChunk(empty, TEST_FACTS))).toBe('bad-chunk');
  });

  it('refuses broken biome records by code', () => {
    const good = encodeData3d([{ palette: [1, 2], indices: fill((x) => x & 1) }, 'same']);
    expect(readBedrockBiomeSections(good, 24).length).toBe(2);
    expect(readBedrockBiomeSections(good, 1).length).toBe(1);
    // Heights alone are a record with no biomes; anything else cut short is refused.
    expect(readBedrockBiomeSections(good.subarray(0, 512), 24)).toEqual([]);
    for (let length = 0; length < good.length - 1; length += 13) {
      expect(code(() => readBedrockBiomeSections(good.subarray(0, length), 24))).toBe('bad-chunk');
    }
    // "The same as below" with nothing below.
    const orphan = new Uint8Array(513);
    orphan[512] = 0xff;
    expect(code(() => readBedrockBiomeSections(orphan, 24))).toBe('bad-chunk');
    expect(code(() => readBedrockColumnBiomes(new Uint8Array(700)))).toBe('bad-chunk');
    expect(readBedrockColumnBiomes(encodeData2d(new Uint8Array(256).fill(7)))[255]).toBe(7);
    expect(readBedrockColumnBiomes(encodeData2d(new Uint16Array(256).fill(700), true))[255]).toBe(
      700,
    );
  });

  it('refuses a chunk with a broken record in a result, never by throwing', async () => {
    const w = new WorldWrites().chunk({
      x: 0,
      z: 0,
      version: 41,
      subChunks: { 0: Uint8Array.of(9, 1, 0, 2, 1, 2, 3) },
    });
    w.chunk({ x: 1, z: 0, version: 41, records: { 49: Uint8Array.of(10, 0, 0, 8) } });
    w.chunk({ x: 2, z: 0, version: 41, data3d: new Uint8Array(100) });
    const db = await openFolder(buildDb({ log: [w.writes] }));
    expect(refusal(await readBedrockChunk(db, TEST_FACTS, { dimension: 0, x: 0, z: 0 }))).toBe(
      'bad-chunk',
    );
    expect(refusal(await readBedrockChunk(db, TEST_FACTS, { dimension: 0, x: 1, z: 0 }))).toBe(
      'bad-nbt',
    );
    expect(refusal(await readBedrockChunk(db, TEST_FACTS, { dimension: 0, x: 2, z: 0 }))).toBe(
      'bad-chunk',
    );
    expect(value(await listBedrockChunks(db, TEST_FACTS)).length).toBe(3);
  });

  it('stops listing when the caller says so', async () => {
    const db = await openDb(converterWorld().files);
    expect(refusal(await listBedrockChunks(db, TEST_FACTS, { signal: { aborted: true } }))).toBe(
      'cancelled',
    );
  });
});
