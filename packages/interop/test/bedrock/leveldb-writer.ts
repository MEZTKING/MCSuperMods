/**
 * Test only: a LevelDB table, log and manifest writer, to build the small databases the Bedrock
 * reader's tests read, including the forms a converter never writes (tables on several levels, a
 * log that still holds writes, a left-over table, every block compression). Written from
 * LevelDB's format documents, like the reader; it is never shipped and never used on a real
 * world. No file from a converter, a server or the game is committed: every fixture is built
 * here at test time.
 */

import { deflateSync, zlibSync } from 'fflate';
import { maskedCrc32c } from '../../src/bedrock/leveldb';

/** One write: a value, or a deletion when `value` is left out. */
export interface TestWrite {
  key: Uint8Array;
  value?: Uint8Array;
  sequence: number;
}

const LOG_BLOCK = 32768;

class Bytes {
  private parts: number[] = [];
  get length(): number {
    return this.parts.length;
  }
  u8(value: number): this {
    this.parts.push(value & 0xff);
    return this;
  }
  u32(value: number): this {
    for (let i = 0; i < 4; i += 1) this.parts.push((value >>> (i * 8)) & 0xff);
    return this;
  }
  u64(value: number): this {
    this.u32(value % 0x100000000);
    return this.u32(Math.floor(value / 0x100000000));
  }
  varint(value: number): this {
    let left = value;
    while (left >= 0x80) {
      this.parts.push((left % 0x80) | 0x80);
      left = Math.floor(left / 0x80);
    }
    this.parts.push(left);
    return this;
  }
  raw(bytes: Uint8Array): this {
    for (const byte of bytes) this.parts.push(byte);
    return this;
  }
  slice(bytes: Uint8Array): this {
    return this.varint(bytes.length).raw(bytes);
  }
  done(): Uint8Array {
    return Uint8Array.from(this.parts);
  }
}

export function text(value: string): Uint8Array {
  return Uint8Array.from(value, (char) => char.charCodeAt(0));
}

export function compare(a: Uint8Array, b: Uint8Array): number {
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i += 1) {
    const d = (a[i] as number) - (b[i] as number);
    if (d !== 0) return d;
  }
  return a.length - b.length;
}

/** A user key with LevelDB's 8-byte trailer: the sequence above the type (1 a value, 0 not). */
export function internalKey(key: Uint8Array, sequence: number, type: number): Uint8Array {
  const out = new Uint8Array(key.length + 8);
  out.set(key);
  out[key.length] = type;
  let left = sequence;
  for (let i = 1; i < 8; i += 1) {
    out[key.length + i] = left % 256;
    left = Math.floor(left / 256);
  }
  return out;
}

/** Key ascending, then newest first: the order of a table. */
export function sortWrites(writes: readonly TestWrite[]): TestWrite[] {
  return [...writes].sort((a, b) => compare(a.key, b.key) || b.sequence - a.sequence);
}

/** One block: prefix-compressed entries, then the restart offsets and their count. */
function buildBlock(
  entries: readonly [Uint8Array, Uint8Array][],
  restartInterval: number,
): Uint8Array {
  const out = new Bytes();
  const restarts: number[] = [];
  let previous: Uint8Array = new Uint8Array(0);
  entries.forEach(([key, value], index) => {
    let shared = 0;
    if (index % restartInterval === 0) restarts.push(out.length);
    else {
      while (shared < previous.length && shared < key.length && previous[shared] === key[shared]) {
        shared += 1;
      }
    }
    out
      .varint(shared)
      .varint(key.length - shared)
      .varint(value.length);
    out.raw(key.subarray(shared)).raw(value);
    previous = key;
  });
  if (restarts.length === 0) restarts.push(0);
  for (const restart of restarts) out.u32(restart);
  out.u32(restarts.length);
  return out.done();
}

