/**
 * The World designer's model (ADR 0139 D3, D4, D15; B926): every control as data (its group, its
 * plain label, its range or steps, the field of `::msm::world_design::WorldDesign` it writes and
 * which kinds of land show it), and the pure edits the screen makes: a control's value read and
 * written, the kind of land changed (with the fields the new land does not honour taken out, so
 * no control is ever left without effect, ADR 0139 D3), the controls each land shows and hides.
 *
 * Part 2 (ADR 0139 D16 to D18; B1035): the groups **The Nether** and **The End**, each of one
 * dimension of the World Type (the map's **Overworld**, **The Nether** and **The End** open their
 * groups), their controls shown by what the Nether or the End is (`when`), the wider ranges of
 * How tall are the mountains and How jagged (D24), and the switches of What the Nether is and
 * What the End is, which start a Nether or an End from the format's starting values and drop the
 * other kind's fields (so no control is left without effect).
 *
 * Pure: no React, no app state. Values are plain JSON; every edit returns new data.
 */

import type { Json } from '@msm/plugin-api';
import {
  WORLD_DESIGN_MSM_NETHER,
  WORLD_DESIGN_OWN_END,
  WORLD_DESIGN_RANGES,
} from '@msm/plugin-worldgen';
import type { DesignDimension } from '../../terrain/hosts';

/** What the land is made of (ADR 0139 D3; the kind's `land`). */
export type DesignLand = 'msm' | 'minecraft' | 'caves' | 'empty';

/** The kinds of land, in the order the screen offers them. */
export const LANDS: readonly DesignLand[] = ['msm', 'minecraft', 'caves', 'empty'];

/** The plain name of each kind of land. */
export const LAND_LABELS: Readonly<Record<DesignLand, string>> = {
  msm: 'MCSuperMods land',
  minecraft: "Minecraft's land, reshaped",
  caves: 'Caves only',
  empty: 'Empty',
};

export type { DesignDimension } from '../../terrain/hosts';

/** The plain name of each dimension of the World Type (the map's choices, ADR 0139 D18). */
export const DIMENSION_LABELS: Readonly<Record<DesignDimension, string>> = {
  overworld: 'Overworld',
  nether: 'The Nether',
  end: 'The End',
};

/** The screen's groups, in order. */
export type GroupId =
  | 'land_and_sea'
  | 'hills'
  | 'biomes'
  | 'underground'
  | 'caves'
  | 'surface'
  | 'height'
  | 'world'
  | 'nether'
  | 'end';

/** A group of the control column: its title, its one-line why and the dimension it shapes. */
export interface DesignerGroup {
  readonly id: GroupId;
  readonly title: string;
  readonly why: string;
  readonly dimension: DesignDimension;
}

/** Each group's title and its one-line why. */
export const GROUPS: readonly DesignerGroup[] = [
  {
    id: 'land_and_sea',
    title: 'Land and sea',
    why: 'Where the land is, and how much sea.',
    dimension: 'overworld',
  },
  {
    id: 'hills',
    title: 'Hills and mountains',
    why: 'How high and rough the land rises.',
    dimension: 'overworld',
  },
  {
    id: 'biomes',
    title: 'Biomes',
    why: 'Which biomes, how big they are and the climate.',
    dimension: 'overworld',
  },
  {
    id: 'underground',
    title: 'Underground',
    why: 'Caves, water and lava, ore veins, deepslate.',
    dimension: 'overworld',
  },
  {
    id: 'caves',
    title: 'The caves',
    why: 'The roof, the lakes and what glows.',
    dimension: 'overworld',
  },
  {
    id: 'surface',
    title: 'Surface',
    why: 'The rock the world is made of.',
    dimension: 'overworld',
  },
  {
    id: 'height',
    title: 'World height',
    why: 'The lowest and the highest block.',
    dimension: 'overworld',
  },
  {
    id: 'world',
    title: 'The world type',
    why: 'The rarer settings of the whole world type.',
    dimension: 'overworld',
  },
  {
    id: 'nether',
    title: 'The Nether',
    why: "What this world type's Nether is: Minecraft's, or one with its own biomes or land.",
    dimension: 'nether',
  },
  {
    id: 'end',
    title: 'The End',
    why: "What this world type's End is: Minecraft's, or an End of its own with other outer islands.",
    dimension: 'end',
  },
];

/** The groups of a dimension, in order. */
export function groupsOf(dimension: DesignDimension): DesignerGroup[] {
  return GROUPS.filter((group) => group.dimension === dimension);
}

type JsonObject = { [key: string]: Json };

const isObject = (value: unknown): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** One choice of a steps control; `null` writes nothing (the field is left out). */
export interface StepOption {
  readonly value: Json | null;
  readonly label: string;
}

interface ControlBase {
  /** Unique id; the search words are `words.ts` `CONTROL_WORDS[id]`. */
  readonly id: string;
  readonly group: GroupId;
  /** The plain label. */
  readonly label: string;
  /** True for a control shown only in its group's More options. */
  readonly more: boolean;
  /** The kinds of land that show it. */
  readonly lands: readonly DesignLand[];
  /** The field it writes, as a path in the design's data. */
  readonly path: readonly string[];
  /** **Where it goes**: the file and field it changes, `<id>` standing for the design's path. */
  readonly where: string;
  /**
   * Shown only while the value at `path` is one of `is` (absent reads `minecraft`): the Nether's
   * and the End's controls by what the Nether or the End is.
   */
  readonly when?: { readonly path: readonly string[]; readonly is: readonly string[] };
  /**
   * The step above a value (How jagged: 0.05 up to 3, then 0.1, ADR 0139 D24); the slider's own
   * `step` below it.
   */
  readonly coarseAbove?: { readonly from: number; readonly step: number };
}

/** A slider (with its number beside it). */
export interface SliderControl extends ControlBase {
  readonly type: 'slider';
  readonly min: number;
  readonly max: number;
  readonly step: number;
  /** The words at each end. */
  readonly low: string;
  readonly high: string;
  /** Its unit after the number, if any. */
  readonly unit?: string;
  /** Another range on some kinds of land (warmer on Minecraft's land). */
  readonly rangeFor?: Partial<Record<DesignLand, { min: number; max: number }>>;
  /** For a slider whose field may be left out: the switch's words and the value it starts at. */
  readonly optional?: { readonly off: string; readonly start: number };
}

