/**
 * The "Make a world" flows (ADR 0119 D11) and the World designer flow (ADR 0139 D8, D10; B924).
 * Each makes a World Type of the project's own, listed on the Create New World screen through the
 * `#minecraft:normal` world preset tag, with its English name.
 *
 * - **Islands**: islands in a sea, their size, how much sea, the biomes on land and how many
 *   trees.
 * - **Tall mountains**: how tall, how jagged, where the snow starts, the biomes.
 * - **One biome everywhere**: one vanilla biome over gentle hills, flat land or (needing the
 *   player's Minecraft files to preview) the overworld's own land.
 * - **Caves only**: rock with caverns and tunnels, a roof or an open top, the rock, lakes of
 *   water or lava and glowing patches on the cave roofs, with a dimension type of its own.
 * - **Empty sky with a start island**: an empty world of sky. The start island, its chest and
 *   kit are the Skyblock flow's (ADR 0114, B557, Creator group `games`); this flow makes the
 *   empty world only and says so, and Home's tile hands over to Skyblock.
 * - **World designer**: a world design from one of the World designer's presets (Blank, the five
 *   flows' default answers, Like Minecraft), to change on the World designer's live map.
 *
 * Since B924 every flow writes one `msm:world_design` element (ADR 0139 D1, D8): its answers
 * mapped onto the design's controls, the flow presets of ADR 0139 D8 (B920 S7's tables, as B923
 * checked them). The worldgen plugin's lowering of that design writes exactly the files the flows
 * wrote before (their noises, density functions, noise settings with the surface rule inline and,
 * for caves, a dimension type, the world preset, its `#minecraft:normal` entry and its English
 * name), byte for byte for every one of the 4,689 answers on both targets (the app's test
 * `test/world-flows-design.test.ts` holds those bytes as they were before B924). The answers are
 * kept as the design's values, so the world opens in the World designer. The land is MSM's own
 * recipe, never a copy of a vanilla file; the Nether and the End are the vanilla ones, by id.
 *
 * `world-recognise.ts` finds the flow and answers of a world written by the flows before B924.
 */
import type {
  BundleContext,
  ContentBundle,
  Json,
  JsonObject,
  StarterParameter,
} from '@msm/plugin-api';
import { element, packElement, rl } from '../content/bundle';
import {
  NAME_MAX_LENGTH,
  NAME_PATTERN,
  nameForms,
  type ParameterValues,
  readValues,
  setValue,
  stringValue,
} from '../content/parameters';

// ---------------------------------------------------------------------------------------------
// Ids and shared shapes
// ---------------------------------------------------------------------------------------------

/** The world design kind (ADR 0139 D1), owned by the worldgen plugin. */
export const WORLD_DESIGN_KIND = 'msm:world_design';

/** The five flows' starter ids, in Home's order. */
export const WORLD_FLOW_IDS = [
  'world-islands',
  'world-mountains',
  'world-one-biome',
  'world-caves',
  'world-empty-sky',
] as const;

/** One of the five Make a world flows. */
export type WorldFlowId = (typeof WORLD_FLOW_IDS)[number];

/**
 * The World designer flow's starter id (ADR 0139 D10). Not `world-…`: the five ids above are the
 * Make a world flows with answers of their own.
 */
export const WORLD_DESIGNER_FLOW_ID = 'world_designer';

/** The sea level of the islands, mountains and one-biome worlds. */
const SEA_LEVEL = 63;

/** One biome of a design's list, with an even share. */
const listed = (biomes: readonly string[]): JsonObject[] =>
  biomes.map((biome) => ({ biome, share: 1 }));

/** What one flow's answers make: the design's data and words for its notes. */
interface FlowDesign {
  /** The design's data (`::msm::world_design::WorldDesign`). */
  data: JsonObject;
  /** What the world is like, in words for the notes. */
  words: string;
  /** A sentence added to the notes. */
  more?: string;
}

function nameParameter(defaultName: string): StarterParameter {
  return {
    id: 'world_name',
    label: 'Name',
    description:
      'The name of the World Type on the Create New World screen. Ids derive from it: Sunny Isles gives sunny_isles.',
    group: 'World',
    type: 'string',
    default: defaultName,
    pattern: NAME_PATTERN,
    maxLength: NAME_MAX_LENGTH,
  };
}

