/**
 * Helpers shared by the worldgen templates.
 */
import type { ElementTemplate, Json, TargetFacts, TemplateContext } from '@msm/plugin-api';

/** Picker categories (ADR 0022 D9). */
export const BIOMES = 'Biomes';
export const FEATURES = 'Features';
export const DIMENSIONS = 'Dimensions';
export const ADVANCED = 'Worldgen (advanced)';

/**
 * A template whose data does not depend on the context.
 *
 * @param fields - Everything but `data`.
 * @param data - The starting data; deep-copied on every call.
 */
export function fixed(fields: Omit<ElementTemplate, 'data'>, data: Json): ElementTemplate {
  return { ...fields, data: () => structuredClone(data) };
}

/**
 * A template whose data names the new element's own id as a placeholder reference, for
 * example a placed feature whose `feature` starts as its own id. Ids are unique across kinds,
 * so the user points that reference at the real element (the template description says so).
 *
 * @param fields - Everything but `data`.
 * @param build - Builds the data from the new element's id.
 */
export function ownId(
  fields: Omit<ElementTemplate, 'data'>,
  build: (id: string) => Json,
): ElementTemplate {
  return { ...fields, data: (context: TemplateContext) => build(context.id) };
}

/**
 * Whether `target` reads the current formats as they are: false on an older version
 * (`support: 'older'`, ADR 0158 A5), whose converter refuses a template written in a form only
 * the current versions have (a 26.x cave carver), so such a template is offered on the current
 * versions only. A patch spread with `trapezoid` comes as an older version's `random_patch`
 * (B1377d).
 */
export const readsCurrentFormats = (target: TargetFacts): boolean => target.support !== 'older';

/**
 * Whether `target`'s game reads the world generation folder `registry` (`folders.dataSince`,
 * ADR 0158 A4): block state providers, material conditions and material rules as files of their
 * own are new in 26.x.
 */
export const hasWorldgenFolder =
  (registry: 'block_state_provider' | 'material_condition' | 'material_rule') =>
  (target: TargetFacts): boolean =>
    target.folders.dataSince?.[`worldgen/${registry}`] !== undefined;
