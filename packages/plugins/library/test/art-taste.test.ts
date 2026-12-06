/**
 * Tests for My style and Match my picture (ADR 0140 D2 to D6, brief B942): the eight variants
 * are a pure function of the look, the page and the style, spread around the look's own knobs
 * with an empty style, lean towards ten picks of one finish while the different ones do not,
 * and never sit closer than the set knob distance (B940's picture checks are not merged yet, so
 * the distance is measured on the knobs); the style file is read, refused in plain sentences and
 * written back byte for byte, keeping a newer minor version's unknown fields; Match my picture
 * keeps alpha exactly and maps the darkest shade to the darkest colour; eight variants draw
 * through Blockloom within ADR 0140 D13's 40 ms. Every picture here is made in code.
 */
import { generate, listModifiers } from '@blockloom/core';
import { describe, expect, it } from 'vitest';
import {
  BLOCKLOOM_RECIPE_IDS,
  blockloomDrawing,
  blockloomDrawsFace,
  blockloomOptions,
  minecraftArt,
  nearestOre,
  type Rgb,
} from '../src/index';

const {
  addPick,
  applyPalette,
  ART_STYLE_MINOR,
  BLOCKLOOM_FINISHES,
  BLOCKLOOM_MODIFIER_IDS,
  drawVariants,
  emptyArtStyle,
  familyOf,
  keepPalette,
  knobDistance,
  lookKnobs,
  MAX_PICKS_PER_FAMILY,
  MIN_VARIANT_DISTANCE,
  paletteFromPicture,
  parseArtStyle,
  pickCount,
  pinLook,
  removePick,
  rgbToOklab,
  serialiseArtStyle,
} = minecraftArt;

type ArtStyle = minecraftArt.ArtStyle;
type ArtKnobs = minecraftArt.ArtKnobs;
type BlockloomKnobs = minecraftArt.BlockloomKnobs;
type TasteLook = minecraftArt.TasteLook;

const GREY: Rgb = [128, 128, 128];
const RUBY: Rgb = [190, 40, 60];
const MOSS: Rgb = [80, 140, 60];

const stoneLook: TasteLook = { recipe: 'stone', colour: GREY };

const blockloom = (knobs: ArtKnobs): BlockloomKnobs => {
  expect(knobs.engine).toBe('blockloom');
  return knobs as BlockloomKnobs;
};

/** `count` picks of `recipe` with Blockloom knobs varied around one finish. */
function blockloomPicks(style: ArtStyle, recipe: string, finish: string, count: number): ArtStyle {
  let out = style;
  for (let i = 0; i < count; i += 1) {
    out = addPick(out, {
      recipe,
      knobs: {
        engine: 'blockloom',
        seed: i,
        finish: finish as BlockloomKnobs['finish'],
        grain: 30 + ((i * 7) % 20),
        contrast: 70 + ((i * 3) % 10),
        hue: (i % 3) * 4 - 4,
        modifiers: i % 2 === 0 ? ['mossy'] : [],
      },
    });
  }
  return out;
}

function minPairDistance(knobs: readonly ArtKnobs[]): number {
  let least = Number.POSITIVE_INFINITY;
  for (let i = 0; i < knobs.length; i += 1) {
    for (let j = i + 1; j < knobs.length; j += 1) {
      least = Math.min(least, knobDistance(knobs[i] as ArtKnobs, knobs[j] as ArtKnobs));
    }
  }
  return least;
}

describe('Blockloom effects written out (B954)', () => {
  it("lists the core's own modifiers, in its order", () => {
    expect(BLOCKLOOM_MODIFIER_IDS).toEqual(listModifiers().map((modifier) => modifier.id));
  });
});

