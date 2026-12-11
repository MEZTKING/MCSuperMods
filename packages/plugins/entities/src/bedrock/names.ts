/**
 * The Bedrock names a mob's files share with the elements they draw on (ADR 0155 D10 as amended
 * by A8): the identifier of another project element by the facts' rule, and the geometry and
 * animation names `@msm/plugin-models-anim` gives its models and animation sets. The two plugins
 * cannot import each other, so these lines are kept the same as that plugin's
 * `src/bedrock/names.ts`, and both plugins' tests pin the same answers.
 */
import type { BedrockIdentifierFacts } from '@msm/plugin-api';

/** A namespaced id split at its first colon; a bare path takes `minecraft`, as Java reads it. */
export function splitId(id: string): { namespace: string; path: string } {
  const colon = id.indexOf(':');
  return colon < 0
    ? { namespace: 'minecraft', path: id }
    : { namespace: id.slice(0, colon), path: id.slice(colon + 1) };
}

/** The characters Bedrock does not take replaced by the facts' replacement. */
function replaced(text: string, facts: BedrockIdentifierFacts): string {
  let out = '';
  for (const char of text) out += facts.replaced.includes(char) ? facts.replacement : char;
  return out;
}

/**
 * The Bedrock identifier of a project element's Java id, as the host gives it as
 * `BedrockLowerContext.bedrockId`: `ruby_mod:entity/golem` becomes `ruby_mod:entity_golem`.
 */
export function bedrockIdOf(javaId: string, facts: BedrockIdentifierFacts): string {
  const { namespace, path } = splitId(javaId);
  return `${replaced(namespace, facts)}:${replaced(path, facts)}`;
}

/**
 * The geometry name of a model's `index`-th geometry: `geometry.<namespace>.<name>`, then
 * `.<index>` after the first. Bedrock identifiers hold no dot, so no two models share one.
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

/** The name of a mob's generated animation controller. */
export function controllerName(mobBedrockId: string): string {
  const { namespace, path } = splitId(mobBedrockId);
  return `controller.animation.${namespace}.${path}.move`;
}

/**
 * Where a mob's picture lies in the resource pack, without its `.png` (a client entity names its
 * pictures by path): the entity pictures' folder, the namespace, then the Java path without its
 * leading `entity/`. `ruby_mod:entity/golem` becomes `textures/entity/ruby_mod/golem`.
 */
export function entityPicturePath(textureId: string, folder: string): string {
  const { namespace, path } = splitId(textureId);
  const rest = path.startsWith('entity/') ? path.slice('entity/'.length) : path;
  return `${folder}/${namespace}/${rest}`;
}