/** Picks from a list by value, falling back to the entry `fallback`. */
function pick<T extends { value: string }>(list: readonly T[], value: string, fallback: string): T {
  return (list.find((entry) => entry.value === value) ??
    list.find((entry) => entry.value === fallback) ??
    list[0]) as T;
}

/** The chosen entries of a set answer, or the defaults when none is chosen. */
function picked<T extends { value: string }>(
  list: readonly T[],
  values: ParameterValues,
  id: string,
  defaults: readonly string[],
): T[] {
  const chosen = setValue(values, id);
  const wanted = chosen.length > 0 ? chosen : defaults;
  return list.filter((entry) => wanted.includes(entry.value));
}

/** The world design element, its note naming the World Type and the World designer. */
function designElement(namespace: string, worldName: string, design: FlowDesign) {
  const name = nameForms(worldName);
  return element(
    rl(namespace, name.id),
    WORLD_DESIGN_KIND,
    design.data,
    `The World Type ${name.display}: ${design.words}. Choose it under More > World Type when creating a world. The Nether and the End are the vanilla ones.${design.more === undefined ? '' : ` ${design.more}`} Open it in the World designer to change it on the live map; it lowers to its own noises, density functions and noise settings, never a copy of a vanilla file.`,
  );
}

/** A flow's bundle: the pack element, then the world design. */
function bundleOf(context: BundleContext, worldName: string, design: FlowDesign): ContentBundle {
  const name = nameForms(worldName);
  return {
    elements: [
      packElement(
        context.namespace,
        `${context.projectName}: the ${name.display} World Type`,
        'The pack description shown in the resource pack and data pack lists. Both packs are exported from this one element.',
      ),
      designElement(context.namespace, worldName, design),
    ],
    assets: [],
  };
}

// ---------------------------------------------------------------------------------------------
// Islands
// ---------------------------------------------------------------------------------------------

/** Kinds of land on the islands: the biome with few trees and the one with many. */
export const ISLAND_LANDS: readonly { value: string; label: string; few: string; many: string }[] =
  [
    { value: 'grass', label: 'Grass and woods', few: 'minecraft:plains', many: 'minecraft:forest' },
    {
      value: 'flowers',
      label: 'Flowers',
      few: 'minecraft:sunflower_plains',
      many: 'minecraft:flower_forest',
    },
    {
      value: 'cherry',
      label: 'Cherry blossom',
      few: 'minecraft:meadow',
      many: 'minecraft:cherry_grove',
    },
    { value: 'jungle', label: 'Jungle', few: 'minecraft:sparse_jungle', many: 'minecraft:jungle' },
    {
      value: 'dry',
      label: 'Sand and dry grass',
      few: 'minecraft:desert',
      many: 'minecraft:savanna',
    },
    {
      value: 'snowy',
      label: 'Snow',
      few: 'minecraft:snowy_plains',
      many: 'minecraft:snowy_taiga',
    },
    {
      value: 'mushroom',
      label: 'Mushrooms (no monsters)',
      few: 'minecraft:mushroom_fields',
      many: 'minecraft:mushroom_fields',
    },
  ];

/** Island sizes: the lowest octave of the land noise (the design's continent size). */
export const ISLAND_SIZES: readonly {
  value: string;
  label: string;
  octave: number;
  words: string;
}[] = [
  { value: 'small', label: 'Small: a short swim apart', octave: -7, words: 'small' },
  { value: 'medium', label: 'Medium', octave: -8, words: 'middle-sized' },
  { value: 'large', label: 'Large: room for a village', octave: -9, words: 'large' },
];

/** How much sea: the land noise value at the shore (the design's How much land, negated). */
export const SEAS: readonly { value: string; label: string; shore: number; words: string }[] = [
  { value: 'little', label: 'A little: mostly land', shore: -0.2, words: 'a little sea' },
  { value: 'some', label: 'Some: about half sea', shore: 0.05, words: 'about half sea' },
  { value: 'lots', label: 'Lots: islands far apart', shore: 0.25, words: 'lots of sea' },
];

const TREES = [
  { value: 'few', label: 'Few' },
  { value: 'many', label: 'Many' },
];

