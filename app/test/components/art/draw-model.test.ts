/**
 * The Draw dialog's model (B495, ADR 0092 D9, D10, D11; Blockloom only since ADR 0141 D5,
 * B963): the Blockloom recipes that fit a 16 by 16 block face, the guess from the field's name,
 * the field's finish, since core 1.17.0 (B950) the items, icons, particles and named worn layers, eight seeds a page and New looks, the look's changes, the drawing itself
 * (the library's bytes), and the field a texture path asks for; since B947 (ADR 0140 D2, D3,
 * D6, D8) the eight variants of a plain page and a style page, likes and More like these, Match
 * my picture's palette, the pick a like records and Draw again from a picture's note.
 */
import {
  ART_RECIPE_INFO,
  type ArtRecipeInfo,
  artLookPng,
  artVariantPng,
  BLOCKLOOM_RECIPE_IDS,
  blockloomDraws,
  blockloomDrawsFace,
  minecraftArt,
  readArtNote,
} from '@msm/plugin-library';
import { describe, expect, it } from 'vitest';
import { drawFieldForTexture } from '../../../src/renderer/src/components/art/DrawButton';
import {
  againFromNote,
  type DrawOption,
  describes,
  drawOptions,
  drawPicture,
  drawReducer,
  drawVariant,
  finishLabel,
  guessRecipe,
  hexToRgb,
  initialDrawState,
  isLiked,
  likedStyle,
  pageSeeds,
  pageVariants,
  rgbToHex,
  roleLabel,
  selectedSeed,
  THEME_SWATCHES,
  VARIATIONS_PER_PAGE,
  variantPick,
} from '../../../src/renderer/src/components/art/draw-model';
import {
  BLOCKLOOM_CANT_DRAW,
  cantDrawWords,
  drawable,
} from '../../../src/renderer/src/components/art/drawable';

const RUBY = [196, 28, 52] as const;

describe('which pictures fit a field', () => {
  it('offers only the recipes Blockloom draws, on a 16 by 16 block face', () => {
    const blocks = drawOptions({ kinds: ['block'], width: 16, height: 16 });
    expect(blocks.map((option) => option.id).sort()).toEqual(
      ART_RECIPE_INFO.filter((info) => info.kind === 'block' && blockloomDraws(info.id))
        .map((info) => info.id)
        .sort(),
    );
    // Every block slot but the lucky block (B950).
    expect(blocks.length).toBe(37);
    expect(BLOCKLOOM_RECIPE_IDS).toHaveLength(100);
    for (const option of blocks) {
      const info = ART_RECIPE_INFO.find((entry) => entry.id === option.id) as ArtRecipeInfo;
      expect(info.kind).toBe('block');
      expect([info.width, info.height]).toEqual([16, 16]);
    }
    expect(drawOptions({ kinds: ['block', 'item'], width: 16, height: 16 })).toEqual(blocks);
  });

  it('offers items, icons, particles and a named worn layer at their sizes (B950)', () => {
    const items = drawOptions({
      kinds: ['item', 'block'],
      width: 16,
      height: 16,
      name: 'ruby_sword',
    });
    expect(items[0]?.id).toBe('sword');
    expect(items).toHaveLength(45);
    expect(drawOptions({ kinds: ['icon'], width: 18, height: 18 }).map((o) => o.id)).toEqual([
      'effect_icon',
    ]);
    expect(
      drawOptions({ kinds: ['particle'], width: 8, height: 8, name: 'particle_puff' }).map(
        (o) => o.id,
      ),
    ).toEqual(['particle_puff', 'particle_spark', 'particle_orb', 'particle_leaf']);
    expect(
      drawOptions({ kinds: ['entity'], width: 64, height: 64, name: 'villager_robe' }).map(
        (o) => o.id,
      ),
    ).toEqual(['villager_robe']);
    // A particle is drawn as its four frames, one PNG each.
    const [spark] = drawOptions({ kinds: ['particle'], width: 8, height: 8 });
    if (spark === undefined) throw new Error('No particle.');
    const frames = drawPicture(spark, initialDrawState([spark], RUBY), 0);
    expect([frames.width, frames.height, frames.pngs.length, frames.rgba.length]).toEqual([
      8, 8, 4, 4,
    ]);
  });

  it('offers nothing on a mob skin, an unnamed worn layer, or another size', () => {
    for (const field of [
      { kinds: ['entity'], width: 64, height: 32 },
      { kinds: ['entity'], width: 64, height: 64 },
      { kinds: ['entity'], width: 64, height: 64, name: 'textures/entity/golem.png' },
      { kinds: ['icon'], width: 16, height: 16 },
      { kinds: ['block'], width: 32, height: 32 },
      { kinds: ['block'], width: 5, height: 7 },
    ] as const) {
      const plain = { ...field, kinds: [...field.kinds] };
      expect(drawOptions(plain)).toEqual([]);
      expect(drawable(plain)).toBe(false);
    }
    expect(drawable({ kinds: ['block'], width: 16, height: 16 })).toBe(true);
  });

  it('follows the field finish: no rough storage block', () => {
    const storage = drawOptions({ kinds: ['block'], width: 16, height: 16, name: 'ruby_block' });
    expect(storage[0]?.id).toBe('block');
    expect(storage[0]?.finishes).toEqual(['gem', 'metal']);
    const metal = drawOptions({
      kinds: ['block'],
      width: 16,
      height: 16,
      name: 'ruby_block',
      finish: 'metal',
    });
    expect(metal[0]?.finishes).toEqual(['metal', 'gem']);
    const rough = { kinds: ['block'], width: 16, height: 16, name: 'ruby_block', finish: 'rough' };
    expect(drawable({ ...rough, kinds: ['block'] })).toBe(false);
    // Another field in a rough finish keeps its recipes, but never the storage block.
    const bricks = drawOptions({ ...rough, kinds: ['block'], name: 'ruby_bricks' });
    expect(bricks[0]?.id).toBe('bricks');
    expect(bricks.map((option) => option.id)).not.toContain('block');
  });

  it('says what it cannot draw in one sentence with the routes left', () => {
    expect(cantDrawWords([])).toBe(BLOCKLOOM_CANT_DRAW);
    expect(BLOCKLOOM_CANT_DRAW).toBe("Blockloom can't draw this yet.");
    expect(cantDrawWords(['Make it with AI'])).toBe(
      "Blockloom can't draw this yet. Use Make it with AI instead.",
    );
    expect(
      cantDrawWords(['New picture', 'Start from a Minecraft texture…', 'Make it with AI']),
    ).toBe(
      "Blockloom can't draw this yet. Use New picture, Start from a Minecraft texture… or Make it with AI instead.",
    );
  });
});

