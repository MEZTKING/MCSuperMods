/**
 * Tests for the picture notes (ADR 0140 D7): a Blockloom picture drawn with knobs or a palette
 * records them in its `blockloom` note and is drawn again byte for byte from that note alone;
 * a look without either draws the same bytes as before; older notes are still read; a Classic
 * `msm-art` note is read for reporting only (no new Classic note is written: the user,
 * 2026-12-06; ADR 0141 removed the Classic drawer, and a `classic` style draws as Blockloom). Every picture here is made in code; no Minecraft texture is read.
 */
import { generate } from '@blockloom/core';
import { afterEach, describe, expect, it } from 'vitest';
import {
  type ArtRecipeId,
  artLookPng,
  artVariantPng,
  BLOCKLOOM_RECIPE_IDS,
  blockloomDrawing,
  blockloomOptions,
  blockloomPictureNote,
  encodePng,
  minecraftArt,
  pngTextEntries,
  type Rgb,
  readArtNote,
  redrawArtNote,
  setBlockPictureStyle,
} from '../src/index';

type BlockloomKnobs = minecraftArt.BlockloomKnobs;

const RUBY: Rgb = [196, 28, 52];
const MOSS: Rgb = [88, 133, 65];
const PALETTE = ['#1b1f3a', '#3c2f6b', '#7a4fa0', '#c77dba', '#f2c6de'];
const KNOBS: BlockloomKnobs = {
  engine: 'blockloom',
  seed: 41,
  finish: 'rugged',
  grain: 72,
  contrast: 38,
  hue: -25,
  modifiers: ['cracked', 'mossy'],
};

const same = (a: Uint8Array, b: Uint8Array): boolean =>
  a.length === b.length && a.every((byte, i) => byte === b[i]);

afterEach(() => setBlockPictureStyle('blockloom'));

describe('looks without knobs or palette (ADR 0140 D7)', () => {
  it('draw and note every recipe exactly as before', () => {
    const recipes: ArtRecipeId[] = [...BLOCKLOOM_RECIPE_IDS, 'sword', 'crop_stage2', 'portal'];
    for (const recipe of recipes) {
      for (const style of ['blockloom', 'classic'] as const) {
        const look = { recipe, colour: RUBY, seed: 3, style };
        expect(same(artVariantPng(look), artLookPng(look)), `${recipe} ${style}`).toBe(true);
        // Classic knobs (an older file's) and an empty palette change nothing.
        const classicKnobs = {
          engine: 'classic',
          seed: 9,
          detail: 'rough',
          hueShift: 15,
        } as unknown as BlockloomKnobs;
        expect(
          same(artVariantPng({ ...look, knobs: classicKnobs, palette: [] }), artLookPng(look)),
          `${recipe} ${style} with Classic knobs`,
        ).toBe(true);
      }
    }
  });

  it('keep a plain look note without knobs or palette', () => {
    const note = readArtNote(artLookPng({ recipe: 'stone', colour: RUBY, seed: 2 }));
    expect(note?.engine).toBe('blockloom');
    if (note?.engine !== 'blockloom') return;
    expect(note.knobs).toBeUndefined();
    expect(note.palette).toBeUndefined();
    expect(note.note).toMatchObject({ materialId: 'stone', seed: 3, face: 'side' });
  });

  it('draw a look of the deprecated classic style as Blockloom, with its note (ADR 0141)', () => {
    const look = { recipe: 'stone', colour: RUBY, palette: PALETTE } as const;
    const png = artVariantPng({ ...look, style: 'classic' });
    expect(same(png, artVariantPng(look))).toBe(true);
    expect(Object.keys(pngTextEntries(png))).toEqual(['blockloom']);
    expect(readArtNote(png)?.engine).toBe('blockloom');
  });
});

