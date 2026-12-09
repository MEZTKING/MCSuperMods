import { unzlibSync, zlibSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import {
  type Mcstructure,
  mcstructureIndex,
  readMcstructure,
  writeMcstructure,
} from '../../src/bedrock/mcstructure';
import {
  type BedrockNbt,
  type BedrockNbtCompound,
  bedrockNbt,
  readNbt,
  writeNbt,
} from '../../src/bedrock/nbt';

const n = bedrockNbt;
const PALETTE_VERSION = 18_000_000;

/**
 * The spike's kind of box (B1139 WQ16): a platform with twelve kinds of block entity holding
 * something, waterlogged blocks with water in the second layer, and a painting.
 */
function spikeBox(): Mcstructure {
  const size: [number, number, number] = [12, 3, 5];
  const count = size[0] * size[1] * size[2];
  const palette: Mcstructure['palette'] = [
    { name: 'minecraft:air', states: [], version: PALETTE_VERSION },
    { name: 'minecraft:stone', states: [], version: PALETTE_VERSION },
    {
      name: 'minecraft:oak_stairs',
      states: [
        ['upside_down_bit', 'byte', 0],
        ['weirdo_direction', 'int', 3],
      ],
      version: PALETTE_VERSION,
    },
    { name: 'minecraft:water', states: [['liquid_depth', 'int', 0]], version: PALETTE_VERSION },
    {
      name: 'minecraft:sea_pickle',
      states: [
        ['cluster_count', 'int', 2],
        ['dead_bit', 'byte', 0],
      ],
      version: PALETTE_VERSION,
    },
    {
      name: 'minecraft:chest',
      states: [['minecraft:cardinal_direction', 'string', 'south']],
      version: PALETTE_VERSION,
    },
  ];
  const kinds = [
    'Chest',
    'Barrel',
    'Furnace',
    'Hopper',
    'Sign',
    'Banner',
    'Bed',
    'FlowerPot',
    'Lectern',
    'Jukebox',
    'BrewingStand',
    'DecoratedPot',
  ];
  const layers: [Int32Array, Int32Array] = [
    new Int32Array(count).fill(0),
    new Int32Array(count).fill(-1),
  ];
  const blockEntities = new Map<number, BedrockNbtCompound>();
  for (let x = 0; x < size[0]; x += 1) {
    for (let z = 0; z < size[2]; z += 1) layers[0][mcstructureIndex(size, x, 0, z)] = 1;
  }
  kinds.forEach((id, x) => {
    const at = mcstructureIndex(size, x, 1, 2);
    layers[0][at] = 5;
    blockEntities.set(
      at,
      n.compound({
        id: n.string(id),
        isMovable: n.byte(1),
        x: n.int(x),
        y: n.int(1),
        z: n.int(2),
        Items: n.list(10, [
          n.compound({ Count: n.byte(3), Name: n.string('minecraft:apple'), Slot: n.byte(0) }),
        ]),
        CustomName: n.string(`Box ${x}`),
      }),
    );
  });
  // Waterlogged blocks: a stair and a pickle with water in the second layer.
  layers[0][mcstructureIndex(size, 0, 2, 0)] = 2;
  layers[1][mcstructureIndex(size, 0, 2, 0)] = 3;
  layers[0][mcstructureIndex(size, 1, 2, 0)] = 4;
  layers[1][mcstructureIndex(size, 1, 2, 0)] = 3;
  // Nothing at all (a structure void) at one place.
  layers[0][mcstructureIndex(size, 11, 2, 4)] = -1;
  const painting = n.compound({
    identifier: n.string('minecraft:painting'),
    Motif: n.string('Kebab'),
    Direction: n.byte(2),
    Pos: n.list(5, [n.float(3.5), n.float(1.5), n.float(0.03125)]),
    UniqueID: n.long(-12884901887n),
  });
  return {
    formatVersion: 1,
    size,
    origin: [100, 64, -20],
    palette,
    layers,
    blockEntities,
    entities: [painting],
  };
}

function read(bytes: Uint8Array, options = {}): Mcstructure {
  const result = readMcstructure(bytes, options);
  if (!result.ok) throw result.error;
  return result.value;
}

/** A version 2 file as the documentation describes it, written through the tree writer. */
function versionTwo(structure: Mcstructure, compressed: boolean): Uint8Array {
  const secondIsEmpty = structure.layers[1].every((index) => index === -1);
  const layers = secondIsEmpty ? [structure.layers[0]] : structure.layers;
  const positions: Record<string, BedrockNbt> = {};
  for (const [index, data] of structure.blockEntities) {
    positions[String(index)] = n.compound({ block_entity_data: data });
  }
  const body = n.compound({
    block_indices: n.list(
      11,
      layers.map((layer) => n.intArray(layer)),
    ),
    entities: n.list(10, structure.entities),
    palette: n.compound({
      default: n.compound({
        block_palette: n.list(
          10,
          structure.palette.map((block) =>
            n.compound({
              name: n.string(block.name),
              states: n.compound(
                Object.fromEntries(
                  block.states.map(([key, type, value]) => [
                    key,
                    type === 'byte'
                      ? n.byte(Number(value))
                      : type === 'int'
                        ? n.int(Number(value))
                        : n.string(String(value)),
                  ]),
                ),
              ),
              version: n.int(block.version ?? PALETTE_VERSION),
            }),
          ),
        ),
        block_position_data: n.compound(positions),
      }),
    }),
  });
  const ints = (values: readonly number[]) => n.list(3, values.map(n.int));
  const packed = zlibSync(writeNbt(body));
  return writeNbt(
    n.compound({
      format_version: n.int(2),
      ...(compressed ? { compression: n.int(1) } : {}),
      size: ints(structure.size),
      structure: compressed
        ? n.byteArray(new Int8Array(packed.buffer, packed.byteOffset, packed.length))
        : body,
      structure_world_origin: ints(structure.origin),
    }),
  );
}

describe('.mcstructure', () => {
  it('writes the spike kind of box as version 1 and reads it back equal', () => {
    const box = spikeBox();
    const bytes = writeMcstructure(box, { paletteVersion: PALETTE_VERSION });
    const back = read(bytes);
    expect(back).toEqual(box);
    expect(back.blockEntities.size).toBe(12);
    expect(back.layers[1].filter((index) => index >= 0)).toHaveLength(2);
    // Written again, the same bytes.
    expect(writeMcstructure(back, { paletteVersion: PALETTE_VERSION })).toEqual(bytes);
  });

  it('writes the documented layout: version 1, lists of ints, no compression', () => {
    const box = spikeBox();
    const { root } = readNbt(writeMcstructure(box, { paletteVersion: PALETTE_VERSION }));
    expect(Object.keys(root.v)).toEqual([
      'format_version',
      'size',
      'structure',
      'structure_world_origin',
    ]);
    expect(root.v.format_version).toEqual({ t: 3, v: 1 });
    const structure = root.v.structure as BedrockNbtCompound;
    const indices = structure.v.block_indices as Extract<BedrockNbt, { t: 9 }>;
    expect(indices.of).toBe(9);
    expect(indices.v).toHaveLength(2);
    for (const layer of indices.v) {
      expect(layer.t).toBe(9);
      expect((layer as Extract<BedrockNbt, { t: 9 }>).of).toBe(3);
      expect((layer as Extract<BedrockNbt, { t: 9 }>).v).toHaveLength(180);
    }
  });

  it('keeps the value types of block states in the written bytes', () => {
    const box = spikeBox();
    box.palette.push({
      name: 'minecraft:wooden_door',
      states: [
        ['facing_direction', 'int', 3],
        ['minecraft:cardinal_direction', 'string', 'east'],
        ['open_bit', 'byte', 1],
      ],
    });
    box.layers[0][mcstructureIndex(box.size, 5, 2, 3)] = box.palette.length - 1;
    const bytes = writeMcstructure(box, { paletteVersion: PALETTE_VERSION });
    // The last member of that type and name: the door's, which is written after the chest.
    const named = (type: number, name: string): number => {
      const text = new TextEncoder().encode(name);
      const pattern = [type, text.length & 0xff, text.length >> 8, ...text];
      outer: for (let i = bytes.length - pattern.length - 1; i >= 0; i -= 1) {
        for (let j = 0; j < pattern.length; j += 1) if (bytes[i + j] !== pattern[j]) continue outer;
        return i + pattern.length;
      }
      return -1;
    };
    // A byte 1, an int 3 (four little-endian bytes) and a text "east".
    const openBit = named(1, 'open_bit');
    expect(bytes[openBit]).toBe(1);
    const facing = named(3, 'facing_direction');
    expect([...bytes.subarray(facing, facing + 4)]).toEqual([3, 0, 0, 0]);
    const cardinal = named(8, 'minecraft:cardinal_direction');
    expect([...bytes.subarray(cardinal, cardinal + 6)]).toEqual([4, 0, 101, 97, 115, 116]);
    // The entry without a version takes the one given.
    expect(named(3, 'version')).toBeGreaterThan(0);
    const back = read(bytes);
    expect(back.palette.at(-1)).toEqual({
      name: 'minecraft:wooden_door',
      states: [
        ['facing_direction', 'int', 3],
        ['minecraft:cardinal_direction', 'string', 'east'],
        ['open_bit', 'byte', 1],
      ],
      version: PALETTE_VERSION,
    });
  });

  it('reads version 2, with the second layer left out, and the compressed form', () => {
    const box = spikeBox();
    for (const compressed of [false, true]) {
      const back = read(versionTwo(box, compressed), { inflate: unzlibSync });
      expect({ ...back, formatVersion: 1 }).toEqual(box);
      expect(back.formatVersion).toBe(2);
    }
    const dry = spikeBox();
    dry.layers[1].fill(-1);
    const back = read(versionTwo(dry, false));
    expect(back.layers[1].every((index) => index === -1)).toBe(true);
    expect(back.layers[0]).toEqual(dry.layers[0]);
  });

  it('refuses what it cannot read, and never throws', () => {
    const box = spikeBox();
    const code = (bytes: Uint8Array, options = {}) => {
      const result = readMcstructure(bytes, options);
      return result.ok ? 'ok' : result.error.code;
    };
    expect(code(versionTwo(box, true))).toBe('bad-nbt');
    expect(code(new Uint8Array([1, 2, 3]))).toBe('bad-nbt');
    expect(code(writeNbt(n.compound({ format_version: n.int(1) })))).toBe('bad-nbt');
    const bytes = writeMcstructure(box, { paletteVersion: PALETTE_VERSION });
    expect(code(bytes.subarray(0, bytes.length - 40))).toBe('bad-nbt');
    expect(code(bytes, { maxPositions: 100 })).toBe('too-large');
    const wrong = spikeBox();
    wrong.layers[0][0] = 99;
    expect(() => writeMcstructure(wrong, { paletteVersion: 1 })).toThrow(/palette entry 99/);
    // A layer that names a missing palette entry, as another tool might write it.
    const broken = versionTwo(box, false);
    const forged = read(broken);
    forged.palette.pop();
    const truncated = versionTwo({ ...forged, palette: forged.palette }, false);
    expect(code(truncated)).toBe('bad-nbt');
  });
});
