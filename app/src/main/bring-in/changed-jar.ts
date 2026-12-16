/**
 * **Make a changed copy for my game** (ADR 0151 R2 as amended after the spike B1341; B1258): a
 * new jar written from a mod's jar and an add-on's changes, in the bring-in process.
 *
 * - Every entry the changes do not touch is copied **as stored**: its local header, extra field,
 *   compressed bytes and data descriptor, byte for byte, never inflated and deflated again
 *   (CJ8). Class files, Mixin configurations, a Fabric mod's `fabric.mod.json`, access widener
 *   and nested jars under `META-INF/jars/`, and a NeoForge mod's `META-INF/neoforge.mods.toml`,
 *   access transformer and nested jars under `META-INF/jarjar/` with their `metadata.json` are
 *   such entries (CJ10; the same writer for both loaders, ADR 0159 D7 and NQ11, B1416): a change
 *   may name only a file below `assets/<namespace>/` or `data/<namespace>/`, never a class or
 *   anything in `META-INF/`.
 * - A file the changes write is replaced in place or added after the copied entries, deflated
 *   afresh; a path the changes take out is left out (CJ1 to CJ5; never a `filter`, CJ6).
 * - A signed jar's signature files (`META-INF/<name>.SF` and its `.RSA`, `.DSA` or `.EC` block,
 *   and `SIG-*` files) are left out and `META-INF/MANIFEST.MF` is kept as stored, so the copy is
 *   a plain unsigned jar (CJ9; the game never checks a mod's signature).
 * - The central directory and its end record are written fresh. A Zip64 original, an archive on
 *   several disks, an encrypted entry or two entries of one name are refused by name.
 *
 * Pure but for {@link changedJarJob}'s read of the base file: only `node:` imports and erasable
 * TypeScript, so `fixtures/changed-jar-probe` runs this very writer with Node (the exit check of
 * B1258). Nothing here is run, loaded or read beyond the zip records.
 *
 * @packageDocumentation
 */

import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { crc32, deflateRawSync } from 'node:zlib';

const LOCAL = 0x04034b50;
const CENTRAL = 0x02014b50;
const END = 0x06054b50;
const ZIP64_LOCATOR = 0x07064b50;
const DESCRIPTOR = 0x08074b50;
/** General purpose flag bit 0: the entry is encrypted. */
const ENCRYPTED = 0x0001;
/** General purpose flag bit 3: sizes and CRC-32 follow the data in a data descriptor. */
const HAS_DESCRIPTOR = 0x0008;
/** General purpose flag bit 11: the name is UTF-8. */
const UTF8_NAME = 0x0800;
/** 1980-01-01 00:00, the earliest MS-DOS date, for added entries. */
const DOS_DATE = (0 << 9) | (1 << 5) | 1;
/** The most entries a zip holds without Zip64. */
const ENTRIES_MAX = 0xffff;
/** The largest offset or size without Zip64. */
const OFFSET_MAX = 0xffffffff;

/** Why a changed copy was not written. */
export type ChangedJarErrorCode =
  /** Not a zip archive, or records that do not hold together. */
  | 'damaged'
  /** A Zip64 original, or a copy that would need Zip64. */
  | 'zip64'
  /** An encrypted entry, or an archive on several disks. */
  | 'unsupported'
  /** A change names a path the copy may not change (a class, `META-INF/`, outside `assets/` and `data/`). */
  | 'not-allowed';

/** A copy that could not be written, with its sentence. */
export class ChangedJarError extends Error {
  readonly code: ChangedJarErrorCode;

  constructor(code: ChangedJarErrorCode, message: string) {
    super(message);
    this.name = 'ChangedJarError';
    this.code = code;
  }
}

/** One entry as the original's central directory names it, with where its local record lies. */
export interface StoredEntry {
  readonly name: string;
  readonly method: number;
  readonly flags: number;
  readonly compressedSize: number;
  readonly size: number;
  /** The whole central directory record (fixed part, name, extra field, comment). */
  readonly central: Uint8Array;
  /** Where the local record starts in the original. */
  readonly localOffset: number;
  /** The local record's length: header, name, extra field, compressed bytes and data descriptor. */
  readonly localLength: number;
  /** The data descriptor's length (0, 12 without its signature, 16 with it). */
  readonly descriptorLength: number;
}

/** What a changed copy changes: files written whole (replaced or added) and paths taken out. */
export interface ChangedJarChanges {
  readonly put: ReadonlyMap<string, Uint8Array>;
  readonly remove: ReadonlySet<string>;
}

/** What the writer did, by count. */
export interface ChangedJarStats {
  /** Entries copied as stored. */
  copied: number;
  /** Of those, entries with a data descriptor. */
  copiedWithDescriptor: number;
  replaced: number;
  added: number;
  /** Entries the changes took out. */
  removed: number;
  /** The signature files left out (`META-INF/*.SF` and their blocks). */
  signatureFiles: string[];
  /** Copied entries whose local record in the copy equals the original's (always all of them). */
  copiedBytesEqual: number;
}

