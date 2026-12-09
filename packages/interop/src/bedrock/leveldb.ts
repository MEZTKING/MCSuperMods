/**
 * A read-only LevelDB reader of our own, for a Bedrock world's `db/` folder (ADR 0146 A7).
 *
 * Written from LevelDB's public format documents (the log format, the table format and the
 * description of version edits in google/leveldb's `doc/`), not from any implementation. It
 * reads `CURRENT`, the manifest it names, the tables the manifest lists (anything else in the
 * folder is left over and ignored) and the write-ahead logs that are not yet in a table. Blocks
 * are stored plain (type 0), as zlib (type 2) or as raw deflate (type 4), the three Bedrock
 * writes; Snappy and any key order but the bytewise one are refused by name.
 *
 * It never writes, never deletes and never makes a `LOCK`. A table is read by ranges (its
 * footer, its index and one data block at a time), never whole: a compacted world is one table
 * as large as the world. Files and inflate are injected, so the same code reads a folder
 * through `@msm/interop/node` and a database held in memory by a test.
 *
 * @packageDocumentation
 */

import { inflateSync, unzlibSync } from 'fflate';
import { BedrockReadError, type BedrockStopSignal, checkStop } from './errors';

/**
 * The files of one folder, as the reader needs them. Names are plain file names, never paths.
 * `read` and `readRange` are only called for names `list` gave.
 */
export interface BedrockFiles {
  /** The names of the files in the folder (not of its subfolders or their files). */
  list(): Promise<string[]>;
  /** A whole file. Only small files are read this way (`CURRENT`, the manifest, `level.dat`). */
  read(name: string): Promise<Uint8Array>;
  /**
   * Up to `length` bytes of a file from offset `from`: fewer when the file ends first, none at
   * or past its end.
   */
  readRange(name: string, from: number, length: number): Promise<Uint8Array>;
  /** Lets go of whatever the adapter holds open. Optional. */
  close?(): Promise<void>;
}

/** Inflate, injected: `raw` is true for raw deflate (block type 4), false for zlib (type 2). */
export type BedrockInflate = (bytes: Uint8Array, raw: boolean) => Uint8Array;

/** The default {@link BedrockInflate}, over fflate. */
export const fflateBedrockInflate: BedrockInflate = (bytes, raw) =>
  raw ? inflateSync(bytes) : unzlibSync(bytes);

/** Options of {@link LevelDb.open}. */
export interface LevelDbOptions {
  inflate: BedrockInflate;
  /**
   * Check each table block's CRC-32C before using it. On unless `false`; logs and the manifest
   * are always checked, since a torn tail is how a log normally ends after a crash.
   */
  verifyChecksums?: boolean;
  /** How many inflated blocks {@link LevelDb.get} keeps (16 when left out; 0 keeps none). */
  cacheBlocks?: number;
  /** The largest stored block read, in bytes (64 MiB when left out); a larger one is refused. */
  maxBlockBytes?: number;
  /** The most log bytes replayed into memory (256 MiB when left out); more is refused. */
  maxLogBytes?: number;
}

/** What {@link LevelDb.stats} tells about the database and the reads so far. */
export interface LevelDbStats {
  manifest: string;
  comparator: string;
  logNumber: number;
  lastSequence: number;
  /** The live tables, by level then number. */
  tables: { level: number; number: number; size: number }[];
  /** The logs replayed: `dropped` counts records lost to a torn or broken stretch. */
  logs: { name: string; bytes: number; batches: number; records: number; dropped: number }[];
  /** Files in the folder that the manifest does not name: left over, never read. */
  ignoredFiles: string[];
  /** Blocks read by compression type (`0`, `2`, `4`). */
  blocksByCompression: Record<string, number>;
  blocksRead: number;
  /** Bytes asked of `readRange` for tables. */
  tableBytesRead: number;
  checksumsVerified: number;
  cacheHits: number;
}

/** One live key and its newest value. The value is a view into a block: copy it to keep it. */
export type LevelDbEntry = [key: Uint8Array, value: Uint8Array];

/** The one key order Bedrock's databases use. */
export const LEVELDB_BYTEWISE_COMPARATOR = 'leveldb.BytewiseComparator';

