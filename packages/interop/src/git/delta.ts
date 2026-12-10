/**
 * Git's delta format (gitformat-pack, "Deltified representation"): two sizes as little-endian
 * base-128 numbers, then copy instructions (high bit set: offset and size bytes chosen by the
 * low seven bits, a size of 0 meaning 0x10000) and insert instructions (1 to 127 literal bytes).
 *
 * @packageDocumentation
 */

import { GitReadError } from './errors';

/** The two sizes at the start of a delta, and where its instructions start. */
export interface DeltaHeader {
  baseSize: number;
  resultSize: number;
  /** The offset of the first instruction. */
  start: number;
}

function readSize(bytes: Uint8Array, at: number): { value: number; next: number } {
  let value = 0;
  let shift = 0;
  let i = at;
  for (;;) {
    const b = bytes[i];
    if (b === undefined || shift > 49) throw new GitReadError('damaged', 'Delta size cut short.');
    value += (b & 0x7f) * 2 ** shift;
    shift += 7;
    i++;
    if ((b & 0x80) === 0) return { value, next: i };
  }
}

/** Reads a delta's two sizes; `bytes` may be only the delta's first bytes. */
export function readDeltaHeader(bytes: Uint8Array): DeltaHeader {
  const base = readSize(bytes, 0);
  const result = readSize(bytes, base.next);
  return { baseSize: base.value, resultSize: result.value, start: result.next };
}

/**
 * Applies a delta to its base. Refuses a base of the wrong size, an instruction reaching past
 * the base or the delta, and a result of the wrong size, and anything over `maxBytes`.
 */
export function applyDelta(base: Uint8Array, delta: Uint8Array, maxBytes: number): Uint8Array {
  const header = readDeltaHeader(delta);
  if (header.baseSize !== base.length) {
    throw new GitReadError(
      'damaged',
      `Delta base is ${base.length} bytes, not ${header.baseSize}.`,
    );
  }
  if (header.resultSize > maxBytes) {
    throw new GitReadError('object-too-large', `Delta result of ${header.resultSize} bytes.`);
  }
  const out = new Uint8Array(header.resultSize);
  let o = 0;
  let i = header.start;
  while (i < delta.length) {
    const op = delta[i++] as number;
    if ((op & 0x80) !== 0) {
      let offset = 0;
      let size = 0;
      for (let bit = 0; bit < 4; bit++) {
        if ((op & (1 << bit)) !== 0) {
          const b = delta[i++];
          if (b === undefined) throw new GitReadError('damaged', 'Delta copy cut short.');
          offset += b * 2 ** (8 * bit);
        }
      }
      for (let bit = 0; bit < 3; bit++) {
        if ((op & (0x10 << bit)) !== 0) {
          const b = delta[i++];
          if (b === undefined) throw new GitReadError('damaged', 'Delta copy cut short.');
          size |= b << (8 * bit);
        }
      }
      if (size === 0) size = 0x10000;
      if (offset + size > base.length || o + size > out.length) {
        throw new GitReadError('damaged', 'Delta copy outside its base or result.');
      }
      out.set(base.subarray(offset, offset + size), o);
      o += size;
    } else if (op !== 0) {
      if (i + op > delta.length || o + op > out.length) {
        throw new GitReadError('damaged', 'Delta insert outside its delta or result.');
      }
      out.set(delta.subarray(i, i + op), o);
      i += op;
      o += op;
    } else {
      throw new GitReadError('damaged', 'Delta instruction 0 is reserved.');
    }
  }
  if (o !== out.length) {
    throw new GitReadError('damaged', `Delta made ${o} bytes, not ${out.length}.`);
  }
  return out;
}
