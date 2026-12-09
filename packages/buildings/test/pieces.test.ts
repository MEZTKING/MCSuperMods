import { type StructureTemplateData, structureTemplateToNbt } from '@msm/plugin-structures';
import { describe, expect, it } from 'vitest';
import {
  BUILDING_LIMITS,
  buildingStats,
  type CopiedBlocks,
  canonicalBlocks,
  checkLimits,
  countPieces,
  joinBuilding,
  joinPieceBlocks,
  LIMIT_PROBLEM_CODES,
  makeBuilding,
  pieceBlocksOfTemplate,
  pieceTemplateData,
  sameBlocks,
  splitIntoPieces,
} from '../src';
import { copyOf, makeTown, nbt, random } from './helpers';

/** A box of 70 by 40 by 65 with a block on both sides of every piece border, and in every corner. */
function borders(): CopiedBlocks {
  const size: [number, number, number] = [70, 40, 65];
  const edges = (side: number): number[] => {
    const at = new Set<number>([0, side - 1]);
    for (let border = 32; border < side; border += 32) {
      at.add(border - 1);
      at.add(border);
    }
    return [...at].sort((a, b) => a - b);
  };
  const states = [
    'minecraft:stone',
    'minecraft:oak_stairs[facing=east,half=bottom,shape=straight,waterlogged=false]',
    'minecraft:glass',
    'minecraft:chest[facing=south,type=single,waterlogged=false]',
    'minecraft:jigsaw[orientation=north_up]',
  ];
  const list: [number, number, number, string][] = [];
  const blockEntities: CopiedBlocks['blockEntities'] = [];
  const next = random(7);
  for (const x of edges(size[0])) {
    for (const y of edges(size[1])) {
      for (const z of edges(size[2])) {
        const state = states[Math.floor(next() * states.length)] as string;
        list.push([x, y, z, state]);
        if (state.startsWith('minecraft:chest')) {
          blockEntities.push({
            pos: [x, y, z],
            nbt: nbt(
              `{Items:[{Slot:${x % 27}b,count:${1 + (z % 64)},id:"minecraft:bread"}],id:"minecraft:chest"}`,
            ),
          });
        } else if (state.startsWith('minecraft:jigsaw')) {
          blockEntities.push({
            pos: [x, y, z],
            nbt: nbt(
              `{name:"msm:door_${x}",target:"minecraft:empty",pool:"msm:rooms",final_state:"minecraft:air",joint:"aligned",placement_priority:${y},selection_priority:0,id:"minecraft:jigsaw"}`,
            ),
          });
        }
      }
    }
  }
  return copyOf(size, list, {
    blockEntities,
    entities: [
      {
        pos: [31.96875, 16.5, 32.5],
        nbt: nbt(
          '{Facing:5b,Rotation:[-90.0f,0.0f],block_pos:[I;31,16,32],id:"minecraft:item_frame"}',
        ),
      },
      {
        pos: [64.5, 39.0, 0.5],
        nbt: nbt(
          '{Pose:{Head:[10.0f,0.0f,0.0f]},Rotation:[45.5f,0.0f],id:"minecraft:armor_stand"}',
        ),
      },
      // Alone in its cell: the cell still makes a piece.
      { pos: [40.5, 20.25, 40.5], nbt: nbt('{id:"minecraft:armor_stand"}') },
    ],
    dataVersion: 4321,
  });
}

