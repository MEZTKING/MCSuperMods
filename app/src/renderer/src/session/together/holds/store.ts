/**
 * Text holds and the field's words while working together (ADR 0162 D5, D6; brief B1482).
 *
 * - **Holds**: a function, a script or the raw text view is written by one person at a time. The
 *   first to type in one holds it while typing and for 10 seconds after (`TextHolds`,
 *   `@msm/core/together`); the others read it live, read-only, with "Ann is writing here". A
 *   hold is sent at the first keystroke and then at most once a second while typing, and let go
 *   when it runs out. When two people start at the same moment, the host's hold wins, else the
 *   person whose id sorts first, on every copy alike.
 * - **The field's words**: a change the host did not keep shows at its field ("Ann changed this
 *   at the same moment; your change was not kept") with **Put mine back**, which sends it again
 *   on the newest version (`GuestRunner.putBack`). A change inside a list shows at the list,
 *   since it clashes with the whole list (D5 as planned).
 * - **Undo's words where undo was asked** ({@link TogetherHolds.sayHere}): at the focused field.
 *
 * Loaded only while the mod is shared (`feed.ts`); the editors read it through `../active.ts`.
 *
 * @packageDocumentation
 */

import {
  type ElementKey,
  elementClashKey,
  type HoldTarget,
  type PendingChange,
  type PersonId,
  TextHolds,
  TOGETHER_LIMITS,
} from '@msm/core/together';

/** How often a hold is sent again while its holder types, at most. */
export const HOLD_RESEND_MS = 1_000;
/** The most notes kept at once (the oldest go first). */
const NOTES_KEPT = 20;
/** An array index in a path, as the clash rule reads one (`address.ts`' `INDEX`). */
const INDEX = /^(0|[1-9][0-9]*)$/;
const PERSON = /^[a-z0-9][a-z0-9-]{0,15}$/;
const HOST = 'host';

/** What a long text's editor reads. */
export interface TextHoldState {
  /** The name of whoever else is writing it, or `null` when this person may type. */
  readonly by: string | null;
  /** Takes or keeps the hold at a keystroke; `false` when someone else holds the text. */
  typing(): boolean;
}

/** What a field shows. */
export interface FieldNoteState {
  /** The words. */
  readonly words: string;
  /** **Put mine back**, where it may be done. */
  readonly putBack: (() => void) | null;
  /** Closes the note. */
  close(): void;
}

/** The not-kept event of `GuestRunner` (`GuestEvent`). */
export interface NotKept {
  readonly change: PendingChange;
  readonly words: string;
  readonly putBack: boolean;
}

/** What the store reads of presence (B1480's `PresenceStore`). */
export interface PresenceLike {
  people(): readonly { readonly who: string; readonly name: string }[];
  message(): { element?: ElementKey };
}

/** How the store is made. */
export interface TogetherHoldsOptions {
  /** This person's id (`host` on the host). */
  you: PersonId;
  /** Presence: the names of the others and the thing this person has open. */
  presence?: PresenceLike;
  /** A person's shown name (default: from {@link presence}). */
  nameOf?: (who: PersonId) => string | undefined;
  /** The thing open now (default: from {@link presence}). */
  openElement?: () => ElementKey | undefined;
  /** **Put mine back** (`GuestRunner.putBack`): whether it was sent. */
  putBack?: (change: PendingChange) => boolean;
  /** The control with the focus (default `document.activeElement`). */
  focused?: () => Element | null;
  /** Called after every change of the holds or the notes (`feed.ts`: the editors draw again). */
  onChange?: () => void;
  /** The clock, and timers (tests). */
  now?: () => number;
  schedule?: (run: () => void, ms: number) => unknown;
  cancel?: (timer: unknown) => void;
}

interface Note {
  readonly id: number;
  /** A not-kept change's clash keys, or the field undo was asked at. */
  readonly keys?: readonly string[];
  readonly at?: { readonly element: string; readonly pointer: string };
  words: string;
  change?: PendingChange;
}

/** The element key of a thing open in a Studio: its namespace is its id's. */
export function keyOfThing(id: string, kind: string): ElementKey {
  const colon = id.indexOf(':');
  return { ns: colon > 0 ? id.slice(0, colon) : 'minecraft', id, kind };
}

/** Whether `who` wins a hold over `other` when both start at once: the host, else the first id. */
export function ranksBefore(who: PersonId, other: PersonId): boolean {
  if (who === HOST) return true;
  if (other === HOST) return false;
  return who < other;
}