/** A row of named steps. */
export interface StepsControl extends ControlBase {
  readonly type: 'steps';
  readonly options: readonly StepOption[];
}

/** An on or off switch. */
export interface SwitchControl extends ControlBase {
  readonly type: 'switch';
}

/** A number box (More options). */
export interface NumberControl extends ControlBase {
  readonly type: 'number';
  readonly min: number;
  readonly max: number;
  readonly integer: boolean;
}

/** A block picked from a short list (any id in More options). */
export interface BlockControl extends ControlBase {
  readonly type: 'block';
  readonly options: readonly StepOption[];
}

/** A control with its own editor: the biome mix, one biome, land kinds, the noises. */
export interface EditorControl extends ControlBase {
  readonly type: 'biome_mix' | 'biome_one' | 'lands' | 'noises';
}

/**
 * The biomes of the Nether or of the End's outer islands (ADR 0139 D16, D17): a mix with shares
 * or one biome everywhere, from the target's own list (`facts`); with `optional`, left out means
 * where Minecraft lays them.
 */
export interface DimensionBiomesControl extends ControlBase {
  readonly type: 'dimension_biomes';
  /** Which of the target's lists the biomes come from. */
  readonly facts: 'nether' | 'end';
  /** The words of the choice that leaves the field out (the End's outer biomes). */
  readonly optional?: string;
}

/** One control of the designer. */
export type DesignerControl =
  | SliderControl
  | StepsControl
  | SwitchControl
  | NumberControl
  | BlockControl
  | EditorControl
  | DimensionBiomesControl;

const MSM: readonly DesignLand[] = ['msm'];
const MSM_MC: readonly DesignLand[] = ['msm', 'minecraft'];
/** Every kind of land: the Nether and the End are the same whatever the overworld is. */
const EVERY_LAND: readonly DesignLand[] = ['msm', 'minecraft', 'caves', 'empty'];

/** The Nether's and the End's controls show by `kind` (absent reads `minecraft`). */
const NETHER_MSM = { path: ['nether', 'kind'], is: ['msm'] } as const;
const NETHER_OWN_BIOMES = { path: ['nether', 'kind'], is: ['minecraft_biomes', 'msm'] } as const;
const END_OWN = { path: ['end', 'kind'], is: ['own'] } as const;

/** The rocks offered for MCSuperMods Nether (ADR 0139 D16 as amended: netherrack first). */
export const NETHER_ROCKS: readonly StepOption[] = [
  { value: 'minecraft:netherrack', label: 'Netherrack' },
  { value: 'minecraft:blackstone', label: 'Blackstone' },
  { value: 'minecraft:basalt', label: 'Basalt' },
];

/** The rocks offered for the surface (the caves flow's own list). */
export const ROCKS: readonly StepOption[] = [
  { value: 'minecraft:stone', label: 'Stone' },
  { value: 'minecraft:deepslate', label: 'Deepslate' },
  { value: 'minecraft:tuff', label: 'Tuff' },
  { value: 'minecraft:andesite', label: 'Andesite' },
  { value: 'minecraft:blackstone', label: 'Blackstone' },
];

/** The noises a design may shape in More options, by group (ADR 0139 D4). */
export const NOISES_BY_GROUP: Readonly<Partial<Record<GroupId, readonly string[]>>> = {
  land_and_sea: ['land', 'coast'],
  hills: ['mountains', 'ridges', 'hills', 'detail', 'river'],
  biomes: ['temperature', 'humidity'],
  underground: ['caverns', 'tunnels'],
};

/**
 * Every control (ADR 0139 D4 as amended by B920; the paths are B922's format). The ranges are
 * the measured ones (B920 S1) unless the format's notes say otherwise.
 */
