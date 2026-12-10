import { deflateSync, unzipSync, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { BedrockReadError } from '../../src/bedrock/errors';
import {
  type McworldFileWriter,
  type McworldSink,
  memoryMcworldFolder,
  memoryMcworldSink,
  memoryMcworldSource,
  memoryMcworldWriter,
  readMcworld,
  safeMcworldPath,
  writeMcworld,
} from '../../src/bedrock/mcworld';
import { converterWorld, FIXTURES, gameWorld } from './fixtures';
import { refusal, seeded, value } from './helpers';
import { text } from './leveldb-writer';
import { levelDat } from './world-writer';

const WHEN = new Date('2026-12-09T12:00:00Z');

async function pack(
  files: ReadonlyMap<string, Uint8Array>,
  options: Parameters<typeof writeMcworld>[2] = {},
): Promise<Uint8Array> {
  const out = memoryMcworldWriter();
  value(await writeMcworld(memoryMcworldFolder(files), out, { modified: WHEN, ...options }));
  return out.bytes();
}

async function unpack(zip: Uint8Array): Promise<Map<string, Uint8Array>> {
  const sink = memoryMcworldSink();
  value(await readMcworld(memoryMcworldSource(zip), sink));
  return sink.files;
}

function sortedEntries(files: ReadonlyMap<string, Uint8Array>): [string, Uint8Array][] {
  return [...files].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
}

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let k = 0; k < 8; k += 1) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
  }
  return ~crc >>> 0;
}

interface RawEntry {
  name: string;
  data: Uint8Array;
  method?: number;
  flags?: number;
  /** Store a wrong checksum. */
  badCrc?: boolean;
  /** Say the entry is this long. */
  claimedSize?: number;
}

/**
 * A zip written by hand, entry by entry, to make the ones no library will: unsafe names, a
 * password flag, an unknown method, a wrong checksum, the 64-bit form.
 */
function rawZip(entries: readonly RawEntry[], zip64 = false): Uint8Array {
  const parts: number[] = [];
  const u16 = (value: number): void => {
    parts.push(value & 0xff, (value >>> 8) & 0xff);
  };
  const u32 = (value: number): void => {
    for (let i = 0; i < 4; i += 1) parts.push((value >>> (i * 8)) & 0xff);
  };
  const u64 = (value: number): void => {
    u32(value % 0x100000000);
    u32(Math.floor(value / 0x100000000));
  };
  const central: number[][] = [];
  for (const entry of entries) {
    const name = new TextEncoder().encode(entry.name);
    const method = entry.method ?? 0;
    const stored = method === 8 ? deflateSync(entry.data) : entry.data;
    const crc = crc32(entry.data) ^ (entry.badCrc === true ? 1 : 0);
    const size = entry.claimedSize ?? entry.data.length;
    const headerAt = parts.length;
    u32(0x04034b50);
    u16(zip64 ? 45 : 20);
    u16(entry.flags ?? 0);
    u16(method);
    u32(0);
    u32(crc);
    u32(stored.length);
    u32(size);
    u16(name.length);
    u16(0);
    parts.push(...name, ...stored);
    const record: number[] = [];
    const save = parts.length;
    u32(0x02014b50);
    u16(45);
    u16(zip64 ? 45 : 20);
    u16(entry.flags ?? 0);
    u16(method);
    u32(0);
    u32(crc);
    u32(zip64 ? 0xffffffff : stored.length);
    u32(zip64 ? 0xffffffff : size);
    u16(name.length);
    u16(zip64 ? 28 : 0);
    u16(0);
    u16(0);
    u16(0);
    u32(0);
    u32(zip64 ? 0xffffffff : headerAt);
    parts.push(...name);
    if (zip64) {
      u16(1);
      u16(24);
      u64(size);
      u64(stored.length);
      u64(headerAt);
    }
    record.push(...parts.splice(save));
    central.push(record);
  }
  const directoryAt = parts.length;
  for (const record of central) parts.push(...record);
  const directorySize = parts.length - directoryAt;
  if (zip64) {
    const end64At = parts.length;
    u32(0x06064b50);
    u64(44);
    u16(45);
    u16(45);
    u32(0);
    u32(0);
    u64(entries.length);
    u64(entries.length);
    u64(directorySize);
    u64(directoryAt);
    u32(0x07064b50);
    u32(0);
    u64(end64At);
    u32(1);
  }
  u32(0x06054b50);
  u16(0);
  u16(0);
  u16(zip64 ? 0xffff : entries.length);
  u16(zip64 ? 0xffff : entries.length);
  u32(zip64 ? 0xffffffff : directorySize);
  u32(zip64 ? 0xffffffff : directoryAt);
  u16(0);
  return Uint8Array.from(parts);
}

