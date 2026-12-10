/**
 * The client jar's own table of contents, read in place (ADR 0150 D2): the end of central
 * directory record found within the jar's last 65,557 bytes, the central directory read in one
 * range, and one entry at a time inflated on demand. Nothing here reads the whole jar, keeps an
 * entry's bytes or writes anything: the index holds paths and sizes only, and the bytes of an
 * entry go to the caller.
 *
 * Pure over an injected {@link RangeReader}; the Node adapter is `openNodeRangeFile` in
 * `@msm/interop/node`. Zip64 archives are read (B1240: archivers write the 64-bit form for large
 * packs well below 4 GB and 65,535 entries); archives spread over several disks and encrypted
 * entries are refused with a {@link JarIndexError}; entries whose path has a `..` or `.` part, an
 * empty part, a leading `/` or a backslash are skipped, so no listed path can name anything
 * outside the archive's own tree.
 *
 * @packageDocumentation
 */

import { Inflate } from 'fflate';

/** Reads `length` bytes at `offset` of one file; answers fewer only at the end of the file. */
export type RangeReader = (offset: number, length: number) => Promise<Uint8Array>;

/** Why a jar could not be indexed or an entry read. */
export type JarIndexErrorCode =
  /** No end of central directory record: not a zip archive. */
  | 'not-a-zip'
  /**
   * No longer thrown since B1240, which reads Zip64 archives (a Zip64 record that does not hold
   * together is `corrupt`); kept so callers that name it still compile.
   */
  | 'zip64'
  /** An archive spread over several disks. */
  | 'multi-disk'
  /** An encrypted entry. */
  | 'encrypted'
  /** A record that does not hold together: wrong signature, sizes or offsets out of range. */
  | 'corrupt'
  /** An entry stored with a method other than stored (0) or deflated (8). */
  | 'unsupported-method'
  /** The entry is not in the index. */
  | 'not-found'
  /** The entry inflates to more than the cap allows. */
  | 'too-large';

/** A jar that could not be indexed, or an entry that could not be read. */
export class JarIndexError extends Error {
  readonly code: JarIndexErrorCode;

  constructor(code: JarIndexErrorCode, message: string) {
    super(message);
    this.name = 'JarIndexError';
    this.code = code;
  }
}

/** One entry of the central directory. */
export interface JarIndexEntry {
  /** The entry's path inside the archive, with `/` separators. */
  path: string;
  /** 0 stored, 8 deflated. */
  method: number;
  /** Bytes the entry takes in the archive. */
  compressedSize: number;
  /** Bytes the entry inflates to. */
  size: number;
  /** The CRC-32 the directory records for the inflated bytes. */
  crc32: number;
  /** Where the entry's local header starts. */
  localHeaderOffset: number;
}

/** A jar's central directory: its file entries by path (directories left out). */
export interface JarIndex {
  /** The archive's size in bytes when it was indexed. */
  archiveSize: number;
  /** Where the central directory starts; an entry's bytes end before it. */
  directoryOffset: number;
  /** File entries by path, in the directory's order. */
  entries: ReadonlyMap<string, JarIndexEntry>;
  /** Entries skipped for a hostile path. */
  skipped: number;
}

/** Options of {@link readJarIndex}. */
export interface ReadJarIndexOptions {
  /** Keeps only the entries whose path passes (all by default), so the index stays small. */
  keep?(path: string): boolean;
}

/** Options of {@link readJarEntry}. */
export interface ReadJarEntryOptions {
  /** The largest inflated size read, in bytes. */
  maxBytes: number;
}

/** How far from the end the end of central directory record can start: 22 bytes and a comment. */
export const EOCD_SEARCH_BYTES = 22 + 0xffff;

const EOCD_SIGNATURE = 0x06054b50;
const ZIP64_LOCATOR_SIGNATURE = 0x07064b50;
const ZIP64_END_SIGNATURE = 0x06064b50;
const ZIP64_LOCATOR_BYTES = 20;
const ZIP64_END_BYTES = 56;
/** The extra field that holds an entry's 64-bit sizes and offset. */
const ZIP64_EXTRA_ID = 0x0001;
/** The version needed to extract from which the central directory itself may be encrypted. */
const CENTRAL_DIRECTORY_ENCRYPTION_VERSION = 62;
const CENTRAL_SIGNATURE = 0x02014b50;
const LOCAL_SIGNATURE = 0x04034b50;
const CENTRAL_HEADER_BYTES = 46;
const LOCAL_HEADER_BYTES = 30;
/** Compressed bytes handed to the inflater at a time, so a lying size stops early. */
const INFLATE_SLICE_BYTES = 64 * 1024;

