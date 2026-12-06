/**
 * Tests for Blockloom's pictures (ADR 0135; core 1.17.0, B950): the vendored `@blockloom/core`
 * draws every one of its golden cases byte for byte (the block, item, item art, item shape, item
 * state, plant, skin, mask, icon and particle, painting, theme and item theme files, pinned
 * SHA-256 per engine version), Blockloom draws its recipes (the only drawer, ADR 0141), the
 * looks' colours, details, seeds and words reach Blockloom, every drawn slot is its slot's own
 * size, the banner and shield masks keep the grey MSM's lowering reads and the trims only the
 * trim key's greys, and the pictures carry their note. Every picture here is made in code; no
 * Minecraft texture is read.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import {
  ENGINE_VERSION,
  generate,
  generateItem,
  generateItemMotif,
  generateItemPicture,
  generateMask,
  generateSkin,
  generateThemeMotif,
  ICON_ENGINE_VERSION,
  ITEM_ART_ENGINE_VERSION,
  ITEM_ENGINE_VERSION,
  ITEM_THEME_ENGINE_VERSION,
  MASK_ENGINE_VERSION,
  PAINTING_ENGINE_VERSION,
  SKIN_ENGINE_VERSION,
  THEME_ENGINE_VERSION,
} from '@blockloom/core';
import golden from '@blockloom/core/golden.json' with { type: 'json' };
import iconGolden from '@blockloom/core/icon-golden.json' with { type: 'json' };
import itemGolden from '@blockloom/core/item-golden.json' with { type: 'json' };
import itemArtGolden from '@blockloom/core/itemart-golden.json' with { type: 'json' };
import itemShapeGolden from '@blockloom/core/itemshape-golden.json' with { type: 'json' };
import itemStateGolden from '@blockloom/core/itemstate-golden.json' with { type: 'json' };
import itemThemeGolden from '@blockloom/core/itemtheme-golden.json' with { type: 'json' };
import maskGolden from '@blockloom/core/mask-golden.json' with { type: 'json' };
import paintingGolden from '@blockloom/core/painting-golden.json' with { type: 'json' };
import plantGolden from '@blockloom/core/plant-golden.json' with { type: 'json' };
import skinGolden from '@blockloom/core/skin-golden.json' with { type: 'json' };
import { describe, expect, it } from 'vitest';
import { PATTERN_MASK_GREY } from '../src/art/recipes';
import {
  ART_RECIPE_INFO,
  type ArtRecipeId,
  artLookPng,
  artPixels,
  artPng,
  BLOCKLOOM_ENGINE_VERSION,
  BLOCKLOOM_ENGINE_VERSIONS,
  BLOCKLOOM_RECIPE_IDS,
  BLOCKLOOM_SHAPE_RECIPE_IDS,
  blockloomDraws,
  blockloomDrawsFace,
  blockloomMaterials,
  blockloomOptions,
  blockPictureCacheKey,
  colourTint,
  nearestOre,
  nearestStorageBlock,
  parseBlockDescription,
  type Rgb,
  shapeCall,
  trimKeyGreys,
} from '../src/index';

const sha256 = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex');

/** A golden file: its engine version, seed and cases, each with its options and hash. */
interface Golden {
  readonly engineVersion: string;
  readonly seed: number;
  readonly cases: readonly ({ readonly hash: string } & Record<string, unknown>)[];
}

/** The theme goldens, which the core's package does not export (read beside its entry). */
const themeGolden = JSON.parse(
  readFileSync(
    join(
      dirname(createRequire(import.meta.url).resolve('@blockloom/core/golden.json')),
      'theme-golden.json',
    ),
    'utf8',
  ),
) as Golden;

