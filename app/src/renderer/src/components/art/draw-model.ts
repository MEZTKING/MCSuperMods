/**
 * The model of the Draw dialog (ADR 0092 D9 as amended by ADR 0141 D5, ADR 0140 D2, D3, D6):
 * the Blockloom recipes that fit a field (a 16 by 16 block face, `drawable.ts`), the best guess
 * from the field's name, **eight** variants a page, the look the user is choosing, the drawing
 * itself, **I like this** (picks), **More like these** and **Match my picture**. Blockloom is the
 * only drawer; since B955 it also paints a mob's skin on its model's layout, its coats as the
 * finishes. Pure: no DOM, no Node APIs. Only the Draw dialog
 * imports this module, so the drawing code and My style's functions stay in the dialog's lazy
 * chunk.
 *
 * A page is drawn on one of two bases ({@link DrawBasis}):
 *
 * - **plain** (My style off): seeds `page * 8` to `page * 8 + 7` in the look as set, so the
 *   first page is today's six pictures and two more (ADR 0140 D2, the exit line of B947);
 * - **style**: the library's `drawVariants` over a style: one as described, four near it and
 *   three something different. The style is My style when it is on (or for **Draw again with my
 *   style**), or, after **More like these**, a style made of the pictures liked in this dialog
 *   only. The style a page is drawn with is a snapshot taken when the page is made, so liking a
 *   picture never reshuffles the page under the pointer.
 *
 * @packageDocumentation
 */

import {
  ART_RECIPE_INFO,
  type ArtDetail,
  type ArtNote,
  type ArtRecipeId,
  type ArtRecipeInfo,
  artSkinPixels,
  artVariantFramePngs,
  artVariantPixels,
  blockloomDraws,
  blockloomDrawsFace,
  encodePng,
  isShapeNote,
  MOB_SKIN_COATS,
  MOB_SKIN_RECIPE,
  type MobSkinLayout,
  minecraftArt,
  type Rgb,
} from '@msm/plugin-library';
import { SURPRISE_THEMES } from '../../surprise/themes';
import { BLOCKLOOM_CANT_DRAW, blockloomRecipesFor, type DrawField } from './drawable';

export type { DrawField } from './drawable';
export { guessRecipe } from './drawable';

type ArtKnobs = minecraftArt.ArtKnobs;
type ArtPalette = minecraftArt.ArtPalette;
type ArtPick = minecraftArt.ArtPick;
type ArtStyle = minecraftArt.ArtStyle;
type ArtVariantRole = minecraftArt.ArtVariantRole;
type TasteLook = minecraftArt.TasteLook;

/** A drawn picture: every frame as a PNG and as RGBA pixels, each `width` by `height`. */
export interface DrawnPicture {
  readonly width: number;
  readonly height: number;
  readonly pngs: readonly Uint8Array[];
  readonly rgba: readonly Uint8Array[];
}

/**
 * How many variants a page shows (ADR 0140 D2: eight, was six); **New looks** and **More like
 * these** move on by one page.
 */
export const VARIATIONS_PER_PAGE = minecraftArt.VARIANTS_PER_PAGE;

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
  /** A mob skin's layout (B955): the model's boxes and texture size. */
  readonly skin?: MobSkinLayout;
}

/** The words of a mob skin's tile. */
export const MOB_SKIN_LABEL = 'Mob skin';

/** The one option of a mob's skin field: the coat on the model's layout, coats as finishes. */
function skinOption(skin: MobSkinLayout): DrawOption {
  return {
    id: MOB_SKIN_RECIPE,
    label: MOB_SKIN_LABEL,
    width: skin.width,
    height: skin.height,
    frames: 1,
    colours: 2,
    finishes: MOB_SKIN_COATS,
    skin,
  };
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
  if (field.skin !== undefined) return [skinOption(field.skin)];
  const byId = new Map(recipes.map((info) => [info.id, info] as const));
  return blockloomRecipesFor(
    field,
    recipes.map((info) => info.id),
  ).flatMap((id) => {
    const info = byId.get(id as ArtRecipeId);
    return info === undefined ? [] : [optionOf(info, field.finish)];
  });
}

/**
 * What a page is drawn from: the look as set (`plain`), or `drawVariants` over a style
 * snapshot (`style`; `more` when it is the style of the pictures liked in this dialog).
 */
