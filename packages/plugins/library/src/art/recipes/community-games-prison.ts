/**
 * The picture of batch 3's game type Prison (ADR 0132; plan `docs/PLAN-game-studio.md` B888): its
 * catalogue card, drawn by the vanilla-style generator's sprite renderer with the recipes' rules
 * (ADR 0092 D8) as `community-games-run.ts` draws batch 2's: an item of 16 by 16 with a dark
 * one-pixel outline, lit from the top left, at most ten colours.
 *
 * - **Prison** (`card_prison`): a pickaxe, its iron head arched over the top and its wooden
 *   handle down to the right, and a gold coin under its left end.
 *
 * Like batch 1's, these are a set of their own, not rows of the recipe table (`ART_TABLE`), so the
 * AI helper's prompt does not change. The drawing is the same pure function of its colour,
 * detail and seed as a recipe's, and passes `checkArtRules` as an item.
 *
 * Every shape here is MSM's own drawing made in code; no Minecraft texture was opened, traced or
 * measured to make it, and no server's art is copied.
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

/** The ids of the pictures of Prison. */
export const COMMUNITY_GAMES_PRISON_ART_IDS = Object.freeze(['card_prison'] as const);

/** One picture's id. */
export type CommunityGamePrisonArtId = (typeof COMMUNITY_GAMES_PRISON_ART_IDS)[number];

/** What one of these pictures is: batch 1's row, with an id of this set. */
export type CommunityGamePrisonArtInfo = Omit<CommunityGameArtInfo, 'id'> & {
  readonly id: CommunityGamePrisonArtId;
};

// Colours ------------------------------------------------------------------------------------

const HEAD_IRON: Rgb = Object.freeze([168, 172, 182]) as Rgb;
const COIN_GOLD: Rgb = Object.freeze([204, 156, 48]) as Rgb;

/** Three shades of `colour`, the colour the middle one; the darkest is an outline shade. */
const threeShades = (colour: Rgb, hueShift: number): Ramp =>
  generateRamp(colour, { count: 3, anchor: 1, hueShift });

// Silhouettes ----------------------------------------------------------------------------------
// `M` the main colour, other letters parts (see the drawing's ramps).

/**
 * Prison: a pickaxe's head (`M`) and handle (`H`), and a gold coin (`G`) at its foot; no shine, to
 * keep to ten colours.
 */
const CARD_PRISON: Silhouette = [
  '................',
  '..MMMMMMM.......',
  '.MMMMMMMMMM.....',
  '.MMMMMMMMMMMM...',
  '.MMM.HH...MMMM..',
  '.MM...HH....MMM.',
  '.MM....HH....MM.',
  '.M......HH....M.',
  '.........HH.....',
  '..GG......HH....',
  '.GGGG......HH...',
  '.GGGG.......HH..',
  '..GG.........HH.',
  '..............H.',
  '................',
  '................',
];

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
  readonly info: CommunityGamePrisonArtInfo;
  readonly rows: Silhouette;
  readonly ramps: (context: DrawContext) => SpriteRamps;
}

const ENTRIES: readonly Entry[] = Object.freeze([
  Object.freeze({
    info: Object.freeze({
      id: 'card_prison',
      label: 'Prison card',
      use: 'The Prison card of the catalogue',
      kind: 'item',
      width: 16,
      height: 16,
      frames: 1,
      tiles: false,
      outline: true,
      colour: HEAD_IRON,
    }) as CommunityGamePrisonArtInfo,
    rows: CARD_PRISON,
    ramps: withParts({ H: HANDLE_BROWN, G: COIN_GOLD }, 'H'),
  }),
]);

/** The pictures of Prison, in {@link COMMUNITY_GAMES_PRISON_ART_IDS}' order. */
export const COMMUNITY_GAMES_PRISON_ART: readonly CommunityGamePrisonArtInfo[] = Object.freeze(
  ENTRIES.map((one) => one.info),
);

function entryOf(id: CommunityGamePrisonArtId): Entry {
  const found = ENTRIES.find((one) => one.info.id === id);
  if (found === undefined) throw new Error(`No game type picture ${id}`);
  return found;
}

/** The pixels of one of these pictures. Output is a pure function of the id and the look. */
export function communityGamePrisonArtPixels(
  id: CommunityGamePrisonArtId,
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
export function communityGamePrisonArtPng(
  id: CommunityGamePrisonArtId,
  look: CommunityGameArtLook = {},
): Uint8Array {
  const pixels = communityGamePrisonArtPixels(id, look);
  return encodePng(pixels.data, pixels.width, pixels.height);
}