const LEVEL = levelDat({ name: 'Zipped' });

describe('bedrock/mcworld: round trips', () => {
  for (const [name, build] of Object.entries(FIXTURES)) {
    it(`packs and unpacks ${name} to the same files`, async () => {
      const { files, expected } = build();
      const meant = new Map(files);
      // The name file is added from the world's name when the folder has none.
      if (!meant.has('levelname.txt')) meant.set('levelname.txt', text(expected.name ?? ''));
      for (const store of [false, true]) {
        const zip = await pack(files, { store });
        expect(sortedEntries(await unpack(zip))).toEqual(sortedEntries(meant));
        // Another zip reader reads the same files out of it.
        const other = unzipSync(zip);
        expect(Object.keys(other).sort()).toEqual([...meant.keys()].sort());
        for (const [path, bytes] of meant) expect(other[path]).toEqual(bytes);
      }
    });
  }

  it('puts level.dat first, the name file second, and writes no folder entries or backslashes', async () => {
    const out = memoryMcworldWriter();
    const written = value(
      await writeMcworld(memoryMcworldFolder(gameWorld().files), out, { modified: WHEN }),
    );
    expect(written.files[0]?.path).toBe('level.dat');
    expect(written.files[1]?.path).toBe('levelname.txt');
    expect(written.addedLevelName).toBe(false);
    expect(written.bytes).toBe(out.bytes().length);
    const paths = written.files.map((file) => file.path);
    expect(paths.every((path) => !path.endsWith('/') && !path.includes('\\'))).toBe(true);
    expect(paths.filter((path) => path.startsWith('db/')).length).toBe(paths.length - 2);
    expect(Object.keys(unzipSync(out.bytes()))).toEqual(paths);
  });

  it("adds levelname.txt from the world's name when the folder has none", async () => {
    const files = converterWorld().files;
    const out = memoryMcworldWriter();
    const written = value(await writeMcworld(memoryMcworldFolder(files), out, { modified: WHEN }));
    expect(written.addedLevelName).toBe(true);
    expect(written.files[1]).toEqual({ path: 'levelname.txt', size: 'Converted world'.length });
    expect((await unpack(out.bytes())).get('levelname.txt')).toEqual(text('Converted world'));
    // A name given by the caller wins over the one in level.dat.
    const named = await unpack(await pack(files, { levelName: '  My copy ' }));
    expect(named.get('levelname.txt')).toEqual(text('My copy'));
    // No name anywhere: no name file.
    const nameless = await unpack(await pack(new Map([['level.dat', levelDat({})]])));
    expect([...nameless.keys()]).toEqual(['level.dat']);
  });

  it('writes the same bytes for the same world and time', async () => {
    const files = gameWorld().files;
    expect(await pack(files)).toEqual(await pack(files));
  });

  it('takes backslash paths from a folder listing and writes forward slashes', async () => {
    const files = new Map([
      ['level.dat', LEVEL],
      ['db\\CURRENT', text('MANIFEST-000002\n')],
    ]);
    const unpacked = await unpack(await pack(files));
    expect([...unpacked.keys()].sort()).toEqual(['db/CURRENT', 'level.dat', 'levelname.txt']);
  });

  it('streams a large file in pieces, both ways', async () => {
    // Three times the 1 MB piece: enough to stream in pieces, small enough to stay well inside
    // the default timeout on a busy machine (5 MB took 2.4 s alone and timed out under load).
    const large = new Uint8Array(3 * 1024 * 1024);
    // Bytes that do not compress, as a table's blocks are.
    const random = seeded(7);
    for (let i = 0; i < large.length; i += 1) large[i] = Math.floor(random() * 256);
    const files = new Map([
      ['level.dat', LEVEL],
      ['db/000005.ldb', large],
    ]);
    const asked: number[] = [];
    const folder = memoryMcworldFolder(files);
    const out = memoryMcworldWriter();
    value(
      await writeMcworld(
        {
          list: () => folder.list(),
          readRange: (path, from, length) => {
            asked.push(length);
            return folder.readRange(path, from, length);
          },
        },
        out,
        { modified: WHEN },
      ),
    );
    expect(Math.max(...asked)).toBeLessThanOrEqual(1024 * 1024);
    const zip = out.bytes();
    const ranges: number[] = [];
    const writes: number[] = [];
    const sink = memoryMcworldSink();
    const counting: McworldSink = {
      create: async (path) => {
        const inner = await sink.create(path);
        const writer: McworldFileWriter = {
          write: (chunk) => {
            writes.push(chunk.length);
            return inner.write(chunk);
          },
          close: () => inner.close(),
        };
        return writer;
      },
    };
    const progress: number[] = [];
    const read = value(
      await readMcworld(
        {
          size: zip.length,
          readRange: async (from, length) => {
            ranges.push(length);
            return zip.subarray(from, from + length);
          },
        },
        counting,
        { onProgress: (step) => progress.push(step.bytes) },
      ),
    );
    // Compared byte by byte without toEqual, which took 2 of the test's 2.7 s on 3 MB.
    const back = sink.files.get('db/000005.ldb') ?? new Uint8Array(0);
    expect(back.length).toBe(large.length);
    expect(Buffer.compare(back, large)).toBe(0);
    expect(read.totalBytes).toBe(large.length + LEVEL.length + 'Zipped'.length);
    expect(progress[progress.length - 1]).toBe(read.totalBytes);
    expect(writes.length).toBeGreaterThan(4);
    // The zip is never asked for whole, and no piece handed on is as large as the file.
    expect(Math.max(...ranges)).toBeLessThanOrEqual(1024 * 1024);
    expect(Math.max(...writes)).toBeLessThan(large.length);
  });
});

