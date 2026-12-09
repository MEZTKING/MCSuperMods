import { readFileSync } from 'node:fs';
import type { NbtTag } from 'deepslate/nbt';
import { describe, expect, it } from 'vitest';
import { type CopiedBlocks, readSchem, readStructureNbt } from '../../src/formats/index';
import { importStructureFile, type StructureTemplateData } from '../../src/index';
import { parseSnbt } from '../../src/nbt/binary';
import { compound, doubles, file, int, list, stateCompound, text } from './support/build';
import { cells, expectWellFormed, plain, snbt } from './support/compare';

const sample = (name: string) => new Uint8Array(readFileSync(new URL(name, import.meta.url)));
const codes = (result: { problems: { code: string }[] }) => result.problems.map((p) => p.code);
const pos = (x: number, y: number, z: number): NbtTag => list([int(x), int(y), int(z)]);
const block = (x: number, y: number, z: number, state: number, nbt?: string): NbtTag =>
  compound({
    pos: pos(x, y, z),
    state: int(state),
    nbt: nbt === undefined ? undefined : parseSnbt(nbt),
  });

describe('readStructureNbt', () => {
  it('reads a structure file to the same blocks as the plugin importer, and as the schematic of it', () => {
    const bytes = sample('cottage.nbt');
    const result = readStructureNbt(bytes, { targetDataVersion: 5023 });
    expect(result.problems).toEqual([]);
    expect(result.version).toBeUndefined();
    const blocks = result.blocks as CopiedBlocks;
    expectWellFormed(blocks);
    const tree = importStructureFile({ name: 'cottage.nbt', bytes }, 'ex', 'nbt');
    const expected = tree.elements[0]?.data as unknown as StructureTemplateData;
    expect(blocks.size).toEqual(expected.size);
    expect(blocks.blocks.length / 4).toBe(292);
    expect(cells(blocks)).toEqual(
      new Map(
        expected.blocks.map(([x, y, z, state]) => [
          `${x},${y},${z}`,
          expected.palette[state] as string,
        ]),
      ),
    );
    expect(
      blocks.blockEntities.map((entity) => ({ pos: entity.pos, nbt: snbt(entity.nbt) })),
    ).toEqual(expected.block_entities);
    expect(blocks.dataVersion).toBe(5023);
    // The spike saved the same cottage as a Sponge schematic.
    const schem = readSchem(sample('cottage.schem')).blocks as CopiedBlocks;
    expect(cells(blocks)).toEqual(cells(schem));
    expect(Array.from(blocks.blocks)).toEqual(Array.from(schem.blocks));
  });

  it('reads both ways a palette names its blocks, whatever the data version', () => {
    const states = [
      'minecraft:oak_stairs[waterlogged=false,shape=straight,half=top,facing=west]',
      'minecraft:stone',
      'minecraft:air',
      'minecraft:structure_void',
    ];
    for (const [keys, dataVersion] of [
      ['Name', 3465],
      ['id', 5127],
      ['id', 3465],
      ['Name', 5127],
    ] as const) {
      const root = compound({
        DataVersion: int(dataVersion),
        size: pos(2, 2, 2),
        palette: list(states.map((state) => stateCompound(state, keys))),
        // Out of order, with air, void and a position given twice.
        blocks: list([
          block(1, 1, 1, 0),
          block(0, 0, 0, 1),
          block(1, 0, 0, 2),
          block(0, 1, 0, 3),
          block(0, 0, 1, 1, '{id:"minecraft:x",a:1}'),
          block(0, 0, 1, 0, '{id:"minecraft:y",b:2}'),
          block(1, 0, 1, 2, '{id:"minecraft:air_thing"}'),
        ]),
        entities: list([]),
      });
      const result = readStructureNbt(file(root), { targetDataVersion: 5127 });
      expect(result.problems).toEqual([]);
      const blocks = result.blocks as CopiedBlocks;
      expectWellFormed(blocks);
      expect(blocks.dataVersion).toBe(dataVersion);
      expect(blocks.size).toEqual([2, 2, 2]);
      expect([...cells(blocks)]).toEqual([
        ['0,0,0', 'minecraft:stone'],
        ['0,0,1', 'minecraft:oak_stairs[facing=west,half=top,shape=straight,waterlogged=false]'],
        ['1,1,1', 'minecraft:oak_stairs[facing=west,half=top,shape=straight,waterlogged=false]'],
      ]);
    }
  });

  it('keeps the first of several random palettes and says so', () => {
    const root = compound({
      DataVersion: int(5023),
      size: pos(1, 1, 2),
      palettes: list([
        list([stateCompound('minecraft:stone'), stateCompound('minecraft:dirt')]),
        list([stateCompound('minecraft:cobblestone'), stateCompound('minecraft:dirt')]),
      ]),
      blocks: list([block(0, 0, 0, 0), block(0, 0, 1, 1)]),
    });
    const result = readStructureNbt(file(root));
    expect(result.blocks?.palette).toEqual(['minecraft:stone', 'minecraft:dirt']);
    expect(result.problems).toMatchObject([
      { severity: 'warning', code: 'structures.format-random-palettes' },
    ]);
    const single = compound({
      size: pos(1, 1, 1),
      palettes: list([list([stateCompound('minecraft:stone')])]),
      blocks: list([block(0, 0, 0, 0)]),
    });
    expect(readStructureNbt(file(single, false))).toMatchObject({ problems: [] });
  });

  it('reads a palette that mixes bare names with compounds', () => {
    const root = compound({
      size: pos(2, 1, 1),
      palette: list([
        compound({ '': text('minecraft:stone') }),
        stateCompound('minecraft:oak_log[axis=y]'),
      ]),
      blocks: list([block(0, 0, 0, 0), block(1, 0, 0, 1)]),
    });
    expect(readStructureNbt(file(root)).blocks?.palette).toEqual([
      'minecraft:stone',
      'minecraft:oak_log[axis=y]',
    ]);
    const bare = compound({
      size: pos(1, 1, 1),
      palette: list([text('stone')]),
      blocks: list([block(0, 0, 0, 0)]),
    });
    expect(readStructureNbt(file(bare)).blocks?.palette).toEqual(['minecraft:stone']);
  });

  it('counts an entity from the box, its hanging block position with it', () => {
    const root = compound({
      DataVersion: int(6000),
      size: pos(3, 3, 3),
      palette: list([stateCompound('minecraft:stone')]),
      blocks: list([block(1, 1, 1, 0)]),
      entities: list([
        compound({
          pos: doubles([1.5, 1.5, 0.96875]),
          blockPos: pos(1, 1, 0),
          // Saved at 100, 64, -200 in its world.
          nbt: parseSnbt(
            '{id:"minecraft:painting",Pos:[101.5d,65.5d,-199.03125d],block_pos:[I;101,65,-200],UUID:[I;1,2,3,4],variant:"minecraft:kebab"}',
          ),
        }),
        compound({
          pos: doubles([0.25, 0, 2.75]),
          blockPos: pos(0, 0, 2),
          nbt: parseSnbt('{id:"minecraft:armor_stand",Pos:[7.25d,0.0d,2.75d],Small:1b}'),
        }),
        compound({ blockPos: pos(0, 0, 0), nbt: parseSnbt('{id:"minecraft:pig"}') }),
      ]),
    });
    const result = readStructureNbt(file(root), { targetDataVersion: 5023 });
    expect(plain(result.blocks as CopiedBlocks)).toMatchObject({
      entities: [
        {
          pos: [1.5, 1.5, 0.96875],
          nbt: '{id:"minecraft:painting",block_pos:[I;1,1,0],variant:"minecraft:kebab"}',
        },
        { pos: [0.25, 0, 2.75], nbt: '{id:"minecraft:armor_stand",Small:1b}' },
      ],
    });
    expect(codes(result)).toEqual([
      'structures.format-entity-without-position',
      'structures.newer-data-version',
    ]);
  });

  it('gives a problem, never an exception, for a file it cannot read', () => {
    const base = {
      size: pos(2, 1, 1),
      palette: list([stateCompound('minecraft:stone')]),
      blocks: list([block(0, 0, 0, 0), block(1, 0, 0, 0)]),
    };
    const failing = (fields: Record<string, NbtTag | undefined>, options = {}) => {
      const result = readStructureNbt(file(compound({ ...base, ...fields })), options);
      expect(result.blocks).toBeUndefined();
      expect(result.problems).toHaveLength(1);
      expect(result.problems[0]?.severity).toBe('error');
      return result.problems[0]?.code;
    };
    expect(readStructureNbt(file(compound(base))).blocks?.blocks.length).toBe(8);
    expect(failing({ size: undefined })).toBe('structures.format-wrong-kind');
    expect(failing({ blocks: undefined })).toBe('structures.format-wrong-kind');
    expect(failing({ palette: undefined })).toBe('structures.format-wrong-kind');
    expect(failing({ size: pos(2, 0, 1) })).toBe('structures.format-corrupt');
    expect(failing({ blocks: list([block(2, 0, 0, 0)]) })).toBe('structures.format-corrupt');
    expect(failing({ blocks: list([block(0, 0, 0, 1)]) })).toBe('structures.format-corrupt');
    expect(failing({ blocks: list([compound({ state: int(0) })]) })).toBe(
      'structures.format-corrupt',
    );
    expect(failing({ blocks: list([compound({ pos: doubles([0, 0, 0]), state: int(0) })]) })).toBe(
      'structures.format-corrupt',
    );
    expect(failing({ blocks: list([int(1)]) })).toBe('structures.format-corrupt');
    expect(failing({ palette: list([compound({ Properties: compound({}) })]) })).toBe(
      'structures.format-corrupt',
    );
    expect(failing({}, { maxBlocks: 1 })).toBe('structures.format-too-large');
    for (const name of ['cottage.schem']) {
      const result = readStructureNbt(sample(name));
      expect(codes(result)).toEqual(['structures.format-wrong-kind']);
    }
  });
});
