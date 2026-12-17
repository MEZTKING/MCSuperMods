/**
 * The Bedrock starters' bundles in the browser: not loaded until a starter or its example is
 * first built (`index.ts` imports `bundles.ts` then); the `browser` target of the package
 * import `#bedrock-starters` (B1440).
 *
 * @packageDocumentation
 */

import type { BEDROCK_BUNDLES } from './bundles';

/** Nothing at first: `index.ts` loads the bundles on the first build. */
export const eagerBedrockBundles: typeof BEDROCK_BUNDLES | null = null;
