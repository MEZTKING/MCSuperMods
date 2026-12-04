/**
 * The pictures of batch 2's game types TNT run, Parkour and Murder mystery (ADR 0132; plan
 * `docs/PLAN-game-studio.md` B747): their catalogue cards, drawn by the vanilla-style generator's
 * sprite renderer with the recipes' rules (ADR 0092 D8) as `community-games.ts` draws batch 1's:
 * items of 16 by 16 with a dark one-pixel outline, lit from the top left, at most ten colours
 * each.
 *
 * - **TNT run** (`card_tnt_run`): two red floors, a hole in the top one and the block that was
 *   there falling through it.
 * - **Parkour** (`card_parkour`): three blocks climbing to the right, a flag on the last.
 * - **Murder mystery** (`card_murder_mystery`): a knife, its blade up to the right, with a
 *   wooden guard and handle.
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

/** The ids of the pictures of TNT run, Parkour and Murder mystery, in the catalogue's order. */
export const COMMUNITY_GAMES_RUN_ART_IDS = Object.freeze([
  'card_tnt_run',
  'card_parkour',
  'card_murder_mystery',
] as const);

/** One picture's id. */
export type CommunityGameRunArtId = (typeof COMMUNITY_GAMES_RUN_ART_IDS)[number];

/** What one of these pictures is: batch 1's row, with an id of this set. */
export type CommunityGameRunArtInfo = Omit<CommunityGameArtInfo, 'id'> & {
  readonly id: CommunityGameRunArtId;
};

// Colours ------------------------------------------------------------------------------------

const FLOOR_RED: Rgb = Object.freeze([192, 58, 48]) as Rgb;
const SPARK_YELLOW: Rgb = Object.freeze([236, 196, 72]) as Rgb;
const STEP_LIME: Rgb = Object.freeze([112, 184, 60]) as Rgb;
const POLE_GREY: Rgb = Object.freeze([140, 140, 146]) as Rgb;
const FLAG_WHITE: Rgb = Object.freeze([222, 222, 212]) as Rgb;
const BLADE_GREY: Rgb = Object.freeze([184, 188, 196]) as Rgb;

/** Three shades of `colour`, the colour the middle one; the darkest is an outline shade. */
const threeShades = (colour: Rgb, hueShift: number): Ramp =>
  generateRamp(colour, { count: 3, anchor: 1, hueShift });

// Silhouettes ----------------------------------------------------------------------------------
// `M` the main colour, `*` its shine, other letters parts (see each drawing's ramps).

/** TNT run: two floors (`M`), a hole in the top one and its block (`S`) falling through. */
const CARD_TNT_RUN: Silhouette = [
  '................',
  '................',
  '................',
  '.MMMMMM...MMMMM.',
  '.M*MMMM...M*MMM.',
  '.MMMMMM...MMMMM.',
  '.......SSS......',
  '.......SSS......',
  '.......SSS......',
  '................',
  '.MMMMMMMMMMMMMM.',
  '.M*MMMMMMMMMMMM.',
  '.MMMMMMMMMMMMMM.',
  '................',
  '................',
  '................',
];

/**
 * Parkour: three blocks (`M`) climbing to the right, a white flag (`F`) on a grey pole (`P`) on the last; no
 * shine, to keep to ten colours.
 */
const CARD_PARKOUR: Silhouette = [
  '................',
  '..........PFFF..',
  '..........PFFF..',
  '..........P.....',
  '..........P.....',
  '.........MMM....',
  '.........MMM....',
  '.........MMM....',
  '................',
  '.....MMM........',
  '.....MMM........',
  '.....MMM........',
  '................',
  '.MMM............',
  '.MMM............',
  '.MMM............',
];

/** Murder mystery: a knife's blade (`M`) up to the right, its guard and handle (`H`). */
const CARD_MURDER_MYSTERY: Silhouette = [
  '................',
  '.............MM.',
  '............M*M.',
  '...........M*M..',
  '..........M*M...',
  '.........M*M....',
  '........M*M.....',
  '.......MMM......',
  '....H.MMM.......',
  '.....HMM........',
  '.....HHH........',
  '....HH..H.......',
  '...HH...........',
  '..HH............',
  '.HH.............',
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
  readonly info: CommunityGameRunArtInfo;
  readonly rows: Silhouette;
  readonly ramps: (context: DrawContext) => SpriteRamps;
}

const entry = (
  id: CommunityGameRunArtId,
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
    'card_tnt_run',
    'TNT run card',
    'The TNT run card of the catalogue',
    FLOOR_RED,
    CARD_TNT_RUN,
    withParts({ S: SPARK_YELLOW }, 'S'),
  ),
  entry(
    'card_parkour',
    'Parkour card',
    'The Parkour card of the catalogue',
    STEP_LIME,
    CARD_PARKOUR,
    withParts({ F: FLAG_WHITE, P: POLE_GREY }, 'P'),
  ),
  entry(
    'card_murder_mystery',
    'Murder mystery card',
    'The Murder mystery card of the catalogue',
    BLADE_GREY,
    CARD_MURDER_MYSTERY,
    withParts({ H: HANDLE_BROWN }, 'H'),
  ),
]);

/** The pictures of TNT run, Parkour and Murder mystery, in {@link COMMUNITY_GAMES_RUN_ART_IDS}' order. */
export const COMMUNITY_GAMES_RUN_ART: readonly CommunityGameRunArtInfo[] = Object.freeze(
  ENTRIES.map((one) => one.info),
);

function entryOf(id: CommunityGameRunArtId): Entry {
  const found = ENTRIES.find((one) => one.info.id === id);
  if (found === undefined) throw new Error(`No game type picture ${id}`);
  return found;
}

/** The pixels of one of these pictures. Output is a pure function of the id and the look. */
export function communityGameRunArtPixels(
  id: CommunityGameRunArtId,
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
export function communityGameRunArtPng(
  id: CommunityGameRunArtId,
  look: CommunityGameArtLook = {},
): Uint8Array {
  const pixels = communityGameRunArtPixels(id, look);
  return encodePng(pixels.data, pixels.width, pixels.height);
}
