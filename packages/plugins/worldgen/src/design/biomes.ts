/**
 * A design's biomes (ADR 0139 D5): the biome source of its overworld in one of three layouts.
 *
 * - `fixed`: one biome everywhere (One biome everywhere, Empty sky, Caves only).
 * - `bands`: even temperature bands, coldest first, what Islands and Tall mountains write; with
 *   sea biomes, deep ocean, ocean and beach by continentalness around the land.
 * - `mix`: MSM's own allocator (B920 S3). It slices the climate into rows by temperature and
 *   each row into cells by humidity, about the square root of the number of biomes in rows, each
 *   boundary at a quantile of MSM's own climate noise, so that a biome's area share is its asked
 *   share when temperature and humidity are independent. Measured on the game within 0.7 points
 *   for five or twenty biomes and 4.3 at most for five big ones, on both targets.
 *
 * No vanilla parameter list is copied: the points are MSM's own. **Like Minecraft** names the
 * target's parameter list by id (`designer.minecraftLand.biomeParameterList`).
 */
import type { DesignerBiome, Json } from '@msm/plugin-api';
import { type DesignContext, type JsonObject, type Range, round } from './context';
import { lookOf } from './lands';
import type { WorldDesignBiomeShare } from './types';

/**
 * P(v <= x) for MSM's climate noise (a `noise` of two octaves with amplitudes 1 and 0.5, at any
 * base octave): the probe dimension of the spike B920 measured on the real game, 12,288 points
 * (the spike's `results/cdf-*.json`; the same probe on both targets agrees). A constant
 * of the recipe, not a target fact: it is a property of MSM's own noise. `-1` is 0 by
 * definition (the spike adds it).
 */
const CLIMATE_CDF: readonly (readonly [number, number])[] = [
  [-1, 0],
  [-0.95, 0.0001],
  [-0.9, 0.0001],
  [-0.85, 0.0003],
  [-0.8, 0.0007],
  [-0.75, 0.002],
  [-0.7, 0.0048],
  [-0.65, 0.0082],
  [-0.6, 0.0135],
  [-0.55, 0.0214],
  [-0.5, 0.0337],
  [-0.45, 0.0518],
  [-0.4, 0.0758],
  [-0.35, 0.1056],
  [-0.3, 0.1418],
  [-0.25, 0.1882],
  [-0.2, 0.2415],
  [-0.15, 0.3002],
  [-0.1, 0.363],
  [-0.05, 0.4293],
  [0, 0.4968],
  [0.05, 0.567],
  [0.1, 0.6349],
  [0.15, 0.7018],
  [0.2, 0.7603],
  [0.25, 0.8088],
  [0.3, 0.8563],
  [0.35, 0.8948],
  [0.4, 0.9242],
  [0.45, 0.9473],
  [0.5, 0.964],
  [0.55, 0.9778],
  [0.6, 0.9871],
  [0.65, 0.9931],
  [0.7, 0.9961],
  [0.75, 0.998],
  [0.8, 0.9989],
  [0.85, 0.9994],
  [0.9, 0.9997],
  [0.95, 1],
  [1, 1],
];

/**
 * A climate table: the share of the world below each value, as `[value, share]` pairs rising
 * from -1 to 1 (the form of {@link CLIMATE_CDF} and of the target's `designer.nether.climate`).
 */
export type ClimateTable = readonly (readonly [number, number])[];

/** The two climate axes' tables the allocator lays its rows (temperature) and cells over. */
export interface ClimateTables {
  readonly temperature: ClimateTable;
  readonly humidity: ClimateTable;
}

/** MSM's own climate noise on both axes: the overworld's allocator (B920 S3). */
export const MSM_CLIMATE: ClimateTables = { temperature: CLIMATE_CDF, humidity: CLIMATE_CDF };

/** The value below which a share `p` of the world lies by `table` (linear between its rows). */
export function tableQuantile(table: ClimateTable, p: number): number {
  for (let i = 0; i + 1 < table.length; i += 1) {
    const [a, pa] = table[i] as readonly [number, number];
    const [b, pb] = table[i + 1] as readonly [number, number];
    if (pa <= p && p <= pb) return pb === pa ? a : a + ((b - a) * (p - pa)) / (pb - pa);
  }
  const first = table[0] as readonly [number, number];
  const last = table[table.length - 1] as readonly [number, number];
  return p < first[1] ? first[0] : last[0];
}