describe('knobs reach Blockloom (ADR 0140 D2)', () => {
  it('passes the knobs where the core reads them first, the seed included', () => {
    const options = blockloomOptions({ recipe: 'deepslate_ore', colour: RUBY, knobs: KNOBS });
    expect(options?.seed).toBe(42);
    expect(options?.recipe).toMatchObject({
      materialId: 'deepslate',
      accent: '#c41c34',
      finish: 'rugged',
      grain: 72,
      contrast: 38,
      hue: -25,
      modifiers: ['cracked', 'mossy'],
    });
    const words = blockloomOptions({
      recipe: 'stone',
      colour: RUBY,
      description: 'mossy cobblestone',
      knobs: { ...KNOBS, accent: '#22aa66' },
    });
    expect(words).toMatchObject({ prompt: 'mossy cobblestone', grain: 72, accent: '#22aa66' });
  });

  it('draws what B942 drew by merging the knobs by hand', () => {
    for (const recipe of BLOCKLOOM_RECIPE_IDS) {
      const look = { recipe, colour: MOSS };
      const options = blockloomOptions({ ...look, seed: KNOBS.seed });
      const recipeOption = options?.recipe;
      // A grass side keeps the hue that turns its fringe to the look's colour (B945).
      const ownHue =
        typeof recipeOption === 'object' && 'hue' in recipeOption ? recipeOption.hue : undefined;
      const fields = {
        finish: KNOBS.finish,
        grain: KNOBS.grain,
        contrast: KNOBS.contrast,
        hue: ownHue ?? KNOBS.hue,
        modifiers: [...KNOBS.modifiers],
      };
      const byHand = generate(
        typeof recipeOption === 'object'
          ? { ...options, recipe: { ...recipeOption, ...fields } }
          : { ...options, ...fields },
      ).rgba;
      const drawn = blockloomDrawing({ ...look, knobs: KNOBS });
      expect(same(drawn?.data ?? new Uint8Array(), new Uint8Array(byHand.buffer)), recipe).toBe(
        true,
      );
    }
  });

  it('ignores Classic knobs', () => {
    const look = { recipe: 'stone', colour: RUBY, seed: 4 };
    expect(
      blockloomOptions({
        ...look,
        knobs: {
          engine: 'classic',
          seed: 9,
          detail: 'rough',
          hueShift: 10,
        } as unknown as BlockloomKnobs,
      }),
    ).toEqual(blockloomOptions(look));
  });
});

describe('the palette (ADR 0140 D6)', () => {
  it('maps the drawing onto the palette with its alpha kept', () => {
    const plain = blockloomDrawing({ recipe: 'leaves', colour: MOSS, seed: 5 });
    const mapped = blockloomDrawing({ recipe: 'leaves', colour: MOSS, seed: 5, palette: PALETTE });
    if (plain === undefined || mapped === undefined) throw new Error('not drawn');
    const allowed = new Set(PALETTE);
    for (let i = 0; i < plain.data.length; i += 4) {
      expect(mapped.data[i + 3]).toBe(plain.data[i + 3]);
      if ((mapped.data[i + 3] ?? 0) === 0) continue;
      const hex = `#${[...mapped.data.subarray(i, i + 3)]
        .map((v) => v.toString(16).padStart(2, '0'))
        .join('')}`;
      expect(allowed.has(hex)).toBe(true);
    }
    expect(mapped.palette).toEqual(PALETTE);
  });
});

describe('the blockloom note gains knobs and palette (ADR 0140 D7)', () => {
  it('adds only the knobs and palette to the fields of the older note', () => {
    const drawn = blockloomDrawing({
      recipe: 'cobblestone',
      colour: RUBY,
      knobs: KNOBS,
      palette: PALETTE,
    });
    if (drawn === undefined) throw new Error('not drawn');
    const old = JSON.parse(blockloomPictureNote(drawn.recipe)) as Record<string, unknown>;
    const note = JSON.parse(
      pngTextEntries(
        artVariantPng({ recipe: 'cobblestone', colour: RUBY, knobs: KNOBS, palette: PALETTE }),
      ).blockloom ?? '',
    ) as Record<string, unknown>;
    expect(Object.keys(note)).toEqual([...Object.keys(old), 'knobs', 'palette']);
    for (const key of Object.keys(old)) expect(note[key], key).toEqual(old[key]);
    expect(note.knobs).toMatchObject({
      engine: 'blockloom',
      seed: 41,
      finish: 'rugged',
      grain: 72,
      contrast: 38,
      hue: -25,
      modifiers: ['cracked', 'mossy'],
    });
    expect(note.palette).toEqual(PALETTE);
  });

  it('is read back with its knobs and palette', () => {
    const png = artVariantPng({ recipe: 'bricks', colour: RUBY, knobs: KNOBS, palette: PALETTE });
    const note = readArtNote(png);
    expect(note?.engine).toBe('blockloom');
    if (note?.engine !== 'blockloom') return;
    expect(note.knobs).toMatchObject({ ...KNOBS, modifiers: ['cracked', 'mossy'] });
    expect(note.palette).toEqual(PALETTE);
  });
});

