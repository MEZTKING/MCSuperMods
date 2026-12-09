/**
 * B1139 spike, throwaway: a read-only LevelDB reader in TypeScript, for Bedrock's `db/` folder.
 *
 * Written from LevelDB's public format documents (`doc/log_format.md`, `doc/table_format.md`,
 * `doc/impl.md` in google/leveldb) and measured on databases written by Chunker and by Chunker's
 * own Java LevelDB library. No code is copied from any LevelDB implementation.
 *
 * What it reads: `CURRENT`, the `MANIFEST-*` descriptor (which tables are live, on which level),
 * `*.ldb`/`*.sst` tables (blocks stored raw, zlib with a header (type 2) or raw deflate (type 4);
 * Snappy (type 1) is refused by name), and the `*.log` write-ahead logs that are not yet in a
 * table. It never writes and never opens a file for writing.
 *
 * Pure over `DbFiles`: the caller gives the file names and their bytes, so the same code reads a
 * folder and a `.mcworld` zip held in memory. Inflate is injected for the same reason.
 */

/** The files of a `db/` folder. `read` is only called for names `list` returned. */
export interface DbFiles {
  list(): string[];
  read(name: string): Uint8Array;
}

/** zlib, injected: `raw` is true for LevelDB block type 4 (no header), false for type 2. */
export type Inflate = (bytes: Uint8Array, raw: boolean) => Uint8Array;

export type LevelDbErrorCode =
  | 'no-current'
  | 'no-manifest'
  | 'bad-manifest'
  | 'comparator'
  | 'missing-table'
  | 'bad-table'
  | 'bad-block'
  | 'checksum'
  | 'compression';

export class LevelDbError extends Error {
  readonly code: LevelDbErrorCode;
  constructor(code: LevelDbErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}

export interface OpenOptions {
  inflate: Inflate;
  /** Check every block's and log record's CRC-32C. Off by default: measured cost in the README. */
  verifyChecksums?: boolean;
  /** How many inflated blocks to keep for point reads (0, the default, keeps none). */
  cacheBlocks?: number;
}

export interface DbStats {
  manifest: string;
  comparator: string;
  logNumber: number;
  lastSequence: number;
  tables: { level: number; number: number; size: number }[];
  logs: { name: string; bytes: number; batches: number; records: number }[];
  /** Files in the folder that the manifest does not name (left over, never read). */
  ignoredFiles: string[];
  blocksByCompression: Record<string, number>;
  blocksRead: number;
  checksumsVerified: number;
  cacheHits: number;
}

const TYPE_DELETION = 0;
const TYPE_VALUE = 1;
const LOG_BLOCK = 32768;
const TABLE_MAGIC_LOW = 0x8b80fb57;
const TABLE_MAGIC_HIGH = 0xdb477524;

// ---------------------------------------------------------------------------------------------
// Bytes

function u32(bytes: Uint8Array, at: number): number {
  return (
    (bytes[at] | (bytes[at + 1] << 8) | (bytes[at + 2] << 16) | (bytes[at + 3] << 24)) >>> 0
  );
}

/** A varint of up to 64 bits as a number (file offsets and sequence numbers stay under 2^53). */
function varint(bytes: Uint8Array, at: number): [value: number, next: number] {
  let value = 0;
  let scale = 1;
  let pos = at;
  for (;;) {
    if (pos >= bytes.length) throw new LevelDbError('bad-block', 'a varint runs past the end');
    const byte = bytes[pos];
    pos += 1;
    value += (byte & 0x7f) * scale;
    if ((byte & 0x80) === 0) return [value, pos];
    scale *= 128;
  }
}

function compareBytes(a: Uint8Array, b: Uint8Array): number {
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i += 1) {
    if (a[i] !== b[i]) return a[i] - b[i];
  }
  return a.length - b.length;
}

/** A key as a string usable as a `Map` key (one character a byte). */
export function keyString(key: Uint8Array): string {
  let out = '';
  for (let i = 0; i < key.length; i += 1) out += String.fromCharCode(key[i]);
  return out;
}

