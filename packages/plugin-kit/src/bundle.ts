/**
 * Runs a built plugin bundle (`main.js`) the way the app's worker starts it: the classic script
 * runs once and hands its plugin to `defineMsmPlugin`. Here it runs in a fresh `node:vm` context
 * holding only the language, text coding and timers (no network, storage, files or `process`),
 * which keeps a test or a check from reaching what the app's sandbox would refuse. The vm is not
 * a security boundary: run only bundles you would run yourself.
 *
 * @packageDocumentation
 */

import { runInNewContext } from 'node:vm';

/** A bundle that did not hand over a plugin. */
export class BundleError extends Error {
  /** @param message - What went wrong. */
  constructor(message: string) {
    super(message);
    this.name = 'BundleError';
  }
}

/**
 * Runs `code` and returns the object it passed to `defineMsmPlugin`.
 *
 * @param code - The bundle's text.
 * @param filename - Its name in stack traces.
 * @throws {@link BundleError} when the bundle throws, never calls `defineMsmPlugin`, calls it
 * twice or passes something that is not an object.
 */
export function loadBundle(code: string, filename = 'main.js'): Record<string, unknown> {
  let plugin: unknown;
  let calls = 0;
  const sandbox: Record<string, unknown> = {
    TextEncoder,
    TextDecoder,
    Uint8Array,
    URL,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    queueMicrotask,
    structuredClone,
    console,
    defineMsmPlugin(candidate: unknown) {
      calls += 1;
      if (calls > 1) throw new Error('defineMsmPlugin may be called once.');
      plugin = candidate;
    },
  };
  try {
    runInNewContext(code, sandbox, { filename });
  } catch (error) {
    throw new BundleError(
      `The bundle threw when it started: ${
        // The error may come from the vm's own realm, where it is no `Error` of this one.
        typeof error === 'object' && error !== null && 'message' in error
          ? String(error.message)
          : String(error)
      }`,
    );
  }
  if (calls === 0 || typeof plugin !== 'object' || plugin === null) {
    throw new BundleError('The bundle never called defineMsmPlugin with a plugin object.');
  }
  return plugin as Record<string, unknown>;
}
