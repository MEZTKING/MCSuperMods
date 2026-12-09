import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { compound, list, longArray, string } from '../measure-building-facts/nbt.ts';
import {
  belowFloors,
  chunkRate,
  type Exhibits,
  exhibitItems,
  type Floors,
  fixtureDir,
  formatRate,
  gridPlace,
  itemText,
  javaSectionIndices,
  keptShare,
  mapPicture,
  parseArgs,
  type Rates,
  REFUSED,
  ROUTES,
  readVarint,
  sameCountRate,
  sortedRates,
  stackKey,
  varint,
} from './world-converter-parity-check.ts';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const FIXTURE = fixtureDir(ROOT);
const read = <T>(name: string): T => JSON.parse(readFileSync(join(FIXTURE, name), 'utf8')) as T;

describe('parseArgs', () => {
  it('runs every route by default with the JDK of JAVA_HOME', () => {
    const options = parseArgs([], { JAVA_HOME: '/jdk' });
    if (typeof options === 'string') throw new Error(options);
    expect(options.only).toEqual([...ROUTES]);
    expect(options.everyState).toBe(true);
    expect(options.java.replaceAll('\\', '/')).toBe('/jdk/bin/java');
    expect(options.converterJava).toBeUndefined();
  });

  it('takes the routes, the converter and its own java', () => {
    const options = parseArgs(
      [
        '--only',
        'bedrock,foreign',
        '--skip-every-state',
        '--chunker',
        'chunker.jar',
        '--converter-java',
        '/jdk17/bin/java',
        '--write',
      ],
      {},
    );
    if (typeof options === 'string') throw new Error(options);
    expect(options.only).toEqual(['bedrock', 'foreign']);
    expect(options.everyState).toBe(false);
    expect(options.chunker?.endsWith('chunker.jar')).toBe(true);
    expect(options.converterJava).toBe('/jdk17/bin/java');
    expect(options.write).toBe(true);
    expect(options.java).toBe('java');
  });

  it('refuses an unknown route, a missing value and an unknown flag', () => {
    expect(parseArgs(['--only', 'sideways'], {})).toBe('no route sideways');
    expect(parseArgs(['--work'], {})).toBe('--work needs a value');
    expect(parseArgs(['--fast'], {})).toBe('unknown option --fast');
  });
});

describe('the floors', () => {
  const floors: Floors = {
    route: { share: { value: 0.9 }, count: { rule: 'exactly', value: 15 } },
  };

  it('pass a rate at or above its floor and an exact count', () => {
    const rates: Rates = { route: { share: { value: 0.9 }, count: { value: 15 } } };
    expect(belowFloors(rates, floors)).toEqual([]);
  });

  it('fail a drop, a different count and a rate not measured', () => {
    expect(
      belowFloors({ route: { share: { value: 0.89 }, count: { value: 16 } } }, floors),
    ).toEqual(['route: share is 89.00 %, below 90.00 %', 'route: count is 16, not exactly 15']);
    expect(belowFloors({ route: { count: { value: 15 } } }, floors)).toEqual([
      'route: share was not measured',
    ]);
  });

  it('hold a count of things that differ at most at its floor', () => {
    const most: Floors = { route: { differ: { rule: 'at-most', value: 4 } } };
    expect(belowFloors({ route: { differ: { value: 4 } } }, most)).toEqual([]);
    expect(belowFloors({ route: { differ: { value: 5 } } }, most)).toEqual([
      'route: differ is 5, above 4',
    ]);
  });

  it('leave out a route that was not run', () => {
    expect(belowFloors({}, floors)).toEqual([]);
  });

  it('are met by the rates measured last, and each names a rate the check measures', () => {
    const measured = read<Rates>('measured.json');
    const committed = read<Floors>('floors.json');
    expect(belowFloors(measured, committed)).toEqual([]);
    expect(Object.keys(committed).sort()).toEqual(Object.keys(measured).sort());
  });

  it('formats a share as a percentage and a count as itself', () => {
    expect(formatRate(0.97654)).toBe('97.65 %');
    expect(formatRate(1136)).toBe('1136');
  });

  it('writes the rates rounded and sorted, without their notes', () => {
    expect(
      sortedRates({ b: { y: { value: 1 / 3, of: '1 of 3', note: 'x' } }, a: { z: { value: 2 } } }),
    ).toEqual({ a: { z: { value: 2 } }, b: { y: { value: 0.333333, of: '1 of 3' } } });
    expect(Object.keys(sortedRates({ b: {}, a: {} }))).toEqual(['a', 'b']);
  });
});