/** A hold or release message's target, or `null` when it is not well formed. */
function readTarget(message: unknown): (HoldTarget & { type: string; who: string }) | null {
  if (typeof message !== 'object' || message === null) return null;
  const { type, who, element, path } = message as Record<string, unknown>;
  if (type !== 'hold' && type !== 'release') return null;
  if (typeof who !== 'string' || !PERSON.test(who)) return null;
  if (typeof element !== 'object' || element === null) return null;
  const { ns, id, kind } = element as Record<string, unknown>;
  if (typeof ns !== 'string' || typeof id !== 'string' || typeof kind !== 'string') return null;
  if (!Array.isArray(path) || path.length > 32 || !path.every((p) => typeof p === 'string')) {
    return null;
  }
  return { type, who, element: { ns, id, kind }, path: [...(path as string[])] };
}

/** Text holds and the notes of one shared mod. */
export class TogetherHolds {
  readonly #you: PersonId;
  readonly #options: TogetherHoldsOptions;
  readonly #now: () => number;
  readonly #schedule: (run: () => void, ms: number) => unknown;
  readonly #cancel: (timer: unknown) => void;
  readonly #holds: TextHolds;
  readonly #senders = new Set<(message: unknown) => void>();
  readonly #sent = new Map<string, number>();
  readonly #texts = new Map<string, TextHoldState>();
  readonly #states = new Map<number, FieldNoteState>();
  #notes: Note[] = [];
  #noteId = 0;
  #timer: unknown;
  #closed = false;

  constructor(options: TogetherHoldsOptions) {
    this.#you = options.you;
    this.#options = options;
    this.#now = options.now ?? Date.now;
    this.#schedule = options.schedule ?? ((run, ms) => setTimeout(run, ms));
    this.#cancel =
      options.cancel ?? ((timer) => clearTimeout(timer as ReturnType<typeof setTimeout>));
    this.#holds = new TextHolds({ now: this.#now });
  }

  /** This person's id. */
  get you(): PersonId {
    return this.#you;
  }

