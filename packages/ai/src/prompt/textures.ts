/** The textures topic (B681; the app's picture buttons by their labels, B682). */
import { APP_MAP_LABELS } from './app-map';

/** A recipe id and its words in the prompt. */
type PromptRecipe = readonly [id: string, words: string];

const rows = (...entries: PromptRecipe[]): readonly PromptRecipe[] => Object.freeze(entries);

/**
 * The recipes Blockloom draws (ADR 0141 D7; core 1.17.0, B950: every slot but the lucky block;
 * `BLOCKLOOM_RECIPE_IDS` in `@msm/plugin-library`), in words, by family, for the system prompt.
 * The lucky block still runs but writes a placeholder, so the prompt does not offer it; a truth
 * test keeps the list in step.
 */
export const TEXTURE_PROMPT_RECIPES: Readonly<
  Record<'blocks' | 'items' | 'worn' | 'icons' | 'particles', readonly PromptRecipe[]>
> = Object.freeze({
  blocks: rows(
    ['plain', 'a plain block'],
    ['stone', 'stone'],
    ['cobblestone', 'cobblestone'],
    ['polished_stone', 'polished stone'],
    ['bricks', 'bricks'],
    ['pillar_side', 'pillar side'],
    ['pillar_top', 'pillar top'],
    ['ore', 'ore on stone, the colour picks the ore'],
    ['deepslate_ore', 'ore on deepslate'],
    ['block', 'a storage block in gem or metal; rough gets a placeholder'],
    ['block_front', 'a machine front'],
    ['bark', 'a log side'],
    ['log_top', 'a log end'],
    ['stripped_log', 'stripped log'],
    ['stripped_log_top', 'stripped log top'],
    ['planks', 'planks'],
    ['door_top', 'door top'],
    ['door_bottom', 'door bottom'],
    ['trapdoor', 'trapdoor'],
    ['leaves', 'leaves'],
    ['sapling', 'sapling'],
    ['crop_stage0', 'crop stage0'],
    ['crop_stage1', 'crop stage1'],
    ['crop_stage2', 'crop stage2'],
    ['crop_stage3', 'crop stage3'],
    ['portal', 'portal'],
    ['portal_frame', 'portal frame'],
    ['dirt', 'dirt'],
    ['grass_top', 'a grass top'],
    ['grass_side', 'a grass side, not tinted'],
    ['sand', 'sand'],
    ['gravel', 'gravel'],
    ['strand', 'hanging vine, body only'],
    ['stalk', 'cane only'],
    ['lichen', 'lichen'],
    ['dripleaf', 'dripleaf side only'],
    ['pot', 'flower pot'],
  ),
  items: rows(
    ...(
      [
        'gem',
        'ingot',
        'disc',
        'spawn_egg',
        'sword',
        'pickaxe',
        'axe',
        'shovel',
        'hoe',
        'spear',
        'mace',
        'knife',
        'boomerang',
        'ball',
        'bow',
        'bow_pulling_0',
        'bow_pulling_1',
        'bow_pulling_2',
        'crossbow',
        'crossbow_pulling_0',
        'crossbow_pulling_1',
        'crossbow_pulling_2',
        'crossbow_arrow',
        'crossbow_firework',
        'shield',
        'bottle',
        'flask',
        'totem',
        'smithing_template',
        'horse_armor',
        'wolf_armor',
        'helmet',
        'chestplate',
        'leggings',
        'boots',
        'fruit',
        'pie',
        'seeds',
        'produce',
        'pattern_sheet',
        'pottery_sherd',
        'glider',
        'flag',
        'timer',
      ] as const
    ).map((id): PromptRecipe => [id, id.replaceAll('_', ' ')]),
    ['boat', 'boat, not the chest boat'],
  ),
  worn: rows(
    ['armor_layer_1', 'armour, 64 by 32'],
    ['armor_layer_2', 'leggings, 64 by 32'],
    ['horse_armor_layer', 'horse armour, 64 by 64'],
    ['wolf_armor_layer', 'wolf armour, 64 by 32'],
    ['banner_pattern', 'banner mask, 64 by 64'],
    ['shield_pattern', 'shield mask, 64 by 64'],
    ['trim_layer_1', 'trim, 64 by 32'],
    ['trim_layer_2', 'leggings trim, 64 by 32'],
    ['glider_wings', 'wings, 64 by 32'],
    ['pot_pattern', 'pot face, 16 by 16'],
    ['boat_layer', 'boat body, 128 by 64'],
    ['chest_boat_layer', 'chest boat body, 128 by 128'],
    ['villager_robe', 'robe hem, 64 by 64'],
  ),
  icons: rows(['effect_icon', 'effect icon, 18 by 18']),
  particles: rows(
    ['particle_spark', 'spark'],
    ['particle_orb', 'orb'],
    ['particle_puff', 'puff'],
    ['particle_leaf', 'leaf'],
  ),
});

/**
 * How the prompt writes one recipe: its id, then its words in brackets unless they only repeat
 * the id ("a sword" for `sword`, "a door top" for `door_top`).
 */
export const recipeInWords = ([id, words]: PromptRecipe): string =>
  words.replace(/^an? /, '') === id.replaceAll('_', ' ') ? id : `${id} (${words})`;

const recipes = (entries: readonly PromptRecipe[]): string => entries.map(recipeInWords).join(', ');

/**
 * How textures are made (ADR 0141 D7; B950): Blockloom draws every recipe but the lucky block,
 * which gets a placeholder.
 */
export const TEXTURES = `- Textures come only from create_texture: Blockloom draws them from a recipe, the main colour and a seed for another variation (never copied, traced or recoloured from Mojang's textures), the size following the recipe. Blocks, 16 by 16 under textures/block: ${recipes(TEXTURE_PROMPT_RECIPES.blocks)}. Items, 16 by 16 under textures/item: ${recipes(TEXTURE_PROMPT_RECIPES.items)}. Worn layers and masks under textures/entity: ${recipes(TEXTURE_PROMPT_RECIPES.worn)}. Effect icon: ${recipes(TEXTURE_PROMPT_RECIPES.icons)}. Particles, 8 by 8, four frames: ${recipes(TEXTURE_PROMPT_RECIPES.particles)}. Any other recipe or finish (the lucky block) gets a plain placeholder of the right size; for those tell the user to use "${APP_MAP_LABELS.makeWithAi}", their own picture or Picture to texture. Use one colour across a set.`;
