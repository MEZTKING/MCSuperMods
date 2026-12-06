/**
 * Learning My style (ADR 0140 D3 to D5): a liked variant becomes a pick in its recipe's family,
 * a look can be pinned for its recipe, a palette from Match my picture can be kept, and each
 * family's palette lean follows its picks. Every function returns a new style and leaves the
 * one it is given alone. Pure and deterministic.
 *
 * @packageDocumentation
 */

import { blockloomCore } from '../blockloom/core';
import { rgbToOklch } from '../colour';
import { normalisePalette, rgbOfHex } from './palette';
import {
  ART_FAMILIES,
  ART_STYLE_MINOR,
  ART_STYLE_SCHEMA,
  ART_STYLE_VERSION,
  type ArtFamily,
  type ArtKnobs,
  type ArtPalette,
  type ArtPaletteLean,
  type ArtPick,
  type ArtPin,
  type ArtStyle,
  BLOCKLOOM_FINISHES,
  MAX_KEPT_PALETTES,
  MAX_PICKS_PER_FAMILY,
} from './types';

/** The families of MSM's block recipes; every other recipe is `other`. */
const RECIPE_FAMILIES: Readonly<Record<string, ArtFamily>> = Object.freeze({
  plain: 'stone',
  stone: 'stone',
  cobblestone: 'stone',
  polished_stone: 'stone',
  bricks: 'stone',
  pillar_side: 'stone',
  pillar_top: 'stone',
  ore: 'ore',
  deepslate_ore: 'ore',
  dirt: 'earth',
  grass_top: 'earth',
  grass_side: 'earth',
  sand: 'earth',
  gravel: 'earth',
  bark: 'wood',
  log_top: 'wood',
  stripped_log: 'wood',
  stripped_log_top: 'wood',
  planks: 'wood',
  door_top: 'wood',
  door_bottom: 'wood',
  trapdoor: 'wood',
  leaves: 'plants',
  sapling: 'plants',
  crop_stage0: 'plants',
  crop_stage1: 'plants',
  crop_stage2: 'plants',
  crop_stage3: 'plants',
  strand: 'plants',
  stalk: 'plants',
  lichen: 'plants',
  dripleaf: 'plants',
});

/** Blockloom's material groups as families (leaves are plants, not wood). */
const GROUP_FAMILIES: Readonly<Record<string, ArtFamily>> = Object.freeze({
  Stone: 'stone',
  Earth: 'earth',
  Wood: 'wood',
  Ores: 'ore',
});

let materialFamilies: ReadonlyMap<string, ArtFamily> | null = null;

/** Each of Blockloom's materials with its family, read from the core once. */
function familiesOfMaterials(): ReadonlyMap<string, ArtFamily> {
  materialFamilies ??= new Map(
    blockloomCore()
      .listMaterials()
      .map((material) => [
        material.id,
        material.type.startsWith('leaves') ? 'plants' : (GROUP_FAMILIES[material.group] ?? 'other'),
      ]),
  );
  return materialFamilies;
}

/**
 * The family of a recipe (ADR 0140 D3): MSM's recipe id (`stone`, `planks`, `ore`...), or a
 * Blockloom material id (`oak_log`, `diamond_ore`...); `other` for anything else.
 */
export function familyOf(recipe: string): ArtFamily {
  if (Object.hasOwn(RECIPE_FAMILIES, recipe)) return RECIPE_FAMILIES[recipe] as ArtFamily;
  return familiesOfMaterials().get(recipe) ?? 'other';
}

/**
 * Blockloom's effect ids (`@blockloom/core` modifiers, core 1.17.0), written out so that reading
 * My style needs no core (B954); `art-taste.test.ts` pins them to the core's `listModifiers()`.
 */
export const BLOCKLOOM_MODIFIER_IDS: readonly string[] = Object.freeze([
  'mossy',
  'cracked',
  'glowing',
  'frosted',
  'ancient',
  'burned',
  'gilded',
  'flecked',
  'crystal',
  'wet',
  'flowery',
]);

const MODIFIERS = new Set(BLOCKLOOM_MODIFIER_IDS);

const clampInt = (value: number, lo: number, hi: number): number =>
  Math.min(hi, Math.max(lo, Math.round(Number.isFinite(value) ? value : 0)));

const wrapHue = (value: number): number => {
  const turned = ((((Math.round(value) + 180) % 360) + 360) % 360) - 180;
  return turned === -180 && value > 0 ? 180 : turned;
};

