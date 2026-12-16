/**
 * The smaller format differences between the current versions and 1.21.11: recipes, item
 * components, mob variants and their sounds, trim materials, timelines, test environments,
 * item model definitions and texture metadata. Shapes read from the pinned vanilla-mcdoc build
 * at 1.21.11 and at 26.3.
 */

import type { Json, JsonObject } from '@msm/plugin-api';
import { bare, isObject, type Notes, without } from './json';
import { textureDown, textureUp } from './textures';

// Item components ---------------------------------------------------------------------------

/** Item components of 26.x that 1.21.11 does not have, with the words for each. */
const NEW_COMPONENTS: Readonly<Record<string, string>> = {
  additional_trade_cost: 'The extra trade cost of an item',
  block_transformer: 'The block change an item makes',
  brewing_fuel: 'Brewing fuel made of an item',
  'cat/sound_variant': 'The sounds of a cat',
  'chicken/sound_variant': 'The sounds of a chicken',
  compostable: 'The compost chance of an item',
  cooking_fuel: 'The burn time of a fuel',
  'cow/sound_variant': 'The sounds of a cow',
  'cushion/color': 'The colour of a cushion',
  dye: 'The dye colour of an item',
  interact_animation: 'The arm swing of an item when used',
  mob_visibility: 'How well a mob sees the one wearing an item',
  'pig/sound_variant': 'The sounds of a pig',
  provides_pottery_pattern: 'The pottery pattern of an item',
  sign_text_back: 'Words on the back of a sign item',
  sign_text_front: 'Words on the front of a sign item',
  sulfur_cube_content: 'What a sulfur cube holds',
  waxed: 'Wax on an item',
};

/** Item components whose value 1.21.11 reads in another shape (converted by `componentsDown`). */
const CHANGED_COMPONENTS: ReadonlySet<string> = new Set([
  'attack_animation',
  'blocks_attacks',
  'bucket_entity_data',
  'bundle_contents',
  'charged_projectiles',
  'damage_resistant',
  'instrument',
  'pot_decorations',
  'provides_banner_patterns',
  'use_remainder',
]);

/**
 * What 1.21.11 makes of the item component `name` (with or without `minecraft:`): `new` when it
 * has none (with the words for it), `changed` when it reads its value in another shape, and
 * `same` otherwise.
 */
export function olderComponent(
  name: string,
): { readonly is: 'new'; readonly words: string } | { readonly is: 'changed' | 'same' } {
  const plain = bare(name);
  const words = NEW_COMPONENTS[plain];
  if (words !== undefined) return { is: 'new', words };
  return { is: CHANGED_COMPONENTS.has(plain) ? 'changed' : 'same' };
}

/** An item stack written as an id alone, as 1.21.11's `{id}`. */
const stackDown = (value: Json): Json => (typeof value === 'string' ? { id: value } : value);

/** One list or one value of ids as 1.21.11's one id or tag. */
function oneOf(value: Json, notes: Notes, what: string): Json {
  if (!Array.isArray(value)) return value;
  if (value.length === 1) return value[0] as Json;
  return notes.refuse(what);
}

/** A map of item components (`minecraft:<name>` keys, or `!` removals) in 1.21.11's form. */
export function componentsDown(value: Json, notes: Notes): Json {
  if (!isObject(value)) return value;
  const out: JsonObject = {};
  for (const [key, inner] of Object.entries(value)) {
    const removal = key.startsWith('!');
    const name = bare(removal ? key.slice(1) : key);
    const words = NEW_COMPONENTS[name];
    if (words !== undefined) {
      notes.drop(words);
      continue;
    }
    if (removal) {
      out[key] = inner;
      continue;
    }
    switch (name) {
      case 'attack_animation':
        out[key.replace('attack_animation', 'swing_animation')] = inner;
        continue;
      case 'damage_resistant':
        out[key] =
          isObject(inner) && inner.types !== undefined
            ? {
                ...inner,
                types: tagDown(
                  oneOf(inner.types, notes, 'Resistance to several kinds of damage'),
                  notes,
                ),
              }
            : inner;
        continue;
      case 'blocks_attacks':
        out[key] =
          isObject(inner) && inner.bypassed_by !== undefined
            ? {
                ...inner,
                bypassed_by: tagDown(
                  oneOf(inner.bypassed_by, notes, 'A shield bypassed by several kinds of damage'),
                  notes,
                ),
              }
            : inner;
        continue;
      case 'provides_banner_patterns':
        out[key] = tagDown(
          oneOf(inner, notes, 'Banner patterns from a list rather than one tag'),
          notes,
        );
        continue;
      case 'bundle_contents':
      case 'charged_projectiles':
        out[key] = Array.isArray(inner) ? inner.map(stackDown) : inner;
        continue;
      case 'use_remainder':
        out[key] = stackDown(inner);
        continue;
      case 'pot_decorations':
        out[key] = isObject(inner)
          ? ['back', 'left', 'right', 'front'].map((side) => {
              const item = inner[side];
              return typeof item === 'string'
                ? item
                : isObject(item) && typeof item.id === 'string'
                  ? item.id
                  : 'minecraft:brick';
            })
          : inner;
        continue;
      case 'bucket_entity_data':
        out[key] = isObject(inner)
          ? without(inner, 'PersistenceRequired', 'AgeLocked', 'age', 'age_locked')
          : inner;
        continue;
      case 'instrument':
        out[key] = isObject(inner) ? without(inner, 'durability_damage') : inner;
        continue;
    }
    out[key] = inner;
  }
  return out;
}