describe('bedrock/mcworld: reading zips from elsewhere', () => {
  it('reads a world at the root and one folder down, written by another zip writer', async () => {
    const atRoot = zipSync(
      { 'level.dat': LEVEL, db: { CURRENT: text('MANIFEST-000002\n') } },
      { level: 6 },
    );
    const sink = memoryMcworldSink();
    const read = value(await readMcworld(memoryMcworldSource(atRoot), sink));
    expect(read.root).toBe('');
    expect([...sink.files.keys()].sort()).toEqual(['db/CURRENT', 'level.dat']);
    expect(sink.files.get('level.dat')).toEqual(LEVEL);

    const down = zipSync(
      {
        'My World': {
          'level.dat': LEVEL,
          'levelname.txt': text('Zipped'),
          db: { CURRENT: text('MANIFEST-000002\n'), '000005.ldb': new Uint8Array(3000).fill(9) },
        },
        'readme.txt': text('not part of the world'),
      },
      { level: 0 },
    );
    const below = memoryMcworldSink();
    const readDown = value(await readMcworld(memoryMcworldSource(down), below));
    expect(readDown.root).toBe('My World/');
    expect([...below.files.keys()].sort()).toEqual([
      'db/000005.ldb',
      'db/CURRENT',
      'level.dat',
      'levelname.txt',
    ]);
    expect(readDown.files.map((file) => file.path).sort()).toEqual([...below.files.keys()].sort());
  });

  it('skips folder entries and reads stored, deflated and 64-bit entries', async () => {
    const data = new Uint8Array(2000).fill(3);
    for (const zip64 of [false, true]) {
      const zip = rawZip(
        [
          { name: 'World/', data: new Uint8Array(0) },
          { name: 'World/level.dat', data: LEVEL },
          { name: 'World/db/', data: new Uint8Array(0) },
          { name: 'World\\db\\000005.ldb', data, method: 8 },
          { name: 'World/db/empty', data: new Uint8Array(0), method: 8 },
        ],
        zip64,
      );
      const sink = memoryMcworldSink();
      const read = value(await readMcworld(memoryMcworldSource(zip), sink));
      expect(read.root).toBe('World/');
      expect(sortedEntries(sink.files)).toEqual([
        ['db/000005.ldb', data],
        ['db/empty', new Uint8Array(0)],
        ['level.dat', LEVEL],
      ]);
    }
  });

  it('refuses a zip with no world, or with more than one', async () => {
    const none = zipSync({ 'notes.txt': text('hello'), deep: { down: { 'level.dat': LEVEL } } });
    expect(refusal(await readMcworld(memoryMcworldSource(none), memoryMcworldSink()))).toBe(
      'no-level-dat',
    );
    const two = zipSync({ a: { 'level.dat': LEVEL }, b: { 'level.dat': LEVEL } });
    expect(refusal(await readMcworld(memoryMcworldSource(two), memoryMcworldSink()))).toBe(
      'bad-zip',
    );
  });

  it('refuses any path that would leave the folder, before writing a single file', async () => {
    for (const name of [
      '../evil.txt',
      'db/../../evil.txt',
      '/etc/evil',
      'C:/evil.txt',
      'C:\\evil.txt',
      '..\\evil',
      'db/a:b',
      'db/nul\u0000l',
    ]) {
      const sink = memoryMcworldSink();
      const zip = rawZip([
        { name: 'level.dat', data: LEVEL },
        { name, data: text('x') },
      ]);
      expect(refusal(await readMcworld(memoryMcworldSource(zip), sink))).toBe('unsafe-path');
      expect(sink.files.size).toBe(0);
    }
  });

  it('checks a path on its own', () => {
    expect(safeMcworldPath('db/000005.ldb')).toBe('db/000005.ldb');
    expect(safeMcworldPath('db\\000005.ldb')).toBe('db/000005.ldb');
    expect(safeMcworldPath('./db//CURRENT')).toBe('db/CURRENT');
    expect(safeMcworldPath('db/')).toBeNull();
    expect(safeMcworldPath('')).toBeNull();
    for (const name of ['..', 'a/../b', '/a', '\\\\server\\share\\a', 'c:a', 'a/b?c', 'a\u0007']) {
      expect(() => safeMcworldPath(name)).toThrow(BedrockReadError);
    }
  });

  it('refuses more entries or more bytes than its limits, before writing a single file', async () => {
    const zip = zipSync({
      'level.dat': LEVEL,
      db: { a: new Uint8Array(4000), b: new Uint8Array(4000), c: new Uint8Array(4000) },
    });
    const many = memoryMcworldSink();
    const tooMany = await readMcworld(memoryMcworldSource(zip), many, {
      limits: { entries: 3, totalBytes: 1e9 },
    });
    expect(refusal(tooMany)).toBe('too-large');
    expect(many.files.size).toBe(0);
    const big = memoryMcworldSink();
    const tooBig = await readMcworld(memoryMcworldSource(zip), big, {
      limits: { entries: 100, totalBytes: 10_000 },
    });
    expect(refusal(tooBig)).toBe('too-large');
    expect(big.files.size).toBe(0);
    const fits = await readMcworld(memoryMcworldSource(zip), memoryMcworldSink(), {
      // The other writer made an entry for the folder too: it counts, and is not unpacked.
      limits: { entries: 5, totalBytes: 12_000 + LEVEL.length },
    });
    expect(value(fits).files.length).toBe(4);
  });

  it('refuses a file that inflates to more than it says, however small the zip', async () => {
    const zip = rawZip([
      { name: 'level.dat', data: LEVEL },
      { name: 'db/bomb', data: new Uint8Array(8 * 1024 * 1024), method: 8, claimedSize: 1000 },
    ]);
    expect(zip.length).toBeLessThan(20_000);
    expect(refusal(await readMcworld(memoryMcworldSource(zip), memoryMcworldSink()))).toBe(
      'bad-zip',
    );
  });

  it('refuses what it cannot read: not a zip, a password, another method, a wrong checksum', async () => {
    const read = (zip: Uint8Array): Promise<string> =>
      readMcworld(memoryMcworldSource(zip), memoryMcworldSink()).then(refusal);
    expect(await read(new Uint8Array(0))).toBe('bad-zip');
    expect(await read(text('this is not a zip file, just some words in a row'))).toBe('bad-zip');
    expect(await read(rawZip([{ name: 'level.dat', data: LEVEL, flags: 1 }]))).toBe('bad-zip');
    expect(await read(rawZip([{ name: 'level.dat', data: LEVEL, method: 12 }]))).toBe('bad-zip');
    expect(await read(rawZip([{ name: 'level.dat', data: LEVEL, badCrc: true }]))).toBe('bad-zip');
    expect(await read(rawZip([{ name: 'level.dat', data: LEVEL, method: 8, badCrc: true }]))).toBe(
      'bad-zip',
    );
    expect(
      await read(
        rawZip([
          { name: 'level.dat', data: LEVEL },
          { name: 'level.dat', data: LEVEL },
        ]),
      ),
    ).toBe('bad-zip');
  });

  it('answers a refusal for a zip cut short or damaged anywhere, never a throw', async () => {
    const zip = await pack(gameWorld().files);
    for (let length = 0; length < zip.length; length += 211) {
      const result = await readMcworld(
        memoryMcworldSource(zip.subarray(0, length)),
        memoryMcworldSink(),
      );
      expect(result.ok).toBe(false);
    }
    const random = (n: number): number => (Math.imul(n, 2654435761) >>> 0) % zip.length;
    for (let i = 1; i <= 150; i += 1) {
      const damaged = zip.slice();
      damaged[random(i)] = (damaged[random(i)] as number) ^ 0xa5;
      const result = await readMcworld(memoryMcworldSource(damaged), memoryMcworldSink());
      // A flipped byte in a time stamp or a local header's copy of a field changes nothing.
      if (!result.ok) expect(result.error).toBeInstanceOf(BedrockReadError);
    }
  });

  it('turns a failing source or sink into a refusal, and stops when told to', async () => {
    const zip = await pack(gameWorld().files);
    const broken = await readMcworld(
      { size: zip.length, readRange: () => Promise.reject(new Error('EIO')) },
      memoryMcworldSink(),
    );
    expect(refusal(broken)).toBe('read-failed');
    const full = await readMcworld(memoryMcworldSource(zip), {
      create: () => Promise.reject(new Error('ENOSPC')),
    });
    expect(refusal(full)).toBe('read-failed');
    const stopped = await readMcworld(memoryMcworldSource(zip), memoryMcworldSink(), {
      signal: { aborted: true },
    });
    expect(refusal(stopped)).toBe('cancelled');
  });
});

