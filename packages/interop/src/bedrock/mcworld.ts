/**
 * `.mcworld`: a zip of a Bedrock world folder's contents, `level.dat` and `db/` at its root
 * (ADR 0146 A7). {@link readMcworld} unpacks one into a folder MSM made, {@link writeMcworld}
 * packs a folder; both stream through injected file calls, since a world may be a gigabyte and
 * its one table as large as the world.
 *
 * Reading goes by the zip's directory at its end, read by ranges, and inflates each entry with
 * fflate's streaming `Inflate`. It does not use fflate's streaming `Unzip`: that reads a zip
 * front to back and, for an entry whose sizes come after its data, finds the entry's end by
 * looking for a zip signature in the data, which gigabytes of compressed table bytes will hold
 * by chance. The directory also lets every path, the entry count and the total size be checked
 * before anything is written. Writing goes through fflate's streaming `Zip`.
 *
 * @packageDocumentation
 */

import { Inflate, Zip, ZipDeflate, ZipPassThrough } from 'fflate';
import {
  BedrockReadError,
  type BedrockResult,
  type BedrockStopSignal,
  bedrockAttempt,
  checkStop,
} from './errors';
import { BEDROCK_LEVEL_DAT, BEDROCK_LEVEL_NAME_FILE, readBedrockLevelDat } from './level';
import { nbtString } from './nbt';

/** A `.mcworld` file to read: its size and a "read a range" call. */
export interface McworldSource {
  size: number;
  /** Up to `length` bytes from offset `from`; fewer at the end of the file. */
  readRange(from: number, length: number): Promise<Uint8Array>;
}

/** One file being written, piece by piece. */
export interface McworldFileWriter {
  write(chunk: Uint8Array): Promise<void>;
  close(): Promise<void>;
}

/** Where {@link readMcworld} unpacks to: a new, empty folder MSM made. */
export interface McworldSink {
  /** Starts a file at a forward-slash path inside the folder, making its folders. */
  create(path: string): Promise<McworldFileWriter>;
}

/** A world folder to pack. */
export interface McworldFolder {
  /** Every file of the folder and its subfolders, by forward-slash path from it, with its size. */
  list(): Promise<{ path: string; size: number }[]>;
  /** Up to `length` bytes of a file from offset `from`. */
  readRange(path: string, from: number, length: number): Promise<Uint8Array>;
}

/** The limits of a `.mcworld`, reading or writing. */
export interface McworldLimits {
  /** The most entries a zip may list. */
  entries: number;
  /** The most bytes the world's files may come to, unpacked. */
  totalBytes: number;
}

const GIB = 1024 * 1024 * 1024;

/** The limits when the caller gives none: 100,000 entries and 16 GiB unpacked. */
export const MCWORLD_LIMITS: McworldLimits = { entries: 100_000, totalBytes: 16 * GIB };

/**
 * What a zip written here can hold: the streaming writer has no 64-bit form, so the whole file
 * stays under 4 GiB and 65,535 entries. A larger world stays a folder.
 */
export const MCWORLD_WRITE_MAX: McworldLimits = {
  entries: 65_535,
  totalBytes: 4 * GIB - 64 * 1024 * 1024,
};

/** Options of {@link readMcworld} and {@link writeMcworld}. */
export interface McworldOptions {
  limits?: McworldLimits;
  signal?: BedrockStopSignal;
  /** Called as bytes of the world's files are done. */
  onProgress?: (progress: { bytes: number; totalBytes: number }) => void;
}

/** What {@link readMcworld} unpacked. */
export interface McworldRead {
  /** The folder inside the zip that held the world: `''`, or `'<folder>/'` when one down. */
  root: string;
  /** The world's files as written to the sink, by path from the world folder. */
  files: { path: string; size: number }[];
  totalBytes: number;
}

