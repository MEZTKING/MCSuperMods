import { readFileSync } from 'node:fs';
import type { NbtTag } from 'deepslate/nbt';
import { describe, expect, it } from 'vitest';
import {
  type CopiedBlocks,
  type LegacyBlockFacts,
  readLegacySchematic,
  unknownLegacyName,
} from '../../src/formats/index';
import { parseSnbt, writeNbt } from '../../src/nbt/binary';
import { bytes, compound, list, short, text } from './support/build';
import { cells, expectWellFormed, plain } from './support/compare';

/**
 * Made-up facts in the shape a target's building facts take. The real ones are measured on the
 * target's own game (B1115); nothing here is the reader's own knowledge.
 */
const FACTS: LegacyBlockFacts = {
  table: {
    '1:0': 'minecraft:stone',
    '1:1': 'minecraft:granite',
    '17:4': 'minecraft:oak_log[axis=x]',
    '25:0': 'minecraft:note_block[powered=false,note=0,instrument=harp]',
    '26:0': 'minecraft:red_bed[facing=south,occupied=false,part=foot]',
    '26:8': 'minecraft:red_bed[facing=south,occupied=false,part=head]',
    '36:0': 'minecraft:air',
    '54:2': 'minecraft:chest[facing=north,type=single,waterlogged=false]',
    '140:0': 'minecraft:flower_pot',
  },
  blockEntityCases: [
    {
      ids: [26],
      fields: ['color'],
      states: {
        '0|0': 'minecraft:white_bed[facing=south,occupied=false,part=foot]',
        '8|0': 'minecraft:white_bed[facing=south,occupied=false,part=head]',
      },
    },
    {
      ids: [144],
      fields: ['SkullType'],
      states: {
        '1|3': 'minecraft:player_head[powered=false,rotation=0]',
        '2|3': 'minecraft:player_wall_head[facing=north,powered=false]',
        '*|0': 'minecraft:skeleton_skull[powered=false,rotation=0]',
      },
      properties: { Rot: 'rotation' },
    },
    {
      ids: [140],
      fields: ['Item', 'Data'],
      states: { '*|minecraft:red_flower,0': 'minecraft:potted_poppy' },
    },
    { ids: [25], fields: [], states: {}, properties: { note: 'note' } },
  ],
  blockEntityIds: {
    Chest: { id: 'minecraft:chest' },
    Skull: { id: 'minecraft:skull', fields: { SkullType: null, Rot: null, Owner: 'profile' } },
    'minecraft:bed': { id: 'minecraft:bed', fields: { color: null } },
    FlowerPot: { id: null },
    Music: { id: null },
  },
};

interface Legacy {
  size: [number, number, number];
  /** Block ids in the order y, z, x; may go over 255. */
  ids: number[];
  data: number[];
  high?: 'AddBlocks' | 'Add';
  tiles?: string[];
  entities?: string[];
  materials?: string | null;
}

/** A legacy schematic as MCEdit wrote one. */
function legacyFile(spec: Legacy, more: Record<string, NbtTag | undefined> = {}): Uint8Array {
  const high: Record<string, NbtTag> = {};
  if (spec.high === 'Add') high.Add = bytes(spec.ids.map((id) => id >> 8));
  if (spec.high === 'AddBlocks') {
    // Two positions a byte, the even one in the high half.
    const nibbles = new Array<number>(Math.ceil(spec.ids.length / 2)).fill(0);
    for (const [index, id] of spec.ids.entries()) {
      nibbles[index >> 1] =
        (nibbles[index >> 1] as number) | ((id >> 8) << (index % 2 === 0 ? 4 : 0));
    }
    high.AddBlocks = bytes(nibbles);
  }
  const root = compound({
    Width: short(spec.size[0]),
    Height: short(spec.size[1]),
    Length: short(spec.size[2]),
    Materials: spec.materials === null ? undefined : text(spec.materials ?? 'Alpha'),
    Blocks: bytes(spec.ids.map((id) => id & 0xff)),
    Data: bytes(spec.data),
    ...high,
    TileEntities: list((spec.tiles ?? []).map((tile) => parseSnbt(tile))),
    Entities: list((spec.entities ?? []).map((entity) => parseSnbt(entity))),
    ...more,
  });
  return writeNbt(root, 'gzip', 'Schematic');
}