export const WORLD_ISLANDS_PARAMETERS: readonly StarterParameter[] = Object.freeze([
  nameParameter('Sunny Isles'),
  {
    id: 'island_size',
    label: 'How big are the islands?',
    group: 'Islands',
    type: 'choice',
    default: 'medium',
    choices: ISLAND_SIZES.map(({ value, label }) => ({ value, label })),
  },
  {
    id: 'sea',
    label: 'How much sea?',
    group: 'Islands',
    type: 'choice',
    default: 'some',
    choices: SEAS.map(({ value, label }) => ({ value, label })),
  },
  {
    id: 'biomes',
    label: 'What grows on the islands?',
    description:
      'Each kind of land you pick gets its own islands, from the coldest to the warmest.',
    group: 'Islands',
    type: 'set',
    default: ['grass', 'cherry'],
    choices: ISLAND_LANDS.map(({ value, label }) => ({ value, label })),
    min: 1,
  },
  {
    id: 'trees',
    label: 'Trees',
    group: 'Islands',
    type: 'choice',
    default: 'many',
    choices: TREES.map((entry) => ({ ...entry })),
  },
]);

/**
 * The Islands answers as a design: MCSuperMods land whose continents are the land noise (its
 * lowest octave the island size, its shore the sea), sloping 48 blocks a unit around the sea level
 * at a scale of 24 blocks, with 3D detail; the biomes in temperature bands with deep ocean, ocean
 * and beach by continentalness.
 */
function islandsDesign(values: ParameterValues): FlowDesign {
  const size = pick(ISLAND_SIZES, stringValue(values, 'island_size'), 'medium');
  const sea = pick(SEAS, stringValue(values, 'sea'), 'some');
  const many = stringValue(values, 'trees') !== 'few';
  const lands = picked(ISLAND_LANDS, values, 'biomes', ['grass', 'cherry']);
  const landBiomes = [...new Set(lands.map((land) => (many ? land.many : land.few)))];
  const landWords = lands.map((land) => land.label.toLowerCase()).join(', ');
  return {
    data: {
      display_name: nameForms(stringValue(values, 'world_name')).display,
      land: 'msm',
      land_and_sea: {
        sea_level: SEA_LEVEL,
        continents: { how_much_land: -sea.shore, size: size.octave },
      },
      biomes: {
        layout: 'bands',
        list: listed(landBiomes),
        sea_biomes: true,
        size: size.octave - 1,
      },
      more: {
        base: SEA_LEVEL,
        scale: 24,
        continents_rise: 48,
        detail: 0.15,
        noises: {
          land: { amplitudes: [1, 0.6, 0.3, 0.15] },
          temperature: { amplitudes: [1, 0.5] },
          detail: { octave: -5, amplitudes: [1, 0.5] },
        },
      },
    },
    words: `${size.words} islands in ${sea.words}, with ${many ? 'many' : 'few'} trees (${landWords}), beaches around them and ocean between`,
  };
}

export function worldIslandsBundle(context: BundleContext): ContentBundle {
  const values = readValues(WORLD_ISLANDS_PARAMETERS, context);
  return bundleOf(context, stringValue(values, 'world_name'), islandsDesign(values));
}

// ---------------------------------------------------------------------------------------------
// Tall mountains
// ---------------------------------------------------------------------------------------------

export const HEIGHTS: readonly { value: string; label: string; top: number }[] = [
  { value: 'tall', label: 'Tall: up to about height 180', top: 180 },
  { value: 'taller', label: 'Very tall: about height 240', top: 240 },
  { value: 'tallest', label: 'As tall as the world allows: about height 290', top: 290 },
];

export const JAGGED: readonly {
  value: string;
  label: string;
  ridges: number;
  detail: number;
  words: string;
}[] = [
  { value: 'smooth', label: 'Smooth and rounded', ridges: 0, detail: 0, words: 'smooth' },
  { value: 'rugged', label: 'Rugged', ridges: 0.6, detail: 0.12, words: 'rugged' },
  {
    value: 'jagged',
    label: 'Jagged: sharp spikes and cliffs',
    ridges: 1.2,
    detail: 0.25,
    words: 'jagged',
  },
];

export const SNOW_LINES: readonly { value: string; label: string; y: number | null }[] = [
  { value: 'low', label: 'Low: snow on the high hills too', y: 110 },
  { value: 'middle', label: 'Halfway up', y: 150 },
  { value: 'high', label: 'Only on the highest peaks', y: 200 },
  { value: 'none', label: 'No snow', y: null },
];

