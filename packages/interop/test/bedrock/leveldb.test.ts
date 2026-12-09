import { describe, expect, it } from 'vitest';
import { memoryBedrockFiles } from '../../src/bedrock/level';
import {
  type BedrockFiles,
  compareBytes,
  LEVELDB_BYTEWISE_COMPARATOR,
  LevelDb,
  maskedCrc32c,
} from '../../src/bedrock/leveldb';
import { FIXTURES, gameWorld } from './fixtures';
import { collect, OPTIONS, openDb, openFolder, rejection, seeded, watched } from './helpers';
import {
  buildDb,
  buildLog,
  buildManifest,
  buildTable,
  compare,
  type DbTableSpec,
  flatten,
  liveView,
  sparseRange,
  type TestWrite,
  text,
} from './leveldb-writer';

const MIB = 1024 * 1024;

function put(key: string, value: string, sequence: number): TestWrite {
  return { key: text(key), value: text(value), sequence };
}

function remove(key: string, sequence: number): TestWrite {
  return { key: text(key), sequence };
}

function asText(bytes: Uint8Array | undefined): string | undefined {
  return bytes === undefined ? undefined : String.fromCharCode(...bytes);
}

/** `entries()` gives the model, and `get` agrees with it for every key ever written. */
async function agrees(db: LevelDb, writes: readonly TestWrite[]): Promise<void> {
  const live = liveView(writes);
  const listed = await collect(db);
  expect(listed.length).toBe(live.length);
  for (let i = 0; i < live.length; i += 1) {
    const want = live[i] as { key: Uint8Array; value: Uint8Array };
    const got = listed[i] as { key: Uint8Array; value: Uint8Array };
    if (compare(want.key, got.key) !== 0 || compare(want.value, got.value) !== 0) {
      throw new Error(`entries() differs from the model at entry ${i}`);
    }
    if (i > 0 && compareBytes((listed[i - 1] as { key: Uint8Array }).key, got.key) >= 0) {
      throw new Error(`entries() is out of order at entry ${i}`);
    }
  }
  const byKey = new Map(live.map((entry) => [entry.key.join(','), entry.value]));
  for (const write of writes) {
    const want = byKey.get(write.key.join(','));
    const got = await db.get(write.key);
    if (want === undefined ? got !== undefined : got === undefined || compare(want, got) !== 0) {
      throw new Error(`get differs from the model for the key ${write.key.join(',')}`);
    }
    // A key that was never written: one byte longer, and one that sorts just before.
    const longer = new Uint8Array(write.key.length + 1);
    longer.set(write.key);
    longer[write.key.length] = 0xfe;
    if (!byKey.has(longer.join(','))) expect(await db.get(longer)).toBeUndefined();
  }
}

/** Splits writes into `parts` groups by key, so the groups' key ranges do not overlap. */
function byKeyRange(writes: readonly TestWrite[], parts: number): TestWrite[][] {
  const keys = [...new Map(writes.map((write) => [write.key.join(','), write.key])).values()].sort(
    compare,
  );
  const groups: TestWrite[][] = [];
  for (let part = 0; part < parts; part += 1) {
    const from = Math.floor((keys.length * part) / parts);
    const to = Math.floor((keys.length * (part + 1)) / parts);
    const wanted = new Set(keys.slice(from, to).map((key) => key.join(',')));
    const group = writes.filter((write) => wanted.has(write.key.join(',')));
    if (group.length > 0) groups.push(group);
  }
  return groups;
}

describe('bedrock/leveldb: checksums', () => {
  it('computes CRC-32C (the published check value) and masks it as LevelDB does', () => {
    const masked = maskedCrc32c(text('123456789'));
    const rotated = (masked - 0xa282ead8) >>> 0;
    expect(((rotated >>> 17) | (rotated << 15)) >>> 0).toBe(0xe3069283);
    // In parts or whole, the same checksum.
    expect(maskedCrc32c(text('1234'), text('56789'))).toBe(masked);
  });
});