/** The block golden's options as the core's own `scripts/core-goldens.mjs` builds them. */
function blockGoldenOptions(item: Record<string, unknown>, seed: number): Record<string, unknown> {
  const options: Record<string, unknown> = {
    prompt: item.prompt,
    seed,
    size: item.size,
    face: item.face,
    finish: item.finish ?? 'balanced',
  };
  for (const key of [
    'tint',
    'palette',
    'depth',
    'dither',
    'clutter',
    'tintStrength',
    'variant',
    'frames',
    'accent',
    'recipe',
  ]) {
    if (item[key] !== undefined) options[key] = item[key];
  }
  return options;
}

type Draw = (options: Record<string, unknown>, seed: number) => { rgba: Uint8Array };
const core = (fn: unknown) => fn as (options: Record<string, unknown>) => { rgba: Uint8Array };

/**
 * Every golden file of core 1.17.0 with its engine version and how the core's own tests draw a
 * case (`tests/*.test.mjs` at the tag).
 */
const GOLDENS: readonly (readonly [string, Golden, string, Draw])[] = [
  [
    'block',
    golden as Golden,
    BLOCKLOOM_ENGINE_VERSION,
    (item, seed) => core(generate)(blockGoldenOptions(item, seed)),
  ],
  [
    'item',
    itemGolden as Golden,
    ITEM_ENGINE_VERSION,
    (item, seed) =>
      core(generateItem)({ type: item.type, material: item.material, seed, size: 16 }),
  ],
  [
    'itemart',
    itemArtGolden as Golden,
    ITEM_ART_ENGINE_VERSION,
    (item, seed) => core(generateItemPicture)({ ...item, seed }),
  ],
  [
    'itemshape',
    itemShapeGolden as Golden,
    ITEM_ART_ENGINE_VERSION,
    (item, seed) => core(generate)({ kind: 'item', ...item, seed }),
  ],
  [
    'itemstate',
    itemStateGolden as Golden,
    ITEM_ART_ENGINE_VERSION,
    (item, seed) => core(generate)({ kind: 'item', ...item, seed }),
  ],
  [
    'plant',
    plantGolden as Golden,
    ITEM_ART_ENGINE_VERSION,
    (item, seed) => core(generate)({ kind: 'plant', ...item, seed }),
  ],
  [
    'skin',
    skinGolden as Golden,
    SKIN_ENGINE_VERSION,
    (item, seed) => core(generateSkin)({ ...item, seed }),
  ],
  [
    'mask',
    maskGolden as Golden,
    MASK_ENGINE_VERSION,
    (item, seed) => core(generateMask)({ ...item, seed }),
  ],
  [
    'icon',
    iconGolden as Golden,
    ICON_ENGINE_VERSION,
    (item, seed) => core(generate)({ ...item, seed }),
  ],
  [
    'painting',
    paintingGolden as Golden,
    PAINTING_ENGINE_VERSION,
    (item, seed) => core(generate)({ ...item, seed }),
  ],
  [
    'theme',
    themeGolden,
    THEME_ENGINE_VERSION,
    (item, seed) =>
      core(generateThemeMotif)({ themeId: item.theme, motifId: item.motif, seed, size: 16 }),
  ],
  [
    'itemtheme',
    itemThemeGolden as Golden,
    ITEM_THEME_ENGINE_VERSION,
    (item, seed) =>
      core(generateItemMotif)({ themeId: item.theme, motifId: item.motif, seed, size: 16 }),
  ],
];

