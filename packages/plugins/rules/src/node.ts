/**
 * `@msm/plugin-rules` as an unbundled run loads it (the package's `node` export condition: the
 * tests, the tools, a headless export): the same names as `index.ts`, with the compiler
 * evaluated at once, so the expander answers synchronously from the start. A bundled app takes
 * `index.ts` and loads the compiler through `loadRulesCompiler()` (ADR 0144 A10).
 *
 * The hand-over is `expand-now.ts` calling `registerRulesCompiler` when it is evaluated: the one
 * top-level side effect of the package, which is why `package.json` names this module and
 * `expand-now.ts` under `sideEffects` and nothing else.
 */
export { expandRules } from './expand-now';
export * from './index';
export { default } from './index';
