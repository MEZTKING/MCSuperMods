/**
 * How the renderer asks the scripting service to check a script against the Paper typings (ADR
 * 0144 A8, B1109): `scripting.check(source, name, PAPER_TYPINGS_REQUEST)`.
 *
 * The Paper typings (`msm-runtime-paper.d.ts`, the part of the Script API the Paper runtime's
 * script host has) stay in the main process with the TypeScript engine, which holds them beside
 * the curated lib files; the renderer sends this name where it otherwise sends the text of
 * `msm-runtime.d.ts`, so neither the text nor its generator is in the renderer.
 *
 * @packageDocumentation
 */

/** The `typings` argument that stands for the engine's own Paper typings. */
export const PAPER_TYPINGS_REQUEST = 'msm-runtime-paper.d.ts';
