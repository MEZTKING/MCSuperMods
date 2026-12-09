/**
 * The voxeliser's budgets (ADR 0145 D14, the B1113 spike's cautions): one huge triangle, a
 * million small ones, and a 250 MB text file. The numbers are printed (`B1119 ...`).
 */
import { describe, expect, it } from 'vitest';
import { readModel, voxelise } from '../../src/models';
import { BLOCKS, meshOf, soupOf, sphere, TABLE } from './helpers';

const base = { colourTable: TABLE, blocks: BLOCKS };

/** The best of a few runs, in milliseconds: the first run pays for the compiler. */
function best<T>(runs: number, work: () => T): { ms: number; value: T } {
  let ms = Infinity;
  let value = work();
  for (let i = 0; i < runs; i += 1) {
    const start = performance.now();
    value = work();
    ms = Math.min(ms, performance.now() - start);
  }
  return { ms, value };
}

describe('budgets', () => {
  it('draws one diagonal triangle across a box of 256 in at most 200 ms', () => {
    const mesh = meshOf([0, 0, 0, 256, 256, 0, 0, 256, 256]);
    const { ms, value } = best(5, () => voxelise(mesh, { ...base, size: 256 }));
    console.info(
      `B1119 diagonal triangle at 256: ${ms.toFixed(1)} ms, ${value.stats.surface} blocks`,
    );
    expect(value.blocks.size).toEqual([256, 256, 256]);
    // Far fewer than the box's 16.7 million, and no gaps: every layer has its row of blocks.
    expect(value.stats.surface).toBeGreaterThan(256 * 128);
    expect(value.stats.surface).toBeLessThan(256 * 256 * 3);
    expect(ms).toBeLessThanOrEqual(200);
  }, 30_000);

  it('voxelises a sphere of 1,000,000 triangles at 32 in at most 2 s', () => {
    const mesh = meshOf(soupOf(sphere(1_000_000)));
    expect(mesh.triangles).toBeGreaterThanOrEqual(999_000);
    const { ms, value } = best(2, () => voxelise(mesh, { ...base, size: 32 }));
    console.info(
      `B1119 sphere of ${mesh.triangles} triangles at 32: ${ms.toFixed(0)} ms, ${value.stats.blocks} blocks`,
    );
    expect(value.blocks.size).toEqual([32, 32, 32]);
    expect(ms).toBeLessThanOrEqual(2000);
    const large = best(1, () => voxelise(mesh, { ...base, size: 256 }));
    console.info(
      `B1119 the same at 256: ${large.ms.toFixed(0)} ms, ${large.value.stats.blocks} blocks`,
    );
  }, 60_000);

  it.skipIf(process.env.MSM_SLOW_TESTS !== '1')(
    'reads a 250 MB text STL under a 1 GB heap',
    () => {
      // Over 800,000 triangles, written straight into bytes: never committed, never a string.
      const size = 250 * 1024 * 1024;
      const file = new Uint8Array(size);
      const encoder = new TextEncoder();
      let at = encoder.encodeInto('solid large\n', file).written;
      let triangles = 0;
      let seed = 7;
      const next = (): string => {
        seed = (seed * 1103515245 + 12345) & 0x7fffffff;
        return (seed / 0x7fffffff - 0.5).toFixed(17);
      };
      for (;;) {
        const facet = ` facet normal 0.0000000000000000 0.0000000000000000 1.0000000000000000\n  outer loop\n   vertex ${next()} ${next()} ${next()}\n   vertex ${next()} ${next()} ${next()}\n   vertex ${next()} ${next()} ${next()}\n  endloop\n endfacet\n`;
        if (at + facet.length + 32 > size) break;
        at += encoder.encodeInto(facet, file.subarray(at)).written;
        triangles += 1;
      }
      at += encoder.encodeInto('endsolid large\n', file.subarray(at)).written;
      file.fill(0x20, at);
      const gc = (globalThis as { gc?: () => void }).gc;
      gc?.();
      const before = process.memoryUsage();
      const start = performance.now();
      const result = readModel('large.stl', file);
      const ms = performance.now() - start;
      const after = process.memoryUsage();
      const grown = after.heapUsed - before.heapUsed + (after.arrayBuffers - before.arrayBuffers);
      console.info(
        `B1119 250 MB text STL: ${triangles} triangles read in ${ms.toFixed(0)} ms, memory grown by ${(grown / 1048576).toFixed(0)} MB (heap ${((after.heapUsed - before.heapUsed) / 1048576).toFixed(0)} MB)`,
      );
      expect(result.problems).toEqual([]);
      expect(result.mesh?.triangles).toBe(triangles);
      expect(triangles).toBeGreaterThan(800_000);
      // The file itself is the caller's; the reader's own memory stays far under the worker's cap.
      expect(grown).toBeLessThan(1024 * 1024 * 1024);
      expect(ms).toBeLessThan(10_000);
    },
    120_000,
  );
});