let crcTable: Uint32Array | undefined;
/** CRC-32C (Castagnoli), as LevelDB stores it "masked". */
export function maskedCrc32c(parts: Uint8Array[]): number {
  if (crcTable === undefined) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n += 1) {
      let c = n;
      for (let k = 0; k < 8; k += 1) c = c & 1 ? (c >>> 1) ^ 0x82f63b78 : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  let crc = 0xffffffff;
  for (const part of parts) {
    for (let i = 0; i < part.length; i += 1) crc = crcTable[(crc ^ part[i]) & 0xff] ^ (crc >>> 8);
  }
  crc = (crc ^ 0xffffffff) >>> 0;
  return (((crc >>> 15) | (crc << 17)) + 0xa282ead8) >>> 0;
}

// ---------------------------------------------------------------------------------------------
// The log format (the write-ahead logs and the manifest share it)

interface LogRead {
  records: Uint8Array[];
  checksums: number;
}

function readLog(file: Uint8Array, verify: boolean, name: string): LogRead {
  const records: Uint8Array[] = [];
  let checksums = 0;
  let parts: Uint8Array[] | undefined;
  let pos = 0;
  while (pos < file.length) {
    const left = LOG_BLOCK - (pos % LOG_BLOCK);
    if (left < 7) {
      pos += left;
      continue;
    }
    if (pos + 7 > file.length) break;
    const crc = u32(file, pos);
    const length = file[pos + 4] | (file[pos + 5] << 8);
    const type = file[pos + 6];
    if (type === 0 && length === 0) {
      // Zero padding of a preallocated file: nothing more in this block.
      pos += left;
      continue;
    }
    if (pos + 7 + length > file.length) break; // A torn tail after a crash: stop, as LevelDB does.
    const data = file.subarray(pos + 7, pos + 7 + length);
    if (verify) {
      if (maskedCrc32c([file.subarray(pos + 6, pos + 7), data]) !== crc) {
        throw new LevelDbError('checksum', `${name}: a log record's checksum is wrong at ${pos}`);
      }
      checksums += 1;
    }
    pos += 7 + length;
    if (type === 1) {
      records.push(data);
      parts = undefined;
    } else if (type === 2) {
      parts = [data];
    } else if (type === 3) {
      parts?.push(data);
    } else if (type === 4 && parts !== undefined) {
      parts.push(data);
      const whole = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
      let at = 0;
      for (const part of parts) {
        whole.set(part, at);
        at += part.length;
      }
      records.push(whole);
      parts = undefined;
    }
  }
  return { records, checksums };
}

// ---------------------------------------------------------------------------------------------
// The manifest

