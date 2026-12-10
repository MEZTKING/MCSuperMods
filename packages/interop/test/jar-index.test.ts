import { strToU8, Zip, ZipDeflate, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import {
  crc32Of,
  EOCD_SEARCH_BYTES,
  isSafeJarPath,
  JarIndexError,
  type RangeReader,
  readJarEntry,
  readJarIndex,
} from '../src/index';
import { zip64Of } from './helpers/zip64';

/** MSM's own stand-in bytes at made-up paths; no Mojang file is used. */
const WORDS = strToU8(JSON.stringify({ 'msm.test.line': 'A made-up line' }));
const PICTURE = strToU8('a made-up picture, not a real PNG');
const REPEATED = strToU8('made up '.repeat(4096));

/** A range reader over bytes held in memory that counts what it was asked for. */
function rangeOf(bytes: Uint8Array): { read: RangeReader; asked: number[] } {
  const asked: number[] = [];
  return {
    asked,
    read: async (offset, length) => {
      asked.push(length);
      return bytes.slice(offset, offset + length);
    },
  };
}

/** A jar with one stored and two deflated entries and a folder. */
function plainJar(): Uint8Array {
  return zipSync({
    'assets/minecraft/lang/xx_msm.json': [WORDS, { level: 0 }],
    'assets/minecraft/textures/block/made_up.png': [PICTURE, { level: 6 }],
    'data/minecraft/recipe/': new Uint8Array(0),
    'data/minecraft/recipe/made_up.json': [REPEATED, { level: 9 }],
  });
}

/** A jar written by the streaming writer, whose entries carry data descriptors. */
function streamedJar(): Uint8Array {
  const parts: Uint8Array[] = [];
  const zip = new Zip((error, chunk) => {
    if (error) throw error;
    parts.push(chunk);
  });
  const entry = new ZipDeflate('data/minecraft/tags/item/made_up.json', { level: 6 });
  zip.add(entry);
  entry.push(REPEATED, true);
  zip.end();
  const total = parts.reduce((sum, part) => sum + part.byteLength, 0);
  const out = new Uint8Array(total);
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.byteLength;
  }
  return out;
}

/** Where the end of central directory record starts (no comment). */
function eocdAt(jar: Uint8Array): number {
  return jar.byteLength - 22;
}

/** The central directory record of `path`. */
function centralRecordOf(jar: Uint8Array, path: string): number {
  const view = new DataView(jar.buffer, jar.byteOffset, jar.byteLength);
  let at = view.getUint32(eocdAt(jar) + 16, true);
  for (;;) {
    if (view.getUint32(at, true) !== 0x02014b50) throw new Error(`no record for ${path}`);
    const nameLength = view.getUint16(at + 28, true);
    const name = new TextDecoder().decode(jar.subarray(at + 46, at + 46 + nameLength));
    if (name === path) return at;
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
}

/** A copy of the jar with an archive comment of `comment`. */
function withComment(jar: Uint8Array, comment: Uint8Array): Uint8Array {
  const out = new Uint8Array(jar.byteLength + comment.byteLength);
  out.set(jar);
  out.set(comment, jar.byteLength);
  new DataView(out.buffer).setUint16(eocdAt(jar) + 20, comment.byteLength, true);
  return out;
}

async function codeOf(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof JarIndexError) return error.code;
    throw error;
  }
  return 'no error';
}

