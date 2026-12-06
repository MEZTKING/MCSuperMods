/**
 * The contact sheets of the picture quality report (ADR 0140 D9): `recipes.png` shows the block
 * recipes MSM draws with Blockloom, `materials.png` the core's materials on side and top in the
 * three finishes. Every picture is at 4x, seed 0, on a grey
 * ground, labelled in MSM's own pixel font, with a 2 by 2 repeat at 2x to judge the seams.
 *
 * @packageDocumentation
 */

import { deflateSync } from 'node:zlib';
import type {
  QualityCase,
  QualityDrawings,
  QualityImage,
} from '../../packages/plugins/library/test/art-quality-measure.ts';
import { type Canvas, drawText, textWidth } from './font.ts';

/** The zoom of a picture, and of each picture in the 2 by 2 repeat. */
const SCALE = 4;
const REPEAT_SCALE = 2;
/** A tile's side (a 16 by 16 picture at 4x, or its 2 by 2 repeat at 2x). */
const TILE = 16 * SCALE;
const PITCH = TILE + 4;
const ROW = TILE + 8;
const MARGIN = 12;
const TEXT_SCALE = 2;
const GROUND: readonly [number, number, number] = [196, 196, 200];
const INK: readonly [number, number, number] = [36, 36, 44];
const FAINT: readonly [number, number, number] = [110, 110, 120];

/** The colour index (of a case's colours) the 2 by 2 repeat is drawn in. */
const REPEAT_COLOUR = 'Moss';

/** A sheet: its PNG bytes and size. */
export interface Sheet {
  readonly png: Uint8Array;
  readonly width: number;
  readonly height: number;
}

function blank(width: number, height: number): Canvas {
  const data = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i += 1) data.set([...GROUND, 255], i * 4);
  return { width, height, data };
}

/** Draws `picture` at (`x`, `y`) at `scale`, laid over the ground by its alpha. */
function blit(canvas: Canvas, picture: QualityImage, x: number, y: number, scale: number): void {
  for (let py = 0; py < picture.height * scale; py += 1) {
    for (let px = 0; px < picture.width * scale; px += 1) {
      const cx = x + px;
      const cy = y + py;
      if (cx >= canvas.width || cy >= canvas.height) continue;
      const i = (Math.floor(py / scale) * picture.width + Math.floor(px / scale)) * 4;
      const alpha = (picture.data[i + 3] ?? 0) / 255;
      const o = (cy * canvas.width + cx) * 4;
      for (let k = 0; k < 3; k += 1) {
        const under = canvas.data[o + k] ?? 0;
        canvas.data[o + k] = Math.round((picture.data[i + k] ?? 0) * alpha + under * (1 - alpha));
      }
    }
  }
}

/**
 * The zoom that fits `picture` in a tile: {@link SCALE} for a 16 by 16 picture, a whole number
 * for a smaller one (a particle, an effect icon), a fraction for a worn layer of 64 or 128 (B950).
 */
function fitScale(picture: QualityImage, scale: number): number {
  const side = Math.max(picture.width, picture.height);
  const fit = (16 * scale) / side;
  return fit >= 1 ? Math.floor(fit) : 1 / Math.ceil(side / (16 * scale));
}

/** Draws `picture` repeated 2 by 2 at {@link REPEAT_SCALE}: a seam shows as a cross. */
function blitRepeat(canvas: Canvas, picture: QualityImage, x: number, y: number): void {
  const scale = fitScale(picture, REPEAT_SCALE);
  const side = Math.round(picture.width * scale);
  const tall = Math.round(picture.height * scale);
  for (let ty = 0; ty < 2; ty += 1) {
    for (let tx = 0; tx < 2; tx += 1) blit(canvas, picture, x + tx * side, y + ty * tall, scale);
  }
}

function colourIndex(entry: QualityCase, name: string | undefined): number {
  return entry.colours.findIndex((colour) => colour?.name === name);
}

/** Draws a case's four theme colours and its repeat from `x`; returns the next free `x`. */
function caseTiles(
  canvas: Canvas,
  drawings: QualityDrawings,
  entry: QualityCase,
  x: number,
  y: number,
): number {
  let left = x;
  entry.colours.forEach((colour, index) => {
    if (colour === undefined) return;
    const picture = drawings.picture(entry.id, index, 0);
    blit(canvas, picture, left, y, fitScale(picture, SCALE));
    left += PITCH;
  });
  blitRepeat(canvas, drawings.picture(entry.id, colourIndex(entry, REPEAT_COLOUR), 0), left, y);
  return left + PITCH;
}

const COLOUR_HEADS = ['RUBY', 'FROST', 'MOSS', 'AMBER', '2X2 MOSS'];

