import { describe, expect, it } from 'vitest';
import {
  CHUNK_HEADER_BYTES,
  ChunkError,
  chunksOf,
  compareHello,
  decodeChunk,
  encodeChunk,
  type HelloMessage,
  rateGate,
  TOGETHER_LIMITS,
  TOGETHER_PROTOCOL_VERSION,
} from '../../src/together/index';

const hello = (extra: Partial<HelloMessage> = {}): HelloMessage => ({
  type: 'hello',
  protocol: TOGETHER_PROTOCOL_VERSION,
  app: '9.9.0',
  name: 'Ann',
  targets: ['mc-99.0', 'mc-98.0'],
  plugins: [
    { id: 'msm.blocks-items', version: '1.56.0' },
    { id: 'ruby.tools', version: '2.0.0' },
  ],
  ...extra,
});

describe('the hello (ADR 0162 D4, D-k)', () => {
  it('lets a guest of the same version join, with a missing plugin read-only', () => {
    expect(compareHello(hello(), hello({ targets: ['mc-98.0', 'mc-99.0', 'mc-97.0'] }))).toEqual({
      ok: true,
      missingPlugins: [],
    });
    expect(
      compareHello(hello(), hello({ plugins: [{ id: 'msm.blocks-items', version: '1.56.0' }] })),
    ).toEqual({
      ok: true,
      missingPlugins: ['ruby.tools'],
    });
  });

  it('stops the join on any other difference, with what the words need', () => {
    expect(compareHello(hello(), hello({ app: '9.8.0' }))).toEqual({
      ok: false,
      reason: 'app',
      host: '9.9.0',
      guest: '9.8.0',
    });
    expect(compareHello(hello(), hello({ protocol: 2 }))).toEqual({
      ok: false,
      reason: 'protocol',
      host: 1,
      guest: 2,
    });
    expect(compareHello(hello(), hello({ targets: ['mc-99.0'] }))).toEqual({
      ok: false,
      reason: 'targets',
      missing: ['mc-98.0'],
    });
    expect(
      compareHello(
        hello(),
        hello({
          plugins: [
            { id: 'msm.blocks-items', version: '1.55.0' },
            { id: 'ruby.tools', version: '2.0.0' },
          ],
        }),
      ),
    ).toEqual({
      ok: false,
      reason: 'plugin-version',
      plugins: [{ id: 'msm.blocks-items', host: '1.56.0', guest: '1.55.0' }],
    });
  });
});

describe("a file's bytes in chunks", () => {
  const sha256 = '0f'.repeat(32);

  it('splits a file into chunks that fit a frame and reads them back', () => {
    const bytes = Uint8Array.from(
      { length: TOGETHER_LIMITS.chunkBytes * 2 + 5 },
      (_, index) => index % 251,
    );
    const chunks = chunksOf(sha256, bytes);
    expect(chunks.map((chunk) => [chunk.offset, chunk.bytes.length])).toEqual([
      [0, TOGETHER_LIMITS.chunkBytes],
      [TOGETHER_LIMITS.chunkBytes, TOGETHER_LIMITS.chunkBytes],
      [TOGETHER_LIMITS.chunkBytes * 2, 5],
    ]);
    const joined = new Uint8Array(bytes.length);
    for (const chunk of chunks) {
      const frame = encodeChunk(chunk);
      expect(frame.length).toBeLessThanOrEqual(TOGETHER_LIMITS.frameBytes);
      const read = decodeChunk(frame);
      expect([read.sha256, read.size]).toEqual([sha256, bytes.length]);
      joined.set(read.bytes, read.offset);
    }
    expect(joined).toEqual(bytes);
    expect(
      chunksOf(sha256, new Uint8Array(0)).map((chunk) => decodeChunk(encodeChunk(chunk)).size),
    ).toEqual([0]);
  });

  it('refuses a frame that is not a chunk within the limits', () => {
    const good = encodeChunk({ sha256, offset: 0, size: 3, bytes: Uint8Array.of(1, 2, 3) });
    expect(good.length).toBe(CHUNK_HEADER_BYTES + 3);
    expect(() => decodeChunk(good.subarray(0, 10))).toThrow(ChunkError);
    expect(() => decodeChunk(Uint8Array.of(0x7b, ...good.subarray(1)))).toThrow('no chunk header');
    const past = good.slice();
    new DataView(past.buffer).setUint32(33, 2);
    expect(() => decodeChunk(past)).toThrow('the bytes run past the file');
    const huge = good.slice();
    new DataView(huge.buffer).setUint32(37, TOGETHER_LIMITS.fileBytes + 1);
    expect(() => decodeChunk(huge)).toThrow('the size must be a whole number');
    expect(() =>
      encodeChunk({ sha256: 'nope', offset: 0, size: 0, bytes: new Uint8Array(0) }),
    ).toThrow('SHA-256');
    expect(() =>
      encodeChunk({
        sha256,
        offset: 0,
        size: TOGETHER_LIMITS.fileBytes,
        bytes: new Uint8Array(TOGETHER_LIMITS.chunkBytes + 1),
      }),
    ).toThrow('a chunk holds at most');
  });
});

describe('presence at most 10 a second (D-i)', () => {
  it('allows ten in any second', () => {
    let time = 0;
    const allowed = rateGate(10, () => time);
    const first = Array.from({ length: 12 }, () => allowed());
    expect(first.filter(Boolean)).toHaveLength(10);
    time = 999;
    expect(allowed()).toBe(false);
    time = 1000;
    expect(allowed()).toBe(true);
  });
});
