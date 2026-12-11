/**
 * The PNG note of a picture made with **Make with AI** (ADR 0152 D12; B1267): a `tEXt` entry
 * `msm-ai` holding the image service's name and the date, as JSON, written on every picture
 * the Make with AI dialog hands on from now on, the way Blockloom notes its own pictures
 * (ADR 0135 D8). The Publish dialog reads it to hint at the AI question and to refuse such a
 * picture for Modrinth's icon and gallery. Pictures made before B1267 carry no note. Pure.
 *
 * @packageDocumentation
 */

/** The `tEXt` keyword of an AI picture's note. */
export const AI_NOTE_KEYWORD = 'msm-ai';

/** What the note holds. */
export interface AiPictureNote {
  /** The image service's name in words ("Retro Diffusion"). */
  readonly service: string;
  /** The day it was made, `YYYY-MM-DD`. */
  readonly date: string;
}

const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

let table: Uint32Array | null = null;

function crc32(bytes: Uint8Array): number {
  if (table === null) {
    table = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c >>> 0;
    }
  }
  let crc = 0xffffffff;
  for (const byte of bytes) crc = (table[(crc ^ byte) & 0xff] ?? 0) ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

const isPng = (png: Uint8Array): boolean =>
  png.length >= 8 && SIGNATURE.every((byte, i) => png[i] === byte);

/** Each chunk of a PNG: its type and where it starts and ends (with length and CRC). */
function chunksOf(
  png: Uint8Array,
): { type: string; start: number; end: number; data: Uint8Array }[] {
  const out: { type: string; start: number; end: number; data: Uint8Array }[] = [];
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  let at = 8;
  while (at + 12 <= png.length) {
    const length = view.getUint32(at);
    const end = at + 12 + length;
    if (end > png.length) break;
    const type = String.fromCharCode(...png.subarray(at + 4, at + 8));
    out.push({ type, start: at, end, data: png.subarray(at + 8, at + 8 + length) });
    at = end;
    if (type === 'IEND') break;
  }
  return out;
}

/** Characters outside printable ASCII as `\uXXXX`, so the note is Latin-1 safe. */
const ascii = (text: string): string =>
  text.replace(/[^\x20-\x7e]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);

/**
 * `png` with the note `msm-ai` (any earlier one replaced), placed straight after `IHDR`;
 * anything that is not a PNG comes back unchanged.
 */
export function withAiNote(png: Uint8Array, note: AiPictureNote): Uint8Array {
  if (!isPng(png)) return png;
  const chunks = chunksOf(png);
  if (chunks[0]?.type !== 'IHDR') return png;
  const text = ascii(JSON.stringify({ date: note.date, service: note.service }));
  const body = new Uint8Array(AI_NOTE_KEYWORD.length + 1 + text.length);
  for (let i = 0; i < AI_NOTE_KEYWORD.length; i++) body[i] = AI_NOTE_KEYWORD.charCodeAt(i);
  for (let i = 0; i < text.length; i++) body[AI_NOTE_KEYWORD.length + 1 + i] = text.charCodeAt(i);
  const entry = new Uint8Array(12 + body.length);
  const view = new DataView(entry.buffer);
  view.setUint32(0, body.length);
  entry.set([0x74, 0x45, 0x58, 0x74], 4);
  entry.set(body, 8);
  view.setUint32(8 + body.length, crc32(entry.subarray(4, 8 + body.length)));
  const kept = chunks.filter(
    (chunk) => !(chunk.type === 'tEXt' && keywordOf(chunk.data) === AI_NOTE_KEYWORD),
  );
  const parts: Uint8Array[] = [png.subarray(0, 8)];
  for (const [index, chunk] of kept.entries()) {
    parts.push(png.subarray(chunk.start, chunk.end));
    if (index === 0) parts.push(entry);
  }
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

function keywordOf(data: Uint8Array): string | null {
  const nul = data.indexOf(0);
  return nul > 0 ? String.fromCharCode(...data.subarray(0, nul)) : null;
}

/** The `msm-ai` note of a PNG, or `null` when it has none (a Blockloom picture has none). */
export function readAiNote(png: Uint8Array): AiPictureNote | null {
  if (!isPng(png)) return null;
  for (const chunk of chunksOf(png)) {
    if (chunk.type !== 'tEXt' || keywordOf(chunk.data) !== AI_NOTE_KEYWORD) continue;
    let text = '';
    for (const byte of chunk.data.subarray(AI_NOTE_KEYWORD.length + 1)) {
      text += String.fromCharCode(byte);
    }
    try {
      const value: unknown = JSON.parse(text);
      const record =
        typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
      return {
        service: typeof record.service === 'string' ? record.service : '',
        date: typeof record.date === 'string' ? record.date : '',
      };
    } catch {
      return { service: '', date: '' };
    }
  }
  return null;
}

/** Today as `YYYY-MM-DD` (the note's date). */
export function noteDate(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}
