/**
 * Tests of B955: mob skins drawn by Blockloom's `generateSkin` on the layout of the mob's own
 * model (the core's named `humanoid` layout where the model is the player-skin humanoid, the
 * model's own boxes otherwise, an even coat for vanilla mob variants), with a face on the head
 * and the saddle in leather; shape drawings taking a palette, a tint strength and a depth (the
 * plain look's call and pixels unchanged); a face's `tintStrength` and `depth` reaching the
 * core and its note. Every picture here is made in code; no Minecraft texture is read.
 */
import { SKIN_COATS, SKIN_LAYOUTS } from '@blockloom/core';
import { describe, expect, it } from 'vitest';
import {
  artSkinPixels,
  artSkinPng,
  artVariantPixels,
  blockloomDrawing,
  blockloomOptions,
  blockloomRedraw,
  HUMANOID_SKIN_BOXES,
  MOB_PRESET_NAMES,
  MOB_SKIN_COATS,
  MOB_SKIN_RECIPE,
  mobSkinCall,
  namedSkinLayout,
  pngTextEntries,
  presetSkinLayout,
  type Rgb,
  readArtNote,
  readBlockloomNote,
  redrawArtNote,
  shapeCall,
  tintedColour,
} from '../src/index';

const RED: Rgb = [196, 40, 52];
const HUMANOID = { width: 64, height: 64, boxes: HUMANOID_SKIN_BOXES };

describe('mob skins (B955)', () => {
  it("lists the core's coats, fur first", () => {
    expect([...MOB_SKIN_COATS].sort()).toEqual([...SKIN_COATS].sort());
    expect(MOB_SKIN_COATS[0]).toBe('fur');
  });

  it('maps the humanoid to the core layout and paints every other model on its own boxes', () => {
    expect(namedSkinLayout(HUMANOID)).toBe('humanoid');
    // Measured 2026-12-06: the biped preset is the humanoid; no other preset is one of the
    // core's named layouts (the core's quadruped is 64 by 32 with an 8-wide head; MSM's is 64 by
    // 64 with a 6-wide head and a saddle).
    const named = Object.fromEntries(
      MOB_PRESET_NAMES.map((name) => [name, namedSkinLayout(presetSkinLayout(name)) ?? null]),
    );
    expect(named).toEqual({
      quadruped: null,
      bird: null,
      fish: null,
      flyer: null,
      biped: 'humanoid',
      cube_creature: null,
    });
    // The core's own quadruped, as MSM's boxes, is its named layout.
    const quadruped = SKIN_LAYOUTS.quadruped;
    expect(
      namedSkinLayout({
        width: quadruped.width,
        height: quadruped.height,
        boxes: quadruped.boxes.map((box) => ({
          u: box.u,
          v: box.v,
          w: box.w,
          h: box.h,
          d: box.d,
          role: box.name === 'head' ? ('face' as const) : ('plain' as const),
        })),
      }),
    ).toBe('quadruped');
  });

  it('asks the core for a coat with a face on the head and the saddle after', () => {
    const humanoid = mobSkinCall({ colour: RED, layout: HUMANOID });
    expect(humanoid.kind).toBe('skin');
    expect(humanoid.options).toMatchObject({
      layout: 'humanoid',
      coat: 'fur',
      face: true,
      seed: 1,
    });
    const quadruped = mobSkinCall({
      colour: RED,
      finish: 'scales',
      seed: 4,
      layout: presetSkinLayout('quadruped'),
    });
    expect(quadruped.options).toMatchObject({ coat: 'scales', face: 'snout', seed: 5 });
    expect(quadruped.options.layout).toBeUndefined();
    expect(quadruped.options).toHaveProperty('msmSaddle');
    // The biped is the humanoid: the core's own face (a mouth); a cube creature lies along its
    // length: a snout.
    expect(mobSkinCall({ colour: RED, layout: presetSkinLayout('biped') }).options).toMatchObject({
      layout: 'humanoid',
      face: true,
    });
    expect(
      mobSkinCall({ colour: RED, layout: presetSkinLayout('cube_creature') }).options.face,
    ).toBe('snout');
    // A fish has eyes on its sides in MSM's placeholder: no face on the front.
    expect(mobSkinCall({ colour: RED, layout: presetSkinLayout('fish') }).options.face).toBe(
      undefined,
    );
  });

  it('draws at the layout size, the same each time, with a note that draws it again', () => {
    for (const name of MOB_PRESET_NAMES) {
      const layout = presetSkinLayout(name);
      const png = artSkinPng({ colour: RED, layout });
      expect(artSkinPng({ colour: RED, layout })).toEqual(png);
      const pixels = artSkinPixels({ colour: RED, layout });
      expect([pixels.width, pixels.height]).toEqual([layout.width, layout.height]);
      const note = readArtNote(png);
      expect(note?.engine).toBe('blockloom');
      expect(redrawArtNote(note as NonNullable<typeof note>)).toEqual(png);
    }
    const text = pngTextEntries(artSkinPng({ colour: RED, layout: HUMANOID })).blockloom ?? '';
    expect(readBlockloomNote(text)).toMatchObject({ kind: 'skin', recipe: MOB_SKIN_RECIPE });
  });

  it('paints vanilla variants as an even coat over the whole sheet', () => {
    const pixels = artSkinPixels({ colour: RED, layout: { width: 64, height: 32, boxes: [] } });
    for (let at = 3; at < pixels.data.length; at += 4) expect(pixels.data[at]).toBe(255);
  });

  it('takes knobs, a palette and a coat as the Draw dialog gives them', () => {
    const plain = artSkinPixels({ colour: RED, layout: HUMANOID });
    const metal = artSkinPixels({ colour: RED, layout: HUMANOID, finish: 'metal' });
    expect(metal.data).not.toEqual(plain.data);
    const palette = ['#101830', '#304878', '#6088c0', '#a8c8f0'];
    const matched = artSkinPixels({ colour: RED, layout: HUMANOID, palette });
    const colours = new Set<string>();
    for (let at = 0; at < matched.data.length; at += 4) {
      if ((matched.data[at + 3] ?? 0) === 0) continue;
      colours.add(
        `#${[...matched.data.subarray(at, at + 3)].map((c) => c.toString(16).padStart(2, '0')).join('')}`,
      );
    }
    // The eyes keep their own white and pupil; every other shade is one of the palette's.
    expect([...colours].filter((hex) => !palette.includes(hex)).length).toBeLessThanOrEqual(2);
  });
});

