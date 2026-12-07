/**
 * The drawn still (B568, ADR 0118 D7, D9): up to three of the example's pictures, whole-number
 * scaled without smoothing on a tint from the first; byte-stable for the same pictures. A block
 * face that leads is drawn as a small cube (ADR 0143 D8 P4), and what is shown is recorded so a
 * card does not show the same or alike pictures again (P2, P3).
 */

import type { ContentBundle } from '@msm/plugin-api';
import { afterEach, describe, expect, it } from 'vitest';
import type { RgbaImage } from '../../../src/renderer/src/components/texture-editor/pixels';
import {
  clearDrawnStills,
  composeStill,
  drawnStill,
  firstFrame,
  meanColour,
  ownStill,
  STILL_HEIGHT,
  STILL_WIDTH,
  type StillCodec,
  stillPictures,
  stillTint,
} from '../../../src/renderer/src/showcase/drawn-still';
import {
  alikeShownStill,
  CUBE_SHADES,
  clearShownStills,
  composeCubed,
  cubeOf,
  isBlockFace,
  markStillShown,
  stillLikeness,
  stillsAlike,
} from '../../../src/renderer/src/showcase/still-likeness';
import { exampleById, TARGETS } from './showcase-fixture';

afterEach(() => {
  clearDrawnStills();
  clearShownStills();
});

/** A solid picture of `size` (or `width` by `height`). */
function solid(rgba: readonly number[], width: number, height = width): RgbaImage {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let at = 0; at < data.length; at += 4) data.set(rgba, at);
  return { width, height, data };
}

const pixel = (image: RgbaImage, x: number, y: number): number[] => {
  const at = (y * image.width + x) * 4;
  return [...image.data.slice(at, at + 4)];
};

const asset = (path: string) => ({ namespace: 'showcase', path, bytes: new Uint8Array([1]) });

describe('the pictures of a drawn still', () => {
  it('takes block pictures first, then items, then the rest, at most three', () => {
    const bundle: ContentBundle = {
      elements: [],
      assets: [
        asset('textures/entity/pet.png'),
        asset('textures/item/door.png'),
        asset('sounds/hum.ogg'),
        asset('textures/block/log.png'),
        asset('textures/block/planks.png'),
        asset('textures/block/notes.txt'),
      ],
    };
    expect(stillPictures(bundle).map((one) => one.path)).toEqual([
      'textures/block/log.png',
      'textures/block/planks.png',
      'textures/item/door.png',
    ]);
  });

  it('takes an animated strip’s first frame', () => {
    const strip = solid([1, 2, 3, 255], 4, 12);
    expect(firstFrame(strip).height).toBe(4);
    expect(firstFrame(solid([0, 0, 0, 255], 4, 6)).height).toBe(6);
  });

  it('tints the ground from the first picture’s opaque pixels', () => {
    expect(meanColour(solid([0, 0, 0, 0], 2))).toBeNull();
    expect(meanColour(solid([200, 100, 0, 255], 2))).toEqual([200, 100, 0]);
    expect(stillTint(solid([200, 100, 0, 255], 2))).toEqual([108, 63, 18]);
    expect(stillTint(undefined)).toEqual([58, 66, 74]);
  });
});