describe('bedrock/leveldb: the fixture worlds', () => {
  for (const [name, build] of Object.entries(FIXTURES)) {
    it(`get and entries() agree with what was written, on ${name}`, async () => {
      const fixture = build();
      const db = await openDb(fixture.files);
      await agrees(db, fixture.writes);
      // Again without the cache and without checksums: the same answers.
      await agrees(
        await openDb(fixture.files, { cacheBlocks: 0, verifyChecksums: false }),
        fixture.writes,
      );
    });
  }

  it('reads only what the manifest lists, on levels 0 to 2, with a log that holds writes', async () => {
    const fixture = gameWorld();
    const seen = watched(memoryBedrockFiles(fixture.files, 'db/'));
    const db = await LevelDb.open(seen.files, OPTIONS);
    await collect(db);
    const { stats } = db;
    expect(stats.manifest).toBe('MANIFEST-000002');
    expect(stats.comparator).toBe(LEVELDB_BYTEWISE_COMPARATOR);
    expect(stats.tables.map((table) => `${table.level}:${table.number}`)).toEqual([
      '0:13',
      '0:14',
      '1:11',
      '1:12',
      '2:10',
    ]);
    expect(stats.ignoredFiles).toEqual(['000003.log', '000007.ldb', '000099.ldb', 'LOCK', 'LOG']);
    expect(stats.logs.map((log) => log.name)).toEqual(['000020.log']);
    expect(stats.logs[0]?.batches).toBe(2);
    expect(stats.logs[0]?.dropped).toBe(0);
    expect(Object.keys(stats.blocksByCompression).sort()).toEqual(['0', '2', '4']);
    expect(stats.checksumsVerified).toBe(stats.blocksRead);
    const touched = new Set([...seen.reads, ...seen.ranges.map((range) => range.name)]);
    expect([...touched].sort()).toEqual([
      '000010.ldb',
      '000011.ldb',
      '000012.ldb',
      '000013.ldb',
      '000014.ldb',
      '000020.log',
      'CURRENT',
      'MANIFEST-000002',
    ]);
    // No table is read whole.
    expect(seen.reads.sort()).toEqual(['CURRENT', 'MANIFEST-000002']);
  });

  it('touches no table until a key is asked for', async () => {
    const seen = watched(memoryBedrockFiles(gameWorld().files, 'db/'));
    await LevelDb.open(seen.files, OPTIONS);
    expect(seen.ranges.every((range) => range.name.endsWith('.log'))).toBe(true);
  });
});

