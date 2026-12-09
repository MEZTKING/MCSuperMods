/**
 * From one of my worlds, its box model (B1126; ADR 0145 D4, D9): corners and a spot, sizes and
 * chunks, D9's limits said before the read and held equal to `@msm/buildings`', what the map
 * says of the chunks in the box, and what is remembered for a project.
 */
import { BUILDING_LIMITS } from '@msm/buildings';
import { describe, expect, it } from 'vitest';
import {
  aroundOf,
  BOX_LIMITS,
  boxAround,
  boxFromCorners,
  centreOf,
  chunkCount,
  chunkLines,
  chunksInBox,
  defaultMemory,
  type HeightsMap,
  limitLines,
  MAP_MAX_RADIUS,
  MAP_MIN_RADIUS,
  mapCovers,
  mapRadiusFor,
  moveBox,
  noteChosen,
  parseMemory,
  parseWhole,
  sizeLine,
  sizeOf,
  volumeOf,
  worldsFor,
} from '../../../src/renderer/src/copybuilding/world/box-model';
import {
  COPY_BUILDING_HEIGHTS_MAX_RADIUS,
  type CopyBuildingChunkState,
  type CopyBuildingWorld,
} from '../../../src/shared/copy-building';

function map(states: CopyBuildingChunkState[], countX: number, countZ: number): HeightsMap {
  // Chunks from (-1, -1): the map starts at block (-16, -16).
  const size = { x: countX * 16, z: countZ * 16 };
  return {
    ok: true,
    origin: { x: -16, z: -16 },
    size,
    heights: new Int16Array(size.x * size.z),
    colours: new Uint8Array(size.x * size.z * 3),
    coloured: true,
    chunks: { x: -1, z: -1, countX, countZ, states },
  };
}

const world = (over: Partial<CopyBuildingWorld>): CopyBuildingWorld => ({
  id: 'game/New World',
  name: 'New World',
  folder: 'New World',
  gameFolder: { id: 'game', name: 'Minecraft' },
  lastPlayed: null,
  versionName: '26.3',
  dataVersion: 5000,
  readable: true,
  ...over,
});

describe('the box', () => {
  it('takes two corners either way round', () => {
    const box = boxFromCorners([10, 70, -5], [-2, 60, 3]);
    expect(box).toEqual({ min: [-2, 60, -5], max: [10, 70, 3] });
    expect(sizeOf(box)).toEqual([13, 11, 9]);
    expect(volumeOf(box)).toBe(13 * 11 * 9);
  });

  it('puts a spot in the middle across and `below` blocks above the bottom', () => {
    const box = boxAround({ spot: [100, 64, -20], size: [32, 20, 31], below: 1 });
    expect(sizeOf(box)).toEqual([32, 20, 31]);
    expect(box.min).toEqual([84, 63, -35]);
    expect(centreOf(box)).toEqual({ x: 100, z: -20 });
    // A side below one counts as one; a negative `below` as none.
    expect(sizeOf(boxAround({ spot: [0, 0, 0], size: [0, -3, 1], below: -4 }))).toEqual([1, 1, 1]);
    expect(boxAround({ spot: [0, 5, 0], size: [1, 1, 1], below: -4 }).min[1]).toBe(5);
  });

  it('turns back into the same spot and size', () => {
    const around = {
      spot: [7, 64, -9] as [number, number, number],
      size: [17, 9, 4] as [number, number, number],
      below: 2,
    };
    expect(aroundOf(boxAround(around), around.below)).toEqual(around);
    // `below` is kept inside the box.
    expect(aroundOf(boxFromCorners([0, 0, 0], [3, 3, 3]), 10).below).toBe(3);
  });

  it('counts its chunks, negative coordinates included', () => {
    expect(chunkCount(boxFromCorners([0, 0, 0], [15, 0, 15]))).toBe(1);
    expect(chunkCount(boxFromCorners([-1, 0, -1], [0, 0, 0]))).toBe(4);
    expect(chunkCount(boxFromCorners([-17, 0, 0], [16, 0, 0]))).toBe(4);
  });

  it('moves across without changing its height', () => {
    expect(moveBox(boxFromCorners([0, 1, 2], [3, 4, 5]), -3, 7)).toEqual({
      min: [-3, 1, 9],
      max: [0, 4, 12],
    });
  });

  it('reads whole numbers only', () => {
    expect(parseWhole(' -12 ')).toBe(-12);
    expect(parseWhole('1.5')).toBeNull();
    expect(parseWhole('')).toBeNull();
    expect(parseWhole('-')).toBeNull();
  });
});

