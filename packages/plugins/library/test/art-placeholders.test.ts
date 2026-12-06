/**
 * Tests for the picture slots after ADR 0141 (B960) and core 1.17.0 (B950): Blockloom is the
 * only drawer and draws every slot but the lucky block, and every slot or finish it does not
 * draw gets its placeholder. The recipe table keeps its rows; each slot's
 * placeholder is the slot's own size, frames included; the slots with a layout of their own
 * (ADR 0141 D6) keep the colours the game needs (the banner and shield mask grey, the trim key's
 * greys); the pot pattern face is the plain placeholder in the clay colour; a flow of each family
 * builds pictures of the right sizes on every built-in target; and the box-skin geometry kept from
 * the earlier drawer (`assets/skin-boxes.ts`) still reads models. Every picture is MSM's own,
 * made in code; no Minecraft texture is read or stored.
 */
import { Buffer } from 'node:buffer';
import { inflateSync } from 'node:zlib';
import type { ContentBundle, JsonObject } from '@msm/plugin-api';
import { builtInTargets } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import { blockloomDraws } from '../src/art/blockloom/style';
import { placeholderStrip } from '../src/art/draw';
import { PATTERN_MASK_GREY, TRIM_KEY_GREY, trimKeyColours } from '../src/art/recipes';
import { ART_TABLE, artRecipe } from '../src/art/table';
import { bipedGeometry, cubeCreatureGeometry } from '../src/content/entities';
import {
  ART_RECIPE_IDS,
  ART_RECIPE_INFO,
  artFramePngs,
  artLookPng,
  artPixels,
  artPng,
  boxesOfGeoModel,
  DEFAULT_COLOUR,
  encodePng,
  HUMANOID_SKIN_BOXES,
  libraryStarters,
  minecraftArt,
  PATTERN_RECIPES,
  PLACEHOLDER_PATTERNS,
  placeholderPixels,
  placeholderSize,
  type Rgb,
} from '../src/index';

