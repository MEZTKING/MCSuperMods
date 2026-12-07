/**
 * The plugin's search data (plugin API 1.23.0, ADR 0124 D5, D13; B655): the plain words of the
 * world generation kinds and templates, where their titles do not carry them, and the words of
 * the area (biomes, features and their placement, terrain shape, noise, carvers, superflat and
 * world presets, the surface), loaded lazily through `searchData()`. The words of the things the
 * Make a world flows make (worlds, islands, mountains, caves, dimensions) are the library's.
 * Every line is data; `test/search.test.ts` checks it with `validateSearchContributions` and
 * checks every vanilla id against both targets.
 */

import type { PluginSearchData, SearchEntryContribution } from '@msm/plugin-api';

/** The kind the World designer edits (ADR 0139 D1). */
const WORLD_DESIGN = 'msm:world_design';

/**
 * The search words of each control of the World designer, by control id: a copy of the app's
 * `studios/world-designer/words.ts` `CONTROL_WORDS` (B926), which the plugin cannot import. The
 * app's `test/world-designer/entry-search.test.ts` fails when the two differ (B927).
 */
export const DESIGNER_CONTROL_WORDS: Readonly<Record<string, readonly string[]>> = {
  continents_on: ['sea', 'ocean', 'continents', 'islands', 'one land', 'no sea'],
  how_much_land: [
    'how much land',
    'more land',
    'more sea',
    'ocean',
    'water',
    'islands',
    'land share',
  ],
  continent_size: [
    'bigger continents',
    'continent size',
    'big islands',
    'small islands',
    'landmass',
  ],
  coastline: ['coastline', 'coast', 'shore', 'ragged coast', 'smooth coast', 'beaches'],
  sea_level: ['sea level', 'water level', 'ocean height', 'flood'],
  family: ['land shape', 'large biomes', 'amplified', 'normal', 'minecraft land', 'family'],
  base: ['base height', 'land height', 'slope', 'more options'],
  scale: ['slope scale', 'gentle', 'steep', 'blocks per unit'],
  continents_rise: ['continents rise', 'land rise', 'how high the land rises'],
  mountain_top: ['mountains', 'mountain height', 'tall mountains', 'peaks', 'how tall'],
  jagged: ['jagged', 'rugged', 'ridges', 'sharp peaks', 'rough mountains'],
  lowland_hills: ['hills', 'flat lowlands', 'flat land', 'rolling hills', 'lowlands'],
  rivers: ['rivers', 'streams', 'no rivers', 'many rivers', 'river'],
  detail: ['detail', 'cliffs', 'overhangs', 'rough land'],
  valley_depth: ['valleys', 'valley depth', 'deep valleys'],
  river_width: ['river width', 'wide rivers', 'narrow rivers'],
  snow_line: ['snow line', 'snow', 'snowy peaks', 'snow height'],
  biome_mix: [
    'biomes',
    'biome mix',
    'which biomes',
    'biome list',
    'how much of each biome',
    'like minecraft',
  ],
  biome_size: ['biome size', 'bigger biomes', 'smaller biomes', 'large biomes'],
  mc_biome_size: ['biome size', 'bigger biomes', 'smaller biomes', 'large biomes'],
  warmer: ['warmer', 'colder', 'temperature', 'hot', 'cold', 'snowy', 'climate'],
  wetter: ['wetter', 'drier', 'humidity', 'rain', 'dry', 'jungle', 'desert', 'climate'],
  sea_biomes: ['ocean biomes', 'beach', 'deep ocean', 'sea biomes'],
  biome_one: ['one biome', 'single biome', 'the biome', 'biome everywhere'],
  lands: [
    'land kind of my own',
    'own biome',
    'custom biome',
    'ores',
    'more ores',
    'no ores',
    'structures',
    'no structures',
    'villages',
    'carvers',
  ],
  caves: ['caves', 'more caves', 'fewer caves', 'no caves', 'tunnels', 'caverns', 'underground'],
  fewer_caves: ['fewer caves', 'less caves', 'no caves', 'solid underground'],
  aquifers: ['underground water', 'lava', 'aquifers', 'flooded caves', 'wet caves', 'dry caves'],
  ore_veins: ['ore veins', 'big ore veins', 'iron veins', 'copper veins', 'veins'],
  deepslate: ['deepslate', 'how deep the deepslate starts', 'deepslate level'],
  cave_scale: ['cave scale', 'big caves', 'small caves', 'cave size'],
  rock: ['rock', 'stone', 'deepslate', 'surface', 'ground block', 'what the world is made of'],
  min_y: ['world height', 'lowest block', 'deeper world', 'bottom of the world', 'build limit'],
  top_y: ['world height', 'highest block', 'taller world', 'build height', 'build limit'],
  caves_roof: ['roof', 'cave roof', 'ceiling', 'open sky', 'caves only'],
  caves_lakes: ['lakes', 'lava lakes', 'water lakes', 'underground lakes', 'caves only'],
  caves_glow: ['glowstone', 'shroomlight', 'light in caves', 'glow', 'caves only'],
  legacy_random_source: ['legacy random', 'old random', 'random source'],
  preview_seed: ['preview seed', 'seed', 'map seed'],
  noises: ['noise', 'octaves', 'amplitudes', 'noise shape'],
  // The Nether and the End (ADR 0139 D16, D17; B1035).
  nether_kind: [
    'design the nether',
    'my own nether',
    'what the nether is',
    'mcsupermods nether',
    'custom nether',
    'nether world type',
  ],
  nether_open: ['how open', 'open nether', 'nether caverns', 'more open nether', 'solid nether'],
  nether_lava_sea: ['lava sea', 'lava ocean', 'lava level', 'nether sea level'],
  nether_roof: ['nether roof', 'bedrock roof', 'nether ceiling', 'nether height', 'taller nether'],
  nether_rock: ['nether rock', 'netherrack', 'blackstone nether', 'basalt nether'],
  nether_biome_size: ['nether biome size', 'bigger nether biomes', 'smaller nether biomes'],
  nether_biomes: [
    'nether biomes',
    'nether biome mix',
    'crimson forest',
    'warped forest',
    'soul sand valley',
    'basalt deltas',
    'nether wastes',
    'one nether biome',
  ],
  end_kind: ['design the end', 'my own end', 'what the end is', 'custom end', 'end world type'],
  end_outer_islands: [
    'outer islands',
    'outer end islands',
    'more end islands',
    'fewer end islands',
    'end island land',
  ],
  end_outer_biomes: [
    'outer end biomes',
    'end biomes',
    'end highlands',
    'end midlands',
    'end barrens',
    'small end islands',
  ],
};