describe('the counts compared', () => {
  const counts = (chunks: number[], blocks: Record<string, number>) => ({
    edition: 'java' as const,
    sampled: false,
    players: 1,
    maps: 1,
    dimensions: chunks.map((n, i) => ({
      dimension: ['minecraft:overworld', 'minecraft:the_nether'][i] as string,
      chunks: n,
      blocks,
      biomes: {},
      blockEntities: {},
      entities: {},
    })),
  });

  it('carries the chunks of every dimension the source has', () => {
    // biome-ignore lint/suspicious/noExplicitAny: the shape the rate reads, not a whole count
    const rate = chunkRate(counts([10, 4], {}) as any, counts([10, 3], {}) as any);
    expect(rate.value).toBeCloseTo(13 / 14);
    expect(rate.of).toBe('13 of 14 finished chunks');
  });

  it('names the names whose count changed, beside those left out', () => {
    const rate = sameCountRate(
      { 'minecraft:stone': 5, 'minecraft:air': 9, 'minecraft:cave_air': 1 },
      { 'minecraft:stone': 5, 'minecraft:air': 10 },
      ['minecraft:cave_air'],
    );
    expect(rate.value).toBe(0.5);
    expect(rate.differ).toEqual(['minecraft:air 9 -> 10']);
  });

  it('keeps a share of things by count, never more than the source had', () => {
    expect(keptShare({ a: 2, b: 2 }, { a: 5, b: 1 })).toEqual({ value: 0.75, of: '3 of 4' });
  });
});

describe('the exhibits', () => {
  const exhibits = read<Exhibits>('exhibits.json');

  it('resolve every named item and every chest list', () => {
    for (const exhibit of exhibits.blockEntities) {
      for (const item of exhibitItems(exhibits, exhibit)) expect(item.startsWith('@')).toBe(false);
    }
    for (const item of Object.values(exhibits.inventory)) {
      expect(itemText(exhibits, item).startsWith('@')).toBe(false);
    }
    expect(() => itemText(exhibits, '@nothing')).toThrow('names no item @nothing');
  });

  it('stand on the platform and never on the comparator, the wall or the newer blocks', () => {
    const places = exhibits.blockEntities.map((_, i) => gridPlace(exhibits, i));
    expect(new Set(places.map((p) => p.join(' '))).size).toBe(places.length);
    for (const [x, , z] of places) {
      expect(x).toBeLessThan(64);
      expect(z).toBeLessThan(58);
    }
    expect(exhibits.comparator.at[2]).toBeGreaterThan(64);
    expect(exhibits.newerBlocks.z).toBeGreaterThan(exhibits.comparator.at[2] + 1);
  });

  it('leave out only the entity kinds a command cannot summon', () => {
    expect(exhibits.entities.skip).toEqual(
      expect.arrayContaining(['player', 'painting', 'item_frame']),
    );
  });
});

describe('the server and the player', () => {
  it('writes and reads varints of every length', () => {
    for (const n of [0, 1, 127, 128, 25565, 2097151, 2147483647, -1]) {
      const bytes = varint(n);
      expect(readVarint(bytes, 0)).toEqual({ value: n, next: bytes.length });
    }
    expect(readVarint(Uint8Array.from([0x80]), 0)).toBeNull();
  });

  it('tells a refused command from an answer', () => {
    expect(REFUSED.test('Unknown or incomplete command, see below for error')).toBe(true);
    expect(REFUSED.test('No entity was found')).toBe(true);
    expect(REFUSED.test('Changed the block at 2, 201, 2')).toBe(false);
    expect(REFUSED.test('Summoned new Pig')).toBe(false);
  });
});

describe('the worlds read', () => {
  it("reads a section's indices in y, z, x order with 4 bits at the least", () => {
    // Two names, so four bits an index: sixteen in each long.
    const longs = new BigInt64Array(256);
    longs[0] = 1n << 4n; // index 1 is the second name
    longs[255] = BigInt.asIntN(64, 1n << 60n); // index 4095
    const section = compound({
      block_states: compound({
        palette: list([string('minecraft:air'), string('minecraft:stone')]),
        data: longArray(longs),
      }),
    });
    const { names, indices } = javaSectionIndices(section);
    expect(names).toEqual(['minecraft:air', 'minecraft:stone']);
    expect(indices[1]).toBe(1);
    expect(indices[4095]).toBe(1);
    expect(indices.reduce((sum, i) => sum + i, 0)).toBe(2);
  });

  it("counts a map's colours and keys a stack by slot, id and count", () => {
    expect(mapPicture(Uint8Array.from([0, 4, 4, 9]))).toEqual({ set: 3, sum: 17, distinct: 3 });
    expect(stackKey(0, 'minecraft:map', 1)).toBe('0 minecraft:map 1');
  });
});