export type DrawBasis =
  | { readonly kind: 'plain' }
  | { readonly kind: 'style'; readonly style: ArtStyle; readonly more?: true };

/** The plain basis. */
export const PLAIN_BASIS: DrawBasis = Object.freeze({ kind: 'plain' });

/**
 * **Draw again with my style** (ADR 0140 D8): what a picture's note says about the picture in
 * the field, so the dialog starts from it.
 */
export interface DrawAgain {
  /** The recipe to start on, when the note names one the field offers. */
  readonly option?: string | undefined;
  /** The knobs the picture was drawn with (a `blockloom` note that records them). */
  readonly knobs?: ArtKnobs | undefined;
  /** MSM's seed of the picture. */
  readonly seed?: number | undefined;
  /** The palette mapped onto it (Match my picture). */
  readonly palette?: ArtPalette | undefined;
  /** The colour it was drawn in, as near as the note tells. */
  readonly colour?: Rgb | undefined;
  /** One plain sentence about where the dialog starts from. */
  readonly words: string;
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
  /** The page of variants: seeds from `page * 8`. */
  readonly page: number;
  /** The chosen variant on the page (0 to 7). */
  readonly selected: number;
  /**
   * **Describe it** (ADR 0135 D4, D6): words such as "mossy cobblestone with cyan crystals",
   * read by Blockloom for the block pictures it draws; empty for none.
   */
  readonly description: string;
  /** What the page is drawn from. */
  readonly basis: DrawBasis;
  /** The pictures liked in this dialog (**I like this**), oldest first. */
  readonly liked: readonly ArtPick[];
  /** **Match my picture**'s colours (ADR 0140 D6), darkest first; undefined: none. */
  readonly palette: ArtPalette | undefined;
  /** The knobs and seed of the picture drawn again; undefined: a new drawing. */
  readonly again: Pick<DrawAgain, 'knobs' | 'seed'> | undefined;
}

/** The ten Surprise me theme colours (ADR 0086 D2): each theme's main colour, with its word. */
export const THEME_SWATCHES: readonly { readonly word: string; readonly hex: string }[] =
  Object.freeze(SURPRISE_THEMES.map((theme) => ({ word: theme.word, hex: theme.colours[0] })));

/**
 * The first look of a field: its best option, the thing's colour or the first theme's; given
 * `again`, the picture's recipe, colour, knobs, seed and palette where the note tells them.
 */
export function initialDrawState(
  options: readonly DrawOption[],
  colour?: Rgb,
  again?: DrawAgain,
): DrawState {
  const option =
    again?.option !== undefined && options.some((entry) => entry.id === again.option)
      ? again.option
      : (options[0]?.id ?? '');
  const palette =
    again?.palette !== undefined && again.palette.length > 0 ? again.palette : undefined;
  const drawnAgain =
    again === undefined || (again.knobs === undefined && again.seed === undefined)
      ? undefined
      : {
          ...(again.knobs === undefined ? {} : { knobs: again.knobs }),
          ...(again.seed === undefined ? {} : { seed: again.seed }),
        };
  return {
    option,
    colour:
      again?.colour ??
      colour ??
      hexToRgb(THEME_SWATCHES[0]?.hex ?? '#c41c34') ??
      ([196, 28, 52] as Rgb),
    accent: undefined,
    finish: undefined,
    detail: 'normal',
    page: 0,
    selected: 0,
    description: '',
    basis: PLAIN_BASIS,
    liked: [],
    palette,
    again: drawnAgain,
  };
}

/** A change to the look; any change but a pick keeps the page and the chosen variant. */
export type DrawAction =
  | { type: 'option'; option: string }
  | { type: 'colour'; colour: Rgb }
  | { type: 'accent'; accent: Rgb | undefined }
  | { type: 'finish'; finish: string }
  | { type: 'detail'; detail: ArtDetail }
  | { type: 'description'; description: string }
  /** The next page; on `basis` when given (My style's snapshot), else plain. */
  | { type: 'new-looks'; basis?: DrawBasis }
  /** The next page around the pictures liked in this dialog. */
  | { type: 'more-like-these' }
  /** The basis of this page (My style's snapshot once it has loaded). */
  | { type: 'basis'; basis: DrawBasis }
  /** **I like this** on or off for a picture. */
  | { type: 'like'; pick: ArtPick }
  | { type: 'palette'; palette: ArtPalette | undefined }
  | { type: 'select'; index: number };

