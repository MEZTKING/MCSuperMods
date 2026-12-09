/**
 * ADR 0145 D9's limits, measured (B1116's exit criteria). The measuring runs in a Node process
 * of its own with a capped heap (`support/limits-child.ts`): the formats keep everything large in
 * typed arrays, which live outside the JavaScript heap, so a small cap costs them nothing, while
 * a reader that built a JavaScript value a position would run out of memory.
 */
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const support = (name: string) => new URL(`support/${name}`, import.meta.url);

function child(mode: string, heapMb: number | undefined): { status: number | null; out: string } {
  const result = spawnSync(
    process.execPath,
    [
      '--expose-gc',
      ...(heapMb === undefined ? [] : [`--max-old-space-size=${heapMb}`]),
      '--import',
      support('ts-hooks.mjs').href,
      fileURLToPath(support('limits-child.ts')),
      mode,
    ],
    { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 },
  );
  if (result.status !== 0) {
    return { status: result.status, out: `${result.stderr}`.split('\n').slice(0, 12).join('\n') };
  }
  return { status: 0, out: result.stdout.trim().split('\n').at(-1) ?? '' };
}

interface TownMeasure {
  blocks: number;
  size: [number, number, number];
  fileBytes: number;
  equal: boolean;
  writeMs: number;
  readMs: number;
  writeHeapMb: number;
  readHeapMb: number;
  readArraysMb: number;
}

interface DenseMeasure {
  positions: number;
  schem: { writeHeapMb: number; readHeapMb: number };
  litematic: { writeHeapMb: number; readHeapMb: number };
  nbt: { readHeapMb: number };
  schematic: { readHeapMb: number };
}

/** The heap cap of the brief. */
const CAP_MB = 256;
/**
 * The cap the 2,000,000-position files are read under: tighter than the brief's 256 MB, because
 * deepslate's tree over one such file's byte array alone is 80 to 100 MB and would pass at 256.
 */
const DENSE_CAP_MB = 64;

describe('the limits of ADR 0145 D9', () => {
  it('writes a 500,000-block town as a Sponge schematic in 2 s and reads it in 1 s, on 64 MB of heap', {
    timeout: 120_000,
  }, () => {
    const run = child('town', CAP_MB);
    expect(run.status, run.out).toBe(0);
    const town = JSON.parse(run.out) as TownMeasure;
    console.info(`B1116 town: ${run.out}`);
    expect(town.blocks).toBe(500_000);
    // A box near D9's 512 by 384 by 512 on the ground: some forty million positions.
    expect(town.size[0] * town.size[1] * town.size[2]).toBeGreaterThan(40_000_000);
    expect(town.equal).toBe(true);
    expect(town.writeMs).toBeLessThanOrEqual(2000);
    expect(town.readMs).toBeLessThanOrEqual(1000);
    expect(town.writeHeapMb).toBeLessThanOrEqual(64);
    expect(town.readHeapMb).toBeLessThanOrEqual(64);
  });

  it('reads and writes 2,000,000 positions in every format under a small heap, where a tree cannot fit', {
    timeout: 120_000,
  }, () => {
    const run = child('dense', DENSE_CAP_MB);
    expect(run.status, run.out).toBe(0);
    const dense = JSON.parse(run.out) as DenseMeasure;
    console.info(`B1116 dense, heap cap ${DENSE_CAP_MB} MB: ${run.out}`);
    expect(dense.positions).toBe(2_000_000);
    // No JavaScript value a position: the heap grows by a few megabytes at most.
    for (const heap of [
      dense.schem.writeHeapMb,
      dense.schem.readHeapMb,
      dense.litematic.writeHeapMb,
      dense.litematic.readHeapMb,
      dense.nbt.readHeapMb,
      dense.schematic.readHeapMb,
    ]) {
      expect(heap).toBeLessThanOrEqual(16);
    }
    // The control: deepslate's tree alone over the same Sponge file does not fit under the cap,
    // so a reader in `formats/` that built one would have failed above.
    const control = child('tree', undefined);
    expect(control.status, control.out).toBe(0);
    const tree = JSON.parse(control.out) as { heapMb: number };
    console.info(`B1116 control, deepslate's tree over the same file: ${control.out}`);
    expect(tree.heapMb).toBeGreaterThan(DENSE_CAP_MB);
  });
});