const PIECE = 1024 * 1024;
/** Compressed bytes inflated at a time: bounds what one push can come to. */
const INFLATE_PIECE = 64 * 1024;
const SIG_LOCAL = 0x04034b50;
const SIG_CENTRAL = 0x02014b50;
const SIG_END = 0x06054b50;
const SIG_END64 = 0x06064b50;
const SIG_LOCATOR64 = 0x07064b50;
const MAX_DIRECTORY_BYTES = 64 * 1024 * 1024;

function u16(bytes: Uint8Array, at: number): number {
  return (bytes[at] as number) | ((bytes[at + 1] as number) << 8);
}

function u32(bytes: Uint8Array, at: number): number {
  return (
    ((bytes[at] as number) |
      ((bytes[at + 1] as number) << 8) |
      ((bytes[at + 2] as number) << 16) |
      ((bytes[at + 3] as number) << 24)) >>>
    0
  );
}

function u64(bytes: Uint8Array, at: number): number {
  const high = u32(bytes, at + 4);
  if (high > 0x1fffff) throw badZip('It names a size no file can have.');
  return high * 0x100000000 + u32(bytes, at);
}

function badZip(detail: string): BedrockReadError {
  return new BedrockReadError('bad-zip', `This .mcworld file cannot be read. ${detail}`);
}

let crc32Table: Uint32Array | undefined;

/** CRC-32 as zip files use it, continued from `crc` (start with 0). */
function crc32(bytes: Uint8Array, crc: number): number {
  if (crc32Table === undefined) {
    crc32Table = new Uint32Array(256);
    for (let n = 0; n < 256; n += 1) {
      let c = n;
      for (let k = 0; k < 8; k += 1) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
      crc32Table[n] = c >>> 0;
    }
  }
  const table = crc32Table;
  let value = ~crc >>> 0;
  for (let i = 0; i < bytes.length; i += 1) {
    value = (table[(value ^ (bytes[i] as number)) & 0xff] as number) ^ (value >>> 8);
  }
  return ~value >>> 0;
}

/**
 * A zip entry's name as a safe forward-slash path, or `null` for a folder entry.
 *
 * @throws BedrockReadError `unsafe-path` for a path that could leave the folder it is unpacked
 *   into: absolute, with a drive, with `..`, or with a character a file name cannot have.
 */
export function safeMcworldPath(name: string): string | null {
  const slashed = name.replaceAll('\\', '/');
  if (slashed.endsWith('/')) return null;
  const unsafe = (): BedrockReadError =>
    new BedrockReadError(
      'unsafe-path',
      'This .mcworld file holds a file path that would land outside the world’s folder, so MSM will not unpack it.',
    );
  if (slashed.startsWith('/') || /^[A-Za-z]:/.test(slashed)) throw unsafe();
  const parts: string[] = [];
  for (const part of slashed.split('/')) {
    if (part === '' || part === '.') continue;
    if (part === '..' || !plainName(part)) throw unsafe();
    parts.push(part);
  }
  if (parts.length === 0) return null;
  return parts.join('/');
}

/** Whether a path segment has no control character and none Windows forbids in a name. */
function plainName(part: string): boolean {
  for (let i = 0; i < part.length; i += 1) {
    const code = part.charCodeAt(i);
    if (code < 0x20 || ':*?"<>|'.includes(part.charAt(i))) return false;
  }
  return true;
}

interface ZipEntry {
  path: string;
  method: number;
  crc: number;
  compressedSize: number;
  size: number;
  headerAt: number;
}

async function range(source: McworldSource, from: number, length: number): Promise<Uint8Array> {
  const bytes = await source.readRange(from, length);
  if (bytes.length < length) throw badZip('It ends before its own contents do.');
  return bytes.length === length ? bytes : bytes.subarray(0, length);
}

