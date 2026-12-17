import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  APP_MAP_LABELS,
  APP_MAP_TILES,
  ART_RECIPE_NAMES,
  MOB_VARIANT_PROMPT_KINDS,
  MOBS_COMMANDS_FLOW_ANSWERS,
  MOBS_COMMANDS_PROMPT_CODES,
  MOBS_COMMANDS_PROMPT_TEMPLATES,
  MORE_DATA_PROMPT_KINDS,
  MORE_TAG_PROMPT_KINDS,
  NEW_FLOW_PROMPT_IDS,
  PLAN_FIRST_ABOVE,
  PLANTS_STORAGE_FLOW_ANSWERS,
  PLANTS_STORAGE_PROMPT_CODES,
  PLANTS_STORAGE_PROMPT_TEMPLATES,
  PROMPT_CONTEXT_LINES,
  PROMPT_FLOWS,
  PROMPT_KINDS,
  PROMPT_NOT_AVAILABLE,
  projectContextBlock,
  RULES_PROMPT_CANCELLABLE,
  RULES_PROMPT_IDS,
  RULES_PROMPT_LIMITS,
  RULES_PROMPT_PLAIN_STEPS,
  RULES_PROMPT_TEMPLATES,
  recipeInWords,
  SCRIPT_API_PROMPT_VERSIONS,
  systemPrompt,
  TEXTURE_PROMPT_RECIPES,
  TOOL_CATALOGUE,
  TRY_IT_PROMPT_AREA,
  TRY_IT_PROMPT_COMMANDS,
  TRY_IT_PROMPT_GROUNDS,
  TRY_IT_PROMPT_LABELS,
  TRY_IT_PROMPT_SCRIPT_SECONDS,
  TRY_IT_PROMPT_TICK_COMMANDS,
  TRY_IT_PROMPT_TOOLS,
  toolParams,
  VANILLA_PACK_FLOWS,
  VILLAGERS_FLUIDS_FLOW_ANSWERS,
  VILLAGERS_FLUIDS_PROMPT_CODES,
  VILLAGERS_FLUIDS_PROMPT_TEMPLATES,
  WORLD_FLOW_ANSWERS,
} from '../src/index';
import { countWord } from '../src/prompt/core';
import { HOW_TO_WORK } from '../src/prompt/modes';
import { TEXTURES } from '../src/prompt/textures';

describe('systemPrompt', () => {
  it.each(['chat', 'build'] as const)('is identical across calls in %s mode', (mode) => {
    expect(systemPrompt(mode)).toBe(systemPrompt(mode));
  });

  it('has no dates or times', () => {
    for (const mode of ['chat', 'build'] as const) {
      const text = systemPrompt(mode);
      expect(text).not.toMatch(/\d{4}-\d{2}-\d{2}/);
      expect(text).not.toMatch(/\d{1,2}:\d{2}/);
      expect(text).not.toMatch(/\b(19|20)\d{2}\b/);
    }
  });

  it('states the rules and how to work, small asks directly and big ones planned (ADR 0125 D2)', () => {
    const text = systemPrompt();
    expect(text).toContain('propose_plan');
    expect(text).toContain('checkpoint');
    expect(text).toContain('run_checks');
    expect(text).toContain('msm:mod');
    expect(text).toContain('British English');
    expect(text).toContain(`up to ${countWord(PLAN_FIRST_ABOVE)} main things`);
    expect(text).toContain(`A whole mod, or more than ${countWord(PLAN_FIRST_ABOVE)} main things`);
    expect(text).toContain('No propose_plan or checkpoint.');
  });
});

describe('projectContextBlock', () => {
  it('renders the volatile facts deterministically', () => {
    const block = projectContextBlock({
      targetId: 'mc-test',
      mcVersion: '1.0',
      namespaces: ['zeta', 'alpha'],
      kindCounts: { 'msm:item': 2, 'minecraft:recipe': 3 },
      hasModElement: false,
      pendingSummary: '',
    });
    expect(block).toBe(
      [
        '<project_context>',
        'Target: mc-test (Minecraft 1.0)',
        'Namespaces: alpha, zeta',
        'Elements per kind: minecraft:recipe: 3, msm:item: 2',
        'msm:mod element: absent',
        'Pending changes: (none)',
        '</project_context>',
      ].join('\n'),
    );
  });
});

describe('systemPrompt effects and throwables paragraph (ADR 0055 D11)', () => {
  it.each(['chat', 'build'] as const)(
    'names the kinds, the sound rule and the gaps in %s mode',
    (mode) => {
      const text = systemPrompt(mode);
      expect(text).toContain('msm:effect');
      expect(text).toContain('msm:throwable');
      expect(text).toContain('msm:on_tick');
      expect(text).toContain('run_script');
      expect(text).toContain('{ "sound_id": "namespace:event" }');
      expect(text).toContain('plain project sound id');
      expect(text).toContain('Entity.runCommand');
      expect(text).toContain('note_missing_feature');
    },
  );
});

describe('systemPrompt vanilla additions, triggers and saved data paragraphs (ADRs 0060-0062)', () => {
  it.each(['chat', 'build'] as const)('names the kinds, triggers and stores in %s mode', (mode) => {
    const text = systemPrompt(mode);
    // W-D6: ore targets use vanilla's replaceable tags, not block_match on stone and deepslate.
    expect(text).not.toContain('minecraft:block_match');
    for (const term of [
      'msm:biome_addition',
      'msm:loot_addition',
      'underground_ores',
      'minecraft:tag_match',
      'minecraft:stone_ore_replaceables',
      'minecraft:deepslate_ore_replaceables',
      'minecraft:all_of',
      '"condition"',
      '"burn_seconds"',
      'minecraft:villager_trade',
      'Extra drop',
      'msm:on_hit',
      'msm:on_use_on_block',
      'msm:while_held',
      'msm:while_worn',
      'msm:on_break',
      'msm:on_place',
      'msm:on_random_tick',
      'msm:on_entity_inside',
      'msm:on_spawn',
      'player.data',
      'msm.storage',
      '16 KiB',
      'server.started',
    ]) {
      expect(text, term).toContain(term);
    }
  });
});

describe('systemPrompt potions, data kinds and Script API 1.1 paragraphs (ADRs 0063-0065)', () => {
  it.each(['chat', 'build'] as const)('names the kinds and limits in %s mode', (mode) => {
    const text = systemPrompt(mode);
    for (const term of [
      'msm:potion',
      'minecraft:awkward',
      'Potion creator flow',
      'Fabric mod jar',
      'Mob skin',
      'Goat horn',
      'minecraft:goat_horn',
      'enchantment providers',
      'sound_id',
      'player.inventory',
      'player.tick',
      'at least 5 ticks',
      'at most 32 per namespace',
      'at most 128 blocks',
      'Entity.damage',
      'block.place',
      'custom commands',
      'note_missing_feature',
    ]) {
      expect(text, term).toContain(term);
    }
  });
});

describe('systemPrompt block types and plants paragraph (ADR 0069 D6)', () => {
  it.each(['chat', 'build'] as const)('names the types, fields and flows in %s mode', (mode) => {
    const text = systemPrompt(mode);
    for (const term of [
      '"type"',
      '"pillar"',
      '"stairs"',
      '"fence_gate"',
      '"pressure_plate"',
      '"crop"',
      '"sapling"',
      '"leaves"',
      'base_block',
      'wood_type',
      'set_type',
      'weighted_max',
      'max_age',
      'crop_drops',
      'leaves_drops',
      '"textures"',
      'msm:strippable',
      'msm:flammable',
      'item.id',
      '#minecraft:logs',
      'Wood set',
      'Stone set',
      '"Crop"',
      '"Tree"',
      'wood-set',
      'stone-set',
      'add_starter',
      'note_missing_feature',
    ]) {
      expect(text, term).toContain(term);
    }
  });
});

