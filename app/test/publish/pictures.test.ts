/**
 * Pictures for the Modrinth page (ADR 0152 D7; B1262): the candidates of a made-up mod and
 * folder, fitting a picture under Modrinth's limits, the icon square, Try it's picture names,
 * and main's reader of Play's screenshots refusing hostile names and links.
 */

import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { inflateSync } from 'node:zlib';
import { createMemoryFileSystem, type Project } from '@msm/core';
import { MODRINTH_GALLERY_MAX_BYTES, MODRINTH_ICON_MAX_BYTES } from '@msm/interop';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { encodePng } from '../../src/main/ai-pictures/png';
import {
  createPlayScreenshotsReader,
  isScreenshotName,
  listPlayScreenshots,
  readPlayScreenshot,
} from '../../src/main/platform/play-screenshots';
import { createPublishService } from '../../src/main/platform/publish';
import { nextTryItPictureName } from '../../src/renderer/src/publish/picture-names';
import {
  fitForModrinth,
  ICON_EDGE,
  ICON_MIN_EDGE,
  type PictureCodec,
  pictureCandidates,
  pictureFromComputer,
  pictureKind,
  type PictureImage as RgbaImage,
  scaleImage,
  squareCrop,
} from '../../src/renderer/src/publish/pictures';
import type { PublishPlatform } from '../../src/shared/publish';

/** Reads the PNGs `encodePng` writes (8-bit RGBA, no filtering), as a stand-in for the canvas. */
function decodePng(bytes: Uint8Array): RgbaImage {
  if (bytes[0] !== 0x89 || bytes[1] !== 0x50) throw new Error('not a PNG');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let at = 8;
  let width = 0;
  let height = 0;
  const idat: Uint8Array[] = [];
  while (at < bytes.length) {
    const length = view.getUint32(at);
    const type = String.fromCharCode(...bytes.subarray(at + 4, at + 8));
    const data = bytes.subarray(at + 8, at + 8 + length);
    if (type === 'IHDR') {
      width = view.getUint32(at + 8);
      height = view.getUint32(at + 12);
    }
    if (type === 'IDAT') idat.push(data);
    at += 12 + length;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    const row = y * (1 + width * 4) + 1;
    data.set(raw.subarray(row, row + width * 4), y * width * 4);
  }
  return { width, height, data };
}

/** Decodes and encodes without a canvas (MCSuperMods' own PNG reader and deflating writer). */
const codec: PictureCodec = {
  decode: async (bytes) => decodePng(bytes),
  encode: (image) =>
    encodePng(
      image.width,
      image.height,
      new Uint8Array(image.data.buffer, image.data.byteOffset, image.data.byteLength),
    ),
};

/** A picture of noise (it does not compress) or of one colour. */
function picture(width: number, height: number, noise = true, seed = 7): RgbaImage {
  const data = new Uint8ClampedArray(width * height * 4);
  let state = seed;
  for (let at = 0; at < data.length; at += 4) {
    if (noise) {
      state = (Math.imul(state, 1103515245) + 12345) >>> 0;
      data[at] = state & 0xff;
      data[at + 1] = (state >>> 8) & 0xff;
      data[at + 2] = (state >>> 16) & 0xff;
    } else {
      data[at] = 200;
      data[at + 1] = 40;
      data[at + 2] = 60;
    }
    data[at + 3] = 255;
  }
  return { width, height, data };
}

const png = (image: RgbaImage) => codec.encode(image);

