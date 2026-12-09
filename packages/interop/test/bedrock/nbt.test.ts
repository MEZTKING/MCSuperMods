import { describe, expect, it } from 'vitest';
import { BedrockReadError } from '../../src/bedrock/errors';
import {
  BEDROCK_NBT_MAX_DEPTH,
  type BedrockNbt,
  type BedrockNbtCompound,
  bedrockNbt,
  nbtLong,
  nbtNumber,
  nbtPlain,
  nbtString,
  readNbt,
  readNbtSequence,
  writeNbt,
} from '../../src/bedrock/nbt';

const n = bedrockNbt;

function everyType(): BedrockNbtCompound {
  return n.compound({
    byte: n.byte(-5),
    short: n.short(-12345),
    int: n.int(-2000000000),
    long: n.long(-9223372036854775808n),
    big: n.long(9007199254740993n),
    float: n.float(1.5),
    double: n.double(Math.PI),
    bytes: n.byteArray(Int8Array.of(-128, 0, 127)),
    text: n.string('Grüße, 世界'),
    list: n.list(3, [n.int(1), n.int(2), n.int(3)]),
    empty: n.list(0, []),
    compounds: n.list(10, [n.compound({ a: n.byte(1) }), n.compound({})]),
    lists: n.list(9, [n.list(8, [n.string('x')]), n.list(1, [])]),
    ints: n.intArray(Int32Array.of(-1, 0, 2147483647)),
    longs: n.longArray(BigInt64Array.of(-1n, 1n << 40n)),
    nested: n.compound({ deeper: n.compound({ deepest: n.string('') }) }),
  });
}

function code(work: () => unknown): string {
  try {
    work();
  } catch (thrown) {
    if (thrown instanceof BedrockReadError) return thrown.code;
    throw thrown;
  }
  return 'no error';
}