/** Whether two picks are the same picture (recipe, knobs and palette). */
export function samePick(a: ArtPick, b: ArtPick): boolean {
  return (
    a.recipe === b.recipe &&
    JSON.stringify(a.knobs) === JSON.stringify(b.knobs) &&
    JSON.stringify(a.palette ?? []) === JSON.stringify(b.palette ?? [])
  );
}

/** Whether `pick` is liked in this dialog. */
export function isLiked(state: DrawState, pick: ArtPick): boolean {
  return state.liked.some((entry) => samePick(entry, pick));
}

/** A style of the pictures liked in this dialog only, for **More like these**. */
export function likedStyle(liked: readonly ArtPick[]): ArtStyle {
  return liked.reduce(
    (style, pick) => minecraftArt.addPick(style, pick),
    minecraftArt.emptyArtStyle(),
  );
}

/**
 * The look after `action`. **New looks** shows the next page and chooses the first; **More
 * like these** too, drawn around the liked pictures.
 */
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
      return { ...state, page: state.page + 1, selected: 0, basis: action.basis ?? PLAIN_BASIS };
    case 'more-like-these':
      if (state.liked.length === 0) return state;
      return {
        ...state,
        page: state.page + 1,
        selected: 0,
        basis: { kind: 'style', style: likedStyle(state.liked), more: true },
      };
    case 'basis':
      return { ...state, basis: action.basis };
    case 'like':
      return {
        ...state,
        liked: isLiked(state, action.pick)
          ? state.liked.filter((entry) => !samePick(entry, action.pick))
          : [...state.liked, action.pick],
      };
    case 'palette':
      return {
        ...state,
        palette:
          action.palette === undefined || action.palette.length === 0 ? undefined : action.palette,
      };
    case 'select':
      return {
        ...state,
        selected: Math.max(0, Math.min(VARIATIONS_PER_PAGE - 1, Math.trunc(action.index))),
      };
  }
}

/** The eight seeds of a plain page: `page * 8` to `page * 8 + 7` (ADR 0092 D11, ADR 0140 D2). */
export function pageSeeds(page: number): number[] {
  return Array.from(
    { length: VARIATIONS_PER_PAGE },
    (_, index) => page * VARIATIONS_PER_PAGE + index,
  );
}

/** The seed of the chosen variant of a plain page. */
export function selectedSeed(state: DrawState): number {
  return state.page * VARIATIONS_PER_PAGE + state.selected;
}

/**
 * Whether the dialog offers **Describe it** for `option` (ADR 0135 D6): the block faces, whose
 * materials Blockloom's words steer. Items, plants, layers, masks, icons and particles are drawn
 * from their shape and colours alone (core 1.17.0 takes no words for them), so the box is not
 * shown there.
 */
export function describes(option: DrawOption | undefined, finish?: string): boolean {
  return (
    option !== undefined &&
    blockloomDrawsFace(option.id) &&
    blockloomDraws(option.id, finish ?? option.finishes[0])
  );
}

/** The look of `option` in `state` as the taste functions take it. */
export function tasteLook(option: DrawOption, state: DrawState): TasteLook {
  const description = state.description.trim();
  const finish = state.finish ?? option.finishes[0];
  return {
    recipe: option.id,
    colour: state.colour,
    detail: state.detail,
    seed: state.again?.seed ?? 0,
    ...(finish === undefined ? {} : { finish }),
    ...(description === '' ? {} : { description }),
    ...(state.again?.knobs === undefined ? {} : { knobs: state.again.knobs }),
    ...(state.palette === undefined ? {} : { palette: state.palette }),
  };
}

/** One variant of a page: its seed, what it is for, its knobs and palette. */
export interface DrawVariant {
  /** Its place on the page (0 to 7). */
  readonly index: number;
  /** MSM's seed. */
  readonly seed: number;
  /** As described, near or something different; none on a plain page. */
  readonly role?: ArtVariantRole | undefined;
  /** The knobs it is drawn with (on a plain page, the look's own, recorded for a pick). */
  readonly knobs: ArtKnobs;
  readonly palette?: ArtPalette | undefined;
  /** Whether the knobs go to the drawing (a plain page draws the look as it always has). */
  readonly knobbed: boolean;
}