function u16(bytes: Uint8Array, at: number): number {
  return (bytes[at] ?? 0) | ((bytes[at + 1] ?? 0) << 8);
}

function u32(bytes: Uint8Array, at: number): number {
  return (u16(bytes, at) | (u16(bytes, at + 2) << 16)) >>> 0;
}

/** A 64-bit little-endian number; one past `Number.MAX_SAFE_INTEGER` cannot be an offset here. */
function u64(bytes: Uint8Array, at: number): number {
  const value = u32(bytes, at) + u32(bytes, at + 4) * 0x100000000;
  if (!Number.isSafeInteger(value)) {
    throw new JarIndexError('corrupt', 'A Zip64 record holds a number too large to be real.');
  }
  return value;
}

/** Where the directory is, as the end records say. */
interface DirectoryPlace {
  entryCount: number;
  directorySize: number;
  directoryOffset: number;
  /** Where the record after the directory starts: the directory must end at or before it. */
  directoryEnd: number;
}

/**
 * The Zip64 end record a locator at `locatorOffset` points to. Every count, size and offset of
 * the archive is read from it; disk numbers other than the first refuse it as `multi-disk`.
 */
async function readZip64End(
  read: RangeReader,
  size: number,
  locatorOffset: number,
): Promise<DirectoryPlace> {
  const locator = await readExactly(read, locatorOffset, ZIP64_LOCATOR_BYTES, 'Zip64 locator');
  if (u32(locator, 0) !== ZIP64_LOCATOR_SIGNATURE) {
    throw new JarIndexError('corrupt', 'The Zip64 locator is broken.');
  }
  const endDisk = u32(locator, 4);
  const endOffset = u64(locator, 8);
  const diskCount = u32(locator, 16);
  if (endDisk !== 0 || diskCount > 1) {
    throw new JarIndexError('multi-disk', 'The jar is spread over several disks.');
  }
  if (endOffset + ZIP64_END_BYTES > locatorOffset || endOffset + ZIP64_END_BYTES > size) {
    throw new JarIndexError('corrupt', 'The Zip64 end record is not where its locator says.');
  }
  const end = await readExactly(read, endOffset, ZIP64_END_BYTES, 'Zip64 end record');
  if (u32(end, 0) !== ZIP64_END_SIGNATURE) {
    throw new JarIndexError('corrupt', 'The Zip64 end record is broken.');
  }
  const versionNeeded = u16(end, 14) & 0xff;
  const diskNumber = u32(end, 16);
  const directoryDisk = u32(end, 20);
  const entriesOnDisk = u64(end, 24);
  const entryCount = u64(end, 32);
  const directorySize = u64(end, 40);
  const directoryOffset = u64(end, 48);
  if (diskNumber !== 0 || directoryDisk !== 0 || entriesOnDisk !== entryCount) {
    throw new JarIndexError('multi-disk', 'The jar is spread over several disks.');
  }
  if (versionNeeded >= CENTRAL_DIRECTORY_ENCRYPTION_VERSION) {
    throw new JarIndexError('encrypted', 'The zip directory itself may be encrypted.');
  }
  return { entryCount, directorySize, directoryOffset, directoryEnd: endOffset };
}

/** An entry's sizes and offset, the 64-bit ones read from its Zip64 extra field. */
interface EntryPlace {
  compressedSize: number;
  size: number;
  localHeaderOffset: number;
}

/**
 * Fills in the values the central record left at all ones from the Zip64 extra field, which
 * holds, in this order, only those that are: the inflated size, the compressed size, the local
 * header's offset and the disk number.
 */
