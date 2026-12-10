/**
 * The groups of **Change something in Minecraft** (ADR 0150 D1): the plain words and order the
 * picker shows Minecraft's files in, the words of the picture folders (D4) and which group each
 * kind of file belongs to. Words only: where a file goes is decided by `catalogue.ts` from the
 * target's folder records and the kinds themselves, and a kind or picture folder this table does
 * not know still shows (under **Other files**, or by its folder's name in words). Pure.
 *
 * @packageDocumentation
 */

/** The groups, in the order the picker shows them, with their words. */
export const MINECRAFT_GROUPS = [
  { id: 'pictures', label: 'Pictures' },
  { id: 'sounds', label: 'Sounds and music' },
  { id: 'words', label: 'Words' },
  { id: 'looks', label: 'Block and item looks' },
  { id: 'particles', label: 'Particles' },
  { id: 'fonts', label: 'Fonts' },
  { id: 'screen-effects', label: 'Screen effects' },
  { id: 'crafting', label: 'Crafting and smelting' },
  { id: 'drops', label: 'Drops and chests' },
  { id: 'advancements', label: 'Advancements' },
  { id: 'tags', label: 'Lists of things (tags)' },
  { id: 'mobs', label: "Mobs' looks and sounds" },
  { id: 'enchantments', label: 'Enchantments' },
  { id: 'damage', label: 'Damage' },
  { id: 'decorations', label: 'Paintings, banners, trims, pots, horns and songs' },
  { id: 'trades', label: 'Trades' },
  { id: 'dialogs', label: 'Dialogs' },
  { id: 'dimensions', label: 'Dimensions' },
  { id: 'worldgen', label: 'World generation' },
  { id: 'buildings', label: 'Buildings' },
  { id: 'other', label: 'Other files' },
] as const;

/** A group id. */
export type MinecraftGroupId = (typeof MINECRAFT_GROUPS)[number]['id'];

/** The words of a group. */
export function groupLabel(group: MinecraftGroupId): string {
  return MINECRAFT_GROUPS.find((entry) => entry.id === group)?.label ?? group;
}

/** The position of a group in {@link MINECRAFT_GROUPS}. */
export function groupOrder(group: MinecraftGroupId): number {
  return MINECRAFT_GROUPS.findIndex((entry) => entry.id === group);
}

/**
 * The group of each kind of Minecraft file, by kind id. Tags and language files are placed by
 * how the game merges them (`catalogue.ts`), not here; a kind missing from this table (a newer
 * target's, a plugin's) goes to **Other files**.
 */
