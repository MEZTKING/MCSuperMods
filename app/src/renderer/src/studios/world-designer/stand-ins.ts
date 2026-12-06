/**
 * MCSuperMods' own stand-ins for the seven Minecraft ids a design of its own names (ADR 0139 D3
 * as amended by B937; finding F2): the bedrock floor rule (`designer.bedrockFloorRule`), the two
 * ore vein rules (`oreVeinRules`) and the four aquifer noises (`aquiferNoises`). A design lowers
 * to those ids unchanged (its files and the game are untouched); only the designer's map, and
 * only when the user's Minecraft files are absent, reads these stand-ins in their place, so a
 * design of its own draws without the Minecraft folder. With the folder the real files are read
 * exactly as before and nothing here is used.
 *
 * Nothing here is Minecraft's data: every number below was chosen by MCSuperMods for the preview
 * (the bedrock floor a plain gradient over the bottom five layers, as the flows write their own;
 * the aquifer noises one or two octaves each; the ore veins ridges of one stand-in noise in a band
 * of heights). The map says so in a note when it draws with them ({@link STAND_IN_NOTE}).
 *
 * The ids come from the target's facts (`worldgen.designer`), never written here.
 */

import type { Target } from '@msm/plugin-api';
import type { WorldgenFileMap } from '../../terrain/client';

/** The note under the map when stand-ins were drawn. */
export const STAND_IN_NOTE =
  "Approximate without your Minecraft folder: the bedrock floor, the ore veins and the water underground are MCSuperMods' stand-ins for Minecraft's own. Set up your Minecraft folder in Settings to draw them as the game makes them.";

/** The folders the stand-ins live in (as the engine's `FOLDERS`). */
const NOISE_FOLDER = 'worldgen/noise';
const RULE_FOLDER = 'worldgen/material_rule';

type JsonObject = { [key: string]: unknown };

const block = (name: string): JsonObject => ({
  type: 'minecraft:block',
  result_state: { Name: name },
});

/** MCSuperMods' bedrock floor: bedrock fading out over the bottom five layers. */
function bedrockFloor(): JsonObject {
  return {
    type: 'minecraft:condition',
    if_true: {
      type: 'minecraft:vertical_gradient',
      random_name: 'msm:stand_in/bedrock_floor',
      true_at_and_below: { above_bottom: 0 },
      false_at_and_above: { above_bottom: 5 },
    },
    then_run: block('minecraft:bedrock'),
  };
}

/** A noise file as the targets write one (the worldgen plugin's `noiseFile`). */
const noiseFile = (octave: number, amplitudes: readonly number[]): JsonObject => ({
  base_octave: octave,
  octave_count: amplitudes.length,
  amplitude_modifiers: [...amplitudes],
});

/** The four aquifer noises' shapes (base octave, amplitudes), MCSuperMods' choice. */
const AQUIFER_SHAPES = {
  barrier: noiseFile(-3, [1]),
  floodedness: noiseFile(-7, [1]),
  spread: noiseFile(-5, [1]),
  lava: noiseFile(-1, [1]),
} as const;

/** One ore vein: ridges of `noise` (where it crosses 0) between `fromY` and `toY`. */
interface VeinShape {
  readonly fromY: number;
  readonly toY: number;
  readonly scale: number;
  readonly ore: string;
  readonly rawOre: string;
  readonly filler: string;
}

/** The two veins in the target's order: the first copper, the second iron (MCSuperMods' choice). */
const VEIN_SHAPES: readonly VeinShape[] = [
  {
    fromY: 0,
    toY: 50,
    scale: 1.5,
    ore: 'minecraft:copper_ore',
    rawOre: 'minecraft:raw_copper_block',
    filler: 'minecraft:granite',
  },
  {
    fromY: -60,
    toY: -8,
    scale: 1.2,
    ore: 'minecraft:deepslate_iron_ore',
    rawOre: 'minecraft:raw_iron_block',
    filler: 'minecraft:tuff',
  },
];