function readZip64Extra(
  directory: Uint8Array,
  extraStart: number,
  extraEnd: number,
  place: EntryPlace,
  diskStart: number,
  path: string,
): EntryPlace {
  const wantsSize = place.size === 0xffffffff;
  const wantsCompressed = place.compressedSize === 0xffffffff;
  const wantsOffset = place.localHeaderOffset === 0xffffffff;
  const wantsDisk = diskStart === 0xffff;
  if (!wantsSize && !wantsCompressed && !wantsOffset && !wantsDisk) return place;
  for (let at = extraStart; at + 4 <= extraEnd; ) {
    const id = u16(directory, at);
    const length = u16(directory, at + 2);
    const dataStart = at + 4;
    at = dataStart + length;
    if (at > extraEnd) break;
    if (id !== ZIP64_EXTRA_ID) continue;
    let field = dataStart;
    const next = (): number => {
      if (field + 8 > at) {
        throw new JarIndexError(
          'corrupt',
          `The entry ${JSON.stringify(path)} has a short Zip64 field.`,
        );
      }
      const value = u64(directory, field);
      field += 8;
      return value;
    };
    const out = { ...place };
    if (wantsSize) out.size = next();
    if (wantsCompressed) out.compressedSize = next();
    if (wantsOffset) out.localHeaderOffset = next();
    if (wantsDisk) {
      if (field + 4 > at || u32(directory, field) !== 0) {
        throw new JarIndexError('multi-disk', 'The jar is spread over several disks.');
      }
    }
    return out;
  }
  throw new JarIndexError(
    'corrupt',
    `The entry ${JSON.stringify(path)} needs a Zip64 field it does not have.`,
  );
}

async function readExactly(
  read: RangeReader,
  offset: number,
  length: number,
  what: string,
): Promise<Uint8Array> {
  const bytes = await read(offset, length);
  if (bytes.byteLength !== length) {
    throw new JarIndexError('corrupt', `The ${what} runs past the end of the jar.`);
  }
  return bytes;
}

/**
 * Whether an archive path is one the index keeps: no empty, `.` or `..` part, no leading `/`,
 * no backslash, no NUL and no drive letter.
 */
export function isSafeJarPath(path: string): boolean {
  if (path.length === 0 || path.length > 1024) return false;
  if (path.includes('\\') || path.includes('\0') || path.includes(':')) return false;
  return !path.split('/').some((part) => part === '' || part === '.' || part === '..');
}

/**
 * Reads the central directory of the archive of `size` bytes behind `read`: two ranges, the
 * tail holding the end of central directory record and the directory itself.
 *
 * @throws JarIndexError When the archive is not a zip or is multi-disk, holds an encrypted
 * entry, or its records (Zip64's among them) do not hold together.
 */