export const CONTROLS: readonly DesignerControl[] = [
  // --- Land and sea ---
  {
    id: 'family',
    type: 'steps',
    group: 'land_and_sea',
    label: 'Land shape',
    more: false,
    lands: ['minecraft'],
    path: ['minecraft', 'family'],
    where: "noise_settings/<id>/terrain: the noise router's inputs from the overworld's family",
    options: [
      { value: 'normal', label: "Minecraft's own" },
      { value: 'large_biomes', label: 'Large biomes' },
      { value: 'amplified', label: 'Amplified' },
    ],
  },
  {
    id: 'continents_on',
    type: 'switch',
    group: 'land_and_sea',
    label: 'Seas and continents',
    more: false,
    lands: MSM,
    path: ['land_and_sea', 'continents'],
    where: 'density_function/<id>/continents: the land noise (off: one land everywhere)',
  },
  {
    id: 'how_much_land',
    type: 'slider',
    group: 'land_and_sea',
    label: 'How much land',
    more: false,
    lands: MSM,
    path: ['land_and_sea', 'continents', 'how_much_land'],
    where: "density_function/<id>/land: the land noise's value at the shore",
    min: -0.35,
    max: 0.35,
    step: 0.01,
    low: 'Mostly sea',
    high: 'Mostly land',
  },
  {
    id: 'continent_size',
    type: 'steps',
    group: 'land_and_sea',
    label: 'How big are the continents',
    more: false,
    lands: MSM,
    path: ['land_and_sea', 'continents', 'size'],
    where: 'noise/<id>/noise/land: base_octave (each step down doubles their size)',
    options: [
      { value: -7, label: 'Small' },
      { value: -8, label: 'Medium' },
      { value: -9, label: 'Large' },
      { value: -10, label: 'Very large' },
      { value: -11, label: 'Huge' },
    ],
  },
  {
    id: 'coastline',
    type: 'slider',
    group: 'land_and_sea',
    label: 'Coastline',
    more: false,
    lands: MSM,
    path: ['land_and_sea', 'coastline'],
    where: 'density_function/<id>/continents: the weight of a shore noise',
    min: 0,
    max: 0.4,
    step: 0.01,
    low: 'Smooth',
    high: 'Ragged',
  },
  {
    id: 'sea_level',
    type: 'slider',
    group: 'land_and_sea',
    label: 'Sea level',
    more: false,
    lands: MSM_MC,
    path: ['land_and_sea', 'sea_level'],
    where: 'noise_settings/<id>/terrain: sea_level (the land moves with it)',
    min: 40,
    max: 90,
    step: 1,
    low: 'Low',
    high: 'High',
  },
  {
    id: 'base',
    type: 'number',
    group: 'land_and_sea',
    label: "The land's base height",
    more: true,
    lands: MSM,
    path: ['more', 'base'],
    where: 'density_function/<id>/land: the slope sits here before How much land moves it',
    min: -2032,
    max: 2031,
    integer: false,
  },
  {
    id: 'scale',
    type: 'number',
    group: 'land_and_sea',
    label: 'Blocks per unit of the slope',
    more: true,
    lands: MSM,
    path: ['more', 'scale'],
    where: 'density_function/<id>/land: the slope (higher is gentler)',
    min: 1,
    max: 512,
    integer: false,
  },
  {
    id: 'continents_rise',
    type: 'number',
    group: 'land_and_sea',
    label: 'How far the land rises inland',
    more: true,
    lands: MSM,
    path: ['more', 'continents_rise'],
    where: 'density_function/<id>/land: blocks for each unit of the land noise',
    min: 0,
    max: 512,
    integer: false,
  },
  // --- Hills and mountains ---
  {
    id: 'mountain_top',
    type: 'slider',
    group: 'hills',
    label: 'How tall are the mountains',
    more: false,
    lands: MSM,
    path: ['hills_and_mountains', 'mountain_top'],
    where: "density_function/<id>/land: the peaks term's weight from the top asked",
    min: WORLD_DESIGN_RANGES.mountainTop.min,
    max: WORLD_DESIGN_RANGES.mountainTop.max,
    step: 5,
    low: 'Hills',
    high: 'Very tall',
    unit: 'blocks',
    optional: { off: 'No mountains', start: 200 },
  },
  {
    id: 'jagged',
    type: 'slider',
    group: 'hills',
    label: 'How jagged',
    more: false,
    lands: MSM,
    path: ['hills_and_mountains', 'jagged'],
    where: 'density_function/<id>/land: the weight of the ridges on the peaks',
    min: WORLD_DESIGN_RANGES.jagged.min,
    max: WORLD_DESIGN_RANGES.jagged.max,
    step: 0.05,
    coarseAbove: { from: 3, step: 0.1 },
    low: 'Smooth',
    high: 'Jagged',
  },
  {
    id: 'lowland_hills',
    type: 'slider',
    group: 'hills',
    label: 'How flat are the lowlands',
    more: false,
    lands: MSM,
    path: ['hills_and_mountains', 'lowland_hills'],
    where: 'density_function/<id>/land: the hills noise, in blocks high',
    min: 0,
    max: 40,
    step: 1,
    low: 'Flat',
    high: 'Hilly',
    unit: 'blocks',
  },
  {
    id: 'rivers',
    type: 'steps',
    group: 'hills',
    label: 'Rivers',
    more: false,
    lands: MSM,
    path: ['hills_and_mountains', 'rivers'],
    where: 'density_function/<id>/land: a channel over the river noise; the river biome',
    options: [
      { value: 'none', label: 'None' },
      { value: 'few', label: 'A few' },
      { value: 'many', label: 'Many' },
    ],
  },
  {
    id: 'detail',
    type: 'number',
    group: 'hills',
    label: 'Cliffs and overhangs (3D detail)',
    more: true,
    lands: MSM,
    path: ['more', 'detail'],
    where: 'density_function/<id>/final_density: the weight of the detail noise',
    min: 0,
    max: 2,
    integer: false,
  },
  {
    id: 'valley_depth',
    type: 'number',
    group: 'hills',
    label: 'Valley depth between mountains',
    more: true,
    lands: MSM,
    path: ['more', 'valley_depth'],
    where: 'density_function/<id>/land: blocks the valleys sink below the base',
    min: 0,
    max: 512,
    integer: false,
  },
  {
    id: 'river_width',
    type: 'number',
    group: 'hills',
    label: 'River width',
    more: true,
    lands: MSM,
    path: ['more', 'river_width'],
    where: 'density_function/<id>/land: the channel half-width behind Rivers',
    min: 0,
    max: 0.5,
    integer: false,
  },
  {
    id: 'snow_line',
    type: 'number',
    group: 'hills',
    label: 'Snow line',
    more: true,
    lands: MSM,
    path: ['more', 'snow_line'],
    where: 'noise_settings/<id>/terrain: the surface rule puts snow above this height',
    min: -2032,
    max: 2031,
    integer: true,
  },
  // --- Biomes ---
  {
    id: 'biome_mix',
    type: 'biome_mix',
    group: 'biomes',
    label: 'Which biomes and how much of each',
    more: false,
    lands: MSM_MC,
    path: ['biomes', 'list'],
    where: 'world_preset/<id>: the multi_noise points of each biome',
  },
  {
    id: 'biome_one',
    type: 'biome_one',
    group: 'biomes',
    label: 'The biome',
    more: false,
    lands: ['caves', 'empty'],
    path: ['biomes', 'list'],
    where: 'world_preset/<id>: one biome everywhere (a fixed biome source)',
  },
  {
    id: 'biome_size',
    type: 'steps',
    group: 'biomes',
    label: 'How big are the biomes',
    more: false,
    lands: MSM,
    path: ['biomes', 'size'],
    where: 'noise/<id>/noise/temperature and humidity: base_octave',
    options: [
      { value: -7, label: 'Small' },
      { value: -8, label: 'Medium' },
      { value: -9, label: 'Large' },
      { value: -10, label: 'Very large' },
      { value: -11, label: 'Huge' },
    ],
  },
  {
    id: 'mc_biome_size',
    type: 'steps',
    group: 'biomes',
    label: 'How big are the biomes',
    more: false,
    lands: ['minecraft'],
    path: ['minecraft', 'biome_scale'],
    where: "noise_settings/<id>/terrain: the router's climate over vanilla's noise, xz_scale",
    options: [
      { value: 0.5, label: 'Smaller' },
      { value: null, label: "Minecraft's own" },
      { value: 0.25, label: 'Bigger' },
      { value: 0.125, label: 'Much bigger' },
    ],
  },
  {
    id: 'warmer',
    type: 'slider',
    group: 'biomes',
    label: 'Warmer or colder',
    more: false,
    lands: MSM_MC,
    path: ['biomes', 'warmer'],
    where: 'density_function/<id>/temperature: added to the temperature',
    min: -0.4,
    max: 0.4,
    step: 0.01,
    low: 'Colder',
    high: 'Warmer',
    rangeFor: { minecraft: { min: -0.3, max: 0.3 } },
  },
  {
    id: 'wetter',
    type: 'slider',
    group: 'biomes',
    label: 'Wetter or drier',
    more: false,
    lands: MSM_MC,
    path: ['biomes', 'wetter'],
    where: 'density_function/<id>/vegetation: added to the humidity',
    min: -0.4,
    max: 0.4,
    step: 0.01,
    low: 'Drier',
    high: 'Wetter',
    rangeFor: { minecraft: { min: -0.3, max: 0.3 } },
  },
  {
    id: 'lands',
    type: 'lands',
    group: 'biomes',
    label: 'Land kinds of my own',
    more: false,
    lands: MSM_MC,
    path: ['lands'],
    where: 'worldgen/biome/<id>/<land>: each land kind as a biome; its ores and structures',
  },
  {
    id: 'sea_biomes',
    type: 'switch',
    group: 'biomes',
    label: 'Deep ocean, ocean and beach by the sea',
    more: true,
    lands: MSM,
    path: ['biomes', 'sea_biomes'],
    where: 'world_preset/<id>: the sea biomes by continentalness',
  },
  // --- Underground ---
  {
    id: 'caves',
    type: 'slider',
    group: 'underground',
    label: 'How many caves',
    more: false,
    lands: MSM,
    path: ['underground', 'caves'],
    where: 'density_function/<id>/final_density: the cave terms and their threshold',
    min: 0,
    max: 1,
    step: 0.05,
    low: 'None',
    high: 'Many',
  },
  {
    id: 'fewer_caves',
    type: 'slider',
    group: 'underground',
    label: 'Fewer caves',
    more: false,
    lands: ['minecraft'],
    path: ['minecraft', 'fewer_caves'],
    where: "noise_settings/<id>/terrain: a floor under vanilla's density below its surface",
    min: 0,
    max: 0.2,
    step: 0.01,
    low: "Minecraft's caves",
    high: 'Nearly none',
  },
  {
    id: 'aquifers',
    type: 'steps',
    group: 'underground',
    label: 'Underground water and lava',
    more: false,
    lands: MSM,
    path: ['underground', 'aquifers'],
    where: 'noise_settings/<id>/terrain: aquifers',
    options: [
      { value: 'none', label: 'None: caves below the sea fill with water' },
      { value: 'normal', label: 'Normal' },
      { value: 'wet', label: 'Wet' },
    ],
  },
  {
    id: 'ore_veins',
    type: 'switch',
    group: 'underground',
    label: 'Big ore veins',
    more: false,
    lands: MSM,
    path: ['underground', 'ore_veins'],
    where: "noise_settings/<id>/terrain: the surface rule names vanilla's two vein rules",
  },
  {
    id: 'deepslate',
    type: 'slider',
    group: 'underground',
    label: 'How deep the deepslate starts',
    more: false,
    lands: MSM,
    path: ['underground', 'deepslate'],
    where: 'noise_settings/<id>/terrain: a vertical gradient in the surface rule',
    min: -40,
    max: 40,
    step: 1,
    low: 'Deep',
    high: 'Shallow',
    unit: 'y',
    optional: { off: 'No deepslate', start: 0 },
  },
  {
    id: 'cave_scale',
    type: 'number',
    group: 'underground',
    label: 'Cave scale (-5 small to -7 big)',
    more: true,
    lands: MSM,
    path: ['more', 'cave_scale'],
    where: 'noise/<id>/noise/caverns and tunnels: base_octave (shape and spacing, not amount)',
    min: -12,
    max: 0,
    integer: true,
  },
  // --- Caves only ---
  {
    id: 'caves_roof',
    type: 'switch',
    group: 'caves',
    label: 'A roof of rock over everything',
    more: false,
    lands: ['caves'],
    path: ['caves', 'roof'],
    where: 'dimension_type/<id>_type: has_ceiling; noise_settings/<id>/terrain: the roof',
  },
  {
    id: 'caves_lakes',
    type: 'steps',
    group: 'caves',
    label: 'Lakes at the bottom',
    more: false,
    lands: ['caves'],
    path: ['caves', 'lakes'],
    where: 'noise_settings/<id>/terrain: default_fluid below the lake level',
    options: [
      { value: 'water', label: 'Water' },
      { value: 'lava', label: 'Lava' },
      { value: 'none', label: 'No lakes' },
    ],
  },
  {
    id: 'caves_glow',
    type: 'steps',
    group: 'caves',
    label: 'What glows',
    more: false,
    lands: ['caves'],
    path: ['caves', 'glow'],
    where: 'noise_settings/<id>/terrain: the surface rule on the cave roofs',
    options: [
      { value: 'minecraft:glowstone', label: 'Glowstone' },
      { value: 'minecraft:shroomlight', label: 'Shroomlight' },
      { value: null, label: 'Nothing' },
    ],
  },
  // --- Surface ---
  {
    id: 'rock',
    type: 'block',
    group: 'surface',
    label: 'The rock',
    more: false,
    lands: ['msm', 'caves'],
    path: ['surface', 'rock'],
    where: 'noise_settings/<id>/terrain: default_block, or the surface rule where it has none',
    options: ROCKS,
  },
  // --- World height ---
  {
    id: 'min_y',
    type: 'slider',
    group: 'height',
    label: 'Lowest block',
    more: false,
    lands: MSM,
    path: ['height', 'min_y'],
    where: 'dimension_type/<id>_type: min_y (an own dimension type)',
    min: -256,
    max: 0,
    step: 16,
    low: 'Deeper',
    high: 'Shallower',
    unit: 'y',
  },
  {
    id: 'top_y',
    type: 'slider',
    group: 'height',
    label: 'Highest block',
    more: false,
    lands: MSM,
    path: ['height', 'height'],
    where: 'dimension_type/<id>_type: height (an own dimension type)',
    min: 127,
    max: 511,
    step: 16,
    low: 'Lower',
    high: 'Higher',
    unit: 'y',
  },
  // --- More options of the whole world type ---
  {
    id: 'noises',
    type: 'noises',
    group: 'world',
    label: "The noises' octaves and amplitudes",
    more: true,
    lands: MSM,
    path: ['more', 'noises'],
    where: 'noise/<id>/noise/<name>: base_octave and amplitudes (the ids stay the same)',
  },
  {
    id: 'legacy_random_source',
    type: 'switch',
    group: 'world',
    label: "The game's legacy random source",
    more: true,
    lands: ['msm', 'minecraft', 'caves', 'empty'],
    path: ['more', 'legacy_random_source'],
    where: 'noise_settings/<id>/terrain: legacy_random_source',
  },
  {
    id: 'preview_seed',
    type: 'number',
    group: 'world',
    label: 'The seed the map starts with',
    more: true,
    lands: ['msm', 'minecraft', 'caves', 'empty'],
    path: ['more', 'preview_seed'],
    where: 'Only the live map reads it; the game picks its own seed',
    min: Number.MIN_SAFE_INTEGER,
    max: Number.MAX_SAFE_INTEGER,
    integer: true,
  },
  // --- The Nether (ADR 0139 D16 as amended; B1030 S15) ---
  {
    id: 'nether_kind',
    type: 'steps',
    group: 'nether',
    label: 'What the Nether is',
    more: false,
    lands: EVERY_LAND,
    path: ['nether', 'kind'],
    where:
      "world_preset/<id>: the_nether's generator (Minecraft's by id, or noise_settings/<id>/nether/terrain)",
    options: [
      { value: null, label: "Minecraft's Nether" },
      { value: 'minecraft_biomes', label: "Minecraft's Nether, my own biomes" },
      { value: 'msm', label: 'MCSuperMods Nether' },
    ],
  },
  {
    id: 'nether_open',
    type: 'slider',
    group: 'nether',
    label: 'How open',
    more: false,
    lands: EVERY_LAND,
    when: NETHER_MSM,
    path: ['nether', 'open'],
    where: 'density_function/<id>/nether/final_density: an offset on the cavern noise',
    min: WORLD_DESIGN_RANGES.netherOpen.min,
    max: WORLD_DESIGN_RANGES.netherOpen.max,
    step: 0.01,
    low: 'More rock',
    high: 'More open',
  },
  {
    id: 'nether_lava_sea',
    type: 'slider',
    group: 'nether',
    label: 'The lava sea',
    more: false,
    lands: EVERY_LAND,
    when: NETHER_MSM,
    path: ['nether', 'lava_sea'],
    where: 'noise_settings/<id>/nether/terrain: sea_level (the lava sea)',
    min: WORLD_DESIGN_RANGES.netherLavaSea.min,
    max: WORLD_DESIGN_RANGES.netherLavaSea.max,
    step: 1,
    low: 'Low',
    high: 'High',
    unit: 'y',
  },
  {
    id: 'nether_roof',
    type: 'slider',
    group: 'nether',
    label: 'The roof',
    more: false,
    lands: EVERY_LAND,
    when: NETHER_MSM,
    path: ['nether', 'roof'],
    where:
      'noise_settings/<id>/nether/terrain: noise height; above 256 also dimension_type/<id>/nether/type',
    min: WORLD_DESIGN_RANGES.netherRoof.min,
    max: WORLD_DESIGN_RANGES.netherRoof.max,
    step: 16,
    low: 'Low',
    high: 'High',
    unit: 'y',
  },
  {
    id: 'nether_rock',
    type: 'block',
    group: 'nether',
    label: 'The rock',
    more: false,
    lands: EVERY_LAND,
    when: NETHER_MSM,
    path: ['nether', 'rock'],
    where: 'noise_settings/<id>/nether/terrain: default_block and the surface rule',
    options: NETHER_ROCKS,
  },
  {
    id: 'nether_biome_size',
    type: 'steps',
    group: 'nether',
    label: 'How big are the biomes',
    more: false,
    lands: EVERY_LAND,
    when: NETHER_MSM,
    path: ['nether', 'biome_size'],
    where: 'noise/<id>/nether/noise/temperature and humidity: firstOctave',
    options: [
      { value: -7, label: 'Small' },
      { value: -8, label: 'Medium' },
      { value: -9, label: 'Large' },
      { value: -10, label: 'Very large' },
      { value: -11, label: 'Huge' },
    ],
  },
  {
    id: 'nether_biomes',
    type: 'dimension_biomes',
    facts: 'nether',
    group: 'nether',
    label: 'Which Nether biomes and how much of each',
    more: false,
    lands: EVERY_LAND,
    when: NETHER_OWN_BIOMES,
    path: ['nether', 'biomes'],
    where: "world_preset/<id>: the_nether's biome source (multi_noise points, or one biome)",
  },
  // --- The End (ADR 0139 D17 as amended; B1030 S18 to S20) ---
  {
    id: 'end_kind',
    type: 'steps',
    group: 'end',
    label: 'What the End is',
    more: false,
    lands: EVERY_LAND,
    path: ['end', 'kind'],
    where:
      "world_preset/<id>: the_end's generator (Minecraft's by id, or noise_settings/<id>/end/terrain)",
    options: [
      { value: null, label: "Minecraft's End" },
      { value: 'own', label: 'An End of my own' },
    ],
  },
  {
    id: 'end_outer_islands',
    type: 'slider',
    group: 'end',
    label: 'How much outer island land',
    more: false,
    lands: EVERY_LAND,
    when: END_OWN,
    path: ['end', 'outer_islands'],
    where:
      'noise_settings/<id>/end/terrain: a term on the outer islands, none near the middle island',
    min: WORLD_DESIGN_RANGES.endOuterIslands.min,
    max: WORLD_DESIGN_RANGES.endOuterIslands.max,
    step: 0.01,
    low: 'Less land',
    high: 'More land',
  },
  {
    id: 'end_outer_biomes',
    type: 'dimension_biomes',
    facts: 'end',
    optional: "Where Minecraft's End lays them",
    group: 'end',
    label: 'The outer biomes',
    more: false,
    lands: EVERY_LAND,
    when: END_OWN,
    path: ['end', 'outer_biomes'],
    where: "world_preset/<id>: the_end's biome source outside the middle island",
  },
];