/** An `ore_vein` rule over the stand-in noise `noise`. */
function oreVein(shape: VeinShape, noise: string): JsonObject {
  const ridge = {
    type: 'minecraft:add',
    argument1: 0.3,
    argument2: {
      type: 'minecraft:mul',
      argument1: -6,
      argument2: {
        type: 'minecraft:abs',
        argument: { type: 'minecraft:noise', noise, xz_scale: shape.scale, y_scale: shape.scale },
      },
    },
  };
  return {
    type: 'minecraft:ore_vein',
    density: {
      type: 'minecraft:range_choice',
      // The height itself, as the targets' `gradient` on the y axis.
      input: {
        type: 'minecraft:gradient',
        axis: 'y',
        from_coordinate: -2048,
        from_value: -2048,
        to_coordinate: 2048,
        to_value: 2048,
      },
      min_inclusive: shape.fromY,
      max_exclusive: shape.toY,
      when_in_range: ridge,
      when_out_of_range: 0,
    },
    richness: 0.4,
    filler_gap: -1,
    ore_block: { Name: shape.ore },
    raw_ore_block: { Name: shape.rawOre },
    filler_block: { Name: shape.filler },
    raw_ore_chance: 0.02,
  };
}

type DesignerFacts = NonNullable<Target['worldgen']['designer']>;

/** Whether the designer facts name the seven ids (a hand-made target in a test may not). */
function hasStandInFacts(designer: DesignerFacts | undefined): designer is DesignerFacts {
  return (
    designer !== undefined &&
    typeof designer.bedrockFloorRule === 'string' &&
    Array.isArray(designer.oreVeinRules) &&
    typeof designer.aquiferNoises === 'object' &&
    designer.aquiferNoises !== null
  );
}

/** The seven ids of `target` a design of its own may name, or `[]` without the designer facts. */
export function standInIds(target: Target): string[] {
  const designer = target.worldgen.designer;
  if (!hasStandInFacts(designer)) return [];
  const noises = designer.aquiferNoises;
  return [
    designer.bedrockFloorRule,
    ...designer.oreVeinRules,
    noises.barrier,
    noises.floodedness,
    noises.spread,
    noises.lava,
  ];
}

/** The stand-in files for `target`'s seven ids, as the engine's vanilla map, or `null`. */
export function standInFiles(target: Target): WorldgenFileMap | null {
  const designer = target.worldgen.designer;
  if (!hasStandInFacts(designer)) return null;
  const noises = designer.aquiferNoises;
  const noise: Record<string, unknown> = {
    [noises.barrier]: structuredClone(AQUIFER_SHAPES.barrier),
    [noises.floodedness]: structuredClone(AQUIFER_SHAPES.floodedness),
    [noises.spread]: structuredClone(AQUIFER_SHAPES.spread),
    [noises.lava]: structuredClone(AQUIFER_SHAPES.lava),
  };
  const rules: Record<string, unknown> = { [designer.bedrockFloorRule]: bedrockFloor() };
  designer.oreVeinRules.forEach((id, index) => {
    const shape = VEIN_SHAPES[index] ?? VEIN_SHAPES[VEIN_SHAPES.length - 1];
    // The veins' ridges follow the barrier's stand-in noise (no other id is added).
    if (shape !== undefined) rules[id] = oreVein(shape, noises.barrier);
  });
  return { [NOISE_FOLDER]: noise, [RULE_FOLDER]: rules };
}

/**
 * The stand-in ids the design's lowered files name, in the facts' order: string values equal to
 * an id, anywhere but a `random_name` (a flow preset's own bedrock names the bedrock floor's
 * random by the same text, which is not the rule).
 */
export function standInsNamed(files: WorldgenFileMap, target: Target): string[] {
  const wanted = new Set(standInIds(target));
  if (wanted.size === 0) return [];
  const found = new Set<string>();
  const walk = (value: unknown): void => {
    if (typeof value === 'string') {
      if (wanted.has(value)) found.add(value);
      return;
    }
    if (Array.isArray(value)) {
      for (const entry of value) walk(entry);
      return;
    }
    if (typeof value !== 'object' || value === null) return;
    for (const [key, entry] of Object.entries(value)) {
      if (key !== 'random_name') walk(entry);
    }
  };
  for (const folder of Object.values(files)) for (const json of Object.values(folder)) walk(json);
  return standInIds(target).filter((id) => found.has(id));
}