export const MOUNTAIN_BIOMES: readonly { value: string; label: string; biome: string }[] = [
  { value: 'meadow', label: 'Meadows', biome: 'minecraft:meadow' },
  { value: 'cherry', label: 'Cherry blossom', biome: 'minecraft:cherry_grove' },
  { value: 'pine', label: 'Pine woods', biome: 'minecraft:taiga' },
  { value: 'snowy_pine', label: 'Snowy pine woods', biome: 'minecraft:grove' },
  { value: 'stony', label: 'Bare stone', biome: 'minecraft:stony_peaks' },
  { value: 'windswept', label: 'Windswept hills', biome: 'minecraft:windswept_hills' },
];

export const WORLD_MOUNTAINS_PARAMETERS: readonly StarterParameter[] = Object.freeze([
  nameParameter('High Peaks'),
  {
    id: 'height',
    label: 'How tall?',
    group: 'Mountains',
    type: 'choice',
    default: 'taller',
    choices: HEIGHTS.map(({ value, label }) => ({ value, label })),
  },
  {
    id: 'jagged',
    label: 'How jagged?',
    group: 'Mountains',
    type: 'choice',
    default: 'rugged',
    choices: JAGGED.map(({ value, label }) => ({ value, label })),
  },
  {
    id: 'snow_line',
    label: 'Where does the snow start?',
    group: 'Mountains',
    type: 'choice',
    default: 'middle',
    choices: SNOW_LINES.map(({ value, label }) => ({ value, label })),
  },
  {
    id: 'biomes',
    label: 'What grows on the mountains?',
    description: 'Each one you pick gets its own mountains, from the coldest to the warmest.',
    group: 'Mountains',
    type: 'set',
    default: ['meadow', 'pine', 'stony'],
    choices: MOUNTAIN_BIOMES.map(({ value, label }) => ({ value, label })),
    min: 1,
  },
]);

/**
 * The Tall mountains answers as a design: MCSuperMods land at height 80 where the mountain noise
 * is 0, peaks up to the chosen top and valleys 40 blocks deep at a scale of 64 blocks, ridges and
 * 3D detail when jagged, snow above the snow line; the biomes in temperature bands.
 */
function mountainsDesign(values: ParameterValues): FlowDesign {
  const height = pick(HEIGHTS, stringValue(values, 'height'), 'taller');
  const jagged = pick(JAGGED, stringValue(values, 'jagged'), 'rugged');
  const snow = pick(SNOW_LINES, stringValue(values, 'snow_line'), 'middle');
  const chosen = picked(MOUNTAIN_BIOMES, values, 'biomes', ['meadow', 'pine', 'stony']);
  const ridged = jagged.ridges > 0;
  return {
    data: {
      display_name: nameForms(stringValue(values, 'world_name')).display,
      land: 'msm',
      land_and_sea: { sea_level: SEA_LEVEL },
      hills_and_mountains: {
        mountain_top: height.top,
        ...(ridged ? { jagged: jagged.ridges } : {}),
      },
      biomes: { layout: 'bands', list: listed(chosen.map((entry) => entry.biome)), size: -9 },
      more: {
        base: 80,
        scale: 64,
        valley_depth: 40,
        ...(ridged ? { detail: jagged.detail } : {}),
        ...(snow.y === null ? {} : { snow_line: snow.y }),
        noises: {
          mountains: { octave: -8, amplitudes: [1, 0.5, 0.25] },
          ridges: { octave: -6, amplitudes: [1, 0.5] },
          detail: { octave: -5, amplitudes: [1, 0.5] },
          temperature: { amplitudes: [1, 0.5] },
        },
      },
    },
    words: `${jagged.words} mountains up to about height ${height.top}${snow.y === null ? ' without snow' : `, snowy above height ${snow.y}`}, with ${chosen.map((entry) => entry.label.toLowerCase()).join(', ')}`,
  };
}

export function worldMountainsBundle(context: BundleContext): ContentBundle {
  const values = readValues(WORLD_MOUNTAINS_PARAMETERS, context);
  return bundleOf(context, stringValue(values, 'world_name'), mountainsDesign(values));
}

// ---------------------------------------------------------------------------------------------
// One biome everywhere
// ---------------------------------------------------------------------------------------------