describe('systemPrompt mobs paragraph (ADR 0073 D6)', () => {
  it.each(['chat', 'build'] as const)(
    'names the bases, modes, components, goals, flows and limits in %s mode',
    (mode) => {
      const text = systemPrompt(mode);
      for (const term of [
        '"base"',
        '"animal"',
        '"monster"',
        '"mode"',
        '"fly"',
        '"swim"',
        '"amphibious"',
        'breathes_air',
        '"water_animal"',
        'msm:ranged_attack',
        'msm:tameable',
        'msm:breedable',
        'msm:rideable',
        'msm:variants',
        'msm:boss_bar',
        'projectileItems',
        '"tempt"',
        '"panic"',
        '"leap_at_target"',
        '"ranged_attack"',
        '"renderer"',
        '"auto"',
        '"Pet" (pet:',
        'farm-animal',
        'mount',
        'flying-mob',
        'water-mob',
        '"Boss" (boss:',
        'pet_name',
        'variant_count',
        'variant_<n>_biome',
        '"archer"',
        'add_starter',
        'note_missing_feature',
        'restart',
        'same mod jar',
      ]) {
        expect(text, term).toContain(term);
      }
    },
  );
});

describe('systemPrompt containers and machines paragraph (ADR 0076 D6)', () => {
  it.each(['chat', 'build'] as const)('names the components and the limits in %s mode', (mode) => {
    const text = systemPrompt(mode);
    for (const term of [
      'msm:container',
      'msm:machine',
      'keep_contents',
      'world.getContainer(pos)',
      'recipe_types',
      'vanilla screen',
      'three slots',
      'vanilla data pack leaves out machine recipes',
      'note_missing_feature',
    ]) {
      expect(text, term).toContain(term);
    }
  });
});

describe('systemPrompt portals paragraph (ADR 0078 D5)', () => {
  it.each(['chat', 'build'] as const)(
    'names the type, fields, action and limits in %s mode',
    (mode) => {
      const text = systemPrompt(mode);
      for (const term of [
        'type "portal"',
        'frame_block',
        'return_to',
        'light_portal',
        'on_travel',
        'arrival',
        'Portal to a dimension',
        'need the Fabric mod jar',
        'vertical only',
        'note_missing_feature',
      ]) {
        expect(text, term).toContain(term);
      }
    },
  );
});

describe('systemPrompt particles paragraph (ADR 0081 D7)', () => {
  it.each(['chat', 'build'] as const)(
    'names the kind, the forms and the limits in %s mode',
    (mode) => {
      const text = systemPrompt(mode);
      for (const term of [
        'msm:particle',
        'textures/particle/',
        'frame_ticks',
        'always_show',
        'msm:ambient_particles',
        'spawn_particle',
        'motion',
        'force',
        'options object',
        'minecraft:dust',
        'add_starter "particle"',
        'retextures a vanilla particle',
        'on the client and the server',
        'a restart is needed',
        'note_missing_feature',
      ]) {
        expect(text, term).toContain(term);
      }
    },
  );
});

describe('systemPrompt Script API 1.3 and 1.4 lines', () => {
  it.each(['chat', 'build'] as const)('names the additions in %s mode', (mode) => {
    const text = systemPrompt(mode);
    for (const term of [
      'Script API 1.3',
      'Script API 1.4',
      'world.spawnParticle(particle, pos, options)',
      'world.dayTime',
      '13000 nightfall',
      'world.isRaining',
      'world.isThundering',
      'world.setWeather',
      'world.explode',
      'world.dropItem',
      'world.breakBlock',
      'Entity.remove()',
      'weather is server-wide',
    ]) {
      expect(text, term).toContain(term);
    }
  });
});

describe('systemPrompt rules paragraph (ADR 0082 D10)', () => {
  it.each(['chat', 'build'] as const)(
    'prefers rule books and names the catalogue, plain versus script and the limits in %s mode',
    (mode) => {
      const text = systemPrompt(mode);
      for (const term of [
        'msm:rules',
        'prefer a rule book for behaviour',
        'rather than a script',
        '"only_if"',
        '"<namespace>:rules"',
        '"<subject id>_rules_<trigger>"',
        'Copy as my own script',
        'at most 3 levels deep',
        'at most 50 steps',
        'at most 100 times',
        'at most 64 blocks',
        'needs a game restart',
        'reload',
        'Fabric mod jar',
        'rules.needs-jar',
        'rules.not-in-eject',
        'run_checks compiles the books',
      ]) {
        expect(text, term).toContain(term);
      }
    },
  );

  it('names every catalogue id, plain step, cancellable trigger and template it lists', () => {
    const text = systemPrompt('build');
    const all = [
      ...Object.values(RULES_PROMPT_IDS).flat(),
      ...RULES_PROMPT_PLAIN_STEPS,
      ...RULES_PROMPT_CANCELLABLE,
      ...RULES_PROMPT_TEMPLATES,
    ];
    for (const id of all) expect(text, id).toMatch(new RegExp(`\\b${id}\\b`));
    expect(RULES_PROMPT_PLAIN_STEPS.every((id) => RULES_PROMPT_IDS.steps.includes(id))).toBe(true);
    expect(RULES_PROMPT_CANCELLABLE.every((id) => RULES_PROMPT_IDS.triggers.includes(id))).toBe(
      true,
    );
  });
});

describe('systemPrompt vehicles, key binds and HUD paragraphs (ADR 0091 D8)', () => {
  it.each(['chat', 'build'] as const)(
    'names the kinds, flows, keys and limits in %s mode',
    (mode) => {
      const text = systemPrompt(mode);
      for (const term of [
        'msm:vehicle',
        'msm:key_bind',
        'msm:hud',
        'max_speed in blocks a tick',
        'the first seat drives',
        "Its item has the vehicle's id",
        '"Car" (vehicle-car)',
        '"Tank" (vehicle-tank',
        '"Plane" (vehicle-plane)',
        '"Boat" (vehicle-boat)',
        'car_name',
        'fire (B), second fire (V), horn (H) and descend (Left Alt)',
        'never a key bind',
        'default_key',
        'key.keyboard.j',
        'msm:on_press',
        'msm:on_release',
        'msm:while_held',
        'a button for every player',
        'while a screen or the chat is open',
        '"above_hotbar"',
        '{value}',
        'speed in blocks a second',
        'rules.counter.<name>',
        'show_hud, hide_hud and set_hud',
        'not with show_action_bar',
        'needs a game restart',
        'never run on rails',
        'hoppers do not reach their storage',
        'controls.needs-jar',
        'vehicles.needs-jar',
        'note_missing_feature',
        // Script API 1.5 (B421).
        'Script API 1.5',
        'player.showHud(id)',
        'player.setHud(id, value)',
        'Entity.asVehicle()',
        'damageTaken and setDamageTaken',
        'ammo(weapon) and setAmmo',
        'key.pressed',
        'vehicle.destroyed',
        'not reported to scripts',
      ]) {
        expect(text, term).toContain(term);
      }
    },
  );
});

