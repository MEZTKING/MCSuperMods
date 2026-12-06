/**
 * `worldgen.designer` (ADR 0139 D11; plugin API 1.38.0): what the World designer names from Minecraft
 * Java 26.4-snapshot-7, the B920 spike's S12 facts (`docs/reference/spikes/b920/results/facts-mc-26.4.json`, read
 * 2026-12-06). Ids come from the vendored `vendor/mcmeta/registries.json`; the links between them (a
 * structure's biome tag, a placed feature's configured feature, a biome's temperature, precipitation
 * and tags) were read from this version's client jar in memory. Ids, classes and booleans only, no
 * vanilla file. `test/target.test.ts` finds every id in the vendored registries.
 */

import type { WorldDesignerFacts } from '@msm/plugin-api';

/**
 * The overworld biomes, sorted by id. `kind` from vanilla's biome tags (`is_ocean`, `is_river`,
 * `is_beach`, `is_mountain`, the cave biomes; `land` otherwise); `climate` from the jar's biome
 * temperature (frozen at 0 or below, cold below 0.3, temperate below 0.95, warm from 0.95); `dry`
 * when the biome has no precipitation. 57 here: 26.3's 56 and `minecraft:ice_caves`.
 */
const BIOMES: WorldDesignerFacts['biomes'] = [
  { id: 'minecraft:badlands', kind: 'land', climate: 'warm', dry: true },
  { id: 'minecraft:bamboo_jungle', kind: 'land', climate: 'warm', dry: false },
  { id: 'minecraft:beach', kind: 'beach', climate: 'temperate', dry: false },
  { id: 'minecraft:birch_forest', kind: 'land', climate: 'temperate', dry: false },
  { id: 'minecraft:cherry_grove', kind: 'mountain', climate: 'temperate', dry: false },
  { id: 'minecraft:cold_ocean', kind: 'ocean', climate: 'temperate', dry: false },
  { id: 'minecraft:dappled_forest', kind: 'land', climate: 'temperate', dry: false },
  { id: 'minecraft:dark_forest', kind: 'land', climate: 'temperate', dry: false },
  { id: 'minecraft:deep_cold_ocean', kind: 'ocean', climate: 'temperate', dry: false },
  { id: 'minecraft:deep_dark', kind: 'cave', climate: 'temperate', dry: false },
  { id: 'minecraft:deep_frozen_ocean', kind: 'ocean', climate: 'temperate', dry: false },
  { id: 'minecraft:deep_lukewarm_ocean', kind: 'ocean', climate: 'temperate', dry: false },
  { id: 'minecraft:deep_ocean', kind: 'ocean', climate: 'temperate', dry: false },
  { id: 'minecraft:desert', kind: 'land', climate: 'warm', dry: true },
  { id: 'minecraft:dripstone_caves', kind: 'cave', climate: 'temperate', dry: false },
  { id: 'minecraft:eroded_badlands', kind: 'land', climate: 'warm', dry: true },
  { id: 'minecraft:flower_forest', kind: 'land', climate: 'temperate', dry: false },
  { id: 'minecraft:forest', kind: 'land', climate: 'temperate', dry: false },
  { id: 'minecraft:frozen_ocean', kind: 'ocean', climate: 'frozen', dry: false },
  { id: 'minecraft:frozen_peaks', kind: 'mountain', climate: 'frozen', dry: false },
  { id: 'minecraft:frozen_river', kind: 'river', climate: 'frozen', dry: false },
  { id: 'minecraft:grove', kind: 'land', climate: 'frozen', dry: false },
  { id: 'minecraft:ice_caves', kind: 'cave', climate: 'frozen', dry: false },
  { id: 'minecraft:ice_spikes', kind: 'land', climate: 'frozen', dry: false },
  { id: 'minecraft:jagged_peaks', kind: 'mountain', climate: 'frozen', dry: false },
  { id: 'minecraft:jungle', kind: 'land', climate: 'warm', dry: false },
  { id: 'minecraft:lukewarm_ocean', kind: 'ocean', climate: 'temperate', dry: false },
  { id: 'minecraft:lush_caves', kind: 'cave', climate: 'temperate', dry: false },
  { id: 'minecraft:mangrove_swamp', kind: 'land', climate: 'temperate', dry: false },
  { id: 'minecraft:meadow', kind: 'mountain', climate: 'temperate', dry: false },
  { id: 'minecraft:mushroom_fields', kind: 'land', climate: 'temperate', dry: false },
  { id: 'minecraft:ocean', kind: 'ocean', climate: 'temperate', dry: false },
  { id: 'minecraft:old_growth_birch_forest', kind: 'land', climate: 'temperate', dry: false },
  { id: 'minecraft:old_growth_pine_taiga', kind: 'land', climate: 'temperate', dry: false },
  { id: 'minecraft:old_growth_spruce_taiga', kind: 'land', climate: 'cold', dry: false },
  { id: 'minecraft:pale_garden', kind: 'land', climate: 'temperate', dry: false },
  { id: 'minecraft:plains', kind: 'land', climate: 'temperate', dry: false },
  { id: 'minecraft:river', kind: 'river', climate: 'temperate', dry: false },
  { id: 'minecraft:savanna', kind: 'land', climate: 'warm', dry: true },
  { id: 'minecraft:savanna_plateau', kind: 'land', climate: 'warm', dry: true },
  { id: 'minecraft:snowy_beach', kind: 'beach', climate: 'cold', dry: false },
  { id: 'minecraft:snowy_plains', kind: 'land', climate: 'frozen', dry: false },
  { id: 'minecraft:snowy_slopes', kind: 'mountain', climate: 'frozen', dry: false },
  { id: 'minecraft:snowy_taiga', kind: 'land', climate: 'frozen', dry: false },
  { id: 'minecraft:sparse_jungle', kind: 'land', climate: 'warm', dry: false },
  { id: 'minecraft:stony_peaks', kind: 'mountain', climate: 'warm', dry: false },
  { id: 'minecraft:stony_shore', kind: 'land', climate: 'cold', dry: false },
  { id: 'minecraft:sulfur_caves', kind: 'cave', climate: 'temperate', dry: false },
  { id: 'minecraft:sunflower_plains', kind: 'land', climate: 'temperate', dry: false },
  { id: 'minecraft:swamp', kind: 'land', climate: 'temperate', dry: false },
  { id: 'minecraft:taiga', kind: 'land', climate: 'cold', dry: false },
  { id: 'minecraft:warm_ocean', kind: 'ocean', climate: 'temperate', dry: false },
  { id: 'minecraft:windswept_forest', kind: 'land', climate: 'cold', dry: false },
  { id: 'minecraft:windswept_gravelly_hills', kind: 'land', climate: 'cold', dry: false },
  { id: 'minecraft:windswept_hills', kind: 'land', climate: 'cold', dry: false },
  { id: 'minecraft:windswept_savanna', kind: 'land', climate: 'warm', dry: true },
  { id: 'minecraft:wooded_badlands', kind: 'land', climate: 'warm', dry: true },
];

