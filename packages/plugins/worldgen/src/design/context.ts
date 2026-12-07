/**
 * What every part of a design's lowering shares (ADR 0139 D2): the design's ids under its own
 * folder `<ns>:<path>/`, the target's facts, the file writers and the JSON builders of the data
 * format (density functions, surface rules). Every file is MSM's own, written from the data
 * format of both targets; vanilla content is named by id only.
 */
import type { Json, OutputFile, TargetFacts, WorldDesignerFacts } from '@msm/plugin-api';
import { dataPath, splitResourceLocation } from '../lowering/paths';
import type { WorldDesignData } from './types';

export type JsonObject = { [key: string]: Json };
export type Range = readonly [number, number];

/** The overworld's height range, as the Make a world flows write it. */
export const OVERWORLD_MIN_Y = -64;
export const OVERWORLD_HEIGHT = 384;
/** The sea level of the Make a world flows, and of a design that names none. */
export const DEFAULT_SEA_LEVEL = 63;
/** The rock a design starts as when it names none. */
export const DEFAULT_ROCK = 'minecraft:stone';

/** One design being lowered. */
export interface DesignContext {
  /** The design's element id, the World Type's id. */
  readonly id: string;
  readonly namespace: string;
  readonly path: string;
  readonly target: TargetFacts;
  readonly designer: WorldDesignerFacts;
  readonly design: WorldDesignData;
  /** `<ns>:<path>/<name>`: an id under the design's own folder. */
  own(name: string): string;
  /** `<ns>:<path>/noise/<name>`: a noise id, fixed whatever the controls say (ADR 0139 D2). */
  noise(name: string): string;
  /** A file of a worldgen registry under the design's folder (`name` below `<path>/`). */
  worldgen(registry: string, name: string, contents: Json): OutputFile;
}

/**
 * The context of one design.
 *
 * @throws {@link WorldgenLoweringError} If `id` is not a valid resource location.
 */
export function designContext(
  id: string,
  design: WorldDesignData,
  target: TargetFacts,
  designer: WorldDesignerFacts,
): DesignContext {
  const { namespace, path } = splitResourceLocation(id);
  const own = (name: string): string => `${namespace}:${path}/${name}`;
  return {
    id,
    namespace,
    path,
    target,
    designer,
    design,
    own,
    noise: (name) => own(`noise/${name}`),
    worldgen: (registry, name, contents) => ({
      path: dataPath(target, 'worldgen', namespace, `${path}/${name}`, registry),
      contents,
      layer: 'datapack',
      schema: `resource:worldgen/${registry}`,
    }),
  };
}

/** Rounds a value for the files (four decimals keep them short and stable, as the flows do). */
export const round = (value: number): number => Math.round(value * 10000) / 10000;

// --- density functions -------------------------------------------------------------------------

export const add = (left: Json, right: Json): JsonObject => ({
  type: 'minecraft:add',
  left,
  right,
});
export const mul = (left: Json, right: Json): JsonObject => ({
  type: 'minecraft:mul',
  left,
  right,
});
export const min = (left: Json, right: Json): JsonObject => ({
  type: 'minecraft:min',
  left,
  right,
});
export const max = (left: Json, right: Json): JsonObject => ({
  type: 'minecraft:max',
  left,
  right,
});
export const abs = (input: Json): JsonObject => ({ type: 'minecraft:abs', input });
export const clamp = (input: Json, low: number, high: number): JsonObject => ({
  type: 'minecraft:clamp',
  input,
  min: low,
  max: high,
});
export const noiseAt = (noise: string, xzScale: number, yScale: number): JsonObject => ({
  type: 'minecraft:noise',
  noise,
  xz_scale: xzScale,
  y_scale: yScale,
});
/** A `minecraft:gradient` along y, clamped at both ends. */
export const gradientY = (y0: number, v0: number, y1: number, v1: number): JsonObject => ({
  type: 'minecraft:gradient',
  axis: 'y',
  from_coordinate: y0,
  from_value: round(v0),
  to_coordinate: y1,
  to_value: round(v1),
});
/** The land's slope: `surface` is where it crosses 0, `scale` blocks a density unit. */
export const slope = (surface: number, scale: number, minY: number, maxY: number): JsonObject =>
  gradientY(minY, (surface - minY) / scale, maxY, (surface - maxY) / scale);

