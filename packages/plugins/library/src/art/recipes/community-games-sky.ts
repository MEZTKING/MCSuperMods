/**
 * The pictures of batch 2's game types Sky battles, Survival games and UHC (ADR 0132; plan
 * `docs/PLAN-game-studio.md` B746): their catalogue cards, drawn by the vanilla-style generator's
 * sprite renderer with the recipes' rules (ADR 0092 D8) as `community-games.ts` draws batch 1's:
 * items of 16 by 16 with a dark one-pixel outline, lit from the top left, at most ten colours
 * each.
 *
 * - **Sky battles** (`card_sky_battles`): a floating island, grass on a tapering underside of
 *   dirt, with a chest on its top.
 * - **Survival games** (`card_survival_games`): a loot chest with its latch, an arrow stuck in
 *   its lid.
 * - **UHC** (`card_uhc`): a golden apple with its stem and leaf.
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
import { ART_HUE_SHIFT, HANDLE_BROWN, LEAF_GREEN, type Ramp } from '../materials';
import { hashSeed } from '../noise';
import { generateRamp } from '../ramp';
import type { Silhouette } from '../sprites';
import type { CommunityGameArtInfo, CommunityGameArtLook } from './community-games';
import { itemRamps, sharedOutline } from './items';

/** The ids of the pictures of Sky battles, Survival games and UHC, in the catalogue's order. */
export const COMMUNITY_GAMES_SKY_ART_IDS = Object.freeze([
  'card_sky_battles',
  'card_survival_games',
  'card_uhc',
] as const);

/** One picture's id. */
export type CommunityGameSkyArtId = (typeof COMMUNITY_GAMES_SKY_ART_IDS)[number];

/** What one of these pictures is: batch 1's row, with an id of this set. */
export type CommunityGameSkyArtInfo = Omit<CommunityGameArtInfo, 'id'> & {
  readonly id: CommunityGameSkyArtId;
};

// Colours ------------------------------------------------------------------------------------

const GRASS_GREEN: Rgb = Object.freeze([92, 160, 60]) as Rgb;
const DIRT_BROWN: Rgb = Object.freeze([134, 96, 64]) as Rgb;
const CHEST_WOOD: Rgb = Object.freeze([178, 126, 58]) as Rgb;
const LATCH_GREY: Rgb = Object.freeze([176, 178, 186]) as Rgb;
const APPLE_GOLD: Rgb = Object.freeze([232, 188, 52]) as Rgb;

/** Three shades of `colour`, the colour the middle one; the darkest is an outline shade. */
const threeShades = (colour: Rgb, hueShift: number): Ramp =>
  generateRamp(colour, { count: 3, anchor: 1, hueShift });

// Silhouettes ----------------------------------------------------------------------------------
// `M` the main colour, `*` its shine, other letters parts (see each drawing's ramps).

/** Sky battles: a chest (`C`) on a floating island, grass (`M`) on dirt (`D`); no shine, to keep to ten colours. */
const CARD_SKY_BATTLES: Silhouette = [
  '................',
  '................',
  '................',
  '........CCCC....',
  '........CCCC....',
  '........CCCC....',
  '.MMMMMMMMMMMMMM.',
  '.MMMMMMMMMMMMMM.',
  '.DDDDDDDDDDDDDD.',
  '..DDDDDDDDDDDD..',
  '...DDDDDDDDDD...',
  '....DDDDDDDD....',
  '.....DDDDDD.....',
  '......DDDD......',
  '.......DD.......',
  '................',
];

/**
 * Survival games: a chest (`M`) with its iron latch (`L`), an arrow in its lid (`L` its iron
 * shaft, `*` its white fletching).
 */
const CARD_SURVIVAL_GAMES: Silhouette = [
  '................',
  '...........**...',
  '..........*L*...',
  '.........L.*....',
  '........L.......',
  '..MMMMMLMMMMMM..',
  '..MMMMMMMMMMMM..',
  '..MMMMMMMMMMMM..',
  '..MMMMMMMMMMMM..',
  '..MMMMMLLMMMMM..',
  '..MMMMMLLMMMMM..',
  '..MMMMMMMMMMMM..',
  '..MMMMMMMMMMMM..',
  '..MMMMMMMMMMMM..',
  '..MMMMMMMMMMMM..',
  '................',
];

/** UHC: a golden apple (`M`) with its stem (`H`) and leaf (`L`). */
const CARD_UHC: Silhouette = [
  '................',
  '.......H........',
  '.......HLL......',
  '.......HLLL.....',
  '....MMMHMMM.....',
  '...MMMMMMMMM....',
  '..MM*MMMMMMMM...',
  '..M*MMMMMMMMM...',
  '..MMMMMMMMMMM...',
  '..MMMMMMMMMMM...',
  '..MMMMMMMMMMM...',
  '...MMMMMMMMM....',
  '....MMMMMMM.....',
  '.....MM.MM......',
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
  readonly info: CommunityGameSkyArtInfo;
  readonly rows: Silhouette;
  readonly ramps: (context: DrawContext) => SpriteRamps;
}

const entry = (
  id: CommunityGameSkyArtId,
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
    'card_sky_battles',
    'Sky battles card',
    'The Sky battles card of the catalogue',
    GRASS_GREEN,
    CARD_SKY_BATTLES,
    withParts({ D: DIRT_BROWN, C: CHEST_WOOD }, 'D'),
  ),
  entry(
    'card_survival_games',
    'Survival games card',
    'The Survival games card of the catalogue',
    CHEST_WOOD,
    CARD_SURVIVAL_GAMES,
    withParts({ L: LATCH_GREY }, 'L'),
  ),
  entry(
    'card_uhc',
    'UHC card',
    'The UHC card of the catalogue',
    APPLE_GOLD,
    CARD_UHC,
    withParts({ H: HANDLE_BROWN, L: LEAF_GREEN }, 'H'),
  ),
]);

/** The pictures of Sky battles, Survival games and UHC, in {@link COMMUNITY_GAMES_SKY_ART_IDS}' order. */
export const COMMUNITY_GAMES_SKY_ART: readonly CommunityGameSkyArtInfo[] = Object.freeze(
  ENTRIES.map((one) => one.info),
);

function entryOf(id: CommunityGameSkyArtId): Entry {
  const found = ENTRIES.find((one) => one.info.id === id);
  if (found === undefined) throw new Error(`No game type picture ${id}`);
  return found;
}

/** The pixels of one of these pictures. Output is a pure function of the id and the look. */
export function communityGameSkyArtPixels(
  id: CommunityGameSkyArtId,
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
export function communityGameSkyArtPng(
  id: CommunityGameSkyArtId,
  look: CommunityGameArtLook = {},
): Uint8Array {
  const pixels = communityGameSkyArtPixels(id, look);
  return encodePng(pixels.data, pixels.width, pixels.height);
}
