/**
 * The older built-in targets (`support: 'older'`, ADR 0158 A2) as the renderer build lists them:
 * each package's `./identity` imported statically (plain data, in first paint) and its full module
 * only through `import()`, so it lands in a chunk of its own that loads on first use. Never import
 * an older target's full module statically here or anywhere the renderer reaches, or the chunk
 * folds back into first paint. Newest first, the same ids as `older-bundles.ts`.
 *
 * An entry reads:
 *
 * ```ts
 * { identity: olderIdentity, load: () => import('@msm/target-mc-<version>') }
 * ```
 */

import { identity as mc_1_21_11 } from '@msm/target-mc-1.21.11/identity';
import type { OlderTargetSource } from './registry';

/** The older targets by identity with their loaders, newest first. */
export const OLDER_SOURCES: readonly OlderTargetSource[] = [
  { identity: mc_1_21_11, load: () => import('@msm/target-mc-1.21.11') },
];