/**
 * The 47 overworld structures, sorted by id, with the `has_structure` biome tag each one's
 * `biomes` field names in the jar (four are named otherwise: `jungle_pyramid`, `mansion`,
 * `monument`, `ruined_portal`). The Nether's and the End's five are left out.
 */
const STRUCTURES: WorldDesignerFacts['structures'] = [
  {
    id: 'minecraft:abandoned_camp_bamboo_jungle',
    biomeTag: '#minecraft:has_structure/abandoned_camp_bamboo_jungle',
  },
  {
    id: 'minecraft:abandoned_camp_birch_forest',
    biomeTag: '#minecraft:has_structure/abandoned_camp_birch_forest',
  },
  {
    id: 'minecraft:abandoned_camp_cherry_grove',
    biomeTag: '#minecraft:has_structure/abandoned_camp_cherry_grove',
  },
  {
    id: 'minecraft:abandoned_camp_dappled_forest',
    biomeTag: '#minecraft:has_structure/abandoned_camp_dappled_forest',
  },
  {
    id: 'minecraft:abandoned_camp_flower_forest',
    biomeTag: '#minecraft:has_structure/abandoned_camp_flower_forest',
  },
  {
    id: 'minecraft:abandoned_camp_forest',
    biomeTag: '#minecraft:has_structure/abandoned_camp_forest',
  },
  {
    id: 'minecraft:abandoned_camp_meadow',
    biomeTag: '#minecraft:has_structure/abandoned_camp_meadow',
  },
  {
    id: 'minecraft:abandoned_camp_old_growth_birch_forest',
    biomeTag: '#minecraft:has_structure/abandoned_camp_old_growth_birch_forest',
  },
  {
    id: 'minecraft:abandoned_camp_old_growth_pine_taiga',
    biomeTag: '#minecraft:has_structure/abandoned_camp_old_growth_pine_taiga',
  },
  {
    id: 'minecraft:abandoned_camp_old_growth_spruce_taiga',
    biomeTag: '#minecraft:has_structure/abandoned_camp_old_growth_spruce_taiga',
  },
  {
    id: 'minecraft:abandoned_camp_pale_garden',
    biomeTag: '#minecraft:has_structure/abandoned_camp_pale_garden',
  },
  {
    id: 'minecraft:abandoned_camp_savanna',
    biomeTag: '#minecraft:has_structure/abandoned_camp_savanna',
  },
  {
    id: 'minecraft:abandoned_camp_snowy_taiga',
    biomeTag: '#minecraft:has_structure/abandoned_camp_snowy_taiga',
  },
  {
    id: 'minecraft:abandoned_camp_sparse_jungle',
    biomeTag: '#minecraft:has_structure/abandoned_camp_sparse_jungle',
  },
  {
    id: 'minecraft:abandoned_camp_swamp',
    biomeTag: '#minecraft:has_structure/abandoned_camp_swamp',
  },
  {
    id: 'minecraft:abandoned_camp_taiga',
    biomeTag: '#minecraft:has_structure/abandoned_camp_taiga',
  },
  {
    id: 'minecraft:abandoned_camp_windswept_forest',
    biomeTag: '#minecraft:has_structure/abandoned_camp_windswept_forest',
  },
  {
    id: 'minecraft:abandoned_camp_wooded_badlands',
    biomeTag: '#minecraft:has_structure/abandoned_camp_wooded_badlands',
  },
  { id: 'minecraft:ancient_city', biomeTag: '#minecraft:has_structure/ancient_city' },
  { id: 'minecraft:buried_treasure', biomeTag: '#minecraft:has_structure/buried_treasure' },
  { id: 'minecraft:desert_pyramid', biomeTag: '#minecraft:has_structure/desert_pyramid' },
  { id: 'minecraft:igloo', biomeTag: '#minecraft:has_structure/igloo' },
  { id: 'minecraft:jungle_pyramid', biomeTag: '#minecraft:has_structure/jungle_temple' },
  { id: 'minecraft:mansion', biomeTag: '#minecraft:has_structure/woodland_mansion' },
  { id: 'minecraft:mineshaft', biomeTag: '#minecraft:has_structure/mineshaft' },
  { id: 'minecraft:mineshaft_mesa', biomeTag: '#minecraft:has_structure/mineshaft_mesa' },
  { id: 'minecraft:monument', biomeTag: '#minecraft:has_structure/ocean_monument' },
  { id: 'minecraft:ocean_ruin_cold', biomeTag: '#minecraft:has_structure/ocean_ruin_cold' },
  { id: 'minecraft:ocean_ruin_warm', biomeTag: '#minecraft:has_structure/ocean_ruin_warm' },
  { id: 'minecraft:pillager_outpost', biomeTag: '#minecraft:has_structure/pillager_outpost' },
  { id: 'minecraft:ruined_portal', biomeTag: '#minecraft:has_structure/ruined_portal_standard' },
  {
    id: 'minecraft:ruined_portal_desert',
    biomeTag: '#minecraft:has_structure/ruined_portal_desert',
  },
  {
    id: 'minecraft:ruined_portal_jungle',
    biomeTag: '#minecraft:has_structure/ruined_portal_jungle',
  },
  {
    id: 'minecraft:ruined_portal_mountain',
    biomeTag: '#minecraft:has_structure/ruined_portal_mountain',
  },
  { id: 'minecraft:ruined_portal_ocean', biomeTag: '#minecraft:has_structure/ruined_portal_ocean' },
  { id: 'minecraft:ruined_portal_swamp', biomeTag: '#minecraft:has_structure/ruined_portal_swamp' },
  { id: 'minecraft:shipwreck', biomeTag: '#minecraft:has_structure/shipwreck' },
  { id: 'minecraft:shipwreck_beached', biomeTag: '#minecraft:has_structure/shipwreck_beached' },
  { id: 'minecraft:stronghold', biomeTag: '#minecraft:has_structure/stronghold' },
  { id: 'minecraft:swamp_hut', biomeTag: '#minecraft:has_structure/swamp_hut' },
  { id: 'minecraft:trail_ruins', biomeTag: '#minecraft:has_structure/trail_ruins' },
  { id: 'minecraft:trial_chambers', biomeTag: '#minecraft:has_structure/trial_chambers' },
  { id: 'minecraft:village_desert', biomeTag: '#minecraft:has_structure/village_desert' },
  { id: 'minecraft:village_plains', biomeTag: '#minecraft:has_structure/village_plains' },
  { id: 'minecraft:village_savanna', biomeTag: '#minecraft:has_structure/village_savanna' },
  { id: 'minecraft:village_snowy', biomeTag: '#minecraft:has_structure/village_snowy' },
  { id: 'minecraft:village_taiga', biomeTag: '#minecraft:has_structure/village_taiga' },
];