/** The width, height and RGBA pixels of a filter-0 PNG as `encodePng` writes it. */
function decode(png: Uint8Array): { width: number; height: number; rgba: Uint8Array } {
  const buffer = Buffer.from(png);
  expect([...buffer.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  let offset = 8;
  let width = 0;
  let height = 0;
  const idat: Buffer[] = [];
  while (offset < buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString('latin1', offset + 4, offset + 8);
    const data = buffer.subarray(offset + 8, offset + 8 + length);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
    }
    if (type === 'IDAT') idat.push(data);
    offset += 12 + length;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const stride = 1 + width * 4;
  const rgba = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    expect(raw[y * stride]).toBe(0);
    rgba.set(raw.subarray(y * stride + 1, (y + 1) * stride), y * width * 4);
  }
  return { width, height, rgba };
}

/** The distinct colours of the opaque pixels, as `r,g,b`, and whether any pixel is half-clear. */
function opaqueColours(rgba: Uint8Array): { colours: Set<string>; partial: boolean } {
  const colours = new Set<string>();
  let partial = false;
  for (let i = 0; i < rgba.length; i += 4) {
    const alpha = rgba[i + 3] as number;
    if (alpha === 0) continue;
    if (alpha !== 255) partial = true;
    colours.add(`${rgba[i]},${rgba[i + 1]},${rgba[i + 2]}`);
  }
  return { colours, partial };
}

const key = (rgb: Rgb): string => rgb.join(',');

const COLOURS: readonly Rgb[] = [DEFAULT_COLOUR, [40, 120, 200], [230, 200, 90], [60, 60, 60]];

describe('the recipe table (ADR 0092 D7 as amended by ADR 0141 D2)', () => {
  it('keeps every row once, in the order of ART_RECIPE_IDS, with a label, kind and size', () => {
    expect(ART_TABLE.map((entry) => entry.info.id)).toEqual([...ART_RECIPE_IDS]);
    expect(ART_RECIPE_INFO.map((info) => info.id)).toEqual([...ART_RECIPE_IDS]);
    for (const info of ART_RECIPE_INFO) {
      expect(info.label, info.id).not.toBe('');
      expect(info.width, info.id).toBeGreaterThan(0);
      expect(info.height, info.id).toBeGreaterThan(0);
      expect(info.frames, info.id).toBeGreaterThanOrEqual(1);
    }
  });

  it('says a slot is drawn exactly when Blockloom draws it', () => {
    for (const info of ART_RECIPE_INFO) expect(info.drawn, info.id).toBe(blockloomDraws(info.id));
    // Since core 1.17.0 (B950) every slot but the lucky block.
    expect(ART_RECIPE_INFO.filter((info) => info.drawn).length).toBe(100);
  });

  it('throws for an id that is not in the table', () => {
    expect(() => artRecipe('no_such_recipe' as never)).toThrow();
  });

  it('maps all 70 placeholder patterns to a recipe', () => {
    expect(Object.keys(PATTERN_RECIPES).sort()).toEqual([...PLACEHOLDER_PATTERNS].sort());
    for (const recipe of Object.values(PATTERN_RECIPES)) expect(ART_RECIPE_IDS).toContain(recipe);
  });

  it('keeps only the helpers the app uses in minecraftArt', () => {
    expect(minecraftArt.ART_HUE_SHIFT).toBe(12);
    expect(typeof minecraftArt.generateRamp).toBe('function');
    expect(typeof minecraftArt.parseArtStyle).toBe('function');
    expect(typeof minecraftArt.rgbToOklch).toBe('function');
    expect('renderSprite' in minecraftArt).toBe(false);
    expect('generateArt' in minecraftArt).toBe(false);
  });
});

describe('every placeholder is the slot’s own size, frames included (ADR 0141 D3)', () => {
  it.each(ART_RECIPE_INFO.map((info) => [info.id, info] as const))('%s', (_id, info) => {
    for (const colour of COLOURS) {
      const finishes = info.finishes.length === 0 ? [undefined] : info.finishes;
      for (const finish of finishes) {
        const look = { recipe: info.id, colour, ...(finish === undefined ? {} : { finish }) };
        const pixels = artPixels(look);
        expect([pixels.width, pixels.height, pixels.frames]).toEqual([
          info.width,
          info.height,
          info.frames,
        ]);
        expect(pixels.data.length).toBe(info.width * info.height * info.frames * 4);
        const png = decode(artLookPng(look));
        expect([png.width, png.height]).toEqual([info.width, info.height * info.frames]);
        const frames = artFramePngs(look);
        expect(frames).toHaveLength(info.frames);
        for (const frame of frames) {
          const decoded = decode(frame);
          expect([decoded.width, decoded.height]).toEqual([info.width, info.height]);
        }
      }
    }
  });

  it('draws the placeholder pattern of a slot without a layout, repeated over a larger slot', () => {
    // Blockloom draws the boat bodies since core 1.17.0 (B950); their placeholder is kept.
    const boat = artRecipe('boat_layer');
    const pixels = { data: placeholderStrip(boat, DEFAULT_COLOUR, undefined) };
    const tile = placeholderPixels(boat.fallback, { colour: DEFAULT_COLOUR });
    const size = placeholderSize(boat.fallback);
    for (const [x, y] of [
      [0, 0],
      [size.width + 3, 5],
      [boat.info.width - 1, boat.info.height - 1],
    ] as const) {
      const at = (y * boat.info.width + x) * 4;
      const from = ((y % size.height) * size.width + (x % size.width)) * 4;
      expect([...pixels.data.subarray(at, at + 4)]).toEqual([...tile.subarray(from, from + 4)]);
    }
  });

  it('gives artPng the placeholder bytes of a pattern Blockloom does not draw', () => {
    for (const pattern of PLACEHOLDER_PATTERNS) {
      if (blockloomDraws(PATTERN_RECIPES[pattern])) continue;
      const pixels = placeholderPixels(pattern, { colour: [40, 120, 200] });
      const size = placeholderSize(pattern);
      const frames = pixels.length / (size.width * size.height * 4);
      expect(artPng(pattern, { colour: [40, 120, 200] }), pattern).toEqual(
        encodePng(pixels, size.width, size.height * frames),
      );
    }
  });
});

describe('the slots with a layout of their own keep the colours the game needs (ADR 0141 D6)', () => {
  it('fills the banner flag faces and the shield plate in the mask grey only', () => {
    for (const recipe of ['banner_pattern', 'shield_pattern'] as const) {
      for (const finish of artRecipe(recipe).info.finishes) {
        const png = decode(artLookPng({ recipe, colour: PATTERN_MASK_GREY, finish }));
        const { colours, partial } = opaqueColours(png.rgba);
        expect([...colours], `${recipe} ${finish}`).toEqual([key(PATTERN_MASK_GREY)]);
        expect(partial).toBe(false);
      }
    }
  });

  it('fills the trim layers with one of the trim key’s eight greys only', () => {
    const shades = new Set(trimKeyColours(TRIM_KEY_GREY).map(key));
    expect(shades.size).toBe(8);
    for (const recipe of ['trim_layer_1', 'trim_layer_2'] as const) {
      for (const finish of artRecipe(recipe).info.finishes) {
        const png = decode(artLookPng({ recipe, colour: TRIM_KEY_GREY, finish }));
        const { colours, partial } = opaqueColours(png.rgba);
        expect(colours.size, `${recipe} ${finish}`).toBeGreaterThan(0);
        for (const colour of colours) expect(shades.has(colour), `${recipe} ${colour}`).toBe(true);
        expect(partial).toBe(false);
      }
    }
  });

  it('keeps the Armour trim flow’s layers in the greys of its own palette key', async () => {
    const starter = libraryStarters.find((entry) => entry.id === 'armour-trim');
    for (const { target } of builtInTargets) {
      const bundle = (await starter?.build({
        namespace: 'demo',
        projectName: 'Demo',
        target,
        values: {},
      })) as ContentBundle;
      const keyAsset = bundle.assets.find((asset) => asset.path.startsWith('textures/palettes/'));
      const keyColours = opaqueColours(decode(keyAsset?.bytes as Uint8Array).rgba).colours;
      expect(keyColours.size).toBe(8);
      const layers = bundle.assets.filter(
        (asset) => asset.path.startsWith('textures/trims/') && asset.path.endsWith('.png'),
      );
      expect(layers).toHaveLength(2);
      for (const layer of layers) {
        for (const colour of opaqueColours(decode(layer.bytes).rgba).colours) {
          expect(keyColours.has(colour), `${layer.path} ${colour}`).toBe(true);
        }
      }
    }
  });

  it('keeps the Banner pattern flow’s banner and shield masks in the mask grey', async () => {
    const starter = libraryStarters.find((entry) => entry.id === 'banner-pattern');
    const target = builtInTargets[0]?.target;
    const bundle = (await starter?.build({
      namespace: 'demo',
      projectName: 'Demo',
      target: target as NonNullable<typeof target>,
      values: {},
    })) as ContentBundle;
    const masks = bundle.assets.filter(
      (asset) =>
        asset.path.startsWith('textures/entity/banner/') ||
        asset.path.startsWith('textures/entity/shield/'),
    );
    expect(masks).toHaveLength(2);
    for (const mask of masks) {
      expect([...opaqueColours(decode(mask.bytes).rgba).colours]).toEqual([key(PATTERN_MASK_GREY)]);
    }
  });

  it('draws the pot pattern face fully opaque, its placeholder the plain clay colour', () => {
    const clay: Rgb = [176, 96, 64];
    for (const finish of artRecipe('pot_pattern').info.finishes) {
      // Blockloom's pot picture since core 1.17.0 (B950): a whole face, as the game needs.
      const png = decode(artLookPng({ recipe: 'pot_pattern', colour: clay, finish }));
      expect(opaqueColours(png.rgba).partial, finish).toBe(false);
    }
    expect(placeholderStrip(artRecipe('pot_pattern'), clay, undefined)).toEqual(
      placeholderPixels('plain', { colour: clay }),
    );
  });

  it('paints the glider wings and the villager robe only inside their boxes', () => {
    for (const recipe of ['glider_wings', 'villager_robe'] as const) {
      const info = artRecipe(recipe).info;
      const pixels = artPixels({ recipe, colour: DEFAULT_COLOUR });
      let painted = 0;
      for (let i = 3; i < pixels.data.length; i += 4) if ((pixels.data[i] as number) > 0) painted++;
      expect(painted, recipe).toBeGreaterThan(0);
      expect(painted, recipe).toBeLessThan(info.width * info.height);
    }
  });
});

describe('a flow of each family builds pictures of the right sizes on every target', () => {
  const flows = [
    'gear-set',
    'simple-block',
    'wood-set',
    'custom_mob',
    'bed',
    'armour-trim',
    'particle',
  ];

  describe.each(builtInTargets.map((entry) => [entry.target.id, entry.target] as const))(
    'on %s',
    (_id, target) => {
      it.each(flows)('%s', async (id) => {
        const starter = libraryStarters.find((entry) => entry.id === id);
        expect(starter, id).toBeDefined();
        const bundle = (await starter?.build({
          namespace: 'demo',
          projectName: 'Demo',
          target,
          values: {},
        })) as ContentBundle;
        const pictures = bundle.assets.filter((asset) => asset.path.endsWith('.png'));
        expect(pictures.length, id).toBeGreaterThan(0);
        for (const picture of pictures) {
          const png = decode(picture.bytes);
          expect(png.width, picture.path).toBeGreaterThan(0);
          expect(png.rgba.length, picture.path).toBe(png.width * png.height * 4);
          // Block and item faces are 16 wide; an animated one is a strip of 16 by 16 frames.
          if (/^textures\/(block|item)\//.test(picture.path)) {
            expect(png.width, picture.path).toBe(16);
            expect(png.height % 16, picture.path).toBe(0);
          }
        }
      });
    },
  );
});

describe('boxesOfGeoModel (the geometry kept from the earlier drawer)', () => {
  it('reads the Custom mob model as HUMANOID_SKIN_BOXES, the head as the face', () => {
    expect(boxesOfGeoModel(bipedGeometry('custom_mob'))).toEqual([...HUMANOID_SKIN_BOXES]);
    expect(HUMANOID_SKIN_BOXES).toEqual([
      { u: 16, v: 16, w: 8, h: 12, d: 4, role: 'plain' },
      { u: 0, v: 0, w: 8, h: 8, d: 8, role: 'face' },
      { u: 40, v: 16, w: 4, h: 12, d: 4, role: 'plain' },
      { u: 32, v: 48, w: 4, h: 12, d: 4, role: 'plain' },
      { u: 0, v: 16, w: 4, h: 12, d: 4, role: 'plain' },
      { u: 16, v: 48, w: 4, h: 12, d: 4, role: 'plain' },
    ]);
    expect(Object.isFrozen(HUMANOID_SKIN_BOXES)).toBe(true);
  });

  it('reads overlay cubes, other models, saddles and the old geometry form', () => {
    const overlay = boxesOfGeoModel(bipedGeometry('x', { overlay: true })) ?? [];
    expect(overlay).toHaveLength(12);
    expect(overlay.filter((box) => box.role === 'face')).toEqual([
      { u: 0, v: 0, w: 8, h: 8, d: 8, role: 'face' },
    ]);
    expect(boxesOfGeoModel(cubeCreatureGeometry('cube'))).toEqual([
      { u: 0, v: 0, w: 12, h: 10, d: 16, role: 'plain' },
      { u: 0, v: 26, w: 8, h: 8, d: 8, role: 'face' },
    ]);
    const old: JsonObject = {
      format_version: '1.8.0',
      'geometry.pig': {
        texturewidth: 64,
        bones: [
          { name: 'body', cubes: [{ origin: [0, 0, 0], size: [10, 16, 8.5], uv: [28, 8] }] },
          { name: 'saddle_strap', cubes: [{ size: [4, 2, 1], uv: [0, 40] }] },
          { name: 'empty' },
        ],
      },
    };
    expect(boxesOfGeoModel(old)).toEqual([
      { u: 28, v: 8, w: 10, h: 16, d: 8, role: 'plain' },
      { u: 0, v: 40, w: 4, h: 2, d: 1, role: 'saddle' },
    ]);
  });

  it('gives null for a model that maps faces one by one, or for no geometry', () => {
    const perFace: JsonObject = {
      format_version: '1.12.0',
      'minecraft:geometry': [
        {
          description: { identifier: 'geometry.lamp', texture_width: 16, texture_height: 16 },
          bones: [
            { name: 'base', cubes: [{ origin: [0, 0, 0], size: [4, 4, 4], uv: [0, 0] }] },
            {
              name: 'shade',
              cubes: [
                {
                  origin: [0, 4, 0],
                  size: [4, 4, 4],
                  uv: {
                    north: { uv: [0, 0], uv_size: [4, 4] },
                    south: { uv: [4, 0], uv_size: [4, 4] },
                  },
                },
              ],
            },
          ],
        },
      ],
    };
    expect(boxesOfGeoModel(perFace)).toBeNull();
    expect(boxesOfGeoModel({})).toBeNull();
    expect(boxesOfGeoModel({ 'minecraft:geometry': [] })).toBeNull();
    expect(boxesOfGeoModel({ 'minecraft:geometry': [{ description: {}, bones: [] }] })).toEqual([]);
  });
});