const TYPE_DELETION = 0;
const TYPE_VALUE = 1;
const LOG_BLOCK = 32768;
const LOG_HEADER = 7;
const LOG_READ = LOG_BLOCK * 128;
const FOOTER = 48;
const BLOCK_TRAILER = 5;
const MAGIC_LOW = 0x8b80fb57;
const MAGIC_HIGH = 0xdb477524;
const MIB = 1024 * 1024;

// ---------------------------------------------------------------------------------------------
// Bytes

function u32(bytes: Uint8Array, at: number): number {
  return (
    ((bytes[at] as number) |
      ((bytes[at + 1] as number) << 8) |
      ((bytes[at + 2] as number) << 16) |
      ((bytes[at + 3] as number) << 24)) >>>
    0
  );
}

/**
 * A varint as a number. File offsets and sequence numbers stay far under 2^53; one that would
 * not is a broken file.
 */
function varint(bytes: Uint8Array, at: number, what: string): [value: number, next: number] {
  let value = 0;
  let scale = 1;
  let pos = at;
  for (let i = 0; i < 8; i += 1) {
    if (pos >= bytes.length) break;
    const byte = bytes[pos] as number;
    pos += 1;
    value += (byte & 0x7f) * scale;
    if ((byte & 0x80) === 0) return [value, pos];
    scale *= 128;
  }
  throw new BedrockReadError('bad-block', `A number in ${what} is cut short or too large.`);
}

/** Byte order, as LevelDB's bytewise comparator has it. */
export function compareBytes(a: Uint8Array, b: Uint8Array): number {
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i += 1) {
    const d = (a[i] as number) - (b[i] as number);
    if (d !== 0) return d;
  }
  return a.length - b.length;
}

/** A key as a string usable in a `Map` (one character a byte). */
function keyString(key: Uint8Array): string {
  let out = '';
  for (let i = 0; i < key.length; i += 1) out += String.fromCharCode(key[i] as number);
  return out;
}

let crcTable: Uint32Array | undefined;

/** CRC-32C (Castagnoli) of the parts, "masked" the way LevelDB stores it. */
export function maskedCrc32c(...parts: Uint8Array[]): number {
  if (crcTable === undefined) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n += 1) {
      let c = n;
      for (let k = 0; k < 8; k += 1) c = c & 1 ? (c >>> 1) ^ 0x82f63b78 : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  const table = crcTable;
  let crc = 0xffffffff;
  for (const part of parts) {
    for (let i = 0; i < part.length; i += 1) {
      crc = (table[(crc ^ (part[i] as number)) & 0xff] as number) ^ (crc >>> 8);
    }
  }
  crc = (crc ^ 0xffffffff) >>> 0;
  return (((crc >>> 15) | (crc << 17)) + 0xa282ead8) >>> 0;
}

// ---------------------------------------------------------------------------------------------
// The log format (the write-ahead logs and the manifest share it)

interface LogRead {
  records: Uint8Array[];
  /** Records or fragments lost to a broken stretch or a torn tail. */
  dropped: number;
}

/**
 * The records of a file in LevelDB's log format: 32 KiB blocks of fragments, each with a
 * checksum, a length and a type (whole, first, middle, last). A fragment that is cut short, has
 * a wrong checksum or does not fit its block loses the rest of its block and nothing more, which
 * is what the library itself does when it opens a database after a crash.
 */
function readLogRecords(file: Uint8Array): LogRead {
  const records: Uint8Array[] = [];
  let dropped = 0;
  let parts: Uint8Array[] | undefined;
  let pos = 0;
  while (pos < file.length) {
    const left = LOG_BLOCK - (pos % LOG_BLOCK);
    if (left < LOG_HEADER) {
      pos += left;
      continue;
    }
    if (pos + LOG_HEADER > file.length) {
      dropped += 1;
      break;
    }
    const crc = u32(file, pos);
    const length = (file[pos + 4] as number) | ((file[pos + 5] as number) << 8);
    const type = file[pos + 6] as number;
    if (type === 0 && length === 0) {
      // Zero bytes of a file made longer ahead of its writes: nothing more in this block.
      pos += left;
      continue;
    }
    if (LOG_HEADER + length > left || pos + LOG_HEADER + length > file.length) {
      dropped += 1;
      parts = undefined;
      pos += left;
      continue;
    }
    const data = file.subarray(pos + LOG_HEADER, pos + LOG_HEADER + length);
    if (maskedCrc32c(file.subarray(pos + 6, pos + 7), data) !== crc) {
      dropped += 1;
      parts = undefined;
      pos += left;
      continue;
    }
    pos += LOG_HEADER + length;
    if (type === 1) {
      records.push(data);
      parts = undefined;
    } else if (type === 2) {
      parts = [data];
    } else if (type === 3 && parts !== undefined) {
      parts.push(data);
    } else if (type === 4 && parts !== undefined) {
      parts.push(data);
      let size = 0;
      for (const part of parts) size += part.length;
      const whole = new Uint8Array(size);
      let at = 0;
      for (const part of parts) {
        whole.set(part, at);
        at += part.length;
      }
      records.push(whole);
      parts = undefined;
    } else {
      dropped += 1;
    }
  }
  if (parts !== undefined) dropped += 1;
  return { records, dropped };
}

