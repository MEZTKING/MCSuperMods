/**
 * The pictures of batch 2's game types Hide and seek and Build battle (ADR 0132; plan
 * `docs/PLAN-game-studio.md` B748): their catalogue cards, drawn by the vanilla-style generator's
 * sprite renderer with the recipes' rules (ADR 0092 D8) as `community-games.ts` draws batch 1's:
 * items of 16 by 16 with a dark one-pixel outline, lit from the top left, at most ten colours
 * each.
 *
 * - **Hide and seek** (`card_hide_and_seek`): a round bush of leaves with two eyes peeking out.
 * - **Build battle** (`card_build_battle`): a block of planks with a gold star above it, the vote.
 *
 * Like batch 1's, these are a set of their own, not rows of the recipe table (`ART_TABLE`), so the
 * AI helper's prompt does not change. Each drawing is the same pure function of its colour,
 * detail and seed as a recipe's, and passes `checkArtRules` as an item.
 *
 * Every shape here is MSM's own drawing made in code; no Minecraft texture was opened, traced or
 * measured to make them, and no server's art is copied.
 *
 * @packageDocumentation
 */
import { encodePng, type Rgb } from '../../assets/png';
import { drawSprite, type SpriteRamps } from '../canvas';
import type { ArtImage } from '../colour';
import { type ArtDetail, type ArtPixels, DETAIL_NOISE, type DrawContext } from '../info';
import { ART_HUE_SHIFT, LEAF_GREEN, type Ramp } from '../materials';
import { hashSeed } from '../noise';
import { generateRamp } from '../ramp';
import type { Silhouette } from '../sprites';
import type { CommunityGameArtInfo, CommunityGameArtLook } from './community-games';
import { itemRamps, sharedOutline } from './items';

/** The ids of the pictures of Hide and seek and Build battle, in the catalogue's order. */
export const COMMUNITY_GAMES_HIDDEN_ART_IDS = Object.freeze([
  'card_hide_and_seek',
  'card_build_battle',
] as const);

/** One picture's id. */
export type CommunityGameHiddenArtId = (typeof COMMUNITY_GAMES_HIDDEN_ART_IDS)[number];

/** What one of these pictures is: batch 1's row, with an id of this set. */
export type CommunityGameHiddenArtInfo = Omit<CommunityGameArtInfo, 'id'> & {
  readonly id: CommunityGameHiddenArtId;
};

// Colours ------------------------------------------------------------------------------------

const EYE_WHITE: Rgb = Object.freeze([226, 228, 220]) as Rgb;
const PLANK_TAN: Rgb = Object.freeze([182, 140, 84]) as Rgb;
const STAR_GOLD: Rgb = Object.freeze([240, 196, 48]) as Rgb;

/** Three shades of `colour`, the colour the middle one; the darkest is an outline shade. */
const threeShades = (colour: Rgb, hueShift: number): Ramp =>
  generateRamp(colour, { count: 3, anchor: 1, hueShift });

// Silhouettes ----------------------------------------------------------------------------------
// `M` the main colour, `*` its shine, other letters parts (see each drawing's ramps).

/** Hide and seek: a round bush of leaves (`M`) with two eyes (`E`) peeking out of it. */
const CARD_HIDE_AND_SEEK: Silhouette = [
  '................',
  '................',
  '.....MMMMMM.....',
  '....M*MMMMMM....',
  '...M*MMMMMMMM...',
  '..MMMMMMMMMMMM..',
  '..MMMEEMMEEMMM..',
  '.MMMMEEMMEEMMMM.',
  '.MMMMMMMMMMMMMM.',
  '.MMMMMMMMMMMMMM.',
  '..MMMMMMMMMMMM..',
  '..MMMMMMMMMMMM..',
  '...MMMMMMMMMM...',
  '....MMMMMMMM....',
  '................',
  '................',
];