/** The control with `id`. */
export function controlById(id: string): DesignerControl {
  const control = CONTROLS.find((entry) => entry.id === id);
  if (control === undefined) throw new Error(`No World designer control ${id}.`);
  return control;
}

/** The overworld's height, used when a design has none of its own. */
export const OVERWORLD_HEIGHT = { min_y: -64, height: 384 } as const;

/** The values a new parent object starts with, so the format's required fields are there. */
const PARENT_DEFAULTS: Readonly<Record<string, JsonObject>> = {
  land_and_sea: { sea_level: 63 },
  'land_and_sea/continents': { how_much_land: 0, size: -9 },
  height: { ...OVERWORLD_HEIGHT },
  minecraft: { family: 'normal' },
  caves: { roof: true, lakes: 'water' },
  surface: { rock: 'minecraft:stone' },
  nether: { kind: 'msm' },
  'nether/biomes': { layout: 'mix', list: [] },
  end: { kind: 'own' },
  'end/outer_biomes': { layout: 'mix', list: [] },
};

/** Parents that may be left out when nothing is in them. */
const PRUNABLE = new Set(['hills_and_mountains', 'underground', 'more', 'more/noises']);

/** The value at `path`, or `undefined`. */
export function valueAt(data: unknown, path: readonly string[]): Json | undefined {
  let at: unknown = data;
  for (const key of path) {
    if (!isObject(at)) return undefined;
    at = at[key];
  }
  return at as Json | undefined;
}

