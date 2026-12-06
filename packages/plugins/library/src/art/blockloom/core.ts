/**
 * Where the library finds the vendored `@blockloom/core` (ADR 0135, amended by B954): the core
 * is not imported statically by the drawing code, so the app's first paint does not carry it.
 *
 * - In Node (the library's and the exporters' tests, the tools, the app's main process) the
 *   package import `#blockloom-core` resolves to `core-eager.ts`, which imports the core
 *   statically: it is there from the start and every drawing function is synchronous, as
 *   before.
 * - In a browser build (the app's renderer, which resolves with the `browser` condition) it
 *   resolves to `core-lazy.ts`: the core is fetched by {@link loadArt} the first time a picture
 *   is drawn. The library's starters and examples wait for it in their `build`, which hosts
 *   always await; the app awaits it before it draws a picture itself.
 *
 * Drawing before the core is there throws a sentence naming {@link loadArt}. Working out a
 * starter's or example's kinds (`requiresKinds`, {@link whileProbing}) draws nothing, so it
 * never needs the core.
 *
 * @packageDocumentation
 */

import type * as BlockloomCoreModule from '@blockloom/core';
import { eagerBlockloomCore } from '#blockloom-core';

/** The vendored core's module, as its `index.js` exports it. */
export type BlockloomCore = typeof BlockloomCoreModule;

let loaded: BlockloomCore | null = eagerBlockloomCore;
let loading: Promise<void> | null = null;

/** Whether the core is there, so a picture can be drawn at once. */
export function artLoaded(): boolean {
  return loaded !== null;
}

/**
 * Fetches the core once (at once where it is already there). A failed fetch is tried again on
 * the next call.
 */
export function loadArt(): Promise<void> {
  if (loaded !== null) return Promise.resolve();
  if (loading === null) {
    loading = import('@blockloom/core').then(
      (module) => {
        loaded = module;
      },
      (error: unknown) => {
        loading = null;
        throw error;
      },
    );
  }
  return loading;
}

/** The core, or a thrown sentence when it is not loaded yet. */
export function blockloomCore(): BlockloomCore {
  if (loaded === null) {
    throw new Error('Blockloom is not loaded yet: await loadArt() before drawing a picture.');
  }
  return loaded;
}

let probing = 0;

/**
 * Runs `run` while the library works out kinds (`requiresKinds`): pictures drawn meanwhile are
 * their slot's placeholder, so nothing needs the core and nothing is drawn for nothing. Only
 * the bundle's elements are read from such a build.
 */
export function whileProbing<T>(run: () => T): T {
  probing += 1;
  try {
    return run();
  } finally {
    probing -= 1;
  }
}

/** Whether the library is working out kinds ({@link whileProbing}). */
export function isProbing(): boolean {
  return probing > 0;
}

/**
 * A bundle builder that waits for the core first when it is not there (a browser build before
 * the first picture), and otherwise (Node, a loaded core, or while probing) builds at once.
 */
export function withArt<C, R>(build: (context: C) => R): (context: C) => R | Promise<R> {
  return (context) =>
    loaded !== null || probing > 0 ? build(context) : loadArt().then(() => build(context));
}
