import { readFileSync } from 'node:fs';
import { gzipSync, zlibSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import {
  type CopiedBlocks,
  formatOfBuildingFile,
  MAX_UNPACKED_BYTES,
  readBuildingFile,
  readLitematic,
  readSchem,
  readStructureNbt,
  writeLitematic,
  writeSchem,
} from '../../src/formats/index';
import { writeNbt } from '../../src/nbt/binary';
import { bytes, compound, file, hut, int, short, text } from './support/build';
import { plain } from './support/compare';

const sample = (name: string) => new Uint8Array(readFileSync(new URL(name, import.meta.url)));
const codes = (result: { problems: { code: string }[] }) => result.problems.map((p) => p.code);

const legacy = writeNbt(
  compound({
    Width: short(1),
    Height: short(1),
    Length: short(1),
    Materials: text('Alpha'),
    Blocks: bytes([1]),
    Data: bytes([0]),
  }),
  'gzip',
  'Schematic',
);
const FACTS = { table: { '1:0': 'minecraft:stone' }, blockEntityCases: [], blockEntityIds: {} };

describe('readBuildingFile', () => {
  it('tells the format from the contents, whatever the file is called', () => {
    const litematic = writeLitematic(hut(5023), { dataVersion: 5023 }).bytes as Uint8Array;
    const cases: [Uint8Array, string, number | undefined][] = [
      [sample('cottage.nbt'), 'nbt', undefined],
      [sample('cottage.schem'), 'schem', 3],
      [litematic, 'litematic', 7],
      [legacy, 'schematic', undefined],
    ];
    for (const [bytes, format, version] of cases) {
      const result = readBuildingFile(bytes, { legacyBlocks: FACTS });
      expect(result.format).toBe(format);
      expect(result.version).toBe(version);
      expect(result.blocks).toBeDefined();
    }
    expect(plain(readBuildingFile(litematic).blocks as CopiedBlocks)).toEqual(
      plain(readLitematic(litematic).blocks as CopiedBlocks),
    );
    expect(plain(readBuildingFile(sample('cottage.schem')).blocks as CopiedBlocks)).toEqual(
      plain(readSchem(sample('cottage.schem')).blocks as CopiedBlocks),
    );
    expect(plain(readBuildingFile(sample('cottage.nbt')).blocks as CopiedBlocks)).toEqual(
      plain(readStructureNbt(sample('cottage.nbt')).blocks as CopiedBlocks),
    );
    expect(formatOfBuildingFile(file(compound({ a: int(1) }), false))).toBeUndefined();
  });

  it('asks for the legacy facts, and refuses what is no building file', () => {
    const without = readBuildingFile(legacy);
    expect(without.format).toBe('schematic');
    expect(without.blocks).toBeUndefined();
    expect(codes(without)).toEqual(['structures.format-needs-legacy-facts']);
    expect(codes(readBuildingFile(file(compound({ a: int(1) }))))).toEqual([
      'structures.format-wrong-kind',
    ]);
  });
});

describe('every reader', () => {
  const readers = {
    readLitematic,
    readSchem,
    readStructureNbt,
    readBuildingFile,
  };
  const failing = (file: Uint8Array) => {
    for (const [name, read] of Object.entries(readers)) {
      const result = read(file);
      expect(result.blocks, name).toBeUndefined();
      expect(result.problems, name).toHaveLength(1);
      expect(result.problems[0]?.severity, name).toBe('error');
      expect(result.problems[0]?.code, name).toMatch(/^structures\.format-/);
    }
  };

  it('answers with a problem for bytes that are no file of its kind', () => {
    failing(new Uint8Array(0));
    failing(Uint8Array.of(10));
    failing(Uint8Array.of(10, 0, 0));
    failing(Uint8Array.of(10, 0, 0, 0));
    failing(Uint8Array.of(3, 0, 0, 0, 0, 0, 1));
    failing(new TextEncoder().encode('{"not": "nbt at all, only some text of a fair length"}'));
    failing(new Uint8Array(4096).fill(0xff));
    failing(new Uint8Array(4096).fill(10));
    // Compounds nested deeper than any file of the game's.
    const deep = new Uint8Array(3 + 3000 * 4);
    deep[0] = 10;
    for (let at = 3; at < deep.length; at += 4) deep.set([10, 0, 1, 97], at);
    failing(deep);
    // A list that claims more items than the file has bytes.
    failing(Uint8Array.of(10, 0, 0, 9, 0, 1, 97, 10, 0x7f, 0xff, 0xff, 0xff, 0, 0));
    // A byte array that claims to run past the end, and one of a negative length.
    failing(Uint8Array.of(10, 0, 0, 7, 0, 1, 97, 0x7f, 0xff, 0xff, 0xff, 1, 2, 0));
    failing(Uint8Array.of(10, 0, 0, 7, 0, 1, 97, 0xff, 0xff, 0xff, 0xff, 0));
  });

  it('answers with a problem for a damaged or lying gzip file', () => {
    const good = sample('cottage.schem');
    failing(good.subarray(0, good.length - 40));
    const flipped = good.slice();
    for (let at = 40; at < 60; at += 1) flipped[at] = (flipped[at] as number) ^ 0x5a;
    failing(flipped);
    // A trailer that claims more than is ever read: refused before any memory is taken.
    const huge = good.slice();
    new DataView(huge.buffer).setUint32(huge.length - 4, MAX_UNPACKED_BYTES + 1, true);
    const started = performance.now();
    failing(huge);
    expect(performance.now() - started).toBeLessThan(500);
    // A trailer that claims less than the file unpacks to.
    const big = gzipSync(new Uint8Array(8 * 1024 * 1024), { mtime: 0 });
    new DataView(big.buffer).setUint32(big.length - 4, 16, true);
    failing(big);
  });

  it('reads a zlib file as it reads a gzip one', () => {
    const root = sample('cottage.schem');
    const unpacked = writeSchem(readSchem(root).blocks as CopiedBlocks, {
      dataVersion: 5023,
      gzip: (data) => data,
    }).bytes as Uint8Array;
    expect(unpacked[0]).toBe(10);
    const expected = plain(readSchem(root).blocks as CopiedBlocks);
    expect(plain(readSchem(unpacked).blocks as CopiedBlocks)).toEqual(expected);
    expect(plain(readSchem(zlibSync(unpacked)).blocks as CopiedBlocks)).toEqual(expected);
    // The caller's own unpacker is used when given.
    let calls = 0;
    const result = readSchem(root, {
      gunzip: (data) => {
        calls += 1;
        expect(data).toBe(root);
        return unpacked;
      },
    });
    expect(calls).toBe(1);
    expect(plain(result.blocks as CopiedBlocks)).toEqual(expected);
    failing(zlibSync(unpacked).subarray(0, 200));
  });

  it('never throws on any cut or scribble of a good file', () => {
    const files = [
      writeLitematic(hut(5023), { dataVersion: 5023, gzip: (data) => data }).bytes as Uint8Array,
      writeSchem(hut(5023), { dataVersion: 5023, gzip: (data) => data }).bytes as Uint8Array,
      writeNbt(
        compound({
          Width: short(2),
          Height: short(1),
          Length: short(1),
          Materials: text('Alpha'),
          Blocks: bytes([1, 1]),
          Data: bytes([0, 0]),
        }),
        'none',
        'Schematic',
      ),
    ];
    let seed = 99;
    const next = (n: number) => {
      seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
      return (seed >>> 7) % n;
    };
    let read = 0;
    for (const good of files) {
      for (let cut = 0; cut < good.length; cut += 1) {
        const result = readBuildingFile(good.subarray(0, cut), { legacyBlocks: FACTS });
        expect(result.blocks === undefined ? result.problems.length : 1).toBe(1);
      }
      for (let round = 0; round < 3000; round += 1) {
        const scribbled = good.slice();
        for (let i = 0; i <= round % 3; i += 1) scribbled[next(scribbled.length)] = next(256);
        const result = readBuildingFile(scribbled, { legacyBlocks: FACTS, maxVolume: 100_000 });
        if (result.blocks === undefined) {
          expect(result.problems).toHaveLength(1);
          expect(result.problems[0]?.code).toMatch(/^structures\.format-/);
        } else {
          read += 1;
        }
      }
    }
    // Most scribbles leave a file that still reads.
    expect(read).toBeGreaterThan(1000);
  });
});