/** Build battle: a gold star (`S`), the vote, over a block of planks (`M`). */
const CARD_BUILD_BATTLE: Silhouette = [
  '................',
  '.......S........',
  '...SSSSSSSSS....',
  '.....SSSSS......',
  '....SS...SS.....',
  '................',
  '...MMMMMMMMMM...',
  '...M*MMMMMMMM...',
  '...MMMMMMMMMM...',
  '...MMMMMMMMMM...',
  '...MMMMMMMMMM...',
  '...MMMMMMMMMM...',
  '...MMMMMMMMMM...',
  '...MMMMMMMMMM...',
  '...MMMMMMMMMM...',
  '................',
];

// Ramps ----------------------------------------------------------------------------------------

/** The main colour and parts of three shades each, all sharing one outline shade. */
const withParts =
  (parts: Readonly<Record<string, Rgb>>, outlineFrom: string) =>
  (context: DrawContext): SpriteRamps => {
    const { material, shine } = itemRamps(context);
    const ramps: SpriteRamps = {
      material,
      shine,
      parts: Object.fromEntries(
        Object.entries(parts).map(([key, colour]) => [key, threeShades(colour, context.hueShift)]),
      ),
    };
    return sharedOutline(ramps, outlineFrom);
  };

// The table ------------------------------------------------------------------------------------

interface Entry {
  readonly info: CommunityGameHiddenArtInfo;
  readonly rows: Silhouette;
  readonly ramps: (context: DrawContext) => SpriteRamps;
}

const entry = (
  id: CommunityGameHiddenArtId,
  label: string,
  use: string,
  colour: Rgb,
  rows: Silhouette,
  ramps: (context: DrawContext) => SpriteRamps,
): Entry =>
  Object.freeze({
    info: Object.freeze({
      id,
      label,
      use,
      kind: 'item',
      width: 16,
      height: 16,
      frames: 1,
      tiles: false,
      outline: true,
      colour,
    }),
    rows,
    ramps,
  });

const ENTRIES: readonly Entry[] = Object.freeze([
  entry(
    'card_hide_and_seek',
    'Hide and seek card',
    'The Hide and seek card of the catalogue',
    LEAF_GREEN,
    CARD_HIDE_AND_SEEK,
    withParts({ E: EYE_WHITE }, 'E'),
  ),
  entry(
    'card_build_battle',
    'Build battle card',
    'The Build battle card of the catalogue',
    PLANK_TAN,
    CARD_BUILD_BATTLE,
    withParts({ S: STAR_GOLD }, 'S'),
  ),
]);

/** The pictures of Hide and seek and Build battle, in {@link COMMUNITY_GAMES_HIDDEN_ART_IDS}' order. */
export const COMMUNITY_GAMES_HIDDEN_ART: readonly CommunityGameHiddenArtInfo[] = Object.freeze(
  ENTRIES.map((one) => one.info),
);

function entryOf(id: CommunityGameHiddenArtId): Entry {
  const found = ENTRIES.find((one) => one.info.id === id);
  if (found === undefined) throw new Error(`No game type picture ${id}`);
  return found;
}

/** The pixels of one of these pictures. Output is a pure function of the id and the look. */
export function communityGameHiddenArtPixels(
  id: CommunityGameHiddenArtId,
  look: CommunityGameArtLook = {},
): ArtPixels {
  const { info, rows, ramps } = entryOf(id);
  const context: DrawContext = {
    colour: look.colour ?? info.colour,
    accent: undefined,
    finish: undefined,
    noise: DETAIL_NOISE[look.detail ?? ('normal' as ArtDetail)] ?? 1,
    seed: Math.trunc(look.seed ?? 0) >>> 0,
    hueShift: ART_HUE_SHIFT,
  };
  const image: ArtImage = drawSprite(rows, ramps(context), {
    seed: hashSeed(`community_${id}`, context.seed),
    noise: context.noise,
  });
  return { width: image.width, height: image.height, frames: 1, data: image.data };
}

/** A byte-stable PNG of one of these pictures. */
export function communityGameHiddenArtPng(
  id: CommunityGameHiddenArtId,
  look: CommunityGameArtLook = {},
): Uint8Array {
  const pixels = communityGameHiddenArtPixels(id, look);
  return encodePng(pixels.data, pixels.width, pixels.height);
}
