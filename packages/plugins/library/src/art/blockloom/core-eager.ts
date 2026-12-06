/**
 * The core where it is loaded from the start (Node: tests, tools, the app's main process); the
 * `default` target of the package import `#blockloom-core` (`core.ts`).
 *
 * @packageDocumentation
 */

import * as core from '@blockloom/core';

/** The vendored core, there from the start. */
export const eagerBlockloomCore: typeof core | null = core;
