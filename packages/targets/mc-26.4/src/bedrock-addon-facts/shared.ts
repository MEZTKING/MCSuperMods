/**
 * The add-on facts both built-in targets share (ADR 0155 D5 as amended by A2, A3, A7 to A11):
 * the paired Bedrock version is the same for both (`ConversionFacts.bedrock.version`), so this
 * file is the same in each, compared byte for byte by `all/test/bedrock-addon-facts.test.ts`.
 *
 * Sources (each with its date in `CHANGES.md`): Microsoft's Creator documentation (CC BY 4.0) as
 * the spike B1300 read it on 2026-12-10 (`docs/reference/spikes/b1300/`); Bedrock's own names
 * from `@minecraft/vanilla-data` at the paired version and field names and enumerations from
 * `@minecraft/bedrock-schemas` at the paired version (both MIT, devDependencies of `@msm/tools`
 * only, checked by `node tools/bedrock-names/index.ts --check`). Names only: no file of
 * Mojang's or Microsoft's is copied. A name B1300 did not measure (block sound groups, Bedrock's
 * short names for Minecraft's pictures, biome tags) is not written here (EL16, B1330).
 */
import type {
  BedrockAddonFacts,
  BedrockBehaviourFileFacts,
  BedrockBlockFacts,
  BedrockEntityFacts,
  BedrockFileType,
  BedrockIdentifierFacts,
  BedrockItemFacts,
  BedrockLanguageFacts,
  BedrockLootFacts,
  BedrockManifestFacts,
  BedrockNameFacts,
  BedrockPathFacts,
  BedrockReadingFacts,
  BedrockRecipeFacts,
  BedrockSoundFacts,
  BedrockSpawnRuleFacts,
  BedrockStructureFacts,
  BedrockTextureFacts,
} from '@msm/plugin-api';

/** Space-separated words, as a list. */
function words(text: string): string[] {
  return text.split(' ').filter((word) => word !== '');
}

/** Space-separated names without their namespace, as `minecraft:` names. */
function names(text: string): string[] {
  return words(text).map((name) => `minecraft:${name}`);
}

/** The paired Bedrock version, five numbers (Chunker 1.21.0's newest, ADR 0146 A1). */
export const VERSION: readonly number[] = [1, 26, 60, 0, 0];

/** The manifests' `min_engine_version` (D3, A2). */
export const MIN_ENGINE_VERSION: readonly number[] = [1, 26, 60];

/** Manifest format 2 (3 is a preview since 1.21.110); the behaviour pack depends on the other. */
export const MANIFEST: BedrockManifestFacts = {
  formatVersion: 2,
  modules: { behaviour: 'data', resources: 'resources' },
  dependent: 'behaviour',
  generatedWith: 'mcsupermods',
  productType: 'addon',
};

/**
 * Each file type's `format_version` (A2): block and item at least 1.26.0 (`full_block` turns its
 * down face as Java does from 1.26.0; Microsoft documents a `v1.26.0` item schema), the others
 * the newest Microsoft's examples show, the sound definitions the schema's default; the texture
 * lists have none.
 */
export const FORMAT_VERSIONS: Readonly<Record<BedrockFileType, string | null>> = {
  animation: '1.8.0',
  animation_controller: '1.10.0',
  block: '1.26.0',
  blocks_list: '1.19.30',
  client_entity: '1.10.0',
  entity: '1.12.0',
  flipbook: null,
  geometry: '1.16.0',
  item: '1.26.0',
  item_texture: null,
  recipe: '1.20',
  render_controller: '1.8.0',
  sound_definitions: '1.14.0',
  spawn_rules: '1.8.0',
  terrain_texture: null,
};

/**
 * Lower case letters, digits and underscores (A8); `-`, `.` and `/` become `_`; `minecraft`
 * reserved (documented), `minecon` kept reserved (not found); no length limit found (verify at
 * implementation).
 */
export const IDENTIFIERS: BedrockIdentifierFacts = {
  pattern: '^[a-z0-9_]+$',
  replaced: ['-', '.', '/'],
  replacement: '_',
  reserved: ['minecon', 'minecraft'],
  maxLength: null,
};