export const ONE_BIOMES: readonly { value: string; label: string }[] = [
  { value: 'minecraft:cherry_grove', label: 'Cherry grove' },
  { value: 'minecraft:plains', label: 'Plains' },
  { value: 'minecraft:flower_forest', label: 'Flower forest' },
  { value: 'minecraft:birch_forest', label: 'Birch forest' },
  { value: 'minecraft:dark_forest', label: 'Dark forest' },
  { value: 'minecraft:pale_garden', label: 'Pale garden' },
  { value: 'minecraft:taiga', label: 'Pine woods' },
  { value: 'minecraft:jungle', label: 'Jungle' },
  { value: 'minecraft:savanna', label: 'Savanna' },
  { value: 'minecraft:desert', label: 'Desert' },
  { value: 'minecraft:badlands', label: 'Badlands' },
  { value: 'minecraft:snowy_plains', label: 'Snowy plains' },
  { value: 'minecraft:mushroom_fields', label: 'Mushroom fields (no monsters)' },
];

const SHAPES: readonly { value: string; label: string }[] = [
  { value: 'hills', label: 'Gentle hills' },
  { value: 'flat', label: 'Flat land' },
  { value: 'overworld', label: "Like the overworld (its preview needs Minecraft's own files)" },
];

export const WORLD_ONE_BIOME_PARAMETERS: readonly StarterParameter[] = Object.freeze([
  nameParameter('Cherry World'),
  {
    id: 'biome',
    label: 'Which biome?',
    description: 'The whole world is this biome, with its plants, trees and mobs.',
    group: 'Land',
    type: 'choice',
    default: 'minecraft:cherry_grove',
    choices: ONE_BIOMES.map((entry) => ({ ...entry })),
  },
  {
    id: 'shape',
    label: 'What shape is the land?',
    group: 'Land',
    type: 'choice',
    default: 'hills',
    choices: SHAPES.map((entry) => ({ ...entry })),
  },
]);

/**
 * The One biome everywhere answers as a design: one fixed biome over MCSuperMods land (gentle hills
 * about 20 blocks high at height 72, or flat at 64, at a scale of 32 blocks) or over Minecraft's
 * land, which names the overworld's noise settings by id.
 */
function oneBiomeDesign(values: ParameterValues): FlowDesign {
  const biome = pick(ONE_BIOMES, stringValue(values, 'biome'), 'minecraft:cherry_grove');
  const shape = pick(SHAPES, stringValue(values, 'shape'), 'hills');
  const display_name = nameForms(stringValue(values, 'world_name')).display;
  const biomes = { layout: 'fixed', list: listed([biome.value]) };
  const words = `${biome.label.toLowerCase()} everywhere`;
  if (shape.value === 'overworld') {
    return {
      data: { display_name, land: 'minecraft', minecraft: { family: 'normal' }, biomes },
      words: `${words}, over land shaped like the overworld's`,
      more: "Its land uses the vanilla overworld's noise settings (minecraft:overworld) by id: the game has them, and the live map draws them once your Minecraft folder is set up.",
    };
  }
  const hills = shape.value === 'hills';
  return {
    data: {
      display_name,
      land: 'msm',
      land_and_sea: { sea_level: SEA_LEVEL },
      ...(hills ? { hills_and_mountains: { lowland_hills: 19.2 } } : {}),
      biomes,
      more: {
        base: hills ? 72 : 64,
        scale: 32,
        ...(hills
          ? {
              detail: 0.08,
              noises: {
                hills: { octave: -7, amplitudes: [1, 0.5, 0.25] },
                detail: { octave: -4, amplitudes: [1] },
              },
            }
          : {}),
      },
    },
    words: `${words}, over ${hills ? 'gentle hills' : 'flat land'}`,
  };
}

export function worldOneBiomeBundle(context: BundleContext): ContentBundle {
  const values = readValues(WORLD_ONE_BIOME_PARAMETERS, context);
  return bundleOf(context, stringValue(values, 'world_name'), oneBiomeDesign(values));
}

// ---------------------------------------------------------------------------------------------
// Caves only
// ---------------------------------------------------------------------------------------------

const TOPS: readonly { value: string; label: string }[] = [
  { value: 'roof', label: 'A roof of rock over everything' },
  { value: 'open', label: 'Open to the sky, with land on top' },
];

export const ROCKS: readonly { value: string; label: string }[] = [
  { value: 'minecraft:stone', label: 'Stone' },
  { value: 'minecraft:deepslate', label: 'Deepslate: darker and harder' },
  { value: 'minecraft:tuff', label: 'Tuff' },
  { value: 'minecraft:andesite', label: 'Andesite' },
  { value: 'minecraft:blackstone', label: 'Blackstone' },
];

