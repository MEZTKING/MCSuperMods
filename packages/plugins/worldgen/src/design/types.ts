/**
 * The TypeScript shape of `msm:world_design` (`::msm::world_design::WorldDesign` in `@msm/schemas`,
 * `mcdoc/msm/world_design.mcdoc`; ADR 0139 D1, D4). See the mcdoc for each field's meaning, range
 * and what absent means. One rule runs through the format: a term of the land is written only
 * when its field is present (and, for a weight, above 0); absent means off unless the field
 * documents a value for absent.
 */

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

/** How the biomes of the Nether or of the End's outer islands are laid out (ADR 0139 D16, D17). */
export type WorldDesignDimensionBiomeLayout = 'mix' | 'fixed';

/** One vanilla biome of the Nether's or the outer End's list, and its share. */
export interface WorldDesignDimensionBiomeShare {
  biome: string;
  share: number;
}

/** The biomes of the Nether or of the End's outer islands (no land kinds of my own, L11). */
export interface WorldDesignDimensionBiomes {
  layout: WorldDesignDimensionBiomeLayout;
  list: WorldDesignDimensionBiomeShare[];
}

/**
 * What the Nether is (ADR 0139 D16): Minecraft's, Minecraft's land with the design's own biomes,
 * or MCSuperMods Nether.
 */
export type WorldDesignNetherKind = 'minecraft' | 'minecraft_biomes' | 'msm';

/** The Nether of a design (`::msm::world_design::Nether`); absent means Minecraft's. */
export interface WorldDesignNether {
  kind: WorldDesignNetherKind;
  biomes?: WorldDesignDimensionBiomes;
  open?: number;
  lava_sea?: number;
  roof?: number;
  rock?: string;
  biome_size?: number;
}

/** What the End is (ADR 0139 D17 as amended): Minecraft's, or an End of the design's own. */
export type WorldDesignEndKind = 'minecraft' | 'own';

/** The End of a design (`::msm::world_design::End`); absent means Minecraft's. */
export interface WorldDesignEnd {
  kind: WorldDesignEndKind;
  outer_islands?: number;
  outer_biomes?: WorldDesignDimensionBiomes;
}

/** A control's range in the format, both ends included. */
export interface WorldDesignRange {
  readonly min: number;
  readonly max: number;
}

/**
 * The ranges of part 2's controls, as `world_design.mcdoc` holds them (ADR 0139 D16, D17, D24 as
 * amended by the spike B1030, S15, S19 and S28); `design-kind.test.ts` keeps the two in step. The
 * designer's sliders (B1035) and the lowering (B1034) read them from here.
 */
export const WORLD_DESIGN_RANGES = {
  /** How tall are the mountains, `hills_and_mountains.mountain_top` (S28). */
  mountainTop: { min: 60, max: 290 },
  /** How jagged, `hills_and_mountains.jagged` (S28). */
  jagged: { min: 0, max: 16 },
  /** How open, `nether.open` (S15). */
  netherOpen: { min: -0.25, max: 0.25 },
  /** The lava sea, `nether.lava_sea` (S15). */
  netherLavaSea: { min: 16, max: 48 },
  /** The roof, `nether.roof`, a multiple of 16 (S14, S15). */
  netherRoof: { min: 96, max: 320 },
  /** How big are the biomes, `nether.biome_size`, -7 small to -11 huge (S15). */
  netherBiomeSize: { min: -11, max: -7 },
  /** How much outer island land, `end.outer_islands` (S19). */
  endOuterIslands: { min: -0.1, max: 0.1 },
} as const satisfies Record<string, WorldDesignRange>;

/**
 * The highest roof of MCSuperMods Nether that keeps the dimension type `minecraft:the_nether` by
 * id (the Nether's own height); a roof above it is lowered with a Nether dimension type of the
 * design's own (ADR 0139 D16 as amended, B1030 S14).
 */
export const WORLD_DESIGN_NETHER_ROOF_IN_VANILLA_TYPE = 256;

/**
 * What an absent control of MCSuperMods Nether means (`::msm::world_design::Nether`): the spike's
 * base values (B1030 `spike-src/make_designs.py`, `NETHER_BASE`).
 */
export const WORLD_DESIGN_MSM_NETHER_ABSENT = {
  open: 0,
  lava_sea: 32,
  roof: 128,
  rock: 'minecraft:netherrack',
  biome_size: -9,
} as const;

/**
 * The Nether a design starts with when **MCSuperMods Nether** is chosen (ADR 0139 D16 as amended,
 * B1030 S15): every control at the spike's base (the values an absent control means) and the five
 * Nether biomes in equal shares, in the spike's order. No preset writes it (the kind's default data
 * has no `nether`); a design has one only once someone chooses it. Copy it before changing it.
 */
export const WORLD_DESIGN_MSM_NETHER: Readonly<WorldDesignNether> = {
  kind: 'msm',
  open: WORLD_DESIGN_MSM_NETHER_ABSENT.open,
  lava_sea: WORLD_DESIGN_MSM_NETHER_ABSENT.lava_sea,
  roof: WORLD_DESIGN_MSM_NETHER_ABSENT.roof,
  rock: WORLD_DESIGN_MSM_NETHER_ABSENT.rock,
  biome_size: WORLD_DESIGN_MSM_NETHER_ABSENT.biome_size,
  biomes: {
    layout: 'mix',
    list: [
      { biome: 'minecraft:nether_wastes', share: 20 },
      { biome: 'minecraft:soul_sand_valley', share: 20 },
      { biome: 'minecraft:crimson_forest', share: 20 },
      { biome: 'minecraft:warped_forest', share: 20 },
      { biome: 'minecraft:basalt_deltas', share: 20 },
    ],
  },
};

/**
 * The End a design starts with when **An End of my own** is chosen (ADR 0139 D17 as amended,
 * B1030 S18 to S20): no outer term and no `outer_biomes`, so the outer islands and their biomes lie
 * where Minecraft's End has them until a control moves. No preset writes it.
 */
export const WORLD_DESIGN_OWN_END: Readonly<WorldDesignEnd> = { kind: 'own', outer_islands: 0 };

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
  /** The Nether (ADR 0139 D16). Absent: Minecraft's Nether. */
  nether?: WorldDesignNether;
  /** The End (ADR 0139 D17). Absent: Minecraft's End. */
  end?: WorldDesignEnd;
}