/**
 * The World designer's groups of controls, as the screen shows them (the app's
 * `design-model.ts` `GROUPS` and each control's `group`): one search entry each, found by the
 * words of its controls.
 */
export const DESIGNER_GROUPS: readonly {
  readonly id: string;
  readonly title: string;
  readonly sentence: string;
  readonly controls: readonly string[];
}[] = [
  {
    id: 'land_and_sea',
    title: 'Land and sea',
    sentence: 'Where the land is, and how much sea: continents, coastline and sea level.',
    controls: [
      'family',
      'continents_on',
      'how_much_land',
      'continent_size',
      'coastline',
      'sea_level',
      'base',
      'scale',
      'continents_rise',
    ],
  },
  {
    id: 'hills',
    title: 'Hills and mountains',
    sentence: 'How high and rough the land rises: mountains, hills, rivers and the snow line.',
    controls: [
      'mountain_top',
      'jagged',
      'lowland_hills',
      'rivers',
      'detail',
      'valley_depth',
      'river_width',
      'snow_line',
    ],
  },
  {
    id: 'biomes',
    title: 'Biomes',
    sentence:
      'Which biomes, how big they are, the climate, and land kinds with own ores and structures.',
    controls: [
      'biome_mix',
      'biome_one',
      'biome_size',
      'mc_biome_size',
      'warmer',
      'wetter',
      'lands',
      'sea_biomes',
    ],
  },
  {
    id: 'underground',
    title: 'Underground',
    sentence: 'Caves, water and lava, ore veins and where the deepslate starts.',
    controls: ['caves', 'fewer_caves', 'aquifers', 'ore_veins', 'deepslate', 'cave_scale'],
  },
  {
    id: 'caves',
    title: 'The caves',
    sentence: 'A world of caves: the roof, the lakes and what glows.',
    controls: ['caves_roof', 'caves_lakes', 'caves_glow'],
  },
  {
    id: 'surface',
    title: 'Surface',
    sentence: 'The rock the world is made of.',
    controls: ['rock'],
  },
  {
    id: 'height',
    title: 'World height',
    sentence: 'The lowest and the highest block of the world.',
    controls: ['min_y', 'top_y'],
  },
  {
    id: 'world',
    title: 'The world type',
    sentence:
      "The rarer settings of the whole world type: the noises, the random source, the map's seed.",
    controls: ['noises', 'legacy_random_source', 'preview_seed'],
  },
  {
    id: 'nether',
    title: 'The Nether',
    sentence:
      "The world type's Nether: Minecraft's, Minecraft's with my own biomes, or MCSuperMods Nether with its openness, lava sea, roof, rock and biomes.",
    controls: [
      'nether_kind',
      'nether_open',
      'nether_lava_sea',
      'nether_roof',
      'nether_rock',
      'nether_biome_size',
      'nether_biomes',
    ],
  },
  {
    id: 'end',
    title: 'The End',
    sentence:
      "The world type's End: Minecraft's, or an End of my own with more or less outer island land and its outer biomes.",
    controls: ['end_kind', 'end_outer_islands', 'end_outer_biomes'],
  },
];

