/**
 * `@msm/targets`, the **renderer** build (ADR 0158 A2): what the renderer and its workers resolve
 * through the package's `browser` export condition, never Node (vitest's Node runs, tools and the
 * app's main process take `index.ts`, the complete build). It exports the same names with the same
 * types as `index.ts` (`test/builds.test.ts`).
 *
 * The current targets are imported whole and loaded from the start. An older target
 * (`support: 'older'`) is in first paint by its identity only (`older-sources.ts`): its full module
 * loads through `loadTarget`, and until then `builtInTargets`, `releaseTargets`, `targetById` and
 * `targetFacts` do not answer it. `targetChoices` lists every target from the start, and
 * `defaultTargetId` is never an older one. `builtInTargets` and `releaseTargets` are live bindings:
 * a module that imports them sees the loaded target after `loadTarget` resolves, but a copy taken
 * earlier does not.
 */

import type { TargetFacts } from '@msm/plugin-api';
import { CURRENT_BUNDLES } from './current';
import { OLDER_SOURCES } from './older-sources';
import { createTargetRegistry, factsOf, type TargetBundle, type TargetIdentity } from './registry';

export {
  CHANGE_SET_VENDORED_KEYS,
  type ChangeSetVendoredKey,
  readVendoredJson,
  type TargetBundle,
  type TargetIdentity,
  type VendoredKey,
} from './registry';

const registry = createTargetRegistry([
  ...CURRENT_BUNDLES.map((bundle) => ({ bundle })),
  ...OLDER_SOURCES,
]);

/**
 * The loaded built-in targets: the current ones newest first from the start, then each older one
 * once `loadTarget` has loaded it. A live binding.
 */
export let builtInTargets: readonly TargetBundle[] = registry.list();

const releasesOf = (bundles: readonly TargetBundle[]): readonly TargetBundle[] =>
  bundles.filter((bundle) => bundle.target.channel === 'release');

/** The loaded built-in targets whose `channel` is `release`, in the same order. A live binding. */
export let releaseTargets: readonly TargetBundle[] = /* @__PURE__ */ releasesOf(builtInTargets);

/**
 * Every built-in target's identity, loaded or not, in the order of the complete build's
 * `builtInTargets`: what a version picker lists.
 */
export const targetChoices: readonly TargetIdentity[] = registry.choices;

/** The id of the newest current release target: never a snapshot, never an older target. */
export const defaultTargetId: string = registry.defaultId;

/** The loaded built-in bundle whose `target.id` is `id`, or `undefined`. */
export function targetById(id: string): TargetBundle | undefined {
  return registry.byId(id);
}

/**
 * The built-in bundle `id`, loading an older target's full module on first use (cached; at once
 * for a loaded target); `undefined` for an id no built-in target has. The promise rejects when the
 * module cannot be loaded, and a later call tries again.
 */
export async function loadTarget(id: string): Promise<TargetBundle | undefined> {
  const bundle = await registry.load(id);
  if (bundle !== undefined && !builtInTargets.includes(bundle)) {
    builtInTargets = registry.list();
    releaseTargets = releasesOf(builtInTargets);
  }
  return bundle;
}

/**
 * The facts of the loaded built-in target `id` without its hooks, or `undefined` (also for an
 * older target not loaded yet). Plain data, a fresh object on every call.
 */
export function targetFacts(id: string): TargetFacts | undefined {
  return factsOf(registry.byId(id));
}
