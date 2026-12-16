/**
 * The project setting that names a mod's loaders (ADR 0159 D6), in a module of its own so code
 * that only writes the setting (the window's New project) does not carry `loaders.ts`' reader.
 *
 * @packageDocumentation
 */

/** The project setting that names the loaders. */
export const LOADERS_SETTING = 'msm.loaders';
