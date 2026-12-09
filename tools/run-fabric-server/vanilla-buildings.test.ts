import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { byte, compound, intArray, list, string } from '../measure-building-facts/nbt.ts';
import { buildRegion } from '../measure-building-facts/region.ts';
import {
  answeredPos,
  boxMin,
  COTTAGE,
  chunkStatuses,
  chunksUnder,
  compareCommand,
  FLAT,
  folderHash,
  forceloadCommand,
  parseBuildingsArgs,
  passedCount,
  poiAt,
  SPOTS,
} from './vanilla-buildings.ts';

describe('parseBuildingsArgs', () => {
  it('defaults to the default target and a run folder of its own', () => {
    const options = parseBuildingsArgs([], { JAVA_HOME: '/jdk' });
    expect(options).toMatchObject({
      targetId: 'mc-26.3',
      timeoutSeconds: 600,
      memory: '2G',
      keep: false,
    });
    expect(options.java).toBe(join('/jdk', 'bin', 'java'));
    expect(options.workDir).toContain('msm-vanilla-buildings');
  });

  it('takes the target, the folders and --keep', () => {
    const options = parseBuildingsArgs([
      '--target',
      'mc-26.4',
      '--work',
      '/w',
      '--keep',
      '--timeout',
      '90',
    ]);
    expect(options).toMatchObject({
      targetId: 'mc-26.4',
      workDir: '/w',
      keep: true,
      timeoutSeconds: 90,
    });
  });

  it('refuses what it does not know', () => {
    expect(() => parseBuildingsArgs(['--zip', 'x'])).toThrow(/Unknown option --zip/);
    expect(() => parseBuildingsArgs(['--target'])).toThrow(/needs a value/);
    expect(() => parseBuildingsArgs(['--timeout', '0'])).toThrow(/whole number/);
  });
});

describe('the layout', () => {
  it('keeps the three spots at the same chunk offsets, out of a villager reach of each other', () => {
    for (const spot of [SPOTS.b, SPOTS.c]) {
      expect(spot[0] & 15).toBe(SPOTS.a[0] & 15);
      expect(spot[2] & 15).toBe(SPOTS.a[2] & 15);
      expect(Math.abs(spot[0] - SPOTS.a[0])).toBeGreaterThan(48 * 2);
    }
  });

  it('puts the box at the spot less the origin', () => {
    expect(boxMin([100, -60, 200])).toEqual([
      100 - COTTAGE.origin[0],
      -60,
      200 - COTTAGE.origin[2],
    ]);
  });

  it('lists the chunks under a widened box', () => {
    expect(chunksUnder([0, 0, 0], [16, 1, 16], 0)).toEqual([[0, 0]]);
    expect(chunksUnder([0, 0, 0], [16, 1, 16], 1)).toHaveLength(9);
  });

  it('writes the console commands', () => {
    expect(forceloadCommand([10, 0, 20], [12, 9, 12], 16)).toBe('forceload add -6 4 37 47');
    expect(compareCommand([1, 2, 3], [2, 2, 2], [9, 9, 9])).toBe(
      'execute if blocks 1 2 3 2 3 4 9 9 9 all',
    );
  });

  it('gives the flat world its layers', () => {
    expect(JSON.parse(FLAT).layers).toHaveLength(3);
  });
});

describe('reading the answers', () => {
  it('reads a position and a passed comparison', () => {
    expect(
      answeredPos(
        '[10:00:00] [Server thread/INFO]: System chat: Villager has the following entity data: [I; 1004, -59, 1004]',
      ),
    ).toEqual([1004, -59, 1004]);
    expect(answeredPos('System chat: Found no elements matching Brain.memories')).toBeUndefined();
    expect(passedCount('System chat: Test passed. Count: 1296')).toBe(1296);
    expect(passedCount('System chat: Test passed, count: 7')).toBe(7);
    expect(passedCount('System chat: Test failed')).toBeUndefined();
  });
});

describe('the save', () => {
  it('reads each chunk status and the points of interest', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'msm-vanilla-buildings-test-'));
    try {
      const chunk = (status: string) => compound({ Status: string(status) });
      await writeFile(
        join(dir, 'r.0.0.mca'),
        buildRegion([
          { cx: 0, cz: 0, root: chunk('minecraft:full') },
          { cx: 1, cz: 2, root: chunk('minecraft:features') },
        ]),
      );
      const statuses = await chunkStatuses(dir, 'Status');
      expect(statuses).toEqual([
        { cx: 0, cz: 0, status: 'minecraft:full' },
        { cx: 1, cz: 2, status: 'minecraft:features' },
      ]);
      const before = await folderHash(dir);
      expect(await folderHash(dir)).toBe(before);
      await writeFile(join(dir, 'r.0.1.mca'), new Uint8Array(1));
      expect(await folderHash(dir)).not.toBe(before);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
    const poi = compound({
      Sections: compound({
        '-4': compound({
          Valid: byte(0),
          Records: list([compound({ pos: intArray([1, -59, 2]), type: string('minecraft:home') })]),
        }),
      }),
    });
    expect(poiAt(poi, [1, -59, 2])).toEqual({ type: 'minecraft:home', valid: false });
    expect(poiAt(poi, [1, -58, 2])).toEqual({ type: undefined, valid: false });
    expect(poiAt(poi, [1, 0, 2])).toEqual({ type: undefined, valid: undefined });
    expect(poiAt(null, [1, -59, 2])).toEqual({ type: undefined, valid: undefined });
  });
});
