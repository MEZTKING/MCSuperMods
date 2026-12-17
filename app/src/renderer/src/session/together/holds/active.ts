/**
 * Text holds and the field's words of a shared mod (ADR 0162 D5, D6; brief B1482): the one slot
 * the Function, Script and raw text editors and the schema form's field read in first paint.
 * Empty while the mod is not shared, so they draw as before and load nothing; `createHolds`
 * (`feed.ts`) fills it. The banner and the note are their own chunks. Undo's words come only at
 * a field: in a long text Ctrl+Z is the text's own undo (`App.tsx`'s handler), never the mod's.
 *
 * @packageDocumentation
 */

import { createElement, lazy, Suspense, useSyncExternalStore } from 'react';
import type { FieldNoteState, TextHoldState, TogetherHolds } from './store';

let active: TogetherHolds | null = null;
const listeners = new Set<() => void>();

/** Tells the editors that the holds or the notes changed. */
export function holdsChanged(): void {
  for (const listener of [...listeners]) listener();
}

/** Sets the shared mod's holds, or empties the slot (only when `was` is still in it). */
export function setActiveHolds(next: TogetherHolds | null, was?: TogetherHolds): void {
  if (next === null && was !== undefined && active !== was) return;
  active = next;
  holdsChanged();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
/** A text nobody else holds, in a mod not shared: typing goes on as before. */
const FREE: TextHoldState = { by: null, typing: () => true };

/**
 * The hold on a long text of the open thing (`path` inside it, `data/lines`): who else is writing
 * it, if anyone, and `typing`, which takes or keeps the hold and says whether the typing may go on.
 */
export function useTextHold(id: string | undefined, kind: string, path: string): TextHoldState {
  // Each answer is kept by the store while unchanged, so only the editor whose hold changed draws.
  return useSyncExternalStore(subscribe, () =>
    active === null || id === undefined ? FREE : active.text(id, kind, path),
  );
}

/** The note at a field of the open thing (its pointer in the thing's data), or `null`. */
export function useFieldNote(pointer: string): FieldNoteState | null {
  return useSyncExternalStore(subscribe, () => active?.field(pointer) ?? null);
}

const Banner = lazy(() => import('../../../components/together/HoldBanner'));
const Note = lazy(() => import('../../../components/together/FieldNote'));

/** Above a long text someone else is writing: "Ann is writing here"; else nothing. */
export function HoldLine({ hold }: { hold: TextHoldState }) {
  return hold.by && createElement(Suspense, null, createElement(Banner, { by: hold.by }));
}

/** At a field: "Ann changed this at the same moment; …" with **Put mine back**, or nothing. */
export function NoteLine({ note }: { note: FieldNoteState | null }) {
  return note && createElement(Suspense, null, createElement(Note, { note }));
}