interface TableMeta {
  level: number;
  number: number;
  size: number;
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

function readManifest(file: Uint8Array, verify: boolean, name: string): Version {
  const version: Version = {
    comparator: '',
    logNumber: 0,
    prevLogNumber: 0,
    lastSequence: 0,
    tables: new Map(),
  };
  const slice = (bytes: Uint8Array, at: number): [Uint8Array, number] => {
    const [length, next] = varint(bytes, at);
    return [bytes.subarray(next, next + length), next + length];
  };
  for (const record of readLog(file, verify, name).records) {
    let pos = 0;
    while (pos < record.length) {
      let tag: number;
      [tag, pos] = varint(record, pos);
      if (tag === 1) {
        let text: Uint8Array;
        [text, pos] = slice(record, pos);
        version.comparator = keyString(text);
      } else if (tag === 2) [version.logNumber, pos] = varint(record, pos);
      else if (tag === 9) [version.prevLogNumber, pos] = varint(record, pos);
      else if (tag === 3) [, pos] = varint(record, pos);
      else if (tag === 4) [version.lastSequence, pos] = varint(record, pos);
      else if (tag === 5) {
        [, pos] = varint(record, pos);
        [, pos] = slice(record, pos);
      } else if (tag === 6) {
        let number: number;
        [, pos] = varint(record, pos);
        [number, pos] = varint(record, pos);
        version.tables.delete(number);
      } else if (tag === 7) {
        const meta: TableMeta = {
          level: 0,
          number: 0,
          size: 0,
          smallest: new Uint8Array(),
          largest: new Uint8Array(),
        };
        [meta.level, pos] = varint(record, pos);
        [meta.number, pos] = varint(record, pos);
        [meta.size, pos] = varint(record, pos);
        [meta.smallest, pos] = slice(record, pos);
        [meta.largest, pos] = slice(record, pos);
        version.tables.set(meta.number, meta);
      } else {
        throw new LevelDbError('bad-manifest', `${name}: unknown tag ${tag} in a version edit`);
      }
    }
  }
  return version;
}

// ---------------------------------------------------------------------------------------------
// Tables

interface Entry {
  /** The user key (the internal key without its 8-byte trailer). */
  key: Uint8Array;
  sequence: number;
  type: number;
  value: Uint8Array;
}

function splitInternalKey(internal: Uint8Array): { key: Uint8Array; sequence: number; type: number } {
  const at = internal.length - 8;
  if (at < 0) throw new LevelDbError('bad-table', 'an internal key is shorter than 8 bytes');
  const low = u32(internal, at);
  const high = u32(internal, at + 4);
  return {
    key: internal.subarray(0, at),
    type: low & 0xff,
    sequence: high * 0x1000000 + (low >>> 8),
  };
}

/** Entries order: user key ascending, then newest (highest sequence) first. */
function compareEntries(a: Entry, b: Entry): number {
  return compareBytes(a.key, b.key) || b.sequence - a.sequence;
}

class Counters {
  blocksByCompression: Record<string, number> = {};
  blocksRead = 0;
  checksumsVerified = 0;
  /** The last blocks inflated, for point reads next to each other (a chunk's sub-chunks). */
  cache = new Map<string, Uint8Array>();
  cacheBlocks = 0;
  cacheHits = 0;
}

class Table {
  readonly meta: TableMeta;
  private readonly bytes: Uint8Array;
  private readonly options: OpenOptions;
  private readonly counters: Counters;
  private readonly name: string;
  /** The index block: for each data block its last key's user part and where the block is. */
  private readonly index: { lastKey: Uint8Array; offset: number; size: number }[] = [];

  constructor(meta: TableMeta, name: string, bytes: Uint8Array, options: OpenOptions, counters: Counters) {
    this.meta = meta;
    this.name = name;
    this.bytes = bytes;
    this.options = options;
    this.counters = counters;
    if (bytes.length < 48) throw new LevelDbError('bad-table', `${name} is shorter than a footer`);
    const footer = bytes.subarray(bytes.length - 48);
    if (u32(footer, 40) !== TABLE_MAGIC_LOW || u32(footer, 44) !== TABLE_MAGIC_HIGH) {
      throw new LevelDbError('bad-table', `${name} does not end with LevelDB's table magic`);
    }
    let pos = 0;
    [, pos] = varint(footer, pos); // the metaindex block (filters): not needed to read
    [, pos] = varint(footer, pos);
    let indexOffset: number;
    let indexSize: number;
    [indexOffset, pos] = varint(footer, pos);
    [indexSize, pos] = varint(footer, pos);
    for (const [key, value] of blockEntries(this.block(indexOffset, indexSize))) {
      const [offset, next] = varint(value, 0);
      const [size] = varint(value, next);
      // An index key is a separator: an internal key at or after the block's last key.
      this.index.push({ lastKey: key.subarray(0, Math.max(0, key.length - 8)), offset, size });
    }
  }