/** A block as stored: its bytes (compressed by `type`), the type byte and the checksum. */
function storeBlock(block: Uint8Array, type: number, breakChecksum = false): Uint8Array {
  // Type 1 (Snappy) is only ever asked for to see it refused: the bytes are left plain.
  const body = type === 2 ? zlibSync(block) : type === 4 ? deflateSync(block) : block;
  const out = new Uint8Array(body.length + 5);
  out.set(body);
  out[body.length] = type;
  const crc = maskedCrc32c(out.subarray(0, body.length + 1)) ^ (breakChecksum ? 1 : 0);
  new DataView(out.buffer).setUint32(body.length + 1, crc >>> 0, true);
  return out;
}

export interface TableOptions {
  /** The block compression type, or one a data block (0 plain, 2 zlib, 4 raw deflate). */
  compression?: number | ((block: number) => number);
  /** Entries a data block. */
  blockEntries?: number;
  restartInterval?: number;
  /**
   * Index keys that are the next block's first user key at the highest sequence instead of the
   * block's own last key: still at or after the block's last key and before the next block's
   * first, so a point read has to look into the next block.
   */
  tightSeparators?: boolean;
  /** Put each data block at a multiple of this many bytes: a table mostly made of gaps. */
  spread?: number;
  /** Store this data block with a wrong checksum. */
  breakChecksum?: number;
}

/** A file as pieces at offsets; everything between them reads as zero. */
export interface SparseFile {
  size: number;
  pieces: { at: number; bytes: Uint8Array }[];
}

export interface BuiltTable {
  file: SparseFile;
  smallest: Uint8Array;
  largest: Uint8Array;
  dataBlocks: number;
}

const MAX_SEQUENCE = 2 ** 48 - 1;

/** Builds a table from writes (sorted here). */
export function buildTable(writes: readonly TestWrite[], options: TableOptions = {}): BuiltTable {
  const sorted = sortWrites(writes);
  const pairs = sorted.map((write): [Uint8Array, Uint8Array] => [
    internalKey(write.key, write.sequence, write.value === undefined ? 0 : 1),
    write.value ?? new Uint8Array(0),
  ]);
  const perBlock = options.blockEntries ?? 16;
  const compression = options.compression ?? 4;
  const pieces: SparseFile['pieces'] = [];
  const index: [Uint8Array, Uint8Array][] = [];
  let at = 0;
  let blockNumber = 0;
  for (let from = 0; from < pairs.length; from += perBlock) {
    const slice = pairs.slice(from, from + perBlock);
    const type = typeof compression === 'function' ? compression(blockNumber) : compression;
    const stored = storeBlock(
      buildBlock(slice, options.restartInterval ?? 4),
      type,
      options.breakChecksum === blockNumber,
    );
    if (options.spread !== undefined) at = blockNumber * options.spread;
    pieces.push({ at, bytes: stored });
    const next = sorted[from + perBlock];
    const last = slice[slice.length - 1] as [Uint8Array, Uint8Array];
    const lastWrite = sorted[from + slice.length - 1] as TestWrite;
    const separator =
      options.tightSeparators === true &&
      next !== undefined &&
      compare(next.key, lastWrite.key) !== 0
        ? internalKey(next.key, MAX_SEQUENCE, 1)
        : last[0];
    index.push([
      separator,
      new Bytes()
        .varint(at)
        .varint(stored.length - 5)
        .done(),
    ]);
    at += stored.length;
    blockNumber += 1;
  }
  if (options.spread !== undefined) at = blockNumber * options.spread;
  const metaindex = storeBlock(buildBlock([], 1), 0);
  const metaindexAt = at;
  pieces.push({ at, bytes: metaindex });
  at += metaindex.length;
  const indexBlock = storeBlock(buildBlock(index, 1), 0);
  const indexAt = at;
  pieces.push({ at, bytes: indexBlock });
  at += indexBlock.length;
  const footer = new Uint8Array(48);
  footer.set(
    new Bytes()
      .varint(metaindexAt)
      .varint(metaindex.length - 5)
      .varint(indexAt)
      .varint(indexBlock.length - 5)
      .done(),
  );
  new DataView(footer.buffer).setUint32(40, 0x8b80fb57, true);
  new DataView(footer.buffer).setUint32(44, 0xdb477524, true);
  pieces.push({ at, bytes: footer });
  at += footer.length;
  const first = pairs[0];
  const last = pairs[pairs.length - 1];
  return {
    file: { size: at, pieces },
    smallest: first?.[0] ?? new Uint8Array(8),
    largest: last?.[0] ?? new Uint8Array(8),
    dataBlocks: blockNumber,
  };
}

