/**
 * The project setting that says which Minecraft a mod is made for (ADR 0160 D1), in a module of
 * its own so code that only writes the setting (the window's New project) does not carry
 * `edition.ts`' reader.
 *
 * @packageDocumentation
 */

/** The project setting that names the edition: `"java"`, `"bedrock"` or `"both"`. */
export const EDITION_SETTING = 'msm.edition';