describe('bedrock/leveldb: levels, versions and deletions', () => {
  it('lets the newest write win across the log and levels 0 to 2', async () => {
    const files = buildDb({
      logNumber: 9,
      tables: [
        {
          number: 5,
          level: 2,
          writes: [put('a', 'a2', 1), put('b', 'b2', 2), put('c', 'c2', 3), put('d', 'd2', 4)],
        },
        { number: 6, level: 1, writes: [put('b', 'b1', 5), remove('c', 6)] },
        { number: 7, level: 0, writes: [put('a', 'a0-old', 7), put('e', 'e0', 8)] },
        { number: 8, level: 0, writes: [put('a', 'a0-new', 9), remove('e', 10)] },
      ],
      log: [
        [put('d', 'd-log', 11), put('f', 'f-log', 12)],
        [remove('f', 13), put('g', 'g-log', 14)],
      ],
    });
    const db = await openFolder(files);
    const got: Record<string, string | undefined> = {};
    for (const key of ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'])
      got[key] = asText(await db.get(text(key)));
    expect(got).toEqual({
      a: 'a0-new',
      b: 'b1',
      c: undefined,
      d: 'd-log',
      e: undefined,
      f: undefined,
      g: 'g-log',
      h: undefined,
    });
    expect(
      (await collect(db)).map((entry) => `${asText(entry.key)}=${asText(entry.value)}`),
    ).toEqual(['a=a0-new', 'b=b1', 'd=d-log', 'g=g-log']);
    expect(db.stats.lastSequence).toBe(14);
  });

  it('finds the newest version of a key whose versions run over several blocks', async () => {
    const writes: TestWrite[] = [put('a', 'a', 1)];
    for (let sequence = 2; sequence <= 9; sequence += 1)
      writes.push(put('k', `k${sequence}`, sequence));
    writes.push(put('z', 'z', 10));
    for (const blockEntries of [1, 2, 3]) {
      const db = await openFolder(
        buildDb({ tables: [{ number: 5, level: 1, writes, blockEntries }] }),
      );
      expect(asText(await db.get(text('k')))).toBe('k9');
      expect(asText(await db.get(text('z')))).toBe('z');
      expect(await db.get(text('j'))).toBeUndefined();
      expect(await db.get(text('l'))).toBeUndefined();
      expect((await collect(db)).map((entry) => asText(entry.value))).toEqual(['a', 'k9', 'z']);
    }
  });

  it("reads on into the next block when an index key is not the block's own last key", async () => {
    const writes: TestWrite[] = [];
    for (let i = 0; i < 40; i += 1)
      writes.push(put(`key${String(i).padStart(2, '0')}`, `v${i}`, i + 1));
    const db = await openFolder(
      buildDb({
        tables: [{ number: 5, level: 2, writes, blockEntries: 3, tightSeparators: true }],
      }),
    );
    await agrees(db, writes);
  });

  it('agrees with a model on random databases', async () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const random = seeded(seed);
      const pick = (n: number): number => Math.floor(random() * n);
      let sequence = 1;
      const phase = (count: number): TestWrite[] => {
        const writes: TestWrite[] = [];
        for (let i = 0; i < count; i += 1) {
          const key = Uint8Array.from({ length: 1 + pick(4) }, () => pick(5));
          const write: TestWrite = { key, sequence };
          if (pick(4) !== 0) write.value = Uint8Array.from({ length: pick(40) }, () => pick(256));
          writes.push(write);
          sequence += 1;
        }
        return writes;
      };
      const all: TestWrite[] = [];
      const tables: DbTableSpec[] = [];
      let number = 5;
      const table = (level: number, writes: TestWrite[]): void => {
        all.push(...writes);
        tables.push({
          number,
          level,
          writes,
          compression: [0, 2, 4][pick(3)] as number,
          blockEntries: 1 + pick(6),
          restartInterval: 1 + pick(4),
          tightSeparators: pick(2) === 0,
        });
        number += 1;
      };
      for (const group of byKeyRange(phase(120), 3)) table(2, group);
      for (const group of byKeyRange(phase(60), 2)) table(1, group);
      for (let i = 0; i < 3; i += 1) table(0, phase(30));
      const log = [phase(10), phase(1), phase(25)];
      all.push(...log.flat());
      const db = await openFolder(buildDb({ tables, log, logNumber: 50 }));
      await agrees(db, all);
    }
  });
});

