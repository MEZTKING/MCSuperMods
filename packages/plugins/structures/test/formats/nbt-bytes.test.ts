import { describe, expect, it } from 'vitest';
import {
  type CopiedBlocks,
  readLitematic,
  readSchem,
  writeLitematic,
  writeSchem,
} from '../../src/formats/index';
import {
  byName,
  decodeString,
  encodeString,
  NbtBytesError,
  NbtCursor,
  NbtWriter,
  numberOf,
  rootEntries,
  rootOf,
  stringOf,
  TAG,
} from '../../src/formats/nbt-bytes';
import { parseSnbt, printSnbt, readNbt, writeNbt } from '../../src/nbt/binary';
import { hut, unpacked } from './support/build';
import { snbt } from './support/compare';

describe('the byte walker', () => {
  it('reads and writes strings as Java does', () => {
    const cases: [string, number[]][] = [
      ['plain', [112, 108, 97, 105, 110]],
      // NUL takes two bytes; a character outside the first plane takes six, as a surrogate pair.
      ['a\u0000b', [97, 0xc0, 0x80, 98]],
      ['é€', [0xc3, 0xa9, 0xe2, 0x82, 0xac]],
      ['\u{1f600}', [0xed, 0xa0, 0xbd, 0xed, 0xb8, 0x80]],
    ];
    for (const [text, bytes] of cases) {
      expect(Array.from(encodeString(text))).toEqual(bytes);
      expect(decodeString(Uint8Array.from(bytes), 0, bytes.length)).toBe(text);
    }
    // Plain UTF-8 of four bytes, which other tools write, reads too.
    const plain = new TextEncoder().encode('x\u{1f600}y');
    expect(decodeString(plain, 0, plain.length)).toBe('x\u{1f600}y');
    const long = 'ab'.repeat(10_000);
    expect(decodeString(encodeString(long), 0, long.length)).toBe(long);
    const wide = 'é'.repeat(9000);
    expect(decodeString(encodeString(wide), 0, 18_000)).toBe(wide);
  });

  it('finds every entry of a compound without decoding it, by where it lies', () => {
    const source =
      '{a:1b,b:2s,c:3,d:4L,e:5.5f,f:6.25d,g:"text",h:[B;1b,2b],i:[I;1,2,3],j:[L;1L,2L],' +
      'k:[1,2],l:[[1],[2,3]],m:{n:{o:[{p:1},{q:"r"}]}},s:[],t:[{},{}],u:[[B;1b],[B;]],v:["x","y"]}';
    const bytes = writeNbt(parseSnbt(source), 'none');
    const entries = rootEntries(bytes);
    expect(entries.map((entry) => entry.name).join('')).toBe('abcdefghijklmstuv');
    // The entries lie end to end and fill the file between its head and its end tag.
    let at = 3;
    for (const entry of entries) {
      expect(entry.start).toBe(at);
      at = entry.end;
    }
    expect(at).toBe(bytes.length - 1);
    // Copied entry by entry, the compound is the same compound.
    const copy = rootOf(entries.map((entry) => bytes.subarray(entry.start, entry.end)));
    expect(Buffer.from(copy).equals(Buffer.from(bytes))).toBe(true);
    const fields = byName(entries);
    expect(numberOf(bytes, fields.get('d'), -1)).toBe(4);
    expect(numberOf(bytes, fields.get('f'), -1)).toBe(6.25);
    expect(numberOf(bytes, fields.get('g'), -1)).toBe(-1);
    expect(stringOf(bytes, fields.get('g'))).toBe('text');
    expect(stringOf(bytes, fields.get('a'))).toBeUndefined();
  });

  it('writes what deepslate reads, growing as it goes', () => {
    // Four bytes of room: every write below has to make more.
    const writer = new NbtWriter(4);
    writer.compound('');
    writer.int('i', -7).short('s', -2).long('l', -1765238400000).string('t', 'é');
    writer.ints('ints', [1, -2]).doubles('ds', [0.5, -1]);
    writer.list('none', TAG.Compound, 0);
    writer.list('some', TAG.Compound, 1).int('x', 1).end();
    writer.compound('c').end().end();
    expect(printSnbt(readNbt(writer.finish().slice()).root)).toBe(
      '{i:-7,s:-2s,l:-1765238400000L,t:"é",ints:[I;1,-2],ds:[0.5d,-1.0d],none:[],some:[{x:1}],c:{}}',
    );
  });

  it('stops with its own error on data that ends early or nests without end', () => {
    expect(() => new NbtCursor(Uint8Array.of(10, 0, 0, 3, 0, 1, 97, 0)).root()).not.toThrow();
    expect(() => rootEntries(Uint8Array.of(10, 0, 0, 3, 0, 1, 97, 0))).toThrow(NbtBytesError);
    expect(() => rootEntries(Uint8Array.of(1, 0, 0, 0))).toThrow(NbtBytesError);
    expect(() => rootEntries(Uint8Array.of(10, 0, 0, 99, 0, 0, 0))).toThrow(NbtBytesError);
    const deep = new Uint8Array(3 + 600 * 4);
    deep[0] = 10;
    for (let at = 3; at < deep.length; at += 4) deep.set([10, 0, 1, 97], at);
    expect(() => rootEntries(deep)).toThrow(NbtBytesError);
  });
});

describe('what a block entity or entity holds', () => {
  it('comes through every format byte for byte, whatever its text', () => {
    const source: CopiedBlocks = hut(5023);
    const sign =
      '{front_text:{messages:["\u{1f600} é\u0000","","",""]},weird:[L;-1L,9007199254740993L],' +
      'deep:{list:[[1.5f],[2.5f,3.5f]]},id:"minecraft:sign"}';
    source.blockEntities = [{ pos: [1, 1, 0], nbt: unpacked(sign) }];
    for (const [write, read] of [
      [writeSchem, readSchem],
      [writeLitematic, readLitematic],
    ] as const) {
      const bytes = write(source, { dataVersion: 5023 }).bytes as Uint8Array;
      const back = read(bytes).blocks as CopiedBlocks;
      expect(snbt(back.blockEntities[0]?.nbt as Uint8Array)).toBe(printSnbt(parseSnbt(sign)));
      expect(
        Buffer.from(back.blockEntities[0]?.nbt as Uint8Array).equals(Buffer.from(unpacked(sign))),
      ).toBe(true);
    }
  });
});