describe('bedrock/nbt', () => {
  it('reads little-endian bytes written by hand', () => {
    // A compound named "hi" with the int "a" = 258 and the long "b" = -2.
    const bytes = Uint8Array.of(
      ...[10, 2, 0, 0x68, 0x69],
      ...[3, 1, 0, 0x61, 2, 1, 0, 0],
      ...[4, 1, 0, 0x62, 0xfe, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff],
      0,
    );
    const read = readNbt(bytes);
    expect(read.name).toBe('hi');
    expect(read.end).toBe(bytes.length);
    expect(read.root.v.a).toEqual({ t: 3, v: 258 });
    expect(read.root.v.b).toEqual({ t: 4, v: -2n });
    expect(writeNbt(read.root, 'hi')).toEqual(bytes);
  });

  it('writes what it read, byte for byte, with every tag type', () => {
    const bytes = writeNbt(everyType(), 'root');
    const read = readNbt(bytes);
    expect(read.name).toBe('root');
    expect(read.root).toEqual(everyType());
    expect(writeNbt(read.root, read.name)).toEqual(bytes);
  });

  it('keeps longs whole as bigint', () => {
    const read = readNbt(writeNbt(everyType())).root;
    expect(nbtLong(read, 'long')).toBe(-9223372036854775808n);
    expect(nbtLong(read, 'big')).toBe(9007199254740993n);
    expect(nbtLong(read, 'int')).toBe(-2000000000n);
    expect(nbtLong(read, 'text')).toBeUndefined();
    expect(nbtNumber(read, 'long')).toBeUndefined();
    expect(nbtNumber(read, 'short')).toBe(-12345);
    expect(nbtString(read, 'text')).toBe('Grüße, 世界');
    expect(nbtString(read, 'missing')).toBeUndefined();
  });

  it('gives plain values for counting', () => {
    const plain = nbtPlain(readNbt(writeNbt(everyType())).root) as Record<string, unknown>;
    expect(plain.list).toEqual([1, 2, 3]);
    expect(plain.bytes).toEqual([-128, 0, 127]);
    expect(plain.longs).toEqual([-1n, 1n << 40n]);
    expect(plain.nested).toEqual({ deeper: { deepest: '' } });
  });

  it('starts at an offset and says where it stopped', () => {
    const a = writeNbt(n.compound({ id: n.string('Chest') }));
    const b = writeNbt(n.compound({ id: n.string('Sign'), x: n.int(4) }));
    const both = new Uint8Array(3 + a.length + b.length);
    both.set(a, 3);
    both.set(b, 3 + a.length);
    const first = readNbt(both, 3);
    expect(first.end).toBe(3 + a.length);
    const second = readNbt(both, first.end);
    expect(second.end).toBe(both.length);
    expect(nbtString(second.root, 'id')).toBe('Sign');
    expect(readNbtSequence(both, 3).map((entry) => nbtString(entry, 'id'))).toEqual([
      'Chest',
      'Sign',
    ]);
    expect(readNbtSequence(new Uint8Array(0))).toEqual([]);
  });

  it('reads a view into a larger buffer', () => {
    const bytes = writeNbt(everyType());
    const padded = new Uint8Array(bytes.length + 20);
    padded.set(bytes, 7);
    expect(readNbt(padded.subarray(7, 7 + bytes.length)).root).toEqual(everyType());
  });

  it('refuses bytes cut short at any length, and never with another error', () => {
    const bytes = writeNbt(everyType(), 'root');
    for (let length = 0; length < bytes.length; length += 1) {
      expect(code(() => readNbt(bytes.subarray(0, length)))).toBe('bad-nbt');
    }
  });

  it('refuses what is not a compound, an unknown tag type and a negative length', () => {
    expect(code(() => readNbt(Uint8Array.of(3, 0, 0, 1, 0, 0, 0)))).toBe('bad-nbt');
    expect(code(() => readNbt(Uint8Array.of(10, 0, 0, 13, 1, 0, 0x61, 0)))).toBe('bad-nbt');
    // An int array of length -1.
    expect(
      code(() => readNbt(Uint8Array.of(10, 0, 0, 11, 1, 0, 0x61, 0xff, 0xff, 0xff, 0xff, 0))),
    ).toBe('bad-nbt');
    // A list that claims a thousand million items in a dozen bytes.
    expect(
      code(() => readNbt(Uint8Array.of(10, 0, 0, 9, 1, 0, 0x61, 1, 0, 0xca, 0x9a, 0x3b, 0))),
    ).toBe('bad-nbt');
  });

  it('reads an end-typed list as empty whatever its count says', () => {
    const read = readNbt(Uint8Array.of(10, 0, 0, 9, 1, 0, 0x61, 0, 5, 0, 0, 0, 0));
    expect(read.root.v.a).toEqual({ t: 9, of: 0, v: [] });
  });

  it('stops at its depth limit instead of running out of stack', () => {
    const nest = (depth: number): BedrockNbtCompound => {
      let value: BedrockNbtCompound = n.compound({});
      for (let i = 0; i < depth; i += 1) value = n.compound({ c: value });
      return value;
    };
    expect(readNbt(writeNbt(nest(100))).end).toBeGreaterThan(0);
    expect(code(() => readNbt(writeNbt(nest(BEDROCK_NBT_MAX_DEPTH + 1))))).toBe('bad-nbt');
    expect(code(() => readNbt(writeNbt(nest(5)), 0, { maxDepth: 4 }))).toBe('bad-nbt');
    expect(readNbt(writeNbt(nest(3)), 0, { maxDepth: 4 }).end).toBeGreaterThan(0);
    // Lists nest too: 100,000 opening lists and nothing else.
    const lists = new Uint8Array(7 + 100_000 * 5);
    lists.set([10, 0, 0, 9, 1, 0, 0x61]);
    for (let i = 0; i < 100_000; i += 1) lists.set([9, 1, 0, 0, 0], 7 + i * 5);
    expect(code(() => readNbt(lists))).toBe('bad-nbt');
  });

  it('refuses to write a list of mixed items or a string too long for its length', () => {
    const mixed: BedrockNbt = { t: 9, of: 3, v: [n.int(1), n.string('two')] };
    expect(code(() => writeNbt(n.compound({ mixed })))).toBe('bad-nbt');
    expect(code(() => writeNbt(n.compound({ long: n.string('x'.repeat(70_000)) })))).toBe(
      'bad-nbt',
    );
  });
});