describe('the limits said before the read', () => {
  it('are the buildings package’s', () => {
    expect([...BOX_LIMITS.size]).toEqual([...BUILDING_LIMITS.size]);
    expect(BOX_LIMITS.blocks).toBe(BUILDING_LIMITS.blocks);
    expect(MAP_MAX_RADIUS).toBe(COPY_BUILDING_HEIGHTS_MAX_RADIUS);
  });

  it('refuse a side that is too long and say the block limit', () => {
    const fits = limitLines(boxFromCorners([0, 0, 0], [511, 383, 511]));
    expect(fits.refusal).toBeNull();
    expect(fits.note).toContain('the read stops if this box holds more');
    const small = limitLines(boxFromCorners([0, 0, 0], [9, 9, 9]));
    expect(small.note).toBe('A copy has at most 500,000 blocks that are not air; this box fits.');
    const wide = limitLines(boxFromCorners([0, 0, 0], [512, 10, 10]));
    expect(wide.refusal).toBe(
      'This box is 513 by 11 by 11 blocks. A copy can be at most 512 by 384 by 512 blocks: make the box smaller.',
    );
  });

  it('says the size and chunks', () => {
    expect(sizeLine(boxFromCorners([0, 0, 0], [15, 9, 15]))).toBe(
      '16 × 10 × 16 blocks (wide, high, deep): 2,560 places in 1 chunk.',
    );
  });
});

describe('the map', () => {
  it('is wide enough for the box, within main’s limits', () => {
    expect(mapRadiusFor(boxFromCorners([0, 0, 0], [9, 0, 9]))).toBe(MAP_MIN_RADIUS);
    expect(mapRadiusFor(boxFromCorners([0, 0, 0], [199, 0, 9]))).toBe(132);
    expect(mapRadiusFor(boxFromCorners([0, 0, 0], [511, 0, 9]))).toBe(MAP_MAX_RADIUS);
  });

  it('is read again only when the box leaves it', () => {
    const m = map(Array(9).fill('ok'), 3, 3);
    expect(mapCovers(null, boxFromCorners([0, 0, 0], [1, 1, 1]))).toBe(false);
    expect(mapCovers(m, boxFromCorners([-16, 0, -16], [31, 0, 31]))).toBe(true);
    expect(mapCovers(m, boxFromCorners([-17, 0, 0], [0, 0, 0]))).toBe(false);
    expect(mapCovers(m, boxFromCorners([0, 0, 0], [32, 0, 0]))).toBe(false);
  });

  it('says what the chunks of the box are', () => {
    // Row z = -1: missing, ok, not_full; z = 0: old_version, ok, ok; z = 1: unreadable, ok, ok.
    const m = map(
      ['missing', 'ok', 'not_full', 'old_version', 'ok', 'ok', 'unreadable', 'ok', 'ok'],
      3,
      3,
    );
    const box = boxFromCorners([-16, 0, -16], [47, 0, 15]);
    expect(chunksInBox(m, box)).toEqual({
      missing: 1,
      ok: 3,
      not_full: 1,
      old_version: 1,
      unseen: 2,
    });
    expect(chunkLines(m, box)).toEqual([
      '1 chunk of the box was never made: there is nothing to copy there.',
      '1 chunk of the box is not finished yet: what is there is copied as it is.',
      '1 chunk of the box was last saved by an older Minecraft: copied as saved, or refused if older than 1.18.',
    ]);
    expect(chunkLines(m, boxFromCorners([0, 0, 0], [15, 0, 15]))).toEqual([]);
  });
});

describe('worlds', () => {
  it('show a chosen folder only in the project that chose it', () => {
    const chosen = world({ id: 'folder:0/server', gameFolder: null, folder: 'server' });
    const list = [world({}), chosen];
    expect(worldsFor('/projects/a', list).map((one) => one.id)).toEqual(['game/New World']);
    noteChosen('/projects/a', 'folder:0/server');
    expect(worldsFor('/projects/a', list).map((one) => one.id)).toEqual([
      'game/New World',
      'folder:0/server',
    ]);
    expect(worldsFor('/projects/b', list).map((one) => one.id)).toEqual(['game/New World']);
  });

  it('remember a project’s choice, mending what is broken', () => {
    expect(parseMemory(null)).toEqual(defaultMemory());
    expect(parseMemory('not json')).toEqual(defaultMemory());
    const kept = {
      ...defaultMemory(),
      world: 'folder:1/server',
      chosenName: 'server',
      dimension: 'minecraft:the_nether',
      mode: 'corners' as const,
      corners: {
        from: [1, 2, 3] as [number, number, number],
        to: [4, 5, 6] as [number, number, number],
      },
    };
    expect(parseMemory(JSON.stringify(kept))).toEqual(kept);
    const broken = parseMemory(
      JSON.stringify({ mode: 'sideways', around: { spot: [1, 2] }, world: 3 }),
    );
    expect(broken).toEqual(defaultMemory());
  });
});
