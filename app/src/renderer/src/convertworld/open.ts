/**
 * Opening **Convert a world…** from places that cannot reach `App.tsx`'s dialog state (the Play
 * menu, B1146): they call {@link openConvertWorld}; `App.tsx` listens with
 * {@link onOpenConvertWorld}. Tiny on purpose: it is in the window's first paint.
 *
 * @packageDocumentation
 */

let listener: (() => void) | null = null;

/** Asks the window to open the dialog; nothing happens before the window listens. */
export function openConvertWorld(): void {
  listener?.();
}

/** The window's listener; returns the function that stops listening. */
export function onOpenConvertWorld(open: () => void): () => void {
  listener = open;
  return () => {
    if (listener === open) listener = null;
  };
}
