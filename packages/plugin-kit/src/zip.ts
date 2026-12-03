/**
 * A small zip writer for plugin packages: exactly the zip main reads (`plugin-packages.ts`,
 * B843): one disk, no zip64, files only (folders are implied by paths), UTF-8 names, deflate or
 * stored, regular files with mode 644 marked as made on Unix, every CRC set. The output is the
 * same for the same files: entries keep the given order and carry one fixed time (1 January
 * 1980, the earliest a zip can hold).
 *
 * @packageDocumentation
 */

import { crc32, deflateRawSync } from 'node:zlib';

/** One file of a zip. */
export interface ZipEntry {
  /** The `/`-separated path inside the zip. */
  path: string;
  /** Its bytes. */
  bytes: Uint8Array;
}

const LOCAL_SIGNATURE = 0x04034b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const END_SIGNATURE = 0x06054b50;
/** Version made by: Unix (3) and zip 2.0. */
const MADE_BY = (3 << 8) | 20;
const NEEDED = 20;
/** Bit 11: the name is UTF-8. */
const UTF8_FLAG = 0x0800;
/** A regular file, read and write for its owner, read for others. */
const FILE_MODE = 0o100644;
/** 1 January 1980, 00:00, in MS-DOS form. */
const DOS_TIME = 0;
const DOS_DATE = (0 << 9) | (1 << 5) | 1;

/** Writes `entries` as one zip, deflating each file when that makes it smaller. */
export function writeZip(entries: readonly ZipEntry[]): Uint8Array {
  const encoder = new TextEncoder();
  const locals: Uint8Array[] = [];
  const centrals: Uint8Array[] = [];
  let offset = 0;
  for (const entry of entries) {
    const name = encoder.encode(entry.path);
    const crc = crc32(entry.bytes) >>> 0;
    const deflated = deflateRawSync(entry.bytes, { level: 9 });
    const stored = deflated.byteLength >= entry.bytes.byteLength;
    const data = stored ? entry.bytes : new Uint8Array(deflated);
    const method = stored ? 0 : 8;

    const local = new Uint8Array(30 + name.byteLength);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, LOCAL_SIGNATURE, true);
    lv.setUint16(4, NEEDED, true);
    lv.setUint16(6, UTF8_FLAG, true);
    lv.setUint16(8, method, true);
    lv.setUint16(10, DOS_TIME, true);
    lv.setUint16(12, DOS_DATE, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.byteLength, true);
    lv.setUint32(22, entry.bytes.byteLength, true);
    lv.setUint16(26, name.byteLength, true);
    lv.setUint16(28, 0, true);
    local.set(name, 30);

    const central = new Uint8Array(46 + name.byteLength);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, CENTRAL_SIGNATURE, true);
    cv.setUint16(4, MADE_BY, true);
    cv.setUint16(6, NEEDED, true);
    cv.setUint16(8, UTF8_FLAG, true);
    cv.setUint16(10, method, true);
    cv.setUint16(12, DOS_TIME, true);
    cv.setUint16(14, DOS_DATE, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.byteLength, true);
    cv.setUint32(24, entry.bytes.byteLength, true);
    cv.setUint16(28, name.byteLength, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, (FILE_MODE << 16) >>> 0, true);
    cv.setUint32(42, offset, true);
    central.set(name, 46);

    locals.push(local, data);
    centrals.push(central);
    offset += local.byteLength + data.byteLength;
  }
  const centralSize = centrals.reduce((sum, part) => sum + part.byteLength, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, END_SIGNATURE, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  const out = new Uint8Array(offset + centralSize + end.byteLength);
  let at = 0;
  for (const part of [...locals, ...centrals, end]) {
    out.set(part, at);
    at += part.byteLength;
  }
  return out;
}