/**
 * `data` with `value` at `path` (left out when `undefined`); missing parents are made with the
 * format's required fields, and the optional parents left empty are taken out.
 */
export function withValueAt(data: Json, path: readonly string[], value: Json | undefined): Json {
  const root: JsonObject = isObject(data) ? structuredClone(data) : {};
  const parents: JsonObject[] = [root];
  let at = root;
  for (let i = 0; i < path.length - 1; i += 1) {
    const key = path[i] as string;
    let next = at[key];
    if (!isObject(next)) {
      if (value === undefined) return root;
      next = structuredClone(PARENT_DEFAULTS[path.slice(0, i + 1).join('/')] ?? {});
      at[key] = next;
    }
    at = next;
    parents.push(at);
  }
  const last = path[path.length - 1] as string;
  if (value === undefined) delete at[last];
  else at[last] = value;
  for (let i = path.length - 1; i > 0; i -= 1) {
    const parentPath = path.slice(0, i).join('/');
    const object = parents[i] as JsonObject;
    if (PRUNABLE.has(parentPath) && Object.keys(object).length === 0) {
      delete (parents[i - 1] as JsonObject)[path[i - 1] as string];
    }
  }
  return root;
}

/** The kind of land of a design (MCSuperMods land when it is not one of the four). */
export function landOf(data: unknown): DesignLand {
  const land = isObject(data) ? data.land : undefined;
  return LANDS.includes(land as DesignLand) ? (land as DesignLand) : 'msm';
}