describe('the split into pieces', () => {
  it('makes pieces of at most 32 cubed, named by their place, empty cells none', () => {
    const copy = borders();
    const pieces = splitIntoPieces(copy);
    // 3 by 2 by 3 cells, all holding corner blocks.
    expect(pieces.map((piece) => piece.name)).toEqual([
      'piece_0_0_0',
      'piece_0_0_1',
      'piece_0_0_2',
      'piece_0_1_0',
      'piece_0_1_1',
      'piece_0_1_2',
      'piece_1_0_0',
      'piece_1_0_1',
      'piece_1_0_2',
      'piece_1_1_0',
      'piece_1_1_1',
      'piece_1_1_2',
      'piece_2_0_0',
      'piece_2_0_1',
      'piece_2_0_2',
      'piece_2_1_0',
      'piece_2_1_1',
      'piece_2_1_2',
    ]);
    for (const piece of pieces) {
      expect(piece.offset).toEqual(piece.cell.map((n) => n * 32));
      expect(Math.max(...piece.blocks.size)).toBeLessThanOrEqual(32);
      const data = piece.blocks.blocks;
      for (let at = 0; at < data.length; at += 4) {
        for (let axis = 0; axis < 3; axis += 1) {
          expect(data[at + axis]).toBeGreaterThanOrEqual(0);
          expect(data[at + axis]).toBeLessThan(piece.blocks.size[axis] as number);
        }
      }
    }
    expect(pieces.at(-1)?.blocks.size).toEqual([6, 8, 1]);
    expect(countPieces(copy)).toBe(18);

    const sparse = copyOf(
      [100, 10, 100],
      [
        [0, 0, 0, 'minecraft:stone'],
        [99, 9, 99, 'minecraft:stone'],
      ],
    );
    expect(splitIntoPieces(sparse).map((piece) => piece.name)).toEqual([
      'piece_0_0_0',
      'piece_3_0_3',
    ]);
    expect(splitIntoPieces(copyOf([5, 5, 5], []))).toEqual([]);
    // A copy that fits is one piece.
    expect(splitIntoPieces(copyOf([32, 32, 32], [[31, 31, 31, 'minecraft:stone']]))).toHaveLength(
      1,
    );
  });

  it('joins back to the same copy, blocks on every piece border', () => {
    const copy = borders();
    const pieces = splitIntoPieces(copy);
    const joined = joinPieceBlocks(copy.size, pieces);
    expect(sameBlocks(joined, copy)).toBe(true);
    expect(canonicalBlocks(joined)).toEqual(canonicalBlocks(copy));
    expect(joined.dataVersion).toBe(4321);
  });

  it('round trips through the project elements: tuples, SNBT, jigsaws', () => {
    const copy = borders();
    const made = makeBuilding(copy, {
      id: 'ns:castle',
      source: {
        type: 'file',
        file_name: 'castle.litematic',
        format: 'litematic',
        data_version: 4321,
      },
      replaced: [
        {
          from: 'minecraft:pale_oak_planks',
          to: 'minecraft:oak_planks',
          count: 120,
          why: 'not_in_target',
        },
      ],
    });
    expect(made.problems).toEqual([]);
    expect(made.building).toMatchObject({
      id: 'ns:castle',
      kind: 'msm:building',
      data: {
        size: [70, 40, 65],
        origin: [35, 0, 32],
        source: { type: 'file', file_name: 'castle.litematic' },
        replaced: [{ from: 'minecraft:pale_oak_planks', count: 120 }],
      },
    });
    expect(made.building?.data.pieces).toHaveLength(18);
    expect(made.building?.data.pieces[4]).toEqual({
      structure: 'ns:castle/piece_0_1_1',
      offset: [0, 32, 32],
    });
    expect(made.pieces.map((piece) => piece.id)).toEqual(
      made.building?.data.pieces.map((piece) => piece.structure),
    );
    expect(made.pieces.every((piece) => piece.kind === 'minecraft:structure_template')).toBe(true);
    // The elements are plain JSON.
    const stored = JSON.parse(JSON.stringify(made)) as typeof made;
    expect(stored).toEqual(made);
    const jigsaws = made.pieces.flatMap((piece) => piece.data.jigsaws ?? []);
    expect(jigsaws.length).toBeGreaterThan(0);
    expect(jigsaws[0]).toMatchObject({
      pool: 'msm:rooms',
      joint: 'aligned',
      selection_priority: 0,
    });
    // A hanging entity's own block is counted from its piece.
    const frame = made.pieces
      .flatMap((piece) => piece.data.entities ?? [])
      .find((e) => e.nbt.includes('item_frame'));
    expect(frame).toEqual({
      pos: [31.96875, 16.5, 0.5],
      block_pos: [31, 16, 0],
      nbt: '{Facing:5b,Rotation:[-90.0f,0.0f],block_pos:[I;31,16,0],id:"minecraft:item_frame"}',
    });
    // Every piece is a template the structure plugin lowers.
    for (const piece of made.pieces) {
      expect(() => structureTemplateToNbt(piece.data, 4321)).not.toThrow();
    }
    const byId = new Map(stored.pieces.map((piece) => [piece.id, piece.data]));
    const joined = joinBuilding(
      stored.building?.data as NonNullable<typeof made.building>['data'],
      (id) => byId.get(id),
    );
    expect(joined.missing).toEqual([]);
    expect(canonicalBlocks(joined.blocks)).toEqual(
      canonicalBlocks({ ...copy, dataVersion: undefined } as unknown as CopiedBlocks),
    );
    expect(sameBlocks(joined.blocks, copy)).toBe(true);
  });

  it('names the pieces a building lacks and joins the rest', () => {
    const copy = borders();
    const made = makeBuilding(copy, { id: 'ns:castle', origin: [1, 2, 3] });
    expect(made.building?.data.origin).toEqual([1, 2, 3]);
    expect(made.building?.data.source).toBeUndefined();
    expect(made.building?.data.replaced).toBeUndefined();
    const byId = new Map(made.pieces.slice(1).map((piece) => [piece.id, piece.data]));
    const joined = joinBuilding(
      made.building?.data as NonNullable<typeof made.building>['data'],
      (id) => byId.get(id),
    );
    expect(joined.missing).toEqual(['ns:castle/piece_0_0_0']);
    expect(joined.blocks.blocks.length).toBeLessThan(copy.blocks.length);
  });

  it('keeps a jigsaw with data of its own as a block entity, and one piece reads back alone', () => {
    const copy = copyOf(
      [2, 1, 1],
      [
        [0, 0, 0, 'minecraft:jigsaw[orientation=up_north]'],
        [1, 0, 0, 'minecraft:stone'],
      ],
      {
        blockEntities: [
          { pos: [0, 0, 0], nbt: nbt('{name:"a:b",pool:"a:c",extra:1b,id:"minecraft:jigsaw"}') },
          // No block here: nothing can hold it.
          { pos: [1, 0, 0], nbt: Uint8Array.of(1, 2, 3) },
        ],
      },
    );
    const problems: Parameters<typeof pieceTemplateData>[1] = [];
    const [piece] = splitIntoPieces(copy);
    const data = pieceTemplateData(piece as NonNullable<typeof piece>, problems);
    expect(data.jigsaws).toBeUndefined();
    expect(data.block_entities).toEqual([
      { pos: [0, 0, 0], nbt: '{name:"a:b",pool:"a:c",extra:1b,id:"minecraft:jigsaw"}' },
    ]);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatchObject({ severity: 'warning', code: 'buildings.copy-bad-compound' });
    expect(pieceBlocksOfTemplate(data as StructureTemplateData, [0, 0, 0]).blocks).toEqual(
      copy.blocks,
    );
  });
});

