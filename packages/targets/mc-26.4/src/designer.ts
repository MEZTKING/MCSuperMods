/**
 * `worldgen.designer` (ADR 0139 D11; plugin API 1.38.0): what the World designer names from Minecraft
 * Java 26.4, the release. B920's S12 script read again on the release's client jar on 2026-12-10 by
 * B1215 (`docs/reference/spikes/b1215/results/facts-mc-26.4.json`): every value the same as the
 * snapshot-7 read of 2026-12-06 (`docs/reference/spikes/b920/results/facts-mc-26.4.json`), so the
 * values below are kept (ADR 0149 D2). Ids come from the vendored `vendor/mcmeta/registries.json`;
 * the links between them (a structure's biome tag, a placed feature's configured feature, a biome's
 * temperature, precipitation and tags) were read from the client jar in memory. Ids, classes and
 * booleans only, no vanilla file. `test/target.test.ts` finds every id in the vendored registries.
 * Since plugin API 1.40.0 (B1032) also the sea thresholds, the Nether and the End of the B1030
 * spike's drafted facts, measured on snapshot-7's server; on the release the noise settings,
 * parameter lists, biomes and density functions are the snapshot's files but for the debug labels
 * (B1215), and the release's fixture land and biome cells are the snapshot's exactly
 * (`fixtures/worldgen-parity`, `fixtures/world-designer-parity`), so they are kept too.
 */

import type { EndDesignerFacts, NetherDesignerFacts, WorldDesignerFacts } from '@msm/plugin-api';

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

/**
 * Vanilla's Nether climate (plugin API 1.40.0, B1032): the share of samples below each value from
 * -1 to 1 by 0.05, measured on this version's dedicated server by the B1030 spike
 * (`docs/reference/spikes/b1030/results/mc-26.4/s16-nether-climate.json`, `b1030_n_vanilla`
 * `temperatureCdf` and `humidityCdf`, through `facts-draft.json`). The same on both targets.
 */
const NETHER_TEMPERATURE: NetherDesignerFacts['climate']['temperature'] = [
  [-1, 0.0008],
  [-0.95, 0.0011],
  [-0.9, 0.0022],
  [-0.85, 0.0034],
  [-0.8, 0.0057],
  [-0.75, 0.0087],
  [-0.7, 0.0132],
  [-0.65, 0.0197],
  [-0.6, 0.0283],
  [-0.55, 0.0398],
  [-0.5, 0.0558],
  [-0.45, 0.0758],
  [-0.4, 0.0997],
  [-0.35, 0.1309],
  [-0.3, 0.1676],
  [-0.25, 0.2079],
  [-0.2, 0.2555],
  [-0.15, 0.3084],
  [-0.1, 0.3649],
  [-0.05, 0.4253],
  [0, 0.4884],
  [0.05, 0.5516],
  [0.1, 0.6149],
  [0.15, 0.675],
  [0.2, 0.73],
  [0.25, 0.78],
  [0.3, 0.8231],
  [0.35, 0.8603],
  [0.4, 0.8907],
  [0.45, 0.9158],
  [0.5, 0.9372],
  [0.55, 0.9538],
  [0.6, 0.9678],
  [0.65, 0.9784],
  [0.7, 0.9855],
  [0.75, 0.9906],
  [0.8, 0.9941],
  [0.85, 0.9966],
  [0.9, 0.998],
  [0.95, 0.9991],
  [1, 0.9996],
];