describe('the vendored @blockloom/core (ADR 0135 D1, D2)', () => {
  it.each(GOLDENS)(
    'draws every %s golden case of its engine version byte for byte',
    (_, file, version, draw) => {
      expect(file.engineVersion).toBe(version);
      expect(file.cases.length).toBeGreaterThanOrEqual(12);
      for (const entry of file.cases) {
        const { hash, ...options } = entry;
        const drawn = draw(options, file.seed);
        const bytes = new Uint8Array(
          drawn.rgba.buffer,
          drawn.rgba.byteOffset,
          drawn.rgba.byteLength,
        );
        expect(sha256(bytes), JSON.stringify(options)).toBe(hash);
      }
    },
  );

  it('runs every golden file the core ships', () => {
    const files = GOLDENS.map(([name]) => name);
    expect(files).toEqual([
      'block',
      'item',
      'itemart',
      'itemshape',
      'itemstate',
      'plant',
      'skin',
      'mask',
      'icon',
      'painting',
      'theme',
      'itemtheme',
    ]);
    expect(BLOCKLOOM_ENGINE_VERSION).toBe('2.0.0');
    expect(ITEM_ART_ENGINE_VERSION).toBe('1.2.0');
  });

  it('has its 96 recipes, the ores among them, six of them in deepslate', () => {
    const materials = blockloomMaterials();
    expect(materials.length).toBe(96);
    const ores = materials.filter((entry) => entry.type === 'ore');
    expect(ores).toHaveLength(12);
    expect(ores.filter((entry) => entry.host === 'deepslate')).toHaveLength(6);
  });

  it('reads descriptions', () => {
    const mossy = parseBlockDescription('mossy cobblestone with tiny cyan crystals');
    expect(mossy.materialId).toBe('cobblestone');
    expect(mossy.modifiers).toEqual(['mossy', 'crystal']);
    expect(mossy.colorAsAccent).toBe(true);
    expect(parseBlockDescription('blue stone').colorAsAccent).toBe(false);
    expect(parseBlockDescription('something nice').materialId).toBeNull();
  });
});