export const LAKES: readonly { value: string; label: string; fluid: string; words: string }[] = [
  { value: 'water', label: 'Water', fluid: 'minecraft:water', words: 'water' },
  { value: 'lava', label: 'Lava', fluid: 'minecraft:lava', words: 'lava' },
  { value: 'none', label: 'No lakes', fluid: 'minecraft:air', words: '' },
];

export const GLOWS: readonly { value: string; label: string; block: string | null }[] = [
  { value: 'glowstone', label: 'Glowstone on the cave roofs', block: 'minecraft:glowstone' },
  { value: 'shroomlight', label: 'Shroomlight on the cave roofs', block: 'minecraft:shroomlight' },
  { value: 'none', label: 'Nothing glows: bring torches', block: null },
];

export const WORLD_CAVES_PARAMETERS: readonly StarterParameter[] = Object.freeze([
  nameParameter('Deep Caverns'),
  {
    id: 'top',
    label: 'Roof or open top?',
    group: 'Caves',
    type: 'choice',
    default: 'roof',
    choices: TOPS.map((entry) => ({ ...entry })),
  },
  {
    id: 'rock',
    label: 'What is the rock?',
    group: 'Caves',
    type: 'choice',
    default: 'minecraft:stone',
    choices: ROCKS.map((entry) => ({ ...entry })),
  },
  {
    id: 'lakes',
    label: 'Lakes at the bottom',
    group: 'Caves',
    type: 'choice',
    default: 'water',
    choices: LAKES.map(({ value, label }) => ({ value, label })),
  },
  {
    id: 'glow',
    label: 'What glows?',
    group: 'Caves',
    type: 'choice',
    default: 'glowstone',
    choices: GLOWS.map(({ value, label }) => ({ value, label })),
  },
]);

/** The lakes fill every cave below this height (the Caves only land of the design). */
const CAVE_LAKE_LEVEL = 20;

/**
 * The Caves only answers as a design: the land kind Caves only (ADR 0139 D3), with a roof (height 0
 * to 127, no daylight) or an open top with land on it (0 to 191), the rock, lakes and what glows,
 * all of it the dripstone caves biome, with a dimension type of its own.
 */
function cavesDesign(values: ParameterValues): FlowDesign {
  const roof = stringValue(values, 'top') !== 'open';
  const rock = pick(ROCKS, stringValue(values, 'rock'), 'minecraft:stone');
  const lakes = pick(LAKES, stringValue(values, 'lakes'), 'water');
  const glow = pick(GLOWS, stringValue(values, 'glow'), 'glowstone');
  const lakeWords =
    lakes.value === 'none'
      ? 'no lakes'
      : `lakes of ${lakes.words} in every cave below height ${CAVE_LAKE_LEVEL}`;
  const rockWords = rock.label.split(':')[0]?.toLowerCase() ?? '';
  return {
    data: {
      display_name: nameForms(stringValue(values, 'world_name')).display,
      land: 'caves',
      caves: {
        roof,
        lakes: lakes.value,
        ...(glow.block === null ? {} : { glow: glow.block }),
      },
      surface: { rock: rock.value },
      biomes: { layout: 'fixed', list: listed(['minecraft:dripstone_caves']) },
    },
    words: `caves in ${rockWords} ${roof ? 'under a roof of rock' : 'open to the sky, with land on top'}, with ${lakeWords}${glow.block === null ? '' : ' and glowing patches on the cave roofs'}, all of it the dripstone caves biome, with a dimension type of its own`,
    more: roof
      ? 'Players start on top of the roof: dig down into the caves, which have no daylight.'
      : 'Players start on the land on top and find the caves below.',
  };
}

export function worldCavesBundle(context: BundleContext): ContentBundle {
  const values = readValues(WORLD_CAVES_PARAMETERS, context);
  return bundleOf(context, stringValue(values, 'world_name'), cavesDesign(values));
}

// ---------------------------------------------------------------------------------------------
// Empty sky with a start island
// ---------------------------------------------------------------------------------------------

export const SKY_BIOMES: readonly { value: string; label: string }[] = [
  { value: 'minecraft:plains', label: 'Plains' },
  { value: 'minecraft:forest', label: 'Forest' },
  { value: 'minecraft:cherry_grove', label: 'Cherry grove' },
  { value: 'minecraft:snowy_plains', label: 'Snowy plains' },
  { value: 'minecraft:desert', label: 'Desert' },
  { value: 'minecraft:mushroom_fields', label: 'Mushroom fields (no monsters)' },
];

