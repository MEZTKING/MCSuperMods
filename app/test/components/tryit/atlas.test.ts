import { Identifier } from 'deepslate/core';
import { BlockModel } from 'deepslate/render';
import { describe, expect, it } from 'vitest';
import {
  buildTryItAtlas,
  frameStateAt,
  MAX_ATLAS_SIDE,
  mortonPoint,
  type Picture,
  packAtlas,
  packTiles,
  TryItAtlas,
  textureFromPicture,
} from '../../../src/renderer/src/tryit/render/atlas';
import { prepareTryItResources } from '../../../src/renderer/src/tryit/render/resources';

/** A picture whose every pixel is `colour(x, y)` (RGB, opaque). */
function picture(
  width: number,
  height: number,
  colour: (x: number, y: number) => [number, number, number],
): Picture {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const [r, g, b] = colour(x, y);
      data.set([r, g, b, 255], (y * width + x) * 4);
    }
  }
  return { width, height, data };
}

/** A one-pixel checker of black and white. */
const checker = (side: number): Picture =>
  picture(side, side, (x, y) => ((x + y) % 2 === 0 ? [255, 255, 255] : [0, 0, 0]));

/** A vertical strip of `frames` square frames, frame `i` filled with red `i * 10`. */
const strip = (side: number, frames: number): Picture =>
  picture(side, side * frames, (_x, y) => [Math.floor(y / side) * 10, 0, 0]);

/** The red of the atlas pixel at the top-left corner of `id`'s tile. */
function redAt(atlas: ReturnType<typeof packAtlas>, id: string): number {
  const [u0, v0] = atlas.getTextureUV(Identifier.parse(id));
  const image = atlas.getTextureAtlas();
  const x = Math.round(u0 * image.width);
  const y = Math.round(v0 * image.height);
  return image.data[(y * image.width + x) * 4] as number;
}

describe('packing', () => {
  it('reads Z order from the even and odd bits', () => {
    expect([0, 1, 2, 3, 4, 12, 15].map(mortonPoint)).toEqual([
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 0, y: 1 },
      { x: 1, y: 1 },
      { x: 2, y: 0 },
      { x: 2, y: 2 },
      { x: 3, y: 3 },
    ]);
  });

  it('puts every tile in an aligned power-of-two cell, none overlapping, in the smallest square', () => {
    const inputs = [
      { id: 'a:big', width: 64, height: 64 },
      { id: 'a:tall', width: 16, height: 32 },
      { id: 'a:odd', width: 24, height: 20 },
      ...Array.from({ length: 20 }, (_, i) => ({ id: `a:t${i}`, width: 16, height: 16 })),
      ...Array.from({ length: 5 }, (_, i) => ({ id: `a:m${i}`, width: 32, height: 32 })),
    ];
    const { side, tiles } = packTiles(inputs);
    const area = tiles.reduce((sum, tile) => sum + tile.cell * tile.cell, 0);
    expect(side).toBe(128);
    expect(side * side).toBeGreaterThanOrEqual(area);
    expect((side / 2) ** 2).toBeLessThan(area);
    expect(tiles.find((tile) => tile.id === 'a:odd')?.cell).toBe(32);
    expect(tiles.find((tile) => tile.id === 'a:tall')?.cell).toBe(32);
    for (const tile of tiles) {
      expect(tile.x % tile.cell).toBe(0);
      expect(tile.y % tile.cell).toBe(0);
      expect(tile.x + tile.cell).toBeLessThanOrEqual(side);
      expect(tile.y + tile.cell).toBeLessThanOrEqual(side);
    }
    for (const a of tiles) {
      for (const b of tiles) {
        if (a === b) continue;
        const apart =
          a.x + a.cell <= b.x || b.x + b.cell <= a.x || a.y + a.cell <= b.y || b.y + b.cell <= a.y;
        expect(apart, `${a.id} and ${b.id}`).toBe(true);
      }
    }
  });

  it('packs the same tiles the same way whatever their order', () => {
    const inputs = [
      { id: 'b:1', width: 16, height: 16 },
      { id: 'b:2', width: 32, height: 32 },
      { id: 'b:3', width: 16, height: 16 },
    ];
    expect(packTiles([...inputs].reverse())).toEqual(packTiles(inputs));
  });
});

