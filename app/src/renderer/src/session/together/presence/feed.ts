/**
 * The seam between presence (ADR 0162 D4, brief B1480) and the host and guest runners (B1479):
 * the runners hand every `presence` message and every person who leaves to a {@link PresenceFeed},
 * and send what it gives them through {@link PresenceFeed.onLocalPresence}. The runners import
 * only this file's types; the panel (B1481) makes the feed with {@link createPresenceFeed} when
 * the mod is shared and closes it when sharing stops.
 *
 * Dependency-light: the store (`store.ts`) and the slot the marks read (`../active.ts`).
 *
 * @packageDocumentation
 */

import { setActivePresence } from '../active';
import { PresenceStore, type PresenceStoreOptions } from './store';

/** What the runners call: the presence of other people in, this person's presence out. */
export interface PresenceFeed {
  /**
   * A message from `from` (the host on a guest; the guest itself on the host). Anything but a
   * well-formed `presence` message is ignored, as is one about someone other than its sender
   * unless it came from the host (who passes on the others').
   */
  receive(from: string, message: unknown): void;
  /** `person` left (or was sent out, or the link dropped): their marks go. */
  left(person: string): void;
  /**
   * This person's presence as `presence` messages, at most five a second (the latest state wins
   * when they change faster); returns a function that stops sending. The messages carry only the
   * shown name, a colour and what is open (D4): no paths, addresses or names of the computer.
   */
  onLocalPresence(send: (message: unknown) => void): () => void;
}

/** A feed as its maker holds it: the store the marks read, and a way to stop. */
export interface PresenceSession extends PresenceFeed {
  /** The store behind the feed. */
  readonly store: PresenceStore;
  /** Stops: every mark goes, the Studio's head and the list draw as before sharing. */
  close(): void;
}

/**
 * Makes the presence of a shared mod and shows its marks (the element list, the Studio's head,
 * the field) until {@link PresenceSession.close}.
 *
 * @param options - This person's id and shown name; a guest's missing plugins.
 */
export function createPresenceFeed(options: PresenceStoreOptions): PresenceSession {
  const store = new PresenceStore(options);
  setActivePresence(store);
  return {
    store,
    receive: (from, message) => store.receive(from, message),
    left: (person) => store.left(person),
    onLocalPresence: (send) => store.onLocalPresence(send),
    close: () => {
      store.clear();
      setActivePresence(null, store);
    },
  };
}