export async function readJarIndex(
  read: RangeReader,
  size: number,
  options: ReadJarIndexOptions = {},
): Promise<JarIndex> {
  if (!Number.isSafeInteger(size) || size < 22) {
    throw new JarIndexError('not-a-zip', 'The file is too small to be a jar.');
  }
  const tailLength = Math.min(size, EOCD_SEARCH_BYTES);
  const tailStart = size - tailLength;
  const tail = await readExactly(read, tailStart, tailLength, 'end of the jar');

  // The record whose comment ends exactly at the end of the file, searched from the end so a
  // comment holding the signature's bytes cannot be taken for it.
  let eocd = -1;
  for (let at = tail.byteLength - 22; at >= 0; at -= 1) {
    if (u32(tail, at) === EOCD_SIGNATURE && at + 22 + u16(tail, at + 20) === tail.byteLength) {
      eocd = at;
      break;
    }
  }
  if (eocd === -1) throw new JarIndexError('not-a-zip', 'The file has no zip directory.');

  const diskNumber = u16(tail, eocd + 4);
  const directoryDisk = u16(tail, eocd + 6);
  const entriesOnDisk = u16(tail, eocd + 8);
  const eocdOffset = tailStart + eocd;
  // A Zip64 archive has a locator just before the end record; its end record then says where
  // the directory is, whatever the 16- and 32-bit fields hold. Without a locator those fields
  // are taken as they are written (a zip of exactly 65,535 entries needs no Zip64).
  const locatorOffset = eocdOffset - ZIP64_LOCATOR_BYTES;
  let hasLocator = false;
  if (locatorOffset >= 0) {
    const signature =
      locatorOffset >= tailStart
        ? u32(tail, locatorOffset - tailStart)
        : u32(await readExactly(read, locatorOffset, 4, 'Zip64 locator'), 0);
    hasLocator = signature === ZIP64_LOCATOR_SIGNATURE;
  }
  let place: DirectoryPlace;
  if (hasLocator) {
    place = await readZip64End(read, size, locatorOffset);
  } else {
    if (diskNumber !== 0 || directoryDisk !== 0 || entriesOnDisk !== u16(tail, eocd + 10)) {
      throw new JarIndexError('multi-disk', 'The jar is spread over several disks.');
    }
    place = {
      entryCount: u16(tail, eocd + 10),
      directorySize: u32(tail, eocd + 12),
      directoryOffset: u32(tail, eocd + 16),
      directoryEnd: eocdOffset,
    };
  }
  if (hasLocator && diskNumber !== 0 && diskNumber !== 0xffff) {
    throw new JarIndexError('multi-disk', 'The jar is spread over several disks.');
  }
  const { entryCount, directorySize, directoryOffset } = place;
  if (directoryOffset + directorySize > place.directoryEnd) {
    throw new JarIndexError('corrupt', 'The zip directory runs past its end record.');
  }
  // Each record takes at least 46 bytes, so a count the directory cannot hold is a lie.
  if (entryCount * CENTRAL_HEADER_BYTES > directorySize) {
    throw new JarIndexError('corrupt', 'The zip directory is smaller than its records.');
  }

  const directory =
    directorySize === 0
      ? new Uint8Array(0)
      : await readExactly(read, directoryOffset, directorySize, 'zip directory');
  const decoder = new TextDecoder('utf-8');
  const entries = new Map<string, JarIndexEntry>();
  let skipped = 0;
  let at = 0;
  for (let n = 0; n < entryCount; n += 1) {
    if (
      at + CENTRAL_HEADER_BYTES > directory.byteLength ||
      u32(directory, at) !== CENTRAL_SIGNATURE
    ) {
      throw new JarIndexError('corrupt', 'A zip directory record is broken.');
    }
    const flags = u16(directory, at + 8);
    const method = u16(directory, at + 10);
    const crc32 = u32(directory, at + 16);
    const nameLength = u16(directory, at + 28);
    const extraLength = u16(directory, at + 30);
    const commentLength = u16(directory, at + 32);
    const diskStart = u16(directory, at + 34);
    const next = at + CENTRAL_HEADER_BYTES + nameLength + extraLength + commentLength;
    if (next > directory.byteLength) {
      throw new JarIndexError('corrupt', 'A zip directory record runs past the directory.');
    }
    const nameStart = at + CENTRAL_HEADER_BYTES;
    const path = decoder.decode(directory.subarray(nameStart, nameStart + nameLength));
    const {
      compressedSize,
      size: inflatedSize,
      localHeaderOffset,
    } = readZip64Extra(
      directory,
      nameStart + nameLength,
      nameStart + nameLength + extraLength,
      {
        compressedSize: u32(directory, at + 20),
        size: u32(directory, at + 24),
        localHeaderOffset: u32(directory, at + 42),
      },
      diskStart,
      path,
    );
    at = next;
    if (diskStart !== 0 && diskStart !== 0xffff) {
      throw new JarIndexError('multi-disk', 'The jar is spread over several disks.');
    }
    if ((flags & 0x1) !== 0) {
      throw new JarIndexError('encrypted', `The entry ${JSON.stringify(path)} is encrypted.`);
    }
    if (path.endsWith('/')) continue; // A folder.
    if (!isSafeJarPath(path)) {
      skipped += 1;
      continue;
    }
    if (options.keep !== undefined && !options.keep(path)) continue;
    if (entries.has(path)) continue; // The first of two same-named entries, as the game reads it.
    if (localHeaderOffset + LOCAL_HEADER_BYTES + compressedSize > directoryOffset) {
      throw new JarIndexError(
        'corrupt',
        `The entry ${JSON.stringify(path)} runs into the zip directory.`,
      );
    }
    entries.set(path, {
      path,
      method,
      compressedSize,
      size: inflatedSize,
      crc32,
      localHeaderOffset,
    });
  }
  return { archiveSize: size, directoryOffset, entries, skipped };
}

let crcTable: Uint32Array | null = null;