describe('the jar index (ADR 0150 D2)', () => {
  it('lists file entries with their method and sizes, leaving folders out', async () => {
    const jar = plainJar();
    const index = await readJarIndex(rangeOf(jar).read, jar.byteLength);
    expect([...index.entries.keys()]).toEqual([
      'assets/minecraft/lang/xx_msm.json',
      'assets/minecraft/textures/block/made_up.png',
      'data/minecraft/recipe/made_up.json',
    ]);
    const words = index.entries.get('assets/minecraft/lang/xx_msm.json');
    expect(words).toMatchObject({ method: 0, size: WORDS.byteLength });
    expect(words?.compressedSize).toBe(WORDS.byteLength);
    const recipe = index.entries.get('data/minecraft/recipe/made_up.json');
    expect(recipe?.method).toBe(8);
    expect(recipe?.size).toBe(REPEATED.byteLength);
    expect(recipe?.compressedSize).toBeLessThan(REPEATED.byteLength);
    expect(index.skipped).toBe(0);
  });

  it('reads the directory in two ranges, never the whole jar', async () => {
    const jar = plainJar();
    const { read, asked } = rangeOf(jar);
    await readJarIndex(read, jar.byteLength);
    expect(asked).toHaveLength(2);
    expect(asked.reduce((sum, length) => sum + length, 0)).toBeLessThanOrEqual(jar.byteLength * 2);
  });

  it('keeps only the entries a filter passes', async () => {
    const jar = plainJar();
    const index = await readJarIndex(rangeOf(jar).read, jar.byteLength, {
      keep: (path) => path.startsWith('data/'),
    });
    expect([...index.entries.keys()]).toEqual(['data/minecraft/recipe/made_up.json']);
  });

  it('reads a stored entry and inflates a deflated one', async () => {
    const jar = plainJar();
    const { read } = rangeOf(jar);
    const index = await readJarIndex(read, jar.byteLength);
    const options = { maxBytes: 1024 * 1024 };
    expect(await readJarEntry(read, index, 'assets/minecraft/lang/xx_msm.json', options)).toEqual(
      WORDS,
    );
    expect(
      await readJarEntry(read, index, 'assets/minecraft/textures/block/made_up.png', options),
    ).toEqual(PICTURE);
    expect(await readJarEntry(read, index, 'data/minecraft/recipe/made_up.json', options)).toEqual(
      REPEATED,
    );
  });

  it('reads an entry with a data descriptor by the directory sizes', async () => {
    const jar = streamedJar();
    const view = new DataView(jar.buffer);
    // The local header says the sizes follow the data (flag bit 3) and holds zeros.
    expect(view.getUint16(6, true) & 0x8).toBe(0x8);
    expect(view.getUint32(22, true)).toBe(0);
    const { read } = rangeOf(jar);
    const index = await readJarIndex(read, jar.byteLength);
    expect(
      await readJarEntry(read, index, 'data/minecraft/tags/item/made_up.json', {
        maxBytes: 1024 * 1024,
      }),
    ).toEqual(REPEATED);
  });

  it('finds the directory past an archive comment, even one holding the signature', async () => {
    const signature = new Uint8Array([0x50, 0x4b, 0x05, 0x06]);
    const comment = new Uint8Array(300);
    comment.set(strToU8('made-up comment '));
    comment.set(signature, 40);
    const jar = withComment(plainJar(), comment);
    const { read } = rangeOf(jar);
    const index = await readJarIndex(read, jar.byteLength);
    expect(index.entries.size).toBe(3);
    expect(
      await readJarEntry(read, index, 'assets/minecraft/lang/xx_msm.json', { maxBytes: 4096 }),
    ).toEqual(WORDS);
  });

  it('looks for the end record only within the last 65,557 bytes', () => {
    expect(EOCD_SEARCH_BYTES).toBe(65_557);
  });

  it('refuses a file that is not a zip', async () => {
    const bytes = strToU8('not a zip at all, only made-up words');
    expect(await codeOf(readJarIndex(rangeOf(bytes).read, bytes.byteLength))).toBe('not-a-zip');
    expect(await codeOf(readJarIndex(rangeOf(bytes).read, 4))).toBe('not-a-zip');
  });

  it('takes the 16- and 32-bit counts as written when there is no Zip64 locator', async () => {
    const counted = plainJar().slice();
    const view = new DataView(counted.buffer);
    view.setUint16(eocdAt(counted) + 8, 0xffff, true);
    view.setUint16(eocdAt(counted) + 10, 0xffff, true);
    // 65,535 records cannot fit in this directory: the count is a lie, not a Zip64 archive.
    expect(await codeOf(readJarIndex(rangeOf(counted).read, counted.byteLength))).toBe('corrupt');

    const jar = plainJar();
    const locator = new Uint8Array(20);
    new DataView(locator.buffer).setUint32(0, 0x07064b50, true);
    const located = new Uint8Array(jar.byteLength + 20);
    located.set(jar.subarray(0, eocdAt(jar)));
    located.set(locator, eocdAt(jar));
    located.set(jar.subarray(eocdAt(jar)), eocdAt(jar) + 20);
    // A locator that points at no Zip64 end record.
    expect(await codeOf(readJarIndex(rangeOf(located).read, located.byteLength))).toBe('corrupt');
  });

  it('refuses an entry that marks a Zip64 size without the field, and an encrypted entry', async () => {
    const zip64 = plainJar().slice();
    const record = centralRecordOf(zip64, 'assets/minecraft/lang/xx_msm.json');
    new DataView(zip64.buffer).setUint32(record + 24, 0xffffffff, true);
    expect(await codeOf(readJarIndex(rangeOf(zip64).read, zip64.byteLength))).toBe('corrupt');

    const encrypted = plainJar().slice();
    const view = new DataView(encrypted.buffer);
    const at = centralRecordOf(encrypted, 'data/minecraft/recipe/made_up.json');
    view.setUint16(at + 8, view.getUint16(at + 8, true) | 0x1, true);
    expect(await codeOf(readJarIndex(rangeOf(encrypted).read, encrypted.byteLength))).toBe(
      'encrypted',
    );
  });

  it('refuses an archive spread over several disks', async () => {
    const split = plainJar().slice();
    new DataView(split.buffer).setUint16(eocdAt(split) + 4, 1, true);
    expect(await codeOf(readJarIndex(rangeOf(split).read, split.byteLength))).toBe('multi-disk');
    const startsElsewhere = plainJar().slice();
    const record = centralRecordOf(startsElsewhere, 'data/minecraft/recipe/made_up.json');
    new DataView(startsElsewhere.buffer).setUint16(record + 34, 2, true);
    expect(
      await codeOf(readJarIndex(rangeOf(startsElsewhere).read, startsElsewhere.byteLength)),
    ).toBe('multi-disk');
  });

  describe('Zip64 (B1240)', () => {
    const entries = [
      { name: 'assets/msm_test/lang/xx_msm.json', data: WORDS },
      { name: 'data/msm_test/recipe/made_up.json', data: REPEATED, method: 8 as const },
    ];

    it('lists and reads an archive whose sizes and offsets are all in the 64-bit form', async () => {
      const zip = zip64Of(entries);
      const { read, asked } = rangeOf(zip);
      const index = await readJarIndex(read, zip.byteLength);
      expect([...index.entries.keys()]).toEqual(entries.map((entry) => entry.name));
      const recipe = index.entries.get('data/msm_test/recipe/made_up.json');
      expect(recipe).toMatchObject({ method: 8, size: REPEATED.byteLength });
      expect(recipe?.compressedSize).toBeLessThan(REPEATED.byteLength);
      expect(asked.length).toBeLessThanOrEqual(4);
      const options = { maxBytes: 1024 * 1024 };
      expect(await readJarEntry(read, index, 'data/msm_test/recipe/made_up.json', options)).toEqual(
        REPEATED,
      );
      expect(await readJarEntry(read, index, 'assets/msm_test/lang/xx_msm.json', options)).toEqual(
        WORDS,
      );
    });

    it('reads one whose records move only the offset, and one with a comment', async () => {
      for (const zip of [
        zip64Of(entries, { fields: 'offset' }),
        zip64Of(entries, { fields: 'none' }),
        zip64Of(entries, { comment: 'MSM made-up archive comment' }),
      ]) {
        const { read } = rangeOf(zip);
        const index = await readJarIndex(read, zip.byteLength);
        expect(index.entries.size).toBe(2);
        expect(
          await readJarEntry(read, index, 'data/msm_test/recipe/made_up.json', {
            maxBytes: 1024 * 1024,
          }),
        ).toEqual(REPEATED);
      }
    });

    it('still refuses a Zip64 archive over several disks', async () => {
      for (const options of [{ diskCount: 2 }, { endDisk: 1 }]) {
        const zip = zip64Of(entries, options);
        expect(await codeOf(readJarIndex(rangeOf(zip).read, zip.byteLength))).toBe('multi-disk');
      }
    });

    it('still refuses an encrypted entry and a directory that may be encrypted', async () => {
      const entry = zip64Of([{ name: 'data/msm_test/x.json', data: WORDS, flags: 0x1 }]);
      expect(await codeOf(readJarIndex(rangeOf(entry).read, entry.byteLength))).toBe('encrypted');
      const directory = zip64Of(entries, { versionNeeded: 62 });
      expect(await codeOf(readJarIndex(rangeOf(directory).read, directory.byteLength))).toBe(
        'encrypted',
      );
    });

    it('refuses Zip64 records that do not hold together', async () => {
      const missingField = zip64Of(entries, { dropExtra: true });
      expect(await codeOf(readJarIndex(rangeOf(missingField).read, missingField.byteLength))).toBe(
        'corrupt',
      );
      const misplaced = zip64Of(entries, { endOffset: 3 });
      expect(await codeOf(readJarIndex(rangeOf(misplaced).read, misplaced.byteLength))).toBe(
        'corrupt',
      );
      const past = zip64Of(entries, { endOffset: 2 ** 40 });
      expect(await codeOf(readJarIndex(rangeOf(past).read, past.byteLength))).toBe('corrupt');
    });

    it('still skips hostile paths', async () => {
      const zip = zip64Of([
        { name: '../escape.json', data: WORDS },
        { name: 'data/msm_test/fine.json', data: WORDS },
      ]);
      const index = await readJarIndex(rangeOf(zip).read, zip.byteLength);
      expect([...index.entries.keys()]).toEqual(['data/msm_test/fine.json']);
      expect(index.skipped).toBe(1);
    });
  });

  it('skips hostile paths and counts them', async () => {
    const jar = zipSync({
      '../escape.json': strToU8('{}'),
      '/rooted.json': strToU8('{}'),
      'assets\\minecraft\\back.json': strToU8('{}'),
      'assets/minecraft/./dot.json': strToU8('{}'),
      'assets/minecraft//empty.json': strToU8('{}'),
      'C:/drive.json': strToU8('{}'),
      'assets/minecraft/fine.json': strToU8('{}'),
    });
    const index = await readJarIndex(rangeOf(jar).read, jar.byteLength);
    expect([...index.entries.keys()]).toEqual(['assets/minecraft/fine.json']);
    expect(index.skipped).toBe(6);
  });

  it('says which paths are safe', () => {
    expect(isSafeJarPath('assets/minecraft/fine.json')).toBe(true);
    for (const path of ['', '../x', 'a/../b', '/a', 'a\\b', 'a//b', 'a/./b', 'C:/a', 'a\0b']) {
      expect(isSafeJarPath(path), path).toBe(false);
    }
  });

  it('refuses an entry whose inflated size lies, in either direction', async () => {
    const path = 'data/minecraft/recipe/made_up.json';
    for (const delta of [-10, 10]) {
      const jar = plainJar().slice();
      const at = centralRecordOf(jar, path);
      const view = new DataView(jar.buffer);
      view.setUint32(at + 24, REPEATED.byteLength + delta, true);
      const { read } = rangeOf(jar);
      const index = await readJarIndex(read, jar.byteLength);
      expect(await codeOf(readJarEntry(read, index, path, { maxBytes: 1 << 20 })), `${delta}`).toBe(
        'corrupt',
      );
    }
  });

  it('refuses a stored entry whose sizes disagree and an entry whose checksum is wrong', async () => {
    const stored = plainJar().slice();
    const storedPath = 'assets/minecraft/lang/xx_msm.json';
    new DataView(stored.buffer).setUint32(
      centralRecordOf(stored, storedPath) + 24,
      WORDS.byteLength - 1,
      true,
    );
    const first = rangeOf(stored);
    const storedIndex = await readJarIndex(first.read, stored.byteLength);
    expect(
      await codeOf(readJarEntry(first.read, storedIndex, storedPath, { maxBytes: 4096 })),
    ).toBe('corrupt');

    const wrong = plainJar().slice();
    const at = centralRecordOf(wrong, storedPath);
    const view = new DataView(wrong.buffer);
    view.setUint32(at + 16, view.getUint32(at + 16, true) ^ 1, true);
    const second = rangeOf(wrong);
    const wrongIndex = await readJarIndex(second.read, wrong.byteLength);
    expect(
      await codeOf(readJarEntry(second.read, wrongIndex, storedPath, { maxBytes: 4096 })),
    ).toBe('corrupt');
  });

  it('refuses an entry over the cap before reading it, and a missing entry', async () => {
    const jar = plainJar();
    const { read, asked } = rangeOf(jar);
    const index = await readJarIndex(read, jar.byteLength);
    asked.length = 0;
    expect(
      await codeOf(
        readJarEntry(read, index, 'data/minecraft/recipe/made_up.json', { maxBytes: 100 }),
      ),
    ).toBe('too-large');
    expect(asked).toEqual([]);
    expect(
      await codeOf(readJarEntry(read, index, 'data/minecraft/nothing.json', { maxBytes: 100 })),
    ).toBe('not-found');
  });

  it('refuses an entry stored with an unknown method', async () => {
    const jar = plainJar().slice();
    const path = 'data/minecraft/recipe/made_up.json';
    new DataView(jar.buffer).setUint16(centralRecordOf(jar, path) + 10, 12, true);
    const { read } = rangeOf(jar);
    const index = await readJarIndex(read, jar.byteLength);
    expect(await codeOf(readJarEntry(read, index, path, { maxBytes: 1 << 20 }))).toBe(
      'unsupported-method',
    );
  });

  it('refuses an entry whose offset runs into the directory', async () => {
    const jar = plainJar().slice();
    const view = new DataView(jar.buffer);
    const directory = view.getUint32(eocdAt(jar) + 16, true);
    view.setUint32(
      centralRecordOf(jar, 'assets/minecraft/lang/xx_msm.json') + 42,
      directory - 4,
      true,
    );
    expect(await codeOf(readJarIndex(rangeOf(jar).read, jar.byteLength))).toBe('corrupt');
  });

  it('computes the zip checksum', () => {
    expect(crc32Of(strToU8('123456789'))).toBe(0xcbf43926);
    expect(crc32Of(new Uint8Array(0))).toBe(0);
  });
});

