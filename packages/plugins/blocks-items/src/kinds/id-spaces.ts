/**
 * The id spaces of this plugin's kinds (ADR 0156 D9, B1242g): the registries the runtime
 * registers an element's id in and the Minecraft file kinds whose files the element writes at its
 * own id, measured by lowering every kind on both targets and reading `msm_runtime`'s
 * registration (`docs/reference/spikes/b1242g/README.md`). Two elements clash when they have one
 * id and their kinds' spaces meet, so a block may share its name with a recipe, a loot table or
 * a tag, as vanilla's do, but never with an item, a fluid or another block.
 *
 * The generated-id checks read them too: a fluid's bucket, a block's second block, a boat's
 * chest boat and a fluid's cauldron are taken only by an element whose spaces meet theirs.
 */
import type { Element } from '@msm/plugin-api';

/**
 * The item `<id>_bucket` that both a fluid and a mob that goes in a bucket (`msm:bucketable`,
 * `@msm/plugin-entities`) register from their own id: the two kinds hold this space, so a fluid
 * and a mob never share a name. Not a registry: a name for ids derived from the element's own.
 */
export const BUCKET_SPACE = 'msm:bucket';

/**
 * `msm:block`: the block and its item (at the block's id unless the block names another item),
 * the block state and item model definition, a container's, machine's or display's block entity
 * type, a machine's recipe type and serialiser, and its own sound set where the target has them.
 */
export const BLOCK_SPACES: readonly string[] = Object.freeze([
  'block',
  'item',
  'block_definition',
  'item_definition',
  'block_entity_type',
  'recipe_type',
  'recipe_serializer',
  'block_sound_set',
]);

/**
 * `msm:item`: the item and its item model definition; a boat (`msm:boat`) also registers its
 * entity type and writes its crafting recipe at the item's id.
 */
export const ITEM_SPACES: readonly string[] = Object.freeze([
  'item',
  'item_definition',
  'entity_type',
  'recipe',
]);

/** `msm:effect`: the mob effect. */
export const EFFECT_SPACES: readonly string[] = Object.freeze(['mob_effect']);

/** `msm:potion`: the potion (its longer and stronger versions take `long_` and `strong_` ids). */
export const POTION_SPACES: readonly string[] = Object.freeze(['potion']);

/** `msm:particle`: the particle type and its particle description (`particles/<path>.json`). */
export const PARTICLE_SPACES: readonly string[] = Object.freeze(['particle_type', 'particle']);

/** `msm:creative_tab`: the creative tab. */
export const CREATIVE_TAB_SPACES: readonly string[] = Object.freeze(['creative_mode_tab']);

/**
 * `msm:fluid`: the fluid, its liquid block and its block state, and the bucket it shares with a
 * mob in a bucket ({@link BUCKET_SPACE}).
 */
export const FLUID_SPACES: readonly string[] = Object.freeze([
  'fluid',
  'block',
  'block_definition',
  BUCKET_SPACE,
]);

/** `msm:mod`: the mod's own settings, at no game id. */
export const MOD_SPACES: readonly string[] = Object.freeze(['msm:mod']);

/** `msm:biome_addition`: only its runtime definition, at no game id. */
export const BIOME_ADDITION_SPACES: readonly string[] = Object.freeze(['msm:biome_addition']);

/** `msm:loot_addition`: only its runtime definition, at no game id. */
export const LOOT_ADDITION_SPACES: readonly string[] = Object.freeze(['msm:loot_addition']);

/** `msm:vanilla_block_rules`: only its runtime definition, at no game id. */
export const VANILLA_BLOCK_RULES_SPACES: readonly string[] = Object.freeze([
  'msm:vanilla_block_rules',
]);

/** `msm:screen`: only its runtime definition (every screen shares one menu type). */
export const SCREEN_SPACES: readonly string[] = Object.freeze(['msm:screen']);

/** The kinds of this plugin by id, with their spaces. */
const OWN_SPACES: ReadonlyMap<string, readonly string[]> = new Map([
  ['msm:block', BLOCK_SPACES],
  ['msm:item', ITEM_SPACES],
  ['msm:effect', EFFECT_SPACES],
  ['msm:potion', POTION_SPACES],
  ['msm:particle', PARTICLE_SPACES],
  ['msm:creative_tab', CREATIVE_TAB_SPACES],
  ['msm:fluid', FLUID_SPACES],
  ['msm:mod', MOD_SPACES],
  ['msm:biome_addition', BIOME_ADDITION_SPACES],
  ['msm:loot_addition', LOOT_ADDITION_SPACES],
  ['msm:vanilla_block_rules', VANILLA_BLOCK_RULES_SPACES],
  ['msm:screen', SCREEN_SPACES],
]);

const MINECRAFT = 'minecraft:';
const WHOLE: readonly string[] = Object.freeze(['*']);

/**
 * The id spaces of a kind as this plugin's checks see them: its own kinds' spaces above, a
 * Minecraft file kind's registry (its id without `minecraft:`, as those kinds declare), and the
 * whole project (`*`) for any other kind, so a kind this plugin cannot see never loses a clash.
 *
 * @param kind - The kind id.
 */
export function spacesOfKind(kind: string): readonly string[] {
  const own = OWN_SPACES.get(kind);
  if (own !== undefined) return own;
  return kind.startsWith(MINECRAFT) ? [kind.slice(MINECRAFT.length)] : WHOLE;
}

/** Whether two lists of id spaces meet: either holds `*`, or they share a space. */
export function spacesMeet(a: readonly string[], b: readonly string[]): boolean {
  if (a.includes('*') || b.includes('*')) return true;
  return a.some((space) => b.includes(space));
}

/**
 * Whether an element of `elements` takes `id` in one of `spaces`: one with that id whose kind's
 * spaces meet them (ADR 0156 D1).
 *
 * @param elements - The project's elements.
 * @param id - The generated id, such as a fluid's bucket.
 * @param spaces - The spaces the generated thing holds.
 */
export function takenIn(
  elements: readonly Element[],
  id: string,
  spaces: readonly string[],
): boolean {
  return elements.some(
    (element) => element.id === id && spacesMeet(spacesOfKind(element.kind), spaces),
  );
}

/** A generated item (a fluid's bucket or bottle): the item and its item model definition. */
export const GENERATED_ITEM_SPACES: readonly string[] = Object.freeze(['item', 'item_definition']);

/** A generated block (a block's second block, a fluid's cauldron): the block and its block state. */
export const GENERATED_BLOCK_SPACES: readonly string[] = Object.freeze([
  'block',
  'block_definition',
]);

/** An item of the project, such as a boat's planks: the `item` registry. */
export const ITEM_REGISTRY_SPACES: readonly string[] = Object.freeze(['item']);

/** A boat's chest boat: the item, its model definition, its entity type and its recipe. */
export const CHEST_BOAT_SPACES: readonly string[] = ITEM_SPACES;