/**
 * The World designer's presets, by preset id: titles and search words copied from the app's
 * `presets.ts` `PRESETS` and `words.ts` `PRESET_WORDS` (B926); the app's test checks they agree.
 */
export const DESIGNER_PRESETS: readonly {
  readonly id: string;
  readonly title: string;
  readonly sentence: string;
  readonly words: readonly string[];
}[] = [
  {
    id: 'blank',
    title: 'Blank',
    sentence: 'Continents and seas, some mountains, four biomes: a place to start.',
    words: ['blank', 'start from scratch', 'new world design', 'default world'],
  },
  {
    id: 'islands',
    title: 'Islands',
    sentence: 'Middle-sized islands in about half sea.',
    words: ['islands', 'island world', 'archipelago', 'sea and islands'],
  },
  {
    id: 'mountains',
    title: 'Tall mountains',
    sentence: 'Rugged mountains with snow on their tops.',
    words: ['tall mountains', 'mountain world', 'peaks', 'alps'],
  },
  {
    id: 'one_biome',
    title: 'One biome everywhere',
    sentence: 'Cherry grove hills everywhere.',
    words: ['one biome everywhere', 'single biome world', 'all one biome'],
  },
  {
    id: 'caves_only',
    title: 'Caves only',
    sentence: 'Caves under a roof of rock, with water lakes and glowstone.',
    words: ['caves only', 'cave world', 'underground world', 'no sky'],
  },
  {
    id: 'empty_sky',
    title: 'Empty sky',
    sentence: 'Air everywhere, for a sky island game.',
    words: ['empty sky', 'skyblock', 'void world', 'empty world', 'sky island'],
  },
  {
    id: 'like_minecraft',
    title: 'Like Minecraft',
    sentence: "Minecraft's own land and biomes, ready to reshape.",
    words: ['like minecraft', 'vanilla world', 'normal world', 'default minecraft'],
  },
];

/**
 * The questions people ask the designer for (ADR 0139 D10), each a door of its own titled with
 * the question, so the question finds the designer before a door that only shares its words.
 */
