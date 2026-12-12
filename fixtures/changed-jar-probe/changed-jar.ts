/**
 * The B1341 spike's small jar writer (ADR 0151 R2): a changed copy of a jar written from the original's entries **as
 * stored**. Every entry the change does not touch is copied byte for byte (its local header, extra field, compressed
 * bytes and data descriptor, never inflated and deflated again), the changed and added entries are deflated afresh,
 * removed entries are left out, and the central directory and its end record are written fresh. No Zip64 (the probe's
 * jars are small; a Zip64 original is refused by name). Pure: buffers in, buffers out.
 *
 * This is the spike's measuring tool, not B1258's writer; B1258 writes its own in the bring-in process and checks it
 * against `docs/reference/spikes/b1341/README.md`.
 *
 * Only erasable TypeScript and `node:` imports (run by Node's type stripping).
 */
import { crc32, deflateRawSync } from 'node:zlib';

const LOCAL = 0x04034b50;
const CENTRAL = 0x02014b50;
const END = 0x06054b50;
const DESCRIPTOR = 0x08074b50;
/** General purpose flag bit 3: sizes and CRC-32 follow the data in a data descriptor. */
const HAS_DESCRIPTOR = 0x0008;
/** General purpose flag bit 11: the name is UTF-8. */
const UTF8_NAME = 0x0800;
/** 1980-01-01 00:00, the earliest MS-DOS date, for added entries. */
const DOS_DATE = (0 << 9) | (1 << 5) | 1;

/** One entry as the original's central directory names it, with where its local record lies. */
export interface StoredEntry {
  name: string;
  method: number;
  flags: number;
  crc: number;
  compressedSize: number;
  size: number;
  /** The whole central directory record (fixed part, name, extra field, comment). */
  central: Buffer;
  /** Where the local record starts in the original. */
  localOffset: number;
  /** The local record's length: header, name, extra field, compressed bytes and the data descriptor if any. */
  localLength: number;
  /** The data descriptor's length (0, 12 without its signature, 16 with it). */
  descriptorLength: number;
}

/** The entries of a zip file, in the central directory's order. Refuses Zip64 and archives on several disks. */
export function readStoredEntries(zip: Buffer): StoredEntry[] {
  const end = findEnd(zip);
  const count = zip.readUInt16LE(end + 10);
  const centralSize = zip.readUInt32LE(end + 12);
  const centralOffset = zip.readUInt32LE(end + 16);
  if (count === 0xffff || centralSize === 0xffffffff || centralOffset === 0xffffffff) {
    throw new Error('a Zip64 archive: the spike writer does not copy Zip64');
  }
  if (zip.readUInt16LE(end + 4) !== 0 || zip.readUInt16LE(end + 6) !== 0) {
    throw new Error('an archive on several disks');
  }
  const entries: StoredEntry[] = [];
  let at = centralOffset;
  for (let i = 0; i < count; i++) {
    if (zip.readUInt32LE(at) !== CENTRAL) throw new Error(`no central record ${i} at ${at}`);
    const flags = zip.readUInt16LE(at + 8);
    const method = zip.readUInt16LE(at + 10);
    const crc = zip.readUInt32LE(at + 16);
    const compressedSize = zip.readUInt32LE(at + 20);
    const size = zip.readUInt32LE(at + 24);
    const nameLength = zip.readUInt16LE(at + 28);
    const extraLength = zip.readUInt16LE(at + 30);
    const commentLength = zip.readUInt16LE(at + 32);
    const localOffset = zip.readUInt32LE(at + 42);
    if (compressedSize === 0xffffffff || size === 0xffffffff || localOffset === 0xffffffff) {
      throw new Error('a Zip64 entry: the spike writer does not copy Zip64');
    }
    const recordLength = 46 + nameLength + extraLength + commentLength;
    const name = zip.toString('utf8', at + 46, at + 46 + nameLength);
    if (zip.readUInt32LE(localOffset) !== LOCAL) throw new Error(`no local header for ${name}`);
    const localName = zip.readUInt16LE(localOffset + 26);
    const localExtra = zip.readUInt16LE(localOffset + 28);
    const dataEnd = localOffset + 30 + localName + localExtra + compressedSize;
    let descriptorLength = 0;
    if ((flags & HAS_DESCRIPTOR) !== 0) {
      descriptorLength = zip.readUInt32LE(dataEnd) === DESCRIPTOR ? 16 : 12;
    }
    entries.push({
      name,
      method,
      flags,
      crc,
      compressedSize,
      size,
      central: Buffer.from(zip.subarray(at, at + recordLength)),
      localOffset,
      localLength: dataEnd + descriptorLength - localOffset,
      descriptorLength,
    });
    at += recordLength;
  }
  return entries;
}

function findEnd(zip: Buffer): number {
  const lowest = Math.max(0, zip.length - 22 - 0xffff);
  for (let at = zip.length - 22; at >= lowest; at--) {
    if (zip.readUInt32LE(at) === END && at + 22 + zip.readUInt16LE(at + 20) === zip.length) {
      return at;
    }
  }
  throw new Error('no end of central directory record');
}