describe('bedrock/leveldb: what it refuses, by name', () => {
  const simple = [put('a', '1', 1), put('b', '2', 2)];

  it('refuses a folder with no CURRENT, and one whose manifest is missing', async () => {
    expect(await rejection(openFolder(new Map()))).toBe('no-current');
    const files = buildDb({});
    files.delete('MANIFEST-000002');
    expect(await rejection(openFolder(files))).toBe('no-manifest');
    files.set('CURRENT', text('../../somewhere/else\n'));
    expect(await rejection(openFolder(files))).toBe('no-manifest');
  });

  it('refuses another key order, and says which', async () => {
    const files = buildDb({
      comparator: 'RocksDB.ReverseBytewise',
      tables: [{ number: 5, level: 0, writes: simple }],
    });
    await expect(openFolder(files)).rejects.toMatchObject({
      code: 'comparator',
      message: expect.stringContaining('RocksDB.ReverseBytewise'),
    });
  });

  it('refuses a manifest with a field it does not know, and one that names no key order', async () => {
    const files = buildDb({});
    files.set(
      'MANIFEST-000002',
      buildManifest([{ comparator: LEVELDB_BYTEWISE_COMPARATOR }, { unknownTag: 8 }]),
    );
    expect(await rejection(openFolder(files))).toBe('bad-manifest');
    files.set('MANIFEST-000002', buildManifest([{ logNumber: 4 }]));
    expect(await rejection(openFolder(files))).toBe('bad-manifest');
  });

  it('refuses a database whose listed table is not in the folder', async () => {
    const files = buildDb({ tables: [{ number: 5, level: 0, writes: simple }] });
    files.delete('000005.ldb');
    expect(await rejection(openFolder(files))).toBe('missing-table');
  });

  it('refuses Snappy by name, and any other compression type', async () => {
    const snappy = await openFolder(
      buildDb({ tables: [{ number: 5, level: 0, writes: simple, compression: 1 }] }),
    );
    await expect(snappy.get(text('a'))).rejects.toMatchObject({
      code: 'compression',
      message: expect.stringContaining('Snappy'),
    });
    await expect(collect(snappy)).rejects.toMatchObject({ code: 'compression' });
    const other = await openFolder(
      buildDb({ tables: [{ number: 5, level: 0, writes: simple, compression: 7 }] }),
    );
    expect(await rejection(other.get(text('a')))).toBe('compression');
  });

  it('refuses a block that does not match its checksum, unless told not to check', async () => {
    const files = buildDb({
      tables: [
        { number: 5, level: 0, writes: simple, compression: 0, blockEntries: 1, breakChecksum: 1 },
      ],
    });
    const db = await openFolder(files);
    expect(asText(await db.get(text('a')))).toBe('1');
    expect(await rejection(db.get(text('b')))).toBe('checksum');
    expect(await rejection(collect(db))).toBe('checksum');
    const unchecked = await openFolder(files, { verifyChecksums: false });
    expect(asText(await unchecked.get(text('b')))).toBe('2');
    expect(unchecked.stats.checksumsVerified).toBe(0);
  });

  it('refuses a table that is not one, cut short or with damaged blocks, and never with another error', async () => {
    const files = buildDb({ tables: [{ number: 5, level: 0, writes: simple, compression: 4 }] });
    const whole = files.get('000005.ldb') as Uint8Array;
    const codes = new Set<string>();
    for (let at = 0; at < whole.length; at += 1) {
      const damaged = whole.slice();
      damaged[at] = (damaged[at] as number) ^ 0x55;
      files.set('000005.ldb', damaged);
      const db = await openFolder(files);
      try {
        await db.get(text('a'));
        await collect(db);
      } catch (thrown) {
        codes.add(await rejection(Promise.reject(thrown)));
      }
    }
    expect([...codes].sort()).toEqual(['bad-table', 'checksum']);
    // The manifest gives the table's size: a file that has lost its end has no footer there.
    files.set('000005.ldb', whole.subarray(0, whole.length - 10));
    expect(await rejection((await openFolder(files)).get(text('a')))).toBe('bad-table');
    files.set('000005.ldb', new Uint8Array(0));
    expect(await rejection((await openFolder(files)).get(text('a')))).toBe('bad-table');
  });

  it('refuses a block larger than its limit and logs larger than theirs', async () => {
    const big = [{ key: text('a'), value: new Uint8Array(5000), sequence: 1 }];
    const db = await openFolder(
      buildDb({ tables: [{ number: 5, level: 0, writes: big, compression: 0 }] }),
      {
        maxBlockBytes: 1000,
      },
    );
    expect(await rejection(db.get(text('a')))).toBe('too-large');
    expect(await rejection(openFolder(buildDb({ log: [big] }), { maxLogBytes: 1000 }))).toBe(
      'too-large',
    );
    expect(
      asText(
        await (await openFolder(buildDb({ log: [simple] }), { maxLogBytes: 1000 })).get(text('b')),
      ),
    ).toBe('2');
  });

  it('turns a failing file call into a refusal', async () => {
    const files = buildDb({ tables: [{ number: 5, level: 0, writes: simple }] });
    const inner = memoryBedrockFiles(files);
    const failing: BedrockFiles = {
      list: () => inner.list(),
      read: (name) => inner.read(name),
      readRange: async (name, from, length) => {
        if (name.endsWith('.ldb')) throw new Error('EBUSY: the file is locked');
        return inner.readRange(name, from, length);
      },
    };
    const db = await LevelDb.open(failing, OPTIONS);
    await expect(db.get(text('a'))).rejects.toMatchObject({
      code: 'read-failed',
      message: expect.stringContaining('EBUSY'),
    });
    const noList: BedrockFiles = { ...failing, list: () => Promise.reject(new Error('EACCES')) };
    expect(await rejection(LevelDb.open(noList, OPTIONS))).toBe('read-failed');
  });

  it('stops when the caller says so', async () => {
    const writes: TestWrite[] = [];
    for (let i = 0; i < 3000; i += 1)
      writes.push(put(`k${String(i).padStart(5, '0')}`, 'v', i + 1));
    const db = await openFolder(
      buildDb({ tables: [{ number: 5, level: 1, writes, blockEntries: 64 }] }),
    );
    const signal = { aborted: false };
    let seen = 0;
    const run = (async () => {
      for await (const _ of db.entries(signal)) {
        seen += 1;
        if (seen === 10) signal.aborted = true;
      }
    })();
    expect(await rejection(run)).toBe('cancelled');
    expect(seen).toBeLessThan(3000);
  });
});

