/** The textures topic (B681; the app's picture buttons by their labels, B682). */
import { APP_MAP_LABELS } from './app-map';

/** A recipe id and its words in the prompt. */
type PromptRecipe = readonly [id: string, words: string];

const rows = (...entries: PromptRecipe[]): readonly PromptRecipe[] => Object.freeze(entries);

/**
 * The recipes Blockloom draws (ADR 0141 D7, `BLOCKLOOM_RECIPE_IDS` in `@msm/plugin-library`), in
 * words, for the system prompt. Every other id of `ART_RECIPE_NAMES` still runs but writes a
 * placeholder, so the prompt does not offer it; a truth test keeps the list in step.
 */
export const TEXTURE_PROMPT_RECIPES: Readonly<Record<'blocks', readonly PromptRecipe[]>> =
  Object.freeze({
    blocks: rows(
      ['plain', 'a plain block'],
      ['stone', 'stone'],
      ['cobblestone', 'cobblestone'],
      ['bricks', 'bricks'],
      ['ore', 'ore on stone, the colour picks the ore'],
      ['deepslate_ore', 'ore on deepslate'],
      ['dirt', 'dirt'],
      ['grass_top', 'a grass top'],
      ['grass_side', 'a grass side, not tinted'],
      ['sand', 'sand'],
      ['gravel', 'gravel'],
      ['planks', 'planks'],
      ['bark', 'a log side'],
      ['log_top', 'a log end'],
      ['leaves', 'leaves'],
      ['block', 'a storage block in gem or metal; rough gets a placeholder'],
    ),
  });

/**
 * How the prompt writes one recipe: its id, then its words in brackets unless they only repeat
 * the id ("a sword" for `sword`, "a door top" for `door_top`).
 */
export const recipeInWords = ([id, words]: PromptRecipe): string =>
  words.replace(/^an? /, '') === id.replaceAll('_', ' ') ? id : `${id} (${words})`;

const recipes = (entries: readonly PromptRecipe[]): string => entries.map(recipeInWords).join(', ');

/** How textures are made (ADR 0141 D7): Blockloom draws block faces, anything else is a placeholder. */
export const TEXTURES = `- Textures come only from create_texture: Blockloom draws block faces, 16 by 16 under textures/block, from a recipe, the main colour and a seed for another variation (never copied, traced or recoloured from Mojang's textures): ${recipes(TEXTURE_PROMPT_RECIPES.blocks)}. Any other recipe (items, worn, icons, particles) gets a plain placeholder of the right size; for those tell the user to use "${APP_MAP_LABELS.makeWithAi}", their own picture or Picture to texture. Use one colour across a set.`;