/** A noise file: its lowest octave and one weight per octave. */
export const noiseFile = (octave: number, amplitudes: readonly number[]): JsonObject => ({
  base_octave: octave,
  octave_count: amplitudes.length,
  amplitude_modifiers: [...amplitudes],
});

// --- surface rules -----------------------------------------------------------------------------

export const block = (id: string): JsonObject => ({ type: 'minecraft:block', result_state: id });
export const when = (condition: Json, then: Json): JsonObject => ({
  type: 'minecraft:condition',
  if_true: condition,
  then_run: then,
});
export const sequence = (rules: Json[]): JsonObject => ({
  type: 'minecraft:sequence',
  sequence: rules,
});
export const stoneDepth = (
  addSurfaceDepth: boolean,
  secondary: number,
  surfaceType: 'floor' | 'ceiling' = 'floor',
): JsonObject => ({
  type: 'minecraft:stone_depth',
  offset: 0,
  surface_type: surfaceType,
  add_surface_depth: addSurfaceDepth,
  secondary_depth_range: secondary,
});
export const ABOVE_WATER: JsonObject = {
  type: 'minecraft:water',
  offset: -1,
  surface_depth_multiplier: 0,
  add_stone_depth: false,
};
export const yAbove = (y: number): JsonObject => ({
  type: 'minecraft:y_above',
  anchor: { absolute: y },
  surface_depth_multiplier: 0,
  add_stone_depth: false,
});
/**
 * Bedrock at the floor, written in the rule itself as the Make a world flows write it (a
 * vertical gradient over the bottom five layers). A design of its own names the target's bedrock
 * floor rule by id instead (`designer.bedrockFloorRule`, `land-msm.ts`).
 */
export const INLINE_BEDROCK: JsonObject = when(
  {
    type: 'minecraft:vertical_gradient',
    random_name: 'minecraft:bedrock_floor',
    true_at_and_below: { above_bottom: 0 },
    false_at_and_above: { above_bottom: 5 },
  },
  block('minecraft:bedrock'),
);

/**
 * Noise settings with only the fields the target lists (`designer.noiseSettingsFields`: the newer
 * target has no `default_block`), in the order written.
 */
export function noiseSettings(ctx: DesignContext, fields: JsonObject): JsonObject {
  const allowed = new Set(ctx.designer.noiseSettingsFields);
  return Object.fromEntries(Object.entries(fields).filter(([key]) => allowed.has(key)));
}

/**
 * A noise router with exactly the target's fields (`designer.routerFields`), each 0 unless
 * `fields` names it, in the flows' order (the files are written with sorted keys anyway).
 */
export function router(ctx: DesignContext, fields: JsonObject): JsonObject {
  const out: JsonObject = {};
  for (const name of ROUTER_ORDER) if (ctx.designer.routerFields.includes(name)) out[name] = 0;
  for (const name of ctx.designer.routerFields) if (!(name in out)) out[name] = 0;
  for (const [name, value] of Object.entries(fields)) {
    if (ctx.designer.routerFields.includes(name)) out[name] = value;
  }
  return out;
}

const ROUTER_ORDER = [
  'temperature',
  'vegetation',
  'continents',
  'erosion',
  'depth',
  'ridges',
  'chunk_surface_level',
  'final_density',
];

/**
 * Minecraft's Nether and End by id: the stems of every World Type a design made before part 2,
 * and of a design whose `nether` or `end` is absent or Minecraft's (ADR 0139 D16, D17).
 */
export const VANILLA_NETHER: JsonObject = {
  type: 'minecraft:the_nether',
  generator: {
    type: 'minecraft:noise',
    settings: 'minecraft:nether',
    biome_source: { type: 'minecraft:multi_noise', preset: 'minecraft:nether' },
  },
};
export const VANILLA_END: JsonObject = {
  type: 'minecraft:the_end',
  generator: {
    type: 'minecraft:noise',
    settings: 'minecraft:end',
    biome_source: { type: 'minecraft:the_end' },
  },
};

/** The overworld of a world preset: a noise generator on `settings` with `biomeSource`. */
export const noiseOverworld = (
  type: string,
  settings: string,
  biomeSource: JsonObject,
): JsonObject => ({
  type,
  generator: { type: 'minecraft:noise', settings, biome_source: biomeSource },
});

/** What one kind of land lowers to: its files and the overworld of the world preset. */
export interface LandFiles {
  /** Noise settings, density functions, noises, an own dimension type, in a fixed order. */
  readonly files: OutputFile[];
  readonly overworld: JsonObject;
}