const decoder = new TextDecoder();
const encoder = new TextEncoder();

/** A file of a signed jar's signature: `META-INF/<name>.SF`, its block, or a `SIG-` file. */
export function isSignatureFile(name: string): boolean {
  return /^META-INF\/(?:[^/]+\.(?:SF|RSA|DSA|EC)|SIG-[^/]+)$/i.test(name);
}

/**
 * Whether a change may name `path`: a file below `assets/<namespace>/` or `data/<namespace>/`,
 * with no empty, `.` or `..` part, no backslash, and never a class file (R2: classes, the mod's
 * description, its Mixin configurations and nested jars stay byte for byte).
 */
export function isChangeablePath(path: string): boolean {
  if (path.length > 1024 || path.includes('\\') || path.includes('\0')) return false;
  const parts = path.split('/');
  if (parts.length < 3 || parts.some((part) => part === '' || part === '.' || part === '..')) {
    return false;
  }
  if (parts[0] !== 'assets' && parts[0] !== 'data') return false;
  return !path.toLowerCase().endsWith('.class');
}

const u16 = (bytes: Uint8Array, at: number): number =>
  (bytes[at] ?? 0) | ((bytes[at + 1] ?? 0) << 8);
const u32 = (bytes: Uint8Array, at: number): number =>
  (u16(bytes, at) | (u16(bytes, at + 2) << 16)) >>> 0;

function put16(bytes: Uint8Array, at: number, value: number): void {
  bytes[at] = value & 0xff;
  bytes[at + 1] = (value >>> 8) & 0xff;
}

function put32(bytes: Uint8Array, at: number, value: number): void {
  put16(bytes, at, value & 0xffff);
  put16(bytes, at + 2, (value >>> 16) & 0xffff);
}

const damaged = (what: string): ChangedJarError =>
  new ChangedJarError('damaged', `This mod's file is damaged: ${what}.`);

function findEnd(zip: Uint8Array): number {
  const lowest = Math.max(0, zip.length - 22 - 0xffff);
  for (let at = zip.length - 22; at >= lowest; at--) {
    if (u32(zip, at) === END && at + 22 + u16(zip, at + 20) === zip.length) return at;
  }
  throw new ChangedJarError('damaged', 'This is not a jar MSM can read.');
}

/**
 * The entries of a zip file, in the central directory's order, each with where its local record
 * lies. Every offset and length is checked against the file.
 *
 * @throws ChangedJarError With `damaged`, `zip64` or `unsupported`.
 */
export function readStoredEntries(zip: Uint8Array): StoredEntry[] {
  const end = findEnd(zip);
  const count = u16(zip, end + 10);
  const centralSize = u32(zip, end + 12);
  const centralOffset = u32(zip, end + 16);
  if (
    count === ENTRIES_MAX ||
    centralSize === OFFSET_MAX ||
    centralOffset === OFFSET_MAX ||
    (end >= 20 && u32(zip, end - 20) === ZIP64_LOCATOR)
  ) {
    throw new ChangedJarError(
      'zip64',
      'This mod’s file is a large-format (Zip64) jar, which MSM does not make changed copies of. Your add-on still changes it from above.',
    );
  }
  if (u16(zip, end + 4) !== 0 || u16(zip, end + 6) !== 0 || u16(zip, end + 8) !== count) {
    throw new ChangedJarError('unsupported', 'This mod’s file is spread over several parts.');
  }
  if (centralOffset + centralSize > end) throw damaged('its table of contents runs past its end');
  const entries: StoredEntry[] = [];
  const names = new Set<string>();
  let at = centralOffset;
  for (let i = 0; i < count; i++) {
    if (at + 46 > end || u32(zip, at) !== CENTRAL) throw damaged(`entry ${i + 1} is missing`);
    const flags = u16(zip, at + 8);
    const method = u16(zip, at + 10);
    const compressedSize = u32(zip, at + 20);
    const size = u32(zip, at + 24);
    const nameLength = u16(zip, at + 28);
    const extraLength = u16(zip, at + 30);
    const commentLength = u16(zip, at + 32);
    const localOffset = u32(zip, at + 42);
    const recordLength = 46 + nameLength + extraLength + commentLength;
    if (at + recordLength > end) throw damaged(`entry ${i + 1} runs past the table`);
    const name = decoder.decode(zip.subarray(at + 46, at + 46 + nameLength));
    if (compressedSize === OFFSET_MAX || size === OFFSET_MAX || localOffset === OFFSET_MAX) {
      throw new ChangedJarError(
        'zip64',
        'This mod’s file is a large-format (Zip64) jar, which MSM does not make changed copies of. Your add-on still changes it from above.',
      );
    }
    if ((flags & ENCRYPTED) !== 0) {
      throw new ChangedJarError('unsupported', 'This mod’s file has a locked (encrypted) entry.');
    }
    if (names.has(name)) throw damaged(`it holds two files named ${JSON.stringify(name)}`);
    names.add(name);
    if (localOffset + 30 > centralOffset || u32(zip, localOffset) !== LOCAL) {
      throw damaged(`${JSON.stringify(name)} has no local header`);
    }
    const localName = u16(zip, localOffset + 26);
    const localExtra = u16(zip, localOffset + 28);
    const dataEnd = localOffset + 30 + localName + localExtra + compressedSize;
    let descriptorLength = 0;
    if ((flags & HAS_DESCRIPTOR) !== 0) {
      descriptorLength = dataEnd + 4 <= centralOffset && u32(zip, dataEnd) === DESCRIPTOR ? 16 : 12;
    }
    if (dataEnd + descriptorLength > centralOffset) {
      throw damaged(`${JSON.stringify(name)} runs into the table of contents`);
    }
    entries.push({
      name,
      method,
      flags,
      compressedSize,
      size,
      // A copy, never a view: a Node `Buffer`'s `slice` would share the original's bytes.
      central: Uint8Array.from(zip.subarray(at, at + recordLength)),
      localOffset,
      localLength: dataEnd + descriptorLength - localOffset,
      descriptorLength,
    });
    at += recordLength;
  }
  return entries;
}