describe('fitForModrinth', () => {
  it('fits a 9 MB picture under 5 MiB, keeping its shape', async () => {
    const big = png(picture(1800, 1600));
    expect(big.byteLength).toBeGreaterThan(9 * 1000 * 1000);
    const fitted = await fitForModrinth(big, { maxBytes: MODRINTH_GALLERY_MAX_BYTES, codec });
    expect(fitted.changed).toBe(true);
    expect(fitted.kind).toBe('png');
    expect(fitted.bytes.byteLength).toBeLessThanOrEqual(MODRINTH_GALLERY_MAX_BYTES);
    expect(pictureKind(fitted.bytes)).toBe('png');
    // Not made smaller than it needed: more than half of the 5 MiB is used.
    expect(fitted.bytes.byteLength).toBeGreaterThan(MODRINTH_GALLERY_MAX_BYTES / 2);
    expect(Math.abs(fitted.width / fitted.height - 1800 / 1600)).toBeLessThan(0.01);
    const decoded = decodePng(fitted.bytes);
    expect([decoded.width, decoded.height]).toEqual([fitted.width, fitted.height]);
  });

  it('keeps a picture that already fits as it is', async () => {
    const small = png(picture(320, 180));
    const fitted = await fitForModrinth(small, { codec });
    expect(fitted.changed).toBe(false);
    expect(fitted.bytes).toBe(small);
    expect([fitted.width, fitted.height]).toEqual([320, 180]);
  });

  it('makes an icon square from the middle, at most 512 a side and under 256 KiB', async () => {
    // Left third red, middle green, right third blue: the middle square is green.
    const wide = picture(1800, 600, false);
    for (let y = 0; y < 600; y += 1) {
      for (let x = 0; x < 1800; x += 1) {
        const at = (y * 1800 + x) * 4;
        wide.data[at] = x < 600 ? 255 : 0;
        wide.data[at + 1] = x >= 600 && x < 1200 ? 255 : 0;
        wide.data[at + 2] = x >= 1200 ? 255 : 0;
      }
    }
    const fitted = await fitForModrinth(png(wide), { icon: true, codec });
    expect(fitted.width).toBe(fitted.height);
    expect(fitted.width).toBe(ICON_EDGE);
    expect(fitted.bytes.byteLength).toBeLessThanOrEqual(MODRINTH_ICON_MAX_BYTES);
    const decoded = decodePng(fitted.bytes);
    const middle = (256 * decoded.width + 256) * 4;
    expect([...decoded.data.slice(middle, middle + 3)]).toEqual([0, 255, 0]);
  });

  it('grows a small icon by a whole number and shrinks a noisy one under 256 KiB', async () => {
    const tiny = await fitForModrinth(png(picture(16, 16, false)), { icon: true, codec });
    expect([tiny.width, tiny.height]).toEqual([ICON_MIN_EDGE, ICON_MIN_EDGE]);
    expect(tiny.changed).toBe(true);
    const noisy = await fitForModrinth(png(picture(800, 600)), { icon: true, codec });
    expect(noisy.width).toBe(noisy.height);
    expect(noisy.bytes.byteLength).toBeLessThanOrEqual(MODRINTH_ICON_MAX_BYTES);
  });

  it('refuses bytes that are not a picture, in words', async () => {
    await expect(
      fitForModrinth(new TextEncoder().encode('not a picture'), { codec }),
    ).rejects.toThrow('This file is not a picture MCSuperMods can read');
  });

  it('crops and scales by whole areas', () => {
    expect(squareCrop(picture(10, 4))).toMatchObject({ width: 4, height: 4 });
    const half = scaleImage(picture(4, 4, false), 2, 2);
    expect([...half.data.slice(0, 4)]).toEqual([200, 40, 60, 255]);
  });
});