// ---------------------------------------------------------------------------------------------
// The manifest

interface TableMeta {
  level: number;
  number: number;
  size: number;
  /** The smallest and largest user keys the table holds. */
  smallest: Uint8Array;
  largest: Uint8Array;
}

interface Version {
  comparator: string;
  logNumber: number;
  prevLogNumber: number;
  lastSequence: number;
  tables: Map<number, TableMeta>;
}

function userKey(internal: Uint8Array): Uint8Array {
  return internal.subarray(0, Math.max(0, internal.length - 8));
}

/** Replays a manifest's version edits into the set of live tables. */
function readManifest(file: Uint8Array, name: string): Version {
  const version: Version = {
    comparator: '',
    logNumber: 0,
    prevLogNumber: 0,
    lastSequence: 0,
    tables: new Map(),
  };
  const what = `the manifest ${name}`;
  const slice = (bytes: Uint8Array, at: number): [Uint8Array, number] => {
    const [length, next] = varint(bytes, at, what);
    if (next + length > bytes.length) {
      throw new BedrockReadError('bad-manifest', `A version edit in ${what} is cut short.`);
    }
    return [bytes.subarray(next, next + length), next + length];
  };
  try {
    for (const record of readLogRecords(file).records) {
      const deleted: { level: number; number: number }[] = [];
      const added: TableMeta[] = [];
      let pos = 0;
      while (pos < record.length) {
        let tag: number;
        [tag, pos] = varint(record, pos, what);
        if (tag === 1) {
          let text: Uint8Array;
          [text, pos] = slice(record, pos);
          version.comparator = keyString(text);
        } else if (tag === 2) [version.logNumber, pos] = varint(record, pos, what);
        else if (tag === 9) [version.prevLogNumber, pos] = varint(record, pos, what);
        else if (tag === 3) [, pos] = varint(record, pos, what);
        else if (tag === 4) [version.lastSequence, pos] = varint(record, pos, what);
        else if (tag === 5) {
          [, pos] = varint(record, pos, what);
          [, pos] = slice(record, pos);
        } else if (tag === 6) {
          let level: number;
          let number: number;
          [level, pos] = varint(record, pos, what);
          [number, pos] = varint(record, pos, what);
          deleted.push({ level, number });
        } else if (tag === 7) {
          let level: number;
          let number: number;
          let size: number;
          let smallest: Uint8Array;
          let largest: Uint8Array;
          [level, pos] = varint(record, pos, what);
          [number, pos] = varint(record, pos, what);
          [size, pos] = varint(record, pos, what);
          [smallest, pos] = slice(record, pos);
          [largest, pos] = slice(record, pos);
          added.push({
            level,
            number,
            size,
            smallest: userKey(smallest),
            largest: userKey(largest),
          });
        } else {
          throw new BedrockReadError(
            'bad-manifest',
            `A version edit in ${what} has a field this reader does not know (${tag}).`,
          );
        }
      }
      // An edit that moves a table to another level deletes and adds the same number.
      for (const gone of deleted) {
        if (version.tables.get(gone.number)?.level === gone.level) {
          version.tables.delete(gone.number);
        }
      }
      for (const meta of added) version.tables.set(meta.number, meta);
    }
  } catch (thrown) {
    if (thrown instanceof BedrockReadError && thrown.code === 'bad-block') {
      throw new BedrockReadError('bad-manifest', thrown.message);
    }
    throw thrown;
  }
  return version;
}