/**
 * The add-on's folders and files. `functions` is the folder `functions/tick.json` sits in by the
 * schemas package and every page but one (A10: the user's check runs `/function`). The `.mcaddon`
 * holds two `.mcpack` files (A7; the user's Windows check may move it to folders).
 */
export const PATHS: BedrockPathFacts = {
  manifest: 'manifest.json',
  icon: 'pack_icon.png',
  texts: 'texts',
  languagesList: 'texts/languages.json',
  behaviour: {
    blocks: 'blocks',
    items: 'items',
    entities: 'entities',
    spawnRules: 'spawn_rules',
    recipes: 'recipes',
    lootTables: 'loot_tables',
    functions: 'functions',
    tickList: 'functions/tick.json',
    structures: 'structures',
  },
  resources: {
    blockTextures: 'textures/blocks',
    itemTextures: 'textures/items',
    entityTextures: 'textures/entity',
    terrainTextureList: 'textures/terrain_texture.json',
    itemTextureList: 'textures/item_texture.json',
    flipbookList: 'textures/flipbook_textures.json',
    blocksList: 'blocks.json',
    sounds: 'sounds',
    soundDefinitions: 'sounds/sound_definitions.json',
    soundsList: 'sounds.json',
    clientEntities: 'entity',
    blockModels: 'models/blocks',
    entityModels: 'models/entity',
    animations: 'animations',
    animationControllers: 'animation_controllers',
  },
  extensions: {
    addon: '.mcaddon',
    pack: '.mcpack',
    lang: '.lang',
    function: '.mcfunction',
    structure: '.mcstructure',
    clientEntity: '.entity.json',
  },
  addonLayout: 'mcpacks',
};

/** MSM's pairing of Java's creative tabs with Bedrock's five menu categories. */
const TABS: Readonly<Record<string, string>> = {
  building_blocks: 'construction',
  colored_blocks: 'construction',
  combat: 'equipment',
  food_and_drinks: 'items',
  functional_blocks: 'items',
  ingredients: 'items',
  natural_blocks: 'nature',
  op_blocks: 'none',
  redstone_blocks: 'items',
  spawn_eggs: 'items',
  tools_and_utilities: 'equipment',
};

const MENU_CATEGORIES = words('construction equipment items nature none');

/**
 * Blocks (BQ5, BQ6, A3, A9): hardness and blast resistance pass through, friction is one minus
 * Java's slipperiness (0 to 0.9, 0.4 when not written), light 0 to 15, Java's fire odds pass
 * through. No block sound group is checked yet (B1330): every block keeps Bedrock's default.
 */
export const BLOCKS: BedrockBlockFacts = {
  components: {
    destructibleByMining: 'minecraft:destructible_by_mining',
    destructibleByExplosion: 'minecraft:destructible_by_explosion',
    lightEmission: 'minecraft:light_emission',
    lightDampening: 'minecraft:light_dampening',
    friction: 'minecraft:friction',
    flammable: 'minecraft:flammable',
    mapColor: 'minecraft:map_color',
    loot: 'minecraft:loot',
    geometry: 'minecraft:geometry',
    materialInstances: 'minecraft:material_instances',
    collisionBox: 'minecraft:collision_box',
    selectionBox: 'minecraft:selection_box',
    displayName: 'minecraft:display_name',
  },
  fields: {
    secondsToDestroy: 'seconds_to_destroy',
    explosionResistance: 'explosion_resistance',
    catchChance: 'catch_chance_modifier',
    destroyChance: 'destroy_chance_modifier',
  },
  values: {
    hardness: { scale: 'same', min: 0 },
    blastResistance: { scale: 'same', min: 0 },
    friction: { scale: 'one_minus', min: 0, max: 0.9, default: 0.4 },
    light: { scale: 'same', min: 0, max: 15, default: 0 },
    catchChance: { scale: 'same', min: 0, default: 5 },
    destroyChance: { scale: 'same', min: 0, default: 20 },
  },
  geometries: {
    fullBlock: 'minecraft:geometry.full_block',
    cross: 'minecraft:geometry.cross',
    reserved: ['minecraft:geometry.full_block_v1', 'minecraft:geometry.full_cube'],
  },
  renderMethods: words(
    'alpha_test alpha_test_single_sided alpha_test_single_sided_to_opaque alpha_test_to_opaque ' +
      'blend blend_to_opaque double_sided opaque',
  ),
  traits: {
    placementDirection: 'minecraft:placement_direction',
    placementPosition: 'minecraft:placement_position',
    cardinalDirection: 'minecraft:cardinal_direction',
    facingDirection: 'minecraft:facing_direction',
    verticalHalf: 'minecraft:vertical_half',
    blockFace: 'minecraft:block_face',
  },
  permutationQuery: 'query.block_state',
  permutationWarning: 65_536,
  geometry: { maxPixels: 30, insideBasePixels: 1, maxMaterialInstances: 64 },
  menuCategories: MENU_CATEGORIES,
  tabs: TABS,
  soundGroups: {},
};

