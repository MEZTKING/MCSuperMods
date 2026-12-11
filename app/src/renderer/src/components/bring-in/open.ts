/**
 * Opening **Bring in a pack or mod…** (ADR 0151 D1) from places that cannot reach `App.tsx`'s
 * dialog state: they call {@link openBringIn}; `App.tsx` listens with {@link onOpenBringIn}. Also
 * which dropped files the window hands to the dialog ({@link isBringInFile}). Tiny on purpose: it
 * is in the window's first paint, and the dialog itself is a lazy chunk.
 *
 * @packageDocumentation
 */

/** What the dialog starts on: its own file or folder picker, or a file the window holds the path of. */
export type BringInStart =
  | { readonly type: 'pick'; readonly what: 'file' | 'folder' }
  | { readonly type: 'path'; readonly path: string };

let listener: ((start?: BringInStart) => void) | null = null;

/** Asks the window to open the dialog; nothing happens before the window listens. */
export function openBringIn(start?: BringInStart): void {
  listener?.(start);
}

/** The window's listener; returns the function that stops listening. */
export function onOpenBringIn(open: (start?: BringInStart) => void): () => void {
  listener = open;
  return () => {
    if (listener === open) listener = null;
  };
}

/** Whether a file dropped on the window is one the dialog brings in (a `.zip` or a `.jar`). */
export function isBringInFile(name: string): boolean {
  return /\.(zip|jar)$/i.test(name);
}