/** A sparse file's bytes from `from`, the way a "read a range" call gives them. */
export function sparseRange(file: SparseFile, from: number, length: number): Uint8Array {
  const end = Math.min(file.size, from + length);
  const out = new Uint8Array(Math.max(0, end - from));
  for (const piece of file.pieces) {
    const start = Math.max(from, piece.at);
    const stop = Math.min(end, piece.at + piece.bytes.length);
    if (start < stop)
      out.set(piece.bytes.subarray(start - piece.at, stop - piece.at), start - from);
  }
  return out;
}

export function flatten(file: SparseFile): Uint8Array {
  return sparseRange(file, 0, file.size);
}

/** Records in LevelDB's log format: fragments of at most what is left of a 32 KiB block. */
export function buildLogFile(records: readonly Uint8Array[]): Uint8Array {
  const out = new Bytes();
  for (const record of records) {
    let at = 0;
    let first = true;
    do {
      const left = LOG_BLOCK - (out.length % LOG_BLOCK);
      if (left < 7) {
        for (let i = 0; i < left; i += 1) out.u8(0);
        continue;
      }
      const size = Math.min(record.length - at, left - 7);
      const last = at + size === record.length;
      const type = first ? (last ? 1 : 2) : last ? 4 : 3;
      const data = record.subarray(at, at + size);
      out.u32(maskedCrc32c(Uint8Array.of(type), data));
      out
        .u8(size & 0xff)
        .u8(size >> 8)
        .u8(type);
      out.raw(data);
      at += size;
      first = false;
    } while (at < record.length);
  }
  return out.done();
}

/** One write batch: a first sequence number, a count and the writes in order. */
export function buildBatch(writes: readonly TestWrite[]): Uint8Array {
  const out = new Bytes();
  out.u64(writes[0]?.sequence ?? 0).u32(writes.length);
  for (const write of writes) {
    if (write.value === undefined) out.u8(0).slice(write.key);
    else out.u8(1).slice(write.key).slice(write.value);
  }
  return out.done();
}

/** A write-ahead log of batches; each batch's writes must have consecutive sequence numbers. */
export function buildLog(batches: readonly (readonly TestWrite[])[]): Uint8Array {
  return buildLogFile(batches.map(buildBatch));
}

export interface TableRecord {
  level: number;
  number: number;
  size: number;
  smallest: Uint8Array;
  largest: Uint8Array;
}

export interface VersionEdit {
  comparator?: string;
  logNumber?: number;
  prevLogNumber?: number;
  nextFile?: number;
  lastSequence?: number;
  compactPointers?: { level: number; key: Uint8Array }[];
  deleted?: { level: number; number: number }[];
  added?: TableRecord[];
  /** A field number no version edit has, to see it refused. */
  unknownTag?: number;
}

