/**
 * Zip64 archives written by hand for the tests (B1240): no zip library MSM uses writes the 64-bit
 * form for small files, and the tests need it, and its broken forms, at a few hundred bytes. The
 * entries hold MSM's own made-up words; nothing of anyone else's.
 */

import { deflateSync } from 'fflate';
import { crc32Of } from '../../src/index';

/** One entry of a hand-written zip. */
export interface Zip64Entry {
  name: string;
  data: Uint8Array;
  /** 0 stored (default) or 8 deflated. */
  method?: 0 | 8;
  /** General purpose flags (bit 0: encrypted). */
  flags?: number;
}

/** How the 64-bit form is written. */
export interface Zip64Options {
  /**
   * Which values each central record leaves at all ones and moves to its Zip64 extra field:
   * `all` (both sizes and the offset, the usual form) or `offset` (only the local header's
   * offset, as some archivers write it).
   */
  fields?: 'all' | 'offset' | 'none';
  /** Leaves the Zip64 extra field out while still marking the values (a broken entry). */
  dropExtra?: boolean;
  /** The locator's disk count (1 is one disk). */
  diskCount?: number;
  /** The Zip64 end record's own disk number (0 is the first). */
  endDisk?: number;
  /** Where the locator says the Zip64 end record is; the real place by default. */
  endOffset?: number;
  /** The Zip64 end record's "version needed" (45 by default; 62 and up may encrypt the directory). */
  versionNeeded?: number;
  /** An archive comment after the end record. */
  comment?: string;
}

/** Writes a Zip64 archive of `entries`: an end record, a locator and the classic end record. */
export function zip64Of(entries: readonly Zip64Entry[], options: Zip64Options = {}): Uint8Array {
  const fields = options.fields ?? 'all';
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
    const crc = crc32Of(entry.data);
    const headerAt = parts.length;
    u32(0x04034b50);
    u16(45);
    u16(entry.flags ?? 0);
    u16(method);
    u32(0);
    u32(crc);
    u32(stored.length);
    u32(entry.data.length);
    u16(name.length);
    u16(0);
    parts.push(...name, ...stored);

    const save = parts.length;
    const allOnes = fields === 'all';
    const extra: number[] = [];
    const pushExtra64 = (value: number): void => {
      for (let i = 0; i < 4; i += 1) extra.push(((value % 0x100000000) >>> (i * 8)) & 0xff);
      const high = Math.floor(value / 0x100000000);
      for (let i = 0; i < 4; i += 1) extra.push((high >>> (i * 8)) & 0xff);
    };
    if (allOnes) {
      pushExtra64(entry.data.length);
      pushExtra64(stored.length);
    }
    if (fields !== 'none') pushExtra64(headerAt);
    const extraField =
      options.dropExtra === true || extra.length === 0
        ? []
        : [0x01, 0x00, extra.length & 0xff, extra.length >>> 8, ...extra];
    u32(0x02014b50);
    u16(45);
    u16(45);
    u16(entry.flags ?? 0);
    u16(method);
    u32(0);
    u32(crc);
    u32(allOnes ? 0xffffffff : stored.length);
    u32(allOnes ? 0xffffffff : entry.data.length);
    u16(name.length);
    u16(extraField.length);
    u16(0);
    u16(0);
    u16(0);
    u32(0);
    u32(fields === 'none' ? headerAt : 0xffffffff);
    parts.push(...name, ...extraField);
    central.push(parts.splice(save));
  }
  const directoryAt = parts.length;
  for (const record of central) parts.push(...record);
  const directorySize = parts.length - directoryAt;
  const end64At = parts.length;
  u32(0x06064b50);
  u64(44);
  u16(45);
  u16(options.versionNeeded ?? 45);
  u32(options.endDisk ?? 0);
  u32(options.endDisk ?? 0);
  u64(entries.length);
  u64(entries.length);
  u64(directorySize);
  u64(directoryAt);
  u32(0x07064b50);
  u32(options.endDisk ?? 0);
  u64(options.endOffset ?? end64At);
  u32(options.diskCount ?? 1);
  const comment = new TextEncoder().encode(options.comment ?? '');
  u32(0x06054b50);
  u16(0xffff);
  u16(0xffff);
  u16(0xffff);
  u16(0xffff);
  u32(0xffffffff);
  u32(0xffffffff);
  u16(comment.length);
  parts.push(...comment);
  return Uint8Array.from(parts);
}