describe('redrawn from the note alone (ADR 0140 D7)', () => {
  const looks = (recipe: ArtRecipeId) => [
    { recipe, colour: RUBY, knobs: KNOBS, palette: PALETTE },
    { recipe, colour: MOSS, knobs: { ...KNOBS, finish: 'smooth' as const, accent: '#33ccee' } },
    { recipe, colour: RUBY, seed: 8, palette: PALETTE },
    { recipe, colour: [128, 128, 128] as Rgb, description: 'frosted', knobs: KNOBS },
    { recipe, colour: RUBY, description: 'gilded sandstone', knobs: KNOBS, palette: PALETTE },
  ];

  it('gives the same bytes for every Blockloom recipe with knobs or a palette', () => {
    for (const recipe of BLOCKLOOM_RECIPE_IDS) {
      for (const look of looks(recipe)) {
        const png = artVariantPng(look);
        const note = readArtNote(png);
        expect(note?.engine, recipe).toBe('blockloom');
        if (note === undefined) continue;
        const again = redrawArtNote(note);
        expect(again !== undefined && same(again, png), `${recipe} ${JSON.stringify(look)}`).toBe(
          true,
        );
      }
    }
  });

  it('gives the same bytes for the eight variants of a page', () => {
    const style = minecraftArt.emptyArtStyle();
    for (const recipe of BLOCKLOOM_RECIPE_IDS) {
      for (const variant of minecraftArt.drawVariants({ recipe, colour: RUBY }, style, 1)) {
        const png = artVariantPng({
          recipe,
          colour: RUBY,
          knobs: variant.knobs,
          palette: variant.palette,
        });
        const note = readArtNote(png);
        if (note === undefined) throw new Error(`${recipe}: no note`);
        const again = redrawArtNote(note);
        expect(again !== undefined && same(again, png), recipe).toBe(true);
      }
    }
  });

  it('redraws an older note of a plain look', () => {
    for (const recipe of ['stone', 'cobblestone', 'grass_top', 'leaves'] as ArtRecipeId[]) {
      const png = artLookPng({ recipe, colour: RUBY, seed: 6, description: 'mossy' });
      // The grass top draws with a contrast of its own, so its note records the knobs (B945).
      expect('knobs' in JSON.parse(pngTextEntries(png).blockloom ?? '{}'), recipe).toBe(
        recipe === 'grass_top',
      );
      const note = readArtNote(png);
      if (note === undefined) throw new Error(`${recipe}: no note`);
      const again = redrawArtNote(note);
      expect(again !== undefined && same(again, png), recipe).toBe(true);
    }
  });
});

describe('reading notes', () => {
  it('reads an older Classic msm-art note for reporting, and never redraws it', () => {
    const png = encodePng(new Uint8Array(16 * 16 * 4), 16, 16, {
      'msm-art': JSON.stringify({
        recipe: 'stone',
        colour: '#c41c34',
        seed: 3,
        detail: 'rough',
        hueShift: 14,
        palette: PALETTE,
        future: true,
      }),
    });
    const note = readArtNote(png);
    expect(note).toEqual({
      engine: 'classic',
      note: {
        recipe: 'stone',
        colour: '#c41c34',
        seed: 3,
        detail: 'rough',
        hueShift: 14,
        palette: PALETTE,
      },
    });
    if (note !== undefined) expect(redrawArtNote(note)).toBeUndefined();
  });

  it('prefers the blockloom note and refuses what is not a note', () => {
    const both = encodePng(new Uint8Array(16 * 16 * 4), 16, 16, {
      blockloom: blockloomPictureNote(generate({ prompt: 'stone', seed: 2 }).recipe),
      'msm-art': JSON.stringify({ recipe: 'stone' }),
    });
    expect(readArtNote(both)?.engine).toBe('blockloom');
    expect(readArtNote(new Uint8Array([1, 2, 3]))).toBeUndefined();
    const broken = encodePng(new Uint8Array(4), 1, 1, { blockloom: '{not json', 'msm-art': '[]' });
    expect(readArtNote(broken)).toBeUndefined();
  });
});
