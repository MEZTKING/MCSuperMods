/**
 * Which picture fields MSM can draw (ADR 0141 D3, D5): only block faces Blockloom draws. A field
 * is drawable when its picture kind is a block's, it is 16 by 16 (Blockloom's face size) and
 * Blockloom has a recipe for it; everywhere else the field shows {@link BLOCKLOOM_CANT_DRAW}
 * with the routes that remain. This module is light on purpose (Blockloom's recipe ids and
 * `blockloomDraws` only, no recipe table and no drawing), so the Draw buttons can ask it from the
 * renderer's main chunk while the Draw dialog stays lazy.
 *
 * @packageDocumentation
 */

import {
  type ArtPictureKind,
  BLOCKLOOM_RECIPE_IDS,
  blockloomDraws,
  type Rgb,
} from '@msm/plugin-library';

/** What a picture field tells the Draw dialog about the picture it wants. */
export interface DrawField {
  /**
   * The picture kinds that suit the field, best first (`block` for a block's texture). Only a
   * field whose first kind is `block` can be drawn.
   */
  readonly kinds: readonly ArtPictureKind[];
  /** The picture's width in pixels. */
  readonly width: number;
  /** The picture's height in pixels. */
  readonly height: number;
  /** The field's name, slot or texture path, for the guess (`ruby_ore`, `planks`). */
  readonly name?: string;
  /** The thing's colour, when the field knows it ("The thing's colour"). */
  readonly colour?: Rgb;
  /**
   * The finish the field asks for (`gem`, `metal`, `rough`), when it knows one: a recipe that
   * Blockloom does not draw in that finish (a rough storage block) is not offered, and when the
   * field's name points at it the field cannot be drawn at all.
   */
  readonly finish?: string;
}

/** The size of a face Blockloom draws. */
export const BLOCKLOOM_FACE_SIZE = 16;

/** The sentence of a field MSM cannot draw (ADR 0141 D3). */
export const BLOCKLOOM_CANT_DRAW = "Blockloom can't draw this yet.";

/** Words in a field's name that name a recipe without its id (`log` is the bark). */
const ALIASES: Readonly<Record<string, string>> = Object.freeze({
  log: 'bark',
  wood: 'bark',
  stem: 'bark',
  plank: 'planks',
  brick: 'bricks',
  leaf: 'leaves',
  grass: 'grass_top',
});

/** A name as `_`-separated lower-case words: `Ruby Ore`, `ruby-ore` and `rubyOre` agree. */
function wordsOfName(name: string): string {
  // A texture id or path names its picture by its last part: `demo:textures/block/ruby_ore.png`.
  const last = name.split(/[/:]/).pop() ?? name;
  return last
    .replace(/\.png$/i, '')
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

/**
 * The recipe a field's name or slot points at, among `options`: the longest recipe id found
 * as whole words in the name (`oak_log_top` is a log end, `deepslate_ruby_ore` a deepslate
 * ore), else the last word with an alias (`oak_log` is bark), else `undefined`.
 */
export function guessRecipe(
  name: string,
  options: readonly { readonly id: string }[],
): string | undefined {
  const words = wordsOfName(name);
  if (words === '') return undefined;
  const padded = `_${words}_`;
  const ids = new Set(options.map((option) => option.id));
  let best: string | undefined;
  for (const id of ids) {
    if (padded.includes(`_${id}_`) && (best === undefined || id.length > best.length)) best = id;
  }
  if (best === 'ore' && padded.includes('_deepslate_') && ids.has('deepslate_ore')) {
    return 'deepslate_ore';
  }
  if (best !== undefined) return best;
  const parts = words.split('_').reverse();
  for (const part of parts) {
    const alias = ALIASES[part];
    if (alias !== undefined && ids.has(alias)) return alias;
  }
  return undefined;
}

/**
 * The Blockloom recipes a field may draw, best first (the guess from its name, then Blockloom's
 * order); empty when the field is not a 16 by 16 block face, or when its name points at a recipe
 * Blockloom does not draw in the field's finish (a rough storage block).
 */
export function blockloomRecipesFor(
  field: DrawField,
  recipes: readonly string[] = BLOCKLOOM_RECIPE_IDS,
): string[] {
  if (field.kinds[0] !== 'block') return [];
  if (field.width !== BLOCKLOOM_FACE_SIZE || field.height !== BLOCKLOOM_FACE_SIZE) return [];
  const all = recipes.filter((id) => blockloomDraws(id));
  const guess = guessRecipe(
    field.name ?? '',
    all.map((id) => ({ id })),
  );
  const { finish } = field;
  if (finish !== undefined && guess !== undefined && !blockloomDraws(guess, finish)) return [];
  const fitting = finish === undefined ? all : all.filter((id) => blockloomDraws(id, finish));
  if (guess === undefined) return fitting;
  return [...fitting.filter((id) => id === guess), ...fitting.filter((id) => id !== guess)];
}

/** Whether MSM can draw a picture for the field (Blockloom draws a recipe for it). */
export function drawable(field: DrawField): boolean {
  return blockloomRecipesFor(field).length > 0;
}

/**
 * The sentence of a field MSM cannot draw, with the routes it still has ("Make it with AI",
 * "Choose picture…"): "Blockloom can't draw this yet. Use Make it with AI or Choose picture…
 * instead."
 */
export function cantDrawWords(routes: readonly string[]): string {
  if (routes.length === 0) return BLOCKLOOM_CANT_DRAW;
  const list =
    routes.length === 1
      ? routes[0]
      : `${routes.slice(0, -1).join(', ')} or ${routes[routes.length - 1]}`;
  return `${BLOCKLOOM_CANT_DRAW} Use ${list} instead.`;
}