/** Reads a zip's directory: every file entry with a safe path. */
async function readDirectory(source: McworldSource, limits: McworldLimits): Promise<ZipEntry[]> {
  if (source.size < 22) throw badZip('It is too short to be a zip file.');
  const tailLength = Math.min(source.size, 22 + 0xffff);
  const tailAt = source.size - tailLength;
  const tail = await range(source, tailAt, tailLength);
  let end = -1;
  for (let at = tail.length - 22; at >= 0; at -= 1) {
    if (u32(tail, at) === SIG_END && at + 22 + u16(tail, at + 20) <= tail.length) {
      end = at;
      break;
    }
  }
  if (end < 0) throw badZip('It has no zip directory.');
  let count = u16(tail, end + 10);
  let directorySize = u32(tail, end + 12);
  let directoryAt = u32(tail, end + 16);
  if (count === 0xffff || directorySize === 0xffffffff || directoryAt === 0xffffffff) {
    const locatorAt = tailAt + end - 20;
    if (locatorAt < 0) throw badZip('Its zip directory is broken.');
    const locator = await range(source, locatorAt, 20);
    if (u32(locator, 0) !== SIG_LOCATOR64) throw badZip('Its zip directory is broken.');
    const record = await range(source, u64(locator, 8), 56);
    if (u32(record, 0) !== SIG_END64) throw badZip('Its zip directory is broken.');
    count = u64(record, 32);
    directorySize = u64(record, 40);
    directoryAt = u64(record, 48);
  }
  if (count > limits.entries) {
    throw new BedrockReadError(
      'too-large',
      `This .mcworld file lists ${count} files, more than MSM unpacks (${limits.entries}).`,
    );
  }
  if (directorySize > MAX_DIRECTORY_BYTES || directoryAt + directorySize > source.size) {
    throw badZip('Its zip directory is broken.');
  }
  const directory = await range(source, directoryAt, directorySize);
  const decoder = new TextDecoder('utf-8');
  const entries: ZipEntry[] = [];
  const seen = new Set<string>();
  let at = 0;
  for (let i = 0; i < count; i += 1) {
    if (at + 46 > directory.length || u32(directory, at) !== SIG_CENTRAL) {
      throw badZip('Its zip directory is broken.');
    }
    const flags = u16(directory, at + 8);
    const method = u16(directory, at + 10);
    const crc = u32(directory, at + 16);
    let compressedSize = u32(directory, at + 20);
    let size = u32(directory, at + 24);
    const nameLength = u16(directory, at + 28);
    const extraLength = u16(directory, at + 30);
    const commentLength = u16(directory, at + 32);
    let headerAt = u32(directory, at + 42);
    const nameAt = at + 46;
    const extraAt = nameAt + nameLength;
    at = extraAt + extraLength + commentLength;
    if (at > directory.length) throw badZip('Its zip directory is broken.');
    // The 64-bit extra field holds, in this order, each value that is all ones above.
    for (let extra = extraAt; extra + 4 <= extraAt + extraLength; ) {
      const id = u16(directory, extra);
      const length = u16(directory, extra + 2);
      let field = extra + 4;
      extra = field + length;
      if (id !== 1 || extra > extraAt + extraLength) continue;
      if (size === 0xffffffff && field + 8 <= extra) {
        size = u64(directory, field);
        field += 8;
      }
      if (compressedSize === 0xffffffff && field + 8 <= extra) {
        compressedSize = u64(directory, field);
        field += 8;
      }
      if (headerAt === 0xffffffff && field + 8 <= extra) headerAt = u64(directory, field);
    }
    const path = safeMcworldPath(decoder.decode(directory.subarray(nameAt, extraAt)));
    if (path === null) continue;
    if ((flags & 1) === 1) throw badZip('It is protected with a password.');
    if (method !== 0 && method !== 8) throw badZip('It is compressed in a way MSM cannot read.');
    if (seen.has(path)) throw badZip('It holds the same file twice.');
    seen.add(path);
    entries.push({ path, method, crc, compressedSize, size, headerAt });
  }
  return entries;
}