/**
 * The eight variants of the page (ADR 0140 D2): on a plain page the seeds of {@link pageSeeds}
 * in the look as set (Match my picture's palette on each); on a style page `drawVariants` over
 * the basis's style. A pure function of the option and the state.
 */
export function pageVariants(option: DrawOption, state: DrawState): DrawVariant[] {
  const look = tasteLook(option, state);
  if (state.basis.kind === 'plain') {
    const again = state.again?.knobs;
    const start = state.again?.seed ?? 0;
    return pageSeeds(state.page).map((offset, index) => {
      const seed = start + offset;
      return {
        index,
        seed,
        knobs:
          again === undefined
            ? minecraftArt.lookKnobs({ ...look, seed })
            : minecraftArt.cleanKnobs({ ...again, seed }),
        ...(state.palette === undefined ? {} : { palette: state.palette }),
        knobbed: again !== undefined,
      };
    });
  }
  return minecraftArt.drawVariants(look, state.basis.style, state.page).map((variant, index) => ({
    index,
    seed: variant.knobs.seed,
    role: variant.role,
    knobs: variant.knobs,
    ...(variant.palette === undefined ? {} : { palette: variant.palette }),
    knobbed: true,
  }));
}

/**
 * The pick **I like this** records for a variant (ADR 0140 D3): the recipe, the knobs and the
 * palette it was drawn with, when it was drawn with one (the pick's type says so; a drawing's
 * own colours are not kept, so a liked red stone does not paint the next blue one red).
 */
export function variantPick(option: DrawOption, variant: DrawVariant): ArtPick {
  return {
    recipe: option.id,
    knobs: variant.knobs,
    ...(variant.palette === undefined ? {} : { palette: variant.palette }),
  };
}

/**
 * Draws a variant: every frame's PNG and RGBA pixels through the library's `artVariantPixels`
 * and `artVariantFramePngs` (Blockloom, ADR 0141 D3), with its knobs and palette in the picture's
 * note (ADR 0140 D7). A plain variant without a palette draws exactly today's bytes.
 */
export function drawVariant(
  option: DrawOption,
  state: DrawState,
  variant: DrawVariant,
): DrawnPicture {
  return drawLook(
    option,
    state,
    variant.seed,
    variant.knobbed ? variant.knobs : undefined,
    variant.palette,
  );
}

function drawLook(
  option: DrawOption,
  state: DrawState,
  seed: number,
  knobs: ArtKnobs | undefined,
  palette: ArtPalette | undefined,
): DrawnPicture {
  const description = state.description.trim();
  const finish = state.finish ?? option.finishes[0];
  if (option.skin !== undefined) return drawSkin(option.skin, state, seed, finish, knobs, palette);
  const look = {
    recipe: option.id as ArtRecipeId,
    colour: state.colour,
    ...(state.accent === undefined ? {} : { accent: state.accent }),
    detail: state.detail,
    seed,
    ...(finish === undefined ? {} : { finish }),
    ...(description === '' ? {} : { description }),
    ...(knobs === undefined ? {} : { knobs }),
    ...(palette === undefined || palette.length === 0 ? {} : { palette }),
  };
  const pixels = artVariantPixels(look);
  const size = pixels.width * pixels.height * 4;
  return {
    width: pixels.width,
    height: pixels.height,
    // One PNG a frame: a particle's four frames go to its four pictures.
    pngs: artVariantFramePngs(look),
    rgba: Array.from({ length: pixels.frames }, (_, frame) =>
      pixels.data.slice(frame * size, (frame + 1) * size),
    ),
  };
}

/** A mob skin drawn on its layout (B955): one picture, its PNG with the `blockloom` note. */
function drawSkin(
  skin: MobSkinLayout,
  state: DrawState,
  seed: number,
  finish: string | undefined,
  knobs: ArtKnobs | undefined,
  palette: ArtPalette | undefined,
): DrawnPicture {
  const pixels = artSkinPixels({
    layout: skin,
    colour: state.colour,
    ...(state.accent === undefined ? {} : { accent: state.accent }),
    seed,
    ...(finish === undefined ? {} : { finish }),
    ...(knobs === undefined ? {} : { knobs }),
    ...(palette === undefined || palette.length === 0 ? {} : { palette }),
  });
  return {
    width: pixels.width,
    height: pixels.height,
    pngs: [
      encodePng(pixels.data, pixels.width, pixels.height, {
        blockloom: pixels.note ?? '',
      }),
    ],
    rgba: [pixels.data],
  };
}

