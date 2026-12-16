/**
 * `@msm/targets`: aggregator over every built-in Minecraft version target (ADR 0013).
 *
 * Tests and the app's main process use this package so they never name a specific version
 * package. Shipped plugin and exporter code must not import it (Biome override); they receive
 * a `Target` from the host instead.
 *
 * This is the **complete** build (ADR 0158 A2): every target, older ones included, is imported
 * whole and listed from the start. It serves Node: tools, tests, the app's main process. The
 * renderer and its workers resolve `renderer.ts` instead (the package's `browser` export
 * condition), which lists an older target by its identity and loads it on first use; both builds
 * export the same names with the same types (`test/builds.test.ts`).
 *
 * No `node:` imports here: callers inject their own file reader.
 */

import type { TargetFacts } from '@msm/plugin-api';
import { CURRENT_BUNDLES } from './current';
import { OLDER_BUNDLES } from './older-bundles';
import { createTargetRegistry, factsOf, type TargetBundle, type TargetIdentity } from './registry';

export {
  CHANGE_SET_VENDORED_KEYS,
  type ChangeSetVendoredKey,
  readVendoredJson,
  type TargetBundle,
  type TargetIdentity,
  type VendoredKey,
} from './registry';

const registry = createTargetRegistry(
  [...CURRENT_BUNDLES, ...OLDER_BUNDLES].map((bundle) => ({ bundle })),
);

/**
 * Every built-in target, current ones newest first (by `mcVersion`), snapshots included, then the
 * older ones (`support: 'older'`) newest first.
 */
export const builtInTargets: readonly TargetBundle[] = Object.freeze(registry.list());

/** The built-in targets whose `channel` is `release`, in the order of `builtInTargets`. */
export const releaseTargets: readonly TargetBundle[] = Object.freeze(
  builtInTargets.filter((bundle) => bundle.target.channel === 'release'),
);

/**
 * Every built-in target's identity, in the order of `builtInTargets`: what a version picker lists
 * (ADR 0158 A2). The same in both builds.
 */
export const targetChoices: readonly TargetIdentity[] = Object.freeze(registry.choices);

/**
 * The id of the newest current release target, used for new projects (ADR 0037 D4, ADR 0158 D3):
 * snapshot targets are offered but never the default, and an older target never is.
 */
export const defaultTargetId: string = registry.defaultId;

/** The built-in bundle whose `target.id` is `id`, or `undefined`. */
export function targetById(id: string): TargetBundle | undefined {
  return registry.byId(id);
}

/**
 * The built-in bundle `id`, loading it on first use (ADR 0158 A2); `undefined` for an id no
 * built-in target has. In this build every target is loaded, so it resolves at once.
 */
export function loadTarget(id: string): Promise<TargetBundle | undefined> {
  return registry.load(id);
}

/**
 * The facts of the built-in target `id` without its hooks (`javaProject`, `loadJavaProject`,
 * `migrateFrom`, `migrateTo`, `convertLowered`, `loadChanges`), or `undefined`. The result is
 * plain data, so it survives `structuredClone` (and `postMessage` to a worker); a fresh object on
 * every call.
 */
export function targetFacts(id: string): TargetFacts | undefined {
  return factsOf(registry.byId(id));
}