/** A tag written with `#` as 1.21.11's tag field (written without it). */
const tagDown = (value: Json, notes: Notes): Json =>
  typeof value !== 'string' || value.startsWith('#')
    ? value
    : notes.refuse('A single id where 1.21.11 takes a tag');

/** Every `components` map and `msm:components` map inside `value` in 1.21.11's form. */
export function componentMapsDown(value: Json, notes: Notes): Json {
  if (Array.isArray(value)) return value.map((item) => componentMapsDown(item, notes));
  if (!isObject(value)) return value;
  const out: JsonObject = {};
  for (const [key, inner] of Object.entries(value)) {
    if (
      key === 'msm:components' ||
      (key === 'components' && isObject(inner) && Object.keys(inner).some(isVanillaComponent))
    ) {
      out[key] = componentsDown(componentMapsDown(inner, notes), notes);
    } else out[key] = componentMapsDown(inner, notes);
  }
  return out;
}

const isVanillaComponent = (key: string): boolean =>
  key.startsWith('minecraft:') || key.startsWith('!minecraft:');

// Recipes -----------------------------------------------------------------------------------

const COOKING = new Set(['smelting', 'blasting', 'smoking', 'campfire_cooking']);
const NEW_RECIPES = new Set(['brewing', 'crafting_dye', 'crafting_imbue']);

/** A recipe in 1.21.11's form. */
export function recipeDown(value: Json, notes: Notes): Json {
  if (!isObject(value)) return value;
  const type = bare(value.type);
  if (NEW_RECIPES.has(type)) {
    return notes.refuse(
      type === 'brewing'
        ? 'A brewing recipe made as data (1.21.11 brews only what the game knows)'
        : `The recipe type "${type}"`,
    );
  }
  if (type.startsWith('crafting_special_') || type === 'crafting_decorated_pot') {
    return value.category === undefined
      ? { type: value.type ?? '' }
      : { type: value.type ?? '', category: value.category };
  }
  const out: JsonObject = {};
  for (const [key, inner] of Object.entries(value)) {
    if (key === 'show_notification') {
      // Only shaped crafting recipes have the setting on 1.21.11; elsewhere the message shows.
      if (type === 'crafting_shaped') out[key] = inner;
      else if (inner === false) notes.drop('Hiding the message when a recipe is unlocked');
    } else if (key === 'result') out[key] = resultDown(type, inner, notes);
    else if (key === 'material_count' || key === 'add_material_count_to_result') {
      if (!(key === 'material_count' && inner === 1) && inner !== false)
        notes.refuse('A transmute recipe that uses more than one material');
    } else out[key] = inner;
  }
  return componentMapsDown(out, notes);
}

/** A recipe's result in 1.21.11's form. */
function resultDown(type: string, value: Json, notes: Notes): Json {
  const stack = stackDown(value);
  if (COOKING.has(type) && isObject(stack) && stack.count !== undefined) {
    if (stack.count !== 1) notes.refuse('A cooking recipe that gives more than one item');
    return without(stack, 'count');
  }
  if (type === 'crafting_transmute' && isObject(stack) && stack.id === undefined) {
    return notes.refuse('A transmute recipe whose result keeps the input item');
  }
  return stack;
}

// Mob variants, trims, timelines, test environments -----------------------------------------

/** A variant's pictures (`asset_id`, and a wolf's `assets`) renamed by `rename`. */
function variantPictures(value: JsonObject, rename: (id: string) => string): JsonObject {
  const out: JsonObject = { ...value };
  if (typeof value.asset_id === 'string') out.asset_id = rename(value.asset_id);
  if (isObject(value.assets)) {
    out.assets = Object.fromEntries(
      Object.entries(value.assets).map(([key, id]) => [
        key,
        typeof id === 'string' ? rename(id) : id,
      ]),
    );
  }
  return out;
}

/**
 * A mob variant (wolf, cat, pig, cow, chicken, frog) in 1.21.11's form: no baby looks, and the
 * pictures 26.x renamed by their 1.21.11 names (`./textures.ts`).
 */