describe('the guess from the field name', () => {
  const blocks = drawOptions({ kinds: ['block'], width: 16, height: 16 });
  it('reads recipe ids and aliases as whole words, the longest first', () => {
    expect(guessRecipe('ruby_ore', blocks)).toBe('ore');
    expect(guessRecipe('deepslate_ruby_ore', blocks)).toBe('deepslate_ore');
    expect(guessRecipe('oak_planks', blocks)).toBe('planks');
    expect(guessRecipe('planks', blocks)).toBe('planks');
    expect(guessRecipe('oak_log', blocks)).toBe('bark');
    expect(guessRecipe('oak_log_top', blocks)).toBe('log_top');
    expect(guessRecipe('rubyBricks', blocks)).toBe('bricks');
    expect(guessRecipe('ruby_block', blocks)).toBe('block');
    expect(guessRecipe('Ruby Sword', blocks)).toBeUndefined();
    expect(guessRecipe('demo:textures/block/ruby_ore.png', blocks)).toBe('ore');
    expect(guessRecipe('demo:block/thing_all', blocks)).toBeUndefined();
    expect(guessRecipe('', blocks)).toBeUndefined();
  });

  it('puts the guess first in the field options', () => {
    expect(drawOptions({ kinds: ['block'], width: 16, height: 16, name: 'ruby_ore' })[0]?.id).toBe(
      'ore',
    );
    // A guess the field cannot draw is ignored.
    expect(
      drawOptions({ kinds: ['block'], width: 16, height: 16, name: 'ruby_sword' })[0]?.id,
    ).toBe(blocks[0]?.id);
  });
});