/** A new entry, deflated (or stored when empty), with no data descriptor. */
function writeEntry(
  name: string,
  data: Uint8Array,
  offset: number,
  time: number,
  date: number,
): { local: Uint8Array; central: Uint8Array } {
  const nameBytes = encoder.encode(name);
  const flags = /^[\x20-\x7e]*$/.test(name) ? 0 : UTF8_NAME;
  const method = data.length === 0 ? 0 : 8;
  const compressed = method === 8 ? new Uint8Array(deflateRawSync(data, { level: 9 })) : data;
  const crc = crc32(data) >>> 0;
  const local = new Uint8Array(30 + nameBytes.length + compressed.length);
  put32(local, 0, LOCAL);
  put16(local, 4, 20);
  put16(local, 6, flags);
  put16(local, 8, method);
  put16(local, 10, time);
  put16(local, 12, date);
  put32(local, 14, crc);
  put32(local, 18, compressed.length);
  put32(local, 22, data.length);
  put16(local, 26, nameBytes.length);
  local.set(nameBytes, 30);
  local.set(compressed, 30 + nameBytes.length);
  const central = new Uint8Array(46 + nameBytes.length);
  put32(central, 0, CENTRAL);
  put16(central, 4, 20);
  put16(central, 6, 20);
  put16(central, 8, flags);
  put16(central, 10, method);
  put16(central, 12, time);
  put16(central, 14, date);
  put32(central, 16, crc);
  put32(central, 20, compressed.length);
  put32(central, 24, data.length);
  put16(central, 28, nameBytes.length);
  put32(central, 42, offset);
  central.set(nameBytes, 46);
  return { local, central };
}