  /** A hold or release from `from` (the host on a guest; the guest itself on the host). */
  receive(from: string, message: unknown): void {
    if (this.#closed) return;
    const target = readTarget(message);
    if (target === null || target.who === this.#you) return;
    // Only the host passes on someone else's.
    if (from !== HOST && target.who !== from) return;
    const { who } = target;
    if (target.type === 'release') {
      this.#holds.release(target, who);
    } else {
      const holder = this.#holds.holder(target);
      if (holder !== undefined && holder !== who) {
        if (!ranksBefore(who, holder)) return;
        this.#holds.release(target, holder);
      }
      this.#holds.type(target, who);
      this.#watch();
    }
    this.#changed();
  }

  /** `person` left or was sent out: the texts they held go. */
  left(person: string): void {
    if (this.#holds.releaseAll(person).length > 0) this.#changed();
  }

  /** This person's holds and releases as messages to send, until stopped. */
  onLocalHolds(send: (message: unknown) => void): () => void {
    this.#senders.add(send);
    return () => {
      this.#senders.delete(send);
    };
  }

  /** The hold on the long text at `path` (`data/lines`) of a thing. */
  text(id: string, kind: string, path: string): TextHoldState {
    const target: HoldTarget = { element: keyOfThing(id, kind), path: path.split('/') };
    const holder = this.#holds.holder(target);
    const by = holder === undefined || holder === this.#you ? null : this.#name(holder);
    // The same answer while nothing changed, so an editor draws again only when its hold does.
    const key = this.#key(target);
    const kept = this.#texts.get(key);
    if (kept?.by === by) return kept;
    const state: TextHoldState = { by, typing: () => this.#typing(target) };
    this.#texts.set(key, state);
    return state;
  }

  /** The note at a field of the thing open (its pointer in the thing's data), or `null`. */
  field(pointer: string): FieldNoteState | null {
    if (this.#notes.length === 0) return null;
    const open = this.#open();
    if (open === undefined) return null;
    const element = elementClashKey(open);
    const segments = pointer === '' ? [] : pointer.slice(1).split('/');
    // A field inside a list's item: its notes are the list's (D5 as planned).
    const fieldKey = segments.some((segment) => INDEX.test(segment))
      ? null
      : `${element}/data${pointer}`;
    for (let index = this.#notes.length - 1; index >= 0; index--) {
      const note = this.#notes[index] as Note;
      const here =
        note.at !== undefined
          ? note.at.element === element && note.at.pointer === pointer
          : fieldKey !== null && (note.keys ?? []).includes(fieldKey);
      if (here) return this.#state(note);
    }
    return null;
  }

  /** A change the host did not keep (`GuestEvent` `not-kept`): its words at its field. */
  notKept(event: NotKept): void {
    if (this.#closed) return;
    this.#add({
      id: ++this.#noteId,
      keys: event.change.keys,
      words: event.words,
      ...(event.putBack ? { change: event.change } : {}),
    });
  }

  /**
   * Words for where the person is: undo's refusal at the focused field (undo of the mod is asked
   * from a field's checkbox, choice or button, never from inside a text, where Ctrl+Z is the
   * text's own).
   *
   * @returns Whether they were shown here; `false` when nothing that shows them has the focus.
   */
  sayHere(words: string): boolean {
    if (this.#closed) return false;
    const focused = (this.#options.focused ?? (() => globalThis.document?.activeElement ?? null))();
    if (focused === null) return false;
    const pointer = focused.closest('[data-pointer]')?.getAttribute('data-pointer');
    const open = this.#open();
    if (pointer === null || pointer === undefined || open === undefined) return false;
    this.#add({ id: ++this.#noteId, at: { element: elementClashKey(open), pointer }, words });
    return true;
  }

  /** Every hold and note goes; nothing more is sent. */
  close(): void {
    this.#closed = true;
    if (this.#timer !== undefined) this.#cancel(this.#timer);
    this.#timer = undefined;
    this.#senders.clear();
    this.#notes = [];
    this.#states.clear();
    this.#texts.clear();
    for (const hold of this.#holds.list()) this.#holds.release(hold, hold.who);
    this.#changed();
  }

  /** The table key of a long text, as its editor names it (`data-together-text`). */
  #key(target: HoldTarget): string {
    return `${elementClashKey(target.element)}\u0000${target.path.join('/')}`;
  }

  #typing(target: HoldTarget): boolean {
    if (this.#closed) return true;
    if (!this.#holds.mayType(target, this.#you)) return false;
    const key = this.#key(target);
    const had = this.#holds.holder(target) === this.#you;
    this.#holds.type(target, this.#you);
    const now = this.#now();
    if (!had || now - (this.#sent.get(key) ?? Number.NEGATIVE_INFINITY) >= HOLD_RESEND_MS) {
      this.#sent.set(key, now);
      this.#send({ type: 'hold', element: { ...target.element }, path: [...target.path] });
    }
    this.#watch();
    return true;
  }

  /** Checks again when the soonest hold runs out: this person's own are let go in a message. */
  #watch(): void {
    if (this.#timer !== undefined || this.#closed) return;
    this.#timer = this.#schedule(() => {
      this.#timer = undefined;
      const gone = this.#holds.expire();
      for (const hold of gone) {
        if (hold.who !== this.#you) continue;
        this.#sent.delete(this.#key(hold));
        this.#send({ type: 'release', element: { ...hold.element }, path: [...hold.path] });
      }
      if (gone.length > 0) this.#changed();
      if (this.#holds.list().length > 0) this.#watch();
    }, TOGETHER_LIMITS.holdAfterMs / 4);
  }

  #send(message: unknown): void {
    for (const send of [...this.#senders]) {
      try {
        send(message);
      } catch {
        // The runner's fault is its own.
      }
    }
  }

  #add(note: Note): void {
    this.#notes = [...this.#notes, note];
    for (const gone of this.#notes.splice(0, this.#notes.length - NOTES_KEPT)) {
      this.#states.delete(gone.id);
    }
    this.#changed();
  }

  #remove(id: number): void {
    const before = this.#notes.length;
    this.#notes = this.#notes.filter((note) => note.id !== id);
    this.#states.delete(id);
    if (this.#notes.length !== before) this.#changed();
  }

  #state(note: Note): FieldNoteState {
    // The same answer while the note is unchanged, so a field draws again only when its note does.
    const kept = this.#states.get(note.id);
    if (kept?.words === note.words) return kept;
    const change = note.change;
    const putBack = this.#options.putBack;
    const state: FieldNoteState = {
      words: note.words,
      putBack:
        change === undefined || putBack === undefined
          ? null
          : () => {
              if (putBack(change)) {
                this.#remove(note.id);
                return;
              }
              note.words = 'Your change no longer fits, so it was not sent again.';
              delete note.change;
              this.#changed();
            },
      close: () => this.#remove(note.id),
    };
    this.#states.set(note.id, state);
    return state;
  }

  #open(): ElementKey | undefined {
    return this.#options.openElement?.() ?? this.#options.presence?.message().element;
  }

  #name(who: PersonId): string {
    const name =
      this.#options.nameOf?.(who) ??
      this.#options.presence?.people().find((person) => person.who === who)?.name;
    if (name !== undefined && name !== '') return name;
    return who === HOST ? 'The host' : 'Someone';
  }

  #changed(): void {
    this.#options.onChange?.();
  }
}
