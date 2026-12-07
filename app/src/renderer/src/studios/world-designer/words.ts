/**
 * The World designer's words (ADR 0139 D4, D15; B926): the plain sentences the screen says, and
 * the search words of every control, button and preset (the findable rule, ADR 0124 D15). The
 * search words are kept here, beside the screen, so the worldgen plugin's search data (B927,
 * `packages/plugins/worldgen/src/search.ts`) and the screen's own "Find a control" box read the
 * same words; a test checks that each control, button and preset has some.
 *
 * Pure: no React, no app state.
 */

/** Search words of each control, by control id (`design-model.ts` `CONTROLS`). */
export const CONTROL_WORDS: Readonly<Record<string, readonly string[]>> = {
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
 * The map's dimension choices (ADR 0139 D18; B1035): **Overworld**, **The Nether** and **The
 * End** above the map's tabs, each with its search words.
 */
export const DIMENSION_WORDS: Readonly<
  Record<'overworld' | 'nether' | 'end', { label: string; words: readonly string[] }>
> = {
  overworld: { label: 'Overworld', words: ['overworld', 'the overworld', 'surface world'] },
  nether: {
    label: 'The Nether',
    words: ['the nether', 'nether map', 'see the nether', 'nether of my world type'],
  },
  end: {
    label: 'The End',
    words: ['the end', 'end map', 'see the end', 'end of my world type'],
  },
};

/** Search words of each button of the screen, by its id. */
export const BUTTON_WORDS: Readonly<Record<string, { label: string; words: readonly string[] }>> = {
  walk_in: { label: 'Walk in it', words: ['walk in it', 'try it', 'explore', 'walk around'] },
  compare: {
    label: 'Compare with vanilla',
    words: ['compare with vanilla', 'vanilla world', 'side by side', 'compare'],
  },
  find_control: {
    label: 'Find a control',
    words: ['find a control', 'search controls', 'filter', 'find a slider'],
  },
  land_kind: {
    label: 'What the land is made of',
    words: ['land kind', 'minecraft land', 'mcsupermods land', 'caves only', 'empty world'],
  },
  add_land: {
    label: 'Add a land kind of my own',
    words: ['add a land kind', 'own biome', 'custom biome', 'new biome'],
  },
  make_own: {
    label: 'Make it a land kind of my own',
    words: ['make it a land kind of my own', 'own ores', 'own structures', 'custom biome'],
  },
  remove_land: { label: 'Remove', words: ['remove land kind', 'delete land kind'] },
  add_biome: { label: 'Add a biome', words: ['add a biome', 'more biomes', 'biome list'] },
  seed: { label: 'Seed', words: ['seed', 'roll a new seed', 'world seed'] },
  // Hand off (ADR 0139 D9; B925).
  see_files: {
    label: 'See the files',
    words: [
      'see the files',
      'show the files',
      'what it writes',
      'noise settings',
      'density functions',
    ],
  },
  make_own_files: {
    label: 'Make them my own files',
    words: [
      'make them my own files',
      'edit by hand',
      'detailed studios',
      'turn into files',
      'hand off',
    ],
  },
  open_designer: {
    label: 'Open the World designer',
    words: ['open the world designer', 'world designer', 'edit the design', 'back to the designer'],
  },
  // The Side cut's switch (B1037; `terrain/controls.tsx` `CarvedCavesSwitch`).
  carved_caves: {
    label: 'Carved caves',
    words: ['carved caves', 'carvers', 'ravines', 'canyons', 'cave carvers on the side cut'],
  },
  // A World Type the flows did not make, at the nearest preset (ADR 0139 D22; B1038): copies of
  // `studios/worldgen/MadeByDesign.tsx` `OPEN_NEAREST_WORDS` and `NearestWorldCard.tsx`
  // `NEAREST_CARD_WORDS` (B1043), held in step by `test/world-designer/entry-search.test.ts`.
  open_nearest: {
    label: 'Open in the World designer (nearest)',
    words: [
      'open in the world designer',
      'nearest preset',
      'my own world type',
      'hand-made world',
      'world type as a design',
    ],
  },
  nearest_open: {
    label: 'Open as a design',
    words: [
      'open as a design',
      'nearest preset',
      'world designer',
      'world type',
      'replace my files',
    ],
  },
  nearest_keep: {
    label: 'Keep my files',
    words: ['keep my files', 'leave my world as it is', 'cancel'],
  },
};

/** Search words of each preset of the strip, by preset id (`presets.ts`). */
export const PRESET_WORDS: Readonly<Record<string, readonly string[]>> = {
  blank: ['blank', 'start from scratch', 'new world design', 'default world'],
  islands: ['islands', 'island world', 'archipelago', 'sea and islands'],
  mountains: ['tall mountains', 'mountain world', 'peaks', 'alps'],
  one_biome: ['one biome everywhere', 'single biome world', 'all one biome'],
  caves_only: ['caves only', 'cave world', 'underground world', 'no sky'],
  empty_sky: ['empty sky', 'skyblock', 'void world', 'empty world', 'sky island'],
  like_minecraft: ['like minecraft', 'vanilla world', 'normal world', 'default minecraft'],
};

/** The plain name of an id: `minecraft:cherry_grove` reads "Cherry grove". */
export function idName(id: string): string {
  const path = id.includes(':') ? id.slice(id.indexOf(':') + 1) : id;
  const last = path.slice(path.lastIndexOf('/') + 1).replaceAll('_', ' ');
  return last.length === 0 ? id : `${last[0]?.toUpperCase() ?? ''}${last.slice(1)}`;
}

/** Why each kind of land hides the controls it does not honour (ADR 0139 D3, L9). */
export const HIDDEN_WHY: Readonly<Record<'minecraft' | 'caves' | 'empty', string>> = {
  minecraft:
    "Minecraft's land is the game's own, so only some controls change it soundly: the land shape, the sea level, fewer caves, the biome size, warmer or colder, wetter or drier and the biome mix. The rest would move the biomes off their land or fill the world, so they are hidden.",
  caves:
    'Caves only has its own controls: the roof, the lakes, what glows, the rock and its one biome.',
  empty: 'Empty is air everywhere: only its one biome can be chosen.',
};

/** What each kind of land is, in a line. */
export const LAND_WORDS: Readonly<Record<'msm' | 'minecraft' | 'caves' | 'empty', string>> = {
  msm: "MCSuperMods land: every control works and the map draws without your Minecraft folder; with it, the bedrock, ore veins and underground water are drawn from Minecraft's own files.",
  minecraft:
    "Minecraft's land, reshaped: the game's own land with a few controls. The map needs Minecraft's own files.",
  caves: 'Caves only: a world of caves under a roof of rock, with lakes and a glow.',
  empty: 'Empty: air everywhere, for a sky island game.',
};

/** What each choice of What the Nether is means, in a line (ADR 0139 D16, D18, L11, L16). */
export const NETHER_WORDS: Readonly<Record<'minecraft' | 'minecraft_biomes' | 'msm', string>> = {
  minecraft:
    "Minecraft's Nether: the game's own Nether, as in every world. Its map needs your Minecraft folder.",
  minecraft_biomes:
    "Minecraft's Nether, my own biomes: the game's own Nether land with your choice of its five biomes. Its map needs your Minecraft folder.",
  msm: 'MCSuperMods Nether: a Nether of its own, from these controls. Its map draws without your Minecraft folder.',
};

/** What each choice of What the End is means, in a line (ADR 0139 D17, D18, L12, L16). */
export const END_WORDS: Readonly<Record<'minecraft' | 'own', string>> = {
  minecraft: "Minecraft's End: the game's own End, as in every world.",
  own: "An End of my own: Minecraft's islands with your outer island land and outer biomes. Its map needs your Minecraft folder.",
};

/** The End's one sentence: what stays Minecraft's whatever is chosen (ADR 0139 L12). */
export const END_MIDDLE_LINE =
  "The middle island, its pillars and crystals, the dragon fight, the exit portal and the gateways stay Minecraft's.";

/** The Nether's biomes keep their own things (ADR 0139 L11). */
export const NETHER_BIOMES_LINE =
  "The Nether's biomes keep their own plants, fortresses and bastions; a world type cannot change them.";

/** The group's one sentence on a version that offers no Nether or End of a design's own. */
export const NO_DIMENSION_LINE: Readonly<Record<'nether' | 'end', string>> = {
  nether:
    "This Minecraft version offers no Nether of a world type's own: the Nether stays Minecraft's.",
  end: "This Minecraft version offers no End of a world type's own: the End stays Minecraft's.",
};

/** The lines the designer adds to the map's notes (ADR 0139 L1, L3, L5). */
export const DESIGNER_NOTES: readonly string[] = [
  'While you drag a control the map draws a coarse picture; the full map follows when you let go.',
  'Vanilla biomes keep their own ores and structures; a land kind of my own changes them in this world type only.',
  'A world type applies to new worlds only: a world made before keeps its land.',
];

/** The notes of the map on the Nether and the End (ADR 0139 D18, L11, L12, L16, L17). */
export const DIMENSION_NOTES = {
  /** On the Nether or the End drawn from Minecraft's own land, while a control is held. */
  drag: "On Minecraft's own Nether or End land the map draws the biomes while you drag and the height when you let go.",
  /** Minecraft's Nether or End, as the game has it. */
  minecraft: {
    nether:
      "The Nether of this world type is Minecraft's own. Its map needs your Minecraft folder.",
    end: "The End of this world type is Minecraft's own. Its map needs your Minecraft folder.",
  },
  /** An End of my own on a version whose biome layout is about right (L17). */
  endOuterAboutRight:
    "On this Minecraft version the outer islands' biomes lie only about 80 % where the map draws them; the land is the same.",
  /** Walk in it on Minecraft's Nether or End: Try it lists only a world type's own. */
  walkOwnOnly: {
    nether:
      "Walk in it is for a Nether of this world type's own; this one is Minecraft's, the same in every world.",
    end: "Walk in it is for an End of this world type's own; this one is Minecraft's, the same in every world.",
  },
} as const;

/** The line on Minecraft's land while dragging (ADR 0139 D14). */
export const MINECRAFT_DRAG_NOTE =
  "On Minecraft's land the map draws the biomes while you drag and the height when you let go.";
