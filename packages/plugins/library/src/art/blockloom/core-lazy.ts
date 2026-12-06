/**
 * The core where it is fetched on first use (the app's renderer); the `browser` target of the
 * package import `#blockloom-core` (`core.ts`, `loadArt`).
 *
 * @packageDocumentation
 */

import type * as core from '@blockloom/core';

/** Nothing at the start: `loadArt` fetches the core. */
export const eagerBlockloomCore: typeof core | null = null;