/** The share of the world whose climate value is at most `x` (the table, linear between). */
export function climateShare(x: number): number {
  for (let i = 0; i + 1 < CLIMATE_CDF.length; i += 1) {
    const [a, pa] = CLIMATE_CDF[i] as readonly [number, number];
    const [b, pb] = CLIMATE_CDF[i + 1] as readonly [number, number];
    if (a <= x && x <= b) return pa + ((pb - pa) * (x - a)) / (b - a);
  }
  return x < -1 ? 0 : 1;
}

/** The climate value below which a share `p` of the world lies (the table, linear between). */
export function climateQuantile(p: number): number {
  return tableQuantile(CLIMATE_CDF, p);
}

/** Where on the climate a layout lays its land biomes (the sea and rivers take the rest). */
export interface LandRegion {
  readonly continentalness: Range;
  readonly weirdness: Range;
}

export const WHOLE: Range = [-2, 2];
export const WHOLE_REGION: LandRegion = { continentalness: WHOLE, weirdness: WHOLE };

/** A multi-noise entry over the given ranges and the whole of the rest of the climate. */
export function biomeEntry(
  biome: string,
  ranges: {
    temperature?: Range;
    humidity?: Range;
    continentalness?: Range;
    erosion?: Range;
    weirdness?: Range;
  },
): JsonObject {
  const range = (value: Range | undefined): Json => [...(value ?? WHOLE)].map(round);
  return {
    biome,
    parameters: {
      temperature: range(ranges.temperature),
      humidity: range(ranges.humidity),
      continentalness: range(ranges.continentalness),
      erosion: range(ranges.erosion),
      weirdness: range(ranges.weirdness),
      depth: 0,
      offset: 0,
    },
  };
}

/** Even temperature bands, coldest first, over `region` (the flows' layout). */
export function bands(list: readonly string[], region: LandRegion): JsonObject[] {
  const step = 2 / list.length;
  return list.map((biome, i) =>
    biomeEntry(biome, {
      temperature: [i === 0 ? -2 : -1 + step * i, i === list.length - 1 ? 2 : -1 + step * (i + 1)],
      continentalness: region.continentalness,
      weirdness: region.weirdness,
    }),
  );
}

/** A quantile boundary of the allocator over `table`: the open ends are -2 and 2. */
function boundary(table: ClimateTable, p: number): number {
  if (p <= 1e-9) return -2;
  if (p >= 1 - 1e-9) return 2;
  return round(tableQuantile(table, p));
}

/**
 * The allocator (B920 S3): `items` in climate order (coldest first and, within a climate, driest
 * first), each with a share; returns their points over `region`. Shares of 0 are left out; shares
 * are scaled to add up to 1. The boundaries are quantiles of `tables` (rows by temperature, cells
 * by humidity): MSM's own climate noise by default, the target's `designer.nether.climate` for
 * Minecraft's Nether with the design's own biomes, MSM's own Nether climate for MCSuperMods
 * Nether (ADR 0139 D16 as amended, B1030 S16).
 */
export function allocate(
  items: readonly { biome: string; share: number }[],
  region: LandRegion,
  tables: ClimateTables = MSM_CLIMATE,
): JsonObject[] {
  const kept = items.filter((item) => item.share > 0);
  const listed = kept.length > 0 ? kept : items.map((item) => ({ ...item, share: 1 }));
  const total = listed.reduce((sum, item) => sum + item.share, 0);
  const shares = listed.map((item) => ({ biome: item.biome, share: item.share / total }));
  const n = shares.length;
  if (n === 0) return [];
  const rows = Math.max(1, Math.round(Math.sqrt(n)));
  // The list in `rows` consecutive groups of about equal total share.
  const groups: { biome: string; share: number }[][] = [];
  let current: { biome: string; share: number }[] = [];
  let sum = 0;
  shares.forEach((item, i) => {
    current.push(item);
    sum += item.share;
    const left = n - i - 1;
    const full = sum >= (groups.length + 1) / rows - 1e-9;
    if ((full && groups.length < rows - 1 && left > 0) || left === 0) {
      groups.push(current);
      current = [];
    }
  });
  const entries: JsonObject[] = [];
  let tLow = 0;
  for (const group of groups) {
    const groupShare = group.reduce((acc, item) => acc + item.share, 0);
    const tHigh = tLow + groupShare;
    const temperature: Range = [
      boundary(tables.temperature, tLow),
      boundary(tables.temperature, tHigh),
    ];
    let hLow = 0;
    for (const item of group) {
      const hHigh = hLow + item.share / groupShare;
      entries.push(
        biomeEntry(item.biome, {
          temperature,
          humidity: [boundary(tables.humidity, hLow), boundary(tables.humidity, hHigh)],
          continentalness: region.continentalness,
          weirdness: region.weirdness,
        }),
      );
      hLow = hHigh;
    }
    tLow = tHigh;
  }
  return entries;
}