/** Finds the world inside the zip: `level.dat` at the root, or in the one folder that has one. */
function worldRoot(entries: readonly ZipEntry[]): string {
  if (entries.some((entry) => entry.path === BEDROCK_LEVEL_DAT)) return '';
  const folders = entries
    .filter((entry) => {
      const parts = entry.path.split('/');
      return parts.length === 2 && parts[1] === BEDROCK_LEVEL_DAT;
    })
    .map((entry) => entry.path.slice(0, -BEDROCK_LEVEL_DAT.length));
  if (folders.length === 1) return folders[0] as string;
  if (folders.length > 1) throw badZip('It holds more than one world.');
  throw new BedrockReadError(
    'no-level-dat',
    'This .mcworld file has no level.dat, so it holds no Bedrock world.',
  );
}

async function unpackEntry(
  source: McworldSource,
  entry: ZipEntry,
  writer: McworldFileWriter,
  onBytes: (count: number) => void,
  signal: BedrockStopSignal | undefined,
): Promise<void> {
  const header = await range(source, entry.headerAt, 30);
  if (u32(header, 0) !== SIG_LOCAL) throw badZip('One of its files is not where it says.');
  let at = entry.headerAt + 30 + u16(header, 26) + u16(header, 28);
  let left = entry.compressedSize;
  if (at + left > source.size) throw badZip('It ends before its own contents do.');
  let crc = 0;
  let written = 0;
  const produced: Uint8Array[] = [];
  const inflate =
    entry.method === 8
      ? new Inflate((chunk) => {
          produced.push(chunk);
        })
      : null;
  const flush = async (): Promise<void> => {
    for (const chunk of produced.splice(0)) {
      if (chunk.length === 0) continue;
      written += chunk.length;
      if (written > entry.size) throw badZip('One of its files is larger than it says.');
      crc = crc32(chunk, crc);
      await writer.write(chunk);
      onBytes(chunk.length);
    }
  };
  if (left === 0 && inflate !== null && entry.size !== 0) {
    throw badZip('One of its files is damaged.');
  }
  while (left > 0) {
    checkStop(signal);
    const part = await range(source, at, Math.min(PIECE, left));
    at += part.length;
    left -= part.length;
    if (inflate === null) produced.push(part);
    else {
      for (let from = 0; from < part.length; from += INFLATE_PIECE) {
        const piece = part.subarray(from, from + INFLATE_PIECE);
        try {
          inflate.push(piece, left === 0 && from + INFLATE_PIECE >= part.length);
        } catch {
          throw badZip('One of its files is damaged.');
        }
        await flush();
      }
    }
    await flush();
  }
  if (written !== entry.size || crc !== entry.crc) throw badZip('One of its files is damaged.');
}

/**
 * Unpacks a `.mcworld` into the sink: finds `level.dat` at the zip's root or one folder down and
 * writes the files beside it, by their paths from the world folder. Every path, the entry count
 * and the total size are checked before the first file is written; each file's length and
 * checksum are checked as it is written. After a refusal part-way the sink's folder holds an
 * incomplete world: the caller removes it.
 *
 * @returns What was unpacked, or `bad-zip`, `no-level-dat`, `unsafe-path`, `too-large`,
 *   `read-failed` or `cancelled`. Never throws.
 */
export function readMcworld(
  source: McworldSource,
  sink: McworldSink,
  options: McworldOptions = {},
): Promise<BedrockResult<McworldRead>> {
  return bedrockAttempt(async () => {
    const limits = options.limits ?? MCWORLD_LIMITS;
    const entries = await readDirectory(source, limits);
    const root = worldRoot(entries);
    const world = entries
      .filter((entry) => entry.path.startsWith(root))
      .sort((a, b) => a.headerAt - b.headerAt);
    let totalBytes = 0;
    for (const entry of world) totalBytes += entry.size;
    if (totalBytes > limits.totalBytes) {
      throw new BedrockReadError(
        'too-large',
        'This .mcworld file unpacks to more than MSM has room for.',
      );
    }
    let bytes = 0;
    const files: McworldRead['files'] = [];
    for (const entry of world) {
      checkStop(options.signal);
      const path = entry.path.slice(root.length);
      const writer = await sink.create(path);
      try {
        await unpackEntry(
          source,
          entry,
          writer,
          (count) => {
            bytes += count;
            options.onProgress?.({ bytes, totalBytes });
          },
          options.signal,
        );
      } finally {
        await writer.close();
      }
      files.push({ path, size: entry.size });
    }
    return { root, files, totalBytes };
  }, 'read-failed');
}