const NETHER_VEGETATION: NetherDesignerFacts['climate']['vegetation'] = [
  [-1, 0.0004],
  [-0.95, 0.001],
  [-0.9, 0.0017],
  [-0.85, 0.0032],
  [-0.8, 0.0051],
  [-0.75, 0.0078],
  [-0.7, 0.0127],
  [-0.65, 0.0196],
  [-0.6, 0.0294],
  [-0.55, 0.0415],
  [-0.5, 0.0568],
  [-0.45, 0.0778],
  [-0.4, 0.1037],
  [-0.35, 0.1354],
  [-0.3, 0.173],
  [-0.25, 0.2164],
  [-0.2, 0.2653],
  [-0.15, 0.3187],
  [-0.1, 0.3776],
  [-0.05, 0.4385],
  [0, 0.4997],
  [0.05, 0.5627],
  [0.1, 0.6234],
  [0.15, 0.6787],
  [0.2, 0.7316],
  [0.25, 0.7792],
  [0.3, 0.8228],
  [0.35, 0.8589],
  [0.4, 0.8909],
  [0.45, 0.9167],
  [0.5, 0.9386],
  [0.55, 0.9552],
  [0.6, 0.969],
  [0.65, 0.9784],
  [0.7, 0.986],
  [0.75, 0.9909],
  [0.8, 0.9946],
  [0.85, 0.9965],
  [0.9, 0.9975],
  [0.95, 0.9983],
  [1, 0.9988],
];

/**
 * The Nether (ADR 0139 D16, D23; plugin API 1.40.0, B1032): the B1030 spike's drafted facts
 * (`docs/reference/spikes/b1030/results/mc-26.4/facts-draft.json`), every id in the vendored registries
 * (`worldgen/noise_settings`, `dimension_type`, `worldgen/multi_noise_biome_source_parameter_list`,
 * `worldgen/biome`, `worldgen/carver`). The same on both targets.
 */
const NETHER: NetherDesignerFacts = {
  noiseSettings: 'minecraft:nether',
  dimensionType: 'minecraft:the_nether',
  biomeParameterList: 'minecraft:nether',
  biomes: [
    { id: 'minecraft:basalt_deltas', name: 'Basalt deltas' },
    { id: 'minecraft:crimson_forest', name: 'Crimson forest' },
    { id: 'minecraft:nether_wastes', name: 'Nether wastes' },
    { id: 'minecraft:soul_sand_valley', name: 'Soul sand valley' },
    { id: 'minecraft:warped_forest', name: 'Warped forest' },
  ],
  carvers: ['minecraft:nether_cave'],
  climate: { temperature: NETHER_TEMPERATURE, vegetation: NETHER_VEGETATION },
};

/**
 * The End (ADR 0139 D17, D23; plugin API 1.40.0, B1032): the B1030 spike's drafted facts, every id
 * in the vendored registries (`worldgen/noise_settings`, `dimension_type`, `worldgen/material_rule`,
 * `worldgen/biome`, `worldgen/density_function`). `middleRadius` is where the game kept
 * `the_end` (observed, S20); `outerFrom` and `outerFull` are where an End of a design's own starts
 * its outer island term and reaches full weight (S18, S19). The same on both targets.
 */
const END: EndDesignerFacts = {
  noiseSettings: 'minecraft:end',
  dimensionType: 'minecraft:the_end',
  materialRule: 'minecraft:end',
  middleBiome: 'minecraft:the_end',
  outerBiomes: [
    { id: 'minecraft:end_barrens', name: 'End barrens' },
    { id: 'minecraft:end_highlands', name: 'End highlands' },
    { id: 'minecraft:end_midlands', name: 'End midlands' },
    { id: 'minecraft:small_end_islands', name: 'Small End islands' },
  ],
  islands: 'minecraft:end/islands',
  slopedCheese: 'minecraft:end/sloped_cheese',
  middleRadius: 1024,
  outerFrom: 1100,
  outerFull: 1500,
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
    // The continentalness edges of vanilla's deep ocean, ocean and coast, measured on this version's
    // dedicated server (B1030 S29, `results/mc-26.4/s29-sea-thresholds.json`; plugin API 1.40.0).
    seaThresholds: { deepOcean: -0.455, ocean: -0.19, coast: -0.11 },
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
  nether: NETHER,
  end: END,
};