export const DESIGNER_QUESTIONS: readonly {
  readonly id: string;
  readonly title: string;
  readonly sentence: string;
}[] = [
  {
    id: 'bigger-continents',
    title: 'Bigger continents',
    sentence: 'Make the continents bigger or smaller, and the seas between them.',
  },
  {
    id: 'more-land',
    title: 'More land or more sea',
    sentence: 'How much of the world is land, and how much is sea.',
  },
  {
    id: 'taller-mountains',
    title: 'Taller mountains',
    sentence: 'How tall and how jagged the mountains are.',
  },
  {
    id: 'bigger-biomes',
    title: 'Bigger biomes',
    sentence: 'How big the biomes are, and which biomes there are.',
  },
  {
    id: 'more-caves',
    title: 'More caves',
    sentence: 'More caves, fewer caves or none, and the water and lava in them.',
  },
  {
    id: 'no-structures',
    title: 'No structures',
    sentence: 'A land kind of my own without villages and other structures, or with more ores.',
  },
  {
    id: 'sea-level',
    title: 'Higher sea level',
    sentence: 'Raise or lower the sea.',
  },
  {
    id: 'world-height',
    title: 'Taller or deeper world',
    sentence: 'The lowest and the highest block of the world.',
  },
  {
    id: 'carved-caves',
    title: 'Carved caves on the map',
    sentence:
      "Caves and ravines carved into the land, drawn about right on the map's Side cut and in Try it; the Carved caves switch turns them off.",
  },
];

/**
 * The search words of the nearest preset's banner button and the card's **Open as a design**
 * (ADR 0139 D22; B1038): a copy of the app's `studios/world-designer/words.ts` `BUTTON_WORDS`
 * `open_nearest` and `nearest_open`, held in step by the app's
 * `test/world-designer/entry-search.test.ts` (B1043). They are words of the World Type kind
 * below, whose banner the button is on. The card's **Keep my files** changes nothing and has no door.
 */
export const DESIGNER_NEAREST_WORDS: Readonly<
  Record<'open_nearest' | 'nearest_open', readonly string[]>
> = {
  open_nearest: [
    'open in the world designer',
    'nearest preset',
    'my own world type',
    'hand-made world',
    'world type as a design',
  ],
  nearest_open: [
    'open as a design',
    'nearest preset',
    'world designer',
    'world type',
    'replace my files',
  ],
};

/** Each list once, in order. */
const once = (words: readonly string[]): string[] => [...new Set(words)];

/**
 * The World designer's doors (ADR 0139 D10; B927): one per group of controls, one per question
 * and one per preset, each opening the kind (the app starts a new design and opens the designer).
 */
export const DESIGNER_ENTRIES: readonly SearchEntryContribution[] = [
  ...DESIGNER_GROUPS.map(
    (group): SearchEntryContribution => ({
      id: `world-designer-${group.id}`,
      title: `World designer: ${group.title}`,
      sentence: group.sentence,
      words: once(group.controls.flatMap((control) => DESIGNER_CONTROL_WORDS[control] ?? [])),
      opens: { type: 'kind', id: WORLD_DESIGN },
    }),
  ),
  ...DESIGNER_QUESTIONS.map(
    (question): SearchEntryContribution => ({
      id: `world-designer-${question.id}`,
      title: `World designer: ${question.title}`,
      sentence: question.sentence,
      words: [question.title.toLowerCase()],
      opens: { type: 'kind', id: WORLD_DESIGN },
    }),
  ),
  ...DESIGNER_PRESETS.map(
    (preset): SearchEntryContribution => ({
      id: `world-designer-preset-${preset.id}`,
      title: `World designer: ${preset.title}`,
      sentence: `A world design to start from: ${preset.sentence}`,
      words: once(preset.words),
      opens: { type: 'kind', id: WORLD_DESIGN },
    }),
  ),
];

