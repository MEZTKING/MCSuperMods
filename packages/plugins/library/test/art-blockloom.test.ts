/**
 * Tests for Blockloom's block pictures (ADR 0135): the vendored `@blockloom/core` draws its own
 * golden cases byte for byte (`golden.json`, pinned SHA-256 per engine version), the style picks
 * the generator for the recipes Blockloom draws and leaves every other recipe alone, the looks'
 * colours, details, seeds and words reach Blockloom, the pictures are whole 16 by 16 faces with
 * hard alpha (leaves with see-through gaps) and carry their note. Every picture here is made in
 * code; no Minecraft texture is read.
 */
import { createHash } from 'node:crypto';
import { generate } from '@blockloom/core';
import golden from '@blockloom/core/golden.json' with { type: 'json' };
import { afterEach, describe, expect, it } from 'vitest';
import {
  ART_RECIPE_INFO,
  type ArtRecipeId,
  artLookPng,
  artPixels,
  artPng,
  BLOCKLOOM_ENGINE_VERSION,
  BLOCKLOOM_RECIPE_IDS,
  blockloomDraws,
  blockloomMaterials,
  blockloomOptions,
  blockPictureCacheKey,
  blockPictureStyle,
  colourTint,
  nearestOre,
  nearestStorageBlock,
  parseBlockDescription,
  type Rgb,
  setBlockPictureStyle,
} from '../src/index';

const sha256 = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex');

afterEach(() => setBlockPictureStyle('blockloom'));

describe('the vendored @blockloom/core (ADR 0135 D1, D2)', () => {
  it('draws every golden case of its engine version byte for byte', () => {
    expect(golden.engineVersion).toBe(BLOCKLOOM_ENGINE_VERSION);
    expect(golden.cases.length).toBeGreaterThanOrEqual(20);
    for (const entry of golden.cases) {
      const drawn = generate({
        prompt: entry.prompt,
        seed: golden.seed,
        size: entry.size,
        face: entry.face as 'side' | 'top' | 'bottom',
      });
      expect(drawn.version).toBe(golden.engineVersion);
      const bytes = new Uint8Array(drawn.rgba.buffer, drawn.rgba.byteOffset, drawn.rgba.byteLength);
      expect(sha256(bytes), entry.prompt).toBe(entry.hash);
    }
  });

  it('has its 89 recipes, the ores among them', () => {
    const materials = blockloomMaterials();
    expect(materials.length).toBe(89);
    expect(materials.filter((entry) => entry.type === 'ore')).toHaveLength(6);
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
        "bricks": "7ce1ff2631ebd5b2",
        "deepslate_ore": "44291c6fbce8e339",
        "grass_top": "8ea4eab473bbc59a",
        "leaves": "0f7fa61399636365",
        "ore": "e884ad0abbe9faf6",
        "stone": "de8a094b7813bb29",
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
    expect(blockloomOptions({ recipe: 'deepslate_ore', colour: [80, 220, 210] })).toMatchObject({
      recipe: { materialId: 'deepslate', modifiers: ['crystal', 'flecked'], accent: '#50dcd2' },
    });
    // A grass side turns its fringe to the colour's hue and keeps its dirt (B945); a grey
    // leaves it as it is.
    expect(blockloomOptions({ recipe: 'grass_side', colour: [200, 40, 40] })?.recipe).toEqual({
      materialId: 'grass_block',
      hue: -86,
      promptColor: { hue: 112, sat: 0, light: 0 },
    });
    expect(blockloomOptions({ recipe: 'grass_side', colour: [128, 128, 128] })?.recipe).toEqual({
      materialId: 'grass_block',
    });
    expect(blockloomOptions({ recipe: 'leaves', colour: [80, 140, 60] })).toMatchObject({
      recipe: { materialId: 'leaves' },
    });
    expect(blockloomOptions({ recipe: 'sword', colour: [80, 140, 60] })).toBeUndefined();
  });

  it('chooses the ore by the nearest vein colour', () => {
    expect(nearestOre([216, 74, 62])).toBe('redstone_ore');
    expect(nearestOre([60, 110, 210])).toBe('lapis_ore');
    expect(nearestOre([240, 200, 80])).toBe('gold_ore');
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

describe('the block picture style (ADR 0135 D3, D5, D8)', () => {
  const colour: Rgb = [120, 150, 90];

  it('is Blockloom by default and can be set; the cache key names it', () => {
    expect(blockPictureStyle()).toBe('blockloom');
    expect(blockPictureCacheKey()).toBe(`blockloom@${BLOCKLOOM_ENGINE_VERSION}`);
    setBlockPictureStyle('classic');
    expect(blockPictureStyle()).toBe('classic');
    expect(blockPictureCacheKey()).toBe('classic');
    setBlockPictureStyle('anything else');
    expect(blockPictureStyle()).toBe('blockloom');
  });

  it('draws only whole block faces with Blockloom', () => {
    for (const id of BLOCKLOOM_RECIPE_IDS) {
      const info = ART_RECIPE_INFO.find((entry) => entry.id === id);
      expect(info?.kind, id).toBe('block');
      expect([info?.width, info?.height, info?.frames], id).toEqual([16, 16, 1]);
    }
  });

  it('changes the Blockloom recipes and nothing else', () => {
    for (const info of ART_RECIPE_INFO) {
      const look = { recipe: info.id, colour, seed: 3 };
      const blockloom = sha256(artLookPng({ ...look, style: 'blockloom' }));
      const classic = sha256(artLookPng({ ...look, style: 'classic' }));
      if (blockloomDraws(info.id)) expect(blockloom, info.id).not.toBe(classic);
      else expect(blockloom, info.id).toBe(classic);
    }
  });

  it('follows the library style when a look names none', () => {
    const look = { recipe: 'cobblestone' as ArtRecipeId, colour, seed: 2 };
    const blockloom = sha256(artLookPng({ ...look, style: 'blockloom' }));
    const classic = sha256(artLookPng({ ...look, style: 'classic' }));
    expect(sha256(artLookPng(look))).toBe(blockloom);
    setBlockPictureStyle('classic');
    expect(sha256(artLookPng(look))).toBe(classic);
    expect(sha256(artPng('planks', { colour, seed: 2 }))).toBe(
      sha256(artPng('planks', { colour, seed: 2, style: 'classic' })),
    );
  });

  it('follows the description and draws opaque faces', () => {
    const look = { recipe: 'stone' as ArtRecipeId, colour, seed: 1 };
    const plain = sha256(artLookPng(look));
    expect(sha256(artLookPng({ ...look, description: 'mossy and cracked' }))).not.toBe(plain);
    expect(
      sha256(artLookPng({ ...look, description: 'mossy and cracked', style: 'classic' })),
    ).toBe(sha256(artLookPng({ ...look, style: 'classic' })));
    for (const id of BLOCKLOOM_RECIPE_IDS) {
      const data = artPixels({ recipe: id, colour, seed: 1 }).data;
      // Leaves too since B945: `leaves_cutout` cut one stray shape out of the face.
      for (let i = 3; i < data.length; i += 4) expect(data[i], id).toBe(255);
    }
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
    const classic = Buffer.from(artLookPng({ recipe: 'stone', colour, style: 'classic' }));
    expect(classic.includes('tEXt')).toBe(false);
  });
});