// ---------------------------------------------------------------------------------------------
// Blocks and tables

interface Entry {
  /** The user key (the stored key without its 8-byte trailer). */
  key: Uint8Array;
  sequence: number;
  type: number;
  value: Uint8Array;
}

/** Walks the key and value pairs of one block; keys are stored as a prefix of the one before. */
class BlockCursor {
  private readonly block: Uint8Array;
  private readonly end: number;
  private pos = 0;
  private previous: Uint8Array = new Uint8Array(0);
  key: Uint8Array = this.previous;
  value: Uint8Array = this.previous;

  constructor(block: Uint8Array) {
    if (block.length < 4) {
      throw new BedrockReadError('bad-block', 'A block of a table is shorter than its footer.');
    }
    const restarts = u32(block, block.length - 4);
    const end = block.length - 4 - restarts * 4;
    if (end < 0) {
      throw new BedrockReadError('bad-block', 'A block of a table has a broken restart list.');
    }
    this.block = block;
    this.end = end;
  }

  /** Moves to the next pair; false at the end of the block. */
  next(): boolean {
    const { block, end } = this;
    if (this.pos >= end) return false;
    const what = 'a block of a table';
    const [shared, afterShared] = varint(block, this.pos, what);
    const [unshared, afterUnshared] = varint(block, afterShared, what);
    const [valueLength, start] = varint(block, afterUnshared, what);
    let pos = start;
    if (shared > this.previous.length || pos + unshared + valueLength > end) {
      throw new BedrockReadError('bad-block', 'An entry of a table runs past its block.');
    }
    const key = new Uint8Array(shared + unshared);
    key.set(this.previous.subarray(0, shared));
    key.set(block.subarray(pos, pos + unshared), shared);
    pos += unshared;
    this.key = key;
    this.value = block.subarray(pos, pos + valueLength);
    this.previous = key;
    this.pos = pos + valueLength;
    return true;
  }
}

function entryOf(internal: Uint8Array, value: Uint8Array): Entry {
  const at = internal.length - 8;
  if (at < 0) {
    throw new BedrockReadError('bad-table', 'A key of a table is shorter than its trailer.');
  }
  const low = u32(internal, at);
  const high = u32(internal, at + 4);
  return {
    key: internal.subarray(0, at),
    type: low & 0xff,
    sequence: high * 0x1000000 + (low >>> 8),
    value,
  };
}

/** Order of entries: user key ascending, then newest (highest sequence) first. */
function compareEntries(a: Entry, b: Entry): number {
  return compareBytes(a.key, b.key) || b.sequence - a.sequence;
}

interface BlockHandle {
  /** The user part of the index's separator key: at or after the block's last key. */
  lastKey: Uint8Array;
  offset: number;
  size: number;
}

interface Table {
  meta: TableMeta;
  name: string;
  index: BlockHandle[];
}

/** One sorted run of entries; `next` is only a promise when a block has to be read. */
interface Run {
  next(): Entry | undefined | Promise<Entry | undefined>;
}

// ---------------------------------------------------------------------------------------------
// The database

/** A Bedrock world's LevelDB database, opened read-only. */
export class LevelDb {
  private readonly files: BedrockFiles;
  private readonly inflate: BedrockInflate;
  private readonly verify: boolean;
  private readonly cacheBlocks: number;
  private readonly maxBlockBytes: number;
  private readonly version: Version;
  private readonly tableNames = new Map<number, string>();
  private readonly tables = new Map<number, Promise<Table>>();
  /** Writes still only in the logs: the newest for each key. */
  private readonly memory = new Map<string, Entry>();
  /** The last blocks inflated for point reads, oldest first. */
  private readonly cache = new Map<string, Uint8Array>();
  private readonly logStats: LevelDbStats['logs'] = [];
  private readonly ignored: string[] = [];
  private readonly manifestName: string;
  private lastSequence: number;
  private readonly blocksByCompression: Record<string, number> = {};
  private blocksRead = 0;
  private tableBytesRead = 0;
  private checksumsVerified = 0;
  private cacheHits = 0;

