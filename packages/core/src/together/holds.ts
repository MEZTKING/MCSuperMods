/**
 * Text holds (ADR 0162 D5): a function, a script or the raw text view is written by one person
 * at a time. The first to type in one holds it while they type and for
 * {@link TOGETHER_LIMITS.holdAfterMs} after; the others see "Ann is writing here" and read it
 * live. A hold goes when its holder lets it go, leaves or is sent out. The host keeps the holds
 * and tells everyone; each copy keeps the same table from those messages.
 *
 * @packageDocumentation
 */

import type { ElementKey } from './address';
import { elementClashKey } from './address';
import { TOGETHER_LIMITS } from './limits';
import type { HoldTarget, PersonId } from './messages';

/** The table key of a held text: the element's clash key and the path. */
export function holdKey(target: HoldTarget): string {
  return `${elementClashKey(target.element)}\u0000${target.path.join('\u0000')}`;
}

/** One held text. */
export interface Hold extends HoldTarget {
  /** Who holds it. */
  who: PersonId;
  /** When they last typed in it, from the table's clock. */
  typed: number;
}

/** The answer to a person typing in a text. */
export type HoldResult =
  /** They hold it (now, or still). */
  | { held: true }
  /** Someone else holds it: "Ann is writing here". */
  | { held: false; by: PersonId };

/** Options for {@link TextHolds}. */
export interface TextHoldsOptions {
  /** The clock, in milliseconds (default `Date.now`). */
  now?: () => number;
  /** How long a hold lasts after the last typing (default {@link TOGETHER_LIMITS.holdAfterMs}). */
  afterMs?: number;
}

/** Who holds which long text. */
export class TextHolds {
  readonly #holds = new Map<string, Hold>();
  readonly #now: () => number;
  readonly #afterMs: number;

  constructor(options: TextHoldsOptions = {}) {
    this.#now = options.now ?? Date.now;
    this.#afterMs = options.afterMs ?? TOGETHER_LIMITS.holdAfterMs;
  }

  /**
   * A person typed in a text: they take it when nobody holds it (or the hold has run out), or
   * keep it when they do.
   */
  type(target: HoldTarget, who: PersonId): HoldResult {
    const key = holdKey(target);
    const hold = this.#live(key);
    if (hold !== undefined && hold.who !== who) return { held: false, by: hold.who };
    this.#holds.set(key, {
      element: { ...target.element },
      path: [...target.path],
      who,
      typed: this.#now(),
    });
    return { held: true };
  }

  /** Who holds a text, if anyone. */
  holder(target: HoldTarget): PersonId | undefined {
    return this.#live(holdKey(target))?.who;
  }

  /** Whether a person may type in a text now. */
  mayType(target: HoldTarget, who: PersonId): boolean {
    const holder = this.holder(target);
    return holder === undefined || holder === who;
  }

  /** A person lets a text go; nothing happens when someone else holds it. */
  release(target: HoldTarget, who: PersonId): boolean {
    const key = holdKey(target);
    if (this.#holds.get(key)?.who !== who) return false;
    this.#holds.delete(key);
    return true;
  }

  /** A person left or was sent out: every text they held goes. */
  releaseAll(who: PersonId): Hold[] {
    const gone: Hold[] = [];
    for (const [key, hold] of this.#holds) {
      if (hold.who === who) {
        gone.push(hold);
        this.#holds.delete(key);
      }
    }
    return gone;
  }

  /** The holds that ran out since the last call, taken off the table (for "released" messages). */
  expire(): Hold[] {
    const gone: Hold[] = [];
    for (const [key, hold] of this.#holds) {
      if (this.#expired(hold)) {
        gone.push(hold);
        this.#holds.delete(key);
      }
    }
    return gone;
  }

  /** Every live hold. */
  list(): Hold[] {
    this.expire();
    return [...this.#holds.values()];
  }

  /** The texts a person holds inside one element (for the Studio's head). */
  inElement(element: ElementKey): Hold[] {
    const prefix = `${elementClashKey(element)}\u0000`;
    return this.list().filter((hold) => holdKey(hold).startsWith(prefix));
  }

  #expired(hold: Hold): boolean {
    return this.#now() - hold.typed >= this.#afterMs;
  }

  #live(key: string): Hold | undefined {
    const hold = this.#holds.get(key);
    if (hold === undefined) return undefined;
    if (this.#expired(hold)) {
      this.#holds.delete(key);
      return undefined;
    }
    return hold;
  }
}