describe('bedrock/leveldb: logs', () => {
  const batches: TestWrite[][] = [
    [put('a', '1', 1), put('b', '2', 2)],
    [{ key: text('big'), value: new Uint8Array(70_000).fill(7), sequence: 3 }],
    [put('c', '3', 4), remove('a', 5)],
  ];

  it('replays batches in order, a record in fragments over several blocks among them', async () => {
    const db = await openFolder(buildDb({ log: batches }));
    expect(await db.get(text('a'))).toBeUndefined();
    expect(asText(await db.get(text('b')))).toBe('2');
    expect((await db.get(text('big')))?.length).toBe(70_000);
    expect(asText(await db.get(text('c')))).toBe('3');
    expect(db.stats.logs).toEqual([
      { name: '000004.log', bytes: expect.any(Number), batches: 3, records: 5, dropped: 0 },
    ]);
  });

  it('ends a log at a truncated last record, at any length, keeping the writes before it', async () => {
    const files = buildDb({ log: batches });
    const whole = files.get('000004.log') as Uint8Array;
    const first = buildLog([batches[0] as TestWrite[]]).length;
    for (let length = 0; length < whole.length; length += length < 200 ? 1 : 997) {
      files.set('000004.log', whole.subarray(0, length));
      const db = await openFolder(files);
      const kept = (await collect(db)).length;
      if (length < first) expect(kept).toBe(0);
      else {
        // The first batch is whole; the third is not, so its deletion of "a" has not happened.
        expect(asText(await db.get(text('a')))).toBe('1');
        expect(asText(await db.get(text('b')))).toBe('2');
        if (length > first) expect(db.stats.logs[0]?.dropped).toBeGreaterThan(0);
      }
    }
  });

  it('drops a damaged stretch of a log and nothing more than its block', async () => {
    const files = buildDb({ log: batches });
    const damaged = (files.get('000004.log') as Uint8Array).slice();
    // Inside the first fragment of the large record: the rest of the first block is lost.
    damaged[100] = (damaged[100] as number) ^ 0xff;
    files.set('000004.log', damaged);
    const db = await openFolder(files);
    expect(asText(await db.get(text('b')))).toBe('2');
    expect(await db.get(text('big'))).toBeUndefined();
    // The third batch lies in a later block, whole.
    expect(asText(await db.get(text('c')))).toBe('3');
    expect(db.stats.logs[0]?.dropped).toBeGreaterThan(0);
  });

  it("replays the logs at or after the manifest's log number, oldest first", async () => {
    const files = buildDb({ logNumber: 6, log: [[put('a', 'six', 5)]] });
    files.set('000007.log', buildLog([[put('a', 'seven', 6), put('b', 'seven', 7)]]));
    files.set('000005.log', buildLog([[put('a', 'five', 9), put('z', 'five', 10)]]));
    const db = await openFolder(files);
    expect(asText(await db.get(text('a')))).toBe('seven');
    expect(asText(await db.get(text('b')))).toBe('seven');
    expect(await db.get(text('z'))).toBeUndefined();
    expect(db.stats.logs.map((log) => log.name)).toEqual(['000006.log', '000007.log']);
    expect(db.stats.ignoredFiles).toEqual(['000005.log']);
  });
});