  private constructor(
    files: BedrockFiles,
    options: LevelDbOptions,
    manifestName: string,
    version: Version,
  ) {
    this.files = files;
    this.inflate = options.inflate;
    this.verify = options.verifyChecksums !== false;
    this.cacheBlocks = Math.max(0, options.cacheBlocks ?? 16);
    this.maxBlockBytes = options.maxBlockBytes ?? 64 * MIB;
    this.manifestName = manifestName;
    this.version = version;
    this.lastSequence = version.lastSequence;
  }

  /**
   * Opens the database in a `db/` folder: reads `CURRENT` and the manifest and replays the logs
   * into memory. No table is touched until a key is asked for.
   *
   * @throws BedrockReadError `no-current`, `no-manifest`, `bad-manifest`, `comparator`,
   *   `missing-table`, `too-large` (the logs) or `read-failed` (a file call failed).
   */
  static async open(files: BedrockFiles, options: LevelDbOptions): Promise<LevelDb> {
    const names = await io(() => files.list());
    if (!names.includes('CURRENT')) {
      throw new BedrockReadError(
        'no-current',
        'This folder has no db/CURRENT, so it holds no Bedrock world database.',
      );
    }
    const manifestName = keyString(await io(() => files.read('CURRENT'))).trim();
    if (!/^MANIFEST-\d+$/.test(manifestName) || !names.includes(manifestName)) {
      throw new BedrockReadError(
        'no-manifest',
        'The world database names a manifest file that is not in its folder.',
      );
    }
    const version = readManifest(await io(() => files.read(manifestName)), manifestName);
    if (version.comparator !== LEVELDB_BYTEWISE_COMPARATOR) {
      throw new BedrockReadError(
        version.comparator === '' ? 'bad-manifest' : 'comparator',
        version.comparator === ''
          ? 'The world database’s manifest names no key order.'
          : `The world database orders its keys with "${version.comparator}", which MSM cannot read.`,
      );
    }
    const db = new LevelDb(files, options, manifestName, version);
    const logs: { name: string; number: number }[] = [];
    for (const name of names) {
      const match = /^(\d+)\.(ldb|sst|log)$/.exec(name);
      if (match === null) {
        if (name !== 'CURRENT' && name !== manifestName) db.ignored.push(name);
        continue;
      }
      const number = Number(match[1]);
      if (match[2] === 'log') {
        if (number >= version.logNumber || number === version.prevLogNumber) {
          logs.push({ name, number });
        } else db.ignored.push(name);
      } else if (version.tables.has(number) && !db.tableNames.has(number)) {
        db.tableNames.set(number, name);
      } else db.ignored.push(name);
    }
    for (const meta of version.tables.values()) {
      if (!db.tableNames.has(meta.number)) {
        throw new BedrockReadError(
          'missing-table',
          `The world database lists a table file (number ${meta.number}) that is not in its folder.`,
        );
      }
    }
    db.ignored.sort();
    let budget = options.maxLogBytes ?? 256 * MIB;
    for (const log of logs.sort((a, b) => a.number - b.number)) {
      const bytes = await db.readLog(log.name, budget);
      budget -= bytes.length;
      db.replay(log.name, bytes);
    }
    return db;
  }