/**
 * The overworld ores: each ore's placed features in vanilla's order (the `underground_ores` step of
 * `vendor/worldgen/feature-order.json`) and the configured feature each places (the jar's placed
 * feature files). Nether ores are left out.
 */
const ORES: WorldDesignerFacts['ores'] = {
  coal: [
    { placed: 'minecraft:ore_coal_upper', feature: 'minecraft:ore_coal' },
    { placed: 'minecraft:ore_coal_lower', feature: 'minecraft:ore_coal_buried' },
  ],
  iron: [
    { placed: 'minecraft:ore_iron_upper', feature: 'minecraft:ore_iron' },
    { placed: 'minecraft:ore_iron_middle', feature: 'minecraft:ore_iron' },
    { placed: 'minecraft:ore_iron_small', feature: 'minecraft:ore_iron_small' },
  ],
  copper: [
    { placed: 'minecraft:ore_copper_large', feature: 'minecraft:ore_copper_large' },
    { placed: 'minecraft:ore_copper', feature: 'minecraft:ore_copper_small' },
  ],
  gold: [
    { placed: 'minecraft:ore_gold', feature: 'minecraft:ore_gold_buried' },
    { placed: 'minecraft:ore_gold_lower', feature: 'minecraft:ore_gold_buried' },
    { placed: 'minecraft:ore_gold_extra', feature: 'minecraft:ore_gold' },
  ],
  redstone: [
    { placed: 'minecraft:ore_redstone', feature: 'minecraft:ore_redstone' },
    { placed: 'minecraft:ore_redstone_lower', feature: 'minecraft:ore_redstone' },
  ],
  lapis: [
    { placed: 'minecraft:ore_lapis', feature: 'minecraft:ore_lapis' },
    { placed: 'minecraft:ore_lapis_buried', feature: 'minecraft:ore_lapis_buried' },
  ],
  diamond: [
    { placed: 'minecraft:ore_diamond', feature: 'minecraft:ore_diamond_small' },
    { placed: 'minecraft:ore_diamond_medium', feature: 'minecraft:ore_diamond_medium' },
    { placed: 'minecraft:ore_diamond_large', feature: 'minecraft:ore_diamond_large' },
    { placed: 'minecraft:ore_diamond_buried', feature: 'minecraft:ore_diamond_buried' },
  ],
  emerald: [{ placed: 'minecraft:ore_emerald', feature: 'minecraft:ore_emerald' }],
};