describe('shapes take a palette, a tint strength and a depth (B955)', () => {
  it('leaves a plain look as it was', () => {
    for (const recipe of ['sword', 'sapling', 'armor_layer_1', 'effect_icon', 'particle_orb']) {
      const call = shapeCall({ recipe, colour: RED });
      expect(call?.options).not.toHaveProperty('palette');
      expect(call?.options).not.toHaveProperty('msmPalette');
    }
  });

  it("gives items and plants the palette as the core's own, and maps it after on the rest", () => {
    const palette = ['#102030', '#305070', '#6090b0', '#a0d0f0'];
    expect(shapeCall({ recipe: 'sword', colour: RED, palette })?.options.palette).toEqual(palette);
    expect(shapeCall({ recipe: 'crop_stage3', colour: RED, palette })?.options.palette).toEqual(
      palette,
    );
    expect(
      shapeCall({ recipe: 'armor_layer_1', colour: RED, palette })?.options.msmPalette,
    ).toEqual(palette);
    // The masks the game dyes keep their greys.
    expect(blockloomDrawing({ recipe: 'banner_pattern', colour: RED, palette })?.palette).toBe(
      undefined,
    );
    // A sword's handle keeps its own brown under the palette: not every shade is the palette's.
    const sword = artVariantPixels({ recipe: 'sword', colour: RED, palette });
    const shades = new Set<string>();
    for (let at = 0; at < sword.data.length; at += 4) {
      if ((sword.data[at + 3] ?? 0) === 0) continue;
      shades.add([...sword.data.subarray(at, at + 3)].join(','));
    }
    expect(shades.size).toBeGreaterThan(palette.length);
    // Drawn again from its note, byte for byte.
    const drawn = blockloomDrawing({ recipe: 'sword', colour: RED, palette, seed: 3 });
    if (drawn === undefined || drawn.kind === 'face') throw new Error('no sword');
    const redrawn = blockloomRedraw({
      engineVersion: drawn.version,
      kind: drawn.kind,
      recipe: drawn.msmRecipe,
      call: drawn.call.options,
      seed: 4,
      palette,
    });
    expect(redrawn.data).toEqual(drawn.data);
  });

  it('moves a shape toward its own colour with the tint strength', () => {
    expect(tintedColour(RED, undefined)).toEqual(RED);
    expect(tintedColour(RED, 1)).toEqual(RED);
    const grey = tintedColour(RED, 0);
    expect(Math.max(...grey) - Math.min(...grey)).toBeLessThanOrEqual(2);
    const own = shapeCall({ recipe: 'gem', colour: RED, tintStrength: 0 })?.options.colour;
    const half = shapeCall({ recipe: 'gem', colour: RED, tintStrength: 0.5 })?.options.colour;
    const full = shapeCall({ recipe: 'gem', colour: RED })?.options.colour;
    expect(new Set([own, half, full]).size).toBe(3);
  });

  it('spreads the shading with the depth', () => {
    const shallow = shapeCall({ recipe: 'ingot', colour: RED, depth: 0.5 })?.options.palette;
    const deep = shapeCall({ recipe: 'ingot', colour: RED, depth: 2 })?.options.palette;
    expect(shallow).toHaveLength(6);
    expect(deep).toHaveLength(6);
    const spread = (palette: unknown): number => {
      const list = palette as string[];
      const light = (hex: string) => Number.parseInt(hex.slice(1, 3), 16);
      return light(list[list.length - 1] as string) - light(list[0] as string);
    };
    expect(spread(deep)).toBeGreaterThan(spread(shallow));
  });
});

describe('a face takes the tint strength and the depth (B955)', () => {
  it('passes them to the core only when given, and keeps them in the note', () => {
    const plain = blockloomOptions({ recipe: 'stone', colour: RED });
    expect(plain).not.toHaveProperty('tintStrength');
    expect(plain).not.toHaveProperty('depth');
    const options = blockloomOptions({ recipe: 'stone', colour: RED, tintStrength: 0.4, depth: 2 });
    expect(options).toMatchObject({ tintStrength: 0.4, depth: 2 });
    const look = { recipe: 'stone' as const, colour: RED, tintStrength: 0.4, depth: 2 };
    const pixels = artVariantPixels(look);
    expect(pixels.data).not.toEqual(artVariantPixels({ recipe: 'stone', colour: RED }).data);
    const note = readBlockloomNote(pixels.note ?? '');
    expect(note).toMatchObject({ tintStrength: 0.4, depth: 2 });
    expect(blockloomRedraw(note as NonNullable<typeof note>).data).toEqual(pixels.data);
  });
});