export function variantDown(value: Json, notes: Notes): Json {
  if (!isObject(value)) return value;
  if (value.baby_asset_id !== undefined || value.baby_assets !== undefined) {
    notes.drop('The look of a baby of this kind');
  }
  return variantPictures(without(value, 'baby_asset_id', 'baby_assets'), textureDown);
}

/** A 1.21.11 mob variant in the current form: its pictures by their current names. */
export function variantUp(value: Json): Json {
  return isObject(value) ? variantPictures(value, textureUp) : value;
}

/** A wolf sound variant in 1.21.11's form: the grown wolf's sounds only, and no step sound. */
export function wolfSoundDown(value: Json, notes: Notes): Json {
  if (!isObject(value)) return value;
  let sounds: JsonObject = value;
  if (value.adult_sounds !== undefined) {
    if (value.baby_sounds !== undefined) notes.drop('The sounds of a wolf puppy');
    if (!isObject(value.adult_sounds)) return value;
    sounds = value.adult_sounds;
  }
  if (sounds.step_sound === undefined) return sounds;
  notes.drop("A wolf's own step sound");
  return without(sounds, 'step_sound');
}

/** Vanilla's trim palettes, by id: `minecraft:trim/<name>` (a picture under `palettes/`). */
const VANILLA_PALETTE = /^(?:minecraft:)?trim\/([a-z0-9_.-]+)$/;

/**
 * A trim material in 1.21.11's form: 26.x's `palette_id` (a picture under `palettes/`) is
 * 1.21.11's `asset_name`, the name of one of vanilla's trim palettes. A palette of the mod's own
 * has no 1.21.11 form (1.21.11 finds trim palettes by name in vanilla's armour trim pictures).
 */
export function trimMaterialDown(value: Json, notes: Notes): Json {
  if (!isObject(value) || value.palette_id === undefined) return value;
  const name =
    typeof value.palette_id === 'string' ? VANILLA_PALETTE.exec(value.palette_id)?.[1] : undefined;
  if (name === undefined) return notes.refuse("A trim colour palette of the mod's own");
  const out: JsonObject = {};
  for (const [key, inner] of Object.entries(value)) {
    if (key === 'palette_id') out.asset_name = name;
    else out[key] = inner;
  }
  return out;
}

/** A 1.21.11 trim material in the current form. */
export function trimMaterialUp(value: Json): Json {
  if (!isObject(value) || typeof value.asset_name !== 'string') return value;
  const out: JsonObject = {};
  for (const [key, inner] of Object.entries(value)) {
    if (key === 'asset_name') out.palette_id = `minecraft:trim/${value.asset_name}`;
    else out[key] = inner;
  }
  return out;
}

/** A timeline in 1.21.11's form: no clock of its own. */
export function timelineDown(value: Json, notes: Notes): Json {
  if (!isObject(value) || (value.clock === undefined && value.time_markers === undefined)) {
    return value;
  }
  if (value.clock !== undefined && bare(value.clock) !== 'overworld') {
    notes.drop('The clock a timeline keeps its time by');
  }
  if (value.time_markers !== undefined) notes.drop('The time markers of a timeline');
  return without(value, 'clock', 'time_markers');
}

/** Test environment types 1.21.11 has. */
const OLD_ENVIRONMENTS = new Set(['all_of', 'function', 'game_rules', 'time_of_day', 'weather']);

/** A test environment in 1.21.11's form: only the kinds it has. */
export function testEnvironmentDown(value: Json, notes: Notes): Json {
  if (!isObject(value)) return value;
  const type = bare(value.type);
  if (!OLD_ENVIRONMENTS.has(type)) return notes.refuse(`The test environment "${type}"`);
  if (type === 'all_of' && Array.isArray(value.definitions)) {
    return {
      ...value,
      definitions: value.definitions.map((item) =>
        isObject(item) ? testEnvironmentDown(item, notes) : item,
      ),
    };
  }
  return value;
}

// Resource pack files ------------------------------------------------------------------------

/** An item model definition (`items/`) in 1.21.11's form: no model transformation. */
export function itemDefinitionDown(value: Json, notes: Notes): Json {
  if (Array.isArray(value)) return value.map((item) => itemDefinitionDown(item, notes));
  if (!isObject(value)) return value;
  const out: JsonObject = {};
  for (const [key, inner] of Object.entries(value)) {
    if (key === 'transformation' && value.type !== undefined) {
      notes.drop('How an item model is turned and scaled in its item definition');
      continue;
    }
    out[key] = itemDefinitionDown(inner, notes);
  }
  return out;
}

/** A texture's metadata (`.png.mcmeta`) in 1.21.11's form: no palette section. */
export function textureMetaDown(value: Json, notes: Notes): Json {
  if (!isObject(value) || value.palette === undefined) return value;
  notes.drop('The palette section of a picture');
  return without(value, 'palette');
}