/**
 * `knobs` with only Blockloom's fields, each in range: whole numbers clamped, the hue
 * turned into -180 to 180, the effects known, sorted and each once, the accent lower case.
 */
export function cleanKnobs(knobs: ArtKnobs): ArtKnobs {
  const seed = Math.max(0, Math.trunc(Number.isFinite(knobs.seed) ? knobs.seed : 0));
  const accent = knobs.accent === undefined ? undefined : rgbOfHex(knobs.accent);
  return Object.freeze({
    engine: 'blockloom',
    seed,
    finish: BLOCKLOOM_FINISHES.includes(knobs.finish) ? knobs.finish : 'balanced',
    grain: clampInt(knobs.grain, 0, 100),
    contrast: clampInt(knobs.contrast, 0, 100),
    hue: wrapHue(knobs.hue),
    modifiers: Object.freeze(
      [...new Set(knobs.modifiers.filter((id) => MODIFIERS.has(id)))].sort(),
    ),
    ...(accent === undefined ? {} : { accent: (knobs.accent as string).toLowerCase() }),
  });
}

const cleanPalette = (palette: ArtPalette | undefined): ArtPalette | undefined => {
  if (palette === undefined) return undefined;
  const clean = normalisePalette(palette);
  return clean.length === 0 ? undefined : clean;
};

function cleanPick(pick: ArtPick): ArtPick {
  const palette = cleanPalette(pick.palette);
  return Object.freeze({
    recipe: pick.recipe,
    knobs: cleanKnobs(pick.knobs),
    ...(palette === undefined ? {} : { palette }),
  });
}

/** A style with nothing learned yet. */
export function emptyArtStyle(): ArtStyle {
  return Object.freeze({
    schema: ART_STYLE_SCHEMA,
    version: ART_STYLE_VERSION,
    minor: ART_STYLE_MINOR,
    picks: Object.freeze(
      Object.fromEntries(ART_FAMILIES.map((family) => [family, Object.freeze([])])),
    ) as unknown as ArtStyle['picks'],
    pinned: Object.freeze({}),
    lean: Object.freeze({}),
    palettes: Object.freeze([]),
  });
}

/** How many picks the style has learned from, in all families. */
export function pickCount(style: ArtStyle): number {
  return ART_FAMILIES.reduce((sum, family) => sum + (style.picks[family]?.length ?? 0), 0);
}

/**
 * The weight of the `index`th of `count` picks, oldest first (ADR 0140 D5): 1 for the oldest
 * up to 1.5 for the newest, so newer picks count a little more.
 */
export function pickWeight(index: number, count: number): number {
  return count <= 1 ? 1 : 1 + (0.5 * index) / (count - 1);
}

const round = (value: number, places: number): number => {
  const scale = 10 ** places;
  return Math.round(value * scale) / scale;
};

/**
 * The palette lean of `picks` (ADR 0140 D5), or `undefined` when none has a palette: the mean
 * OKLCh hue (weighted by chroma and by the pick's weight), the mean chroma and the mean
 * lightness spread of their palettes.
 */
export function paletteLean(picks: readonly ArtPick[]): ArtPaletteLean | undefined {
  let x = 0;
  let y = 0;
  let chroma = 0;
  let contrast = 0;
  let weights = 0;
  let count = 0;
  picks.forEach((pick, index) => {
    if (pick.palette === undefined || pick.palette.length === 0) return;
    const weight = pickWeight(index, picks.length);
    const lchs = pick.palette.flatMap((hex) => {
      const rgb = rgbOfHex(hex);
      return rgb === undefined ? [] : [rgbToOklch(rgb)];
    });
    if (lchs.length === 0) return;
    let light = Number.POSITIVE_INFINITY;
    let dark = Number.NEGATIVE_INFINITY;
    let sum = 0;
    for (const [l, c, h] of lchs) {
      x += Math.cos((h * Math.PI) / 180) * c * weight;
      y += Math.sin((h * Math.PI) / 180) * c * weight;
      sum += c;
      light = Math.min(light, l);
      dark = Math.max(dark, l);
    }
    chroma += (sum / lchs.length) * weight;
    contrast += (dark - light) * weight;
    weights += weight;
    count += 1;
  });
  if (count === 0) return undefined;
  const hue = (((Math.atan2(y, x) * 180) / Math.PI) % 360) + 360;
  return Object.freeze({
    hue: round(hue % 360, 1),
    chroma: round(chroma / weights, 4),
    contrast: round(contrast / weights, 4),
    picks: count,
  });
}

