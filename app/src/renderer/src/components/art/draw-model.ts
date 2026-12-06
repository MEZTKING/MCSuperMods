/**
 * The model of the Draw dialog (ADR 0092 D9 as amended by ADR 0141 D5): the Blockloom recipes
 * that fit a field (a 16 by 16 block face, `drawable.ts`), the best guess from the field's name,
 * six variations per page, the look the user is choosing and the drawing itself. Blockloom is the
 * only drawer: no skins, coats or style choice. Pure: no DOM, no Node APIs. Only the Draw dialog
 * imports this module, so the drawing code stays in the dialog's lazy chunk.
 *
 * @packageDocumentation
 */

import {
  ART_RECIPE_INFO,
  type ArtDetail,
  type ArtRecipeId,
  type ArtRecipeInfo,
  artFramePngs,
  artPixels,
  blockloomDraws,
  type Rgb,
} from '@msm/plugin-library';
import { SURPRISE_THEMES } from '../../surprise/themes';
import { blockloomRecipesFor, type DrawField } from './drawable';

export type { DrawField } from './drawable';
export { guessRecipe } from './drawable';

/** A drawn picture: every frame as a PNG and as RGBA pixels, each `width` by `height`. */
export interface DrawnPicture {
  readonly width: number;
  readonly height: number;
  readonly pngs: readonly Uint8Array[];
  readonly rgba: readonly Uint8Array[];
}

/** How many variations a page shows; **New looks** moves on by this many seeds (D11). */
export const VARIATIONS_PER_PAGE = 6;

/** One thing the dialog can draw: a Blockloom recipe. */
export interface DrawOption {
  /** The recipe id. */
  readonly id: string;
  /** In words, for the tile. */
  readonly label: string;
  readonly width: number;
  readonly height: number;
  readonly frames: number;
  /** 2 when it takes a second colour. */
  readonly colours: 1 | 2;
  /** The finishes Blockloom draws it in; the first is the default. */
  readonly finishes: readonly string[];
}

function optionOf(info: ArtRecipeInfo, finish: string | undefined): DrawOption {
  const finishes = info.finishes.filter((entry) => blockloomDraws(info.id, entry));
  return {
    id: info.id,
    label: info.label,
    width: info.width,
    height: info.height,
    frames: info.frames,
    colours: info.colours,
    // The field's own finish first, when Blockloom draws the recipe in it.
    finishes:
      finish !== undefined && finishes.includes(finish)
        ? [finish, ...finishes.filter((entry) => entry !== finish)]
        : finishes,
  };
}

/**
 * What a field may draw, best first: the Blockloom recipes of a 16 by 16 block face, the guess
 * from its name first (`blockloomRecipesFor`); nothing for any other field.
 */
export function drawOptions(
  field: DrawField,
  recipes: readonly ArtRecipeInfo[] = ART_RECIPE_INFO,
): DrawOption[] {
  const byId = new Map(recipes.map((info) => [info.id, info] as const));
  return blockloomRecipesFor(
    field,
    recipes.map((info) => info.id),
  ).flatMap((id) => {
    const info = byId.get(id as ArtRecipeId);
    return info === undefined ? [] : [optionOf(info, field.finish)];
  });
}

/** The look the dialog is choosing (ADR 0092 D9); nothing of it is stored in the project. */
export interface DrawState {
  /** The option's id ({@link DrawOption.id}). */
  readonly option: string;
  readonly colour: Rgb;
  /** The second colour; undefined: the recipe's own. */
  readonly accent: Rgb | undefined;
  /** One of the option's finishes; undefined: its first. */
  readonly finish: string | undefined;
  readonly detail: ArtDetail;
  /** The page of variations: seeds `page * 6` to `page * 6 + 5`. */
  readonly page: number;
  /** The chosen variation on the page (0 to 5). */
  readonly selected: number;
  /**
   * **Describe it** (ADR 0135 D4, D6): words such as "mossy cobblestone with cyan crystals",
   * read by Blockloom for the block pictures it draws; empty for none.
   */
  readonly description: string;
}

/** The ten Surprise me theme colours (ADR 0086 D2): each theme's main colour, with its word. */
export const THEME_SWATCHES: readonly { readonly word: string; readonly hex: string }[] =
  Object.freeze(SURPRISE_THEMES.map((theme) => ({ word: theme.word, hex: theme.colours[0] })));