  private block(offset: number, size: number): Uint8Array {
    if (offset + size + 5 > this.bytes.length) {
      throw new LevelDbError('bad-block', `${this.name}: a block runs past the end of the file`);
    }
    const cacheKey = `${this.meta.number}:${offset}`;
    const cached = this.counters.cache.get(cacheKey);
    if (cached !== undefined) {
      this.counters.cacheHits += 1;
      this.counters.cache.delete(cacheKey);
      this.counters.cache.set(cacheKey, cached);
      return cached;
    }
    const block = this.inflateBlock(offset, size);
    if (this.counters.cacheBlocks > 0) {
      this.counters.cache.set(cacheKey, block);
      if (this.counters.cache.size > this.counters.cacheBlocks) {
        this.counters.cache.delete(this.counters.cache.keys().next().value as string);
      }
    }
    return block;
  }

  private inflateBlock(offset: number, size: number): Uint8Array {
    const stored = this.bytes.subarray(offset, offset + size);
    const type = this.bytes[offset + size];
    if (this.options.verifyChecksums === true) {
      const crc = u32(this.bytes, offset + size + 1);
      if (maskedCrc32c([this.bytes.subarray(offset, offset + size + 1)]) !== crc) {
        throw new LevelDbError('checksum', `${this.name}: a block's checksum is wrong at ${offset}`);
      }
      this.counters.checksumsVerified += 1;
    }
    this.counters.blocksRead += 1;
    this.counters.blocksByCompression[type] = (this.counters.blocksByCompression[type] ?? 0) + 1;
    if (type === 0) return stored;
    if (type === 2) return this.options.inflate(stored, false);
    if (type === 4) return this.options.inflate(stored, true);
    throw new LevelDbError(
      'compression',
      `${this.name}: block compression type ${type} is not one Bedrock writes (1 is Snappy)`,
    );
  }

  /** Every entry of the table, in order. One block is held at a time. */
  *entries(): Generator<Entry> {
    for (const { offset, size } of this.index) {
      for (const [internal, value] of blockEntries(this.block(offset, size))) {
        yield { ...splitInternalKey(internal), value };
      }
    }
  }

  /** The newest entry for a key in this table (a deletion included), by one block read. */
  get(key: Uint8Array): Entry | undefined {
    // The first block whose last key is at or after the key.
    let low = 0;
    let high = this.index.length;
    while (low < high) {
      const mid = (low + high) >> 1;
      if (compareBytes(this.index[mid].lastKey, key) < 0) low = mid + 1;
      else high = mid;
    }
    // The newest entry of a key is the first in order; it may be the first of the next block
    // when the separator equals the key, so look at up to two blocks.
    for (let i = low; i < Math.min(low + 2, this.index.length); i += 1) {
      for (const [internal, value] of blockEntries(this.block(this.index[i].offset, this.index[i].size))) {
        const entry = splitInternalKey(internal);
        const order = compareBytes(entry.key, key);
        if (order === 0) return { ...entry, value };
        if (order > 0) return undefined;
      }
    }
    return undefined;
  }
}

/** The key and value pairs of one block (keys are prefix-compressed against the one before). */
function* blockEntries(block: Uint8Array): Generator<[Uint8Array, Uint8Array]> {
  if (block.length < 4) throw new LevelDbError('bad-block', 'a block is shorter than 4 bytes');
  const restarts = u32(block, block.length - 4);
  const end = block.length - 4 - restarts * 4;
  if (end < 0) throw new LevelDbError('bad-block', 'a block has more restarts than bytes');
  let pos = 0;
  let previous = new Uint8Array();
  while (pos < end) {
    let shared: number;
    let unshared: number;
    let valueLength: number;
    [shared, pos] = varint(block, pos);
    [unshared, pos] = varint(block, pos);
    [valueLength, pos] = varint(block, pos);
    if (shared > previous.length || pos + unshared + valueLength > end) {
      throw new LevelDbError('bad-block', 'a block entry runs past the block');
    }
    const key = new Uint8Array(shared + unshared);
    key.set(previous.subarray(0, shared));
    key.set(block.subarray(pos, pos + unshared), shared);
    pos += unshared;
    const value = block.subarray(pos, pos + valueLength);
    pos += valueLength;
    previous = key;
    yield [key, value];
  }
}

// ---------------------------------------------------------------------------------------------
// The database

export class LevelDb {
  readonly stats: DbStats;
  private readonly files: DbFiles;
  private readonly options: OpenOptions;
  private readonly counters = new Counters();
  private readonly version: Version;
  private readonly tables = new Map<number, Table>();
  private readonly tableNames = new Map<number, string>();
  /** Writes still only in the logs, newest per key. */
  private readonly memory = new Map<string, Entry>();

