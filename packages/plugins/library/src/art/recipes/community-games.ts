/**
 * The pictures of the Game and map Studio's first four game types (ADR 0132; plan
 * `docs/PLAN-game-studio.md` B733), drawn by the vanilla-style generator's sprite renderer with
 * the recipes' rules (ADR 0092 D8): items of 16 by 16 with a dark one-pixel outline, lit from
 * the top left, at most ten colours each.
 *
 * - **Heart** (`heart`): the Lifesteal Heart item, a plump heart with a glint at its top left.
 * - **Revive beacon** (`revive_beacon`): a glass box with a pale core and a beam rising from it,
 *   on a dark base.
 * - **Generator mark** (`generator_mark`): an ingot on a stone plate, for the
 *   places a Bed Wars-style game drops resources.
 * - **Cards** (`card_lifesteal`, `card_manhunt`, `card_bed_wars`, `card_spleef`): the catalogue's
 *   pictures: a cracked heart, a compass whose needle points away, a bed, and a shovel over a
 *   snow floor with a hole.
 *
 * These are a set of their own, not rows of the recipe table (`ART_TABLE`): the table's ids are
 * the AI helper's `create_texture` recipes and its prompt's texture rows, so a new row there
 * changes the helper's prompt (a brief of its own). Each drawing is the same pure function of
 * its colour, detail and seed as a recipe's, and passes `checkArtRules` as an item.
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
import { itemRamps, sharedOutline } from './items';

/** The game type pictures, in the order the brief names them. */
export const COMMUNITY_GAME_ART_IDS = Object.freeze([
  'heart',
  'revive_beacon',
  'generator_mark',
  'card_lifesteal',
  'card_manhunt',
  'card_bed_wars',
  'card_spleef',
] as const);

/** One game type picture's id. */
export type CommunityGameArtId = (typeof COMMUNITY_GAME_ART_IDS)[number];

/** What a game type picture is and how it is drawn by default. */
export interface CommunityGameArtInfo {
  readonly id: CommunityGameArtId;
  /** The picture in words. */
  readonly label: string;
  /** What uses it. */
  readonly use: string;
  /** Always an item picture: 16 by 16, one frame, outlined, not tiling. */
  readonly kind: 'item';
  readonly width: 16;
  readonly height: 16;
  readonly frames: 1;
  readonly tiles: false;
  readonly outline: true;
  /** The main colour it is drawn in unless another is asked. */
  readonly colour: Rgb;
}

/** A look of a game type picture: its colour, detail and variation. */
export interface CommunityGameArtLook {
  /** The main colour; defaults to the picture's own. */
  readonly colour?: Rgb | undefined;
  /** How much shade noise; defaults to `normal`. */
  readonly detail?: ArtDetail | undefined;
  /** The variation; the same look always gives the same bytes. Defaults to 0. */
  readonly seed?: number | undefined;
}

// Colours ------------------------------------------------------------------------------------

const HEART_RED: Rgb = Object.freeze([204, 44, 52]) as Rgb;
const BEACON_CYAN: Rgb = Object.freeze([96, 206, 214]) as Rgb;
const GOLD: Rgb = Object.freeze([226, 176, 52]) as Rgb;
const IRON_GREY: Rgb = Object.freeze([150, 152, 160]) as Rgb;
const BED_RED: Rgb = Object.freeze([186, 48, 48]) as Rgb;
const DIAMOND_CYAN: Rgb = Object.freeze([84, 214, 200]) as Rgb;

/** A pale core, pillow or face: an off-white below the lightness limit. */
const PALE: Rgb = Object.freeze([226, 230, 222]) as Rgb;
/** Snow: a cool off-white. */
const SNOW: Rgb = Object.freeze([214, 224, 236]) as Rgb;
/** The beacon's base: a dark violet stone. */
const DARK_STONE: Rgb = Object.freeze([74, 58, 96]) as Rgb;
/** The generator's plate: a plain grey stone. */
const PLATE_GREY: Rgb = Object.freeze([128, 128, 132]) as Rgb;
/** The compass needle's tip. */
const NEEDLE_RED: Rgb = Object.freeze([206, 52, 44]) as Rgb;

/** Three shades of `colour`, the colour the middle one; the darkest is an outline shade. */
const threeShades = (colour: Rgb, hueShift: number): Ramp =>
  generateRamp(colour, { count: 3, anchor: 1, hueShift });

