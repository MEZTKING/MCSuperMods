/**
 * Opening **Bring in a modpack…** (ADR 0151 R3; B1343) from anywhere: File > Bring in a
 * modpack…, the palette, the Modpack Studio's own button, Find online's chip **Modpacks** and
 * the Bring in dialog's refused step for a modpack (B1344's **Open it in the Modpack Studio**).
 * They call {@link openModpackBringIn}; `App.tsx` listens to show the Studio, and the Studio
 * takes the start with {@link takeModpackBringIn}. Tiny on purpose: it is in the window's first
 * paint, and the Studio itself is a lazy chunk.
 *
 * @packageDocumentation
 */

/** What the review starts on: the `.mrpack` picker, a file the window holds, or a checked download. */
export type ModpackBringInStart =
  | { readonly type: 'pick' }
  | { readonly type: 'path'; readonly path: string }
  | { readonly type: 'download'; readonly sha512: string; readonly fileName: string };

let pending: ModpackBringInStart | null = null;
let windowListener: (() => void) | null = null;
let studioListener: (() => void) | null = null;

/** Asks for the Modpack Studio's review of a modpack, on the picker unless `start` says. */
export function openModpackBringIn(start: ModpackBringInStart = { type: 'pick' }): void {
  pending = start;
  windowListener?.();
  studioListener?.();
}

/** The window's listener, which shows the Studio; returns the function that stops listening. */
export function onOpenModpackBringIn(listener: () => void): () => void {
  windowListener = listener;
  return () => {
    if (windowListener === listener) windowListener = null;
  };
}

/** The Studio's listener, called when a review is asked while it is shown. */
export function onModpackBringInAsked(listener: () => void): () => void {
  studioListener = listener;
  return () => {
    if (studioListener === listener) studioListener = null;
  };
}

/** The review asked for, once: `null` when none is waiting. */
export function takeModpackBringIn(): ModpackBringInStart | null {
  const start = pending;
  pending = null;
  return start;
}