/** A manifest: one log record a version edit. */
export function buildManifest(edits: readonly VersionEdit[]): Uint8Array {
  return buildLogFile(
    edits.map((edit) => {
      const out = new Bytes();
      if (edit.comparator !== undefined) out.varint(1).slice(text(edit.comparator));
      if (edit.logNumber !== undefined) out.varint(2).varint(edit.logNumber);
      if (edit.prevLogNumber !== undefined) out.varint(9).varint(edit.prevLogNumber);
      if (edit.nextFile !== undefined) out.varint(3).varint(edit.nextFile);
      if (edit.lastSequence !== undefined) out.varint(4).varint(edit.lastSequence);
      for (const pointer of edit.compactPointers ?? []) {
        out.varint(5).varint(pointer.level).slice(pointer.key);
      }
      for (const gone of edit.deleted ?? []) out.varint(6).varint(gone.level).varint(gone.number);
      for (const table of edit.added ?? []) {
        out.varint(7).varint(table.level).varint(table.number).varint(table.size);
        out.slice(table.smallest).slice(table.largest);
      }
      if (edit.unknownTag !== undefined) out.varint(edit.unknownTag).varint(0);
      return out.done();
    }),
  );
}

export interface DbTableSpec extends TableOptions {
  number: number;
  level: number;
  writes: readonly TestWrite[];
  /** The file's extension: `ldb` unless `sst`. */
  extension?: 'ldb' | 'sst';
}

export interface DbSpec {
  tables?: readonly DbTableSpec[];
  /** Batches still only in the log. */
  log?: readonly (readonly TestWrite[])[];
  /** The log's file number and the manifest's log number (4 when left out). */
  logNumber?: number;
  comparator?: string;
  /**
   * Tables that were live once: each gets its own edit that adds it and a later edit that
   * deletes it, and its file stays in the folder (a left-over the reader must not read).
   */
  retired?: readonly DbTableSpec[];
  /** More files to put in the folder as they are. */
  extraFiles?: Readonly<Record<string, Uint8Array>>;
}

function fileName(number: number, extension: string): string {
  return `${String(number).padStart(6, '0')}.${extension}`;
}

/** The files of a `db/` folder, by name. */
export function buildDb(spec: DbSpec): Map<string, Uint8Array> {
  const files = new Map<string, Uint8Array>();
  const logNumber = spec.logNumber ?? 4;
  const edits: VersionEdit[] = [
    {
      comparator: spec.comparator ?? 'leveldb.BytewiseComparator',
      logNumber: 0,
      nextFile: 2,
      lastSequence: 0,
    },
  ];
  let lastSequence = 0;
  const record = (table: DbTableSpec): TableRecord => {
    const built = buildTable(table.writes, table);
    files.set(fileName(table.number, table.extension ?? 'ldb'), flatten(built.file));
    for (const write of table.writes) lastSequence = Math.max(lastSequence, write.sequence);
    return {
      level: table.level,
      number: table.number,
      size: built.file.size,
      smallest: built.smallest,
      largest: built.largest,
    };
  };
  for (const table of spec.retired ?? []) {
    const added = record(table);
    edits.push({ added: [added] });
    edits.push({ deleted: [{ level: added.level, number: added.number }] });
  }
  for (const table of spec.tables ?? []) edits.push({ added: [record(table)] });
  edits.push({ logNumber, prevLogNumber: 0, nextFile: 1000, lastSequence });
  files.set('CURRENT', text('MANIFEST-000002\n'));
  files.set('MANIFEST-000002', buildManifest(edits));
  files.set(fileName(logNumber, 'log'), buildLog(spec.log ?? []));
  for (const [name, bytes] of Object.entries(spec.extraFiles ?? {})) files.set(name, bytes);
  return files;
}

/** What a database should give: the newest write of each key, deletions dropped, in key order. */
export function liveView(writes: readonly TestWrite[]): { key: Uint8Array; value: Uint8Array }[] {
  const newest = new Map<string, TestWrite>();
  for (const write of writes) {
    const id = Array.from(write.key).join(',');
    const known = newest.get(id);
    if (known === undefined || write.sequence > known.sequence) newest.set(id, write);
  }
  return [...newest.values()]
    .filter((write): write is TestWrite & { value: Uint8Array } => write.value !== undefined)
    .sort((a, b) => compare(a.key, b.key))
    .map(({ key, value }) => ({ key, value }));
}