describe('the limits of a copy', () => {
  it('are 512 by 384 by 512, 500,000 blocks, 1,000 pieces of 32', () => {
    expect(BUILDING_LIMITS).toEqual({
      size: [512, 384, 512],
      blocks: 500_000,
      pieces: 1000,
      pieceSize: 32,
    });
  });

  it('lets a copy at the limits through', () => {
    expect(checkLimits(copyOf([512, 384, 512], [[511, 383, 511, 'minecraft:stone']]))).toEqual([]);
  });

  it('refuses a box that is too wide, the limit named', () => {
    const refusals = checkLimits(copyOf([513, 10, 10], [[0, 0, 0, 'minecraft:stone']]));
    expect(refusals).toHaveLength(1);
    expect(refusals[0]).toMatchObject({
      limit: 'size',
      value: [513, 10, 10],
      max: [512, 384, 512],
    });
    expect(refusals[0]?.problem).toMatchObject({
      severity: 'error',
      code: LIMIT_PROBLEM_CODES.size,
    });
    expect(refusals[0]?.problem.message).toContain('at most 512 by 384 by 512 blocks');
    expect(checkLimits(copyOf([10, 385, 10], []))[0]?.limit).toBe('size');
    const made = makeBuilding(copyOf([513, 10, 10], [[0, 0, 0, 'minecraft:stone']]), { id: 'a:b' });
    expect(made.building).toBeUndefined();
    expect(made.pieces).toEqual([]);
    expect(made.problems.map((problem) => problem.code)).toEqual(['buildings.copy-too-wide']);
  });

  it('refuses too many blocks, the limit named', () => {
    const blocks = new Int32Array(500_001 * 4);
    for (let n = 0; n < 500_001; n += 1)
      blocks.set([n % 100, Math.floor(n / 10_000), Math.floor(n / 100) % 100, 0], n * 4);
    const copy: CopiedBlocks = {
      size: [100, 51, 100],
      palette: ['minecraft:stone'],
      blocks,
      blockEntities: [],
      entities: [],
    };
    const refusals = checkLimits(copy);
    expect(refusals.map((refusal) => refusal.limit)).toEqual(['blocks']);
    expect(refusals[0]).toMatchObject({ value: 500_001, max: 500_000 });
    expect(refusals[0]?.problem.message).toContain('500,001 blocks');
    expect(refusals[0]?.problem.message).toContain('at most 500,000 blocks');
    copy.blocks = blocks.subarray(0, 500_000 * 4);
    expect(checkLimits(copy)).toEqual([]);
  });

  it('refuses too many pieces, the limit named', () => {
    // One block in each of 11 by 10 by 10 cells: 1,100 pieces.
    const list: [number, number, number, string][] = [];
    for (let i = 0; i < 11; i += 1)
      for (let j = 0; j < 10; j += 1)
        for (let k = 0; k < 10; k += 1) list.push([i * 32, j * 32, k * 32, 'minecraft:stone']);
    const copy = copyOf([352, 320, 320], list);
    const refusals = checkLimits(copy);
    expect(refusals.map((refusal) => refusal.limit)).toEqual(['pieces']);
    expect(refusals[0]).toMatchObject({ value: 1100, max: 1000 });
    expect(refusals[0]?.problem.code).toBe('buildings.copy-too-many-pieces');
    expect(refusals[0]?.problem.message).toContain('at most 1,000 pieces');
    expect(makeBuilding(copy, { id: 'a:b' }).building).toBeUndefined();
    expect(checkLimits(copyOf([352, 320, 320], list.slice(0, 1000)))).toEqual([]);
  });

  it('refuses a copy with nothing in it', () => {
    const made = makeBuilding(copyOf([4, 4, 4], []), { id: 'a:b' });
    expect(made.building).toBeUndefined();
    expect(made.problems.map((problem) => problem.code)).toEqual(['buildings.copy-empty']);
  });
});

