/**
 * The pictures of batch 3's game types Capture the flag and King of the hill (ADR 0132; plan
 * `docs/PLAN-game-studio.md` B884): their catalogue cards, drawn by the vanilla-style generator's
 * sprite renderer with the recipes' rules (ADR 0092 D8) as `community-games-sky.ts` draws batch
 * 2's: items of 16 by 16 with a dark one-pixel outline, lit from the top left, at most ten colours
 * each.
 *
 * - **Capture the flag** (`card_capture_the_flag`): a red banner with a notched foot on a wooden
 *   pole.
 * - **King of the hill** (`card_king_of_the_hill`): a gold crown above a grassy hill.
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
import { ART_HUE_SHIFT, HANDLE_BROWN, type Ramp } from '../materials';
import { hashSeed } from '../noise';
import { generateRamp } from '../ramp';
import type { Silhouette } from '../sprites';
import type { CommunityGameArtInfo, CommunityGameArtLook } from './community-games';
import { itemRamps, sharedOutline } from './items';

/** The ids of the pictures of Capture the flag and King of the hill, in the catalogue's order. */
export const COMMUNITY_GAMES_TEAM_ART_IDS = Object.freeze([
  'card_capture_the_flag',
  'card_king_of_the_hill',
] as const);

/** One picture's id. */
export type CommunityGameTeamArtId = (typeof COMMUNITY_GAMES_TEAM_ART_IDS)[number];

/** What one of these pictures is: batch 1's row, with an id of this set. */
export type CommunityGameTeamArtInfo = Omit<CommunityGameArtInfo, 'id'> & {
  readonly id: CommunityGameTeamArtId;
};

// Colours ------------------------------------------------------------------------------------

const BANNER_RED: Rgb = Object.freeze([188, 52, 46]) as Rgb;
const CROWN_GOLD: Rgb = Object.freeze([236, 192, 56]) as Rgb;
const HILL_GREEN: Rgb = Object.freeze([96, 158, 62]) as Rgb;

/** Three shades of `colour`, the colour the middle one; the darkest is an outline shade. */
const threeShades = (colour: Rgb, hueShift: number): Ramp =>
  generateRamp(colour, { count: 3, anchor: 1, hueShift });

// Silhouettes ----------------------------------------------------------------------------------
// `M` the main colour, `*` its shine, other letters parts (see each drawing's ramps).

/** Capture the flag: a banner (`M`, its shine `*`) with a notched foot, on a wooden pole (`H`). */
const CARD_CAPTURE_THE_FLAG: Silhouette = [
  '................',
  '...HHHHHHHHHH...',
  '...HHHHHHHHHH...',
  '....M*MMMMMM....',
  '....M*MMMMMM....',
  '....M*MMMMMM....',
  '....MMMMMMMM....',
  '....MMMMMMMM....',
  '....MMMMMMMM....',
  '....MMMMMMMM....',
  '....MMMMMMMM....',
  '....MMMMMMMM....',
  '....MMMMMMMM....',
  '....MMM..MMM....',
  '....MM....MM....',
  '................',
];

/** King of the hill: a gold crown (`C`) on a grassy hill (`M`, its shine `*`). */
const CARD_KING_OF_THE_HILL: Silhouette = [
  '................',
  '................',
  '...C..C..C......',
  '...CC.CC.C......',
  '...CCCCCCC......',
  '...CCCCCCC......',
  '...CCCCCCC......',
  '................',
  '......MMMM......',
  '....M**MMMMM....',
  '...M*MMMMMMMM...',
  '..MMMMMMMMMMMM..',
  '.MMMMMMMMMMMMMM.',
  '.MMMMMMMMMMMMMM.',
  '................',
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
  readonly info: CommunityGameTeamArtInfo;
  readonly rows: Silhouette;
  readonly ramps: (context: DrawContext) => SpriteRamps;
}

const entry = (
  id: CommunityGameTeamArtId,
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
    'card_capture_the_flag',
    'Capture the flag card',
    'The Capture the flag card of the catalogue',
    BANNER_RED,
    CARD_CAPTURE_THE_FLAG,
    withParts({ H: HANDLE_BROWN }, 'H'),
  ),
  entry(
    'card_king_of_the_hill',
    'King of the hill card',
    'The King of the hill card of the catalogue',
    HILL_GREEN,
    CARD_KING_OF_THE_HILL,
    withParts({ C: CROWN_GOLD }, 'C'),
  ),
]);

/** The pictures of Capture the flag and King of the hill, in {@link COMMUNITY_GAMES_TEAM_ART_IDS}' order. */
export const COMMUNITY_GAMES_TEAM_ART: readonly CommunityGameTeamArtInfo[] = Object.freeze(
  ENTRIES.map((one) => one.info),
);

function entryOf(id: CommunityGameTeamArtId): Entry {
  const found = ENTRIES.find((one) => one.info.id === id);
  if (found === undefined) throw new Error(`No game type picture ${id}`);
  return found;
}

/** The pixels of one of these pictures. Output is a pure function of the id and the look. */
export function communityGameTeamArtPixels(
  id: CommunityGameTeamArtId,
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
export function communityGameTeamArtPng(
  id: CommunityGameTeamArtId,
  look: CommunityGameArtLook = {},
): Uint8Array {
  const pixels = communityGameTeamArtPixels(id, look);
  return encodePng(pixels.data, pixels.width, pixels.height);
}
