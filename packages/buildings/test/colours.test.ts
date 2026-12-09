import { describe, expect, it } from 'vitest';
import {
  averageColour,
  blockColour,
  blockColourTableOf,
  buildBlockColourTable,
  colourDistance,
  createBlockMatcher,
  nearestBlock,
  rgbToLab,
} from '../src';

/**
 * The colours `@msm/plugin-library`'s colour tests use (its grey, ruby and moss, and the bands of
 * its palette checks), with the primaries, each with its CIELAB value (D65) worked out apart from
 * this package, in thousandths.
 */
const VECTORS: readonly (readonly [
  readonly [number, number, number],
  readonly [number, number, number],
])[] = [
  [
    [255, 255, 255],
    [100000, 0, 0],
  ],
  [
    [0, 0, 0],
    [0, 0, 0],
  ],
  [
    [255, 0, 0],
    [53241, 80092, 67203],
  ],
  [
    [0, 255, 0],
    [87735, -86183, 83179],
  ],
  [
    [0, 0, 255],
    [32297, 79188, -107860],
  ],
  [
    [128, 128, 128],
    [53585, 0, 0],
  ],
  [
    [190, 40, 60],
    [42452, 58779, 26658],
  ],
  [
    [80, 140, 60],
    [52716, -35302, 36219],
  ],
  [
    [200, 30, 30],
    [43220, 63040, 45220],
  ],
  [
    [20, 20, 90],
    [11871, 26218, -41616],
  ],
  [
    [10, 200, 10],
    [70450, -71161, 68255],
  ],
  [
    [90, 160, 220],
    [63738, -4399, -37086],
  ],
  [
    [230, 240, 255],
    [94467, -475, -8347],
  ],
];

const rgba = (...texels: readonly (readonly [number, number, number, number])[]): Uint8Array =>
  Uint8Array.from(texels.flat());

describe('CIELAB', () => {
  it.each(VECTORS)('%j is %j', (rgb, lab) => {
    const got = rgbToLab(rgb[0], rgb[1], rgb[2]);
    expect(got[0]).toBeCloseTo(lab[0] / 1000, 2);
    expect(got[1]).toBeCloseTo(lab[1] / 1000, 2);
    expect(got[2]).toBeCloseTo(lab[2] / 1000, 2);
  });

  it('measures the distance between two colours', () => {
    expect(colourDistance([128, 128, 128], [128, 128, 128])).toBe(0);
    expect(colourDistance([255, 255, 255], [0, 0, 0])).toBeCloseTo(100, 6);
    expect(colourDistance([190, 40, 60], [80, 140, 60])).toBeCloseTo(
      Math.hypot(42452 - 52716, 58779 + 35302, 26658 - 36219) / 1000,
      2,
    );
  });
});

describe('the block colour table', () => {
  it('averages in linear light and skips texels with alpha under 8', () => {
    expect(averageColour([rgba([255, 0, 0, 255], [255, 0, 0, 255])])).toEqual([255, 0, 0]);
    // Black and white in equal parts is the middle of linear light, not of the bytes.
    expect(averageColour([rgba([0, 0, 0, 255], [255, 255, 255, 255])])).toEqual([188, 188, 188]);
    expect(averageColour([rgba([10, 200, 10, 255], [255, 255, 255, 7], [0, 0, 0, 0])])).toEqual([
      10, 200, 10,
    ]);
    expect(averageColour([rgba([255, 255, 255, 8])])).toEqual([255, 255, 255]);
    expect(averageColour([rgba([255, 255, 255, 7])])).toBeUndefined();
    expect(averageColour([])).toBeUndefined();
  });

  it('keeps a side and a top colour a block, sorted by name', () => {
    const table = buildBlockColourTable([
      {
        block: 'minecraft:oak_log',
        side: [rgba([100, 80, 50, 255])],
        top: [rgba([180, 150, 90, 255])],
      },
      { block: 'minecraft:bricks', side: [rgba([150, 90, 80, 255]), rgba([150, 90, 80, 255])] },
      { block: 'minecraft:glass', side: [rgba([255, 255, 255, 0])] },
      { block: 'minecraft:bricks', side: [rgba([0, 0, 0, 255])] },
    ]);
    expect(table.blocks).toEqual(['minecraft:bricks', 'minecraft:oak_log']);
    expect(blockColour(table, 'minecraft:oak_log')).toEqual({
      side: [100, 80, 50],
      top: [180, 150, 90],
    });
    expect(blockColour(table, 'minecraft:bricks')).toEqual({
      side: [150, 90, 80],
      top: [150, 90, 80],
    });
    expect(blockColour(table, 'minecraft:glass')).toBeUndefined();
    expect(table.side).toBeInstanceOf(Uint8Array);
    expect(table.side.length).toBe(6);
  });
});

describe('the nearest block', () => {
  const table = blockColourTableOf([
    ['minecraft:white_wool', { side: [234, 236, 237] }],
    ['minecraft:red_wool', { side: [161, 39, 35] }],
    ['minecraft:green_wool', { side: [85, 110, 27] }],
    ['minecraft:blue_wool', { side: [53, 57, 157] }],
    ['minecraft:stone', { side: [126, 126, 126] }],
    ['minecraft:oak_log', { side: [109, 85, 51], top: [151, 121, 73] }],
    ['minecraft:twin_a', { side: [10, 10, 10] }],
    ['minecraft:twin_b', { side: [10, 10, 10] }],
  ]);

  it('is the nearest in CIELAB over the whole table', () => {
    expect(nearestBlock(table, [190, 40, 60])).toBe('minecraft:red_wool');
    expect(nearestBlock(table, [80, 140, 60])).toBe('minecraft:green_wool');
    expect(nearestBlock(table, [128, 128, 128])).toBe('minecraft:stone');
    expect(nearestBlock(table, [20, 20, 90])).toBe('minecraft:blue_wool');
    expect(nearestBlock(table, [230, 240, 255])).toBe('minecraft:white_wool');
  });

  it('stays within the chosen set, and leaves out blocks the table lacks', () => {
    const wool = ['minecraft:white_wool', 'minecraft:blue_wool', 'minecraft:no_such_wool'];
    const matcher = createBlockMatcher(table, wool);
    expect(matcher.blocks).toEqual(['minecraft:blue_wool', 'minecraft:white_wool']);
    expect(matcher.nearest(128, 128, 128)).toBe('minecraft:white_wool');
    expect(matcher.nearest(20, 20, 90)).toBe('minecraft:blue_wool');
    expect(createBlockMatcher(table, []).nearest(1, 2, 3)).toBeUndefined();
    expect(createBlockMatcher(table, []).nearestIndex(1, 2, 3)).toBe(-1);
  });

  it('looks at the side, the top or both', () => {
    const set = ['minecraft:oak_log', 'minecraft:stone'];
    expect(nearestBlock(table, [151, 121, 73], set, 'top')).toBe('minecraft:oak_log');
    expect(nearestBlock(table, [151, 121, 73], set, 'side')).toBe('minecraft:oak_log');
    const matcher = createBlockMatcher(table, set, 'both');
    const log = matcher.blocks.indexOf('minecraft:oak_log');
    expect(matcher.distance(109, 85, 51, log)).toBeCloseTo(
      colourDistance([109, 85, 51], [151, 121, 73]) / 2,
      6,
    );
  });

  it('gives the first by name of two equally near blocks, every time', () => {
    const matcher = createBlockMatcher(table);
    expect(matcher.nearest(0, 0, 0)).toBe('minecraft:twin_a');
    expect(matcher.nearest(0, 0, 0)).toBe('minecraft:twin_a');
  });
});