  private constructor(files: DbFiles, options: OpenOptions) {
    this.files = files;
    this.options = options;
    this.counters.cacheBlocks = options.cacheBlocks ?? 0;
    const names = files.list();
    if (!names.includes('CURRENT')) throw new LevelDbError('no-current', 'db/CURRENT is missing');
    const manifestName = keyString(files.read('CURRENT')).trim();
    if (!/^MANIFEST-\d+$/.test(manifestName) || !names.includes(manifestName)) {
      throw new LevelDbError('no-manifest', `db/CURRENT names "${manifestName}", which is missing`);
    }
    const verify = options.verifyChecksums === true;
    this.version = readManifest(files.read(manifestName), verify, manifestName);
    if (this.version.comparator !== 'leveldb.BytewiseComparator') {
      throw new LevelDbError('comparator', `unknown key order "${this.version.comparator}"`);
    }
    const ignored: string[] = [];
    const logs: { name: string; number: number }[] = [];
    for (const name of names) {
      const match = /^(\d+)\.(ldb|sst|log)$/.exec(name);
      if (match === null) {
        if (name !== 'CURRENT' && name !== manifestName) ignored.push(name);
        continue;
      }
      const number = Number(match[1]);
      if (match[2] === 'log') {
        if (number >= this.version.logNumber || number === this.version.prevLogNumber) {
          logs.push({ name, number });
        } else ignored.push(name);
      } else if (this.version.tables.has(number)) this.tableNames.set(number, name);
      else ignored.push(name);
    }
    for (const meta of this.version.tables.values()) {
      if (!this.tableNames.has(meta.number)) {
        throw new LevelDbError('missing-table', `the manifest names table ${meta.number}, which is missing`);
      }
    }
    const logStats: DbStats['logs'] = [];
    let lastSequence = this.version.lastSequence;
    for (const log of logs.sort((a, b) => a.number - b.number)) {
      const bytes = files.read(log.name);
      const read = readLog(bytes, verify, log.name);
      this.counters.checksumsVerified += read.checksums;
      let records = 0;
      for (const batch of read.records) {
        if (batch.length < 12) continue;
        let sequence = u32(batch, 4) * 0x100000000 + u32(batch, 0);
        const count = u32(batch, 8);
        let pos = 12;
        for (let i = 0; i < count; i += 1) {
          const type = batch[pos];
          pos += 1;
          let length: number;
          [length, pos] = varint(batch, pos);
          const key = batch.subarray(pos, pos + length);
          pos += length;
          let value = new Uint8Array();
          if (type === TYPE_VALUE) {
            [length, pos] = varint(batch, pos);
            value = batch.subarray(pos, pos + length);
            pos += length;
          }
          this.memory.set(keyString(key), { key, sequence, type, value });
          lastSequence = Math.max(lastSequence, sequence);
          sequence += 1;
          records += 1;
        }
      }
      logStats.push({ name: log.name, bytes: bytes.length, batches: read.records.length, records });
    }
    this.stats = {
      manifest: manifestName,
      comparator: this.version.comparator,
      logNumber: this.version.logNumber,
      lastSequence,
      tables: [...this.version.tables.values()]
        .map(({ level, number, size }) => ({ level, number, size }))
        .sort((a, b) => a.level - b.level || a.number - b.number),
      logs: logStats,
      ignoredFiles: ignored.sort(),
      blocksByCompression: this.counters.blocksByCompression,
      blocksRead: 0,
      checksumsVerified: 0,
      cacheHits: 0,
    };
  }