describe('composing a still', () => {
  it('scales by whole numbers without smoothing, centred on the tint', () => {
    const red = solid([255, 0, 0, 255], 2);
    red.data.set([0, 0, 255, 255], 4); // the top-right pixel blue
    const still = composeStill([red], 40, 20);
    expect(still.width).toBe(40);
    // One picture: a cell of 40 - 32 by 20 - 32 is too small, so the scale is 1.
    const big = composeStill([red]);
    expect(big.width).toBe(STILL_WIDTH);
    expect(big.height).toBe(STILL_HEIGHT);
    // 2 by 2 in a 288 by 148 cell: scale 74, drawn 148 by 148 from (86, 16).
    expect(pixel(big, 86, 16)).toEqual([255, 0, 0, 255]);
    expect(pixel(big, 86 + 73, 16)).toEqual([255, 0, 0, 255]);
    expect(pixel(big, 86 + 74, 16)).toEqual([0, 0, 255, 255]);
    expect(pixel(big, 85, 16)).toEqual([...stillTint(red), 255]);
  });

  it('puts up to three pictures side by side', () => {
    const pictures = [
      solid([255, 0, 0, 255], 16),
      solid([0, 255, 0, 255], 16),
      solid([0, 0, 255, 255], 16),
      solid([255, 255, 255, 255], 16),
    ];
    const still = composeStill(pictures);
    // Cells of 85 wide: scale 5, three pictures of 80 with gaps of 16: 272 wide from 24.
    expect(pixel(still, 24, 50)).toEqual([255, 0, 0, 255]);
    expect(pixel(still, 24 + 96, 50)).toEqual([0, 255, 0, 255]);
    expect(pixel(still, 24 + 192, 50)).toEqual([0, 0, 255, 255]);
    const colours = new Set<string>();
    for (let at = 0; at < still.data.length; at += 4) {
      colours.add([...still.data.slice(at, at + 3)].join());
    }
    expect(colours.has('255,255,255')).toBe(false);
  });

  it('blends see-through pixels over the tint', () => {
    const half = solid([255, 255, 255, 128], 16);
    const opaque = solid([0, 0, 0, 255], 16);
    const still = composeStill([opaque, half]);
    const tint = stillTint(opaque);
    const [r] = pixel(still, STILL_WIDTH / 2 + 30, 90);
    expect(r).toBe(Math.round((255 * 128 + (tint[0] ?? 0) * 127) / 255));
  });

  it('is byte-stable for the same pictures', () => {
    const pictures = () => [solid([10, 20, 30, 255], 16), solid([40, 50, 60, 200], 8, 16)];
    expect(composeStill(pictures()).data).toEqual(composeStill(pictures()).data);
  });
});

describe('the drawn still of an example', () => {
  const codec = (seen: Uint8Array[]): StillCodec => ({
    decode: async (bytes) => {
      seen.push(bytes);
      return solid([bytes[20] ?? 0, 100, 50, 255], 16);
    },
    encode: (image) => new Uint8Array([0x89, 0x50, 0x4e, 0x47, image.width, image.height]),
  });

  it('draws the wood set from its own pictures, once per session', async () => {
    const seen: Uint8Array[] = [];
    const example = exampleById('example_msm_wood_set');
    const target = TARGETS[0];
    if (target === undefined) throw new Error('no target');
    const first = drawnStill(example, target, codec(seen));
    expect(drawnStill(example, target, codec(seen))).toBe(first);
    const url = await first;
    expect(url.startsWith('data:image/png;base64,')).toBe(true);
    expect(seen.length).toBe(3);
  });

  it('leaves out a picture it cannot read and forgets a failed build', async () => {
    const target = TARGETS[0];
    if (target === undefined) throw new Error('no target');
    const broken: StillCodec = {
      decode: async () => {
        throw new Error('not a picture');
      },
      encode: () => new Uint8Array([0x89, 0x50]),
    };
    const url = await drawnStill(exampleById('example_msm_crop'), target, broken);
    expect(url.startsWith('data:image/png;base64,')).toBe(true);
    let builds = 0;
    const failing = {
      ...exampleById('example_msm_crop'),
      id: 'failing',
      build: async () => {
        builds += 1;
        throw new Error('no');
      },
    };
    await expect(drawnStill(failing, target, broken)).rejects.toThrow('no');
    await expect(drawnStill(failing, target, broken)).rejects.toThrow('no');
    expect(builds).toBe(2);
  });
});