describe('systemPrompt vanilla parity paragraphs (ADR 0101 D7)', () => {
  it.each(['chat', 'build'] as const)(
    'names the types, components, kinds, flows and limits in %s mode',
    (mode) => {
      const text = systemPrompt(mode);
      for (const term of [
        '"bed" (rule "bed" or "straw_bed"',
        '"hanging_sign" (wood_type required)',
        '"stem" (fruit block required',
        '"<id>_wall"',
        '"<id>_attached"',
        'hanging_gui',
        'msm:waterloggable',
        'msm:weathering',
        'msm:waxable',
        '"oxidized"',
        'honeycomb',
        'Machines cannot age',
        'msm:item_inventory',
        'sneak_use',
        'msm:bundle',
        'bundle_textures',
        'max_stack_size 1',
        'bags never go into bags',
        'msm:command',
        'msm:creative_tab',
        '$(name)',
        'never both',
        'feedback_text',
        '"as_listed" or "by_name"',
        'is not registered under that name',
        'raw macro text',
        'names or selectors',
        'permission level 2',
        'block items, then items, then spawn eggs',
        'shows no picture',
        '/reload',
        '"Lights" (lights',
        '"Bed" (bed',
        '"Copper set" (copper-set',
        '"Backpack" (backpack',
        '"Custom command" (custom-command',
        '"Creative tab" (creative-tab',
        'export.needs-jar',
        'For custom commands and creative tabs use',
      ]) {
        expect(text, term).toContain(term);
      }
      expect(text).not.toContain('Signs, hanging signs, boats and shelves are not available');
    },
  );
});

describe('systemPrompt traders, jobs, storage, shoulder pets, fluids and dimension types (ADR 0101 D7, batch 2)', () => {
  it.each(['chat', 'build'] as const)(
    'names the kinds, components, ids, flows, codes and limits in %s mode',
    (mode) => {
      const text = systemPrompt(mode);
      for (const term of [
        'msm:trader',
        'msm:villager_profession',
        'msm:storage',
        'msm:shoulder_riding',
        'msm:fluid',
        'minecraft:villager_trade',
        'minecraft:trade_set',
        'minecraft:tag/villager_trade',
        'minecraft:dimension_type',
        // The trade editor's layout (B480).
        '"<id>/level_<n>"',
        '"#<id>/level_<n>_trades"',
        '"<id>/level_<n>/<price>_<product>"',
        'emerald_copper_ingot',
        'update_element the mob',
        // Professions (ADR 0098 D2, B476).
        '"<id>/level_1" to "<id>/level_5"',
        'two random trades',
        '"#minecraft:<job>/level_<n>"',
        'entity/villager/profession/',
        // Storage and shoulders (ADR 0098 D3, D4 as amended).
        'needs_chest',
        'inventory key while riding',
        'at most 0.7 blocks wide',
        'two pets at most, one on each shoulder',
        // Fluids (ADR 0099 with B475's findings).
        'behaves_like',
        'ceil(8 / drop_off) - 1',
        '"<id>_bucket"',
        '"flowing_"',
        'on_entity_inside',
        'only vanilla lava does',
        'blocks.fluidModel is "two_fluids"',
        'a resource pack can repaint a fluid',
        // Dimension types (ADR 0100).
        'worldgen.dimensionHeight',
        'worldgen.environmentAttributes',
        'minecraft:visual/sky_color',
        'minecraft:visual/has_sky_occluder',
        'Gravity per dimension',
        // Limits for the user (B474).
        'no gossip, no Hero of the Village',
        'Villager Trade Rebalance experiment',
        // Flows.
        '"Wandering merchant" (wandering-merchant',
        '"Village job" (village-job',
        '"Fluid" (fluid',
        '"Carries a chest"',
        '"Rides on your shoulder"',
        '"Give it its own sky and rules"',
        'export.not-in-eject',
        'note_missing_feature',
      ]) {
        expect(text, term).toContain(term);
      }
      for (const code of VILLAGERS_FLUIDS_PROMPT_CODES) expect(text, code).toContain(`"${code}"`);
      for (const id of VILLAGERS_FLUIDS_PROMPT_TEMPLATES) expect(text, id).toContain(id);
      for (const answer of Object.values(VILLAGERS_FLUIDS_FLOW_ANSWERS).flat()) {
        expect(text, answer).toContain(answer);
      }
      // Fluids and dimension types are no longer listed as missing.
      expect(text).not.toContain('fluids and energy are not available');
      expect(text).not.toContain('dimension types cannot be edited here');
    },
  );
});

describe('systemPrompt plants, pots, storage, sounds and vanilla block rules (ADRs 0103 to 0106, ADR 0112 D2, batch 1)', () => {
  it.each(['chat', 'build'] as const)(
    'names the types, fields, components, kinds, flows, codes and limits in %s mode',
    (mode) => {
      const text = systemPrompt(mode);
      for (const term of [
        // The five types (ADR 0103 D1, D2 as frozen by B506).
        '"growing_plant"',
        '"column_plant"',
        '"multiface"',
        '"dripleaf"',
        '"flower_pot"',
        'max_age 0 to 25',
        'at most 26 blocks',
        'growth_chance',
        'needs_water',
        'berries { item, light }',
        'style "cane", "cactus" or "bamboo"',
        'min_height',
        'blocks.plantSoils',
        'needs_water_nearby',
        'touch_damage',
        'tilt_ticks [2, 10, 10]',
        'grows_into',
        'pot (default "minecraft:flower_pot")',
        '"<id>_plant"',
        '"<id>_shoot"',
        '"<id>_stem"',
        '"<pot path>_<plant path>"',
        'head_berries',
        'stem_bottom',
        // Storage (ADR 0104 D3 to D6).
        'double, per_player',
        'one six-row chest',
        'as an ender chest',
        'rod, button, pressure_plate, fence, fence_gate and wall',
        'lightning scrapes it back',
        'double chests hold water by themselves',
        'containers and machines included',
        // Sounds, set types and pairs (ADR 0105 as frozen by B506).
        'block_sounds',
        'blocks.soundTypes',
        'blocks.soundModel is "block_sound_set"',
        'after the world is opened again',
        'or an own set type object',
        'can_open_by_wind_charge',
        'arrows_press',
        'plate_sensitivity "everything"',
        'msm:flattenable',
        'msm:tillable',
        'msm:vanilla_block_rules',
        'burn_odds and ignite_odds',
        "replaces vanilla's and warns",
        // Data kinds (ADR 0106 D1, D2).
        'minecraft:decorated_pot_pattern',
        'minecraft:block_transformer',
        'minecraft:test_environment',
        'minecraft:test_instance',
        'minecraft:sulfur_cube_archetype',
        'minecraft:context_int_provider',
        'minecraft:context_float_provider',
        'minecraft:post_effect',
        'minecraft:shader',
        'minecraft:waypoint_style',
        'Import assets, Shaders',
        'MSM does not check them',
        'Wolf sounds: minecraft:wolf_sound_variant',
        // Flows (B508, B518).
        '"Cave plants" (cave-plants',
        '"Desert plants" (desert-plants',
        '"Flower pot" (flower-pot',
        '"Banner pattern" (banner-pattern',
        '"Armour trim" (armour-trim',
        '"Glider" (glider',
        '"Pot pattern" (pot-pattern',
        'fence_gate, wall and chest',
        'vanilla items with components',
        // The limits (plan N1 to N9, the notes of B509 to B518).
        'export.needs-jar',
        'export.not-in-eject',
        'holds only the plants it lists',
        'looks flat in it',
        'flowers potted',
        'lightning ignores waxed blocks',
        'project rods do not attract it',
        'copper golems do not wax or scrape project blocks',
        'a double chest always holds water',
        'follow the player, not the block',
        'a machine cannot age',
        'from its spawn egg',
      ]) {
        expect(text, term).toContain(term);
      }
      for (const code of PLANTS_STORAGE_PROMPT_CODES) expect(text, code).toContain(`"${code}"`);
      for (const id of PLANTS_STORAGE_PROMPT_TEMPLATES) expect(text, id).toContain(id);
      for (const answer of Object.values(PLANTS_STORAGE_FLOW_ANSWERS).flat()) {
        expect(text, answer).toContain(answer);
      }
      // No longer described as missing.
      expect(text).not.toContain('Containers and machines cannot hold water or age');
      expect(text).not.toContain('No glow lichen, kelp');
    },
  );

  it('mentions the Try it Grow and Lightning tools', () => {
    const text = systemPrompt('chat');
    expect(text).toContain('Grow tool');
    expect(text).toContain('Lightning tool');
  });
});

