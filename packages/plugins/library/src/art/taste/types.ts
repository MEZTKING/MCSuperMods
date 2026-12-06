/**
 * The types of My style (ADR 0140 D2 to D6): the knobs a block picture is drawn with, a pick
 * (a liked variant), the families picks are grouped by, the palette lean and the style file
 * itself (schema `msm.art-style`, version 1). Pure data; no Node APIs, so it also runs in the
 * renderer.
 *
 * @packageDocumentation
 */

import type { ArtDetail } from '../info';

/** The schema name a style file carries. */
export const ART_STYLE_SCHEMA = 'msm.art-style';

/** The style file's major version: a file with a higher one is refused. */
export const ART_STYLE_VERSION = 1;

/**
 * The style file's minor version this code writes. A file with a higher minor is read, and the
 * fields this code does not know are kept and written back unchanged.
 */
export const ART_STYLE_MINOR = 0;

/** The file name ending of a shared style file (ADR 0140 D4). */
export const ART_STYLE_FILE_EXTENSION = '.msmstyle.json';

/** The most picks a family keeps; the oldest go first (ADR 0140 D5). */
export const MAX_PICKS_PER_FAMILY = 200;

/** The most palettes **Keep these colours in my style** keeps; the oldest go first. */
export const MAX_KEPT_PALETTES = 16;

/** The most colours in a palette (ADR 0140 D6). */
export const MAX_PALETTE_COLOURS = 8;

/**
 * What a recipe draws, for learning (ADR 0140 D3): stone, earth, wood, ore, leaves and plants,
 * and everything else.
 */
export type ArtFamily = 'stone' | 'earth' | 'wood' | 'ore' | 'plants' | 'other';

/** The families, in the order Settings lists them. */
export const ART_FAMILIES: readonly ArtFamily[] = Object.freeze([
  'stone',
  'earth',
  'wood',
  'ore',
  'plants',
  'other',
]);

/** The families in words. */
export const ART_FAMILY_LABELS: Readonly<Record<ArtFamily, string>> = Object.freeze({
  stone: 'Stone',
  earth: 'Earth',
  wood: 'Wood',
  ore: 'Ore',
  plants: 'Leaves and plants',
  other: 'Other',
});

/** Which generator a set of knobs is for. */
export type ArtEngine = 'blockloom' | 'classic';

/** Blockloom's finishes (`@blockloom/core` `Finish`), smoothest first. */
export type BlockloomFinish = 'smooth' | 'balanced' | 'rugged';

/** The finishes, smoothest first: their order is how far apart two finishes are. */
export const BLOCKLOOM_FINISHES: readonly BlockloomFinish[] = Object.freeze([
  'smooth',
  'balanced',
  'rugged',
]);

/** The details of the Classic generator, smoothest first. */
export const CLASSIC_DETAILS: readonly ArtDetail[] = Object.freeze(['smooth', 'normal', 'rough']);

/** The knobs of a Blockloom picture (ADR 0140 D2): `@blockloom/core`'s own options. */
export interface BlockloomKnobs {
  readonly engine: 'blockloom';
  /** MSM's seed (0 or more); Blockloom's own seed is this plus one, as for a look. */
  readonly seed: number;
  readonly finish: BlockloomFinish;
  /** Fine noise, 0 to 100 (the core's default 58). */
  readonly grain: number;
  /** Light and dark depth, 0 to 100 (the core's default 55). */
  readonly contrast: number;
  /** A turn of the material's hue, -180 to 180 degrees (default 0). */
  readonly hue: number;
  /** The effects that are on (`@blockloom/core` modifier ids), sorted. */
  readonly modifiers: readonly string[];
  /** The effects' colour (`#rrggbb`), or none for the core's own. */
  readonly accent?: string | undefined;
}

/** The knobs of a Classic picture (ADR 0140 D2): the detail, the seed and the ramp's hue shift. */
export interface ClassicKnobs {
  readonly engine: 'classic';
  /** The variation seed (0 or more). */
  readonly seed: number;
  readonly detail: ArtDetail;
  /** The ramp's hue shift in whole degrees, 8 to 16 (the generator's own is 12). */
  readonly hueShift: number;
}

/** The knobs a block picture is drawn with, in either style. */
export type ArtKnobs = BlockloomKnobs | ClassicKnobs;

/** Up to eight colours (`#rrggbb`, lower case), darkest first (ADR 0140 D6). */
export type ArtPalette = readonly string[];

/** A liked variant (ADR 0140 D3): the recipe, the knobs and the palette it was drawn with. */
export interface ArtPick {
  /** The recipe id (`ArtRecipeId`); its family is {@link familyOf} it. */
  readonly recipe: string;
  readonly knobs: ArtKnobs;
  /** The palette it was drawn with, when it was drawn with one. */
  readonly palette?: ArtPalette | undefined;
}

/** A look pinned for its recipe (ADR 0140 D5): its exact seed and knobs, and its palette. */
export interface ArtPin {
  readonly knobs: ArtKnobs;
  readonly palette?: ArtPalette | undefined;
}

/**
 * Where the liked palettes of a family lean (ADR 0140 D5): their mean OKLCh hue (degrees,
 * weighted by chroma, so greys count little), mean chroma and mean lightness spread. Worked out
 * from the picks; never edited by hand.
 */
export interface ArtPaletteLean {
  readonly hue: number;
  readonly chroma: number;
  readonly contrast: number;
  /** How many picks with a palette it is made from. */
  readonly picks: number;
}

/**
 * My style (ADR 0140 D4): the user's picks by family, pinned looks by recipe, the palette lean
 * by family and the kept palettes. Kept by the app in `<msmHome>/art/my-style.json`, never in a
 * project. Change it only through the functions of `learn.ts`.
 */
export interface ArtStyle {
  readonly schema: typeof ART_STYLE_SCHEMA;
  readonly version: typeof ART_STYLE_VERSION;
  /** The minor version: this code's own, or a newer file's (whose unknown fields are kept). */
  readonly minor: number;
  /** The picks of each family, oldest first, at most {@link MAX_PICKS_PER_FAMILY} each. */
  readonly picks: Readonly<Record<ArtFamily, readonly ArtPick[]>>;
  /** Pinned looks by recipe id. */
  readonly pinned: Readonly<Record<string, ArtPin>>;
  /** The palette lean of each family that has picks with a palette. */
  readonly lean: Readonly<Partial<Record<ArtFamily, ArtPaletteLean>>>;
  /** Palettes kept by **Keep these colours in my style**, oldest first. */
  readonly palettes: readonly ArtPalette[];
}

/** What a variant is for (ADR 0140 D2). */
export type ArtVariantRole = 'described' | 'near' | 'different';

/** The variant roles in words, for the Draw dialog. */
export const ART_VARIANT_ROLE_LABELS: Readonly<Record<ArtVariantRole, string>> = Object.freeze({
  described: 'As described',
  near: 'Near my style',
  different: 'Something different',
});

/** One of the eight variants of a page (ADR 0140 D2): its role, knobs and palette. */
export interface ArtVariant {
  readonly role: ArtVariantRole;
  readonly knobs: ArtKnobs;
  readonly palette?: ArtPalette | undefined;
}
