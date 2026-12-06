/**
 * `msm:world_design` (ADR 0139 D1; plan `docs/PLAN-world-designer.md`): one World Type held as the
 * World designer's plain values. The format is `::msm::world_design::WorldDesign` in
 * `@msm/schemas` (`mcdoc/msm/world_design.mcdoc`); {@link WorldDesignData} is its TypeScript
 * shape. B922 made the kind with a stub lowering ({@link lowerWorldDesign} writes the Islands
 * flow's default files whatever the design says, `./stub.ts`); B923 replaces it with the design's
 * own lowering (ADR 0139 D2, D3, D5, D6).
 *
 * One rule runs through the format: a term of the land is written only when its field is present
 * (and, for a weight, above 0); absent means off unless the field documents a value for absent.
 */
import type { Element, OutputFile, TargetFacts } from '@msm/plugin-api';
import { islandsDefaultFiles } from './stub';

/** The kind's id. */
export const WORLD_DESIGN_KIND_ID = 'msm:world_design';

/** What the land is made of (ADR 0139 D3). */
export type WorldDesignLand = 'msm' | 'minecraft' | 'caves' | 'empty';

/** How the biomes are laid out (ADR 0139 D5). */
export type WorldDesignBiomeLayout = 'mix' | 'bands' | 'fixed';

/** Underground water and lava (B920 S5). */
export type WorldDesignAquifers = 'none' | 'normal' | 'wet';

/** Rivers, in steps. */
export type WorldDesignRivers = 'none' | 'few' | 'many';

/** The overworld family Minecraft's land takes its router inputs from. */
export type WorldDesignFamily = 'normal' | 'large_biomes' | 'amplified';

/** The ores a land kind of my own can change (the target's `designer.ores`). */
export type WorldDesignOre =
  | 'coal'
  | 'iron'
  | 'copper'
  | 'gold'
  | 'redstone'
  | 'lapis'
  | 'diamond'
  | 'emerald';

/** How much of an ore. */
export type WorldDesignOreAmount = 'none' | 'fewer' | 'normal' | 'more';

/** A land kind's plain look, one of MSM's own presets. */
export type WorldDesignLook =
  | 'plains'
  | 'forest'
  | 'taiga'
  | 'snowy'
  | 'desert'
  | 'savanna'
  | 'jungle'
  | 'swamp'
  | 'badlands'
  | 'cherry';

/** One of the design's noises (More options). */
export interface WorldDesignNoiseShape {
  octave?: number;
  amplitudes?: number[];
}

/** The noises a design may shape by name; their ids are fixed whatever the shape. */
export type WorldDesignNoiseName =
  | 'land'
  | 'coast'
  | 'temperature'
  | 'humidity'
  | 'mountains'
  | 'ridges'
  | 'hills'
  | 'detail'
  | 'river'
  | 'caverns'
  | 'tunnels';

/** One biome of the list: a vanilla `biome` or a land kind of my own (`land`), and its share. */
export interface WorldDesignBiomeShare {
  biome?: string;
  land?: string;
  share: number;
}

/** A land kind of my own (ADR 0139 D6). */
export interface WorldDesignOwnLand {
  id: string;
  name: string;
  look: WorldDesignLook;
  like?: string;
  top_block?: string;
  carvers: boolean;
  ores?: Partial<Record<WorldDesignOre, WorldDesignOreAmount>>;
  ore_counts?: Partial<Record<WorldDesignOre, number>>;
  structures?: string[];
}

/**
 * The data of a `msm:world_design` element (`::msm::world_design::WorldDesign`); see the mcdoc
 * for each field's meaning, range and what absent means.
 */
export interface WorldDesignData {
  display_name: string;
  land: WorldDesignLand;
  land_and_sea?: {
    sea_level: number;
    continents?: { how_much_land: number; size: number };
    coastline?: number;
  };
  hills_and_mountains?: {
    mountain_top?: number;
    jagged?: number;
    lowland_hills?: number;
    rivers?: WorldDesignRivers;
  };
  biomes: {
    layout: WorldDesignBiomeLayout;
    list: WorldDesignBiomeShare[];
    sea_biomes?: boolean;
    size?: number;
    warmer?: number;
    wetter?: number;
  };
  underground?: {
    caves?: number;
    aquifers?: WorldDesignAquifers;
    ore_veins?: boolean;
    deepslate?: number;
  };
  surface?: { rock: string };
  height?: { min_y: number; height: number };
  minecraft?: {
    family: WorldDesignFamily;
    fewer_caves?: number;
    biome_scale?: number;
    like_minecraft?: boolean;
  };
  caves?: { roof: boolean; lakes: 'water' | 'lava' | 'none'; glow?: string };
  lands?: WorldDesignOwnLand[];
  more?: {
    base?: number;
    scale?: number;
    continents_rise?: number;
    noises?: Partial<Record<WorldDesignNoiseName, WorldDesignNoiseShape>>;
    detail?: number;
    valley_depth?: number;
    cave_scale?: number;
    river_width?: number;
    snow_line?: number;
    preview_seed?: number;
    legacy_random_source?: boolean;
  };
}

/** The display name of a design's data, or a fallback when the data has none. */
function displayNameOf(element: Element): string {
  const data = element.data;
  if (typeof data === 'object' && data !== null && !Array.isArray(data)) {
    const name = data.display_name;
    if (typeof name === 'string' && name.length > 0) return name;
  }
  return element.id;
}

/**
 * Lowers a world design to the files of its World Type. **Stub (B922):** writes the Islands flow's
 * files at its default answers, named after the element's id and display name, whatever the
 * design's controls say; B923 replaces it.
 *
 * @param element - The `msm:world_design` element.
 * @param target - The target's facts.
 * @returns The files, in a fixed order.
 * @throws {@link WorldgenLoweringError} If the element id is not a valid resource location.
 */
export function lowerWorldDesign(element: Element, target: TargetFacts): OutputFile[] {
  return islandsDefaultFiles(element.id, displayNameOf(element), target);
}