describe('bedrock/mcworld: what writing refuses', () => {
  it('refuses a folder that is not a world, one over its limits, and an unsafe listing', async () => {
    const write = (
      files: ReadonlyMap<string, Uint8Array>,
      options: Parameters<typeof writeMcworld>[2] = {},
    ): Promise<string> =>
      writeMcworld(memoryMcworldFolder(files), memoryMcworldWriter(), options).then(refusal);
    expect(await write(new Map([['db/CURRENT', text('x')]]))).toBe('no-level-dat');
    expect(await write(new Map([['level.dat', text('not a level file')]]))).toBe('bad-level-dat');
    const files = gameWorld().files;
    expect(await write(files, { limits: { entries: 3, totalBytes: 1e9 } })).toBe('too-large');
    expect(await write(files, { limits: { entries: 1000, totalBytes: 500 } })).toBe('too-large');
    expect(await write(files, { signal: { aborted: true } })).toBe('cancelled');
    expect(
      await write(
        new Map([
          ['level.dat', LEVEL],
          ['../outside', text('x')],
        ]),
      ),
    ).toBe('unsafe-path');
  });

  it('refuses a file that shrank after it was listed, and a failing folder', async () => {
    const out = memoryMcworldWriter();
    const shrunk = await writeMcworld(
      {
        list: async () => [
          { path: 'level.dat', size: LEVEL.length },
          { path: 'levelname.txt', size: 4 },
          { path: 'db/000005.ldb', size: 5000 },
        ],
        readRange: async (path, from, length) =>
          path === 'level.dat'
            ? LEVEL.subarray(from, from + length)
            : path === 'levelname.txt'
              ? text('Name').subarray(from, from + length)
              : new Uint8Array(0),
      },
      out,
    );
    expect(refusal(shrunk)).toBe('read-failed');
    const failing = await writeMcworld(
      {
        list: () => Promise.reject(new Error('EACCES')),
        readRange: () => Promise.reject(new Error('EACCES')),
      },
      memoryMcworldWriter(),
    );
    expect(refusal(failing)).toBe('read-failed');
  });
});