describe('pictureCandidates', () => {
  /** A made-up mod: a ruby block with its picture, an item without one, the pack picture. */
  const project: Project = {
    formatVersion: 1,
    name: 'Made up',
    plugins: [],
    settings: {},
    targets: [],
    namespaces: [
      {
        name: 'demo',
        assets: [
          { path: 'pack.png', mediaType: 'image/png' },
          { path: 'textures/block/ruby_block.png', mediaType: 'image/png' },
        ],
        elements: [
          {
            id: 'demo:ruby_block',
            kind: 'msm:block',
            data: { display_name: 'Ruby Block' },
            formatVersion: 1,
            meta: { createdAt: '2026-12-11T00:00:00.000Z' },
          },
          {
            id: 'demo:plain_item',
            kind: 'msm:item',
            data: { display_name: 'Plain Item' },
            formatVersion: 1,
            meta: { createdAt: '2026-12-11T00:00:00.000Z' },
          },
        ],
      },
    ],
  };
  const assets: Record<string, Uint8Array> = {
    'demo/pack.png': png(picture(64, 64, false)),
  };
  const still = png(picture(1280, 720, false));
  const thingStills = async () => [
    {
      key: 'msm:block demo:ruby_block',
      name: 'Ruby Block',
      url: `data:image/png;base64,${Buffer.from(still).toString('base64')}`,
    },
  ];
  const readAsset = async (namespace: string, path: string) => {
    const bytes = assets[`${namespace}/${path}`];
    if (bytes === undefined) throw new Error('missing');
    return bytes;
  };

  it('lists the pack picture, Try it pictures, the things’ stills and Play’s screenshots', async () => {
    const files = createMemoryFileSystem();
    await files.writeFile('.msm/pictures/2026-12-10-1.png', png(picture(8, 8, false)));
    await files.writeFile('.msm/pictures/2026-12-11-2.png', png(picture(8, 8, false)));
    await files.writeFile('.msm/pictures/2026-12-11-10.png', png(picture(8, 8, false)));
    await files.writeFile('.msm/pictures/notes.txt', new Uint8Array([1]));
    const shot = png(picture(32, 18, false));
    const asked: string[] = [];
    const screenshots: Pick<PublishPlatform, 'screenshots' | 'screenshot'> = {
      screenshots: async () => ({
        ok: true,
        available: true,
        screenshots: [{ fileName: '2026-12-11_10.20.30.png', size: shot.length, modifiedAt: 5 }],
      }),
      screenshot: async ({ fileName }) => {
        asked.push(fileName);
        return { ok: true, bytes: shot };
      },
    };
    const found = await pictureCandidates({
      project,
      readAsset,
      files,
      screenshots,
      thingStills,
    });
    expect(found.map((one) => [one.from, one.title])).toEqual([
      ['pack', 'Pack picture'],
      ['tryit', 'Try it, 11 December 2026 (10)'],
      ['tryit', 'Try it, 11 December 2026 (2)'],
      ['tryit', 'Try it, 10 December 2026 (1)'],
      ['thing', 'Ruby Block'],
      ['play', '2026-12-11_10.20.30'],
    ]);
    expect(found[4]?.key).toBe('thing:msm:block demo:ruby_block');
    expect(await found[4]?.read()).toEqual(still);
    expect(await found[5]?.read()).toBe(shot);
    expect(asked).toEqual(['2026-12-11_10.20.30.png']);
    expect(await found[1]?.read()).toEqual(await files.readFile('.msm/pictures/2026-12-11-10.png'));
  });

  it('gives none from a source that cannot be read, and none with no mod open', async () => {
    const files = createMemoryFileSystem();
    const unavailable: Pick<PublishPlatform, 'screenshots' | 'screenshot'> = {
      screenshots: async () => ({ ok: true, available: false, screenshots: [] }),
      screenshot: async () => ({
        ok: false,
        code: 'unavailable',
        message: 'No.',
        retryAfterSeconds: null,
        missingScope: null,
      }),
    };
    const none = await pictureCandidates({
      project: null,
      readAsset,
      files,
      screenshots: unavailable,
      thingStills,
    });
    expect(none).toEqual([]);
  });

  it('takes a picture from the computer as a candidate', async () => {
    const bytes = png(picture(4, 4, false));
    const picked = await pictureFromComputer({
      pickFiles: async (opts) => {
        expect(opts.filters?.[0]?.extensions).toEqual(['png', 'jpg', 'jpeg', 'gif', 'webp']);
        return [{ path: '/made/up/castle.png', name: 'castle.png', data: bytes }];
      },
    });
    expect(picked?.from).toBe('computer');
    expect(picked?.title).toBe('castle');
    expect(await picked?.read()).toBe(bytes);
    expect(await pictureFromComputer({ pickFiles: async () => [] })).toBeNull();
  });
});