describe('the eight variants (ADR 0140 D2, D5)', () => {
  it('give the same eight knob sets for the same look, page and style', () => {
    const style = blockloomPicks(emptyArtStyle(), 'cobblestone', 'rugged', 5);
    for (const look of [stoneLook, { recipe: 'planks', colour: MOSS, detail: 'rough' as const }]) {
      for (const page of [0, 1, 4]) {
        const a = drawVariants(look, style, page);
        const b = drawVariants({ ...look }, parseOk(serialiseArtStyle(style)), page);
        expect(b).toEqual(a);
      }
    }
    expect(drawVariants(stoneLook, style, 1)).not.toEqual(drawVariants(stoneLook, style, 0));
  });

  it('come in the order of D2 with the seeds of the page', () => {
    const variants = drawVariants({ ...stoneLook, seed: 5 }, emptyArtStyle(), 2);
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
    expect(variants.map((variant) => variant.knobs.seed)).toEqual(
      Array.from({ length: 8 }, (_, i) => 5 + 16 + i),
    );
    // Page 0 with the look's seed 0 holds today's first six seeds and two more.
    expect(drawVariants(stoneLook, emptyArtStyle(), 0).map((v) => v.knobs.seed)).toEqual([
      0, 1, 2, 3, 4, 5, 6, 7,
    ]);
  });

  it('show the look as described first, with its own knobs', () => {
    const look: TasteLook = { recipe: 'cobblestone', colour: RUBY, detail: 'rough', seed: 3 };
    const [described] = drawVariants(look, emptyArtStyle(), 0);
    expect(described?.knobs).toEqual(lookKnobs(look));
    const own = blockloom(lookKnobs(look));
    expect(own).toMatchObject({ finish: 'rugged', grain: 58, contrast: 55, hue: 0, seed: 3 });
    // A deepslate ore stays the core's deepslate ore nearest the colour in every variant (core
    // 1.6.0, U3: no crystals and flecks standing in for it).
    const ore = drawVariants({ recipe: 'deepslate_ore', colour: RUBY }, emptyArtStyle(), 0);
    for (const variant of ore) {
      const options = blockloomOptions({
        recipe: 'deepslate_ore',
        colour: RUBY,
        knobs: blockloom(variant.knobs),
      });
      expect(options?.recipe).toMatchObject({ materialId: nearestOre(RUBY, 'deepslate') });
    }
  });

  it('with an empty style spread the four near variants around the look’s own knobs', () => {
    for (const recipe of BLOCKLOOM_RECIPE_IDS) {
      const look: TasteLook = { recipe, colour: RUBY };
      const own = blockloom(lookKnobs(look));
      const near = drawVariants(look, emptyArtStyle(), 0)
        .filter((variant) => variant.role === 'near')
        .map((variant) => blockloom(variant.knobs));
      expect(near).toHaveLength(4);
      for (const key of ['grain', 'contrast'] as const) {
        const values = near.map((knobs) => knobs[key]);
        expect(Math.min(...values)).toBeLessThan(own[key]);
        expect(Math.max(...values)).toBeGreaterThan(own[key]);
        for (const value of values) expect(Math.abs(value - own[key])).toBeLessThanOrEqual(25);
      }
      const hues = near.map((knobs) => knobs.hue);
      expect(Math.min(...hues)).toBeLessThan(own.hue);
      expect(Math.max(...hues)).toBeGreaterThan(own.hue);
      // Most near variants keep the look's finish; any other is one step away.
      const at = BLOCKLOOM_FINISHES.indexOf(own.finish);
      for (const knobs of near) {
        expect(Math.abs(BLOCKLOOM_FINISHES.indexOf(knobs.finish) - at)).toBeLessThanOrEqual(1);
      }
    }
    // A recipe Blockloom does not draw takes Blockloom's knobs too (its picture is the
    // placeholder whatever they are, ADR 0141 D3).
    for (const variant of drawVariants({ recipe: 'sword', colour: GREY }, emptyArtStyle(), 0)) {
      blockloom(variant.knobs);
    }
  });

  it('lean towards ten picks of one finish; the different ones do not all take it', () => {
    for (const finish of BLOCKLOOM_FINISHES) {
      const style = blockloomPicks(emptyArtStyle(), 'cobblestone', finish, 10);
      for (const recipe of ['stone', 'bricks', 'plain']) {
        for (const page of [0, 1, 2, 3]) {
          const variants = drawVariants({ recipe, colour: GREY }, style, page);
          const near = variants.filter((v) => v.role === 'near');
          const different = variants.filter((v) => v.role === 'different');
          expect(
            near.filter((v) => blockloom(v.knobs).finish === finish).length,
          ).toBeGreaterThanOrEqual(3);
          expect(different.every((v) => blockloom(v.knobs).finish === finish)).toBe(false);
          // The near variants sit about the picks' grain (30 to 49), the different ones away.
          const nearGrain = near.map((v) => blockloom(v.knobs).grain);
          const mean = nearGrain.reduce((a, b) => a + b, 0) / nearGrain.length;
          expect(mean).toBeLessThan(55);
        }
      }
    }
  });

  it('never puts two variants of a page closer than the set knob distance', () => {
    // Measured on the knobs until B940's picture checks merge (ADR 0140 Risks).
    const styles: ArtStyle[] = [
      emptyArtStyle(),
      blockloomPicks(emptyArtStyle(), 'stone', 'smooth', 10),
      blockloomPicks(emptyArtStyle(), 'planks', 'rugged', 3),
      blockloomPicks(blockloomPicks(emptyArtStyle(), 'dirt', 'smooth', 40), 'gravel', 'rugged', 40),
    ];
    let least = Number.POSITIVE_INFINITY;
    for (const recipe of [...BLOCKLOOM_RECIPE_IDS, 'polished_stone', 'pillar_top']) {
      for (const colour of [GREY, RUBY, MOSS]) {
        for (const detail of ['smooth', 'normal', 'rough'] as const) {
          for (const style of styles) {
            for (const page of [0, 1, 2]) {
              const knobs = drawVariants({ recipe, colour, detail }, style, page).map(
                (v) => v.knobs,
              );
              least = Math.min(least, minPairDistance(knobs));
            }
          }
        }
      }
    }
    expect(least).toBeGreaterThanOrEqual(MIN_VARIANT_DISTANCE);
  });

  it('put a pinned look first among the near ones, and kept colours on the last', () => {
    const pinned: BlockloomKnobs = {
      engine: 'blockloom',
      seed: 4242,
      finish: 'smooth',
      grain: 12,
      contrast: 90,
      hue: 20,
      modifiers: ['cracked'],
    };
    let style = pinLook(emptyArtStyle(), 'stone', pinned);
    style = keepPalette(style, ['#102030', '#a0b0c0']);
    const variants = drawVariants(stoneLook, style, 0);
    expect(variants[1]?.knobs).toEqual(pinned);
    expect(variants[4]?.palette).toEqual(['#102030', '#a0b0c0']);
    expect(variants[0]?.palette).toBeUndefined();
    // Match my picture: every variant keeps the look's palette.
    const matched = drawVariants({ ...stoneLook, palette: ['#000000', '#ffffff'] }, style, 0);
    for (const variant of matched) expect(variant.palette).toEqual(['#000000', '#ffffff']);
  });

  it('draw eight variants through Blockloom within 40 ms (ADR 0140 D13)', () => {
    const cpuMs = (): number => {
      const usage = process.cpuUsage();
      return (usage.user + usage.system) / 1000;
    };
    const style = blockloomPicks(emptyArtStyle(), 'stone', 'smooth', 30);
    // The knobs reach the core as `blockloomOptions` will pass them once B943 teaches it knobs:
    // on top of the look's own options, in the recipe object when there is one.
    const drawKnobs = (look: TasteLook, knobs: BlockloomKnobs): Uint8ClampedArray => {
      const options = blockloomOptions({ ...look, seed: knobs.seed });
      if (options === undefined) throw new Error(`not a Blockloom recipe: ${look.recipe}`);
      const fields = {
        finish: knobs.finish,
        grain: knobs.grain,
        contrast: knobs.contrast,
        hue: knobs.hue,
        modifiers: [...knobs.modifiers],
        ...(knobs.accent === undefined ? {} : { accent: knobs.accent }),
      };
      const recipe = options.recipe;
      return generate(
        typeof recipe === 'object'
          ? { ...options, recipe: { ...recipe, ...fields } }
          : { ...options, ...fields },
      ).rgba;
    };
    const batches = (draw: (page: number) => void): number[] =>
      Array.from({ length: 12 }, (_, page) => {
        const start = cpuMs();
        draw(page);
        return cpuMs() - start;
      });
    const withKnobs: number[] = [];
    const plain: number[] = [];
    // The block faces, whose knobs reach the core's look (B950: the shapes take only a seed and
    // colours, timed with the rest of the Draw dialog in the app).
    for (const recipe of BLOCKLOOM_RECIPE_IDS.filter((id) => blockloomDrawsFace(id))) {
      const look: TasteLook = { recipe, colour: RUBY };
      withKnobs.push(
        Math.min(
          ...batches((page) => {
            for (const variant of drawVariants(look, style, page)) {
              drawKnobs(look, blockloom(variant.knobs));
            }
          }),
        ),
      );
      plain.push(
        Math.min(
          ...batches((page) => {
            for (let i = 0; i < 8; i += 1) blockloomDrawing({ ...look, seed: page * 8 + i });
          }),
        ),
      );
    }
    if (process.env.ART_TIMINGS === '1') {
      console.log(
        `eight variants with knobs: worst ${Math.max(...withKnobs).toFixed(2)} ms; ` +
          `eight blockloomDrawing: worst ${Math.max(...plain).toFixed(2)} ms`,
      );
    }
    expect(Math.max(...withKnobs)).toBeLessThan(40);
    expect(Math.max(...plain)).toBeLessThan(40);
  }, 30_000);
});