export const designer: WorldDesignerFacts = {
  // The noise router's fields of the vendored mcdoc's `NoiseRouter` for this version, sorted.
  routerFields: [
    'chunk_surface_level',
    'continents',
    'depth',
    'erosion',
    'final_density',
    'ridges',
    'temperature',
    'vegetation',
  ],
  // The cell cache: `upscale` is in the vendored `worldgen/density_function_type` registry, which
  // no longer lists 26.3's `interpolated` (B920 S10).
  cellCache: { type: 'minecraft:upscale' },
  // The vendored mcdoc's `NoiseGeneratorSettings` fields for 26.4, sorted, less the optional
  // `debug_functions` (a design writes none): `default_block` ends at 26.4 (B920 S10).
  noiseSettingsFields: [
    'aquifers',
    'default_fluid',
    'disable_mob_generation',
    'legacy_random_source',
    'material_rule',
    'noise',
    'noise_router',
    'sea_level',
    'spawn_target',
  ],
  minecraftLand: {
    // The vendored `worldgen/noise_settings` and `worldgen/material_rule` registries.
    noiseSettings: 'minecraft:overworld',
    materialRule: 'minecraft:overworld',
    // The vendored `worldgen/density_function` registry: each family's own function where it has
    // one, else the overworld's (amplified shares the overworld's climate and ridges, large biomes
    // its ridges).
    families: {
      // minecraft:overworld/* (15 functions).
      normal: {
        finalDensity: 'minecraft:overworld/final_density',
        preliminarySurfaceLevel: 'minecraft:overworld/preliminary_surface_level',
        chunkSurfaceLevel: 'minecraft:overworld/chunk_surface_level',
        depth: 'minecraft:overworld/depth',
        continents: 'minecraft:overworld/continents',
        erosion: 'minecraft:overworld/erosion',
        ridges: 'minecraft:overworld/ridges',
        temperature: 'minecraft:overworld/temperature',
        vegetation: 'minecraft:overworld/vegetation',
      },
      // minecraft:overworld_large_biomes/* (12 functions).
      large_biomes: {
        finalDensity: 'minecraft:overworld_large_biomes/final_density',
        preliminarySurfaceLevel: 'minecraft:overworld_large_biomes/preliminary_surface_level',
        chunkSurfaceLevel: 'minecraft:overworld_large_biomes/chunk_surface_level',
        depth: 'minecraft:overworld_large_biomes/depth',
        continents: 'minecraft:overworld_large_biomes/continents',
        erosion: 'minecraft:overworld_large_biomes/erosion',
        ridges: 'minecraft:overworld/ridges',
        temperature: 'minecraft:overworld_large_biomes/temperature',
        vegetation: 'minecraft:overworld_large_biomes/vegetation',
      },
      // minecraft:overworld_amplified/* (8 functions).
      amplified: {
        finalDensity: 'minecraft:overworld_amplified/final_density',
        preliminarySurfaceLevel: 'minecraft:overworld_amplified/preliminary_surface_level',
        chunkSurfaceLevel: 'minecraft:overworld_amplified/chunk_surface_level',
        depth: 'minecraft:overworld_amplified/depth',
        continents: 'minecraft:overworld/continents',
        erosion: 'minecraft:overworld/erosion',
        ridges: 'minecraft:overworld/ridges',
        temperature: 'minecraft:overworld/temperature',
        vegetation: 'minecraft:overworld/vegetation',
      },
    },
    // The vendored `worldgen/noise` registry (the overworld's climate noises; `_large` is large
    // biomes' own) and `worldgen/density_function` registry (the shift functions).
    climateNoises: { temperature: 'minecraft:temperature', vegetation: 'minecraft:vegetation' },
    shift: { x: 'minecraft:shift_x', z: 'minecraft:shift_z' },
    // The vendored `worldgen/multi_noise_biome_source_parameter_list` registry.
    biomeParameterList: 'minecraft:overworld',
  },
  // The vendored `worldgen/noise` registry.
  aquiferNoises: {
    barrier: 'minecraft:aquifer_barrier',
    floodedness: 'minecraft:aquifer_fluid_level_floodedness',
    spread: 'minecraft:aquifer_fluid_level_spread',
    lava: 'minecraft:aquifer_lava',
  },
  // The vendored `worldgen/material_rule` registry.
  oreVeinRules: ['minecraft:overworld/copper_ore_vein', 'minecraft:overworld/iron_ore_vein'],
  bedrockFloorRule: 'minecraft:bedrock_floor',
  // The vendored `worldgen/carver` registry less `nether_cave`: the carvers the jar's overworld
  // biomes name.
  carvers: ['minecraft:canyon', 'minecraft:cave', 'minecraft:cave_extra_underground'],
  biomes: BIOMES,
  structures: STRUCTURES,
  ores: ORES,
};