// Silhouettes ----------------------------------------------------------------------------------
// `M` the main colour, `*` its shine, other letters parts (see each drawing's ramps).

/** The Heart: a plump heart with a glint. */
const HEART: Silhouette = [
  '................',
  '................',
  '..MMMM....MMMM..',
  '.MMMMMM..MMMMMM.',
  '.MM*MMMMMMMMMMM.',
  '.M*MMMMMMMMMMMM.',
  '.MMMMMMMMMMMMMM.',
  '.MMMMMMMMMMMMMM.',
  '..MMMMMMMMMMMM..',
  '...MMMMMMMMMM...',
  '....MMMMMMMM....',
  '.....MMMMMM.....',
  '......MMMM......',
  '.......MM.......',
  '................',
  '................',
];

/** The Revive beacon: glass (`M`), a pale core and beam (`L`), a dark base (`B`). */
const REVIVE_BEACON: Silhouette = [
  '................',
  '.......LL.......',
  '.......LL.......',
  '..MMMMMLLMMMMM..',
  '..MMMMMLLMMMMM..',
  '..MMMMLLLLMMMM..',
  '..MMMLLLLLLMMM..',
  '..MMMLLLLLLMMM..',
  '..MMMMLLLLMMMM..',
  '..MMMMMLLMMMMM..',
  '..MMMMMMMMMMMM..',
  '..BBBBBBBBBBBB..',
  '.BBBBBBBBBBBBBB.',
  '.BBBBBBBBBBBBBB.',
  '................',
  '................',
];

/** The generator mark: an ingot (`M`) on a stone plate (`P`). */
const GENERATOR_MARK: Silhouette = [
  '................',
  '................',
  '................',
  '.....MMMMMM.....',
  '....MMMMMMMM....',
  '...MMMMMMMMMM...',
  '...MMMMMMMMMM...',
  '...MMMMMMMMMM...',
  '................',
  '..PPPPPPPPPPPP..',
  '.PPPPPPPPPPPPPP.',
  '.PPPPPPPPPPPPPP.',
  '..PPPPPPPPPPPP..',
  '................',
  '................',
  '................',
];

/** The Lifesteal card: the heart cracked down the middle (the crack takes the outline). */
const CARD_LIFESTEAL: Silhouette = [
  '................',
  '................',
  '..MMMM....MMMM..',
  '.MMMMMM..MMMMMM.',
  '.MM*MMM.MMMMMMM.',
  '.M*MMMMM.MMMMMM.',
  '.MMMMMM.MMMMMMM.',
  '.MMMMMMM.MMMMMM.',
  '..MMMMM.MMMMMM..',
  '...MMMMM.MMMM...',
  '....MMM.MMMM....',
  '.....MMM.MM.....',
  '......M.MM......',
  '.......MM.......',
  '................',
  '................',
];

/**
 * The Manhunt card: a compass, its case and the needle's back half in the main colour (`M`), a
 * pale face (`F`) and the needle's red tip (`N`) pointing up and away.
 */
const CARD_MANHUNT: Silhouette = [
  '................',
  '.......MM.......',
  '.....MMMMMM.....',
  '...MMFFFFFFMM...',
  '...MFFFFFFFFM...',
  '..MFFFFFFFNFFM..',
  '..MFFFFFFNNFFM..',
  '..MFFFFFNNFFFM..',
  '..MFFFFMNFFFFM..',
  '..MFFFMMFFFFFM..',
  '..MFFMMFFFFFFM..',
  '...MFFFFFFFFM...',
  '...MMFFFFFFMM...',
  '.....MMMMMM.....',
  '................',
  '................',
];

/** The Bed Wars-style card: a bed, its blanket (`M`), pillow (`P`) and wooden frame (`H`). */
const CARD_BED_WARS: Silhouette = [
  '................',
  '................',
  '................',
  '.HH.............',
  '.HH.............',
  '.HHPPPP.........',
  '.HHPPPPMMMMMMMM.',
  '.HHMMMMMMMMMMMM.',
  '.HHMMMMMMMMMMMM.',
  '.HHMMMMMMMMMMMM.',
  '.HHHHHHHHHHHHHH.',
  '.HH..........HH.',
  '.HH..........HH.',
  '................',
  '................',
  '................',
];