describe('the atlas', () => {
  it('keeps a 32 by 32 picture at 32: one tile 32 atlas pixels wide with every checker step', () => {
    const atlas = packAtlas([
      textureFromPicture('demo:block/ruby', checker(32), null),
      textureFromPicture('demo:block/stone', checker(16), null),
    ]);
    const image = atlas.getTextureAtlas();
    const [u0, v0, u1, v1] = atlas.getTextureUV(Identifier.parse('demo:block/ruby'));
    expect((u1 - u0) * image.width).toBe(32);
    expect((v1 - v0) * image.height).toBe(32);
    // TQ13's method on the atlas: colour changes along the middle row of the tile.
    const y = Math.round(v0 * image.height) + 16;
    const x0 = Math.round(u0 * image.width);
    let changes = 0;
    for (let x = x0 + 1; x < x0 + 32; x += 1) {
      if (image.data[(y * image.width + x) * 4] !== image.data[(y * image.width + x - 1) * 4]) {
        changes += 1;
      }
    }
    expect(changes).toBe(31);
    expect(atlas.getPixelSize()).toBe(1 / image.width);
  });

  it('gives deepslate face UVs that span the whole 32-pixel tile', () => {
    const atlas = packAtlas([textureFromPicture('demo:block/ruby', checker(32), null)]);
    const model = BlockModel.fromJson({
      textures: { all: 'demo:block/ruby' },
      elements: [
        {
          from: [0, 0, 0],
          to: [16, 16, 16],
          faces: { north: { texture: '#all' } },
        },
      ],
    });
    model.flatten({ getBlockModel: () => null });
    const mesh = model.getMesh(atlas, {}, undefined);
    const quad = mesh.quads[0];
    if (quad === undefined) throw new Error('no quad');
    const us = [quad.v1, quad.v2, quad.v3, quad.v4].map(
      (v) => (v.texture as number[])[0] as number,
    );
    const side = atlas.getTextureAtlas().width;
    expect((Math.max(...us) - Math.min(...us)) * side).toBeCloseTo(32);
  });

  it('draws the missing checker for an unknown id', () => {
    const atlas = packAtlas([textureFromPicture('demo:block/ruby', checker(32), null)]);
    const uv = atlas.getTextureUV(Identifier.parse('demo:block/nothing'));
    const image = atlas.getTextureAtlas();
    expect((uv[2] - uv[0]) * image.width).toBe(16);
    const x = Math.round(uv[0] * image.width);
    const y = Math.round(uv[1] * image.height);
    const at = (y * image.width + x) * 4;
    expect([...image.data.subarray(at, at + 4)]).toEqual([255, 0, 255, 255]);
  });

  it('halves the largest pictures until the atlas fits', () => {
    const huge = { width: MAX_ATLAS_SIDE, height: MAX_ATLAS_SIDE, data: new Uint8ClampedArray(4) };
    const texture = {
      id: 'demo:block/huge',
      width: huge.width,
      height: huge.height,
      frames: [new Uint8ClampedArray(huge.width * huge.height * 4)],
      animation: null,
      interpolate: false,
    };
    const atlas = packAtlas([texture]);
    expect(atlas.getTextureAtlas().width).toBeLessThanOrEqual(MAX_ATLAS_SIDE);
    const [u0, , u1] = atlas.getTextureUV(Identifier.parse('demo:block/huge'));
    expect((u1 - u0) * atlas.getTextureAtlas().width).toBe(MAX_ATLAS_SIDE / 2);
  });

  it('leaves out a picture the decoder refuses and reads sidecars by id', async () => {
    const blobs = { 'demo:block/bad': new Blob(['x']), 'demo:block/lamp': new Blob(['y']) };
    const atlas = await buildTryItAtlas(
      blobs,
      { 'demo:block/lamp': JSON.stringify({ animation: { frametime: 2 } }) },
      async (blob) => ((await blob.text()) === 'x' ? null : strip(16, 4)),
    );
    const image = atlas.getTextureAtlas();
    const bad = atlas.getTextureUV(Identifier.parse('demo:block/bad'));
    const missing = atlas.getTextureUV(Identifier.parse('demo:block/nothing'));
    expect(bad).toEqual(missing);
    const lamp = atlas.getTextureUV(Identifier.parse('demo:block/lamp'));
    expect((lamp[3] - lamp[1]) * image.height).toBe(16);
    expect(new TryItAtlas(image).animated).toBe(1);
  });
});