describe('looks to Blockloom (ADR 0135 D3, D4)', () => {
  it('pins the pictures of a few looks', () => {
    const looks: readonly [ArtRecipeId, Rgb][] = [
      ['stone', [128, 128, 128]],
      ['bricks', [160, 90, 70]],
      ['ore', [87, 221, 212]],
      ['deepslate_ore', [216, 74, 62]],
      ['leaves', [88, 133, 65]],
      ['grass_top', [113, 153, 79]],
    ];
    const pinned = Object.fromEntries(
      looks.map(([recipe, colour]) => [
        recipe,
        sha256(artPixels({ recipe, colour, seed: 3 }).data).slice(0, 16),
      ]),
    );
    expect(pinned).toMatchInlineSnapshot(`
      {
        "bricks": "6d79b9c019816607",
        "deepslate_ore": "d5374f7dfe59ca53",
        "grass_top": "8fe73ca4e1068cc2",
        "leaves": "939c143c61811ee5",
        "ore": "a87c07855fdb165a",
        "stone": "b22d4b5a8e8100ae",
      }
    `);
  });

  it('turns a look and its words into options', () => {
    expect(blockloomOptions({ recipe: 'stone', colour: [200, 40, 40], seed: 0 })).toMatchObject({
      seed: 1,
      size: 16,
      face: 'side',
      finish: 'balanced',
      recipe: { materialId: 'stone', promptColor: { hue: 0 } },
    });
    // A grey keeps the material's own colours.
    expect(colourTint([128, 128, 128], 'stone')).toBeUndefined();
    expect(
      blockloomOptions({ recipe: 'plain', colour: [200, 40, 40], detail: 'rough' }),
    ).toMatchObject({ finish: 'balanced' });
    expect(
      blockloomOptions({
        recipe: 'stone',
        colour: [200, 40, 40],
        seed: 4,
        description: 'mossy netherrack with cyan crystals',
      }),
    ).toEqual({
      seed: 5,
      size: 16,
      face: 'side',
      finish: 'balanced',
      prompt: 'mossy netherrack with cyan crystals',
    });
    expect(
      blockloomOptions({ recipe: 'planks', colour: [160, 120, 80], description: 'cracked' }),
    ).toMatchObject({ prompt: 'cracked', recipe: { materialId: 'oak_planks' } });
    const tinted = blockloomOptions({
      recipe: 'planks',
      colour: [160, 120, 80],
      description: 'blue',
    });
    expect(tinted?.recipe).toEqual({ materialId: 'oak_planks' });
    // A deepslate ore is the core's own deepslate ore nearest the colour (core 1.6.0, U3).
    expect(blockloomOptions({ recipe: 'deepslate_ore', colour: [80, 220, 210] })).toMatchObject({
      recipe: { materialId: 'deepslate_diamond_ore' },
    });
    // A grass side is the core's grass block side, tinted as a whole (core 1.6.0, U19); a grey
    // leaves it as it is.
    expect(blockloomOptions({ recipe: 'grass_side', colour: [200, 40, 40] })?.recipe).toMatchObject(
      {
        materialId: 'grass_block',
        promptColor: { hue: 0 },
      },
    );
    expect(blockloomOptions({ recipe: 'grass_side', colour: [128, 128, 128] })?.recipe).toEqual({
      materialId: 'grass_block',
    });
    expect(blockloomOptions({ recipe: 'leaves', colour: [80, 140, 60] })).toMatchObject({
      recipe: { materialId: 'leaves' },
    });
    expect(blockloomOptions({ recipe: 'sword', colour: [80, 140, 60] })).toBeUndefined();
  });

  it('chooses the ore by the nearest vein colour, in stone or in deepslate', () => {
    expect(nearestOre([216, 74, 62])).toBe('redstone_ore');
    expect(nearestOre([60, 110, 210])).toBe('lapis_ore');
    expect(nearestOre([240, 200, 80])).toBe('gold_ore');
    expect(nearestOre([216, 74, 62], 'deepslate')).toBe('deepslate_redstone_ore');
    expect(nearestOre([240, 200, 80], 'deepslate')).toBe('deepslate_gold_ore');
  });

  it('draws the storage block as the nearest metal block, tinted, but not when rough', () => {
    expect(nearestStorageBlock([216, 40, 40])).toBe('redstone_block');
    expect(nearestStorageBlock([60, 200, 110])).toBe('emerald_block');
    // A grey picks the nearer grey block, never a coloured one.
    expect(nearestStorageBlock([200, 200, 200])).toBe('iron_block');
    expect(nearestStorageBlock([128, 128, 128])).toBe('netherite_block');
    expect(blockloomOptions({ recipe: 'block', colour: [216, 40, 40] })).toMatchObject({
      recipe: { materialId: 'redstone_block', promptColor: { hue: 0 } },
    });
    expect(blockloomOptions({ recipe: 'block', colour: [200, 200, 200] })?.recipe).toEqual({
      materialId: 'iron_block',
    });
    expect(blockloomDraws('block')).toBe(true);
    expect(blockloomDraws('block', 'metal')).toBe(true);
    expect(blockloomDraws('block', 'rough')).toBe(false);
    expect(blockloomDraws('stone', 'anything')).toBe(true);
    const rough = { recipe: 'block' as ArtRecipeId, colour: [216, 40, 40] as Rgb, finish: 'rough' };
    expect(blockloomOptions(rough)).toBeUndefined();
    expect(artPixels(rough).note).toBeUndefined();
    expect(artPixels({ ...rough, finish: 'metal' }).note).toContain('redstone_block');
  });

  it('keeps a pale tint of a log or a grass top from going flat', () => {
    const frost: Rgb = [0x8f, 0xd3, 0xff];
    for (const [recipe, lightest] of [
      ['bark', 0.55],
      ['log_top', 0.55],
      ['grass_top', 0.63],
    ] as const) {
      const asked = blockloomOptions({ recipe, colour: frost })?.recipe;
      if (typeof asked !== 'object' || !('promptColor' in asked)) throw new Error(recipe);
      const material = asked.materialId ?? '';
      const base = blockloomMaterials().find((entry) => entry.id === material)?.base ?? '#000000';
      // The tint's light is a shift from the material's own HSL lightness.
      const channels = [1, 3, 5].map((at) => Number.parseInt(base.slice(at, at + 2), 16) / 255);
      const own = (Math.max(...channels) + Math.min(...channels)) / 2;
      expect(own + (asked.promptColor?.light ?? 0), recipe).toBeCloseTo(lightest, 6);
      // A dark colour is passed as it is.
      expect(blockloomOptions({ recipe, colour: [60, 20, 20] })?.recipe, recipe).toMatchObject({
        promptColor: colourTint([60, 20, 20], material),
      });
    }
    expect(blockloomOptions({ recipe: 'bark', colour: frost })).toMatchObject({ grain: 80 });
    expect(blockloomOptions({ recipe: 'grass_top', colour: frost })).toMatchObject({
      contrast: 60,
    });
  });

  it('keeps the dirt of a grass side its own brown under any colour', () => {
    const dirtRows = (colour: Rgb): Uint8Array =>
      artPixels({ recipe: 'grass_side', colour, seed: 2 }).data.subarray(9 * 16 * 4);
    const grey = dirtRows([128, 128, 128]);
    for (const colour of [
      [196, 28, 52],
      [143, 211, 255],
      [222, 148, 32],
    ] as Rgb[]) {
      expect([...dirtRows(colour)], colour.join()).toEqual([...grey]);
      expect(sha256(artPixels({ recipe: 'grass_side', colour, seed: 2 }).data)).not.toBe(
        sha256(artPixels({ recipe: 'grass_side', colour: [128, 128, 128], seed: 2 }).data),
      );
    }
  });
});

