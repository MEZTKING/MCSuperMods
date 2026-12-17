/**
 * The presence of the shared mod, if any (ADR 0162 D4, brief B1480): the one slot the element
 * list and the Studio's head read in first paint. Empty while the mod is not shared, so they draw
 * as before and load nothing; `createPresenceFeed` (`feed.ts`) fills it.
 *
 * @packageDocumentation
 */

import { useSyncExternalStore } from 'react';
import type { PresenceStore } from './store';

let active: PresenceStore | null = null;
const listeners = new Set<() => void>();

/** Sets the shared mod's presence, or empties the slot (only when `was` is still in it). */
export function setActivePresence(next: PresenceStore | null, was?: PresenceStore): void {
  if (next === null && was !== undefined && active !== was) return;
  active = next;
  for (const listener of [...listeners]) listener();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/** The shared mod's presence, or `null` while the mod is not shared. */
export function usePresence(): PresenceStore | null {
  return useSyncExternalStore(subscribe, () => active);
}
