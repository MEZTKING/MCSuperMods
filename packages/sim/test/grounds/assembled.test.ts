import { describe, expect, it } from 'vitest';
import {
  type AssembledPart,
  type AssembledPieceBlocks,
  assembledGround,
  assembledWindow,
  GROUND_AIR,
  GROUND_SIZE,
  GroundBuilder,
  groundStateAt,
  isContainerBlock,
  piecesOnLand,
  piecesShown,
  piecesShownLine,
} from '../../src/index.js';

/** A solid box of one state from `min` to `max` (inclusive) as a part. */
function solid(
  min: readonly [number, number, number],
  max: readonly [number, number, number],
  state: string,
): AssembledPart {
  const blocks: number[] = [];
  for (let x = min[0]; x <= max[0]; x += 1) {
    for (let y = min[1]; y <= max[1]; y += 1) {
      for (let z = min[2]; z <= max[2]; z += 1) blocks.push(x, y, z, 0);
    }
  }
  return { palette: [state], blocks };
}

/** A piece whose one part fills its box. */
function piece(
  index: number,
  min: readonly [number, number, number],
  max: readonly [number, number, number],
  state: string,
  extra: Partial<AssembledPieceBlocks> = {},
): AssembledPieceBlocks {
  return {
    index,
    box: { minX: min[0], minY: min[1], minZ: min[2], maxX: max[0], maxY: max[1], maxZ: max[2] },
    parts: [solid(min, max, state)],
    ...extra,
  };
}

describe('the assembled ground on a flat floor (B642)', () => {
  it('centres the window on the start piece, its floor at the start piece', () => {
    const start = piece(0, [100, 64, 200], [104, 68, 204], 'minecraft:stone');
    const corner = assembledWindow([start]);
    expect(corner).toEqual({ x: 102 - 24, y: 64, z: 202 - 24 });
    const made = assembledGround([start], { x: 0, y: 0, z: 0 });
    expect(made.placedAt).toEqual({ x: 22, y: 0, z: 22 });
    expect(groundStateAt(made.ground, 22, 0, 22)).toBe('minecraft:stone');
    expect(groundStateAt(made.ground, 26, 4, 26)).toBe('minecraft:stone');
    expect(groundStateAt(made.ground, 27, 4, 26)).toBe(GROUND_AIR);
    expect(made.corner).toEqual(corner);
    expect(made.cut).toBe(false);
    expect({ shown: made.shown, partly: made.partly, total: made.total }).toEqual({
      shown: 1,
      partly: 0,
      total: 1,
    });
  });

  it('the world origin moves the corner the function engine sees', () => {
    const made = assembledGround([piece(0, [0, 0, 0], [3, 3, 3], 'minecraft:stone')], {
      x: 1000,
      y: 70,
      z: -50,
    });
    expect(made.corner).toEqual({ x: 1000 - 22, y: 70, z: -50 - 22 });
  });

  it('lowers the floor for pieces below the start while the start piece still fits', () => {
    const start = piece(0, [0, 10, 0], [4, 19, 4], 'minecraft:stone');
    const below = piece(1, [5, 0, 0], [9, 9, 4], 'minecraft:dirt');
    expect(assembledWindow([start, below]).y).toBe(0);
    // A piece far below: the floor goes down only as far as the area's height leaves room.
    const deep = piece(1, [5, -40, 0], [9, 9, 4], 'minecraft:dirt');
    expect(assembledWindow([start, deep]).y).toBe(20 - GROUND_SIZE.y);
    // A piece below but outside the window's columns does not pull the floor down.
    const away = piece(1, [500, -40, 0], [504, 9, 4], 'minecraft:dirt');
    expect(assembledWindow([start, away]).y).toBe(10);
  });

  it('later pieces and later members go over earlier ones', () => {
    const start = piece(0, [0, 0, 0], [4, 0, 4], 'minecraft:stone');
    const nested: AssembledPieceBlocks = {
      index: 1,
      box: { minX: 1, minY: 0, minZ: 1, maxX: 3, maxY: 0, maxZ: 3 },
      parts: [
        solid([1, 0, 1], [3, 0, 3], 'minecraft:oak_planks'),
        // The second member shares the middle cell (the game's order is not measured).
        solid([2, 0, 2], [2, 0, 2], 'minecraft:glass'),
      ],
    };
    const made = assembledGround([nested, start]);
    const at = (x: number, z: number): string =>
      groundStateAt(made.ground, x + (made.placedAt?.x ?? 0), 0, z + (made.placedAt?.z ?? 0));
    expect(at(0, 0)).toBe('minecraft:stone');
    expect(at(1, 1)).toBe('minecraft:oak_planks');
    expect(at(2, 2)).toBe('minecraft:glass');
  });

  it('places every member of a list element', () => {
    const members = [
      solid([0, 0, 0], [0, 0, 0], 'minecraft:red_wool'),
      solid([2, 0, 0], [2, 0, 0], 'minecraft:green_wool'),
      solid([4, 0, 0], [4, 0, 0], 'minecraft:blue_wool'),
    ];
    const made = assembledGround([
      {
        index: 0,
        box: { minX: 0, minY: 0, minZ: 0, maxX: 4, maxY: 0, maxZ: 0 },
        parts: members,
      },
    ]);
    const ids = [...made.ground.palette].filter((state) => state.endsWith('_wool'));
    expect(ids).toEqual(['minecraft:red_wool', 'minecraft:green_wool', 'minecraft:blue_wool']);
  });

  it('crops what lies outside the area and counts the pieces shown', () => {
    const pieces = [
      piece(0, [0, 0, 0], [9, 4, 9], 'minecraft:stone'),
      piece(1, [10, 0, 0], [29, 4, 9], 'minecraft:stone_bricks'),
      piece(2, [100, 0, 0], [109, 4, 9], 'minecraft:mossy_stone_bricks'),
      piece(3, [0, 0, 10], [9, 4, 14], 'minecraft:cobblestone'),
    ];
    const made = assembledGround(pieces);
    expect(made.total).toBe(4);
    expect(made.shown).toBe(3);
    expect(made.partly).toBe(1);
    expect(made.cut).toBe(true);
    expect(made.ground.palette).not.toContain('minecraft:mossy_stone_bricks');
    expect(piecesShownLine(made)).toBe('3 of 4 pieces shown (1 cut at the edge).');
  });

  it('says nothing when every piece is whole', () => {
    expect(piecesShownLine({ shown: 2, partly: 0, total: 2 })).toBeNull();
    expect(piecesShownLine({ shown: 1, partly: 0, total: 3 })).toBe('1 of 3 pieces shown.');
    expect(piecesShownLine({ shown: 1, partly: 1, total: 1 })).toBe(
      '1 of 1 piece shown (1 cut at the edge).',
    );
  });

  it('lists containers and mobs, never fills them (4L7)', () => {
    expect(isContainerBlock('minecraft:chest')).toBe(true);
    expect(isContainerBlock('minecraft:red_shulker_box')).toBe(true);
    expect(isContainerBlock('minecraft:stone')).toBe(false);
    const start = piece(0, [0, 0, 0], [1, 0, 0], 'minecraft:chest[facing=north]', { mobs: 2 });
    const over: AssembledPieceBlocks = {
      index: 1,
      box: { minX: 1, minY: 0, minZ: 0, maxX: 1, maxY: 0, maxZ: 0 },
      parts: [solid([1, 0, 0], [1, 0, 0], 'minecraft:stone')],
      mobs: 1,
    };
    const made = assembledGround([start, over]);
    // The second chest's cell became stone.
    expect(made.containers).toBe(1);
    expect(made.mobs).toBe(3);
  });

  it('is the same for the same pieces', () => {
    const pieces = [
      piece(0, [0, 0, 0], [5, 5, 5], 'minecraft:stone'),
      piece(1, [6, 0, 0], [8, 2, 2], 'minecraft:dirt'),
    ];
    const a = assembledGround(pieces);
    const b = assembledGround(pieces);
    expect(a.ground.palette).toEqual(b.ground.palette);
    expect([...a.ground.blocks]).toEqual([...b.ground.blocks]);
  });

  it('an empty assembly is an empty ground', () => {
    const made = assembledGround([]);
    expect(made.total).toBe(0);
    expect(made.placedAt).toBeNull();
    expect(made.cut).toBe(false);
    expect(made.ground.blocks.every((slot) => slot === 0)).toBe(true);
  });
});