function parseOk(text: string): ArtStyle {
  const read = parseArtStyle(text);
  if (!read.ok) throw new Error(read.problems.join(' '));
  return read.style;
}

describe('learning picks (ADR 0140 D3 to D5)', () => {
  it('groups recipes and Blockloom materials into families', () => {
    expect(familyOf('stone')).toBe('stone');
    expect(familyOf('bricks')).toBe('stone');
    expect(familyOf('ore')).toBe('ore');
    expect(familyOf('deepslate_ore')).toBe('ore');
    expect(familyOf('grass_side')).toBe('earth');
    expect(familyOf('planks')).toBe('wood');
    expect(familyOf('leaves')).toBe('plants');
    expect(familyOf('crop_stage2')).toBe('plants');
    expect(familyOf('sword')).toBe('other');
    expect(familyOf('diamond_ore')).toBe('ore');
    expect(familyOf('leaves_cutout')).toBe('plants');
    expect(familyOf('oak_log')).toBe('wood');
    expect(familyOf('glass')).toBe('other');
    expect(familyOf('no such thing')).toBe('other');
  });

  it('keeps picks cleaned, newest last, at most 200 a family; removes the newest match', () => {
    let style = emptyArtStyle();
    style = addPick(style, {
      recipe: 'stone',
      knobs: {
        engine: 'blockloom',
        seed: -3,
        finish: 'smooth',
        grain: 140,
        contrast: 50.4,
        hue: 200,
        modifiers: ['mossy', 'nonsense', 'cracked', 'mossy'],
        accent: '#ABCDEF',
      },
    });
    expect(style.picks.stone[0]?.knobs).toEqual({
      engine: 'blockloom',
      seed: 0,
      finish: 'smooth',
      grain: 100,
      contrast: 50,
      hue: -160,
      modifiers: ['cracked', 'mossy'],
      accent: '#abcdef',
    });
    style = blockloomPicks(style, 'cobblestone', 'balanced', MAX_PICKS_PER_FAMILY + 5);
    expect(style.picks.stone).toHaveLength(MAX_PICKS_PER_FAMILY);
    expect(style.picks.stone[0]?.knobs.seed).toBe(5);
    expect(pickCount(style)).toBe(MAX_PICKS_PER_FAMILY);
    const last = style.picks.stone[MAX_PICKS_PER_FAMILY - 1];
    if (last === undefined) throw new Error('no last pick');
    const fewer = removePick(style, last);
    expect(fewer.picks.stone).toHaveLength(MAX_PICKS_PER_FAMILY - 1);
    expect(removePick(fewer, last)).toBe(fewer);
    expect(style.picks.stone).toHaveLength(MAX_PICKS_PER_FAMILY);
  });

  it('works out the palette lean from the picks with a palette', () => {
    const style = addPick(emptyArtStyle(), {
      recipe: 'planks',
      knobs: {
        engine: 'blockloom',
        seed: 1,
        finish: 'balanced',
        grain: 58,
        contrast: 55,
        hue: 0,
        modifiers: [],
      },
      palette: ['#3a1f0b', '#8a5a2b', '#d9a066'],
    });
    const lean = style.lean.wood;
    expect(lean?.picks).toBe(1);
    expect(lean?.hue).toBeGreaterThan(30);
    expect(lean?.hue).toBeLessThan(90);
    expect(lean?.contrast).toBeGreaterThan(0.3);
    expect(style.lean.stone).toBeUndefined();
  });
});