/** Items (BQ7, A3): tool tiers are item tags; copper has none documented. */
export const ITEMS: BedrockItemFacts = {
  components: {
    icon: 'minecraft:icon',
    displayName: 'minecraft:display_name',
    maxStackSize: 'minecraft:max_stack_size',
    durability: 'minecraft:durability',
    damage: 'minecraft:damage',
    digger: 'minecraft:digger',
    food: 'minecraft:food',
    useModifiers: 'minecraft:use_modifiers',
    useAnimation: 'minecraft:use_animation',
    wearable: 'minecraft:wearable',
    enchantable: 'minecraft:enchantable',
    fuel: 'minecraft:fuel',
    handEquipped: 'minecraft:hand_equipped',
    glint: 'minecraft:glint',
    rarity: 'minecraft:rarity',
    blockPlacer: 'minecraft:block_placer',
    repairable: 'minecraft:repairable',
    tags: 'minecraft:tags',
  },
  menuCategories: MENU_CATEGORIES,
  tabs: TABS,
  toolTiers: {
    diamond: 'minecraft:diamond_tier',
    gold: 'minecraft:golden_tier',
    iron: 'minecraft:iron_tier',
    netherite: 'minecraft:netherite_tier',
    stone: 'minecraft:stone_tier',
    wood: 'minecraft:wooden_tier',
  },
};

/**
 * Entities (BQ8, A3): MSM's goals to Bedrock behaviours with their fields; `follow`, `roost`,
 * `swoop` and `dig_items` have none documented by name.
 */
export const ENTITIES: BedrockEntityFacts = {
  components: {
    health: 'minecraft:health',
    movement: 'minecraft:movement',
    movementBasic: 'minecraft:movement.basic',
    navigationWalk: 'minecraft:navigation.walk',
    jumpStatic: 'minecraft:jump.static',
    physics: 'minecraft:physics',
    pushable: 'minecraft:pushable',
    collisionBox: 'minecraft:collision_box',
    attack: 'minecraft:attack',
    loot: 'minecraft:loot',
    typeFamily: 'minecraft:type_family',
    breedable: 'minecraft:breedable',
    tameable: 'minecraft:tameable',
    rideable: 'minecraft:rideable',
    scale: 'minecraft:scale',
    nearestAttackableTarget: 'minecraft:behavior.nearest_attackable_target',
  },
  goals: {
    barter: { behaviour: 'minecraft:behavior.barter', parameters: { priority: 'priority' } },
    collect_items: {
      behaviour: 'minecraft:behavior.pickup_items',
      parameters: { priority: 'priority', speed: 'speed_multiplier' },
    },
    dig_items: null,
    flee: {
      behaviour: 'minecraft:behavior.avoid_mob_type',
      parameters: {
        distance: 'max_dist',
        from: 'entity_types',
        priority: 'priority',
        speed: 'walk_speed_multiplier',
        sprint_speed: 'sprint_speed_multiplier',
      },
    },
    follow: null,
    leap_at_target: {
      behaviour: 'minecraft:behavior.leap_at_target',
      parameters: { height: 'yd', priority: 'priority' },
    },
    look_around: {
      behaviour: 'minecraft:behavior.random_look_around',
      parameters: { priority: 'priority' },
    },
    look_at_player: {
      behaviour: 'minecraft:behavior.look_at_player',
      parameters: { distance: 'look_distance', priority: 'priority' },
    },
    melee_attack: {
      behaviour: 'minecraft:behavior.melee_attack',
      parameters: { priority: 'priority', speed: 'speed_multiplier' },
    },
    panic: {
      behaviour: 'minecraft:behavior.panic',
      parameters: { priority: 'priority', speed: 'speed_multiplier' },
    },
    play_dead: { behaviour: 'minecraft:behavior.play_dead', parameters: { priority: 'priority' } },
    ranged_attack: {
      behaviour: 'minecraft:behavior.ranged_attack',
      parameters: { priority: 'priority', speed: 'speed_multiplier' },
    },
    roost: null,
    swoop: null,
    tempt: {
      behaviour: 'minecraft:behavior.tempt',
      parameters: {
        items: 'items',
        priority: 'priority',
        scared: 'can_get_scared',
        speed: 'speed_multiplier',
      },
    },
    wander: {
      behaviour: 'minecraft:behavior.random_stroll',
      parameters: { priority: 'priority', speed: 'speed_multiplier' },
    },
  },
  renderController: 'controller.render.default',
  materials: { opaque: 'entity', cutout: 'entity_alphatest', translucent: 'entity_alphablend' },
};

