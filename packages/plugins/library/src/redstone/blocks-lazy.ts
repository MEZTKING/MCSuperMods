/**
 * The showroom's block lists in the browser: not loaded until a contraption is first built
 * (`contraption.ts` imports `blocks/` then); the `browser` target of the package import
 * `#contraption-blocks` (B1081).
 *
 * @packageDocumentation
 */

import type { ContraptionBlock } from './contraption';

/** Nothing at first: `contraption.ts` loads the lists on the first build. */
export const eagerContraptionBlocks: Readonly<Record<string, readonly ContraptionBlock[]>> | null =
  null;
