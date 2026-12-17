/**
 * The seam between text holds (ADR 0162 D5, brief B1482) and the host and guest runners (B1479)
 * and the panel (B1481): the runners hand every `hold` and `release` message and every person who
 * leaves to the feed (`HoldFeedLike`) and send what {@link HoldsSession.onLocalHolds} gives them
 * through their `sendHold`; a guest's `not-kept` events go to {@link HoldsSession.notKept}, and
 * words from the port (`onWords`) to {@link HoldsSession.sayHere} first, which shows undo's
 * refusal where undo was asked and says `false` when nothing there shows it.
 *
 * @packageDocumentation
 */

import { holdsChanged, setActiveHolds } from '../active';
import { TogetherHolds, type TogetherHoldsOptions } from './store';

/** What the runners and the panel call. */
export interface HoldsSession {
  /** The store behind the feed. */
  readonly store: TogetherHolds;
  /** A `hold` or `release` from `from` (the host on a guest; the guest itself on the host). */
  receive(from: string, message: unknown): void;
  /** `person` left: the texts they held go. */
  left(person: string): void;
  /** This person's holds and releases to send (`runner.sendHold`); returns a stop function. */
  onLocalHolds(send: (message: unknown) => void): () => void;
  /** A change the host did not keep: its words at its field, with **Put mine back**. */
  notKept: TogetherHolds['notKept'];
  /** Words at the focused field or long text; `false` when shown nowhere. */
  sayHere(words: string): boolean;
  /** Stops: every hold and note goes, the editors draw as before sharing. */
  close(): void;
}

/**
 * Makes the holds of a shared mod and shows them in the editors until {@link HoldsSession.close}.
 *
 * @param options - This person's id; presence for names and the thing open; **Put mine back**.
 */
export function createHolds(options: TogetherHoldsOptions): HoldsSession {
  const store = new TogetherHolds({
    ...options,
    onChange: () => {
      options.onChange?.();
      holdsChanged();
    },
  });
  setActiveHolds(store);
  return {
    store,
    receive: (from, message) => store.receive(from, message),
    left: (person) => store.left(person),
    onLocalHolds: (send) => store.onLocalHolds(send),
    notKept: (event) => store.notKept(event),
    sayHere: (words) => store.sayHere(words),
    close: () => {
      store.close();
      setActiveHolds(null, store);
    },
  };
}