/** The words that say where the start island comes from (ADR 0119 D11, ADR 0114). */
export const START_ISLAND_WORDS =
  'This makes the empty world only: the Skyblock flow, under Games, makes the start island, its chest and the things you start with.';

export const WORLD_EMPTY_SKY_PARAMETERS: readonly StarterParameter[] = Object.freeze([
  nameParameter('Sky World'),
  {
    id: 'biome',
    label: 'Which biome?',
    description:
      "The sky's biome decides which animals and monsters appear on what you build, the grass and water colours, and the weather.",
    group: 'Sky',
    type: 'choice',
    default: 'minecraft:plains',
    choices: SKY_BIOMES.map((entry) => ({ ...entry })),
  },
]);

/** The Empty sky answers as a design: the land kind Empty (ADR 0139 D3) of one fixed biome. */
function emptySkyDesign(values: ParameterValues): FlowDesign {
  const biome = pick(SKY_BIOMES, stringValue(values, 'biome'), 'minecraft:plains');
  return {
    data: {
      display_name: nameForms(stringValue(values, 'world_name')).display,
      land: 'empty',
      biomes: { layout: 'fixed', list: listed([biome.value]) },
    },
    words: `an empty sky, all of it the ${biome.label.toLowerCase()} biome`,
    more: `${START_ISLAND_WORDS} Players start in the air and fall: play it in Creative, or build a start island with the Structure Studio.`,
  };
}

export function worldEmptySkyBundle(context: BundleContext): ContentBundle {
  const values = readValues(WORLD_EMPTY_SKY_PARAMETERS, context);
  return bundleOf(context, stringValue(values, 'world_name'), emptySkyDesign(values));
}

// ---------------------------------------------------------------------------------------------
// The flows as designs
// ---------------------------------------------------------------------------------------------

/** Each flow's questions and its answers-to-design mapping. */
const FLOW_DESIGNS: Readonly<
  Record<
    WorldFlowId,
    {
      parameters: readonly StarterParameter[];
      design(values: ParameterValues): FlowDesign;
    }
  >
> = {
  'world-islands': { parameters: WORLD_ISLANDS_PARAMETERS, design: islandsDesign },
  'world-mountains': { parameters: WORLD_MOUNTAINS_PARAMETERS, design: mountainsDesign },
  'world-one-biome': { parameters: WORLD_ONE_BIOME_PARAMETERS, design: oneBiomeDesign },
  'world-caves': { parameters: WORLD_CAVES_PARAMETERS, design: cavesDesign },
  'world-empty-sky': { parameters: WORLD_EMPTY_SKY_PARAMETERS, design: emptySkyDesign },
};

/** The questions of one of the five flows. */
export function worldFlowParameters(flowId: WorldFlowId): readonly StarterParameter[] {
  return FLOW_DESIGNS[flowId].parameters;
}

/**
 * The world design one of the five flows writes for `values` (missing answers take their
 * defaults, as the flow's own bundle does): the data of its `msm:world_design` element.
 *
 * @param flowId - One of {@link WORLD_FLOW_IDS}.
 * @param values - The flow's answers by question id.
 * @returns A fresh copy of the design's data.
 */
export function worldFlowDesign(
  flowId: WorldFlowId,
  values: Readonly<Record<string, Json>> = {},
): JsonObject {
  const flow = FLOW_DESIGNS[flowId];
  return structuredClone(flow.design(readValues(flow.parameters, { values: { ...values } })).data);
}

// ---------------------------------------------------------------------------------------------
// The World designer flow
// ---------------------------------------------------------------------------------------------

/**
 * The World designer's **Blank** preset (ADR 0139 D4): the kind's default data
 * (`WORLD_DESIGN_BLANK` in `@msm/plugin-worldgen`, which a built-in plugin cannot import; the app's
 * `test/world-flows-design.test.ts` keeps the two the same) without its name.
 */
const BLANK_DESIGN: JsonObject = {
  land: 'msm',
  land_and_sea: {
    sea_level: 63,
    continents: { how_much_land: 0, size: -9 },
    coastline: 0.15,
  },
  hills_and_mountains: {
    mountain_top: 200,
    jagged: 0.6,
    lowland_hills: 8,
    rivers: 'few',
  },
  biomes: {
    layout: 'mix',
    list: [
      { biome: 'minecraft:snowy_plains', share: 25 },
      { biome: 'minecraft:forest', share: 25 },
      { biome: 'minecraft:plains', share: 25 },
      { biome: 'minecraft:desert', share: 25 },
    ],
    sea_biomes: true,
    size: -9,
  },
  underground: {
    caves: 0.5,
    aquifers: 'normal',
    ore_veins: true,
    deepslate: 0,
  },
  surface: { rock: 'minecraft:stone' },
  more: { detail: 0.1 },
};