/** The CRC-32 (IEEE) of `bytes`, as zip records it. */
export function crc32Of(bytes: Uint8Array): number {
  if (crcTable === null) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n += 1) {
      let c = n;
      for (let k = 0; k < 8; k += 1) c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  const table = crcTable;
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.byteLength; i += 1) {
    crc = (table[(crc ^ (bytes[i] as number)) & 0xff] as number) ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/**
 * Inflates raw deflate bytes, stopping as soon as more than `limit` bytes come out, so a size
 * that lies cannot make the inflater run on.
 */
function inflateAtMost(data: Uint8Array, limit: number): Uint8Array | null {
  const chunks: Uint8Array[] = [];
  let total = 0;
  let over = false;
  let ended = false;
  const inflater = new Inflate((chunk, final) => {
    total += chunk.byteLength;
    if (total > limit) over = true;
    else chunks.push(chunk);
    if (final) ended = true;
  });
  try {
    for (let at = 0; at < data.byteLength && !over; at += INFLATE_SLICE_BYTES) {
      const end = Math.min(data.byteLength, at + INFLATE_SLICE_BYTES);
      inflater.push(data.subarray(at, end), end === data.byteLength);
    }
    if (data.byteLength === 0) inflater.push(new Uint8Array(0), true);
  } catch {
    throw new JarIndexError('corrupt', 'An entry could not be inflated.');
  }
  if (over) return null;
  if (!ended) throw new JarIndexError('corrupt', 'An entry ends before its deflate stream does.');
  if (chunks.length === 1) return chunks[0] as Uint8Array;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

/**
 * Reads one entry: its local header, then its bytes, inflated when deflated. The inflated size
 * is checked against the directory and `maxBytes` before reading, and the bytes against both
 * sizes and the CRC-32 after.
 *
 * @throws JarIndexError With `not-found`, `too-large`, `unsupported-method` or `corrupt`.
 */
export async function readJarEntry(
  read: RangeReader,
  index: JarIndex,
  path: string,
  options: ReadJarEntryOptions,
): Promise<Uint8Array> {
  const entry = index.entries.get(path);
  if (entry === undefined) {
    throw new JarIndexError('not-found', `The jar has no ${JSON.stringify(path)}.`);
  }
  if (entry.size > options.maxBytes) {
    throw new JarIndexError('too-large', `${JSON.stringify(path)} is larger than allowed.`);
  }
  if (entry.method !== 0 && entry.method !== 8) {
    throw new JarIndexError(
      'unsupported-method',
      `${JSON.stringify(path)} is stored in a way MSM does not read.`,
    );
  }
  const header = await readExactly(read, entry.localHeaderOffset, LOCAL_HEADER_BYTES, 'entry');
  if (u32(header, 0) !== LOCAL_SIGNATURE) {
    throw new JarIndexError('corrupt', `The entry ${JSON.stringify(path)} has no local header.`);
  }
  const dataOffset =
    entry.localHeaderOffset + LOCAL_HEADER_BYTES + u16(header, 26) + u16(header, 28);
  // The directory's sizes stand: a data descriptor leaves the local header's at zero.
  if (dataOffset + entry.compressedSize > index.directoryOffset) {
    throw new JarIndexError(
      'corrupt',
      `The entry ${JSON.stringify(path)} runs into the directory.`,
    );
  }
  const data =
    entry.compressedSize === 0
      ? new Uint8Array(0)
      : await readExactly(read, dataOffset, entry.compressedSize, 'entry');
  let bytes: Uint8Array;
  if (entry.method === 0) {
    if (entry.compressedSize !== entry.size) {
      throw new JarIndexError(
        'corrupt',
        `The stored entry ${JSON.stringify(path)} lies about its size.`,
      );
    }
    bytes = data;
  } else {
    const inflated = inflateAtMost(data, Math.min(entry.size, options.maxBytes));
    if (inflated === null) {
      throw new JarIndexError(
        entry.size >= options.maxBytes ? 'too-large' : 'corrupt',
        `${JSON.stringify(path)} inflates to more than its recorded size.`,
      );
    }
    bytes = inflated;
  }
  if (bytes.byteLength !== entry.size) {
    throw new JarIndexError('corrupt', `${JSON.stringify(path)} is not its recorded size.`);
  }
  if (bytes.byteLength > options.maxBytes) {
    throw new JarIndexError('too-large', `${JSON.stringify(path)} is larger than allowed.`);
  }
  if (crc32Of(bytes) !== entry.crc32) {
    throw new JarIndexError('corrupt', `${JSON.stringify(path)} does not match its checksum.`);
  }
  return bytes;
}