/** Whether a control applies to a kind of land. */
export function shows(control: DesignerControl, land: DesignLand): boolean {
  return control.lands.includes(land);
}

/**
 * Whether a control shows on a design: on its kind of land, and for the Nether's and the End's
 * controls while the Nether or the End is of the kind they shape.
 */
export function showsOn(control: DesignerControl, land: DesignLand, data: unknown): boolean {
  if (!shows(control, land)) return false;
  if (control.when === undefined) return true;
  const kind = valueAt(data, control.when.path);
  return control.when.is.includes(typeof kind === 'string' ? kind : 'minecraft');
}

/** The dimension a control shapes (its group's). */
export function dimensionOf(control: DesignerControl): DesignDimension {
  return GROUPS.find((group) => group.id === control.group)?.dimension ?? 'overworld';
}

/** What the Nether of a design is (`minecraft` when absent). */
export function netherKind(data: unknown): 'minecraft' | 'minecraft_biomes' | 'msm' {
  const kind = valueAt(data, ['nether', 'kind']);
  return kind === 'minecraft_biomes' || kind === 'msm' ? kind : 'minecraft';
}

/** What the End of a design is (`minecraft` when absent). */
export function endKind(data: unknown): 'minecraft' | 'own' {
  return valueAt(data, ['end', 'kind']) === 'own' ? 'own' : 'minecraft';
}

/** The controls a kind of land shows: the plain ones, or with `more` those of More options. */
export function controlsFor(land: DesignLand, options: { more?: boolean } = {}): DesignerControl[] {
  return CONTROLS.filter(
    (control) => shows(control, land) && control.more === (options.more === true),
  );
}

/**
 * The plain controls of MCSuperMods land that `land` hides, by label once each (ADR 0139 L9: the
 * screen says why; `words.ts` `HIDDEN_WHY`). Only the overworld's: the Nether and the End are the
 * same on every land.
 */
export function hiddenFor(land: DesignLand): string[] {
  if (land === 'msm') return [];
  const ofOverworld = (control: DesignerControl): boolean => dimensionOf(control) === 'overworld';
  const shown = new Set(
    controlsFor(land)
      .filter(ofOverworld)
      .map((control) => control.label),
  );
  const out: string[] = [];
  for (const control of controlsFor('msm').filter(ofOverworld)) {
    if (shown.has(control.label) || out.includes(control.label)) continue;
    out.push(control.label);
  }
  return out;
}

/** The range of a slider on a kind of land. */
export function rangeOf(control: SliderControl, land: DesignLand): { min: number; max: number } {
  return control.rangeFor?.[land] ?? { min: control.min, max: control.max };
}

/**
 * Rounds a slider's value to its step (and to 6 decimals, so 0.1 + 0.2 reads 0.3); above
 * `coarseAbove.from` to that coarser step.
 */
export function snap(control: SliderControl, value: number, land: DesignLand): number {
  const { min, max } = rangeOf(control, land);
  const coarse = control.coarseAbove;
  const stepped =
    coarse !== undefined && value > coarse.from
      ? Math.round((value - coarse.from) / coarse.step) * coarse.step + coarse.from
      : Math.round((value - min) / control.step) * control.step + min;
  return Math.round(Math.min(max, Math.max(min, stepped)) * 1e6) / 1e6;
}

/** The biomes block a Nether of its own starts with (the format's starting mix). */
function startingNetherBiomes(): Json {
  return structuredClone(WORLD_DESIGN_MSM_NETHER.biomes) as unknown as Json;
}

/**
 * `data` with What the Nether is set to `kind` (`undefined`: Minecraft's, the field left out, so
 * the design lowers to the bytes it had before part 2). MCSuperMods Nether starts from
 * `WORLD_DESIGN_MSM_NETHER`; Minecraft's Nether with my own biomes from its biomes. The biomes
 * already chosen are kept; every field the new kind does not read is dropped.
 */