  /** A log file, read by ranges so one too large to hold is refused before it is all read. */
  private async readLog(name: string, budget: number): Promise<Uint8Array> {
    const parts: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const part = await io(() => this.files.readRange(name, size, LOG_READ));
      if (part.length === 0) break;
      size += part.length;
      if (size > budget) {
        throw new BedrockReadError(
          'too-large',
          'This world’s database keeps more unsorted writes than MSM can hold in memory.',
        );
      }
      parts.push(part);
      if (part.length < LOG_READ) break;
    }
    if (parts.length === 1) return parts[0] as Uint8Array;
    const whole = new Uint8Array(size);
    let at = 0;
    for (const part of parts) {
      whole.set(part, at);
      at += part.length;
    }
    return whole;
  }

  /** Puts a log's write batches into the memory map, in order: a later write wins. */
  private replay(name: string, bytes: Uint8Array): void {
    const read = readLogRecords(bytes);
    let records = 0;
    let dropped = read.dropped;
    for (const batch of read.records) {
      if (batch.length < 12) {
        dropped += 1;
        continue;
      }
      let sequence = u32(batch, 4) * 0x100000000 + u32(batch, 0);
      const count = u32(batch, 8);
      let pos = 12;
      try {
        for (let i = 0; i < count; i += 1) {
          const type = batch[pos] as number;
          pos += 1;
          let length: number;
          [length, pos] = varint(batch, pos, 'a log');
          if (pos + length > batch.length) throw new RangeError('key');
          const key = batch.subarray(pos, pos + length);
          pos += length;
          let value = batch.subarray(0, 0);
          if (type === TYPE_VALUE) {
            [length, pos] = varint(batch, pos, 'a log');
            if (pos + length > batch.length) throw new RangeError('value');
            value = batch.subarray(pos, pos + length);
            pos += length;
          } else if (type !== TYPE_DELETION) throw new RangeError('type');
          this.memory.set(keyString(key), { key, sequence, type, value });
          if (sequence > this.lastSequence) this.lastSequence = sequence;
          sequence += 1;
          records += 1;
        }
      } catch {
        // A batch that does not hold what its count says: keep the writes before the break.
        dropped += 1;
      }
    }
    this.logStats.push({
      name,
      bytes: bytes.length,
      batches: read.records.length,
      records,
      dropped,
    });
  }

  /** What the database is made of and what has been read so far. */
  get stats(): LevelDbStats {
    return {
      manifest: this.manifestName,
      comparator: this.version.comparator,
      logNumber: this.version.logNumber,
      lastSequence: this.lastSequence,
      tables: [...this.version.tables.values()]
        .map(({ level, number, size }) => ({ level, number, size }))
        .sort((a, b) => a.level - b.level || a.number - b.number),
      logs: this.logStats.map((log) => ({ ...log })),
      ignoredFiles: [...this.ignored],
      blocksByCompression: { ...this.blocksByCompression },
      blocksRead: this.blocksRead,
      tableBytesRead: this.tableBytesRead,
      checksumsVerified: this.checksumsVerified,
      cacheHits: this.cacheHits,
    };
  }

  /** Lets go of the files and the block cache. The database must not be read afterwards. */
  async close(): Promise<void> {
    this.cache.clear();
    this.tables.clear();
    await this.files.close?.();
  }

  private async range(name: string, from: number, length: number): Promise<Uint8Array> {
    this.tableBytesRead += length;
    return io(() => this.files.readRange(name, from, length));
  }

  /** One block of a table: read by range, checked, inflated. */
  private async readBlock(name: string, offset: number, size: number): Promise<Uint8Array> {
    if (size > this.maxBlockBytes) {
      throw new BedrockReadError(
        'too-large',
        `A block of the table ${name} is larger than MSM reads (${size} bytes).`,
      );
    }
    const stored = await this.range(name, offset, size + BLOCK_TRAILER);
    if (stored.length < size + BLOCK_TRAILER) {
      throw new BedrockReadError('bad-block', `A block of the table ${name} runs past its end.`);
    }
    const type = stored[size] as number;
    if (this.verify) {
      if (maskedCrc32c(stored.subarray(0, size + 1)) !== u32(stored, size + 1)) {
        throw new BedrockReadError(
          'checksum',
          `A block of the table ${name} does not match its checksum: the file is damaged.`,
        );
      }
      this.checksumsVerified += 1;
    }
    this.blocksRead += 1;
    this.blocksByCompression[type] = (this.blocksByCompression[type] ?? 0) + 1;
    const body = stored.subarray(0, size);
    if (type === 0) return body;
    if (type !== 2 && type !== 4) {
      throw new BedrockReadError(
        'compression',
        type === 1
          ? `The table ${name} is compressed with Snappy, which Bedrock worlds do not use and MSM does not read.`
          : `The table ${name} is compressed in a way MSM does not know (type ${type}).`,
      );
    }
    try {
      return this.inflate(body, type === 4);
    } catch {
      throw new BedrockReadError('bad-block', `A block of the table ${name} does not inflate.`);
    }
  }

  /** A block for a point read, through the cache. */
  private async cachedBlock(table: Table, handle: BlockHandle): Promise<Uint8Array> {
    if (this.cacheBlocks === 0) return this.readBlock(table.name, handle.offset, handle.size);
    const id = `${table.meta.number}:${handle.offset}`;
    const cached = this.cache.get(id);
    if (cached !== undefined) {
      this.cacheHits += 1;
      this.cache.delete(id);
      this.cache.set(id, cached);
      return cached;
    }
    const block = await this.readBlock(table.name, handle.offset, handle.size);
    this.cache.set(id, block);
    if (this.cache.size > this.cacheBlocks) {
      this.cache.delete(this.cache.keys().next().value as string);
    }
    return block;
  }

  /** A table's footer and index: the only parts held for as long as the database is open. */
  private table(number: number): Promise<Table> {
    let table = this.tables.get(number);
    if (table === undefined) {
      table = this.openTable(number);
      this.tables.set(number, table);
    }
    return table;
  }

  private async openTable(number: number): Promise<Table> {
    const meta = this.version.tables.get(number) as TableMeta;
    const name = this.tableNames.get(number) as string;
    if (meta.size < FOOTER) {
      throw new BedrockReadError('bad-table', `The table ${name} is shorter than its footer.`);
    }
    const footer = await this.range(name, meta.size - FOOTER, FOOTER);
    if (footer.length < FOOTER || u32(footer, 40) !== MAGIC_LOW || u32(footer, 44) !== MAGIC_HIGH) {
      throw new BedrockReadError(
        'bad-table',
        `The table ${name} does not end the way a LevelDB table does.`,
      );
    }
    let pos = 0;
    let indexOffset: number;
    let indexSize: number;
    try {
      // The first handle is the filter's (the metaindex block): not needed to read.
      [, pos] = varint(footer, pos, name);
      [, pos] = varint(footer, pos, name);
      [indexOffset, pos] = varint(footer, pos, name);
      [indexSize, pos] = varint(footer, pos, name);
    } catch {
      throw new BedrockReadError('bad-table', `The table ${name} has a broken footer.`);
    }
    if (indexOffset + indexSize + BLOCK_TRAILER > meta.size) {
      throw new BedrockReadError('bad-table', `The table ${name} has an index past its end.`);
    }
    const index: BlockHandle[] = [];
    const cursor = new BlockCursor(await this.readBlock(name, indexOffset, indexSize));
    while (cursor.next()) {
      const [offset, next] = varint(cursor.value, 0, name);
      const [size] = varint(cursor.value, next, name);
      index.push({ lastKey: userKey(cursor.key), offset, size });
    }
    return { meta, name, index };
  }

  /** The newest entry for a key in one table (a deletion included), by at most two block reads. */
  private async tableGet(number: number, key: Uint8Array): Promise<Entry | undefined> {
    const table = await this.table(number);
    const { index } = table;
    // The first block whose separator is at or after the key.
    let low = 0;
    let high = index.length;
    while (low < high) {
      const mid = (low + high) >> 1;
      if (compareBytes((index[mid] as BlockHandle).lastKey, key) < 0) low = mid + 1;
      else high = mid;
    }
    // A key's newest entry is the first in order. When the separator's user key equals the key,
    // the entries may start in the next block, so up to two blocks are looked at.
    for (let i = low; i < Math.min(low + 2, index.length); i += 1) {
      const cursor = new BlockCursor(await this.cachedBlock(table, index[i] as BlockHandle));
      while (cursor.next()) {
        const order = compareBytes(userKey(cursor.key), key);
        if (order === 0) return entryOf(cursor.key, cursor.value);
        if (order > 0) return undefined;
      }
    }
    return undefined;
  }

  /**
   * One key's value, or `undefined` when it is absent or deleted. The value is a view into a
   * cached block: copy it to change it.
   *
   * @throws BedrockReadError as {@link LevelDb.entries}.
   */
  async get(key: Uint8Array): Promise<Uint8Array | undefined> {
    let best: Entry | undefined = this.memory.get(keyString(key));
    if (best === undefined) {
      const byLevel = new Map<number, TableMeta[]>();
      for (const meta of this.version.tables.values()) {
        if (compareBytes(key, meta.smallest) < 0 || compareBytes(key, meta.largest) > 0) continue;
        const list = byLevel.get(meta.level);
        if (list === undefined) byLevel.set(meta.level, [meta]);
        else list.push(meta);
      }
      // Level 0 tables overlap, so the newest sequence among them wins. A deeper level holds
      // older data than the levels above it and its tables do not overlap, so the first level
      // that has the key answers.
      for (const level of [...byLevel.keys()].sort((a, b) => a - b)) {
        for (const meta of byLevel.get(level) as TableMeta[]) {
          const entry = await this.tableGet(meta.number, key);
          if (entry !== undefined && (best === undefined || entry.sequence > best.sequence)) {
            best = entry;
          }
        }
        if (best !== undefined) break;
      }
    }
    return best === undefined || best.type !== TYPE_VALUE ? undefined : best.value;
  }

  /** A table as a run: one block held at a time, never through the point-read cache. */
  private tableRun(number: number): Run {
    let table: Table | undefined;
    let at = 0;
    let cursor: BlockCursor | undefined;
    const load = async (): Promise<Entry | undefined> => {
      table ??= await this.table(number);
      for (;;) {
        if (cursor?.next() === true) return entryOf(cursor.key, cursor.value);
        const handle = table.index[at];
        if (handle === undefined) return undefined;
        at += 1;
        cursor = new BlockCursor(await this.readBlock(table.name, handle.offset, handle.size));
      }
    };
    return {
      next: () => (cursor?.next() === true ? entryOf(cursor.key, cursor.value) : load()),
    };
  }

  /**
   * Every live key with its newest value, in key order: a merge of the logs' writes, each level
   * 0 table and each deeper level read as one run. Memory stays at one block a run.
   *
   * @throws BedrockReadError `bad-table`, `bad-block`, `checksum`, `compression`, `too-large`,
   *   `read-failed`, or `cancelled` when `signal` fires.
   */
  async *entries(signal?: BedrockStopSignal): AsyncGenerator<LevelDbEntry, void, void> {
    checkStop(signal);
    const runs: Run[] = [];
    const memory = [...this.memory.values()].sort(compareEntries);
    let memoryAt = 0;
    runs.push({ next: () => memory[memoryAt++] });
    const byLevel = new Map<number, TableMeta[]>();
    for (const meta of this.version.tables.values()) {
      const list = byLevel.get(meta.level);
      if (list === undefined) byLevel.set(meta.level, [meta]);
      else list.push(meta);
    }
    for (const [level, metas] of byLevel) {
      if (level === 0) {
        for (const meta of metas) runs.push(this.tableRun(meta.number));
        continue;
      }
      const ordered = [...metas].sort((a, b) => compareBytes(a.smallest, b.smallest));
      let tableAt = 0;
      let current: Run | undefined;
      const next = async (): Promise<Entry | undefined> => {
        for (;;) {
          if (current === undefined) {
            const meta = ordered[tableAt];
            if (meta === undefined) return undefined;
            tableAt += 1;
            current = this.tableRun(meta.number);
          }
          const entry = await current.next();
          if (entry !== undefined) return entry;
          current = undefined;
        }
      };
      runs.push({
        // The open table's answer when it has one at hand, else on to the next table.
        next: () => {
          const entry = current?.next();
          if (entry === undefined) return next();
          return entry instanceof Promise ? entry.then((found) => found ?? next()) : entry;
        },
      });
    }
    const heads: (Entry | undefined)[] = [];
    for (const run of runs) heads.push(await run.next());
    let lastKey: Uint8Array | undefined;
    let sinceCheck = 0;
    for (;;) {
      let pick = -1;
      let best: Entry | undefined;
      for (let i = 0; i < heads.length; i += 1) {
        const head = heads[i];
        if (head === undefined) continue;
        if (best === undefined || compareEntries(head, best) < 0) {
          pick = i;
          best = head;
        }
      }
      if (best === undefined) break;
      const following = (runs[pick] as Run).next();
      heads[pick] = following instanceof Promise ? await following : following;
      sinceCheck += 1;
      if (sinceCheck === 1024) {
        sinceCheck = 0;
        checkStop(signal);
      }
      // An older version of the key just given (or just skipped as deleted).
      if (lastKey !== undefined && compareBytes(lastKey, best.key) === 0) continue;
      lastKey = best.key;
      if (best.type === TYPE_VALUE) yield [best.key, best.value];
    }
  }
}

/** Runs a file call; whatever it throws becomes `read-failed`. */
async function io<T>(call: () => Promise<T>): Promise<T> {
  try {
    return await call();
  } catch (thrown) {
    if (thrown instanceof BedrockReadError) throw thrown;
    const detail = thrown instanceof Error ? thrown.message : String(thrown);
    throw new BedrockReadError('read-failed', `A file of this world could not be read: ${detail}`);
  }
}