/** What a changed copy changes: files written whole (replaced or added) and paths taken out. */
export interface JarChanges {
  put: ReadonlyMap<string, Uint8Array>;
  remove: ReadonlySet<string>;
}

/** What the writer did, by count. */
export interface ChangedJarStats {
  copied: number;
  copiedWithDescriptor: number;
  copiedStored: number;
  copiedDeflated: number;
  replaced: number;
  added: number;
  removed: number;
  /** Copied entries whose local record in the copy equals the original's byte for byte (always all of them). */
  copiedBytesEqual: number;
}

/** Writes the changed copy of `original` (see the file comment). */
export function changedJar(
  original: Buffer,
  changes: JarChanges,
): { bytes: Buffer; stats: ChangedJarStats } {
  const entries = readStoredEntries(original);
  const parts: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  const stats: ChangedJarStats = {
    copied: 0,
    copiedWithDescriptor: 0,
    copiedStored: 0,
    copiedDeflated: 0,
    replaced: 0,
    added: 0,
    removed: 0,
    copiedBytesEqual: 0,
  };
  const seen = new Set<string>();
  for (const entry of entries) {
    seen.add(entry.name);
    if (changes.remove.has(entry.name)) {
      stats.removed++;
      continue;
    }
    const put = changes.put.get(entry.name);
    if (put !== undefined) {
      const written = writeEntry(
        entry.name,
        put,
        offset,
        entry.central.readUInt16LE(12),
        entry.central.readUInt16LE(14),
      );
      parts.push(written.local);
      central.push(written.central);
      offset += written.local.length;
      stats.replaced++;
      continue;
    }
    const local = original.subarray(entry.localOffset, entry.localOffset + entry.localLength);
    const record = Buffer.from(entry.central);
    record.writeUInt32LE(offset, 42);
    parts.push(local);
    central.push(record);
    offset += local.length;
    stats.copied++;
    if (entry.descriptorLength > 0) stats.copiedWithDescriptor++;
    if (entry.method === 0) stats.copiedStored++;
    if (entry.method === 8) stats.copiedDeflated++;
  }
  for (const [name, bytes] of [...changes.put].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
    if (seen.has(name)) continue;
    const written = writeEntry(name, bytes, offset, 0, DOS_DATE);
    parts.push(written.local);
    central.push(written.central);
    offset += written.local.length;
    stats.added++;
  }
  const centralBytes = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(END, 0);
  end.writeUInt16LE(central.length, 8);
  end.writeUInt16LE(central.length, 10);
  end.writeUInt32LE(centralBytes.length, 12);
  end.writeUInt32LE(offset, 16);
  const bytes = Buffer.concat([...parts, centralBytes, end]);
  // Read the copy back: every copied entry's local record is the original's, byte for byte.
  const byName = new Map(entries.map((entry) => [entry.name, entry]));
  for (const copy of readStoredEntries(bytes)) {
    const was = byName.get(copy.name);
    if (was === undefined || changes.put.has(copy.name)) continue;
    const before = original.subarray(was.localOffset, was.localOffset + was.localLength);
    const after = bytes.subarray(copy.localOffset, copy.localOffset + copy.localLength);
    if (before.equals(after)) stats.copiedBytesEqual++;
  }
  return { bytes, stats };
}

/** A new entry, deflated (or stored when empty), with no data descriptor. */
function writeEntry(
  name: string,
  data: Uint8Array,
  offset: number,
  time: number,
  date: number,
): { local: Buffer; central: Buffer } {
  const nameBytes = Buffer.from(name, 'utf8');
  const flags = /^[\x20-\x7e]*$/.test(name) ? 0 : UTF8_NAME;
  const method = data.length === 0 ? 0 : 8;
  const compressed = method === 8 ? deflateRawSync(data, { level: 9 }) : Buffer.from(data);
  const crc = crc32(data) >>> 0;
  const local = Buffer.alloc(30);
  local.writeUInt32LE(LOCAL, 0);
  local.writeUInt16LE(20, 4);
  local.writeUInt16LE(flags, 6);
  local.writeUInt16LE(method, 8);
  local.writeUInt16LE(time, 10);
  local.writeUInt16LE(date, 12);
  local.writeUInt32LE(crc, 14);
  local.writeUInt32LE(compressed.length, 18);
  local.writeUInt32LE(data.length, 22);
  local.writeUInt16LE(nameBytes.length, 26);
  local.writeUInt16LE(0, 28);
  const record = Buffer.alloc(46);
  record.writeUInt32LE(CENTRAL, 0);
  record.writeUInt16LE(20, 4);
  record.writeUInt16LE(20, 6);
  record.writeUInt16LE(flags, 8);
  record.writeUInt16LE(method, 10);
  record.writeUInt16LE(time, 12);
  record.writeUInt16LE(date, 14);
  record.writeUInt32LE(crc, 16);
  record.writeUInt32LE(compressed.length, 20);
  record.writeUInt32LE(data.length, 24);
  record.writeUInt16LE(nameBytes.length, 28);
  record.writeUInt32LE(offset, 42);
  return {
    local: Buffer.concat([local, nameBytes, compressed]),
    central: Buffer.concat([record, nameBytes]),
  };
}