/**
 * Spawn rules (BQ9, A3): Bedrock's biome tags are B1330's; a biome is named by its own name. The
 * populations are MSM's pairing of Java's spawn groups with the three documented controls.
 */
export const SPAWN_RULES: BedrockSpawnRuleFacts = {
  populations: {
    creature: 'animal',
    monster: 'monster',
    water_ambient: 'water_animal',
    water_creature: 'water_animal',
  },
  conditions: {
    biomeFilter: 'minecraft:biome_filter',
    brightnessFilter: 'minecraft:brightness_filter',
    spawnsOnSurface: 'minecraft:spawns_on_surface',
    spawnsUnderground: 'minecraft:spawns_underground',
    weight: 'minecraft:weight',
    herd: 'minecraft:herd',
    densityLimit: 'minecraft:density_limit',
    heightFilter: 'minecraft:height_filter',
    difficultyFilter: 'minecraft:difficulty_filter',
  },
  biomeTest: 'has_biome_tag',
};

/** Recipes (BQ10, A3): the Java types with a twin and their station tags. */
export const RECIPES: BedrockRecipeFacts = {
  types: {
    'minecraft:blasting': { definition: 'minecraft:recipe_furnace', tags: ['blast_furnace'] },
    'minecraft:campfire_cooking': {
      definition: 'minecraft:recipe_furnace',
      tags: ['campfire', 'soul_campfire'],
    },
    'minecraft:crafting_shaped': {
      definition: 'minecraft:recipe_shaped',
      tags: ['crafting_table'],
    },
    'minecraft:crafting_shapeless': {
      definition: 'minecraft:recipe_shapeless',
      tags: ['crafting_table'],
    },
    'minecraft:smelting': { definition: 'minecraft:recipe_furnace', tags: ['furnace'] },
    'minecraft:smithing_transform': {
      definition: 'minecraft:recipe_smithing_transform',
      tags: ['smithing_table'],
    },
    'minecraft:smoking': { definition: 'minecraft:recipe_furnace', tags: ['smoker'] },
    'minecraft:stonecutting': { definition: 'minecraft:recipe_shapeless', tags: ['stonecutter'] },
  },
  // The tool tiers only: B1300 counted 51 documented ingredient tags but recorded no names, and
  // the schemas package names only these six (B1330 lists the rest by a facts change).
  ingredientTags: names('diamond_tier golden_tier iron_tier netherite_tier stone_tier wooden_tier'),
  unlockContexts: words('AlwaysUnlocked None PlayerHasManyItems PlayerInWater'),
};

