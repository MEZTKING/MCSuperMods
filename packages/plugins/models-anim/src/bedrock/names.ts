/**
 * The geometry and animation names an add-on gives the mod's models and animation sets (ADR 0155
 * D10, A8), unique in the add-on: Bedrock identifiers hold no dot, so `geometry.<ns>.<name>` and
 * `animation.<ns>.<set>.<key>` never meet another model's or set's. `@msm/plugin-entities` names
 * them from a mob's client entity by the same lines (its `src/bedrock/names.ts`); both plugins'
 * tests pin the same answers.
 */

/** A namespaced id split at its first colon; a bare path takes `minecraft`, as Java reads it. */
export function splitId(id: string): { namespace: string; path: string } {
  const colon = id.indexOf(':');
  return colon < 0
    ? { namespace: 'minecraft', path: id }
    : { namespace: id.slice(0, colon), path: id.slice(colon + 1) };
}

/**
 * The geometry name of a model's `index`-th geometry: `geometry.<namespace>.<name>`, then
 * `.<index>` after the first.
 */
export function geometryName(modelBedrockId: string, index = 0): string {
  const { namespace, path } = splitId(modelBedrockId);
  return `geometry.${namespace}.${path}${index === 0 ? '' : `.${index}`}`;
}

/** The name of the animation `key` of an animation set: `animation.<namespace>.<set>.<key>`. */
export function animationName(setBedrockId: string, key: string): string {
  const { namespace, path } = splitId(setBedrockId);
  return `animation.${namespace}.${path}.${key}`;
}