/**
 * Draws `option` in the look with `seed`, as the look is set (no knobs; Match my picture's
 * palette when there is one): the What is it? tiles and a plain page. The same look and seed
 * always give the same bytes.
 */
export function drawPicture(option: DrawOption, state: DrawState, seed: number): DrawnPicture {
  return drawLook(option, state, seed, undefined, state.palette);
}

/** A variant's role in words: More like these' near variants are near what was liked. */
export function roleLabel(role: ArtVariantRole, more: boolean): string {
  if (more && role === 'near') return 'Near what you liked';
  return minecraftArt.ART_VARIANT_ROLE_LABELS[role];
}

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

/** An HSL colour (hue in degrees, saturation and lightness 0 to 1) as RGB. */
function rgbOfHsl(hue: number, sat: number, light: number): Rgb {
  const s = clamp01(sat);
  const l = clamp01(light);
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const h = (((hue % 360) + 360) % 360) / 60;
  const x = c * (1 - Math.abs((h % 2) - 1));
  const [r, g, b] =
    h < 1
      ? [c, x, 0]
      : h < 2
        ? [x, c, 0]
        : h < 3
          ? [0, c, x]
          : h < 4
            ? [0, x, c]
            : h < 5
              ? [x, 0, c]
              : [c, 0, x];
  const m = l - c / 2;
  return [r, g, b].map((channel) => Math.round((channel + m) * 255)) as unknown as Rgb;
}

/**
 * What the dialog starts from for **Draw again with my style** (ADR 0140 D8, ADR 0141 D9): a
 * `blockloom` note gives the knobs (when it records them), the seed, the palette and the colour
 * (its hue and saturation exactly, its lightness near); an `msm-art` note of MSM's earlier
 * drawer gives its recipe, colour and seed, said in plain words, and the sentence of ADR 0141
 * D3 when Blockloom has no matching recipe among `options`. `undefined` for a picture without a
 * note (the user's own picture: the dialog starts as for a new one).
 */
export function againFromNote(
  note: ArtNote | undefined,
  options: readonly DrawOption[],
): DrawAgain | undefined {
  if (note === undefined) return undefined;
  if (note.engine === 'blockloom' && isShapeNote(note.note)) {
    const shape = note.note;
    const colour = shape.colour === undefined ? null : hexToRgb(shape.colour);
    const match = options.find((option) => option.id === shape.recipe);
    return {
      ...(match === undefined ? {} : { option: match.id }),
      ...(note.knobs === undefined ? {} : { knobs: note.knobs }),
      seed: Math.max(0, shape.seed - 1),
      ...(note.palette === undefined ? {} : { palette: note.palette }),
      ...(colour === null ? {} : { colour }),
      words: 'Drawn again from the picture in the field, leaning towards your style.',
    };
  }
  if (note.engine === 'blockloom') {
    const face = note.note;
    if (isShapeNote(face)) return undefined;
    const tint = face.promptColor;
    return {
      ...(note.knobs === undefined ? {} : { knobs: note.knobs }),
      seed: Math.max(0, face.seed - 1),
      ...(note.palette === undefined ? {} : { palette: note.palette }),
      ...(tint === undefined
        ? {}
        : {
            // The note keeps the lightness as a shift from the material's own; mid-grey is
            // the nearest guess without the material table.
            colour: rgbOfHsl(
              tint.hue,
              tint.sat,
              Math.min(0.85, Math.max(0.15, 0.5 + (tint.light ?? 0))),
            ),
          }),
      words: 'Drawn again from the picture in the field, leaning towards your style.',
    };
  }
  const match = options.find((option) => option.id === note.note.recipe);
  const named = match?.label ?? note.note.recipe.replaceAll('_', ' ');
  const colour = note.note.colour === undefined ? undefined : hexToRgb(note.note.colour);
  return {
    ...(match === undefined ? {} : { option: match.id }),
    ...(note.note.seed === undefined ? {} : { seed: Math.max(0, note.note.seed) }),
    ...(colour === null || colour === undefined ? {} : { colour }),
    words:
      match === undefined
        ? `Drawn by MSM's earlier drawer: ${named}. ${BLOCKLOOM_CANT_DRAW}`
        : `Drawn by MSM's earlier drawer: ${named}. Blockloom draws it again here.`,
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
