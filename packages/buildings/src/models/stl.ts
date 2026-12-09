/**
 * STL, binary and text (ADR 0145 D5). Written from the format's description: a binary file is an
 * 80-byte header, a count and 50 bytes a triangle (a normal, three corners, two spare bytes); a
 * text file is `facet` blocks with three `vertex` lines each. STL has no colours.
 */
import { note, refusal } from './codes';
import { FloatList } from './grow';
import { plainMaterial } from './material';
import { isSpace, readNumber, startsWith } from './scan';
import type { ModelMesh, ModelReadResult } from './types';

function meshOf(positions: Float32Array): ModelMesh {
  const triangles = Math.floor(positions.length / 9);
  return {
    triangles,
    positions,
    materialOf: new Int32Array(triangles),
    materials: [plainMaterial()],
    images: [],
  };
}

function readBinary(bytes: Uint8Array, count: number): Float32Array {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const out = new Float32Array(count * 9);
  let at = 84 + 12;
  for (let t = 0; t < count; t += 1) {
    const o = t * 9;
    for (let k = 0; k < 9; k += 1) out[o + k] = view.getFloat32(at + k * 4, true);
    at += 50;
  }
  return out;
}

function readText(bytes: Uint8Array): FloatList {
  const out = new FloatList(1 << 16);
  const end = bytes.length;
  let i = 0;
  /** How many of a `vertex` line's numbers are still to come. */
  let wanted = 0;
  while (i < end) {
    // Anything up to a space separates words (a file may hold stray control bytes).
    while (i < end && (bytes[i] as number) <= 32) i += 1;
    const from = i;
    while (i < end && (bytes[i] as number) > 32) i += 1;
    if (i === from) break;
    if (wanted > 0) {
      if (out.length === out.data.length) out.reserve(9);
      out.data[out.length] = readNumber(bytes, from, i);
      out.length += 1;
      wanted -= 1;
    } else if (i - from === 6 && bytes[from] === 118 && startsWith(bytes, from, 'vertex')) {
      wanted = 3;
    }
  }
  return out;
}

/**
 * Reads an STL file.
 *
 * @param bytes - The file.
 * @returns The mesh (one plain material), or the reason there is none.
 */
export function readStl(bytes: Uint8Array): ModelReadResult {
  let start = 0;
  while (start < bytes.length && isSpace(bytes[start] as number)) start += 1;
  const saysSolid = startsWith(bytes, start, 'solid');
  let count = -1;
  if (bytes.length >= 84) {
    count = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(80, true);
  }
  const binarySize = count < 0 ? -1 : 84 + count * 50;
  // A binary file may start with the word too: the size decides first.
  if (binarySize === bytes.length || (!saysSolid && binarySize >= 0 && binarySize < bytes.length)) {
    if (count === 0) {
      return { problems: [refusal('buildings.model-empty', 'This model has no surfaces.')] };
    }
    return { mesh: meshOf(readBinary(bytes, count)), problems: [] };
  }
  if (!saysSolid) {
    return {
      problems: [
        refusal(
          'buildings.model-corrupt',
          'This STL file stops before its end or is not an STL file.',
        ),
      ],
    };
  }
  const list = readText(bytes);
  const whole = list.length - (list.length % 9);
  if (whole === 0) {
    return { problems: [refusal('buildings.model-empty', 'This model has no surfaces.')] };
  }
  const problems =
    whole === list.length
      ? []
      : [
          note(
            'buildings.model-parts-left-out',
            'The last surface of this STL file is cut off and was left out.',
          ),
        ];
  list.length = whole;
  return { mesh: meshOf(list.done()), problems };
}