/** The recipes sheet: a row per Blockloom recipe with its four colours and its repeat. */
export function recipesSheet(cases: readonly QualityCase[], drawings: QualityDrawings): Sheet {
  const rows = cases.filter((entry) => entry.engine === 'blockloom');
  const labelWidth =
    Math.max(0, ...rows.map((row) => textWidth(row.label.toUpperCase(), TEXT_SCALE))) + 16;
  const tilesX = MARGIN + labelWidth;
  const width = tilesX + COLOUR_HEADS.length * PITCH + MARGIN;
  const top = MARGIN + 40;
  const height = top + rows.length * ROW + MARGIN;
  const canvas = blank(width, height);
  drawText(canvas, 'BLOCKLOOM RECIPES', MARGIN, MARGIN, TEXT_SCALE, INK);
  COLOUR_HEADS.forEach((head, index) => {
    drawText(canvas, head, tilesX + index * PITCH, MARGIN + 18, 1, FAINT);
  });
  rows.forEach((entry, index) => {
    const y = top + index * ROW;
    drawText(canvas, entry.label.toUpperCase(), MARGIN, y + TILE / 2 - 5, TEXT_SCALE, INK);
    caseTiles(canvas, drawings, entry, tilesX, y);
  });
  return { png: encodeSheet(canvas), width, height };
}

const MATERIAL_HEADS = [
  'S RUGGED',
  'S BALANCED',
  'S SMOOTH',
  'T RUGGED',
  'T BALANCED',
  'T SMOOTH',
  'S B RUBY',
  'S B FROST',
  'S B MOSS',
  'S B AMBER',
  '2X2 S B',
];

/**
 * The materials sheet, in two columns: a row per material with its own colours on the side
 * (S) and top (T) in the rugged, balanced and smooth finishes, the balanced side (S B) in the
 * four theme colours, and the balanced side's 2 by 2 repeat in its own colours.
 */
export function materialsSheet(cases: readonly QualityCase[], drawings: QualityDrawings): Sheet {
  const materials: string[] = [];
  for (const entry of cases) {
    if (entry.engine === 'material' && !materials.includes(entry.subject)) {
      materials.push(entry.subject);
    }
  }
  const byId = new Map(cases.map((entry) => [entry.id, entry]));
  const labelWidth =
    Math.max(0, ...materials.map((id) => textWidth(id.toUpperCase(), TEXT_SCALE))) + 16;
  const columnWidth = labelWidth + MATERIAL_HEADS.length * PITCH + 24;
  const columns = materials.length > 1 ? 2 : 1;
  const perColumn = Math.ceil(materials.length / columns);
  const top = MARGIN + 24;
  const width = MARGIN * 2 + columns * columnWidth;
  const height = top + perColumn * ROW + MARGIN;
  const canvas = blank(width, height);
  for (let column = 0; column < columns; column += 1) {
    MATERIAL_HEADS.forEach((head, index) => {
      const x = MARGIN + column * columnWidth + labelWidth + index * PITCH;
      drawText(canvas, head, x, MARGIN + 6, 1, FAINT);
    });
  }
  materials.forEach((material, index) => {
    const column = Math.floor(index / perColumn);
    const x0 = MARGIN + column * columnWidth;
    const y = top + (index % perColumn) * ROW;
    drawText(canvas, material.toUpperCase(), x0, y + TILE / 2 - 5, TEXT_SCALE, INK);
    let x = x0 + labelWidth;
    const draw = (face: string, finish: string, colour: number, repeat = false): void => {
      const entry = byId.get(`material/${material}/${face}/${finish}`);
      if (entry !== undefined) {
        const picture = drawings.picture(entry.id, colour, 0);
        if (repeat) blitRepeat(canvas, picture, x, y);
        else blit(canvas, picture, x, y, SCALE);
      }
      x += PITCH;
    };
    for (const face of ['side', 'top']) {
      for (const finish of ['rugged', 'balanced', 'smooth']) draw(face, finish, 0);
    }
    for (let colour = 1; colour <= 4; colour += 1) draw('side', 'balanced', colour);
    draw('side', 'balanced', 0, true);
  });
  return { png: encodeSheet(canvas), width, height };
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const byte of bytes) c = (CRC_TABLE[(c ^ byte) & 0xff] ?? 0) ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, body: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + body.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, body.length);
  for (let i = 0; i < 4; i += 1) out[4 + i] = type.charCodeAt(i);
  out.set(body, 8);
  view.setUint32(8 + body.length, crc32(out.subarray(4, 8 + body.length)));
  return out;
}

/**
 * An RGBA PNG of `canvas`, deflated by Node's zlib (a sheet is too big for the library's
 * fixed-Huffman encoder to keep small): a row the same as the one above is filtered `Up`
 * (all zeros), every other row `Sub`.
 */
export function encodeSheet(canvas: Canvas): Uint8Array {
  const { width, height, data } = canvas;
  const stride = width * 4;
  const raw = new Uint8Array(height * (stride + 1));
  for (let y = 0; y < height; y += 1) {
    const row = data.subarray(y * stride, (y + 1) * stride);
    const above = y === 0 ? undefined : data.subarray((y - 1) * stride, y * stride);
    const o = y * (stride + 1);
    const same = above !== undefined && row.every((value, i) => value === above[i]);
    raw[o] = same ? 2 : 1;
    for (let i = 0; i < stride; i += 1) {
      const left = i >= 4 ? (row[i - 4] ?? 0) : 0;
      raw[o + 1 + i] = same ? 0 : ((row[i] ?? 0) - left) & 0xff;
    }
  }
  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  header.set([8, 6, 0, 0, 0], 8);
  const parts = [
    Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', new Uint8Array(deflateSync(raw, { level: 9 }))),
    chunk('IEND', new Uint8Array(0)),
  ];
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}