/** What {@link writeMcworld} packed. */
export interface McworldWritten {
  /** The entries in the order written. */
  files: { path: string; size: number }[];
  /** The zip's size. */
  bytes: number;
  /** Whether `levelname.txt` was added because the folder had none. */
  addedLevelName: boolean;
}

/** Options of {@link writeMcworld}. */
export interface WriteMcworldOptions extends McworldOptions {
  /**
   * The world's name for `levelname.txt` when the folder has none; `LevelName` from the folder's
   * `level.dat` when left out.
   */
  levelName?: string;
  /**
   * Store the files as they are instead of deflating at level 1. The tables are already
   * compressed, so deflate gains little; it is the default because every zip reader takes a
   * deflated entry whose sizes follow its data, which is the form a streaming writer makes.
   */
  store?: boolean;
  /** The time stamped on every entry; now when left out. */
  modified?: Date;
}

async function wholeFile(folder: McworldFolder, path: string, size: number): Promise<Uint8Array> {
  const bytes = await folder.readRange(path, 0, size);
  return bytes.length > size ? bytes.subarray(0, size) : bytes;
}

/**
 * Packs a world folder as a `.mcworld`: `level.dat` first, then `levelname.txt` (added from the
 * world's name when the folder has none), then everything else the folder holds, with forward
 * slashes, no folder around them and no entries for the folders themselves.
 *
 * @returns What was packed, or `no-level-dat`, `bad-level-dat`, `unsafe-path`, `too-large`,
 *   `read-failed` or `cancelled`. Never throws; after a refusal the output is incomplete and the
 *   caller removes it.
 */
