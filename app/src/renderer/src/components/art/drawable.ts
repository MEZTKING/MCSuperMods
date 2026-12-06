/**
 * Which picture fields MSM can draw (ADR 0141 D3, D5; B950): the slots Blockloom draws. A field
 * is drawable when Blockloom has a recipe of the field's picture kind and size (a 16 by 16
 * block face or item, an 18 by 18 effect icon, an 8 by 8 particle, a worn layer or mask of its
 * own size); everywhere else the field shows {@link BLOCKLOOM_CANT_DRAW} with the routes that
 * remain. A worn layer, mask or robe has its own layout, so an entity field is drawable only
 * when its name points at one (a mob's skin is not a villager's robe). A mob's skin is drawn
 * on its model's layout (B955): a field that gives `skin` draws only that. This module draws
 * nothing (Blockloom's recipe ids, the recipe sizes and `blockloomDraws` only), so the Draw
 * buttons can ask it from the renderer's main chunk while the Draw dialog stays lazy.
 *
 * @packageDocumentation
 */

import {
  ART_RECIPE_INFO,
  type ArtPictureKind,
  BLOCKLOOM_RECIPE_IDS,
  blockloomDraws,
  MOB_SKIN_RECIPE,
  type MobSkinLayout,
  type Rgb,
} from '@msm/plugin-library';

/** What a picture field tells the Draw dialog about the picture it wants. */
export interface DrawField {
  /**
   * The picture kinds that suit the field, best first (`block` for a block's texture). The
   * dialog offers the recipes of the first kind; a later kind's recipe only when the field's
   * name points at it.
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
  /**
   * A mob's skin (B955): the model's boxes and texture size, which Blockloom paints a coat on
   * (`generateSkin`). Such a field offers the mob skin only.
   */
  readonly skin?: MobSkinLayout;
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
  // A worn layer by its picture's name (New texture's armour and leggings, B950).
  armour: 'armor_layer_1',
  armor: 'armor_layer_1',
  leggings: 'armor_layer_2',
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

/** Each recipe's picture kind and size (one frame), from the recipe table. */
const RECIPE_SHAPE: ReadonlyMap<string, { kind: ArtPictureKind; width: number; height: number }> =
  new Map(
    ART_RECIPE_INFO.map(
      (info) => [info.id, { kind: info.kind, width: info.width, height: info.height }] as const,
    ),
  );

/** Whether `id` is a recipe of `kind` at the field's size. */
function fits(id: string, kind: ArtPictureKind, field: DrawField): boolean {
  const shape = RECIPE_SHAPE.get(id);
  return (
    shape !== undefined &&
    shape.kind === kind &&
    shape.width === field.width &&
    shape.height === field.height
  );
}

/**
 * The Blockloom recipes a field may draw, best first (the guess from its name, then Blockloom's
 * order): the recipes of the field's first picture kind at its size, and a recipe of a later
 * kind at its size when the name points at it. An entity field offers only the layer its name
 * points at. Empty when nothing fits, or when the name points at a recipe Blockloom does not
 * draw in the field's finish (a rough storage block).
 */
export function blockloomRecipesFor(
  field: DrawField,
  recipes: readonly string[] = BLOCKLOOM_RECIPE_IDS,
): string[] {
  if (field.skin !== undefined) return [MOB_SKIN_RECIPE];
  const [first, ...later] = field.kinds;
  if (first === undefined) return [];
  const all = recipes.filter((id) => blockloomDraws(id));
  const sized = all.filter((id) => [first, ...later].some((kind) => fits(id, kind, field)));
  const guess = guessRecipe(
    field.name ?? '',
    sized.map((id) => ({ id })),
  );
  const own = first === 'entity' ? [] : sized.filter((id) => fits(id, first, field));
  const offered = guess === undefined || own.includes(guess) ? own : [guess, ...own];
  const { finish } = field;
  if (finish !== undefined && guess !== undefined && !blockloomDraws(guess, finish)) return [];
  const fitting =
    finish === undefined ? offered : offered.filter((id) => blockloomDraws(id, finish));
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