describe('the stats', () => {
  it('count blocks, pieces, states and each block by name', () => {
    const copy = borders();
    const stats = buildingStats(copy);
    expect(stats.size).toEqual([70, 40, 65]);
    expect(stats.blocks).toBe(copy.blocks.length / 4);
    expect(stats.pieces).toBe(18);
    expect(stats.states).toBe(5);
    expect(stats.blockEntities).toBe(copy.blockEntities.length);
    expect(stats.entities).toBe(3);
    expect(stats.byBlock.reduce((sum, entry) => sum + entry.count, 0)).toBe(stats.blocks);
    expect(stats.byBlock.map((entry) => entry.block).sort()).toEqual([
      'minecraft:chest',
      'minecraft:glass',
      'minecraft:jigsaw',
      'minecraft:oak_stairs',
      'minecraft:stone',
    ]);
    for (let n = 1; n < stats.byBlock.length; n += 1) {
      expect(stats.byBlock[n - 1]?.count).toBeGreaterThanOrEqual(stats.byBlock[n]?.count as number);
    }
  });
});

describe("the B1113 town at D9's limit", () => {
  it('splits 500,000 blocks into pieces of 32 in at most 1 s', { timeout: 120_000 }, () => {
    const town = makeTown(500_000);
    expect(town.blocks.length / 4).toBe(500_000);
    expect(town.size).toEqual([510, 159, 504]);
    expect(checkLimits(town)).toEqual([]);
    // Once to warm up, then the best of three: the machine is shared.
    splitIntoPieces(town);
    let splitMs = Infinity;
    let pieces = splitIntoPieces(town);
    for (let run = 0; run < 3; run += 1) {
      const start = performance.now();
      pieces = splitIntoPieces(town);
      splitMs = Math.min(splitMs, performance.now() - start);
    }
    let start = performance.now();
    const made = makeBuilding(town, { id: 'b1113:castle' });
    const makeMs = performance.now() - start;
    start = performance.now();
    const byId = new Map(made.pieces.map((piece) => [piece.id, piece.data]));
    const joined = joinBuilding(
      made.building?.data as NonNullable<typeof made.building>['data'],
      (id) => byId.get(id),
    );
    const joinMs = performance.now() - start;
    const counts = pieces.map((piece) => piece.blocks.blocks.length / 4);
    console.info(
      `B1118 town: ${JSON.stringify({
        blocks: 500_000,
        size: town.size,
        pieces: pieces.length,
        piecesBlocks: {
          min: Math.min(...counts),
          max: Math.max(...counts),
          mean: Math.round(500_000 / pieces.length),
        },
        splitMs: Math.round(splitMs),
        makeElementsMs: Math.round(makeMs),
        joinElementsMs: Math.round(joinMs),
      })}`,
    );
    expect(splitMs).toBeLessThanOrEqual(1000);
    expect(pieces.length).toBeLessThanOrEqual(BUILDING_LIMITS.pieces);
    expect(pieces.length).toBe(countPieces(town));
    expect(made.problems).toEqual([]);
    expect(made.pieces).toHaveLength(pieces.length);
    expect(sameBlocks(joined.blocks, town)).toBe(true);
  });
});