const KIND_GROUPS: Readonly<Record<string, MinecraftGroupId>> = {
  'minecraft:model': 'looks',
  'minecraft:block_definition': 'looks',
  'minecraft:item_definition': 'looks',
  'minecraft:equipment': 'looks',
  'minecraft:atlas': 'looks',
  'minecraft:sounds': 'sounds',
  'minecraft:lang': 'words',
  'minecraft:chat_type': 'words',
  'minecraft:font': 'fonts',
  'minecraft:particle': 'particles',
  'minecraft:post_effect': 'screen-effects',
  'minecraft:shader': 'screen-effects',
  'minecraft:waypoint_style': 'screen-effects',
  'minecraft:recipe': 'crafting',
  'minecraft:context_float_provider': 'crafting',
  'minecraft:context_int_provider': 'crafting',
  'minecraft:loot_table': 'drops',
  'minecraft:predicate': 'drops',
  'minecraft:item_modifier': 'drops',
  'minecraft:advancement': 'advancements',
  'minecraft:wolf_variant': 'mobs',
  'minecraft:cat_variant': 'mobs',
  'minecraft:pig_variant': 'mobs',
  'minecraft:cow_variant': 'mobs',
  'minecraft:chicken_variant': 'mobs',
  'minecraft:frog_variant': 'mobs',
  'minecraft:zombie_nautilus_variant': 'mobs',
  'minecraft:wolf_sound_variant': 'mobs',
  'minecraft:cat_sound_variant': 'mobs',
  'minecraft:pig_sound_variant': 'mobs',
  'minecraft:cow_sound_variant': 'mobs',
  'minecraft:chicken_sound_variant': 'mobs',
  'minecraft:sulfur_cube_archetype': 'mobs',
  'minecraft:trial_spawner': 'mobs',
  'minecraft:enchantment': 'enchantments',
  'minecraft:enchantment_provider': 'enchantments',
  'minecraft:damage_type': 'damage',
  'minecraft:painting_variant': 'decorations',
  'minecraft:banner_pattern': 'decorations',
  'minecraft:trim_material': 'decorations',
  'minecraft:trim_pattern': 'decorations',
  'minecraft:decorated_pot_pattern': 'decorations',
  'minecraft:instrument': 'decorations',
  'minecraft:jukebox_song': 'decorations',
  'minecraft:villager_trade': 'trades',
  'minecraft:trade_set': 'trades',
  'minecraft:dialog': 'dialogs',
  'minecraft:dimension_type': 'dimensions',
  'minecraft:dimension': 'dimensions',
  'minecraft:timeline': 'dimensions',
  'minecraft:world_clock': 'dimensions',
  'minecraft:worldgen/biome': 'worldgen',
  'minecraft:worldgen/feature': 'worldgen',
  'minecraft:worldgen/placed_feature': 'worldgen',
  'minecraft:worldgen/world_preset': 'worldgen',
  'minecraft:worldgen/noise_settings': 'worldgen',
  'minecraft:worldgen/density_function': 'worldgen',
  'minecraft:worldgen/noise': 'worldgen',
  'minecraft:worldgen/carver': 'worldgen',
  'minecraft:worldgen/flat_level_generator_preset': 'worldgen',
  'minecraft:worldgen/multi_noise_biome_source_parameter_list': 'worldgen',
  'minecraft:worldgen/block_state_provider': 'worldgen',
  'minecraft:worldgen/material_condition': 'worldgen',
  'minecraft:worldgen/material_rule': 'worldgen',
  'minecraft:structure_template': 'buildings',
  'minecraft:worldgen/structure': 'buildings',
  'minecraft:worldgen/structure_set': 'buildings',
  'minecraft:worldgen/template_pool': 'buildings',
  'minecraft:worldgen/processor_list': 'buildings',
};

/** The group of a kind's files (**Other files** for a kind the table does not name). */
export function groupOfKind(kindId: string): MinecraftGroupId {
  return KIND_GROUPS[kindId] ?? 'other';
}

/**
 * The words of the picture folders (ADR 0150 D4), in the order **Pictures** shows them. A folder
 * this list does not name shows after them, its name in words.
 */
export const PICTURE_FOLDERS: readonly { id: string; label: string }[] = Object.freeze([
  { id: 'block', label: 'Blocks' },
  { id: 'item', label: 'Items' },
  { id: 'entity', label: 'Mobs' },
  { id: 'particle', label: 'Particles' },
  { id: 'gui', label: 'GUI' },
  { id: 'painting', label: 'Paintings' },
  { id: 'environment', label: 'Sky and weather' },
  { id: 'misc', label: 'Screen effects' },
  { id: 'effect', label: 'More screen effects' },
  { id: 'map', label: 'Maps' },
  { id: 'colormap', label: 'Grass and leaf colours' },
  { id: 'font', label: 'Letters' },
  { id: 'mob_effect', label: 'Effect icons' },
  { id: 'trims', label: 'Armour trims' },
  { id: 'palettes', label: 'Colour palettes' },
]);

/** `colour_map` as `Colour map`. */
export function words(part: string): string {
  const text = part
    .replace(/[_\-.]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return text === '' ? part : text.charAt(0).toUpperCase() + text.slice(1);
}

/** The words of a picture folder. */
export function pictureFolderLabel(folder: string): string {
  return PICTURE_FOLDERS.find((entry) => entry.id === folder)?.label ?? words(folder);
}

/** The position of a picture folder: the named ones first, the others after them. */
export function pictureFolderOrder(folder: string): number {
  const index = PICTURE_FOLDERS.findIndex((entry) => entry.id === folder);
  return index < 0 ? PICTURE_FOLDERS.length : index;
}