describe('animation', () => {
  const sidecar = (animation: Record<string, unknown>) => ({ animation });

  it('plays frames in the order and for the times the sidecar gives', () => {
    const texture = textureFromPicture(
      'demo:block/lamp',
      strip(16, 4),
      sidecar({ frametime: 2, frames: [3, { index: 1, time: 5 }, 0] }),
    );
    const animation = texture.animation;
    expect(animation).not.toBeNull();
    if (animation === null) return;
    const shown = Array.from(
      { length: 10 },
      (_, tick) => frameStateAt(animation, false, tick).index,
    );
    expect(shown).toEqual([3, 3, 1, 1, 1, 1, 1, 0, 0, 3]);
  });

  it('blends towards the next frame when interpolate is on', () => {
    const texture = textureFromPicture(
      'demo:block/lamp',
      strip(16, 2),
      sidecar({ frametime: 4, interpolate: true }),
    );
    const animation = texture.animation;
    if (animation === null) throw new Error('no animation');
    expect(frameStateAt(animation, true, 0)).toEqual({ index: 0, next: 1, blend: 0 });
    expect(frameStateAt(animation, true, 1)).toEqual({ index: 0, next: 1, blend: 0.25 });
    expect(frameStateAt(animation, true, 3)).toEqual({ index: 0, next: 1, blend: 0.75 });
    expect(frameStateAt(animation, true, 6)).toEqual({ index: 1, next: 0, blend: 0.5 });

    const atlas = packAtlas([texture]);
    const live = new TryItAtlas(atlas.getTextureAtlas());
    live.tick(2 * 50);
    // Frame 0 is red 0, frame 1 red 10: halfway is 5.
    expect(redAt(atlas, 'demo:block/lamp')).toBe(5);
  });

  it('writes a tile only when its frame changes, and uploads only the changed tiles', () => {
    const lamp = textureFromPicture('demo:block/lamp', strip(16, 4), sidecar({ frametime: 3 }));
    const fast = textureFromPicture('demo:block/fast', strip(32, 2), sidecar({}));
    const still = textureFromPicture('demo:block/stone', checker(16), null);
    const prepared = packAtlas([lamp, fast, still]);
    const atlas = new TryItAtlas(prepared.getTextureAtlas());
    expect(atlas.animated).toBe(2);
    expect(redAt(prepared, 'demo:block/lamp')).toBe(0);

    const calls: number[][] = [];
    let filters = 0;
    const gl = {
      TEXTURE_2D: 1,
      TEXTURE_MIN_FILTER: 2,
      NEAREST: 3,
      RGBA: 4,
      UNSIGNED_BYTE: 5,
      bindTexture: () => {},
      texParameteri: () => {
        filters += 1;
      },
      texSubImage2D: (...args: unknown[]) => {
        calls.push([args[2], args[3], args[4], args[5]] as number[]);
      },
    } as unknown as WebGLRenderingContext;
    const texture = {} as WebGLTexture;

    expect(atlas.tick(0)).toBe(false);
    expect(atlas.tick(40)).toBe(false);
    // Tick 1: the fast strip (a frame a tick) moves on; the lamp stays on frame 0.
    expect(atlas.tick(50)).toBe(true);
    expect(atlas.upload(gl, texture)).toBe(1);
    expect(calls).toEqual([[...uvPixels(prepared, 'demo:block/fast'), 32, 32]]);
    expect(redAt(prepared, 'demo:block/fast')).toBe(10);
    // Tick 4: both move on (the fast strip back to frame 0, the lamp to frame 1).
    calls.length = 0;
    expect(atlas.tick(200)).toBe(true);
    expect(atlas.upload(gl, texture)).toBe(2);
    expect(redAt(prepared, 'demo:block/lamp')).toBe(10);
    expect(atlas.upload(gl, texture)).toBe(0);
    expect(filters).toBe(1);
    expect(atlas.memory()).toEqual({
      atlasBytes: prepared.getTextureAtlas().width ** 2 * 4,
      stripBytes: 16 * 64 * 4 + 32 * 64 * 4,
      animated: 2,
    });
  });

  it('steps ten animated tiles in well under a millisecond (median of 200 steps)', () => {
    const textures = Array.from({ length: 10 }, (_, i) =>
      textureFromPicture(
        `demo:block/anim_${i}`,
        strip(16, 16),
        sidecar({ frametime: 1 + (i % 3) }),
      ),
    );
    const atlas = new TryItAtlas(packAtlas(textures).getTextureAtlas());
    const times: number[] = [];
    for (let tick = 1; tick <= 200; tick += 1) {
      const started = performance.now();
      atlas.tick(tick * 50);
      atlas.takeChanged();
      times.push(performance.now() - started);
    }
    times.sort((a, b) => a - b);
    // The median, never one wall-clock maximum, so a busy machine does not decide it.
    expect(times[100]).toBeLessThan(1);
  });

  it('keeps a still picture with a sidecar that has no animation', () => {
    const texture = textureFromPicture('demo:block/x', strip(16, 4), { other: true });
    expect(texture.animation).toBeNull();
    expect(texture.height).toBe(64);
  });
});

