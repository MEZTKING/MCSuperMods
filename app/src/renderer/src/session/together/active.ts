/**
 * The first-paint half of a shared mod (ADR 0162 D4, D5, D6; briefs B1480, B1482, folded into
 * one module by B1484 to keep one chunk): the presence slot the element list and the Studio's
 * head read, and the holds slot the Function, Script and raw text editors and the schema form's
 * field read. Both are empty while the mod is not shared, so those draw as before and load
 * nothing; `createPresenceFeed` (`presence/feed.ts`) and `createHolds` (`holds/feed.ts`) fill
 * them. The banner and the note are their own chunks. Undo's words come only at a field: in a
 * long text Ctrl+Z is the text's own undo (`App.tsx`'s handler), never the mod's.
 *
 * @packageDocumentation
 */

import { createElement, lazy, Suspense, useSyncExternalStore } from 'react';
import type { FieldNoteState, TextHoldState, TogetherHolds } from './holds/store';
import type { PresenceStore } from './presence/store';

let presence: PresenceStore | null = null;
let holds: TogetherHolds | null = null;
const listeners = new Set<() => void>();

const notify = () => {
  for (const listener of [...listeners]) listener();
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** Sets the shared mod's presence, or empties the slot (only when `was` is still in it). */
export function setActivePresence(next: PresenceStore | null, was?: PresenceStore): void {
  if (next === null && was !== undefined && presence !== was) return;
  presence = next;
  notify();
}

/** The shared mod's presence, or `null` while the mod is not shared. */
export function usePresence(): PresenceStore | null {
  return useSyncExternalStore(subscribe, () => presence);
}

/** The shared mod's presence now, outside React (the AI helper's context), or `null`. */
export const activePresence = (): PresenceStore | null => presence;

/** Tells the editors that the holds or the notes changed. */
export const holdsChanged: () => void = notify;

/** Sets the shared mod's holds, or empties the slot (only when `was` is still in it). */
export function setActiveHolds(next: TogetherHolds | null, was?: TogetherHolds): void {
  if (next === null && was !== undefined && holds !== was) return;
  holds = next;
  notify();
}

/** A text nobody else holds, in a mod not shared: typing goes on as before. */
const FREE: TextHoldState = { by: null, typing: () => true };

/**
 * The hold on a long text of the open thing (`path` inside it, `data/lines`): who else is writing
 * it, if anyone, and `typing`, which takes or keeps the hold and says whether the typing may go on.
 */
export function useTextHold(id: string | undefined, kind: string, path: string): TextHoldState {
  // Each answer is kept by the store while unchanged, so only the editor whose hold changed draws.
  return useSyncExternalStore(subscribe, () =>
    holds === null || id === undefined ? FREE : holds.text(id, kind, path),
  );
}

/** The note at a field of the open thing (its pointer in the thing's data), or `null`. */
export function useFieldNote(pointer: string): FieldNoteState | null {
  return useSyncExternalStore(subscribe, () => holds?.field(pointer) ?? null);
}

const Banner = lazy(() => import('../../components/together/HoldBanner'));
const Note = lazy(() => import('../../components/together/FieldNote'));

/** Above a long text someone else is writing: "Ann is writing here"; else nothing. */
export function HoldLine({ hold }: { hold: TextHoldState }) {
  return hold.by && createElement(Suspense, null, createElement(Banner, { by: hold.by }));
}

/** At a field: "Ann changed this at the same moment; …" with **Put mine back**, or nothing. */
export function NoteLine({ note }: { note: FieldNoteState | null }) {
  return note && createElement(Suspense, null, createElement(Note, { note }));
}
