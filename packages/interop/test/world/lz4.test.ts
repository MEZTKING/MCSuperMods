import { describe, expect, it } from 'vitest';
import {
  decodeLz4Block,
  decodeLz4BlockStream,
  LZ4_CHECKSUM_SEED,
  Lz4FormatError,
  lz4FrameChecksum,
  xxh32,
} from '../../src/world/lz4';
import { decompressChunk, RegionFormatError } from '../../src/world/region';
import { chunkNbt } from './encoder';
import { encodeLz4Block, encodeLz4BlockStream, lz4Frames } from './lz4-encoder';
import { chunkBytes, flat } from './save-builder';

const text = (value: string): Uint8Array => new TextEncoder().encode(value);

/** Bytes that compress (repeats) and bytes that do not (a seeded noise), mixed. */
function mixed(length: number, seed = 1): Uint8Array {
  const out = new Uint8Array(length);
  let state = seed;
  for (let i = 0; i < length; i += 1) {
    state = (Math.imul(state, 1103515245) + 12345) >>> 0;
    out[i] = (i >> 9) % 3 === 0 ? state >>> 24 : (i * 7) & 0x3f;
  }
  return out;
}

describe('XXH32', () => {
  it('gives the published test values', () => {
    expect(xxh32(new Uint8Array(0))).toBe(0x02cc5d05);
    expect(xxh32(text('a'))).toBe(0x550d7456);
    expect(xxh32(text('abc'))).toBe(0x32d153ff);
    expect(xxh32(text('Nobody inspects the spammish repetition'))).toBe(0xe2293b2f);
  });

  it('keeps 28 bits of the seeded hash as a frame checksum', () => {
    const data = mixed(1000);
    expect(lz4FrameChecksum(data)).toBe(xxh32(data, LZ4_CHECKSUM_SEED) & 0x0fffffff);
    expect(lz4FrameChecksum(data)).toBeLessThan(2 ** 28);
  });
});

describe('LZ4 blocks', () => {
  it('decodes literals, matches and overlapping runs', () => {
    for (const data of [
      text('abcabcabcabcabcabcabcabcabcabc and the end of it'),
      new Uint8Array(300).fill(7),
      mixed(5000),
      new Uint8Array(0),
    ]) {
      const block = encodeLz4Block(data);
      expect(decodeLz4Block(block, data.length)).toEqual(data);
    }
    // A run of one byte compresses into a match of offset 1.
    expect(encodeLz4Block(new Uint8Array(300).fill(7)).length).toBeLessThan(20);
  });

  it('refuses a block that points before its start or gives the wrong size', () => {
    // Token: one literal, a match of 4; offset 2 with only one byte written.
    expect(() => decodeLz4Block(Uint8Array.from([0x10, 65, 2, 0]), 5)).toThrow(Lz4FormatError);
    const block = encodeLz4Block(text('hello hello hello hello hello'));
    expect(() => decodeLz4Block(block, 10)).toThrow(/cut short|gave/);
    expect(() => decodeLz4Block(block.subarray(0, block.length - 3), 29)).toThrow(Lz4FormatError);
  });
});

describe('lz4-java block streams', () => {
  it('decodes a chunk in one frame and checks its checksum', () => {
    const nbt = chunkNbt(0, 0, { sections: [{ y: 0, palette: ['minecraft:stone'] }] });
    const stream = encodeLz4BlockStream(nbt);
    const frames = lz4Frames(stream);
    expect(frames.map((frame) => frame.token)).toEqual([0x26, 0x16]);
    expect(frames[1]).toMatchObject({ compressed: 0, plain: 0 });
    expect(decodeLz4BlockStream(stream)).toEqual(nbt);
  });

  it('decodes a chunk over 64 KiB in two data frames', () => {
    const data = mixed(100_000, 9);
    const stream = encodeLz4BlockStream(data);
    const frames = lz4Frames(stream);
    expect(frames.map((frame) => frame.plain)).toEqual([65_536, 100_000 - 65_536, 0]);
    expect(decodeLz4BlockStream(stream)).toEqual(data);
    // A whole chunk with its light arrays, as the game saves it, is over 64 KiB too.
    const chunk = chunkBytes(0, 0, flat(63));
    expect(chunk.length).toBeGreaterThan(65_536);
    expect(lz4Frames(encodeLz4BlockStream(chunk)).length).toBe(3);
    expect(decodeLz4BlockStream(encodeLz4BlockStream(chunk))).toEqual(chunk);
  });

  it('decodes raw frames and a stream without its end frame', () => {
    const data = mixed(3000, 4);
    const raw = encodeLz4BlockStream(data, { raw: true });
    expect(lz4Frames(raw)[0]?.token).toBe(0x16);
    expect(decodeLz4BlockStream(raw)).toEqual(data);
    expect(decodeLz4BlockStream(encodeLz4BlockStream(data, { noEnd: true }))).toEqual(data);
    // Bytes after the end frame are not read.
    const trailing = new Uint8Array(raw.length + 3);
    trailing.set(raw);
    expect(decodeLz4BlockStream(trailing)).toEqual(data);
  });

  it('refuses a wrong checksum with a plain message', () => {
    const stream = encodeLz4BlockStream(mixed(2000, 2));
    stream[17] = ((stream[17] as number) ^ 1) & 0xff;
    expect(() => decodeLz4BlockStream(stream)).toThrow(
      'LZ4 frame 1 fails its checksum, so the chunk is damaged.',
    );
    // Damage inside the second frame's body is caught by its own checksum.
    const two = encodeLz4BlockStream(mixed(70_000, 3), { raw: true });
    two[21 + 65_536 + 21 + 10] = ((two[21 + 65_536 + 21 + 10] as number) ^ 0xff) & 0xff;
    expect(() => decodeLz4BlockStream(two)).toThrow(/LZ4 frame 2 fails its checksum/);
  });

  it('refuses streams that are not LZ4Block frames or are cut short', () => {
    expect(() => decodeLz4BlockStream(text('not an lz4 stream at all, really'))).toThrow(
      /does not start with LZ4Block/,
    );
    const stream = encodeLz4BlockStream(mixed(2000, 5));
    expect(() => decodeLz4BlockStream(stream.subarray(0, 30))).toThrow(/cut short/);
    expect(() => decodeLz4BlockStream(stream.subarray(0, 15))).toThrow(/cut short/);
    const method = stream.slice();
    method[8] = 0x36;
    expect(() => decodeLz4BlockStream(method)).toThrow(/method MSM does not know/);
    const tooBig = stream.slice();
    // A 1 KiB block size (token 0x20) cannot hold 2,000 bytes.
    tooBig[8] = 0x20;
    expect(() => decodeLz4BlockStream(tooBig)).toThrow(/do not fit its block/);
  });

  it('is what decompressChunk reads for type 4, and its refusal is a region error', () => {
    const nbt = chunkBytes(2, 3, flat(10));
    expect(decompressChunk(4, encodeLz4BlockStream(nbt))).toEqual(nbt);
    const bad = encodeLz4BlockStream(nbt);
    bad[18] = ((bad[18] as number) ^ 1) & 0xff;
    expect(() => decompressChunk(4, bad)).toThrow(RegionFormatError);
    expect(() => decompressChunk(4, bad)).toThrow(
      'An LZ4 chunk does not decompress: LZ4 frame 1 fails its checksum, so the chunk is damaged.',
    );
  });
});
