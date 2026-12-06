/**
 * The picture quality checks of ADR 0140 D10 (B940), each proven both ways on synthetic
 * pictures made in code here: a picture with the fault is caught and one without it passes.
 * None comes from a Minecraft texture.
 */

import * as qualitySubpath from '@msm/plugin-library/quality';
import { describe, expect, it } from 'vitest';
import { oklchToRgb } from '../src/art/colour';
import { clusteredField } from '../src/art/noise';
import {
  coherenceCheck,
  colourCheck,
  measureFace,
  type QualityImage,
  seamCheck,
  speckleCheck,
  tintCheck,
  valueCheck,
} from '../src/art/quality/index';

type Shade = readonly [number, number, number, number?];

function picture(width: number, height: number, at: (x: number, y: number) => Shade): QualityImage {
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const [r, g, b, a] = at(x, y);
      const i = (y * width + x) * 4;
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
      data[i + 3] = a ?? 255;
    }
  }
  return { width, height, data };
}

const grey = (v: number): Shade => {
  const c = Math.max(0, Math.min(255, Math.round(v)));
  return [c, c, c];
};

const flat = picture(16, 16, () => [120, 110, 100]);
const checkerboard = picture(16, 16, (x, y) => ((x + y) % 2 === 0 ? [0, 0, 0] : [255, 255, 255]));
const field = clusteredField(16, 16, 7, { blurX: 2 });
/** Blurred noise on a wrapping grid: tiles seamlessly, shades cluster. */
const wrappedNoise = picture(16, 16, (x, y) => grey(90 + 60 * (field[y * 16 + x] ?? 0)));
/** The same noise with a ramp across it: the ends meet at a hard edge. */
const rampedNoise = picture(16, 16, (x, y) => grey(40 + 10 * x + 30 * (field[y * 16 + x] ?? 0)));
/** The ramped noise shifted by half its width, as an editor's offset filter does. */
const shiftedRamp = picture(16, 16, (x, y) =>
  grey(40 + 10 * ((x + 8) % 16) + 30 * (field[y * 16 + ((x + 8) % 16)] ?? 0)),
);

describe('colour count', () => {
  it('finds one colour in a flat face', () => {
    expect(colourCheck(flat)).toEqual({ count: 1, opaquePixels: 256, share: 1 / 256 });
  });

  it('finds every colour of a sixteen-step ramp and ignores clear pixels', () => {
    const ramp = picture(16, 16, (x, y) => (y < 8 ? grey(x * 16) : [255, 0, 0, 0]));
    expect(colourCheck(ramp)).toEqual({ count: 16, opaquePixels: 128, share: 16 / 128 });
  });

  it('counts nothing in an empty picture', () => {
    expect(colourCheck(picture(4, 4, () => [0, 0, 0, 0])).count).toBe(0);
  });
});

describe('value range and ramp', () => {
  it('sees one level and no spread in a flat face', () => {
    const values = valueCheck(flat);
    expect(values.levels).toBe(1);
    expect(values.spread).toBe(0);
    expect(values.largestGap).toBe(0);
  });

  it('sees an even ramp as many levels with small gaps', () => {
    const values = valueCheck(picture(16, 16, (x) => grey(30 + x * 14)));
    expect(values.levels).toBe(16);
    expect(values.spread).toBeGreaterThan(0.5);
    expect(values.largestGap).toBeLessThan(0.08);
  });

  it('sees black and white only as one large gap', () => {
    const values = valueCheck(checkerboard);
    expect(values.levels).toBe(2);
    expect(values.largestGap).toBeCloseTo(1, 2);
    expect(values.darkest).toBeCloseTo(0, 2);
    expect(values.lightest).toBeCloseTo(1, 2);
  });
});

describe('seam score', () => {
  it('scores a wrapped noise tile and a flat face as seamless', () => {
    expect(seamCheck(flat).score).toBe(1);
    expect(seamCheck(wrappedNoise).score).toBeGreaterThan(0.8);
  });

  it('catches the hard edge where a ramp meets itself', () => {
    const seam = seamCheck(rampedNoise);
    expect(seam.horizontal).toBeLessThan(0.3);
    expect(seam.vertical).toBeGreaterThan(0.8);
    expect(seam.score).toBe(seam.horizontal);
  });

  it('passes the same picture shifted by half its width, the edge now inside', () => {
    expect(seamCheck(shiftedRamp).score).toBeGreaterThan(0.8);
  });

  it('catches a seam top to bottom', () => {
    const seam = seamCheck(picture(16, 16, (_x, y) => grey(40 + 10 * y)));
    expect(seam.vertical).toBeLessThan(0.3);
    expect(seam.horizontal).toBe(1);
  });
});