/** One biome of a design's list, resolved to its id, share and climate. */
export interface ResolvedBiome {
  readonly id: string;
  readonly share: number;
  readonly climate: DesignerBiome['climate'];
  readonly dry: boolean;
}

const CLIMATE_RANK: Readonly<Record<DesignerBiome['climate'], number>> = {
  frozen: 0,
  cold: 1,
  temperate: 2,
  warm: 3,
};

/** The id of a land kind of my own: `<ns>:<path>/<land id>`. */
export const landBiomeId = (ctx: DesignContext, land: string): string => ctx.own(land);

/**
 * The design's biome list resolved to ids: a vanilla `biome` as written, a `land` to its own
 * biome's id (entries naming an unknown land, or neither, are left out; the validator says so).
 */
export function resolvedBiomes(ctx: DesignContext): ResolvedBiome[] {
  const facts = new Map(ctx.designer.biomes.map((biome) => [biome.id, biome]));
  const lands = new Map((ctx.design.lands ?? []).map((land) => [land.id, land]));
  const out: ResolvedBiome[] = [];
  for (const entry of ctx.design.biomes?.list ?? ([] as WorldDesignBiomeShare[])) {
    const share = typeof entry.share === 'number' && entry.share >= 0 ? entry.share : 0;
    if (typeof entry.biome === 'string') {
      const fact = facts.get(entry.biome);
      out.push({
        id: entry.biome,
        share,
        climate: fact?.climate ?? 'temperate',
        dry: fact?.dry ?? false,
      });
    } else if (typeof entry.land === 'string') {
      const land = lands.get(entry.land);
      if (land === undefined) continue;
      const look = lookOf(land.look);
      out.push({ id: landBiomeId(ctx, land.id), share, climate: look.climate, dry: look.dry });
    }
  }
  return out;
}

/** The biome a design falls back to when its list names none (the validator reports it). */
export const FALLBACK_BIOME = 'minecraft:plains';

/** The first biome of the list, for the `fixed` layout. */
export function firstBiome(ctx: DesignContext): string {
  return resolvedBiomes(ctx)[0]?.id ?? FALLBACK_BIOME;
}

/**
 * The land biomes' entries over `region` in the design's layout: `bands` in the list's order,
 * `mix` by the allocator in climate order (coldest first, driest first within a climate, the
 * list's order otherwise).
 */
export function landEntries(ctx: DesignContext, region: LandRegion): JsonObject[] {
  const biomes = resolvedBiomes(ctx);
  const list = biomes.length > 0 ? biomes : [fallback()];
  if (ctx.design.biomes?.layout === 'mix') {
    const ordered = list
      .map((biome, index) => ({ biome, index }))
      .sort(
        (a, b) =>
          CLIMATE_RANK[a.biome.climate] - CLIMATE_RANK[b.biome.climate] ||
          Number(b.biome.dry) - Number(a.biome.dry) ||
          a.index - b.index,
      )
      .map(({ biome }) => ({ biome: biome.id, share: biome.share }));
    return allocate(ordered, region);
  }
  return bands(
    list.map((biome) => biome.id),
    region,
  );
}

function fallback(): ResolvedBiome {
  return { id: FALLBACK_BIOME, share: 1, climate: 'temperate', dry: false };
}

/** The sea biomes around the shore `shore` (Islands: deep ocean, ocean, beach). */
export function seaEntries(shore: number): JsonObject[] {
  return [
    biomeEntry('minecraft:deep_ocean', { continentalness: [-2, shore - 0.35] }),
    biomeEntry('minecraft:ocean', { continentalness: [shore - 0.35, shore - 0.01] }),
    biomeEntry('minecraft:beach', { continentalness: [shore - 0.01, shore + 0.04] }),
  ];
}

/** The river biome of a design with rivers: over the channel's weirdness band. */
export const RIVER_BIOME = 'minecraft:river';

/**
 * The land biomes with a river over `region`: the river biome on the weirdness band (-w, w) and
 * the land layout on either side of it.
 */
export function withRiver(ctx: DesignContext, region: LandRegion, width: number): JsonObject[] {
  return [
    biomeEntry(RIVER_BIOME, {
      continentalness: region.continentalness,
      weirdness: [-width, width],
    }),
    ...landEntries(ctx, { continentalness: region.continentalness, weirdness: [-2, -width] }),
    ...landEntries(ctx, { continentalness: region.continentalness, weirdness: [width, 2] }),
  ];
}

/** The ids a multi-noise list names, in order, each once. */
export function listedBiomes(entries: readonly JsonObject[]): string[] {
  return [...new Set(entries.map((entry) => String(entry.biome)))];
}
