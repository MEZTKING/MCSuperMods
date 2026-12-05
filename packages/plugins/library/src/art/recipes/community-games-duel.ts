/**
 * The picture of batch 3's game type Duels (ADR 0132; plan `docs/PLAN-game-studio.md` section 6c,
 * B885): its catalogue card, drawn by the vanilla-style generator's sprite renderer with the
 * recipes' rules (ADR 0092 D8) as `community-games.ts` draws batch 1's: an item of 16 by 16 with a
 * dark one-pixel outline, lit from the top left, at most ten colours.
 *
 * - **Duels** (`card_duels`): two iron swords crossed, their guards and pommels of gold and their
 *   grips of wood.
 *
 * Like batch 1's, it is a set of its own, not a row of the recipe table (`ART_TABLE`), so the AI
 * helper's prompt does not change. The drawing is the same pure function of its colour, detail
 * and seed as a recipe's, and passes `checkArtRules` as an item.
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

/** The ids of the pictures of Duels, in the catalogue's order. */
export const COMMUNITY_GAMES_DUEL_ART_IDS = Object.freeze(['card_duels'] as const);

/** One picture's id. */
export type CommunityGameDuelArtId = (typeof COMMUNITY_GAMES_DUEL_ART_IDS)[number];

/** What one of these pictures is: batch 1's row, with an id of this set. */
export type CommunityGameDuelArtInfo = Omit<CommunityGameArtInfo, 'id'> & {
  readonly id: CommunityGameDuelArtId;
};

// Colours ------------------------------------------------------------------------------------

const IRON_GREY: Rgb = Object.freeze([196, 198, 204]) as Rgb;
const GUARD_GOLD: Rgb = Object.freeze([226, 180, 56]) as Rgb;

/** Three shades of `colour`, the colour the middle one; the darkest is an outline shade. */
const threeShades = (colour: Rgb, hueShift: number): Ramp =>
  generateRamp(colour, { count: 3, anchor: 1, hueShift });

// Silhouettes ----------------------------------------------------------------------------------
// `M` the main colour, `*` its shine, other letters parts (see the drawing's ramps).

/** Duels: two swords crossed, blades (`M`), guards and pommels (`G`) and grips (`H`); no shine, to keep to ten colours. */
const CARD_DUELS: Silhouette = [
  '................',
  '................',
  '..MM........MM..',
  '...MM......MM...',
  '....MM....MM....',
  '.....MM..MM.....',
  '......MMMM......',
  '.......MM.......',
  '......MMMM......',
  '....GMM..MMG....',
  '.....G....G.....',
  '....H.G..G.H....',
  '...H........H...',
  '..G..........G..',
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
  readonly info: CommunityGameDuelArtInfo;
  readonly rows: Silhouette;
  readonly ramps: (context: DrawContext) => SpriteRamps;
}

const entry = (
  id: CommunityGameDuelArtId,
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
    'card_duels',
    'Duels card',
    'The Duels card of the catalogue',
    IRON_GREY,
    CARD_DUELS,
    withParts({ G: GUARD_GOLD, H: HANDLE_BROWN }, 'H'),
  ),
]);

/** The pictures of Duels, in {@link COMMUNITY_GAMES_DUEL_ART_IDS}' order. */
export const COMMUNITY_GAMES_DUEL_ART: readonly CommunityGameDuelArtInfo[] = Object.freeze(
  ENTRIES.map((one) => one.info),
);

function entryOf(id: CommunityGameDuelArtId): Entry {
  const found = ENTRIES.find((one) => one.info.id === id);
  if (found === undefined) throw new Error(`No game type picture ${id}`);
  return found;
}

/** The pixels of one of these pictures. Output is a pure function of the id and the look. */
export function communityGameDuelArtPixels(
  id: CommunityGameDuelArtId,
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
export function communityGameDuelArtPng(
  id: CommunityGameDuelArtId,
  look: CommunityGameArtLook = {},
): Uint8Array {
  const pixels = communityGameDuelArtPixels(id, look);
  return encodePng(pixels.data, pixels.width, pixels.height);
}
