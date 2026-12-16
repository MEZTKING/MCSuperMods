/**
 * Helpers shared by the data pack templates.
 */
import type { Json, TargetFacts, TemplateContext } from '@msm/plugin-api';

/** The kind's `defaultData` the host passed in, else `fallback`. */
export function kindDefaultOr(context: TemplateContext, fallback: Json): Json {
  return structuredClone(context.kindDefault ?? fallback);
}

/** `<projectNamespace>:root`, the project's root advancement that child templates hang from. */
export function rootAdvancement(context: TemplateContext): string {
  return `${context.projectNamespace}:root`;
}

/**
 * Whether `target` reads the current data formats as they are: false on an older version
 * (`support: 'older'`, ADR 0158 A5), whose own converter refuses a template written in a form
 * only the current versions have (brewing recipes as data, a newer test environment), so such a
 * template is offered on the current versions only.
 */
export const readsCurrentFormats = (target: TargetFacts): boolean => target.support !== 'older';