function concat(parts: readonly Uint8Array[], total: number): Uint8Array {
  const out = new Uint8Array(total);
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

/**
 * Writes the changed copy of `original` (see the file comment).
 *
 * @throws ChangedJarError With `not-allowed` for a change outside `assets/` and `data/` or on a
 *   class, and with the reader's codes for an original it does not copy.
 */
export function writeChangedJar(
  original: Uint8Array,
  changes: ChangedJarChanges,
): { bytes: Uint8Array; stats: ChangedJarStats } {
  // Taking out a signature file is allowed: the copy leaves every one out anyway.
  const removes = [...changes.remove].filter((path) => !isSignatureFile(path));
  for (const path of [...changes.put.keys(), ...removes]) {
    if (!isChangeablePath(path)) {
      throw new ChangedJarError(
        'not-allowed',
        `A changed copy changes only pictures, models, words and data, not ${JSON.stringify(path)}.`,
      );
    }
  }
  const entries = readStoredEntries(original);
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  let centralBytes = 0;
  const stats: ChangedJarStats = {
    copied: 0,
    copiedWithDescriptor: 0,
    replaced: 0,
    added: 0,
    removed: 0,
    signatureFiles: [],
    copiedBytesEqual: 0,
  };
  const push = (local: Uint8Array, record: Uint8Array): void => {
    parts.push(local);
    central.push(record);
    offset += local.length;
    centralBytes += record.length;
  };
  const seen = new Set<string>();
  for (const entry of entries) {
    seen.add(entry.name);
    if (isSignatureFile(entry.name)) {
      stats.signatureFiles.push(entry.name);
      continue;
    }
    if (changes.remove.has(entry.name) && !changes.put.has(entry.name)) {
      stats.removed++;
      continue;
    }
    const replacement = changes.put.get(entry.name);
    if (replacement !== undefined) {
      const written = writeEntry(
        entry.name,
        replacement,
        offset,
        u16(entry.central, 12),
        u16(entry.central, 14),
      );
      push(written.local, written.central);
      stats.replaced++;
      continue;
    }
    if (offset > OFFSET_MAX)
      throw new ChangedJarError('zip64', 'The changed copy would be too large.');
    const local = original.subarray(entry.localOffset, entry.localOffset + entry.localLength);
    const record = Uint8Array.from(entry.central);
    put32(record, 42, offset);
    push(local, record);
    stats.copied++;
    if (entry.descriptorLength > 0) stats.copiedWithDescriptor++;
  }
  const added = [...changes.put.keys()].filter((name) => !seen.has(name)).sort();
  for (const name of added) {
    const bytes = changes.put.get(name) as Uint8Array;
    const written = writeEntry(name, bytes, offset, 0, DOS_DATE);
    push(written.local, written.central);
    stats.added++;
  }
  if (central.length >= ENTRIES_MAX || offset > OFFSET_MAX || offset + centralBytes > OFFSET_MAX) {
    throw new ChangedJarError('zip64', 'The changed copy would be too large.');
  }
  const end = new Uint8Array(22);
  put32(end, 0, END);
  put16(end, 8, central.length);
  put16(end, 10, central.length);
  put32(end, 12, centralBytes);
  put32(end, 16, offset);
  const bytes = concat([...parts, ...central, end], offset + centralBytes + 22);
  // Read the copy back: every copied entry's local record is the original's, byte for byte.
  const byName = new Map(entries.map((entry) => [entry.name, entry]));
  for (const copy of readStoredEntries(bytes)) {
    const was = byName.get(copy.name);
    if (was === undefined || changes.put.has(copy.name)) continue;
    const before = original.subarray(was.localOffset, was.localOffset + was.localLength);
    const after = bytes.subarray(copy.localOffset, copy.localOffset + copy.localLength);
    if (sameBytes(before, after)) stats.copiedBytesEqual++;
  }
  if (stats.copiedBytesEqual !== stats.copied) {
    throw damaged('a copied entry did not come out the same');
  }
  stats.signatureFiles.sort();
  return { bytes, stats };
}

/** The changed copy's file name (R2): `<original name>-changed.jar`. */
export function changedJarFileName(originalName: string): string {
  const stem = originalName.replace(/\.jar$/i, '');
  return `${stem}-changed.jar`;
}

/** What the job is given: the base file, its SHA-512 as brought in, and the changes. */
export interface ChangedJarJobInput {
  /** The base jar, an absolute path main resolved. */
  readonly path: string;
  readonly sha512: string;
  /** The largest base read. */
  readonly maxBytes: number;
  readonly put: readonly { readonly path: string; readonly bytes: Uint8Array }[];
  readonly remove: readonly string[];
}

/** What the job answers. */
export type ChangedJarJobResult =
  | { ok: true; bytes: Uint8Array; sha512: string; stats: ChangedJarStats }
  | { ok: false; code: ChangedJarErrorCode | 'missing' | 'changed' | 'too-large'; reason: string };

/**
 * The bring-in process's job: reads the base, checks it is the file brought in (its SHA-512),
 * and writes the copy. Refusals are answers, not errors.
 */
export async function changedJarJob(input: ChangedJarJobInput): Promise<ChangedJarJobResult> {
  const info = await stat(input.path).catch(() => null);
  if (info === null || !info.isFile()) {
    return {
      ok: false,
      code: 'missing',
      reason: 'The copy of the mod your add-on changes is missing.',
    };
  }
  if (info.size > input.maxBytes) {
    return {
      ok: false,
      code: 'too-large',
      reason: 'This mod’s file is larger than MSM makes changed copies of.',
    };
  }
  const original = new Uint8Array(await readFile(input.path));
  if (createHash('sha512').update(original).digest('hex') !== input.sha512) {
    return {
      ok: false,
      code: 'changed',
      reason:
        'The copy of the mod your add-on changes has changed since it was brought in, so no changed copy was made.',
    };
  }
  try {
    const { bytes, stats } = writeChangedJar(original, {
      put: new Map(input.put.map((file) => [file.path, file.bytes])),
      remove: new Set(input.remove),
    });
    return { ok: true, bytes, sha512: createHash('sha512').update(bytes).digest('hex'), stats };
  } catch (error) {
    if (error instanceof ChangedJarError)
      return { ok: false, code: error.code, reason: error.message };
    throw error;
  }
}