  static open(files: DbFiles, options: OpenOptions): LevelDb {
    return new LevelDb(files, options);
  }

  private table(number: number): Table {
    let table = this.tables.get(number);
    if (table === undefined) {
      const meta = this.version.tables.get(number) as TableMeta;
      const name = this.tableNames.get(number) as string;
      table = new Table(meta, name, this.files.read(name), this.options, this.counters);
      this.tables.set(number, table);
    }
    return table;
  }

  /** Forget the tables read so far (a whole-world pass over a large world holds one at a time). */
  release(number?: number): void {
    if (number === undefined) this.tables.clear();
    else this.tables.delete(number);
  }

  private updateStats(): void {
    this.stats.blocksRead = this.counters.blocksRead;
    this.stats.checksumsVerified = this.counters.checksumsVerified;
    this.stats.cacheHits = this.counters.cacheHits;
  }

  /** One key's value, or `undefined` when it is absent or deleted. */
  get(key: Uint8Array): Uint8Array | undefined {
    let best: Entry | undefined = this.memory.get(keyString(key));
    if (best === undefined) {
      const levels = new Map<number, TableMeta[]>();
      for (const meta of this.version.tables.values()) {
        const inRange =
          compareBytes(key, meta.smallest.subarray(0, meta.smallest.length - 8)) >= 0 &&
          compareBytes(key, meta.largest.subarray(0, meta.largest.length - 8)) <= 0;
        if (!inRange) continue;
        const list = levels.get(meta.level) ?? [];
        list.push(meta);
        levels.set(meta.level, list);
      }
      // Level 0 tables overlap: the newest sequence wins. Deeper levels hold older data, and a
      // level's tables do not overlap, so the first level with the key answers.
      for (const level of [...levels.keys()].sort((a, b) => a - b)) {
        for (const meta of levels.get(level) as TableMeta[]) {
          const entry = this.table(meta.number).get(key);
          if (entry !== undefined && (best === undefined || entry.sequence > best.sequence)) {
            best = entry;
          }
        }
        if (best !== undefined) break;
      }
    }
    this.updateStats();
    return best === undefined || best.type === TYPE_DELETION ? undefined : best.value;
  }

  /**
   * Every live key with its newest value, in key order: a merge of the logs' writes, each level 0
   * table and each deeper level read as one run. A deeper level's tables are released as the run
   * passes them, so memory stays at one table a run.
   */
  *entries(): Generator<[Uint8Array, Uint8Array]> {
    const runs: Iterator<Entry>[] = [];
    const memory = [...this.memory.values()].sort(compareEntries);
    runs.push(memory[Symbol.iterator]());
    const byLevel = new Map<number, TableMeta[]>();
    for (const meta of this.version.tables.values()) {
      const list = byLevel.get(meta.level) ?? [];
      list.push(meta);
      byLevel.set(meta.level, list);
    }
    const db = this;
    for (const [level, metas] of byLevel) {
      if (level === 0) {
        for (const meta of metas) runs.push(db.table(meta.number).entries());
      } else {
        metas.sort((a, b) => compareBytes(a.smallest, b.smallest));
        runs.push(
          (function* (): Generator<Entry> {
            for (const meta of metas) {
              yield* db.table(meta.number).entries();
              db.release(meta.number);
            }
          })(),
        );
      }
    }
    const heads = runs.map((run) => run.next());
    let lastKey: Uint8Array | undefined;
    for (;;) {
      let pick = -1;
      for (let i = 0; i < heads.length; i += 1) {
        if (heads[i].done === true) continue;
        if (pick < 0 || compareEntries(heads[i].value, heads[pick].value) < 0) pick = i;
      }
      if (pick < 0) break;
      const entry = heads[pick].value as Entry;
      heads[pick] = runs[pick].next();
      if (lastKey !== undefined && compareBytes(lastKey, entry.key) === 0) continue; // an older version
      lastKey = entry.key;
      if (entry.type === TYPE_VALUE) yield [entry.key, entry.value];
    }
    this.updateStats();
  }
}