/** Loot (BQ11, A3, A6): the twins, those without one, and `survives_explosion` dropped. */
export const LOOT: BedrockLootFacts = {
  functions: {
    'minecraft:enchant_randomly': 'enchant_randomly',
    'minecraft:enchant_with_levels': 'enchant_with_levels',
    'minecraft:enchanted_count_increase': 'looting_enchant',
    'minecraft:explosion_decay': 'explosion_decay',
    'minecraft:furnace_smelt': 'furnace_smelt',
    'minecraft:set_count': 'set_count',
    'minecraft:set_damage': 'set_damage',
    'minecraft:set_lore': 'set_lore',
    'minecraft:set_name': 'set_name',
    'minecraft:set_potion': 'set_potion',
  },
  conditions: {
    'minecraft:killed_by_player': 'killed_by_player',
    'minecraft:match_tool': 'match_tool',
    'minecraft:random_chance': 'random_chance',
    'minecraft:random_chance_with_enchanted_bonus': 'random_chance_with_looting',
  },
  // B1300's `block_state_property` is no longer a condition of either target's registry.
  withoutTwin: names('apply_bonus entity_properties table_bonus'),
  dropped: names('survives_explosion'),
};

/** The 29 language codes; 28 Java locales by the same code, Norwegian by hand (BQ12, A3). */
const LANGUAGE_CODES = words(
  'bg_BG cs_CZ da_DK de_DE el_GR en_GB en_US es_ES es_MX fi_FI fr_CA fr_FR hu_HU id_ID it_IT ' +
    'ja_JP ko_KR nb_NO nl_NL pl_PL pt_BR pt_PT ru_RU sk_SK sv_SE tr_TR uk_UA zh_CN zh_TW',
);

/**
 * Languages: the item's key goes through `minecraft:display_name`, which may name a key of the
 * language files (the schemas package's item component); the pack's name and description keys
 * were found in no page (verify at implementation: the user's check covers them).
 */
export const LANGUAGES: BedrockLanguageFacts = {
  codes: LANGUAGE_CODES,
  fromJava: Object.fromEntries(
    LANGUAGE_CODES.map((code) => [code === 'nb_NO' ? 'no_no' : code.toLowerCase(), code]),
  ),
  keys: {
    block: 'tile.<identifier>.name',
    item: 'item.<identifier>.name',
    entity: 'entity.<identifier>.name',
    spawnEgg: 'item.spawn_egg.entity.<identifier>.name',
    packName: 'pack.name',
    packDescription: 'pack.description',
  },
};

/** Sounds (BQ13, A3): the categories are the schemas package's enumeration. */
export const SOUNDS: BedrockSoundFacts = {
  categories: words('ambient block bottle bucket hostile music neutral player record ui weather'),
  fromJava: {
    ambient: 'ambient',
    block: 'block',
    hostile: 'hostile',
    music: 'music',
    neutral: 'neutral',
    player: 'player',
    record: 'record',
    ui: 'ui',
    weather: 'weather',
  },
  fileForms: words('.fsb .ogg .wav'),
  sections: { blocks: 'block_sounds', entities: 'entity_sounds' },
  simultaneous: 32,
};

/** Pictures (BQ14, A3): Java's frame order and `interpolate` have no field (B1304 verifies). */
export const TEXTURES: BedrockTextureFacts = {
  atlases: { terrain: 'atlas.terrain', item: 'atlas.items' },
  listFields: {
    packName: 'resource_pack_name',
    atlas: 'texture_name',
    padding: 'padding',
    mipLevels: 'num_mip_levels',
    data: 'texture_data',
  },
  flipbook: { texture: 'flipbook_texture', tile: 'atlas_tile', ticksPerFrame: 'ticks_per_frame' },
  blockSize: 16,
};

/** Structures (BQ16). */
export const STRUCTURES: BedrockStructureFacts = {
  maxSize: [64, 384, 64],
  nameForm: '<namespace>:<name>',
  rotations: words('0_degrees 180_degrees 270_degrees 90_degrees'),
};

