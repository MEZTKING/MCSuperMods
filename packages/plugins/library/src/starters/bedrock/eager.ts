/**
 * The Bedrock starters' bundles where they are loaded from the start (Node: tests, tools, the
 * app's main process); the `default` target of the package import `#bedrock-starters`
 * (`index.ts`, B1440), as `#contraption-blocks` is for the showroom. The browser gets `lazy.ts`,
 * so the bundles stay out of the window's first paint and load on a starter's first build.
 *
 * @packageDocumentation
 */

import { BEDROCK_BUNDLES } from './bundles';

/** The five bundles by slug, there from the start. */
export const eagerBedrockBundles: typeof BEDROCK_BUNDLES | null = BEDROCK_BUNDLES;