export function writeMcworld(
  folder: McworldFolder,
  out: McworldFileWriter,
  options: WriteMcworldOptions = {},
): Promise<BedrockResult<McworldWritten>> {
  return bedrockAttempt(async () => {
    const limits = options.limits ?? MCWORLD_LIMITS;
    const listed = await folder.list();
    const files: { path: string; size: number; source: string | null }[] = [];
    for (const file of listed) {
      const path = safeMcworldPath(file.path);
      if (path !== null) files.push({ path, size: file.size, source: file.path });
    }
    const levelDat = files.find((file) => file.path === BEDROCK_LEVEL_DAT);
    if (levelDat === undefined) {
      throw new BedrockReadError(
        'no-level-dat',
        'This folder has no level.dat, so it is not a Bedrock world.',
      );
    }
    let nameBytes: Uint8Array | null = null;
    if (!files.some((file) => file.path === BEDROCK_LEVEL_NAME_FILE)) {
      const name =
        options.levelName ??
        nbtString(
          readBedrockLevelDat(await wholeFile(folder, levelDat.source as string, levelDat.size))
            .root,
          'LevelName',
        ) ??
        '';
      if (name.trim() !== '') {
        nameBytes = new TextEncoder().encode(name.trim());
        files.push({ path: BEDROCK_LEVEL_NAME_FILE, size: nameBytes.length, source: null });
      }
    }
    const rank = (path: string): number =>
      path === BEDROCK_LEVEL_DAT ? 0 : path === BEDROCK_LEVEL_NAME_FILE ? 1 : 2;
    files.sort(
      (a, b) => rank(a.path) - rank(b.path) || (a.path < b.path ? -1 : a.path > b.path ? 1 : 0),
    );
    let totalBytes = 0;
    for (const file of files) totalBytes += file.size;
    if (
      files.length > Math.min(limits.entries, MCWORLD_WRITE_MAX.entries) ||
      totalBytes > Math.min(limits.totalBytes, MCWORLD_WRITE_MAX.totalBytes)
    ) {
      throw new BedrockReadError(
        'too-large',
        'This world is too large to pack as one .mcworld file; it stays a folder.',
      );
    }

    const pending: Uint8Array[] = [];
    let failure: unknown = null;
    let zipBytes = 0;
    const zip = new Zip((error, chunk) => {
      if (error !== null) failure = error;
      else pending.push(chunk);
    });
    const flush = async (): Promise<void> => {
      if (failure !== null) throw failure;
      for (const chunk of pending.splice(0)) {
        if (chunk.length === 0) continue;
        zipBytes += chunk.length;
        await out.write(chunk);
      }
    };
    const modified = options.modified ?? new Date();
    let bytes = 0;
    for (const file of files) {
      checkStop(options.signal);
      const entry =
        options.store === true
          ? new ZipPassThrough(file.path)
          : new ZipDeflate(file.path, { level: 1 });
      entry.mtime = modified;
      zip.add(entry);
      if (file.source === null) entry.push(nameBytes ?? new Uint8Array(0), true);
      else {
        let at = 0;
        while (at < file.size) {
          checkStop(options.signal);
          const part = await folder.readRange(file.source, at, Math.min(PIECE, file.size - at));
          if (part.length === 0) {
            throw new BedrockReadError(
              'read-failed',
              `The file ${file.path} of this world is shorter than it was when MSM listed it.`,
            );
          }
          at += part.length;
          entry.push(part, false);
          await flush();
          bytes += part.length;
          options.onProgress?.({ bytes, totalBytes });
        }
        entry.push(new Uint8Array(0), true);
      }
      await flush();
    }
    zip.end();
    await flush();
    return {
      files: files.map(({ path, size }) => ({ path, size })),
      bytes: zipBytes,
      addedLevelName: nameBytes !== null,
    };
  }, 'read-failed');
}

/** A `.mcworld` held in memory as a {@link McworldSource}: the in-memory path of the tests. */
export function memoryMcworldSource(bytes: Uint8Array): McworldSource {
  return {
    size: bytes.length,
    readRange: async (from, length) => bytes.subarray(from, from + length),
  };
}

/** A sink that keeps what is written in memory, by path. */
export function memoryMcworldSink(): McworldSink & { files: Map<string, Uint8Array> } {
  const files = new Map<string, Uint8Array>();
  return {
    files,
    create: async (path) => {
      const chunks: Uint8Array[] = [];
      return {
        write: async (chunk) => {
          chunks.push(chunk.slice());
        },
        close: async () => {
          files.set(path, concat(chunks));
        },
      };
    },
  };
}

/** A world held in memory, by path, as a {@link McworldFolder}. */
export function memoryMcworldFolder(files: ReadonlyMap<string, Uint8Array>): McworldFolder {
  return {
    list: async () => [...files].map(([path, bytes]) => ({ path, size: bytes.length })),
    readRange: async (path, from, length) => {
      const bytes = files.get(path);
      if (bytes === undefined) throw new Error(`No file ${path}.`);
      return bytes.subarray(from, from + length);
    },
  };
}

/** A writer that keeps the zip in memory; `bytes()` gives it once the writing is done. */
export function memoryMcworldWriter(): McworldFileWriter & { bytes(): Uint8Array } {
  const chunks: Uint8Array[] = [];
  return {
    write: async (chunk) => {
      chunks.push(chunk.slice());
    },
    close: async () => {},
    bytes: () => concat(chunks),
  };
}

function concat(chunks: readonly Uint8Array[]): Uint8Array {
  let size = 0;
  for (const chunk of chunks) size += chunk.length;
  const out = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.length;
  }
  return out;
}