/**
 * The real jar, when `MSM_REAL_CLIENT_JAR` names one (never in CI): only counts, sizes and
 * times are logged, never a file's content.
 */
describe.skipIf(process.env.MSM_REAL_CLIENT_JAR === undefined)('a real client jar', () => {
  it('lists and reads ten entries', async () => {
    const { openNodeRangeFile } = await import('../src/node');
    const file = await openNodeRangeFile(process.env.MSM_REAL_CLIENT_JAR as string);
    try {
      const started = performance.now();
      const index = await readJarIndex(file.read, file.size, {
        keep: (path) => path.startsWith('assets/minecraft/') || path.startsWith('data/minecraft/'),
      });
      const listed = performance.now() - started;
      const paths = [...index.entries.keys()].filter((_, n) => n % 997 === 0).slice(0, 10);
      const readStart = performance.now();
      let bytes = 0;
      for (const path of paths) {
        bytes += (await readJarEntry(file.read, index, path, { maxBytes: 16 * 1024 * 1024 }))
          .byteLength;
      }
      const readTime = performance.now() - readStart;
      console.log(
        `real jar: ${file.size} bytes, ${index.entries.size} entries kept, listed in ${listed.toFixed(1)} ms; ten entries (${bytes} bytes) read in ${readTime.toFixed(1)} ms`,
      );
      expect(index.entries.size).toBeGreaterThan(1000);
    } finally {
      await file.close();
    }
  });
});