describe('bedrock/leveldb: a table as large as the world', () => {
  it('reads a 1 GB table by its footer, its index and one block at a time, never whole', async () => {
    const writes: TestWrite[] = [];
    for (let i = 0; i < 256; i += 1) {
      writes.push({
        key: text(`key${String(i).padStart(3, '0')}`),
        value: new Uint8Array(300).fill(i),
        sequence: i + 1,
      });
    }
    // Sixteen data blocks, each at a multiple of 64 MiB: the file is a little over 1 GiB.
    const built = buildTable(writes, { blockEntries: 16, spread: 64 * MIB, compression: 4 });
    expect(built.dataBlocks).toBe(16);
    expect(built.file.size).toBeGreaterThan(1024 * MIB);
    const small = new Map<string, Uint8Array>([
      ['CURRENT', text('MANIFEST-000002\n')],
      [
        'MANIFEST-000002',
        buildManifest([
          { comparator: LEVELDB_BYTEWISE_COMPARATOR, logNumber: 4, nextFile: 9, lastSequence: 256 },
          {
            added: [
              {
                level: 2,
                number: 5,
                size: built.file.size,
                smallest: built.smallest,
                largest: built.largest,
              },
            ],
          },
        ]),
      ],
    ]);
    const ranges: { from: number; length: number }[] = [];
    const files: BedrockFiles = {
      list: async () => ['CURRENT', 'MANIFEST-000002', '000005.ldb'],
      read: async (name) => {
        const bytes = small.get(name);
        if (bytes === undefined)
          throw new Error(`the test's table must never be read whole (${name})`);
        return bytes;
      },
      readRange: async (name, from, length) => {
        if (name !== '000005.ldb') throw new Error(`no ranges of ${name} are expected`);
        ranges.push({ from, length });
        return sparseRange(built.file, from, length);
      },
    };
    const db = await LevelDb.open(files, OPTIONS);
    expect(ranges.length).toBe(0);

    // One key: the footer, the index and one data block.
    expect((await db.get(text('key200')))?.[0]).toBe(200);
    expect(ranges.length).toBe(3);
    // The same block again comes from the cache.
    expect((await db.get(text('key201')))?.[0]).toBe(201);
    expect(ranges.length).toBe(3);
    expect(db.stats.cacheHits).toBe(1);
    expect(await db.get(text('key2000'))).toBeUndefined();
    expect(await db.get(text('zzz'))).toBeUndefined();

    ranges.length = 0;
    const listed = await collect(db);
    expect(listed.length).toBe(256);
    expect(listed.every((entry, i) => entry.value[0] === i && entry.value.length === 300)).toBe(
      true,
    );
    // Sixteen data blocks, one range each.
    expect(ranges.length).toBe(16);
    const most = Math.max(...ranges.map((range) => range.length));
    expect(most).toBeLessThan(8 * 1024);
    expect(db.stats.tableBytesRead).toBeLessThan(64 * 1024);
    // The blocks lie over the whole gigabyte.
    expect(Math.max(...ranges.map((range) => range.from))).toBeGreaterThan(900 * MIB);
  });

  it('keeps no more blocks than its cache is told to', async () => {
    const writes: TestWrite[] = [];
    for (let i = 0; i < 64; i += 1)
      writes.push(put(`k${String(i).padStart(2, '0')}`, `v${i}`, i + 1));
    const files = buildDb({ tables: [{ number: 5, level: 1, writes, blockEntries: 4 }] });
    const seen = watched(memoryBedrockFiles(files));
    const db = await LevelDb.open(seen.files, { ...OPTIONS, cacheBlocks: 2 });
    const blockOf = (i: number): Promise<Uint8Array | undefined> =>
      db.get(text(`k${String(i).padStart(2, '0')}`));
    await blockOf(0);
    await blockOf(4);
    const before = seen.ranges.length;
    await blockOf(1);
    await blockOf(5);
    expect(seen.ranges.length).toBe(before);
    // A third block pushes the least recently used one out.
    await blockOf(8);
    await blockOf(5);
    expect(seen.ranges.length).toBe(before + 1);
    await blockOf(0);
    expect(seen.ranges.length).toBe(before + 2);
    expect(flatten(buildTable(writes).file).length).toBeGreaterThan(0);
  });
});
