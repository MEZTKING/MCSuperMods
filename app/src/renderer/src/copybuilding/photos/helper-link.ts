/**
 * The AI helper's controller as From photos reaches it (B1127). The window holds one
 * `AiController` (`App.tsx`), which the Copy a building dialog is not given; the window links it
 * here once, lazily: `void import('./copybuilding/photos/helper-link').then((link) =>
 * link.linkPhotoHelper(aiController))`. Until it is linked, **Read my photos** says the helper is
 * not available here and the plan editor is made by hand.
 *
 * @packageDocumentation
 */

import type { AiController } from '../../components/ai/ai-controller';

let linked: AiController | null = null;

/** Links (or, with `null`, unlinks) the window's AI helper. */
export function linkPhotoHelper(controller: AiController | null): void {
  linked = controller;
}

/** The linked AI helper, or `null`. */
export function photoHelper(): AiController | null {
  return linked;
}