describe('the style file (ADR 0140 D4)', () => {
  const style = keepPalette(
    pinLook(blockloomPicks(emptyArtStyle(), 'stone', 'rugged', 4), 'planks', {
      engine: 'blockloom',
      seed: 9,
      finish: 'smooth',
      grain: 40,
      contrast: 70,
      hue: 10,
      modifiers: ['mossy'],
    }),
    ['#ff0000', '#00ff00', '#0000ff'],
  );

  it('is written with sorted keys and two-space indents, and read back byte for byte', () => {
    const text = serialiseArtStyle(style);
    expect(text.endsWith('}\n')).toBe(true);
    expect(text).toContain('\n  "lean": {');
    const keys = Object.keys(JSON.parse(text));
    expect(keys).toEqual([...keys].sort());
    expect(serialiseArtStyle(parseOk(text))).toBe(text);
    expect(parseOk(text)).toEqual(style);
  });

  it('refuses a bad file with plain sentences', () => {
    const problems = (text: string): readonly string[] => {
      const read = parseArtStyle(text);
      expect(read.ok).toBe(false);
      return read.ok ? [] : read.problems;
    };
    const sentence = /^[A-Z].*\.$/;
    for (const text of [
      'not json',
      '[]',
      '{"schema":"something.else","version":1}',
      '{"schema":"msm.art-style","version":2}',
      '{"schema":"msm.art-style","version":"one"}',
    ]) {
      const found = problems(text);
      expect(found.length).toBeGreaterThan(0);
      for (const problem of found) expect(problem).toMatch(sentence);
    }
    expect(problems('{"schema":"msm.art-style","version":2}')[0]).toContain('newer MSM');
    const bad = JSON.parse(serialiseArtStyle(style));
    bad.picks.stone[1].knobs.finish = 'glossy';
    bad.picks.stone[2].knobs.grain = 101;
    bad.palettes[0] = ['red'];
    const found = problems(JSON.stringify(bad));
    expect(found).toContain('Pick 2 of Stone has a finish "glossy" MSM does not know.');
    expect(found).toContain(
      'Pick 3 of Stone has a grain that is not a whole number from 0 to 100.',
    );
    expect(found).toContain('Kept colours 1 has a palette colour "red" that is not like #a1b2c3.');
    for (const problem of found) expect(problem).toMatch(sentence);
  });

  it('drops the Classic picks and pinned looks of an older file without a word (ADR 0141)', () => {
    const file = JSON.parse(serialiseArtStyle(style));
    const classicKnobs = { engine: 'classic', seed: 3, detail: 'rough', hueShift: 14 };
    file.picks.stone.splice(1, 0, { recipe: 'stone', knobs: classicKnobs });
    file.picks.wood = [{ recipe: 'planks', knobs: { ...classicKnobs, detail: 'odd' } }];
    file.pinned.dirt = { knobs: classicKnobs };
    const read = parseOk(JSON.stringify(file));
    expect(read).toEqual(style);
    expect(serialiseArtStyle(read)).toBe(serialiseArtStyle(style));
  });

  it('keeps the unknown fields of a newer minor version and drops them otherwise', () => {
    const file = JSON.parse(serialiseArtStyle(style));
    file.minor = ART_STYLE_MINOR + 1;
    file.favouriteRecipe = 'stone';
    file.picks.stone[0].likedAt = 'morning';
    file.picks.stone[0].knobs.sharpen = 3;
    file.picks.earth.push({ recipe: 'dirt', knobs: { engine: 'future', seed: 1 } });
    file.picks.sky = [{ recipe: 'cloud' }];
    const text = `${JSON.stringify(file, null, 2)}\n`;
    const read = parseOk(text);
    expect(read.minor).toBe(ART_STYLE_MINOR + 1);
    const written = JSON.parse(serialiseArtStyle(read));
    expect(written.favouriteRecipe).toBe('stone');
    expect(written.picks.stone[0].likedAt).toBe('morning');
    expect(written.picks.stone[0].knobs.sharpen).toBe(3);
    expect(written.picks.earth[0].knobs.engine).toBe('future');
    expect(written.picks.sky).toEqual([{ recipe: 'cloud' }]);
    // A newer file still draws: the unknown engine's pick is left out of the statistics.
    expect(drawVariants({ recipe: 'dirt', colour: GREY }, read, 0)).toHaveLength(8);
    // The same fields in a file of this minor version are dropped.
    file.minor = ART_STYLE_MINOR;
    delete file.picks.earth;
    const same = JSON.parse(serialiseArtStyle(parseOk(JSON.stringify(file))));
    expect(same.favouriteRecipe).toBeUndefined();
    expect(same.picks.stone[0].likedAt).toBeUndefined();
    expect(same.picks.stone[0].knobs.sharpen).toBeUndefined();
    expect(same.picks.sky).toBeUndefined();
  });
});