export function withNetherKind(data: Json, kind: Json | undefined): Json {
  if (kind !== 'msm' && kind !== 'minecraft_biomes')
    return withValueAt(data, ['nether'], undefined);
  if (netherKind(data) === kind) return data;
  const biomes = valueAt(data, ['nether', 'biomes']) ?? startingNetherBiomes();
  const next: JsonObject =
    kind === 'msm'
      ? (structuredClone(WORLD_DESIGN_MSM_NETHER) as unknown as JsonObject)
      : { kind: 'minecraft_biomes' };
  next.biomes = structuredClone(biomes);
  return withValueAt(data, ['nether'], next);
}

/**
 * `data` with What the End is set to `kind` (`undefined`: Minecraft's, the field left out); An
 * End of my own starts from `WORLD_DESIGN_OWN_END`.
 */
export function withEndKind(data: Json, kind: Json | undefined): Json {
  if (kind !== 'own') return withValueAt(data, ['end'], undefined);
  if (endKind(data) === 'own') return data;
  return withValueAt(data, ['end'], structuredClone(WORLD_DESIGN_OWN_END) as unknown as Json);
}

/** A control's value: the field it writes (the highest block for `top_y`). */
export function readControl(data: unknown, control: DesignerControl): Json | undefined {
  if (control.id === 'continents_on') return valueAt(data, control.path) !== undefined;
  // Minecraft's Nether or End written out reads as left out (the first step).
  if (control.id === 'nether_kind') {
    const kind = netherKind(data);
    return kind === 'minecraft' ? undefined : kind;
  }
  if (control.id === 'end_kind') return endKind(data) === 'own' ? 'own' : undefined;
  if (control.id === 'top_y') {
    const min = valueAt(data, ['height', 'min_y']);
    const height = valueAt(data, ['height', 'height']);
    if (typeof min !== 'number' || typeof height !== 'number') return undefined;
    return min + height - 1;
  }
  return valueAt(data, control.path);
}

/**
 * `data` with a control set to `value` (`undefined` leaves the field out). The switch of the seas
 * and continents makes or removes the continents; the highest block writes the height from the
 * lowest; the lowest keeps the highest where it was.
 */
export function writeControl(data: Json, control: DesignerControl, value: Json | undefined): Json {
  if (control.id === 'nether_kind') return withNetherKind(data, value);
  if (control.id === 'end_kind') return withEndKind(data, value);
  if (control.id === 'continents_on') {
    if (value === true) {
      if (valueAt(data, control.path) !== undefined) return data;
      return withValueAt(data, control.path, { how_much_land: 0, size: -9 });
    }
    return withValueAt(
      withValueAt(data, control.path, undefined),
      ['land_and_sea', 'coastline'],
      undefined,
    );
  }
  if (control.id === 'top_y' || control.id === 'min_y') {
    const min = valueAt(data, ['height', 'min_y']);
    const height = valueAt(data, ['height', 'height']);
    const minY = typeof min === 'number' ? min : OVERWORLD_HEIGHT.min_y;
    const top = minY + (typeof height === 'number' ? height : OVERWORLD_HEIGHT.height) - 1;
    if (value === undefined) return withValueAt(data, ['height'], undefined);
    const next = typeof value === 'number' ? value : Number(value);
    const nextMin = control.id === 'min_y' ? next : minY;
    const nextTop = control.id === 'top_y' ? next : top;
    return withValueAt(data, ['height'], {
      min_y: nextMin,
      height: Math.max(16, nextTop - nextMin + 1),
    });
  }
  return withValueAt(data, control.path, value);
}

/**
 * The paths a kind of land keeps: every path of a control it shows, and the fields every design
 * has. Anything else is taken out when the land changes (a hidden control never stays in the
 * file, where the validator would say the land does not honour it).
 */
export function keptPaths(land: DesignLand): string[][] {
  // The Nether and the End are kept whatever the overworld's land is (ADR 0139 D16, D17).
  const out: string[][] = [
    ['display_name'],
    ['land'],
    ['biomes', 'layout'],
    ['biomes', 'list'],
    ['nether'],
    ['end'],
  ];
  for (const control of CONTROLS) {
    if (!shows(control, land)) continue;
    if (control.id === 'top_y' || control.id === 'min_y') out.push(['height']);
    else out.push([...control.path]);
  }
  if (land === 'minecraft') out.push(['minecraft', 'like_minecraft']);
  if (land === 'msm') out.push(['height']);
  return out;
}

function keptAt(kept: readonly string[][], path: readonly string[]): 'all' | 'some' | 'none' {
  let some = false;
  for (const entry of kept) {
    const length = Math.min(entry.length, path.length);
    let same = true;
    for (let i = 0; i < length; i += 1) if (entry[i] !== path[i]) same = false;
    if (!same) continue;
    if (entry.length <= path.length) return 'all';
    some = true;
  }
  return some ? 'some' : 'none';
}

function prune(value: Json, kept: readonly string[][], path: string[]): Json | undefined {
  const here = keptAt(kept, path);
  if (here === 'all') return value;
  if (here === 'none' || !isObject(value)) return undefined;
  const out: JsonObject = {};
  for (const [key, item] of Object.entries(value)) {
    const next = prune(item, kept, [...path, key]);
    if (next !== undefined) out[key] = next;
  }
  if (Object.keys(out).length === 0 && path.length > 0 && PRUNABLE.has(path.join('/'))) {
    return undefined;
  }
  return out;
}

/** `data` with only what `land` honours (ADR 0139 D3). */
export function pruneFor(data: Json, land: DesignLand): Json {
  return prune(data, keptPaths(land), []) ?? {};
}

/** The biomes block's layouts each kind of land allows. */
export function layoutsFor(land: DesignLand): readonly ('mix' | 'bands' | 'fixed')[] {
  if (land === 'caves' || land === 'empty') return ['fixed'];
  return ['mix', 'bands', 'fixed'];
}

/**
 * `data` on another kind of land: the fields the new land does not honour are taken out, and
 * what it needs and lacks is taken from `start` (the new land's preset data).
 */
