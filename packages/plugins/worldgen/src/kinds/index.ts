/**
 * Element kinds contributed by `@msm/plugin-worldgen` (ADR 0022 D4): one kind per worldgen
 * registry, id `minecraft:<registry>`, schema `resource:<registry>`, kind-folder `<registry>`.
 * Each lowers 1:1 to a JSON file: `dimension` under `target.folders.data.dimension`, the others
 * under `target.folders.data.worldgen` plus the registry name after `worldgen/`.
 */
import type { ElementKind, TargetFacts } from '@msm/plugin-api';
import { MSM_SCHEMA_REFS } from '@msm/schemas';
import { lowerWorldDesignLazily } from '../design/lazy';
import { WORLD_DESIGN_KIND_ID } from '../design/types';
import { lowerJsonData } from '../lowering/json-data';
import { WORLD_DESIGN_BLANK, WORLDGEN_DEFAULTS } from './defaults';
import { noiseSettingsFor } from './per-target';
import { kindId, WORLDGEN_PREFIX, WORLDGEN_REGISTRIES, type WorldgenRegistry } from './registries';

export {
  VANILLA_END,
  VANILLA_NETHER,
  VANILLA_OVERWORLD,
  WORLD_DESIGN_BLANK,
} from './defaults';
export { noiseSettingsFor, noiseSettingsHaveDefaultBlock } from './per-target';
export {
  kindId,
  TIER_A_REGISTRIES,
  TIER_B_REGISTRIES,
  WORLDGEN_REGISTRIES,
  type WorldgenRegistry,
} from './registries';

/**
 * The registries the preview panel draws as a live world map (ADR 0119 D7, B582): dimensions
 * and world presets by themselves, the rest inside a world that uses them (the panel's "Seen
 * in"). The climate map is a tab of that view.
 */
export const WORLDGEN_MAP_REGISTRIES: readonly WorldgenRegistry[] = Object.freeze([
  'dimension',
  'worldgen/world_preset',
  'worldgen/noise_settings',
  'worldgen/biome',
  'worldgen/multi_noise_biome_source_parameter_list',
  'worldgen/flat_level_generator_preset',
  'worldgen/material_rule',
  'worldgen/material_condition',
]);

/**
 * The rest of the worldgen kinds the preview panel draws live (ADR 0119 D7, B585), also as
 * `previewKind: 'worldgen_map'` (the panel's map picks the view by the element's kind): a
 * **Value map** for density functions and noises, a **Scatter** of flat land for features, placed
 * features and block state providers, and for carvers a **Side cut** of a world that uses them,
 * carved about right (ADR 0139 D19, D20; B1037, closing ADR 0119's limit WL4 for caves and
 * canyons).
 */
export const WORLDGEN_VALUE_REGISTRIES: readonly WorldgenRegistry[] = Object.freeze([
  'worldgen/density_function',
  'worldgen/noise',
]);

/** See {@link WORLDGEN_VALUE_REGISTRIES}: the kinds drawn as a Scatter. */
export const WORLDGEN_SCATTER_REGISTRIES: readonly WorldgenRegistry[] = Object.freeze([
  'worldgen/feature',
  'worldgen/placed_feature',
  'worldgen/block_state_provider',
]);

/** Every registry with a live view in the preview panel (B582's maps and B585's views). */
export const WORLDGEN_PREVIEW_REGISTRIES: readonly WorldgenRegistry[] = Object.freeze([
  ...WORLDGEN_MAP_REGISTRIES,
  ...WORLDGEN_VALUE_REGISTRIES,
  ...WORLDGEN_SCATTER_REGISTRIES,
  'worldgen/carver',
]);

/**
 * The world generation registries whose folder only some targets have (`folders.dataSince`,
 * plugin API 1.54.0, ADR 0158 A4): new in 26.x as files of their own.
 */
export const VERSIONED_WORLDGEN_REGISTRIES = Object.freeze([
  'worldgen/block_state_provider',
  'worldgen/material_condition',
  'worldgen/material_rule',
] as const satisfies readonly WorldgenRegistry[]);

/**
 * Creates the kind of one registry.
 *
 * @param registry - One of {@link WORLDGEN_REGISTRIES}.
 * @returns The element kind.
 */
export function worldgenKind(registry: WorldgenRegistry): ElementKind {
  // Noise settings also get `defaultDataFor` (ADR 0036 D8): `defaultData` keeps the shape
  // with `default_block` for hosts that do not call it.
  const schema = `resource:${registry}`;
  const versioned = (VERSIONED_WORLDGEN_REGISTRIES as readonly string[]).includes(registry);
  const lower: ElementKind['lower'] = registry.startsWith(WORLDGEN_PREFIX)
    ? (element, target) =>
        // A folder only some targets have (ADR 0158 A4): no file on a target whose game does not
        // read it; `msm.datapack.not-in-this-version` says why.
        versioned &&
        target.folders.dataSince?.[registry as (typeof VERSIONED_WORLDGEN_REGISTRIES)[number]] ===
          undefined
          ? []
          : lowerJsonData(
              element,
              target,
              'worldgen',
              schema,
              registry.slice(WORLDGEN_PREFIX.length),
            )
    : (element, target) => lowerJsonData(element, target, 'dimension', schema);
  return {
    id: kindId(registry),
    // ADR 0156 D2: ids unique within the kind's registry, not across the project.
    idSpaces: [registry],
    schema,
    folder: registry,
    defaultData: structuredClone(WORLDGEN_DEFAULTS[registry]),
    ...(registry === 'worldgen/noise_settings'
      ? {
          defaultDataFor: (target: TargetFacts) =>
            noiseSettingsFor(WORLDGEN_DEFAULTS[registry], target),
        }
      : {}),
    ...(WORLDGEN_PREVIEW_REGISTRIES.includes(registry) ? { previewKind: 'worldgen_map' } : {}),
    bedrockSupport: 'none',
    lower,
  };
}

/** Every kind this plugin contributes, tier A then tier B. */
export const worldgenKinds: readonly ElementKind[] = Object.freeze(
  WORLDGEN_REGISTRIES.map(worldgenKind),
);

/**
 * `msm:world_design` (ADR 0139 D1): one World Type as the World designer's plain values
 * (`::msm::world_design::WorldDesign`), kind-folder `world_design`. Its live view is the world map
 * (`previewKind: 'worldgen_map'`, ADR 0139 D12) over its lowered files; its Studio is the World
 * designer (B926). New designs start as the Blank preset. It lowers itself to every file of the
 * World Type (`../design/`), loaded by `import()` on the first lowering (`../design/lazy.ts`,
 * B1034b), so the recipes stay out of the app's first paint.
 */
export const worldDesignKind: ElementKind = {
  id: WORLD_DESIGN_KIND_ID,
  schema: MSM_SCHEMA_REFS.worldDesign,
  folder: 'world_design',
  defaultData: structuredClone(WORLD_DESIGN_BLANK),
  previewKind: 'worldgen_map',
  bedrockSupport: 'none',
  lower: lowerWorldDesignLazily,
};

/** The kind of `registry`. */
export function kindFor(registry: WorldgenRegistry): ElementKind {
  const kind = worldgenKinds.find((entry) => entry.id === kindId(registry));
  if (kind === undefined) throw new Error(`No worldgen kind for ${registry}.`);
  return kind;
}