describe('systemPrompt buckets, flight, habits, boats, fluids 2, villager looks, game rules and statistics (ADRs 0107 to 0111, ADR 0112 D2, batch 2)', () => {
  it.each(['chat', 'build'] as const)(
    'names the fields, components, kinds, flows, codes and limits in %s mode',
    (mode) => {
      const text = systemPrompt(mode);
      for (const term of [
        // Traders 2, villager homes and looks (ADR 0107 as amended).
        'reputation { hurt',
        'gift_item',
        'decay_per_day',
        'price_step',
        'demand (default true',
        'work_site, a block or "#" tag',
        'within 16 blocks',
        "not vanilla's gossip",
        'only while they work',
        'Villagers claim a project bed',
        'msm:villager_type',
        'entity/villager/type/<path>',
        'entity/zombie_villager/type/<path>',
        'entities.villagerTypes',
        'only a look and a biome list',
        // Fluids 2 (ADR 0108 as amended).
        'mixing: 1 to 16 rules',
        'cauldron { levels }',
        'bottle { food, effects, on_drink }',
        '"<id>_cauldron"',
        '"<id>_bottle"',
        '1.6 seconds',
        'boats float and paddle on a water-like fluid',
        'dispensers do not fill or empty project cauldrons',
        // Mobs 2 (ADR 0109 as amended).
        'msm:bucketable',
        '"<id>_bucket" (stacks to 1',
        'bucket_display_name',
        '"hover" (floats hover_height',
        '"phase" (flies as "fly"',
        '"swoop"',
        '"roost"',
        '"collect_items"',
        '"dig_items"',
        '"play_dead"',
        '"barter"',
        'dash { power',
        'two pets at most',
        'parrots keep their shoulders',
        "a warden's senses",
        'keeps its normal pose',
        // Boats (ADR 0110).
        'msm:boat',
        '"<wood>_chest_boat"',
        '"<wood>_chest_raft"',
        'entity/boat/<wood>',
        'entity/chest_boat/<wood>',
        '"#minecraft:chest_boats"',
        'by dispensers',
        "reuses vanilla's pictures",
        // Commands, Rules, game rules and statistics (ADR 0111).
        '"player_crafted"',
        '"player_advancement"',
        'Crafters and dispensers do not fire',
        'recipe advancements',
        '"command_argument"',
        'world.gameRule(id)',
        'player.addStat(id, amount)',
        'player.openDialog(id)',
        'event.args',
        'item.picked_up',
        'player.woke',
        'rules.not-in-eject',
        '"<namespace>:allow_<name>"',
        // Limits N10 to N26 in plain words.
        "fixed at the game's start",
        'fish buckets are for swimming mobs only',
        "vanilla's three formats",
        'the Java project export includes all of it',
        'checked in the game',
        // Q27: gravity the vanilla way.
        'minecraft:gravity base set',
        // Flows.
        '"Villager look" (villager-look',
        '"Game rule" (game-rule',
      ]) {
        expect(text, term).toContain(term);
      }
      for (const code of MOBS_COMMANDS_PROMPT_CODES) expect(text, code).toContain(`"${code}"`);
      for (const id of MOBS_COMMANDS_PROMPT_TEMPLATES) expect(text, id).toContain(id);
      for (const answer of Object.values(MOBS_COMMANDS_FLOW_ANSWERS).flat()) {
        expect(text, answer).toContain(answer);
      }
      for (const [flow, parameter] of Object.entries(NEW_FLOW_PROMPT_IDS)) {
        expect(text, flow).toContain(flow);
        expect(text, parameter).toContain(parameter);
      }
      // No longer described as missing or left out.
      expect(text).not.toContain('prices do not change with demand or reputation');
      expect(text).not.toContain('cauldrons, bottles and potions of a fluid');
      expect(text).not.toContain('fetching items like an allay');
      expect(text).not.toContain('and the Java project export leaves them out');
    },
  );

  it('names the two new flows with their name parameter', () => {
    expect(NEW_FLOW_PROMPT_IDS['villager-look']).toBe('look_name');
    expect(NEW_FLOW_PROMPT_IDS['game-rule']).toBe('rule_name');
  });
});

describe('systemPrompt Try it line', () => {
  it('says Try it proves nothing and points to Play', () => {
    for (const mode of ['chat', 'build'] as const) {
      const text = systemPrompt(mode);
      expect(text).toContain('Never tell a user that Try it proved');
      expect(text).toContain('Play in Minecraft');
    }
  });
});