/** The lean of every family that has a pick with a palette. */
function leanOf(picks: ArtStyle['picks']): ArtStyle['lean'] {
  const lean: Partial<Record<ArtFamily, ArtPaletteLean>> = {};
  for (const family of ART_FAMILIES) {
    const value = paletteLean(picks[family] ?? []);
    if (value !== undefined) lean[family] = value;
  }
  return Object.freeze(lean);
}

/** `style` with `family`'s picks replaced, and the lean worked out again. */
function withPicks(style: ArtStyle, family: ArtFamily, list: readonly ArtPick[]): ArtStyle {
  const picks = Object.freeze({ ...style.picks, [family]: Object.freeze([...list]) });
  return Object.freeze({ ...style, picks, lean: leanOf(picks) });
}

/** The style with its lean worked out from its picks (used when a file is read). */
export function withLean(style: ArtStyle): ArtStyle {
  return Object.freeze({ ...style, lean: leanOf(style.picks) });
}

const sameJson = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/**
 * The style with `pick` learned (**I like this**, ADR 0140 D3): added as the newest pick of its
 * recipe's family, the oldest dropped past {@link MAX_PICKS_PER_FAMILY}. Only the recipe, the
 * knobs and the palette are kept, cleaned.
 */
export function addPick(style: ArtStyle, pick: ArtPick): ArtStyle {
  const clean = cleanPick(pick);
  const family = familyOf(clean.recipe);
  const list = [...(style.picks[family] ?? []), clean];
  return withPicks(style, family, list.slice(Math.max(0, list.length - MAX_PICKS_PER_FAMILY)));
}

/**
 * The style without `pick` (**I like this** turned off): the newest pick of its family with the
 * same recipe, knobs and palette is removed; the style is returned as it is when none matches.
 */
export function removePick(style: ArtStyle, pick: ArtPick): ArtStyle {
  const clean = cleanPick(pick);
  const family = familyOf(clean.recipe);
  const list = [...(style.picks[family] ?? [])];
  for (let i = list.length - 1; i >= 0; i -= 1) {
    if (sameJson(cleanPick(list[i] as ArtPick), clean)) {
      list.splice(i, 1);
      return withPicks(style, family, list);
    }
  }
  return style;
}

/** The style with `recipe`'s look pinned (ADR 0140 D5): its exact seed, knobs and palette. */
export function pinLook(
  style: ArtStyle,
  recipe: string,
  knobs: ArtKnobs,
  palette?: ArtPalette,
): ArtStyle {
  const clean = cleanPalette(palette);
  const pin: ArtPin = Object.freeze({
    knobs: cleanKnobs(knobs),
    ...(clean === undefined ? {} : { palette: clean }),
  });
  return Object.freeze({ ...style, pinned: Object.freeze({ ...style.pinned, [recipe]: pin }) });
}

/** The style with no look pinned for `recipe`. */
export function unpinLook(style: ArtStyle, recipe: string): ArtStyle {
  if (!Object.hasOwn(style.pinned, recipe)) return style;
  const pinned = { ...style.pinned };
  delete pinned[recipe];
  return Object.freeze({ ...style, pinned: Object.freeze(pinned) });
}

/**
 * The style with `palette` kept (**Keep these colours in my style**, ADR 0140 D6) as the
 * newest palette; a palette already kept moves to the newest place, the oldest go past
 * {@link MAX_KEPT_PALETTES}. An empty palette changes nothing.
 */
export function keepPalette(style: ArtStyle, palette: ArtPalette): ArtStyle {
  const clean = cleanPalette(palette);
  if (clean === undefined) return style;
  const list = [...style.palettes.filter((kept) => !sameJson(kept, clean)), clean];
  return Object.freeze({
    ...style,
    palettes: Object.freeze(list.slice(Math.max(0, list.length - MAX_KEPT_PALETTES))),
  });
}

/** The style without the kept `palette`. */
export function forgetPalette(style: ArtStyle, palette: ArtPalette): ArtStyle {
  const clean = cleanPalette(palette);
  const list = style.palettes.filter((kept) => !sameJson(kept, clean));
  return list.length === style.palettes.length
    ? style
    : Object.freeze({ ...style, palettes: Object.freeze(list) });
}