export function withLand(data: Json, land: DesignLand, start: Json): Json {
  const source = isObject(data) ? data : {};
  const fresh = isObject(start) ? start : {};
  const merged: JsonObject = { ...structuredClone(source), land };
  for (const [key, value] of Object.entries(fresh)) {
    if (key === 'display_name' || key === 'land') continue;
    if (merged[key] === undefined) merged[key] = structuredClone(value);
  }
  const biomes = isObject(merged.biomes) ? merged.biomes : {};
  const layout = biomes.layout;
  if (!layoutsFor(land).includes(layout as 'mix')) {
    merged.biomes = structuredClone(fresh.biomes ?? { layout: 'fixed', list: [] });
  }
  return pruneFor(merged, land);
}

/** The top-level keys whose values differ between two designs (the edits a commit makes). */
export function changedKeys(before: unknown, after: unknown): string[] {
  const a = isObject(before) ? before : {};
  const b = isObject(after) ? after : {};
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].filter((key) => JSON.stringify(a[key]) !== JSON.stringify(b[key])).sort();
}

// --- The biome list ---------------------------------------------------------------------------

/** One entry of the biome list as the screen edits it. */
export interface BiomeEntry {
  readonly biome?: string;
  readonly land?: string;
  readonly share: number;
}

/** The biome list of a design. */
export function biomeList(data: unknown): BiomeEntry[] {
  const list = valueAt(data, ['biomes', 'list']);
  if (!Array.isArray(list)) return [];
  const out: BiomeEntry[] = [];
  for (const item of list) {
    if (!isObject(item)) continue;
    const share = typeof item.share === 'number' ? item.share : 0;
    if (typeof item.biome === 'string') out.push({ biome: item.biome, share });
    else if (typeof item.land === 'string') out.push({ land: item.land, share });
  }
  return out;
}

/** `data` with a new biome list. */
export function withBiomeList(data: Json, list: readonly BiomeEntry[]): Json {
  return withValueAt(
    data,
    ['biomes', 'list'],
    list.map((entry) =>
      entry.land === undefined
        ? { biome: entry.biome ?? 'minecraft:plains', share: entry.share }
        : { land: entry.land, share: entry.share },
    ),
  );
}

/** The share of each entry out of 100 (the format scales shares to add up). */
export function sharePercents(list: readonly BiomeEntry[]): number[] {
  const total = list.reduce((sum, entry) => sum + Math.max(0, entry.share), 0);
  if (total <= 0) return list.map(() => (list.length === 0 ? 0 : 100 / list.length));
  return list.map((entry) => (Math.max(0, entry.share) / total) * 100);
}

// --- Land kinds of my own -----------------------------------------------------------------------

/** The looks a land kind of my own can start from (the format's `LandLook`). */
export const LOOKS: readonly StepOption[] = [
  { value: 'plains', label: 'Plains' },
  { value: 'forest', label: 'Forest' },
  { value: 'taiga', label: 'Taiga' },
  { value: 'snowy', label: 'Snowy' },
  { value: 'desert', label: 'Desert' },
  { value: 'savanna', label: 'Savanna' },
  { value: 'jungle', label: 'Jungle' },
  { value: 'swamp', label: 'Swamp' },
  { value: 'badlands', label: 'Badlands' },
  { value: 'cherry', label: 'Cherry' },
];

/** The ores a land kind of my own can change, in the target's order. */
export const ORES: readonly string[] = [
  'coal',
  'iron',
  'copper',
  'gold',
  'redstone',
  'lapis',
  'diamond',
  'emerald',
];

/** The steps of an ore. */
export const ORE_AMOUNTS: readonly StepOption[] = [
  { value: 'none', label: 'None' },
  { value: 'fewer', label: 'Fewer' },
  { value: null, label: 'Normal' },
  { value: 'more', label: 'More' },
];

/** A land kind of my own as the screen edits it. */
export type OwnLand = JsonObject & { id: string; name: string };

/** The land kinds of my own of a design. */
export function ownLands(data: unknown): OwnLand[] {
  const lands = valueAt(data, ['lands']);
  if (!Array.isArray(lands)) return [];
  return lands.filter(
    (land): land is OwnLand =>
      isObject(land) && typeof land.id === 'string' && typeof land.name === 'string',
  );
}

/** `data` with new land kinds of my own (left out when none). */
export function withOwnLands(data: Json, lands: readonly OwnLand[]): Json {
  return withValueAt(data, ['lands'], lands.length === 0 ? undefined : [...lands]);
}

/** A free land kind id made from a name (lower case letters, digits and `_`). */
export function landIdFor(name: string, taken: readonly string[]): string {
  const base =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 28) || 'land';
  let id = base;
  for (let n = 2; taken.includes(id); n += 1) id = `${base}_${n}`;
  return id;
}

/** The look a vanilla biome's land kind starts with, from its climate class. */
export function lookFor(
  biome: string,
  facts?: { readonly climate: string; readonly dry: boolean } | undefined,
): string {
  const path = biome.slice(biome.indexOf(':') + 1);
  for (const look of ['cherry', 'jungle', 'swamp', 'badlands', 'savanna', 'desert', 'taiga']) {
    if (path.includes(look)) return look;
  }
  if (path.includes('forest') || path.includes('grove')) return 'forest';
  if (facts?.climate === 'frozen' || path.includes('snowy') || path.includes('frozen')) {
    return 'snowy';
  }
  if (facts?.dry === true) return 'desert';
  return 'plains';
}

/**
 * **Make it a land kind of my own** (ADR 0139 D6): the vanilla biome at `index` of the list
 * becomes a new land kind of my own, started from its plain look, with carvers on; the list
 * names the land kind in its place, with the same share.
 */
export function makeOwnLand(
  data: Json,
  index: number,
  name: string,
  facts?: { readonly climate: string; readonly dry: boolean } | undefined,
): Json {
  const list = biomeList(data);
  const entry = list[index];
  if (entry?.biome === undefined) return data;
  const lands = ownLands(data);
  const id = landIdFor(
    name,
    lands.map((land) => land.id),
  );
  const land: OwnLand = {
    id,
    name,
    look: lookFor(entry.biome, facts),
    like: entry.biome,
    carvers: true,
  };
  const nextList = list.map((item, i) => (i === index ? { land: id, share: item.share } : item));
  return withOwnLands(withBiomeList(data, nextList), [...lands, land]);
}
