/**
 * Packing and unpacking for the building formats: every one of them is gzip NBT. `fflate` is the
 * default both ways, so the bytes written are the same on every machine; main may pass Node's
 * zlib instead (see `Gunzip` and `Gzip` in `types.ts`).
 */
import { gunzipSync, gzipSync, Unzlib } from 'fflate';
import type { Gunzip, Gzip } from './types';

/** The most bytes a file may unpack to: the largest box a reader takes, at three bytes a position. */
export const MAX_UNPACKED_BYTES = 512 * 1024 * 1024;

/** Thrown inside this folder when a file cannot be unpacked; the readers turn it into a problem. */
export class UnpackError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UnpackError';
  }
}

const hasGzipHeader = (bytes: Uint8Array): boolean =>
  bytes.length >= 18 && bytes[0] === 0x1f && bytes[1] === 0x8b;

const hasZlibHeader = (bytes: Uint8Array): boolean =>
  bytes.length >= 6 &&
  ((bytes[0] as number) & 0x0f) === 8 &&
  (((bytes[0] as number) << 8) | (bytes[1] as number)) % 31 === 0;

/**
 * The file's NBT bytes: unpacked when the file is gzip or zlib, as they are otherwise. A gzip
 * file says how large it unpacks in its last four bytes, so one that claims more than
 * {@link MAX_UNPACKED_BYTES} is refused before any memory is taken.
 *
 * @throws {@link UnpackError} If the file is damaged or would unpack too large.
 */
export function unpack(file: Uint8Array, gunzip?: Gunzip): Uint8Array {
  if (hasGzipHeader(file)) {
    const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
    const claimed = view.getUint32(file.length - 4, true);
    if (claimed > MAX_UNPACKED_BYTES) {
      throw new UnpackError(
        `The file unpacks to ${claimed} bytes, more than the ${MAX_UNPACKED_BYTES} read.`,
      );
    }
    try {
      return gunzip === undefined ? gunzipSync(file) : gunzip(file);
    } catch (error) {
      throw new UnpackError(
        `The file's gzip data is damaged: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
  if (hasZlibHeader(file)) {
    // A zlib stream does not say how large it is, so it is unpacked in pieces and counted.
    const chunks: Uint8Array[] = [];
    let total = 0;
    try {
      const stream = new Unzlib((chunk) => {
        total += chunk.length;
        if (total > MAX_UNPACKED_BYTES) throw new UnpackError('too large');
        chunks.push(chunk);
      });
      const step = 1 << 20;
      for (let at = 0; at < file.length; at += step) {
        stream.push(file.subarray(at, Math.min(file.length, at + step)), at + step >= file.length);
      }
    } catch (error) {
      if (error instanceof UnpackError) {
        throw new UnpackError(
          `The file unpacks to more than the ${MAX_UNPACKED_BYTES} bytes read.`,
        );
      }
      throw new UnpackError(
        `The file's zlib data is damaged: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
    const out = new Uint8Array(total);
    let at = 0;
    for (const chunk of chunks) {
      out.set(chunk, at);
      at += chunk.length;
    }
    return out;
  }
  return file;
}

/** Packs NBT bytes as a gzip file: level 6 and no time stamp by default. */
export function pack(nbt: Uint8Array, gzip?: Gzip): Uint8Array {
  return gzip === undefined ? gzipSync(nbt, { level: 6, mtime: 0 }) : gzip(nbt);
}