describe('readLegacySchematic', () => {
  it('turns ids and data values into states through the facts', () => {
    // 3 by 2 by 2. Layer 0: stone, granite, air / log, a pair the table lacks, moving piston (air today).
    // Layer 1: chest, air, air / an id over 255, the same id again, stone with a data value the table lacks.
    const spec: Legacy = {
      size: [3, 2, 2],
      ids: [1, 1, 0, 17, 200, 36, 54, 0, 0, 300, 300, 1],
      data: [0, 1, 0, 4, 3, 0, 2, 0, 0, 5, 5, 9],
      tiles: [
        '{id:"Chest",x:0,y:1,z:0,Items:[{Slot:1b,id:"minecraft:wool",Damage:14s,Count:3b}]}',
        '{id:"Mystery",x:1,y:0,z:0,Power:3}',
        '{id:"Sign",x:1,y:1,z:0,Text1:"nobody home"}',
        '{id:"Sign",x:9,y:0,z:0}',
      ],
      entities: ['{id:"Painting",Motive:"Kebab"}'],
    };
    for (const high of ['AddBlocks', 'Add'] as const) {
      const result = readLegacySchematic(legacyFile({ ...spec, high }), FACTS);
      const blocks = result.blocks as CopiedBlocks;
      expectWellFormed(blocks);
      expect(result.version).toBeUndefined();
      expect(plain(blocks)).toEqual({
        size: [3, 2, 2],
        palette: [
          'minecraft:stone',
          'minecraft:granite',
          'minecraft:oak_log[axis=x]',
          'msm:legacy/200_3',
          'minecraft:chest[facing=north,type=single,waterlogged=false]',
          'msm:legacy/300_5',
          'msm:legacy/1_9',
        ],
        blocks: [
          0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 1, 2, 1, 0, 1, 3, 0, 1, 0, 4, 0, 1, 1, 5, 1, 1, 1, 5, 2, 1,
          1, 6,
        ],
        blockEntities: [
          { pos: [1, 0, 0], nbt: '{id:"Mystery",Power:3}' },
          {
            pos: [0, 1, 0],
            nbt: '{Items:[{Slot:1b,id:"minecraft:wool",Damage:14s,Count:3b}],id:"minecraft:chest"}',
          },
        ],
        entities: [],
      });
      expect(result.problems).toMatchObject([
        { severity: 'warning', code: 'structures.format-legacy-unknown-block' },
        { severity: 'info', code: 'structures.format-legacy-block-entities' },
        { severity: 'warning', code: 'structures.format-block-entity-without-block' },
        { severity: 'info', code: 'structures.format-legacy-entities-left-out' },
      ]);
      // Four blocks of three kinds are unknown; two block entities found no block.
      expect(result.problems[0]?.message).toMatch(/^4 blocks of 3 kinds /);
      expect(result.problems[2]?.message).toMatch(/^2 block entities /);
    }
    expect(unknownLegacyName(300, 5)).toBe('msm:legacy/300_5');
  });

  it('lets a block entity decide the state where the facts say it does', () => {
    // A row of eight: bed foot, bed head, skull on the floor, skull on a wall, flower pot,
    // note block, a skull the cases do not name, a bed without its block entity.
    const result = readLegacySchematic(
      legacyFile({
        size: [8, 1, 1],
        ids: [26, 26, 144, 144, 140, 25, 144, 26],
        data: [0, 8, 1, 2, 0, 0, 1, 0],
        tiles: [
          '{id:"minecraft:bed",x:0,y:0,z:0,color:0}',
          '{id:"minecraft:bed",x:1,y:0,z:0,color:0}',
          '{id:"Skull",x:2,y:0,z:0,SkullType:3b,Rot:12b,Owner:{Name:"A"}}',
          '{id:"Skull",x:3,y:0,z:0,SkullType:3b,Rot:5b}',
          '{id:"FlowerPot",x:4,y:0,z:0,Item:"minecraft:red_flower",Data:0}',
          '{id:"Music",x:5,y:0,z:0,note:17b}',
          '{id:"Skull",x:6,y:0,z:0,SkullType:4b,Rot:1b}',
        ],
      }),
      FACTS,
    );
    const blocks = result.blocks as CopiedBlocks;
    expectWellFormed(blocks);
    expect(blocks.size).toEqual([8, 1, 1]);
    expect([...cells(blocks)]).toEqual([
      ['0,0,0', 'minecraft:white_bed[facing=south,occupied=false,part=foot]'],
      ['1,0,0', 'minecraft:white_bed[facing=south,occupied=false,part=head]'],
      ['2,0,0', 'minecraft:player_head[powered=false,rotation=12]'],
      ['3,0,0', 'minecraft:player_wall_head[facing=north,powered=false]'],
      ['4,0,0', 'minecraft:potted_poppy'],
      ['5,0,0', 'minecraft:note_block[instrument=harp,note=17,powered=false]'],
      ['6,0,0', 'msm:legacy/144_1'],
      ['7,0,0', 'minecraft:red_bed[facing=south,occupied=false,part=foot]'],
    ]);
    expect(plain(blocks)).toMatchObject({
      // A bed keeps its block entity without the colour; a skull's owner has today's name; a
      // flower pot and a note block have no block entity today.
      blockEntities: [
        { pos: [0, 0, 0], nbt: '{id:"minecraft:bed"}' },
        { pos: [1, 0, 0], nbt: '{id:"minecraft:bed"}' },
        { pos: [2, 0, 0], nbt: '{profile:{Name:"A"},id:"minecraft:skull"}' },
        { pos: [3, 0, 0], nbt: '{id:"minecraft:skull"}' },
        { pos: [6, 0, 0], nbt: '{id:"minecraft:skull"}' },
      ],
      entities: [],
    });
    expect(result.problems).toMatchObject([
      { severity: 'warning', code: 'structures.format-legacy-unknown-block' },
      { severity: 'info', code: 'structures.format-legacy-block-entities' },
    ]);
    // Only the one skull no case names stayed unknown.
    expect(result.problems[0]?.message).toMatch(/^1 blocks of 1 kinds /);
  });

  it('reads a file without high bits, unpacked, with no problems to tell', () => {
    const root = compound({
      Width: short(2),
      Height: short(1),
      Length: short(1),
      Materials: text('Alpha'),
      Blocks: bytes([1, 1]),
      Data: bytes([0, 0x11]),
    });
    const result = readLegacySchematic(writeNbt(root, 'none', 'Schematic'), FACTS);
    // Only the low four bits of a data value count.
    expect(plain(result.blocks as CopiedBlocks)).toMatchObject({
      palette: ['minecraft:stone', 'minecraft:granite'],
      blocks: [0, 0, 0, 0, 1, 0, 0, 1],
    });
    expect(result.problems).toEqual([]);
  });

  it('gives a problem, never an exception, for a file it cannot read', () => {
    const spec: Legacy = { size: [2, 1, 1], ids: [1, 1], data: [0, 0] };
    const failing = (file: Uint8Array, options = {}) => {
      const result = readLegacySchematic(file, FACTS, options);
      expect(result.blocks).toBeUndefined();
      expect(result.problems).toHaveLength(1);
      expect(result.problems[0]?.severity).toBe('error');
      return result.problems[0]?.code;
    };
    expect(readLegacySchematic(legacyFile(spec), FACTS).blocks?.blocks.length).toBe(8);
    expect(
      readLegacySchematic(legacyFile({ ...spec, materials: null }), FACTS).blocks,
    ).toBeDefined();
    expect(failing(legacyFile({ ...spec, materials: 'Pocket' }))).toBe(
      'structures.format-wrong-kind',
    );
    expect(failing(legacyFile({ ...spec, materials: 'Classic' }))).toBe(
      'structures.format-wrong-kind',
    );
    expect(failing(new Uint8Array(readFileSync(new URL('cottage.schem', import.meta.url))))).toBe(
      'structures.format-wrong-kind',
    );
    expect(failing(new Uint8Array(readFileSync(new URL('cottage.nbt', import.meta.url))))).toBe(
      'structures.format-wrong-kind',
    );
    expect(failing(legacyFile({ ...spec, ids: [1] }))).toBe('structures.format-corrupt');
    expect(failing(legacyFile({ ...spec, data: [0] }))).toBe('structures.format-corrupt');
    expect(failing(legacyFile({ ...spec, size: [0, 1, 1] }))).toBe('structures.format-corrupt');
    expect(failing(legacyFile(spec, { AddBlocks: bytes([]) }))).toBe('structures.format-corrupt');
    expect(failing(legacyFile(spec, { Add: bytes([0]) }))).toBe('structures.format-corrupt');
    expect(failing(legacyFile(spec), { maxVolume: 1 })).toBe('structures.format-too-large');
    expect(failing(legacyFile(spec), { maxBlocks: 1 })).toBe('structures.format-too-large');
  });
});