/** A 16 by 16 picture of `colours` in vertical bands, with clear pixels in its top row. */
function bands(colours: readonly Rgb[], alpha = 255): Uint8Array {
  const out = new Uint8Array(16 * 16 * 4);
  for (let y = 0; y < 16; y += 1) {
    for (let x = 0; x < 16; x += 1) {
      const at = (y * 16 + x) * 4;
      const colour = colours[Math.floor((x * colours.length) / 16)] as Rgb;
      out.set([...colour, y === 0 ? 0 : alpha], at);
    }
  }
  return out;
}

const lightness = (hex: string): number => {
  const rgb = minecraftArt.rgbOfHex(hex);
  if (rgb === undefined) throw new Error(hex);
  return rgbToOklab(rgb)[0];
};

describe('Match my picture (ADR 0140 D6)', () => {
  it('takes the colours of a picture, darkest first, opaque pixels only', () => {
    const two = bands([
      [200, 30, 30],
      [20, 20, 90],
    ]);
    expect(paletteFromPicture(two, 16, 16)).toEqual(['#14145a', '#c81e1e']);
    // Clear and half-clear pixels do not count.
    const faint = bands([[10, 200, 10]], 60);
    expect(paletteFromPicture(faint, 16, 16)).toEqual([]);
    // A gradient of 256 shades gives eight, ordered by lightness; `max` is kept.
    const ramp = new Uint8Array(256 * 4);
    for (let i = 0; i < 256; i += 1) ramp.set([i, (i * 3) % 256, 255 - i, 255], i * 4);
    const eight = paletteFromPicture(ramp, 16, 16);
    expect(eight).toHaveLength(8);
    const lights = eight.map(lightness);
    expect(lights).toEqual([...lights].sort((a, b) => a - b));
    expect(paletteFromPicture(ramp, 16, 16, 3)).toHaveLength(3);
    expect(paletteFromPicture(ramp, 16, 16)).toEqual(eight);
  });

  it('reads a large picture on a grid', () => {
    const width = 1200;
    const height = 900;
    const big = new Uint8Array(width * height * 4);
    for (let i = 0; i < width * height; i += 1) {
      big.set(i % width < width / 2 ? [250, 250, 240, 255] : [30, 60, 30, 255], i * 4);
    }
    expect(paletteFromPicture(big, width, height)).toEqual(['#1e3c1e', '#fafaf0']);
  });

  it('maps shades by lightness rank and keeps alpha exactly', () => {
    const shades: Rgb[] = [
      [40, 40, 40],
      [90, 90, 90],
      [140, 140, 140],
      [200, 200, 200],
    ];
    const picture = bands(shades, 255);
    // Make some pixels half clear: their alpha must stay.
    for (let i = 20; i < 40; i += 1) picture[i * 4 + 3] = 128;
    const palette = ['#f0e0a0', '#301008'];
    const out = applyPalette(picture, palette);
    expect(out).not.toBe(picture);
    for (let i = 0; i < 256; i += 1) expect(out[i * 4 + 3]).toBe(picture[i * 4 + 3]);
    // Fully clear pixels are left as they were.
    for (let i = 0; i < 16; i += 1) {
      expect([...out.slice(i * 4, i * 4 + 4)]).toEqual([...picture.slice(i * 4, i * 4 + 4)]);
    }
    const colourAt = (x: number, y: number): string =>
      minecraftArt.hexOfRgb([
        ...out.slice((y * 16 + x) * 4, (y * 16 + x) * 4 + 3),
      ] as unknown as Rgb);
    expect(colourAt(0, 5)).toBe('#301008');
    expect(colourAt(15, 5)).toBe('#f0e0a0');
    // A two-colour palette gives a two-colour drawing.
    const colours = new Set<string>();
    for (let y = 1; y < 16; y += 1) for (let x = 0; x < 16; x += 1) colours.add(colourAt(x, y));
    expect([...colours].sort()).toEqual(['#301008', '#f0e0a0']);
    expect(applyPalette(picture, [])).toEqual(picture);
  });

  it('maps a Blockloom drawing’s darkest shade to the darkest colour', () => {
    const drawn = blockloomDrawing({ recipe: 'cobblestone', colour: GREY, seed: 2 });
    if (drawn === undefined) throw new Error('no drawing');
    const palette = paletteFromPicture(
      bands([
        [20, 30, 90],
        [90, 160, 220],
        [230, 240, 255],
      ]),
      16,
      16,
    );
    const out = applyPalette(drawn.data, palette);
    let darkest = -1;
    let lightest = -1;
    let dark = Number.POSITIVE_INFINITY;
    let light = Number.NEGATIVE_INFINITY;
    for (let i = 0; i < 256; i += 1) {
      expect(out[i * 4 + 3]).toBe(drawn.data[i * 4 + 3]);
      const l = rgbToOklab([
        drawn.data[i * 4] ?? 0,
        drawn.data[i * 4 + 1] ?? 0,
        drawn.data[i * 4 + 2] ?? 0,
      ])[0];
      if (l < dark) {
        dark = l;
        darkest = i;
      }
      if (l > light) {
        light = l;
        lightest = i;
      }
    }
    const hexAt = (i: number): string =>
      minecraftArt.hexOfRgb([out[i * 4] ?? 0, out[i * 4 + 1] ?? 0, out[i * 4 + 2] ?? 0]);
    expect(hexAt(darkest)).toBe(palette[0]);
    expect(hexAt(lightest)).toBe(palette[palette.length - 1]);
  });
});