describe('Blockloom, the only drawer (ADR 0135 D3, D8; ADR 0141)', () => {
  const colour: Rgb = [120, 150, 90];

  it("writes out the core's engine versions as the core gives them (B954)", () => {
    expect(BLOCKLOOM_ENGINE_VERSIONS).toEqual({
      block: ENGINE_VERSION,
      itemArt: ITEM_ART_ENGINE_VERSION,
      skin: SKIN_ENGINE_VERSION,
      mask: MASK_ENGINE_VERSION,
      icon: ICON_ENGINE_VERSION,
    });
  });

  it('names Blockloom and every engine version it draws with in the cache key (ADR 0141 D8)', () => {
    expect(blockPictureCacheKey()).toBe(
      `blockloom@${ENGINE_VERSION}+item${ITEM_ART_ENGINE_VERSION}+skin${SKIN_ENGINE_VERSION}+mask${MASK_ENGINE_VERSION}+icon${ICON_ENGINE_VERSION}`,
    );
  });

  it('draws every slot of the table but the lucky block, each at its own size (B950)', () => {
    expect(ART_RECIPE_INFO).toHaveLength(101);
    expect(BLOCKLOOM_RECIPE_IDS).toHaveLength(100);
    expect(ART_RECIPE_INFO.filter((info) => !info.drawn).map((info) => info.id)).toEqual([
      'lucky_block',
    ]);
    expect(BLOCKLOOM_RECIPE_IDS.filter((id) => blockloomDrawsFace(id))).toHaveLength(27);
    expect(BLOCKLOOM_SHAPE_RECIPE_IDS).toHaveLength(73);
    for (const id of BLOCKLOOM_RECIPE_IDS) {
      const info = ART_RECIPE_INFO.find((entry) => entry.id === id);
      if (info === undefined) throw new Error(id);
      for (const finish of info.finishes.length === 0 ? [undefined] : info.finishes) {
        const pixels = artPixels({ recipe: id, colour, seed: 2, ...(finish ? { finish } : {}) });
        expect([pixels.width, pixels.height, pixels.frames], `${id}/${finish}`).toEqual([
          info.width,
          info.height,
          info.frames,
        ]);
        expect(pixels.data.length, `${id}/${finish}`).toBe(
          info.width * info.height * info.frames * 4,
        );
        // Drawn by Blockloom exactly where it draws the finish; its placeholder otherwise.
        expect(pixels.note !== undefined, `${id}/${finish}`).toBe(blockloomDraws(id, finish));
      }
    }
  });

  it('keeps the banner and shield pattern grey MSM lowers, and only the trim key greys', () => {
    const greys = (data: Uint8Array): Set<string> => {
      const seen = new Set<string>();
      for (let at = 0; at < data.length; at += 4) {
        if (data[at + 3] !== 0) seen.add(`${data[at]},${data[at + 1]},${data[at + 2]}`);
      }
      return seen;
    };
    for (const recipe of ['banner_pattern', 'shield_pattern'] as const) {
      for (const finish of ['diamond', 'ring', 'chevrons', 'star']) {
        for (const tint of [colour, [200, 30, 40] as Rgb]) {
          const data = artPixels({ recipe, colour: tint, finish, seed: 4 }).data;
          expect([...greys(data)], `${recipe}/${finish}`).toEqual([PATTERN_MASK_GREY.join()]);
        }
      }
    }
    const key = new Set(
      trimKeyGreys().map((hex) =>
        [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16)).join(),
      ),
    );
    expect(key.size).toBe(8);
    expect(
      shapeCall({ recipe: 'trim_layer_1', colour, finish: 'bands', seed: 0 })?.options,
    ).toMatchObject({
      greys: trimKeyGreys(),
    });
    for (const recipe of ['trim_layer_1', 'trim_layer_2'] as const) {
      for (const finish of ['bands', 'edges', 'studs']) {
        const data = artPixels({ recipe, colour: [200, 30, 40], finish, seed: 4 }).data;
        for (const grey of greys(data))
          expect(key.has(grey), `${recipe}/${finish} ${grey}`).toBe(true);
      }
    }
  });

  it('draws sprites with see-through gaps and block faces whole, but doors, trapdoors and portals', () => {
    const seeThrough = new Set(['door_top', 'trapdoor', 'portal']);
    for (const id of BLOCKLOOM_RECIPE_IDS) {
      const data = artPixels({ recipe: id, colour, seed: 1 }).data;
      let clear = 0;
      for (let i = 3; i < data.length; i += 4) if (data[i] !== 255) clear += 1;
      // A pot's pattern face is a whole clay face, as its placeholder (ADR 0141 D6); the core
      // paints a boat's sheet whole in planks (core 1.11.0, U12: no boxes).
      if (['pot_pattern', 'boat_layer', 'chest_boat_layer'].includes(id)) expect(clear, id).toBe(0);
      else if (!blockloomDrawsFace(id)) expect(clear, id).toBeGreaterThan(0);
      else if (seeThrough.has(id)) expect(clear, id).toBeGreaterThan(0);
      else expect(clear, id).toBe(0);
    }
  });

  it('draws every recipe the same each time', () => {
    for (const info of ART_RECIPE_INFO) {
      const look = { recipe: info.id, colour, seed: 3 };
      expect(sha256(artLookPng(look)), info.id).toBe(sha256(artLookPng({ ...look })));
    }
    expect(sha256(artPng('planks', { colour, seed: 2 }))).toBe(
      sha256(artPng('planks', { colour, seed: 2 })),
    );
    expect(blockloomDraws('planks')).toBe(true);
  });

  it('follows the description', () => {
    const look = { recipe: 'stone' as ArtRecipeId, colour, seed: 1 };
    const plain = sha256(artLookPng(look));
    expect(sha256(artLookPng({ ...look, description: 'mossy and cracked' }))).not.toBe(plain);
  });

  it('stores the engine version, words, material and seed in the PNG', () => {
    const png = Buffer.from(
      artLookPng({ recipe: 'stone', colour, seed: 6, description: 'mossy stone' }),
    );
    const text = png.toString('latin1');
    const at = text.indexOf('tEXtblockloom\u0000');
    expect(at).toBeGreaterThan(0);
    const length = png.readUInt32BE(at - 4);
    const note = JSON.parse(text.slice(at + 14, at + 4 + length)) as Record<string, unknown>;
    expect(note).toMatchObject({
      engineVersion: BLOCKLOOM_ENGINE_VERSION,
      prompt: 'mossy stone',
      materialId: 'stone',
      modifiers: ['mossy'],
      seed: 7,
      face: 'side',
    });
    const plain = Buffer.from(artLookPng({ recipe: 'stone', colour }));
    expect(plain.includes('tEXtblockloom\u0000')).toBe(true);
  });
});
