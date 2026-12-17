/**
 * The first step to the Bedrock Studios' chunk (B1438): a module with no imports of its own, so
 * the first paint's loader of it names one file, and the list of files `chunk.tsx` needs lives
 * here, in a lazy chunk.
 *
 * @packageDocumentation
 */

/** Loads the chunk's component. */
export const load = () => import('./chunk').then((m) => ({ default: m.BedrockStudio }));