describe('speckle', () => {
  it('finds a checkerboard all speckle', () => {
    expect(speckleCheck(checkerboard)).toEqual({ share: 1, pixels: 256 });
  });

  it('finds none in a flat face or clustered noise', () => {
    expect(speckleCheck(flat).share).toBe(0);
    expect(speckleCheck(wrappedNoise).share).toBe(0);
  });

  it('finds one stray pixel in a flat face', () => {
    const stray = picture(16, 16, (x, y) =>
      x === 5 && y === 9 ? [250, 250, 250] : [120, 110, 100],
    );
    expect(speckleCheck(stray)).toEqual({ share: 1 / 256, pixels: 1 });
  });

  it('does not count clear neighbours', () => {
    const dots = picture(16, 16, (x, y) =>
      x % 2 === 0 && y % 2 === 0 ? [255, 255, 255] : [0, 0, 0, 0],
    );
    expect(speckleCheck(dots).share).toBe(0);
  });
});

describe('top and side coherence', () => {
  it('finds a top and side of one material coherent', () => {
    const top = picture(16, 16, (x, y) => grey(100 + 40 * (field[x * 16 + y] ?? 0)));
    const coherence = coherenceCheck(top, wrappedNoise);
    expect(coherence.meanDistance).toBeLessThan(0.03);
    expect(coherence.overlap).toBeGreaterThan(0.5);
  });

  it('finds a light green top on a dark side apart', () => {
    const top = picture(16, 16, () => oklchToRgb([0.85, 0.15, 140]));
    const coherence = coherenceCheck(
      top,
      picture(16, 16, () => grey(30)),
    );
    expect(coherence.meanDistance).toBeGreaterThan(0.4);
    expect(coherence.overlap).toBe(0);
  });

  it('gives a face full overlap with itself', () => {
    expect(coherenceCheck(wrappedNoise, wrappedNoise)).toEqual({ meanDistance: 0, overlap: 1 });
  });
});

describe('tint fidelity', () => {
  const red = picture(16, 16, (x) => oklchToRgb([0.4 + x * 0.02, 0.12, 25]));

  it('finds the hue asked in a picture drawn in it', () => {
    const tint = tintCheck(red, 25);
    expect(tint.hueError).toBeLessThan(3);
    expect(tint.fidelity).toBeGreaterThan(0.98);
    expect(tintCheck(red, oklchToRgb([0.6, 0.12, 25])).fidelity).toBeGreaterThan(0.98);
  });

  it('catches the opposite hue', () => {
    const tint = tintCheck(red, 205);
    expect(tint.hueError).toBeGreaterThan(170);
    expect(tint.fidelity).toBeLessThan(0.06);
  });

  it('gives a grey picture, as a black tint draws, no hue at all', () => {
    const tint = tintCheck(
      picture(16, 16, () => [0, 0, 0]),
      25,
    );
    expect(tint.drawnHue).toBeUndefined();
    expect(tint.fidelity).toBe(0);
  });
});

describe('the checks together', () => {
  it('measures a face with every single-face check and is exported for tools', () => {
    const face = measureFace(checkerboard);
    expect(face.colours.count).toBe(2);
    expect(face.speckle.share).toBe(1);
    expect(face.values.levels).toBe(2);
    expect(face.seam.score).toBe(1);
    expect(qualitySubpath.measureFace).toBe(measureFace);
  });

  it('runs each check in under 0.2 ms on a 16 by 16 picture (median of 100)', () => {
    const checks: Record<string, () => unknown> = {
      colours: () => colourCheck(wrappedNoise),
      values: () => valueCheck(wrappedNoise),
      seam: () => seamCheck(wrappedNoise),
      speckle: () => speckleCheck(wrappedNoise),
      coherence: () => coherenceCheck(rampedNoise, wrappedNoise),
      tint: () => tintCheck(rampedNoise, 25),
    };
    const medians: Record<string, number> = {};
    for (const [name, run] of Object.entries(checks)) {
      for (let i = 0; i < 20; i += 1) run();
      const times: number[] = [];
      for (let i = 0; i < 100; i += 1) {
        const start = performance.now();
        run();
        times.push(performance.now() - start);
      }
      times.sort((a, b) => a - b);
      medians[name] = ((times[49] ?? 0) + (times[50] ?? 0)) / 2;
    }
    console.info('quality check medians (ms):', medians);
    for (const median of Object.values(medians)) expect(median).toBeLessThan(0.2);
  });
});