/** The atlas pixel corner of `id`'s tile. */
function uvPixels(atlas: ReturnType<typeof packAtlas>, id: string): [number, number] {
  const [u0, v0] = atlas.getTextureUV(Identifier.parse(id));
  const side = atlas.getTextureAtlas().width;
  return [Math.round(u0 * side), Math.round(v0 * side)];
}

describe('sidecars in the resources', () => {
  it("reads each picture's .png.mcmeta from the same place as the picture", async () => {
    const folders = {
      atlases: 'atlases',
      block_definition: 'blockstates',
      font: 'font',
      item_definition: 'items',
      lang: 'lang',
      model: 'models',
      sounds_file: 'sounds.json',
      textures: 'textures',
    };
    const cube = (texture: string) =>
      JSON.stringify({ parent: 'minecraft:block/cube_all', textures: { all: texture } });
    const files = new Map<string, string | Uint8Array>([
      [
        'assets/demo/blockstates/lamp.json',
        JSON.stringify({ variants: { '': { model: 'demo:block/lamp' } } }),
      ],
      ['assets/demo/models/block/lamp.json', cube('demo:block/lamp')],
      ['assets/demo/textures/block/lamp.png', new Uint8Array([1])],
      ['assets/demo/textures/block/lamp.png.mcmeta', '{"animation":{"frametime":3}}'],
      [
        'assets/demo/blockstates/glow.json',
        JSON.stringify({ variants: { '': { model: 'demo:block/glow' } } }),
      ],
      ['assets/demo/models/block/glow.json', cube('demo:block/glow')],
      [
        'assets/demo/blockstates/plain.json',
        JSON.stringify({ variants: { '': { model: 'demo:block/plain' } } }),
      ],
      ['assets/demo/models/block/plain.json', cube('demo:block/plain')],
      ['assets/demo/textures/block/plain.png', new Uint8Array([2])],
    ]);
    const asked: string[] = [];
    let seen: Record<string, Uint8Array | string> = {};
    await prepareTryItResources(['demo:lamp', 'demo:glow', 'demo:plain'], {
      files,
      folders,
      vanilla: null,
      fallbackModels: {
        'minecraft:block/cube_all': {
          elements: [{ from: [0, 0, 0], to: [16, 16, 16], faces: { north: { texture: '#all' } } }],
        },
      },
      readProjectAsset: async (namespace, path) => {
        asked.push(`${namespace}:${path}`);
        if (path === 'textures/block/glow.png') return new Uint8Array([3]);
        if (path === 'textures/block/glow.png.mcmeta')
          return new TextEncoder().encode('{"animation":{}}');
        return null;
      },
      createAtlas: async (textures, sidecars) => {
        seen = sidecars;
        return packAtlas(
          Object.keys(textures).map((id) => textureFromPicture(id, checker(16), null)),
        );
      },
    });
    expect(Object.keys(seen).sort()).toEqual(['demo:block/glow', 'demo:block/lamp']);
    expect(seen['demo:block/lamp']).toBe('{"animation":{"frametime":3}}');
    // The lowered picture's sidecar is not looked for among the project's assets.
    expect(asked).not.toContain('demo:textures/block/lamp.png.mcmeta');
    expect(asked).toContain('demo:textures/block/glow.png.mcmeta');
  });
});
