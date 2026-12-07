/**
 * The World designer's preset strip (ADR 0139 D4, D8; B926): **Blank** (the kind's default data),
 * the five Make a world flows at their default answers as designs, and **Like Minecraft**. A
 * preset replaces every control and keeps the design's name; the screen applies it as one edit.
 *
 * The flows' presets follow the spike's mapping of each flow's answers onto a design (B920 S7,
 * `docs/reference/spikes/b920/spike-src/flows/flows.spike.ts` `PRESETS`) at the flow's default
 * answers (`packages/plugins/library/src/starters/custom-world.ts`): Islands medium, some sea,
 * grass and cherry with many trees; Tall mountains taller, rugged, the snow line in the middle,
 * meadow, pine and stony; One biome everywhere cherry grove on hills; Caves only with a roof,
 * stone, water and glowstone; Empty sky over plains. B924 owns the mapping of every answer and
 * its byte-equality test; it replaces these data with its own if they differ.
 *
 * Pure: no React.
 */

import type { Json } from '@msm/plugin-api';
import { WORLD_DESIGN_BLANK } from '@msm/plugin-worldgen';
import { PRESET_WORDS } from './words';

/** One preset of the strip. */
export interface DesignerPreset {
  readonly id: string;
  readonly label: string;
  /** One line on what it makes. */
  readonly line: string;
  /** Search words (the findable rule). */
  readonly words: readonly string[];
  /** The design's data (without its name). */
  readonly data: Json;
}

const ISLANDS: Json = {
  land: 'msm',
  land_and_sea: { sea_level: 63, continents: { how_much_land: -0.05, size: -8 } },
  biomes: {
    layout: 'bands',
    list: [
      { biome: 'minecraft:forest', share: 50 },
      { biome: 'minecraft:cherry_grove', share: 50 },
    ],
    sea_biomes: true,
    size: -9,
  },
  surface: { rock: 'minecraft:stone' },
  more: {
    base: 63,
    scale: 24,
    continents_rise: 48,
    detail: 0.15,
    noises: {
      land: { amplitudes: [1, 0.6, 0.3, 0.15] },
      temperature: { amplitudes: [1, 0.5] },
      detail: { octave: -5, amplitudes: [1, 0.5] },
    },
  },
};

const MOUNTAINS: Json = {
  land: 'msm',
  land_and_sea: { sea_level: 63 },
  hills_and_mountains: { mountain_top: 240, jagged: 0.6 },
  biomes: {
    layout: 'bands',
    list: [
      { biome: 'minecraft:meadow', share: 34 },
      { biome: 'minecraft:taiga', share: 33 },
      { biome: 'minecraft:stony_peaks', share: 33 },
    ],
    size: -9,
  },
  surface: { rock: 'minecraft:stone' },
  more: {
    base: 80,
    scale: 64,
    valley_depth: 40,
    detail: 0.12,
    snow_line: 150,
    noises: {
      mountains: { octave: -8, amplitudes: [1, 0.5, 0.25] },
      ridges: { octave: -6, amplitudes: [1, 0.5] },
      detail: { octave: -5, amplitudes: [1, 0.5] },
      temperature: { amplitudes: [1, 0.5] },
    },
  },
};

const ONE_BIOME: Json = {
  land: 'msm',
  land_and_sea: { sea_level: 63 },
  // The flow's hills weigh 0.6 at a scale of 32 blocks: about 19 blocks high (ADR 0139 D4).
  hills_and_mountains: { lowland_hills: 19 },
  biomes: { layout: 'fixed', list: [{ biome: 'minecraft:cherry_grove', share: 100 }] },
  surface: { rock: 'minecraft:stone' },
  more: {
    base: 72,
    scale: 32,
    detail: 0.08,
    noises: {
      hills: { octave: -7, amplitudes: [1, 0.5, 0.25] },
      detail: { octave: -4, amplitudes: [1] },
    },
  },
};

const CAVES_ONLY: Json = {
  land: 'caves',
  caves: { roof: true, lakes: 'water', glow: 'minecraft:glowstone' },
  surface: { rock: 'minecraft:stone' },
  biomes: { layout: 'fixed', list: [{ biome: 'minecraft:dripstone_caves', share: 100 }] },
};