/**
 * Bedrock's own names of the paired version that equal a Java name of a built-in target
 * (`@minecraft/vanilla-data` 1.26.60, A3): biomes, entities, effects and enchantments.
 */
export const NAMES: BedrockNameFacts = {
  biomes: names(
    'bamboo_jungle basalt_deltas beach birch_forest cherry_grove cold_ocean crimson_forest ' +
      'dappled_forest deep_cold_ocean deep_dark deep_frozen_ocean deep_lukewarm_ocean deep_ocean ' +
      'desert dripstone_caves flower_forest forest frozen_ocean frozen_peaks frozen_river grove ' +
      'ice_caves jagged_peaks jungle lukewarm_ocean lush_caves mangrove_swamp meadow ocean ' +
      'pale_garden plains river savanna savanna_plateau snowy_slopes stony_peaks sulfur_caves ' +
      'sunflower_plains taiga the_end warm_ocean warped_forest',
  ),
  entities: names(
    'allay area_effect_cloud armadillo armor_stand arrow axolotl bat bee blaze bogged breeze ' +
      'camel camel_husk cat cave_spider chest_minecart chicken cod command_block_minecart ' +
      'copper_golem cow creaking creeper cushion dolphin donkey dragon_fireball drowned egg ' +
      'elder_guardian ender_dragon ender_pearl enderman endermite fireball fox frog frostbite ' +
      'ghast glow_squid goat guardian happy_ghast hoglin hopper_minecart horse husk ice_ball ' +
      'iron_golem lightning_bolt lingering_potion llama llama_spit magma_cube minecart mooshroom ' +
      'mule nautilus ocelot ominous_item_spawner panda parched parrot phantom pig piglin ' +
      'piglin_brute pillager player polar_bear pufferfish rabbit ravager salmon sheep shulker ' +
      'shulker_bullet silverfish skeleton skeleton_horse slime small_fireball sniffer snow_golem ' +
      'snowball spider splash_potion squid stray strider sulfur_cube tadpole tnt tnt_minecart ' +
      'trader_llama turtle vex villager vindicator wandering_trader warden witch wither ' +
      'wither_skeleton wither_skull wolf zoglin zombie zombie_horse zombie_nautilus ' +
      'zombie_villager',
  ),
  effects: names(
    'absorption bad_omen blindness breath_of_the_nautilus conduit_power darkness ' +
      'fire_resistance freezing haste health_boost hunger infested instant_damage ' +
      'instant_health invisibility jump_boost levitation mining_fatigue nausea night_vision ' +
      'oozing poison raid_omen regeneration resistance saturation slow_falling slowness speed ' +
      'strength trial_omen water_breathing weakness weaving wind_charged wither',
  ),
  enchantments: names(
    'aqua_affinity bane_of_arthropods blast_protection breach channeling density ' +
      'depth_strider efficiency feather_falling fire_aspect fire_protection flame fortune ' +
      'frost_walker impaling infinity knockback looting loyalty luck_of_the_sea lunge lure ' +
      'mending multishot piercing power projectile_protection protection punch quick_charge ' +
      'respiration riptide sharpness silk_touch smite soul_speed swift_sneak thorns unbreaking ' +
      'wind_burst',
  ),
};

/**
 * What a reader of Bedrock packs needs beside the names above (ADR 0151 R4, plugin API 1.53.0),
 * so Bring in a pack or mod reads with the add-on's own names (ADR 0155 D16): the module types
 * of Microsoft's manifest page (`data` and `script` a behaviour pack's, `resources`; skin packs
 * and world templates not brought in), Bedrock's picture forms (PNG and TGA, Microsoft's texture
 * pages), Java's Ogg Vorbis, Java's picture folders and language key forms, a `.lang` file's
 * `##` comments (Microsoft's localisation page) and the scripts folder of the scripting pages.
 */
