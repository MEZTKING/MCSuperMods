import { inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import {
  measureQuality,
  QualityDrawings,
  type QualityMetricsFile,
  qualityCases,
} from '../../packages/plugins/library/test/art-quality-measure.ts';
import { drawText, hasGlyph, textWidth } from './font.ts';
import { buildReport } from './report.ts';
import { DEFAULT_OUT, parseArguments } from './run.ts';
import { encodeSheet, materialsSheet, recipesSheet } from './sheet.ts';

/** The pixels of a PNG written by {@link encodeSheet} (filters None, Sub and Up only). */
function decode(png: Uint8Array): { width: number; height: number; data: Uint8Array } {
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  const width = view.getUint32(16);
  const height = view.getUint32(20);
  const idat: Uint8Array[] = [];
  for (let at = 8; at < png.length; ) {
    const length = view.getUint32(at);
    const type = String.fromCharCode(...png.subarray(at + 4, at + 8));
    if (type === 'IDAT') idat.push(png.subarray(at + 8, at + 8 + length));
    at += 12 + length;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * 4;
  const data = new Uint8Array(height * stride);
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)];
    for (let i = 0; i < stride; i += 1) {
      const value = raw[y * (stride + 1) + 1 + i] ?? 0;
      const left = i >= 4 ? (data[y * stride + i - 4] ?? 0) : 0;
      const up = y > 0 ? (data[(y - 1) * stride + i] ?? 0) : 0;
      data[y * stride + i] = (value + (filter === 1 ? left : filter === 2 ? up : 0)) & 0xff;
    }
  }
  return { width, height, data };
}

describe('the arguments', () => {
  it('defaults to the docs folder and reads each option', () => {
    expect(parseArguments([])).toEqual({ out: DEFAULT_OUT });
    expect(parseArguments(['--recipe', 'stone', '--out', '.'])).toMatchObject({ recipe: 'stone' });
  });

  it('refuses what it does not know with a sentence', () => {
    expect(parseArguments(['--only', 'classic'])).toBe('Unknown argument --only.');
    expect(parseArguments(['--out'])).toBe('--out needs a value.');
    expect(parseArguments(['--fast'])).toBe('Unknown argument --fast.');
  });
});

describe('the pixel font', () => {
  it('has every letter, digit and mark a label uses', () => {
    for (const ch of 'abcdefghijklmnopqrstuvwxyz0123456789_-.:/()') expect(hasGlyph(ch)).toBe(true);
    expect(textWidth('AB', 2)).toBe(14);
  });

  it('draws ink inside the canvas only', () => {
    const canvas = { width: 8, height: 6, data: new Uint8Array(8 * 6 * 4) };
    drawText(canvas, 'II', 0, 0, 1, [1, 2, 3]);
    expect(canvas.data[3]).toBe(255);
    // The second I starts at x 4 and its top row is ink.
    expect(canvas.data[(0 * 8 + 4) * 4]).toBe(1);
  });
});

describe('the sheets', () => {
  it('encodes a PNG that decodes to the same pixels', () => {
    const data = new Uint8Array(5 * 3 * 4);
    for (let i = 0; i < data.length; i += 1) data[i] = (i * 37) & 0xff;
    data.copyWithin(5 * 4 * 2, 5 * 4, 5 * 4 * 2); // the last row repeats the middle one
    expect(decode(encodeSheet({ width: 5, height: 3, data })).data).toEqual(data);
  });

  it('lays out the recipes and the materials in rows', () => {
    const cases = [...qualityCases({ recipe: 'planks' }), ...qualityCases({ recipe: 'sand' })];
    const drawings = new QualityDrawings(cases);
    const recipes = recipesSheet(cases, drawings);
    expect(recipes.width).toBeGreaterThan(5 * 64);
    // Two rows (planks, sand) of 72 pixels under the 52-pixel heading, a 12-pixel margin below;
    // the material sand is on the other sheet.
    expect(recipes.height).toBe(52 + 2 * 72 + 12);
    const materials = materialsSheet(cases, drawings);
    expect(decode(materials.png).width).toBe(materials.width);
  });
});

describe('the report', () => {
  it('lists the cases past a threshold, what moved and the worst per check', () => {
    const measured = measureQuality(qualityCases({ recipe: 'stone' }));
    const stone = measured.cases['blockloom/stone'];
    if (stone === undefined) throw new Error('no blockloom/stone');
    const golden: QualityMetricsFile = {
      ...measured,
      cases: {
        ...measured.cases,
        'blockloom/stone': { ...stone, metrics: { ...stone.metrics, 'seam.score': 0.99 } },
      },
    };
    const text = buildReport({
      measured,
      golden,
      thresholds: {
        version: 1,
        groups: { 'blockloom:stone': { 'seam.score': 0.95 } },
        tolerance: {},
        waivers: {},
      },
      findings: [
        {
          id: 'blockloom/stone',
          group: 'blockloom:stone',
          metric: 'seam.score',
          value: 0.73,
          bound: 0.95,
        },
      ],
      moved: [
        {
          id: 'blockloom/stone',
          metric: 'seam.score',
          before: 0.99,
          after: 0.73,
          change: 'worse',
          pastTolerance: true,
        },
      ],
      sheets: ['recipes.png'],
      selection: 'recipe stone',
    });
    expect(text).toContain('| blockloom/stone | blockloom:stone | seam.score | 0.73 | 0.95 | no |');
    expect(text).toContain(
      '| blockloom/stone | seam.score | 0.99 | 0.73 | worse, past the tolerance |',
    );
    expect(text).toContain('### seam.score: worst seam score (1 seamless)');
    expect(text).toContain('- Selection: recipe stone.');
  });
});