describe('looks, variations and New looks', () => {
  const options = drawOptions({ kinds: ['block'], width: 16, height: 16, name: 'bricks' });

  it('starts on the guess in the thing colour or the first theme colour', () => {
    const state = initialDrawState(options);
    expect(state.option).toBe('bricks');
    expect(rgbToHex(state.colour)).toBe(THEME_SWATCHES[0]?.hex);
    expect(initialDrawState(options, [1, 2, 3]).colour).toEqual([1, 2, 3]);
    expect(THEME_SWATCHES).toHaveLength(10);
    expect(THEME_SWATCHES.map((swatch) => swatch.word)).toContain('Frost');
  });

  it('shows eight seeds a page; New looks moves on by eight and picks the first', () => {
    expect(VARIATIONS_PER_PAGE).toBe(8);
    expect(pageSeeds(0)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(pageSeeds(1)).toEqual([8, 9, 10, 11, 12, 13, 14, 15]);
    let state = initialDrawState(options);
    state = drawReducer(state, { type: 'select', index: 3 });
    expect(selectedSeed(state)).toBe(3);
    state = drawReducer(state, { type: 'new-looks' });
    expect(selectedSeed(state)).toBe(8);
    state = drawReducer(state, { type: 'select', index: 9 });
    expect(state.selected).toBe(7);
  });

  it('forgets the finish and second colour when the recipe changes', () => {
    let state = initialDrawState(options);
    state = drawReducer(state, { type: 'finish', finish: 'metal' });
    state = drawReducer(state, { type: 'accent', accent: [1, 2, 3] });
    state = drawReducer(state, { type: 'option', option: 'stone' });
    expect(state.finish).toBeUndefined();
    expect(state.accent).toBeUndefined();
  });

  it('draws the library bytes for the look and seed, the same each time', () => {
    const bricks = options.find((option) => option.id === 'bricks');
    if (bricks === undefined) throw new Error('No bricks.');
    const state = { ...initialDrawState(options, RUBY), detail: 'rough' as const };
    const picture = drawPicture(bricks, state, 4);
    expect(picture.pngs).toHaveLength(1);
    expect(picture.pngs[0]).toEqual(
      artLookPng({ recipe: 'bricks', colour: RUBY, detail: 'rough', seed: 4 }),
    );
    expect(picture.rgba[0]).toHaveLength(16 * 16 * 4);
    expect(drawPicture(bricks, state, 4).pngs[0]).toEqual(picture.pngs[0]);
    expect(drawPicture(bricks, state, 5).pngs[0]).not.toEqual(picture.pngs[0]);
  });

  it('draws the storage block in its first Blockloom finish, and describes every face', () => {
    const [storage] = drawOptions({ kinds: ['block'], width: 16, height: 16, name: 'ruby_block' });
    if (storage === undefined) throw new Error('No storage block.');
    const picture = drawPicture(storage, initialDrawState([storage], RUBY), 1);
    expect(picture.pngs[0]).toEqual(
      artLookPng({ recipe: 'block', colour: RUBY, detail: 'normal', seed: 1, finish: 'gem' }),
    );
    for (const option of drawOptions({ kinds: ['block'], width: 16, height: 16 })) {
      // The plant sprites among the block slots take no words (B950).
      expect(describes(option), option.id).toBe(blockloomDrawsFace(option.id));
    }
    expect(describes(storage, 'rough')).toBe(false);
    expect(describes(undefined)).toBe(false);
  });

  it('names finishes and colours in words', () => {
    expect(finishLabel('metal')).toBe('Metal');
    expect(finishLabel('deep_slate')).toBe('Deep slate');
    expect(hexToRgb('#c41c34')).toEqual([196, 28, 52]);
    expect(hexToRgb('nope')).toBeNull();
  });
});

const { addPick, emptyArtStyle, paletteFromPicture } = minecraftArt;

/** The distinct opaque colours of RGBA pixels. */
function coloursOf(rgba: Uint8Array): Set<string> {
  const colours = new Set<string>();
  for (let i = 0; i < rgba.length; i += 4) {
    if ((rgba[i + 3] ?? 0) > 0) colours.add(`${rgba[i]},${rgba[i + 1]},${rgba[i + 2]}`);
  }
  return colours;
}

describe('eight variants, picks and Match my picture (ADR 0140 D2, D3, D6)', () => {
  const options = drawOptions({ kinds: ['block'], width: 16, height: 16, name: 'bricks' });
  const bricks = options.find((option) => option.id === 'bricks') as DrawOption;

  it('draws a plain page as before: the first six are the six-a-page pictures, then two more', () => {
    const state = initialDrawState(options, RUBY);
    const variants = pageVariants(bricks, state);
    expect(variants.map((variant) => variant.seed)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    for (const variant of variants) {
      expect(variant.role).toBeUndefined();
      expect(drawVariant(bricks, state, variant).pngs[0]).toEqual(
        artLookPng({ recipe: 'bricks', colour: RUBY, detail: 'normal', seed: variant.seed }),
      );
    }
    // A like records the look's own knobs at the variant's seed, and no palette of its own.
    const pick = variantPick(bricks, variants[2] as (typeof variants)[number]);
    expect(pick.recipe).toBe('bricks');
    expect(pick.knobs.seed).toBe(2);
    expect(pick.palette).toBeUndefined();
  });

  it('draws a style page with drawVariants: one as described, four near and three different', () => {
    let style = emptyArtStyle();
    for (let seed = 0; seed < 5; seed += 1) {
      style = addPick(style, {
        recipe: 'bricks',
        knobs: { ...minecraftArt.lookKnobs({ recipe: 'bricks', colour: RUBY }), seed, grain: 90 },
      });
    }
    const state = { ...initialDrawState(options, RUBY), basis: { kind: 'style' as const, style } };
    const variants = pageVariants(bricks, state);
    expect(variants.map((variant) => variant.role)).toEqual([
      'described',
      'near',
      'near',
      'near',
      'near',
      'different',
      'different',
      'different',
    ]);
    expect(variants.map((variant) => variant.seed)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    // The same look, page and style give the same eight pictures.
    const again = pageVariants(bricks, state);
    expect(again).toEqual(variants);
    const first = drawVariant(bricks, state, variants[1] as (typeof variants)[number]);
    expect(first.pngs[0]).toEqual(
      artVariantPng({
        recipe: 'bricks',
        colour: RUBY,
        detail: 'normal',
        seed: 1,
        knobs: variants[1]?.knobs,
      }),
    );
    expect(readArtNote(first.pngs[0] as Uint8Array)).toMatchObject({
      engine: 'blockloom',
      knobs: variants[1]?.knobs,
    });
    expect(roleLabel('near', false)).toBe('Near my style');
    expect(roleLabel('near', true)).toBe('Near what you liked');
    expect(roleLabel('different', true)).toBe('Something different');
  });

  it('toggles likes, and More like these draws the next page around them only', () => {
    let state = initialDrawState(options, RUBY);
    const variants = pageVariants(bricks, state);
    const liked = variantPick(bricks, variants[3] as (typeof variants)[number]);
    expect(drawReducer(state, { type: 'more-like-these' })).toBe(state);
    state = drawReducer(state, { type: 'like', pick: liked });
    expect(isLiked(state, liked)).toBe(true);
    state = drawReducer(state, { type: 'like', pick: liked });
    expect(isLiked(state, liked)).toBe(false);
    state = drawReducer(state, { type: 'like', pick: liked });
    state = drawReducer(state, { type: 'select', index: 4 });
    state = drawReducer(state, { type: 'more-like-these' });
    expect(state.page).toBe(1);
    expect(state.selected).toBe(0);
    expect(state.basis).toEqual({ kind: 'style', style: likedStyle([liked]), more: true });
    const next = pageVariants(bricks, state);
    expect(next.map((variant) => variant.seed)).toEqual([8, 9, 10, 11, 12, 13, 14, 15]);
    expect(next[0]?.role).toBe('described');
    // New looks goes back to a plain page unless given My style's snapshot.
    expect(drawReducer(state, { type: 'new-looks' }).basis).toEqual({ kind: 'plain' });
  });

  it('matches a two-colour picture: every variant is drawn in its two colours', () => {
    const picture = new Uint8Array(4 * 4 * 4);
    for (let i = 0; i < 16; i += 1) {
      picture.set(i % 2 === 0 ? [20, 40, 160, 255] : [240, 220, 60, 255], i * 4);
    }
    const palette = paletteFromPicture(picture, 4, 4);
    expect(palette).toEqual(['#1428a0', '#f0dc3c']);
    let state = initialDrawState(options, RUBY);
    state = drawReducer(state, { type: 'palette', palette });
    for (const variant of pageVariants(bricks, state)) {
      expect(variant.palette).toEqual(palette);
      const drawn = drawVariant(bricks, state, variant);
      expect([...coloursOf(drawn.rgba[0] as Uint8Array)].sort()).toEqual(
        ['20,40,160', '240,220,60'].sort(),
      );
      expect(variantPick(bricks, variant).palette).toEqual(palette);
    }
    // On a style page too.
    const styled = { ...state, basis: { kind: 'style' as const, style: emptyArtStyle() } };
    for (const variant of pageVariants(bricks, styled)) {
      expect(coloursOf(drawVariant(bricks, styled, variant).rgba[0] as Uint8Array).size).toBe(2);
    }
    expect(drawReducer(state, { type: 'palette', palette: undefined }).palette).toBeUndefined();
    expect(drawReducer(state, { type: 'palette', palette: [] }).palette).toBeUndefined();
  });

  it('starts Draw again from a picture note: knobs, seed and palette', () => {
    const knobs = { ...minecraftArt.lookKnobs({ recipe: 'bricks', colour: RUBY }), seed: 5 };
    const png = artVariantPng({
      recipe: 'bricks',
      colour: RUBY,
      seed: 5,
      knobs,
      palette: ['#202020', '#c0c0c0'],
    });
    const again = againFromNote(readArtNote(png), options);
    expect(again?.seed).toBe(5);
    expect(again?.knobs).toEqual(readArtNote(png)?.engine === 'blockloom' ? knobs : undefined);
    expect(again?.palette).toEqual(['#202020', '#c0c0c0']);
    const state = initialDrawState(options, undefined, again);
    expect(state.again?.seed).toBe(5);
    expect(state.palette).toEqual(['#202020', '#c0c0c0']);
    // The colour comes back in its hue (the note keeps no exact colour).
    const [r, g, b] = state.colour;
    expect(r).toBeGreaterThan(g);
    expect(r).toBeGreaterThan(b);
    // In the same colour, the described variant on a style page is the picture again.
    const styled = {
      ...state,
      colour: RUBY,
      basis: { kind: 'style' as const, style: emptyArtStyle() },
    };
    const [described] = pageVariants(bricks, styled);
    expect(described?.seed).toBe(5);
    expect(drawVariant(bricks, styled, described as NonNullable<typeof described>).pngs[0]).toEqual(
      png,
    );
    // A picture without a note starts as a new drawing.
    expect(againFromNote(undefined, options)).toBeUndefined();
  });

  it('reads an msm-art note of the earlier drawer in plain words', () => {
    const classic = { engine: 'classic' as const, note: { recipe: 'bricks', seed: 3 } };
    const again = againFromNote(classic, options);
    expect(again?.option).toBe('bricks');
    expect(again?.words).toBe(
      "Drawn by MSM's earlier drawer: Bricks. Blockloom draws it again here.",
    );
    const lucky = againFromNote({ engine: 'classic', note: { recipe: 'lucky_block' } }, options);
    expect(lucky?.option).toBeUndefined();
    expect(lucky?.words).toBe(`Drawn by MSM's earlier drawer: lucky block. ${BLOCKLOOM_CANT_DRAW}`);
  });
});

describe('the field of a texture path', () => {
  it('reads the picture kind from the folder', () => {
    expect(drawFieldForTexture('demo:textures/block/ruby_ore.png', 16, 16).kinds[0]).toBe('block');
    expect(drawFieldForTexture('demo:textures/item/ruby.png', 16, 16).kinds[0]).toBe('item');
    expect(drawFieldForTexture('textures/particle/spark_0.png', 8, 8).kinds).toEqual(['particle']);
    expect(drawFieldForTexture('textures/mob_effect/rush.png', 18, 18).kinds).toEqual(['icon']);
    expect(drawFieldForTexture('textures/entity/golem.png', 64, 64).kinds).toEqual(['entity']);
    expect(drawable(drawFieldForTexture('demo:textures/block/ruby_ore.png', 16, 16))).toBe(true);
    expect(drawable(drawFieldForTexture('demo:textures/item/ruby.png', 16, 16))).toBe(true);
    expect(drawable(drawFieldForTexture('textures/particle/spark_0.png', 8, 8))).toBe(true);
    expect(drawable(drawFieldForTexture('textures/mob_effect/rush.png', 18, 18))).toBe(true);
    expect(drawable(drawFieldForTexture('textures/entity/golem.png', 64, 64))).toBe(false);
  });
});