export const READING: BedrockReadingFacts = {
  moduleTypes: {
    data: 'behaviour',
    resources: 'resources',
    script: 'behaviour',
    skin_pack: 'other',
    world_template: 'other',
  },
  pictureForms: words('.png .tga'),
  javaPictureForm: '.png',
  javaSoundForms: words('.ogg'),
  pictureFolders: { blockTextures: 'block', itemTextures: 'item', entityTextures: 'entity' },
  javaKeys: {
    block: 'block.<namespace>.<path>',
    item: 'item.<namespace>.<path>',
    entity: 'entity.<namespace>.<path>',
    spawnEgg: 'item.<namespace>.<path>_spawn_egg',
  },
  langComment: '##',
  javaAnimation: { field: 'animation', ticksPerFrame: 'frametime' },
  behaviourFolders: { scripts: 'scripts' },
};

/**
 * The behaviour pack's files (ADR 0160 D4, plugin API 1.56.0), shared by
 * `tools/check-bedrock-addon`'s folder rule and a project's own Bedrock files: the folders the
 * add-on writes (`PATHS.behaviour`, with `texts`) and the folders B1426 found a behaviour pack
 * holds that MSM has no element for (BPQ4, from Microsoft's add-on pages and the catalogue of
 * `@minecraft/bedrock-schemas` 1.26.60, read 2026-12-16: `animation_controllers`, `animations`,
 * `biomes`, `cameras/presets`, `dialogue`, `feature_rules`, `features`, `item_catalog`,
 * `trading`, `voxel_shapes`), each with the endings it takes; the paths the add-on writes itself;
 * `scripts` refused until Bedrock's Script API (reserve B1323) puts a script module in the
 * manifest; `.mcstructure` the one file that is not text (the pack icon is the add-on's own).
 */
export const BEHAVIOUR_FILES: BedrockBehaviourFileFacts = {
  folders: [
    { path: 'animation_controllers', endings: words('.json'), fromElements: false },
    { path: 'animations', endings: words('.json'), fromElements: false },
    { path: 'biomes', endings: words('.json'), fromElements: false },
    { path: 'blocks', endings: words('.json'), fromElements: true },
    { path: 'cameras/presets', endings: words('.json'), fromElements: false },
    { path: 'dialogue', endings: words('.json'), fromElements: false },
    { path: 'entities', endings: words('.json'), fromElements: true },
    { path: 'feature_rules', endings: words('.json'), fromElements: false },
    { path: 'features', endings: words('.json'), fromElements: false },
    {
      path: 'functions',
      endings: words('.mcfunction'),
      files: words('tick.json'),
      fromElements: true,
    },
    { path: 'item_catalog', endings: words('.json'), fromElements: false },
    { path: 'items', endings: words('.json'), fromElements: true },
    { path: 'loot_tables', endings: words('.json'), fromElements: true },
    { path: 'recipes', endings: words('.json'), fromElements: true },
    { path: 'spawn_rules', endings: words('.json'), fromElements: true },
    { path: 'structures', endings: words('.mcstructure'), fromElements: true },
    {
      path: 'texts',
      endings: words('.lang'),
      files: words('languages.json'),
      flat: true,
      fromElements: true,
    },
    { path: 'trading', endings: words('.json'), fromElements: false },
    { path: 'voxel_shapes', endings: words('.json'), fromElements: false },
  ],
  rootFiles: words('manifest.json pack_icon.png'),
  written: words('functions/tick.json manifest.json pack_icon.png texts/'),
  refused: words('scripts'),
  binary: words('.mcstructure'),
};

/** The facts both targets share; `index.ts` adds the command table and its own. */
export const SHARED: Omit<BedrockAddonFacts, 'commands' | 'notInPairedVersion'> = {
  version: VERSION,
  minEngineVersion: MIN_ENGINE_VERSION,
  manifest: MANIFEST,
  formatVersions: FORMAT_VERSIONS,
  identifiers: IDENTIFIERS,
  paths: PATHS,
  blocks: BLOCKS,
  items: ITEMS,
  entities: ENTITIES,
  spawnRules: SPAWN_RULES,
  recipes: RECIPES,
  loot: LOOT,
  languages: LANGUAGES,
  sounds: SOUNDS,
  textures: TEXTURES,
  structures: STRUCTURES,
  names: NAMES,
  reading: READING,
  behaviourFiles: BEHAVIOUR_FILES,
};
