/**
 * The Draw dialog's model (B495, ADR 0092 D9, D10, D11; Blockloom only since ADR 0141 D5,
 * B963): the Blockloom recipes that fit a 16 by 16 block face, the guess from the field's name,
 * the field's finish, six seeds a page and New looks, the look's changes, the drawing itself
 * (the library's bytes), and the field a texture path asks for.
 */
import {
  ART_RECIPE_INFO,
  type ArtRecipeInfo,
  artLookPng,
  BLOCKLOOM_RECIPE_IDS,
  blockloomDraws,
} from '@msm/plugin-library';
import { describe, expect, it } from 'vitest';
import { drawFieldForTexture } from '../../../src/renderer/src/components/art/DrawButton';
import {
  describes,
  drawOptions,
  drawPicture,
  drawReducer,
  finishLabel,
  guessRecipe,
  hexToRgb,
  initialDrawState,
  pageSeeds,
  rgbToHex,
  selectedSeed,
  THEME_SWATCHES,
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
      ART_RECIPE_INFO.filter((info) => blockloomDraws(info.id))
        .map((info) => info.id)
        .sort(),
    );
    expect(blocks.length).toBe(BLOCKLOOM_RECIPE_IDS.length);
    for (const option of blocks) {
      const info = ART_RECIPE_INFO.find((entry) => entry.id === option.id) as ArtRecipeInfo;
      expect(info.kind).toBe('block');
      expect([info.width, info.height]).toEqual([16, 16]);
    }
    expect(drawOptions({ kinds: ['block', 'item'], width: 16, height: 16 })).toEqual(blocks);
  });

  it('offers nothing on an item, worn, skin, icon or particle field, or another size', () => {
    for (const field of [
      { kinds: ['item', 'block'], width: 16, height: 16, name: 'ruby_sword' },
      { kinds: ['entity'], width: 64, height: 32 },
      { kinds: ['entity'], width: 64, height: 64 },
      { kinds: ['icon'], width: 18, height: 18 },
      { kinds: ['particle'], width: 8, height: 8 },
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

  it('shows six seeds a page; New looks moves on by six and picks the first', () => {
    expect(pageSeeds(0)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(pageSeeds(1)).toEqual([6, 7, 8, 9, 10, 11]);
    let state = initialDrawState(options);
    state = drawReducer(state, { type: 'select', index: 3 });
    expect(selectedSeed(state)).toBe(3);
    state = drawReducer(state, { type: 'new-looks' });
    expect(selectedSeed(state)).toBe(6);
    state = drawReducer(state, { type: 'select', index: 9 });
    expect(state.selected).toBe(5);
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

  it('draws the storage block in its first Blockloom finish, and describes every option', () => {
    const [storage] = drawOptions({ kinds: ['block'], width: 16, height: 16, name: 'ruby_block' });
    if (storage === undefined) throw new Error('No storage block.');
    const picture = drawPicture(storage, initialDrawState([storage], RUBY), 1);
    expect(picture.pngs[0]).toEqual(
      artLookPng({ recipe: 'block', colour: RUBY, detail: 'normal', seed: 1, finish: 'gem' }),
    );
    for (const option of drawOptions({ kinds: ['block'], width: 16, height: 16 })) {
      expect(describes(option)).toBe(true);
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

describe('the field of a texture path', () => {
  it('reads the picture kind from the folder', () => {
    expect(drawFieldForTexture('demo:textures/block/ruby_ore.png', 16, 16).kinds[0]).toBe('block');
    expect(drawFieldForTexture('demo:textures/item/ruby.png', 16, 16).kinds[0]).toBe('item');
    expect(drawFieldForTexture('textures/particle/spark_0.png', 8, 8).kinds).toEqual(['particle']);
    expect(drawFieldForTexture('textures/mob_effect/rush.png', 18, 18).kinds).toEqual(['icon']);
    expect(drawFieldForTexture('textures/entity/golem.png', 64, 64).kinds).toEqual(['entity']);
    expect(drawable(drawFieldForTexture('demo:textures/block/ruby_ore.png', 16, 16))).toBe(true);
    expect(drawable(drawFieldForTexture('demo:textures/item/ruby.png', 16, 16))).toBe(false);
    expect(drawable(drawFieldForTexture('textures/entity/golem.png', 64, 64))).toBe(false);
  });
});
