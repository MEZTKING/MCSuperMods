/**
 * The identity of Minecraft Java 1.21.11, an older target (ADR 0158 A2): plain data, the
 * part of the facts the app's first paint holds; `./target.ts` spreads it, so the two never
 * disagree. Made by `tools/new-target --older` on 2026-12-16 from mc-26.3 and verified the same day
 * (B1375): every value with its source in `../CHANGES.md`.
 */
import type { TargetFacts } from '@msm/plugin-api';

/** The identity facts, plain data: `./target.ts` spreads them first. */
export const identity: Pick<
  TargetFacts,
  'id' | 'mcVersion' | 'channel' | 'dataVersion' | 'java' | 'packFormats' | 'folders'
> & { readonly support: 'older' } = {
  id: 'mc-1.21.11',
  mcVersion: '1.21.11',
  channel: 'release',
  support: 'older',
  dataVersion: 4671,
  java: 21,
  packFormats: {
    resource: { major: 75, minor: 0 },
    data: { major: 94, minor: 1 },
  },
  folders: {
    resource: {
      model: 'models',
      block_definition: 'blockstates',
      item_definition: 'items',
      lang: 'lang',
      sounds_file: 'sounds.json',
      textures: 'textures',
      atlases: 'atlases',
      font: 'font',
    },
    data: {
      recipe: 'recipe',
      loot_table: 'loot_table',
      advancement: 'advancement',
      predicate: 'predicate',
      item_modifier: 'item_modifier',
      function: 'function',
      tags: 'tags',
      enchantment: 'enchantment',
      damage_type: 'damage_type',
      dimension_type: 'dimension_type',
      chat_type: 'chat_type',
      jukebox_song: 'jukebox_song',
      banner_pattern: 'banner_pattern',
      painting_variant: 'painting_variant',
      trim_material: 'trim_material',
      trim_pattern: 'trim_pattern',
      dialog: 'dialog',
      structure: 'structure',
      dimension: 'dimension',
      worldgen: 'worldgen',
      villager_trade: 'villager_trade',
      trade_set: 'trade_set',
      wolf_variant: 'wolf_variant',
      cat_variant: 'cat_variant',
      pig_variant: 'pig_variant',
      cow_variant: 'cow_variant',
      chicken_variant: 'chicken_variant',
      frog_variant: 'frog_variant',
      zombie_nautilus_variant: 'zombie_nautilus_variant',
      wolf_sound_variant: 'wolf_sound_variant',
      cat_sound_variant: 'cat_sound_variant',
      pig_sound_variant: 'pig_sound_variant',
      cow_sound_variant: 'cow_sound_variant',
      chicken_sound_variant: 'chicken_sound_variant',
      instrument: 'instrument',
      enchantment_provider: 'enchantment_provider',
      trial_spawner: 'trial_spawner',
      timeline: 'timeline',
      world_clock: 'world_clock',
      decorated_pot_pattern: 'decorated_pot_pattern',
      block_transformer: 'block_transformer',
      test_environment: 'test_environment',
      test_instance: 'test_instance',
      sulfur_cube_archetype: 'sulfur_cube_archetype',
      context_int_provider: 'context_int_provider',
      context_float_provider: 'context_float_provider',
    },
    // No dataSince (ADR 0158 A1, A4): 1.21.11's game reads none of the versioned folders (the
    // fifteen of plugin API 1.54.0 and `dispense_behavior`), so every kind that writes there
    // lowers to no file here and says so. Checked against the vendored `registries.json` and
    // `files.json` by `@msm/targets`' `data-since.test.ts` (CHANGES.md, 2026-12-16).
    //
    // dataRenamed (plugin API 1.54.0, ADR 0158 A4): the two world generation folders 1.21.11
    // reads under their older names, and their tag folders. Verified 2026-12-16 against the
    // vendored `registries.json` (`worldgen/configured_feature` and `worldgen/configured_carver`
    // are registries, `worldgen/feature` and `worldgen/carver` the code registries of their
    // types) and `files.json` (vanilla's configured features and carvers in those folders); a
    // tag folder is `tags/` and the registry's path, as for every taggable registry.
    dataRenamed: {
      'worldgen/feature': 'worldgen/configured_feature',
      'worldgen/carver': 'worldgen/configured_carver',
      'tags/worldgen/feature': 'tags/worldgen/configured_feature',
      'tags/worldgen/carver': 'tags/worldgen/configured_carver',
    },
  },
};