describe('Take a picture', () => {
  it('names pictures by the day and the next number', async () => {
    const day = new Date(2026, 11, 11, 9, 30);
    expect(nextTryItPictureName(day, [])).toBe('2026-12-11-1.png');
    expect(
      nextTryItPictureName(day, ['2026-12-11-1.png', '2026-12-11-7.png', '2026-12-10-9.png']),
    ).toBe('2026-12-11-8.png');
  });
});

describe('Play’s screenshots (main)', () => {
  let root: string;
  let gameDir: string;

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'msm-b1262-'));
    gameDir = join(root, 'instance', 'minecraft');
    await mkdir(join(gameDir, 'screenshots'), { recursive: true });
    await writeFile(join(root, 'secret.png'), 'outside');
    await writeFile(join(gameDir, 'options.txt'), 'inside, not a screenshot');
  });
  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it('lists the newest PNG screenshots and reads one', async () => {
    const shots = join(gameDir, 'screenshots');
    await writeFile(join(shots, 'a.png'), 'first');
    await writeFile(join(shots, 'b.png'), 'second');
    await writeFile(join(shots, 'notes.txt'), 'not a picture');
    const { utimes } = await import('node:fs/promises');
    await utimes(join(shots, 'a.png'), 1000, 1000);
    await utimes(join(shots, 'b.png'), 2000, 2000);
    const listed = await listPlayScreenshots(gameDir);
    expect(listed.map((one) => one.fileName)).toEqual(['b.png', 'a.png']);
    expect(listed[0]).toMatchObject({ size: 6, modifiedAt: 2_000_000 });
    expect(
      new TextDecoder().decode((await readPlayScreenshot(gameDir, 'a.png')) ?? undefined),
    ).toBe('first');
  });

  it('refuses a hostile screenshot path, and links leading out of the folder', async () => {
    const shots = join(gameDir, 'screenshots');
    await symlink(join(root, 'secret.png'), join(shots, 'link.png'));
    for (const name of [
      '../../../secret.png',
      '../options.txt',
      '..',
      'sub/a.png',
      'sub\\a.png',
      'C:secret.png',
      'a.png\u0000.png',
      '.hidden.png',
      '',
      'options.txt',
    ]) {
      expect(isScreenshotName(name)).toBe(false);
      expect(await readPlayScreenshot(gameDir, name)).toBeNull();
    }
    // A link inside the folder that leads outside it is neither listed nor read.
    expect(await readPlayScreenshot(gameDir, 'link.png')).toBeNull();
    expect((await listPlayScreenshots(gameDir)).map((one) => one.fileName)).toEqual([]);
    // A screenshots folder that is itself a link out of the game folder is not read.
    await rm(shots, { recursive: true });
    await mkdir(join(root, 'elsewhere'));
    await writeFile(join(root, 'elsewhere', 'x.png'), 'outside');
    await symlink(join(root, 'elsewhere'), shots);
    expect(await listPlayScreenshots(gameDir)).toEqual([]);
    expect(await readPlayScreenshot(gameDir, 'x.png')).toBeNull();
  });

  it('serves the screenshots through the publish service once Play has a game folder', async () => {
    let dir: string | null = null;
    const service = createPublishService({
      token: { kind: 'memory', token: null },
      fetch: async () => {
        throw new Error('no network in this test');
      },
      screenshots: createPlayScreenshotsReader(() => dir),
    });
    expect(await service.screenshots()).toEqual({ ok: true, available: true, screenshots: [] });
    await writeFile(join(gameDir, 'screenshots', 'c.png'), 'third');
    dir = gameDir;
    const listed = await service.screenshots();
    expect(listed.ok && listed.screenshots.map((one) => one.fileName)).toEqual(['c.png']);
    const one = await service.screenshot({ fileName: 'c.png' });
    expect(one.ok && new TextDecoder().decode(one.bytes)).toBe('third');
    const refused = await service.screenshot({ fileName: '../options.txt' });
    expect(refused.ok).toBe(false);
  });
});