/** The Spleef card: a shovel, its blade (`M`) and handle (`H`), over a snow floor (`S`) with a hole. */
const CARD_SPLEEF: Silhouette = [
  '................',
  '............H...',
  '...........HH...',
  '..........HH....',
  '.........HH.....',
  '........HH......',
  '....MMMHH.......',
  '...MMMMM........',
  '..MMMMM.........',
  '..MMMM..........',
  '..MMM...........',
  '................',
  '.SSSSS...SSSSSS.',
  '.SSSSS...SSSSSS.',
  '.SSSSS...SSSSSS.',
  '................',
];

// Ramps ----------------------------------------------------------------------------------------

/** The main colour alone, with its shine. */
const plainRamps = (context: DrawContext): SpriteRamps => {
  const { material, shine } = itemRamps(context);
  return { material, shine, parts: {} };
};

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
  readonly info: CommunityGameArtInfo;
  readonly rows: Silhouette;
  readonly ramps: (context: DrawContext) => SpriteRamps;
}

const entry = (
  id: CommunityGameArtId,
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
  entry('heart', 'Heart', 'The Lifesteal Heart item', HEART_RED, HEART, plainRamps),
  entry(
    'revive_beacon',
    'Revive beacon',
    'The Lifesteal revive item',
    BEACON_CYAN,
    REVIVE_BEACON,
    withParts({ L: PALE, B: DARK_STONE }, 'M'),
  ),
  entry(
    'generator_mark',
    'Generator mark',
    "A Bed Wars-style game's generator places",
    GOLD,
    GENERATOR_MARK,
    withParts({ P: PLATE_GREY }, 'P'),
  ),
  entry(
    'card_lifesteal',
    'Lifesteal card',
    'The Lifesteal card of the catalogue',
    HEART_RED,
    CARD_LIFESTEAL,
    plainRamps,
  ),
  entry(
    'card_manhunt',
    'Manhunt card',
    'The Manhunt card of the catalogue',
    IRON_GREY,
    CARD_MANHUNT,
    withParts({ F: PALE, N: NEEDLE_RED }, 'F'),
  ),
  entry(
    'card_bed_wars',
    'Bed Wars-style card',
    'The Bed Wars-style card of the catalogue',
    BED_RED,
    CARD_BED_WARS,
    withParts({ P: PALE, H: HANDLE_BROWN }, 'H'),
  ),
  entry(
    'card_spleef',
    'Spleef card',
    'The Spleef card of the catalogue',
    DIAMOND_CYAN,
    CARD_SPLEEF,
    withParts({ H: HANDLE_BROWN, S: SNOW }, 'H'),
  ),
]);

/** The game type pictures' rows, in {@link COMMUNITY_GAME_ART_IDS}' order. */
export const COMMUNITY_GAME_ART: readonly CommunityGameArtInfo[] = Object.freeze(
  ENTRIES.map((one) => one.info),
);

function entryOf(id: CommunityGameArtId): Entry {
  const found = ENTRIES.find((one) => one.info.id === id);
  if (found === undefined) throw new Error(`No game type picture ${id}`);
  return found;
}

/** The pixels of a game type picture. Output is a pure function of the id and the look. */
export function communityGameArtPixels(
  id: CommunityGameArtId,
  look: CommunityGameArtLook = {},
): ArtPixels {
  const { info, rows, ramps } = entryOf(id);
  const context: DrawContext = {
    colour: look.colour ?? info.colour,
    accent: undefined,
    finish: undefined,
    noise: DETAIL_NOISE[look.detail ?? 'normal'] ?? 1,
    seed: Math.trunc(look.seed ?? 0) >>> 0,
    hueShift: ART_HUE_SHIFT,
  };
  const image: ArtImage = drawSprite(rows, ramps(context), {
    seed: hashSeed(`community_${id}`, context.seed),
    noise: context.noise,
  });
  return { width: image.width, height: image.height, frames: 1, data: image.data };
}

/** A byte-stable PNG of a game type picture. */
export function communityGameArtPng(
  id: CommunityGameArtId,
  look: CommunityGameArtLook = {},
): Uint8Array {
  const pixels = communityGameArtPixels(id, look);
  return encodePng(pixels.data, pixels.width, pixels.height);
}