describe('a block face as a cube (ADR 0143 D8 P4)', () => {
  /** A 4 by 4 face with a different colour in each quarter. */
  function quarters(): RgbaImage {
    const image = solid([0, 0, 0, 255], 4);
    for (let y = 0; y < 4; y += 1) {
      for (let x = 0; x < 4; x += 1) {
        const at = (y * 4 + x) * 4;
        image.data.set([x < 2 ? 200 : 100, y < 2 ? 200 : 100, 50, 255], at);
      }
    }
    return image;
  }

  it('takes only square, opaque pictures as block faces', () => {
    expect(isBlockFace(solid([1, 2, 3, 255], 16))).toBe(true);
    expect(isBlockFace(solid([1, 2, 3, 255], 16, 32))).toBe(false);
    expect(isBlockFace(solid([1, 2, 3, 128], 16))).toBe(false);
  });

  it('draws the top at full shade and the sides at 80 and 64 %, face pixels only', () => {
    const face = quarters();
    const cube = cubeOf(face, 3);
    expect(cube.width).toBe(24);
    expect(cube.height).toBe(24);
    // The top's middle, the left side's middle and the right side's middle.
    const shades = [pixel(cube, 12, 6), pixel(cube, 6, 16), pixel(cube, 18, 16)];
    const colours = new Set<string>();
    for (let at = 0; at < face.data.length; at += 4) {
      colours.add([face.data[at], face.data[at + 1], face.data[at + 2]].join());
    }
    CUBE_SHADES.forEach((shade, index) => {
      const [r, g, b, a] = shades[index] as number[];
      expect(a).toBe(255);
      const options = [...colours].map((one) =>
        one
          .split(',')
          .map((v) => Math.round(Number(v) * shade))
          .join(),
      );
      expect(options).toContain([r, g, b].join());
    });
    // Clear in the corners round the cube.
    expect(pixel(cube, 0, 0)[3]).toBe(0);
    expect(pixel(cube, 23, 0)[3]).toBe(0);
    // Every opaque pixel is a face colour at one of the three shades: nothing smoothed.
    const allowed = new Set<string>();
    for (const shade of CUBE_SHADES) {
      for (const one of colours) {
        allowed.add(
          one
            .split(',')
            .map((v) => Math.round(Number(v) * shade))
            .join(),
        );
      }
    }
    for (let at = 0; at < cube.data.length; at += 4) {
      if (cube.data[at + 3] === 0) continue;
      expect(allowed.has([cube.data[at], cube.data[at + 1], cube.data[at + 2]].join())).toBe(true);
    }
  });

  it('cubes a leading block face only when asked, and leaves items flat', () => {
    const block = solid([200, 60, 60, 255], 16);
    const flat = composeStill([block], 240, 150);
    const cubed = composeCubed([block], 240, 150);
    expect(cubed.data).not.toEqual(flat.data);
    // The cube's top corner is the tint, its middle a shaded face.
    expect(pixel(cubed, 120, 12)).toEqual([...stillTint(block), 255]);
    expect(pixel(cubed, 100, 100)).toEqual([160, 48, 48, 255]);
    const item = solid([0, 0, 0, 0], 16);
    item.data.set([200, 60, 60, 255], (8 * 16 + 8) * 4);
    expect(composeCubed([item], 240, 150).data).toEqual(composeStill([item], 240, 150).data);
  });
});

describe('what a still is alike to (ADR 0143 D8 P2, P3)', () => {
  it('calls two stills alike when nearly every point is the same colour', () => {
    const a = composeStill([solid([200, 60, 60, 255], 16)], 240, 150);
    const b = composeStill([solid([201, 60, 60, 255], 16)], 240, 150);
    const c = composeStill([solid([60, 60, 200, 255], 16)], 240, 150);
    expect(stillsAlike(stillLikeness(a), stillLikeness(b))).toBe(true);
    expect(stillsAlike(stillLikeness(a), stillLikeness(c))).toBe(false);
  });

  it('records a Showcase card’s still as shown, and finds it for another owner only', async () => {
    const target = TARGETS[0];
    if (target === undefined) throw new Error('no target');
    const codec: StillCodec = {
      decode: async () => solid([90, 140, 60, 255], 16),
      encode: () => new Uint8Array([0x89, 0x50]),
    };
    const size = { width: 120, height: 75 };
    const example = exampleById('example_msm_crop');
    const own = await ownStill(example, target, codec, size);
    expect(own).not.toBeNull();
    const likeness = own?.likeness ?? stillLikeness(solid([0, 0, 0, 255], 1));
    expect(alikeShownStill('card:crop', size, likeness)).toBeNull();
    await drawnStill(example, target, codec, size);
    expect(alikeShownStill('card:crop', size, likeness)).toBe(`still:${example.id}`);
    expect(alikeShownStill(`still:${example.id}`, size, likeness)).toBeNull();
    markStillShown('card:other', { width: 10, height: 10 }, likeness);
    expect(alikeShownStill('card:crop', { width: 10, height: 10 }, likeness)).toBe('card:other');
  });
});
