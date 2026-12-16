/**
 * `@msm/target-mc-26.4`: Minecraft Java 26.4 (the release of 2026-12-08, re-pinned from
 * 26.4-snapshot-7 on 2026-12-10, B1210) version facts and vendored data locations.
 */

import { target } from './target';

// The building facts (ADR 0145 D8, plugin API 1.44.0) load on first use, in a chunk of their own.
// The hook is set here and is not enumerable: hosts copy a target's facts by spreading it and
// cloning the rest (`targetFacts`), which a function member would break. A bundle built for a
// browser window (Vite's `import.meta.env.SSR` is false there) leaves the hook and its chunk
// out: buildings are read and written outside the window (ADR 0145 D10).
if ((import.meta as { env?: { SSR?: boolean } }).env?.SSR !== false) {
  Object.defineProperty(target, 'loadBuildingFacts', {
    value: () => import('./building-facts/index').then((module) => module.loadBuildingFacts()),
  });
  // The conversion facts (ADR 0146 A9, plugin API 1.46.0): the same way, for the same reasons.
  Object.defineProperty(target, 'loadConversionFacts', {
    value: () => import('./conversion-facts/index').then((module) => module.loadConversionFacts()),
  });
  // The Bedrock add-on facts (ADR 0155 D5, plugin API 1.52.0): the same way, beside the tables
  // they are read with; the export's assembler runs outside the window (D8), which hands the
  // facts to the window's Bedrock lowerings.
  Object.defineProperty(target, 'loadBedrockAddonFacts', {
    value: () =>
      import('./bedrock-addon-facts/index').then((module) => module.loadBedrockAddonFacts()),
  });
}
// The preview facts (ADR 0147 D16, plugin API 1.47.0): the same way, in every bundle, as Try it
// runs in the window.
Object.defineProperty(target, 'loadPreviewFacts', {
  value: () =>
    import('./preview-facts/index').then((module) =>
      module.loadPreviewFacts(target.blocks?.soundSetEvents ?? {}),
    ),
});
// The pack history (ADR 0151 D15, plugin API 1.50.0): the same way, in every bundle, as the
// window maps a brought-in pack.
Object.defineProperty(target, 'loadPackHistory', {
  value: () => import('./pack-history').then((module) => module.loadPackHistory()),
});

// The NeoForge facts (ADR 0159 D1, plugin API 1.55.0): the same way, in every bundle, as the
// window's NeoForge instances read them; `target.neoforge` holds only their channel.
Object.defineProperty(target, 'loadNeoForgeFacts', {
  value: () => import('./neoforge-facts').then((module) => module.loadNeoForgeFacts()),
});

export { target } from './target';
export { vendored } from './vendored';
export default target;