describe('systemPrompt textures (ADR 0141 D7)', () => {
  it("lists only Blockloom's recipes once, in words", () => {
    const rows = Object.values(TEXTURE_PROMPT_RECIPES).flat();
    const ids = rows.map(([id]) => id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(ART_RECIPE_NAMES as readonly string[], id).toContain(id);
    const text = systemPrompt();
    for (const row of rows) expect(text, row[0]).toContain(recipeInWords(row));
    // No recipe Blockloom does not draw is offered by name (core 1.17.0, B950: only the lucky
    // block, named in words as a placeholder).
    expect(TEXTURES).not.toMatch(/\blucky_block\b/);
    for (const id of [
      'sword',
      'polished_stone',
      'armor_layer_1',
      'effect_icon',
      'particle_spark',
    ]) {
      expect(ids, id).toContain(id);
    }
    // Words that only repeat the id are left out; the others stay.
    expect(recipeInWords(['sword', 'a sword'])).toBe('sword');
    expect(recipeInWords(['door_top', 'a door top'])).toBe('door_top');
    expect(recipeInWords(['knife', 'a throwing knife'])).toBe('knife (a throwing knife)');
  });

  it('says Blockloom draws the recipes and the rest are placeholders, with the other routes', () => {
    for (const mode of ['chat', 'build'] as const) {
      const text = systemPrompt(mode);
      expect(text).toContain('Blockloom draws them from a recipe');
      expect(text).toContain('plain placeholder');
      expect(text).toContain(
        `"${APP_MAP_LABELS.makeWithAi}", their own picture or Picture to texture`,
      );
      expect(text).toContain('any placeholder picture');
      expect(text).toContain("never traced or recoloured from Mojang's");
      expect(text).toContain('"Draw it for me"');
      expect(text).not.toContain('Minecraft-like style');
      expect(text).not.toContain('MSM drew');
    }
  });
});

describe('systemPrompt worlds and the live world map (ADR 0119, B590)', () => {
  it.each(['chat', 'build'] as const)(
    'names the five world flows and their answers in %s mode',
    (mode) => {
      const text = systemPrompt(mode);
      for (const [flow, title] of [
        ['world-islands', 'Islands'],
        ['world-mountains', 'Tall mountains'],
        ['world-one-biome', 'One biome everywhere'],
        ['world-caves', 'Caves only'],
        ['world-empty-sky', 'Empty sky with a start island'],
      ] as const) {
        expect(text, flow).toContain(`"${title}" (${flow}: world_name`);
        expect(NEW_FLOW_PROMPT_IDS[flow]).toBe('world_name');
        for (const answer of WORLD_FLOW_ANSWERS[flow])
          expect(text, `${flow}: ${answer}`).toContain(answer);
      }
      expect(text).toContain('"Make a world"');
    },
  );

  it('says the map shows the changes, with the labels of the app', () => {
    const text = systemPrompt('build');
    for (const label of [
      'Preview tab',
      '"Biomes", "Height", "Side cut" and "Climate"',
      '"Seed of one of my worlds"',
      '"Compare with vanilla"',
      '"Value map"',
      '"Scatter"',
      '"See it on the map" and "Walk in it"',
      '"My world generation"',
      '"Make the land around me"',
      'say that the map and the ground show the change',
    ]) {
      expect(text, label).toContain(label);
    }
  });

  it('states the limits in plain words', () => {
    const text = systemPrompt('chat');
    for (const limit of [
      "not the game's generator",
      'Play is the real check',
      'trees, plants and ores are about right',
      'carved caves too, only on the Side cut and in Try it',
      'buildings and the land the game shapes around them are not drawn',
      'show their real land with one biome',
      'the End is about right',
      'biome borders are only about right (the map says so)',
      'debug worlds are only in the game',
    ]) {
      expect(text, limit).toContain(limit);
    }
    // Try it's ground is there now.
    expect(text).not.toContain('world generation and other dimensions are not there');
  });

  it('never carries a vanilla worldgen file or path (ADR 0119 D2)', () => {
    for (const mode of ['chat', 'build'] as const) {
      const text = systemPrompt(mode);
      expect(text).toContain("You never receive Minecraft's own world generation files");
      expect(text).not.toMatch(/data\/minecraft\//);
      expect(text).not.toMatch(/worldgen\/[a-z_/]+\.json/);
      expect(text).not.toContain('noise_router');
      expect(text).not.toContain('"final_density":');
    }
  });
});

describe('the prompt in topic files (B681)', () => {
  // The SHA-256 of each run size's text taken before the split into `src/prompt/`. Wording
  // changes (B682 onwards) move these on purpose, with a line in the brief that does it.
  // B682 moved it once, on purpose (ADR 0125 D2, D6, D7): one text for both run sizes, the
  // contradictions of F8 fixed, how to speak and the map of the app added. B683 moved it once
  // more, for three sentences its truth test found false: Try it runs an event's run_function
  // (B613), a script's particle count is capped at 1000 only with motion, and no mob flow
  // offers the cube_creature preset. B617 moved it once more, for the data live views topic
  // (`src/prompt/live-views.ts`: the kinds with a live view, their labels and the limits). B553
  // moved it for Rules 3's 25 catalogue ids for games, ADR 0127 for the step `set_on_fire`, and B558
  // for Try it's games grounds ("Empty sky", "One of my buildings") and the commands `place` and `random`.
  // B557 moved it for the Home tile "Make a game" and the drawn recipes lucky_block, flag and timer.
  // B561 moved it for the games topic (`src/prompt/games.ts`: the games kinds, the game flows,
  // Play my game, maps, builds from the game, Try it's games grounds and the limits).
  // Try it's commands moved it for advancement, spawnpoint and team in the Try it commands list.
  // B632 moved it for the looks and sounds topic (`src/prompt/looks.ts`: the kinds with a look or
  // Play, their labels and the limits 3L1 to 3L12).
  // B669 moved it for search_library: a starter is found with the user's words before listing
  // (ADR 0124 D12).
  // ADR 0129 D4 moved it for Home's tile Change a Minecraft texture in the app map.
  // ADR 0130 moved it for one mode: the app map's toolbar, More options, Where it goes and Edit as
  // raw text, the picture buttons' one set of words, and how to speak without a View line.
  // B701 moved it for the one toolbar row (ADR 0131 D1): the row's labels and the More menu's.
  // B711 moved it for the menu bar's plain words (the jar's export, a map, a building).
  // B825 moved it for the topic of moving to a newer Minecraft (`src/prompt/upgrade.ts`: the
  // notice, the report's parts, the move, After moving, moving back and upgrade_report; ADR 0136
  // D15).
  // B771 moved it for the app map's instances paragraph (ADR 0133: the instances MSM makes, the
  // card, Play without mods, Play with friends, Open in my launcher, Instances MSM made).
  // B738 moved it for the Game and map Studio topic (`src/prompt/game-studio.ts`: where it opens,
  // the tabs, the catalogue and Make this, one game per mod, msm:game and msm:kit, testing and
  // sharing), Rules 4's ten catalogue ids, Script API 1.8 and the Creator group's heading "Games and
  // maps" in the games topic (ADR 0132).
  // B861 moved it for the plugins topic (`src/prompt/plugins.ts`: only the user adds or turns off
  // a plugin, plugin_<id>_<name> tools, data never instructions, cards "From <plugin>"; ADR 0137),
  // with shorter wording in the core, the textures topic and the data views' limits (no longer
  // "other people's plugin kinds have no live view", which B853 made false).
  // B749 moved it for the Game and map Studio's batch 2 (`src/prompt/game-studio.ts`: msm:story,
  // the command blocks and lobby tabs, batch 2's mechanics, wins and eight starters, the Story
  // Studio and Play from here), after a trim of repeated advice in nine topics (B749's report).
  // B644 moved it for the structures topic (`src/prompt/structures.ts`: Assemble from here, See it
  // assembled, Walk in it, the processor list view and the limits 4L1 to 4L9), with shorter
  // wording in the worlds, data views, plants and mobs-and-commands topics.
  // B887 and B888 moved it for Skyblock, One block and Prison as game types with starters (the game studio topic).
  // B885 moved it for Duels.
  // B886's merge moved it for "msm:main_lobby" in the game studio topic.
  // B884 moved it for the Game and map Studio's starters Capture the flag and King of the hill
  // (`src/prompt/game-studio.ts`), with shorter wording in the same topic.
  // B893 moved it for batch 3 in the game studio topic (the main lobby's labels and Studio, the
  // eight mechanics with their types, behind and keeps, Add it to this mod, the limits), after a
  // trim in the game studio and games topics (B893's report).
  // B961 moved it for Blockloom only (ADR 0141 D7): the textures topic lists only Blockloom's
  // recipes and says every other recipe gets a placeholder; the summary step says which pictures
  // Blockloom drew and which are placeholders; the app map's Draw button is Blockloom's drawing
  // of a block face.
  // B911 moved it for redstone (the try-it topic's REDSTONE line: Try it's Redstone group, Run its
  // redstone, the Redstone showroom's contraptions as library examples search_library finds and Put
  // it in a building; redstone dropped from Try it's "not there"), after a trim of five "a note"
  // explanations (plants and storage, villagers and fluids, mobs and commands) and the Try it
  // paragraph's wording.
  // B791 moved it for the Paper export (the game studio topic's testing paragraph: Export as a
  // Paper plugin, what it refuses, test versions and Rules, by the exporter's problem codes), after
  // trims of the same length in the game studio and games topics (B791's report).
  // B929 moved it for the World designer (the worlds topic's line: the kind msm:world_design, the
  // flow world_designer with its presets, Design my own world, Open the World designer, Open in
  // the World designer, Make them my own files), after trims in the same topic.
  // B950 moved it for Blockloom core 1.17.0 (the textures topic: every recipe but the lucky block
  // drawn, in five families with their sizes; the app map's and read tools' wording).
  // B1009b moved it for the client format (ADR 0142): msm:screen, machine slots, variant models
  // and held items said truthfully, with what the runtime and Studios do not use yet.
  // B1012 moved it for the fluid template msm_fluid_foggy in the villagers and fluids topic's list.
  // B1020 moved it for the mobs topic: a GeckoLib mob aims too (the aim animation or the fixed pose).
  // B1008 moved it for Script API 1.9 (variants, block animations, slot roles) and the Rules
  // steps set_variant and play_block_animation and the condition mob_variant.
  // B1016 moved it for the client batch as it runs: displays, screens with Run it, emitters, a
  // fluid's own fog and a portal's own overlay said as real, needing the Fabric mod jar.
  // B1058 moved it for the Studio header's new labels (Hide preview, Ask about this).
  // B1043 moved it for World designer part 2 in the worlds topic: a design's own Nether and End,
  // the nearest preset's banner, the example Crimson Isles and carved caves drawn about right on
  // the Side cut and in Try it, paid for by trims in the same topic.
  // B1062 moved it for the worlds topic's live map: a worldgen element shows live beside its form
  // (or the Preview tab, which shows only while the preview is hidden, ADR 0143 D21).
  // B1087 moved it for redstone part 2 in the try-it topic (sticky pistons, the push limit, parts
  // powered from the block above them, item frames, flowing water and lava, items, minecarts, TNT
  // and sculk sensors; the Lightning tool powers a lightning rod; flowing liquids no longer "not
  // there"), paid for by trims in the same topic's Try it paragraph.
  // B1124 moved it for Copy a building (ADR 0145 A12): the app map's third paragraph (the File
  // menu's Copy a building, its four sources, photos read only through Read my photos in a run
  // with a tool of its own), paid for by trims of wording in the app map, how to speak, the core's
  // rules, the data views and the moving topic (B1124's report); the budget unchanged.
  // B1107 moved it for Rules on Paper (ADR 0144): rules run in a Paper plugin, four player
  // triggers play from a data pack alone, the Paper codes export.paper.rules-run and
  // export.paper.rule-needs-mod in place of the retired one, paid for by trims of wording in the
  // Rules and games topics (110,230 characters).
  // B1131 moved it for Home's tiles Copy a building and Convert a world in the app map's tile
  // list (110,268 characters); the budget unchanged.
  // B1177 moved it for the Try it follow-ups (ADR 0147): the Try it paragraph's limits say what is
  // now about right (block shapes, sprinting and swimming, working screens and furnaces, mobs'
  // goals, health and death, light and night, Minecraft's sounds, saplings' trees, portals to a
  // window) and no longer "one Overworld" (110,295 characters); the budget unchanged.
  // B1187 moved it for the Redstone follow-ups (ADR 0138 Part 3): the redstone line says item
  // frames are hung by hand and sculk sensors hear players and mobs (not sneaking), paid for by
  // trims in the same topic (the chat box's sentence, portals to a window, the showroom's
  // sentence) (110,300 characters); the budget unchanged.
  // B1201 (Plain everywhere, ADR 0148 D5) moved it: wolf sound variants are a kind again, so the
  // absence goes, the more data kinds name minecraft:wolf_sound_variant and the looks name five
  // sound sets, paid for by a shorter sulfur cube clause; the budget unchanged.
  // B1204 (Plain everywhere, ADR 0148 D3, D2) moved it: how to speak says Add asks just a name
  // ("Ruby block") and makes the id from it, kinds with no Studio show their keys as words and
  // every key is in Every setting, paid for by the app map's More options clause (said once, in
  // how to speak), a shorter My things menu and picture service clause and the review's buttons
  // in fewer words (110,298 characters); the budget unchanged.
  // B1224 (Change anything in Minecraft, ADR 0150 D12) moved it: the app map's tile list names
  // Change something in Minecraft in the place of Change a Minecraft texture, paid for by the
  // effects topic's jukebox example in fewer words (110,296 characters); the budget unchanged.
  // B1215b moved it: the vehicles topic names B as the runtime's fire key in the place of R, which
  // the newest release binds to key.repeatRecipeOrTrade (110,296 characters); the budget unchanged.
  // B1216 (the release re-pin, ADR 0149 D4 and D5) moved it: the data kinds name dispense behaviours,
  // the move topic says where new mods start and what a version lacks yet, and the Paper code is
  // for a version without Paper, not a test version; paid for by the "not available" claims
  // leaning on the core rule to propose the closest version and call note_missing_feature, and
  // "read kind_schema ... first" (110,296 characters); the budget unchanged.
  // B1232 (Change anything in Minecraft, ADR 0150 D11) moved it: the app map says what Change
  // something in Minecraft lists and its two ways in, proposed with minecraft_file (also in the
  // list of proposals); textures are never traced or recoloured from Mojang's; paid for by
  // shorter core rules (never claim, proposals, run_checks, schemas first, the other routes) and
  // the summary's placeholder clause (110,283 characters); the budget unchanged.
  // B1244 (Bring in a pack or mod, ADR 0151) moved it: the app map's tile list names Home's tile
  // Bring in a pack or mod after Surprise me (110,309 characters); the budget raised to 110,400.
  // B1316 (Export for Bedrock, ADR 0155 D15) moved it: the app map names Export for Bedrock…,
  // its card What Bedrock gets, Left out and a thing's On Bedrock tab, read with bedrock_check,
  // and that only the user exports; paid for by rewording the head (pack files, the mod jar, the
  // proposals waiting for the user), the core rules (retry, run_checks again), the map's limits,
  // Copy a building's photo run, Reload, the plugins' head and the move notice (110,390
  // characters); the budget unchanged.
  // B1255 (Bring in a pack or mod, ADR 0151 D16) moved it: the app map names "Bring in a pack or
  // mod…" with its three sources, "What this mod does", read with whats_in_mod, and its "Change
  // this mod", and that only the user brings one in; paid for by rewording the mobs-and-commands
  // limits (the Java project export includes all of it), the core rules (MSM's other routes), the
  // plan's order and build steps, the plants' lightning rod and Try it's "proved" (110,397
  // characters); the budget unchanged.
  // B1269 (Publish to Modrinth, ADR 0152 D16) moved it: the app map names "Publish to Modrinth…"
  // (File, Export), the token in Settings' "Modrinth", the question "Did AI make a large part of
  // this mod?" and "Publish", and that only the user publishes and the helper never asks for or
  // reads the token; paid for by rewording the app map's own lines (the toolbar, a thing's last
  // part, Home's tiles, the showcase, Problems, Share my mod, the picture service, the Wishlist,
  // the instances and the server, Copy a building, What this mod does) (110,399 characters); the
  // budget unchanged.
  // The trim pass (ADR 0125 D7) moved it: the same facts in fewer words across the effects,
  // vanilla additions, potions, script API, blocks, containers, portals, particles, mobs,
  // vehicles, key binds, vanilla parity, traders, jobs, storage, fluids, plants, sounds, boats,
  // rules and map topics, and the problem codes without the glosses that only restate the code
  // (110,399 to 107,373 characters); the budget unchanged at 110,400.
  // B1283 (Project history, ADR 0153 D12) moved it: the app map names "History…" (File), "Save a
  // point…", "Compare with now", "Go back to this point" and the point "Before the AI helper's
  // changes", and that only the user goes back (107,373 to 107,622 characters); the budget
  // unchanged.
  // B1295 (Will it slow the game?, ADR 0154 D12) moved it: the app map names the page "Will it
  // slow the game?", which finds heavy functions and performance_check reads, levels as estimates
  // and never milliseconds, and "Run it for ten seconds", "Fix it" and "Measure in Minecraft" as
  // the user's (107,622 to 107,820 characters); the budget unchanged.
  // B1347 (the approved reserves, ADR 0151 R1 to R4, ADR 0157) moved it: the app map's Bring in
  // line names a Bedrock pack, the fourth source "From another site" and why CurseForge's files are
  // downloaded on its site; a new line names "Bring in a modpack…" (File or the Modpack Studio),
  // "What this modpack is made of", Find online's "Modpacks", and on What this mod does "Make a
  // changed copy for my game", "Put it in my game…" and "Put the original back", only the user's;
  // the mobs topic says the Java project draws mobs with MSM's renderer on a version without
  // GeckoLib and refuses "geckolib" ones there; the move topic's list of what a version may lack
  // drops the Java project (107,820 to 108,433 characters); the budget unchanged.
  // B1362 (GeckoLib on the newer target, ADR 0157 F11) moved it: the mobs topic says the Java project draws
  // mobs with GeckoLib, on some versions only in a project with a "geckolib" mob, else with MSM's
  // renderer, refusing "geckolib" ones on a version without GeckoLib (108,433 to 108,495
  // characters); the budget unchanged.
  // B1412 (Export as a mod…, ADR 0159 D6) moved it: the app map's export label is "Export as a
  // mod…" (108,495 to 108,493 characters); the budget unchanged.
  // B1418 (NeoForge mods, ADR 0159 D10) moved it: the app map names "Which mod loader is it for?"
  // (New project, Pack settings), says a NeoForge jar carries all a Fabric mod jar does, that
  // "Export as a mod…" makes one per loader, that Play runs the first and "Play on NeoForge" the
  // other, and that the Java project is Fabric only (108,493 to 108,768 characters); the budget
  // unchanged.
  // B1443 (Bedrock projects, ADR 0160 D9) moved it: the app map names "Which Minecraft is it
  // for?" with the project context's Made for line, the ids Bedrock takes, "Bedrock only" and
  // "Test in Bedrock" as the user's (108,768 to 108,916 characters; short, as the prompt is in the
  // window's first paint); the budget unchanged.
  // B1463 (the catalogue's templates, ADR 0161 D10) moved it: one line after the plugins topic
  // says templates others share are found with find_template over Get more's "Templates", named
  // with "See it", and only the user adds one (108,916 to 109,034 characters); the budget
  // unchanged.
  // B1484 (working together, ADR 0162 D12) moved it: the app map's last line names "Work
  // together…" and "Join a mod…" with the context's Working together line and says only the user
  // invites (109,034 to 109,247 characters); the budget unchanged.
  const PINNED = '861a3b8f2d4053f34a64a5394b538973467b704bd4780862dcb952db2d73ec9c';

  it.each(['chat', 'build'] as const)('the %s run gets the pinned text', (mode) => {
    const hash = createHash('sha256').update(systemPrompt(mode)).digest('hex');
    expect(hash).toBe(PINNED);
  });

  it('writes the optional context lines only when given', () => {
    const base = {
      targetId: 'mc-test',
      mcVersion: '1.0',
      namespaces: ['a'],
      kindCounts: {},
      hasModElement: true,
      pendingSummary: '',
    };
    const plain = projectContextBlock(base).split('\n');
    const full = projectContextBlock({
      ...base,
      modName: 'My Mod',
      open: { id: 'a:ruby', kind: 'msm:item', name: 'Ruby' },
    }).split('\n');
    expect(full.length).toBe(plain.length + 2);
    expect(full).toContain('Mod: My Mod');
    expect(full).toContain('Open: Ruby (a:ruby, msm:item)');
    expect(full.filter((l) => !/^(Mod|Open): /.test(l))).toEqual(plain);
  });

  it('says which Minecraft the mod is made for only when not Java (ADR 0160 D9, B1443)', () => {
    const base = {
      targetId: 'mc-test',
      mcVersion: '1.0',
      namespaces: ['a'],
      kindCounts: {},
      hasModElement: true,
      pendingSummary: '',
    };
    const plain = projectContextBlock(base).split('\n');
    expect(projectContextBlock({ ...base, edition: 'java' }).split('\n')).toEqual(plain);
    const bedrock = projectContextBlock({ ...base, edition: 'bedrock' }).split('\n');
    expect(bedrock).toContain('Made for: bedrock');
    expect(bedrock.filter((l) => !l.startsWith('Made for: '))).toEqual(plain);
    expect(projectContextBlock({ ...base, edition: 'both' }).split('\n')).toContain(
      'Made for: both',
    );
    // The prompt's line names the context's Made for.
    expect(systemPrompt()).toContain("(context's Made for)");
  });
});

describe('the prompt made true (B682, ADR 0125 D2, D6, D7)', () => {
  const text = systemPrompt();

  it('is one text for both run sizes and tells the user to switch nothing (D2)', () => {
    expect(systemPrompt('chat')).toBe(systemPrompt('build'));
    expect(systemPrompt()).toBe(systemPrompt('build'));
    expect(text).not.toMatch(/Mode: (chat|build)/);
    expect(text).not.toMatch(/build mode|chat mode|switch to/i);
  });

  it('stays within its size budget of 110,400 characters (ADR 0125 D7, raised by B617, B553, B561 the Try it commands, B632, B825, B771, B738, B644, B887 and B1244)', () => {
    expect(text.length).toBeLessThanOrEqual(110_400);
  });

  it('searches the library before listing starters or templates (ADR 0124 D12, B669)', () => {
    expect(text).toContain(
      "search_library with the user's words finds it, its parameters and the values the words give, before list_starters or list_templates",
    );
    expect(TOOL_CATALOGUE.some((tool) => tool.name === 'search_library')).toBe(true);
  });

  it('F8 a: boats are the msm:boat component, never "not available"', () => {
    expect(text).toContain('boats of vanilla\'s kind are the "msm:boat" component');
    expect(text).not.toMatch(/Boats[^.]*not available/i);
    expect(text).toContain('Shelves are not available');
  });

  it('F8 b: block.place is an event of Script API 1.6, which has its paragraph', () => {
    expect(text).not.toContain('Still missing');
    expect(text).not.toMatch(/block\.place[^.]*missing/);
    const at = text.indexOf('- Script API 1.6 adds');
    expect(at).toBeGreaterThan(text.indexOf('- Script API 1.5 adds'));
    const paragraph = text.slice(at, text.indexOf('\n', at));
    for (const event of SCRIPT_API_PROMPT_VERSIONS['1.6'].events) {
      expect(paragraph, event).toContain(event);
    }
    expect(paragraph).toContain('block.place before a player places a block');
    expect(text).toContain('Changing a damage amount from a script is not available');
  });

  it('F8 c: an effect is brewed through an msm:potion that names it', () => {
    expect(text).not.toContain('Effects are not brewable');
    expect(text).toContain('to brew it, propose an "msm:potion" that names it');
  });

  it("F8 d: Try it's chat box runs the game's commands and the project's functions (B606)", () => {
    expect(text).not.toContain('not carried out');
    const at = text.indexOf('- Try it (');
    const paragraph = text.slice(at, text.indexOf('\n', at));
    expect(paragraph).toContain(TRY_IT_PROMPT_COMMANDS.join(', '));
    expect(paragraph).toContain('"#minecraft:load"');
    expect(paragraph).toContain('"#minecraft:tick"');
    expect(paragraph).toContain(`at most ${TRY_IT_PROMPT_TICK_COMMANDS} commands a tick`);
    expect(paragraph).toContain(
      `${TRY_IT_PROMPT_AREA.x} by ${TRY_IT_PROMPT_AREA.z} blocks and ${TRY_IT_PROMPT_AREA.y} high`,
    );
    expect(paragraph).toContain(`a call over ${TRY_IT_PROMPT_SCRIPT_SECONDS} seconds`);
    expect(paragraph).toContain("an event's run_function action");
    for (const word of [
      ...TRY_IT_PROMPT_GROUNDS,
      ...TRY_IT_PROMPT_TOOLS,
      ...Object.values(TRY_IT_PROMPT_LABELS),
    ]) {
      expect(paragraph, word).toContain(`"${word}"`);
    }
  });

  it('writes every "not available" only from PROMPT_NOT_AVAILABLE (D7)', () => {
    const ids = PROMPT_NOT_AVAILABLE.map((entry) => entry.id);
    expect(new Set(ids).size).toBe(ids.length);
    let rest = text;
    for (const entry of PROMPT_NOT_AVAILABLE) {
      expect(entry.things.length, entry.id).toBeGreaterThan(0);
      expect(text.split(entry.sentence).length - 1, entry.id).toBe(1);
      rest = rest.replace(entry.sentence, '');
    }
    expect(rest).not.toMatch(/not available|still missing|not offered/i);
  });

  it('says how to speak by the Mod and Open lines, and never "the changeset" (D6)', () => {
    for (const line of PROMPT_CONTEXT_LINES) expect(text, line).toContain(`"${line}"`);
    expect(text).toContain('"this" or "it" means');
    expect(text).toContain('no ids, kind ids, file paths, field names or JSON unless asked');
    expect(text).not.toMatch(/the changeset|in the changeset/);
    // "Placeholder" only where ADR 0141 D7 says it: the textures topic and the summary step.
    expect(text.replace(TEXTURES, '').replace(HOW_TO_WORK, '')).not.toMatch(/placeholder/i);
    expect(text).not.toContain('Apply');
    // The context block writes the lines the prompt explains.
    const block = projectContextBlock({
      targetId: 't',
      mcVersion: '1',
      namespaces: [],
      kindCounts: {},
      hasModElement: false,
      pendingSummary: '',
      modName: 'Gem Mod',
      open: { id: 'a:b', kind: 'msm:item', name: 'B' },
    });
    for (const line of PROMPT_CONTEXT_LINES) expect(block).toMatch(new RegExp(`^${line} `, 'm'));
  });

  it('names every label of the app map, quoted (D6)', () => {
    const labels = Object.values(APP_MAP_LABELS).flatMap((value) =>
      typeof value === 'string' ? [value] : [...value],
    );
    for (const label of [...labels, ...APP_MAP_TILES]) {
      expect(text, label).toMatch(
        label === APP_MAP_LABELS.aiPictureService
          ? new RegExp(label)
          : new RegExp(`"${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`),
      );
    }
  });

  it('names every flow, parameter and kind of its fact lists (D7)', () => {
    for (const [id, flow] of Object.entries(PROMPT_FLOWS)) {
      expect(text, id).toContain(flow.title);
      for (const parameter of flow.parameters)
        expect(text, `${id}: ${parameter}`).toContain(parameter);
    }
    for (const kind of PROMPT_KINDS)
      expect(text, kind).toMatch(new RegExp(`(?<![a-z_/:])${kind}(?![a-z_/])`));
    for (const words of [
      ...Object.values(MOB_VARIANT_PROMPT_KINDS),
      ...Object.values(MORE_DATA_PROMPT_KINDS),
      ...Object.values(MORE_TAG_PROMPT_KINDS),
    ]) {
      expect(text, words).toContain(words);
    }
    for (const id of VANILLA_PACK_FLOWS) expect(PROMPT_FLOWS[id], id).toBeDefined();
  });

  it('names every Script API version and every event of its table (D7)', () => {
    for (const [version, entry] of Object.entries(SCRIPT_API_PROMPT_VERSIONS)) {
      if (version !== '1.0') expect(text, version).toContain(`Script API ${version} `);
      for (const event of entry.events)
        expect(text, event).toMatch(new RegExp(`\\b${event.replace('.', '\\.')}\\b`));
      // A member by its name; a type or an alias (no dot) is left to the app's truth test.
      for (const member of entry.members.filter((path) => path.includes('.'))) {
        expect(text, member).toContain(member.split('.').at(-1) ?? member);
      }
    }
    const events = Object.values(SCRIPT_API_PROMPT_VERSIONS).flatMap((entry) => entry.events);
    expect(new Set(events).size).toBe(events.length);
  });

  it('writes its counts from constants (D7)', () => {
    const counted = [
      ...text.matchAll(
        /\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)( more)? (?:[a-z]+ )?(kinds|flows|templates|recipes|triggers|steps|conditions)\b/gi,
      ),
    ].map((m) => m[0]);
    expect(counted.sort()).toEqual(
      [
        `${countWord(Object.keys(MORE_TAG_PROMPT_KINDS).length)} more tag kinds`,
        `${countWord(VANILLA_PACK_FLOWS.length).replace(/^./, (c) => c.toUpperCase())} flows`,
        `${RULES_PROMPT_LIMITS.steps} steps`,
        `${countWord(Object.keys(WORLD_FLOW_ANSWERS).length)} flows`,
      ].sort(),
    );
  });

  it('keeps "placeholder" out of the tool descriptions but create_texture\'s and names the plan threshold', () => {
    for (const tool of TOOL_CATALOGUE) {
      expect(tool.description, tool.name).not.toMatch(/changeset/i);
      // ADR 0141 D7: create_texture says which recipes get a placeholder; no other tool does.
      if (tool.name !== 'create_texture') {
        expect(tool.description, tool.name).not.toMatch(/placeholder/i);
      }
    }
    // The schemas' descriptions too (the enum's values are pattern names, not words).
    const params = JSON.stringify(
      toolParams().filter((tool) => tool.name !== 'create_texture'),
    ).replace(/"enum":\[[^\]]*\]/g, '');
    expect(params).not.toMatch(/placeholder/i);
    const plan = TOOL_CATALOGUE.find((tool) => tool.name === 'propose_plan');
    expect(plan?.description).toContain(`more than ${countWord(PLAN_FIRST_ABOVE)} main things`);
  });
});