describe('pieces on generated land (B642)', () => {
  /** Stone up to area y 9, grass at 10. */
  function land(): ReturnType<GroundBuilder['build']> {
    const builder = new GroundBuilder();
    for (let x = 0; x < GROUND_SIZE.x; x += 1) {
      for (let z = 0; z < GROUND_SIZE.z; z += 1) {
        for (let y = 0; y < 10; y += 1) builder.set(x, y, z, 'minecraft:stone');
        builder.set(x, 10, z, 'minecraft:grass_block[snowy=false]');
      }
    }
    return builder.build();
  }

  it('lays the pieces at their world positions, air included, and counts them', () => {
    const corner = { x: 160, y: 54, z: -32 };
    // A hut on the surface (world y 65 is area y 11), its air inside carving the grass.
    const hut: AssembledPieceBlocks = {
      index: 0,
      box: { minX: 170, minY: 64, minZ: -20, maxX: 172, maxY: 66, maxZ: -18 },
      parts: [
        {
          palette: ['minecraft:oak_planks', GROUND_AIR],
          blocks: [170, 65, -20, 0, 171, 64, -19, 1, 172, 66, -18, 0],
        },
      ],
    };
    const far = piece(1, [400, 64, 0], [404, 66, 4], 'minecraft:cobblestone');
    const made = piecesOnLand(land(), corner, [hut, far]);
    expect(groundStateAt(made.ground, 10, 11, 12)).toBe('minecraft:oak_planks');
    expect(groundStateAt(made.ground, 11, 10, 13)).toBe(GROUND_AIR);
    expect(groundStateAt(made.ground, 12, 12, 14)).toBe('minecraft:oak_planks');
    expect(groundStateAt(made.ground, 0, 10, 0)).toBe('minecraft:grass_block[snowy=false]');
    expect(made.shown).toBe(1);
    expect(made.total).toBe(2);
    expect(made.cut).toBe(true);
    expect(made.ground.palette[0]).toBe(GROUND_AIR);
  });

  it('leaves the land it was given unchanged', () => {
    const before = land();
    const copy = before.blocks.slice();
    piecesOnLand(before, { x: 0, y: 0, z: 0 }, [piece(0, [0, 0, 0], [3, 3, 3], 'minecraft:glass')]);
    expect([...before.blocks]).toEqual([...copy]);
  });

  it('counts pieces by their boxes', () => {
    const pieces = [
      piece(0, [0, 0, 0], [3, 3, 3], 'minecraft:stone'),
      piece(1, [-2, 0, 0], [1, 3, 3], 'minecraft:stone'),
    ];
    expect(piecesShown(pieces, { x: 0, y: 0, z: 0 })).toEqual({ shown: 2, partly: 1, total: 2 });
  });
});
