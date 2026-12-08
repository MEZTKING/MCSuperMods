/**
 * The showroom's block lists where they are loaded from the start (Node: tests, tools, the app's
 * main process); the `default` target of the package import `#contraption-blocks`
 * (`contraption.ts`, B1081). The browser gets `blocks-lazy.ts`, so the lists stay out of the
 * app's first paint and load on a contraption's first build.
 *
 * @packageDocumentation
 */

import { CONTRAPTION_BLOCKS } from './blocks/index';
import type { ContraptionBlock } from './contraption';

/** Every contraption's block list by name, there from the start. */
export const eagerContraptionBlocks: Readonly<Record<string, readonly ContraptionBlock[]>> | null =
  CONTRAPTION_BLOCKS;