export const SEARCH: PluginSearchData = {
  entries: [...DESIGNER_ENTRIES],
  vocabulary: {
    words: [
      {
        idea: 'worldgen',
        same: ['world generation', 'world gen', 'terrain generation', 'generation'],
        slang: ['wg'],
        misspellings: ['wordgen', 'worldgne'],
      },
      {
        idea: 'biome',
        same: ['biomes', 'climate zone'],
        near: ['forest', 'desert', 'jungle', 'plains', 'swamp', 'taiga', 'savanna', 'tundra'],
        misspellings: ['bioem', 'boime', 'byome'],
        vanillaIds: ['minecraft:plains', 'minecraft:forest', 'minecraft:desert'],
      },
      {
        idea: 'feature',
        same: ['features', 'configured feature', 'decoration', 'decorations'],
        near: ['trees', 'flowers', 'ores', 'boulders', 'patches'],
      },
      {
        idea: 'placement',
        same: ['placed feature', 'placed features', 'how many per chunk', 'rarity', 'per chunk'],
        near: ['height range'],
      },
      {
        idea: 'terrain',
        same: ['landscape', 'land', 'ground shape', 'heightmap', 'height map'],
        near: ['hills', 'mountains', 'valleys', 'flat'],
      },
      {
        idea: 'noise',
        same: ['noise settings', 'perlin', 'octaves'],
        near: ['smoothness'],
      },
      {
        idea: 'density',
        same: ['density function', 'density functions', 'noise router'],
        near: ['shape of the land', 'overhangs'],
      },
      {
        idea: 'carver',
        same: ['carvers', 'carve', 'carved', 'ravine', 'canyon'],
        near: ['tunnels', 'caves'],
      },
      {
        idea: 'superflat',
        same: ['super flat', 'flat world', 'flat preset', 'flat layers', 'layers'],
        slang: ['flatworld', 'flatland'],
        vanillaIds: ['minecraft:classic_flat'],
      },
      {
        idea: 'preset',
        same: ['world preset', 'world type', 'world types', 'presets'],
        near: ['amplified', 'large biomes', 'create world'],
        vanillaIds: ['minecraft:amplified', 'minecraft:large_biomes'],
      },
      {
        idea: 'surface',
        same: ['surface rule', 'surface rules', 'material rule', 'top block', 'ground cover'],
        near: ['grass', 'dirt', 'sand', 'top layer'],
      },
      {
        idea: 'climate',
        same: ['temperature', 'humidity', 'continentalness', 'erosion', 'weirdness'],
        near: ['hot', 'cold', 'dry', 'wet'],
      },
    ],
  },
  keywords: {
    // Kinds. The world design's words (B922) and the questions people ask for it (B927); its
    // controls and presets are the entries below.
    'msm:world_design': [
      'world design',
      'world designer',
      'design a world',
      'design my own world',
      'design my world',
      'world type',
      'my own world type',
      'make my own world type',
      'custom world generation',
      'custom terrain',
      'shape the land',
      'change the land',
      'change world generation',
      'bigger continents',
      'smaller continents',
      'more caves',
      'fewer caves',
      'no caves',
      'no structures',
      'more ores',
      'more land',
      'more sea',
      'taller mountains',
      'bigger biomes',
      'higher sea level',
      'deeper world',
      'taller world',
    ],
    'minecraft:worldgen/biome': [
      'biome',
      'forest',
      'desert',
      'grass colour',
      'sky colour',
      'mob spawns',
      'climate',
    ],
    'minecraft:worldgen/feature': [
      'feature',
      'tree',
      'ore vein',
      'flowers',
      'boulder',
      'decoration',
      'configured feature',
    ],
    'minecraft:worldgen/placed_feature': [
      'placement',
      'how many per chunk',
      'height range',
      'rarity',
      'where it generates',
    ],
    'minecraft:dimension': ['dimension', 'new world', 'realm', 'generator', 'biome source'],
    'minecraft:worldgen/world_preset': [
      'world type',
      'world preset',
      'create world',
      'amplified',
      'custom world type',
      // A World Type of one's own opens in the World designer at the nearest preset (B1038).
      ...DESIGNER_NEAREST_WORDS.open_nearest,
      ...DESIGNER_NEAREST_WORDS.nearest_open.filter(
        (word) => !DESIGNER_NEAREST_WORDS.open_nearest.includes(word) && word !== 'world type',
      ),
    ],
    'minecraft:worldgen/noise_settings': [
      'terrain',
      'land shape',
      'sea level',
      'default block',
      'hills',
      'mountains',
    ],
    'minecraft:worldgen/density_function': ['density', 'terrain shape', 'noise router', 'math'],
    'minecraft:worldgen/noise': ['noise', 'perlin', 'octaves', 'randomness'],
    'minecraft:worldgen/carver': ['caves', 'ravines', 'canyons', 'tunnels', 'carve'],
    'minecraft:worldgen/flat_level_generator_preset': [
      'superflat',
      'flat world',
      'layers',
      'flat preset',
    ],
    'minecraft:worldgen/multi_noise_biome_source_parameter_list': [
      'biome map',
      'biome layout',
      'climate',
      'where biomes go',
    ],
    'minecraft:worldgen/block_state_provider': ['block mix', 'random blocks', 'which block'],
    'minecraft:worldgen/material_condition': [
      'surface condition',
      'above sea level',
      'if',
      'depth',
    ],
    'minecraft:worldgen/material_rule': [
      'surface rule',
      'top block',
      'grass and dirt',
      'ground cover',
    ],
    // Templates.
    biome_temperate_forest: ['forest', 'woods', 'oak', 'birch', 'green'],
    biome_desert: ['sand', 'dry', 'hot', 'dunes', 'cactus'],
    feature_ore_vein: ['ore', 'ores', 'mineral', 'underground', 'vein'],
    feature_tree: ['oak tree', 'trees', 'wood', 'leaves'],
    feature_sapling_tree: ['sapling', 'grows into a tree', 'tree from sapling'],
    feature_flower_patch: ['flowers', 'grass patch', 'plants', 'meadow'],
    feature_single_block: ['one block', 'scatter blocks', 'boulder'],
    placed_feature_ore: ['ore spawn rate', 'ore height', 'veins per chunk'],
    placed_feature_tree: ['trees per chunk', 'forest density'],
    placed_feature_patch: ['patches per chunk', 'flower spread'],
    dimension_multi_noise: ['overworld-like', 'normal world', 'many biomes'],
    dimension_single_biome: ['one biome', 'single biome', 'same biome everywhere'],
    world_preset: ['world type', 'create world', 'custom world'],
    dimension_type_moon: ['moon', 'low gravity', 'space', 'night sky', 'stars'],
    dimension_type_nether_like: ['nether', 'hell', 'underworld', 'ceiling', 'no sky'],
    noise_settings: ['hills', 'gentle terrain', 'rolling hills', 'land shape'],
    density_function: ['terrain math', 'noise'],
    noise: ['perlin', 'randomness'],
    carver: ['caves', 'tunnels', 'cave carver'],
    flat_level_generator_preset: ['superflat', 'flat world', 'layers'],
    multi_noise_biome_source_parameter_list: ['biome map', 'climate', 'biome layout'],
    block_state_provider: ['random stone', 'block mix', 'mixed blocks'],
    material_condition: ['sea level', 'above water', 'surface condition'],
    material_rule: ['grass', 'dirt', 'surface rule', 'top layer'],
    noise_settings_islands: ['islands', 'archipelago', 'ocean world', 'sea'],
    noise_settings_mountains: ['mountains', 'peaks', 'cliffs', 'amplified', 'tall'],
    noise_settings_caves: ['caves', 'underground', 'cave world', 'no surface'],
    noise_settings_empty: ['void', 'empty', 'skyblock', 'nothing', 'air'],
  },
};