/** The first look of a field: its best option, the thing's colour or the first theme's. */
export function initialDrawState(options: readonly DrawOption[], colour?: Rgb): DrawState {
  return {
    option: options[0]?.id ?? '',
    colour: colour ?? hexToRgb(THEME_SWATCHES[0]?.hex ?? '#c41c34') ?? [196, 28, 52],
    accent: undefined,
    finish: undefined,
    detail: 'normal',
    page: 0,
    selected: 0,
    description: '',
  };
}

/** A change to the look; any change but a pick keeps the page and the chosen variation. */
export type DrawAction =
  | { type: 'option'; option: string }
  | { type: 'colour'; colour: Rgb }
  | { type: 'accent'; accent: Rgb | undefined }
  | { type: 'finish'; finish: string }
  | { type: 'detail'; detail: ArtDetail }
  | { type: 'description'; description: string }
  | { type: 'new-looks' }
  | { type: 'select'; index: number };

/** The look after `action`. **New looks** shows the next six seeds and chooses the first. */
export function drawReducer(state: DrawState, action: DrawAction): DrawState {
  switch (action.type) {
    case 'option':
      return { ...state, option: action.option, finish: undefined, accent: undefined };
    case 'colour':
      return { ...state, colour: action.colour };
    case 'accent':
      return { ...state, accent: action.accent };
    case 'finish':
      return { ...state, finish: action.finish };
    case 'detail':
      return { ...state, detail: action.detail };
    case 'description':
      return { ...state, description: action.description };
    case 'new-looks':
      return { ...state, page: state.page + 1, selected: 0 };
    case 'select':
      return {
        ...state,
        selected: Math.max(0, Math.min(VARIATIONS_PER_PAGE - 1, Math.trunc(action.index))),
      };
  }
}

/** The six seeds of a page: `page * 6` to `page * 6 + 5` (ADR 0092 D11). */
export function pageSeeds(page: number): number[] {
  return Array.from({ length: VARIATIONS_PER_PAGE }, (_, index) => page * 6 + index);
}

/** The seed of the chosen variation. */
export function selectedSeed(state: DrawState): number {
  return state.page * VARIATIONS_PER_PAGE + state.selected;
}

/**
 * Whether the dialog offers **Describe it** for `option` in `finish` (ADR 0135 D6): every
 * recipe it shows, since Blockloom draws them all (a finish it does not draw, such as a rough
 * storage block, never reaches the dialog).
 */
export function describes(option: DrawOption | undefined, finish?: string): boolean {
  return option !== undefined && blockloomDraws(option.id, finish ?? option.finishes[0]);
}

/**
 * Draws `option` in the look with `seed`: every frame's PNG and RGBA pixels, through
 * `artFramePngs` and `artPixels` with the look's description (Blockloom, ADR 0141 D3); the same
 * look and seed always give the same bytes.
 */
export function drawPicture(option: DrawOption, state: DrawState, seed: number): DrawnPicture {
  const base = {
    colour: state.colour,
    ...(state.accent === undefined ? {} : { accent: state.accent }),
    detail: state.detail,
    seed,
  };
  const description = state.description.trim();
  const finish = state.finish ?? option.finishes[0];
  const look = {
    ...base,
    recipe: option.id as ArtRecipeId,
    ...(finish === undefined ? {} : { finish }),
    ...(description === '' ? {} : { description }),
  };
  const pixels = artPixels(look);
  const size = pixels.width * pixels.height * 4;
  return {
    width: pixels.width,
    height: pixels.height,
    pngs: artFramePngs(look),
    rgba: Array.from({ length: pixels.frames }, (_, frame) =>
      pixels.data.slice(frame * size, (frame + 1) * size),
    ),
  };
}

/** A finish id in words: `metal` is "Metal", `deep_slate` "Deep slate". */
export function finishLabel(finish: string): string {
  const words = finish.replaceAll('_', ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** The detail levels in words (ADR 0092 D9). */
export const DETAIL_LABELS: Readonly<Record<ArtDetail, string>> = Object.freeze({
  smooth: 'Smooth',
  normal: 'Normal',
  rough: 'Rough',
});

/** `#rrggbb` as a colour, or `null`. */
export function hexToRgb(hex: string): Rgb | null {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (match === null) return null;
  const value = Number.parseInt(match[1] as string, 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

/** A colour as `#rrggbb`. */
export function rgbToHex(colour: Rgb): string {
  return `#${colour.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;
}

/** A PNG as a `data:` URL for a thumbnail. */
export function pngUrl(bytes: Uint8Array): string {
  let binary = '';
  for (let index = 0; index < bytes.length; index += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  }
  return `data:image/png;base64,${btoa(binary)}`;
}
