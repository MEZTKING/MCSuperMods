import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { compareBox, expectedOf, SHELL, SPOTS, shellOf, TARGET, WELL } from './sample-buildings.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

function cellsText(cells: number[]): string {
  const bytes = Buffer.alloc(cells.length * 2);
  cells.forEach((cell, index) => {
    bytes.writeUInt16LE(cell, index * 2);
  });
  return deflateRawSync(bytes).toString('base64');
}

const FILE = JSON.stringify({
  buildings: [
    {
      name: 'post',
      turns: [
        {
          function: 'ns:build/post',
          from: [0, 0, 0],
          size: [1, 3, 1],
          palette: ['', 'minecraft:air', 'minecraft:stone'],
          cells: cellsText([2, 1, 0]),
        },
      ],
    },
  ],
});

describe('expectedOf', () => {
  it('reads a building plain turn and its cells', () => {
    const expected = expectedOf(FILE, 'post');
    expect(expected.function).toBe('ns:build/post');
    expect([...expected.cells]).toEqual([2, 1, 0]);
    expect(() => expectedOf(FILE, 'tower')).toThrow(/no building tower/);
  });

  it('reads the fixture well', () => {
    const text = readFileSync(
      join(root, 'fixtures', 'sample-buildings', 'expectations.json'),
      'utf8',
    );
    const well = expectedOf(text, WELL);
    expect(well.function).toBe('msm_sample_buildings:build/well');
    expect(well.cells.length).toBe(well.size[0] * well.size[1] * well.size[2]);
  });
});

describe('compareBox', () => {
  const expected = expectedOf(FILE, 'post');

  it('passes the same blocks, air left out of the read box', () => {
    const read = {
      size: [1, 3, 1] as [number, number, number],
      palette: ['minecraft:stone'],
      blocks: Int32Array.from([0, 0, 0, 0]),
    };
    expect(compareBox(expected, read)).toEqual({ checked: 2, differ: [] });
  });

  it('names what differs, skipping the unchecked cell', () => {
    const read = {
      size: [1, 3, 1] as [number, number, number],
      palette: ['minecraft:dirt'],
      blocks: Int32Array.from([0, 0, 0, 0, 0, 1, 0, 0, 0, 2, 0, 0]),
    };
    expect(compareBox(expected, read).differ).toEqual([
      '0,0,0: minecraft:dirt for minecraft:stone',
      '0,1,0: minecraft:dirt for minecraft:air',
    ]);
  });
});

describe('the suite', () => {
  it('builds in all three dimensions on the target with Paper', () => {
    expect(SPOTS.map((spot) => spot.dimension)).toEqual([
      'minecraft:overworld',
      'minecraft:the_nether',
      'minecraft:the_end',
    ]);
    expect(TARGET).toBe('mc-26.3');
  });

  it('walls each box in with a block no lava flows through, one block on every side', () => {
    expect(SHELL).toBe('minecraft:stone');
    expect(shellOf([38, 64, 38], [42, 68, 42])).toEqual([37, 63, 37, 43, 69, 43]);
  });
});