const EMPTY_SKY: Json = {
  land: 'empty',
  biomes: { layout: 'fixed', list: [{ biome: 'minecraft:plains', share: 100 }] },
};

const LIKE_MINECRAFT: Json = {
  land: 'minecraft',
  land_and_sea: { sea_level: 63 },
  minecraft: { family: 'normal', like_minecraft: true },
  biomes: { layout: 'mix', list: [] },
};

function blank(): Json {
  const data = structuredClone(WORLD_DESIGN_BLANK) as { [key: string]: Json };
  delete data.display_name;
  return data;
}

/** The presets, in the strip's order. */
export const PRESETS: readonly DesignerPreset[] = [
  {
    id: 'blank',
    label: 'Blank',
    line: 'Continents and seas, some mountains, four biomes: a place to start.',
    words: PRESET_WORDS.blank ?? [],
    data: blank(),
  },
  {
    id: 'islands',
    label: 'Islands',
    line: 'Middle-sized islands in about half sea.',
    words: PRESET_WORDS.islands ?? [],
    data: ISLANDS,
  },
  {
    id: 'mountains',
    label: 'Tall mountains',
    line: 'Rugged mountains with snow on their tops.',
    words: PRESET_WORDS.mountains ?? [],
    data: MOUNTAINS,
  },
  {
    id: 'one_biome',
    label: 'One biome everywhere',
    line: 'Cherry grove hills everywhere.',
    words: PRESET_WORDS.one_biome ?? [],
    data: ONE_BIOME,
  },
  {
    id: 'caves_only',
    label: 'Caves only',
    line: 'Caves under a roof of rock, with water lakes and glowstone.',
    words: PRESET_WORDS.caves_only ?? [],
    data: CAVES_ONLY,
  },
  {
    id: 'empty_sky',
    label: 'Empty sky',
    line: 'Air everywhere, for a sky island game.',
    words: PRESET_WORDS.empty_sky ?? [],
    data: EMPTY_SKY,
  },
  {
    id: 'like_minecraft',
    label: 'Like Minecraft',
    line: "Minecraft's own land and biomes, ready to reshape.",
    words: PRESET_WORDS.like_minecraft ?? [],
    data: LIKE_MINECRAFT,
  },
];

/** The preset with `id`. */
export function presetById(id: string): DesignerPreset | undefined {
  return PRESETS.find((preset) => preset.id === id);
}

/** The preset a kind of land starts from when the land is changed by hand. */
export const PRESET_OF_LAND: Readonly<Record<'msm' | 'minecraft' | 'caves' | 'empty', string>> = {
  msm: 'blank',
  minecraft: 'like_minecraft',
  caves: 'caves_only',
  empty: 'empty_sky',
};

/**
 * `current` with a preset applied: every control of the overworld from the preset, the name, the
 * Nether and the End kept (a preset shapes the overworld; every preset's Nether and End are
 * Minecraft's, ADR 0139 D18, B1035).
 */
export function applyPreset(current: Json, preset: DesignerPreset): Json {
  const own = typeof current === 'object' && current !== null && !Array.isArray(current);
  const name = own ? current.display_name : undefined;
  const data = structuredClone(preset.data) as { [key: string]: Json };
  const out: { [key: string]: Json } = {
    display_name: typeof name === 'string' ? name : 'My World',
    ...data,
  };
  if (own && current.nether !== undefined) out.nether = structuredClone(current.nether);
  if (own && current.end !== undefined) out.end = structuredClone(current.end);
  return out;
}

/** The preset whose overworld controls `data` has exactly (its name, Nether and End aside), or `null`. */
export function presetOf(data: Json): DesignerPreset | null {
  const own = JSON.stringify(sorted(withoutName(data)));
  return PRESETS.find((preset) => JSON.stringify(sorted(preset.data)) === own) ?? null;
}

function withoutName(data: Json): Json {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return data;
  const { display_name: _name, nether: _nether, end: _end, ...rest } = data;
  return rest;
}

function sorted(value: Json): Json {
  if (Array.isArray(value)) return value.map(sorted);
  if (typeof value !== 'object' || value === null) return value;
  const out: { [key: string]: Json } = {};
  for (const key of Object.keys(value).sort()) out[key] = sorted(value[key] as Json);
  return out;
}