/**
 * The World designer's preset strip (ADR 0139 D4): Blank, the five flows at their default answers
 * and Like Minecraft. `flow` names the flow whose default answers a preset takes.
 */
export const WORLD_DESIGN_PRESETS: readonly {
  value: string;
  label: string;
  /** The preset's name in a sentence. */
  title: string;
  flow?: WorldFlowId;
  words: string;
}[] = [
  {
    value: 'blank',
    title: 'Blank',
    label: 'Blank: continents and seas, four biomes',
    words:
      'continents and seas over MCSuperMods land, few rivers, caves and ore veins, with snowy plains, forest, plains and desert in equal shares',
  },
  {
    value: 'islands',
    title: 'Islands',
    label: 'Islands',
    flow: 'world-islands',
    words: 'the Islands flow at its first answers',
  },
  {
    value: 'mountains',
    title: 'Tall mountains',
    label: 'Tall mountains',
    flow: 'world-mountains',
    words: 'the Tall mountains flow at its first answers',
  },
  {
    value: 'one-biome',
    title: 'One biome everywhere',
    label: 'One biome everywhere',
    flow: 'world-one-biome',
    words: 'the One biome everywhere flow at its first answers',
  },
  {
    value: 'caves',
    title: 'Caves only',
    label: 'Caves only',
    flow: 'world-caves',
    words: 'the Caves only flow at its first answers',
  },
  {
    value: 'empty-sky',
    title: 'Empty sky',
    label: 'Empty sky',
    flow: 'world-empty-sky',
    words: 'the Empty sky flow at its first answers',
  },
  {
    value: 'like-minecraft',
    title: 'Like Minecraft',
    label: "Like Minecraft (its preview needs Minecraft's own files)",
    words: "Minecraft's own land and biomes, to change from there",
  },
];

/**
 * A world design from one of the World designer's presets (ADR 0139 D4), named `worldName`.
 *
 * @param preset - A value of {@link WORLD_DESIGN_PRESETS}; an unknown one gives Blank.
 * @param worldName - The World Type's name (its display name; the element id derives from it).
 * @returns The design's data.
 */
export function worldDesignFromPreset(preset: string, worldName: string): JsonObject {
  const display_name = nameForms(worldName).display;
  const entry = WORLD_DESIGN_PRESETS.find((candidate) => candidate.value === preset);
  if (entry?.flow !== undefined) {
    return worldFlowDesign(entry.flow, { world_name: display_name });
  }
  if (entry?.value === 'like-minecraft') {
    return {
      display_name,
      land: 'minecraft',
      minecraft: { family: 'normal', like_minecraft: true },
      biomes: { layout: 'mix', list: [] },
    };
  }
  return { display_name, ...structuredClone(BLANK_DESIGN) };
}

export const WORLD_DESIGNER_PARAMETERS: readonly StarterParameter[] = Object.freeze([
  nameParameter('My World'),
  {
    id: 'preset',
    label: 'Start from',
    description:
      'Where the design starts. Every control can be changed afterwards in the World designer, with the world map redrawn as you go.',
    group: 'World',
    type: 'choice',
    default: 'blank',
    choices: WORLD_DESIGN_PRESETS.map(({ value, label }) => ({ value, label })),
  },
]);

/** The World designer flow: one world design from a preset, opened in the World designer. */
export function worldDesignerBundle(context: BundleContext): ContentBundle {
  const values = readValues(WORLD_DESIGNER_PARAMETERS, context);
  const preset = pick(WORLD_DESIGN_PRESETS, stringValue(values, 'preset'), 'blank');
  const worldName = stringValue(values, 'world_name');
  const like = preset.value === 'like-minecraft';
  return bundleOf(context, worldName, {
    data: worldDesignFromPreset(preset.value, worldName),
    words: `a world design from the World designer's ${preset.title} preset: ${preset.words}`,
    more: like
      ? "Its land and biomes are Minecraft's own, named by id: the live map draws them once your Minecraft folder is set up and you have pressed Play once."
      : 'Every control of the World designer can change it, the live map redrawn as you drag.',
  });
}
