/**
 * Presence while working together (ADR 0162 D4 and D11, brief B1480): who else is in the mod,
 * the thing and section each has open and the field they are editing, and this person's own,
 * sent at most five times a second. Nothing about the computer travels: a message is the
 * person's id, shown name, colour and what is open, and nothing else.
 *
 * Also holds what a guest may not change because it lacks the plugin (D7 as found), for the
 * line at the Studio's head.
 *
 * @packageDocumentation
 */

import type { ElementKey, PersonId, PresenceMessage } from '@msm/core/together';
import { missingPluginWords } from '../guest-mode';

/** Presence messages sent in one second, at most (the brief; D-i allows ten). */
export const PRESENCE_PER_SECOND = 5;
/** The longest shown name (`TOGETHER_LIMITS.nameCharacters`). */
const NAME_CHARACTERS = 40;
/** The longest section name (`validate.ts`' presence shape). */
const SECTION_CHARACTERS = 128;
/** The deepest field path kept. */
const FIELD_DEPTH = 32;
/** A person's id (`validate.ts`' `PERSON`). */
const PERSON = /^[a-z0-9][a-z0-9-]{0,15}$/;
const COLOUR = /^#[0-9a-f]{6}$/;

/**
 * People's colours (`#rrggbb`), the host's first. Each carries its initial in white or near-black,
 * whichever reads at 4.5 to 1 or better on it (`initialColour`), and the mark's edge is the
 * theme's `border-strong`, which ADR 0143 D4 holds at 3 to 1 on a panel in every theme.
 */
export const PERSON_COLOURS: readonly string[] = Object.freeze([
  '#2f6f4e',
  '#7b3fa0',
  '#b4541a',
  '#1f5fa8',
  '#a3245c',
  '#5c6b12',
  '#0f7480',
  '#8a5a00',
]);

/** What a person has open: a thing, a section of its Studio and a field inside it. */
export interface PresenceWhere {
  /** The thing open, if any. */
  element?: ElementKey | undefined;
  /** The Studio's section, if any (its test id, else its title). */
  section?: string | undefined;
  /** The field being edited, as a path inside the element (`['data', 'count']`). */
  field?: readonly string[] | undefined;
}

/** One person's presence as the marks show it. */
export interface PersonPresence {
  /** Their id. */
  readonly who: PersonId;
  /** Their shown name. */
  readonly name: string;
  /** Their colour, `#rrggbb`. */
  readonly colour: string;
  /** The thing open, if any. */
  readonly element?: ElementKey;
  /** The Studio's section, if any. */
  readonly section?: string;
  /** The field being edited, if any. */
  readonly field?: readonly string[];
}

/** How a store starts. */
export interface PresenceStoreOptions {
  /** This person's id (`host` on the host). */
  you: PersonId;
  /** This person's shown name. */
  name: string;
  /** This person's colour; by default one of {@link PERSON_COLOURS} from the id. */
  colour?: string;
  /**
   * A guest: the plugin it lacks for a kind, or `undefined` when it has it (`TogetherOptions`'
   * `missingPlugin`), for the read-only line at the Studio's head.
   */
  missingPlugin?: ((kind: string) => string | undefined) | undefined;
  /** The clock, in milliseconds (tests). */
  now?: () => number;
  /** A timer (tests). */
  schedule?: (run: () => void, ms: number) => unknown;
  /** Clears a timer from {@link schedule} (tests). */
  cancel?: (timer: unknown) => void;
}

/** A colour for a person: the host's first, the others by their id. */
export function colourFor(who: string): string {
  if (who === 'host') return PERSON_COLOURS[0] as string;
  let hash = 0;
  for (const char of who) hash = (hash * 31 + (char.codePointAt(0) ?? 0)) >>> 0;
  return PERSON_COLOURS[1 + (hash % (PERSON_COLOURS.length - 1))] as string;
}

/** A name's first letter, upper case, for the mark. */
export function initialOf(name: string): string {
  const first = [...name.trim()][0];
  return first === undefined ? '?' : first.toLocaleUpperCase();
}

const isText = (value: unknown, max: number): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= max;

/** The element key of a message, if well formed. */
function keyOf(value: unknown): ElementKey | undefined | false {
  if (value === undefined) return undefined;
  if (typeof value !== 'object' || value === null) return false;
  const { ns, id, kind } = value as Record<string, unknown>;
  if (!isText(ns, 64) || !isText(id, 512) || !isText(kind, 256)) return false;
  return { ns, id, kind };
}

/** A presence message read by hand (the runners have checked its frame; this checks its shape). */
export function readPresence(message: unknown): PersonPresence | null {
  if (typeof message !== 'object' || message === null) return null;
  const value = message as Record<string, unknown>;
  if (value.type !== 'presence') return null;
  const { who, name, colour, section, field } = value;
  if (typeof who !== 'string' || !PERSON.test(who)) return null;
  if (!isText(name, NAME_CHARACTERS) || typeof colour !== 'string' || !COLOUR.test(colour)) {
    return null;
  }
  const element = keyOf(value.element);
  if (element === false) return null;
  if (section !== undefined && !isText(section, SECTION_CHARACTERS)) return null;
  if (
    field !== undefined &&
    (!Array.isArray(field) ||
      field.length > FIELD_DEPTH ||
      !field.every((part) => typeof part === 'string' && part.length <= 256))
  ) {
    return null;
  }
  return {
    who,
    name,
    colour,
    ...(element === undefined ? {} : { element }),
    ...(section === undefined ? {} : { section }),
    ...(field === undefined ? {} : { field: field as string[] }),
  };
}

/** Whether a presence has `element` open (its kind too when given). */
export function isOn(person: PersonPresence, id: string, kind?: string): boolean {
  return (
    person.element !== undefined &&
    person.element.id === id &&
    (kind === undefined || person.element.kind === kind)
  );
}

/** Whether two field paths are the same. */
function sameField(a: readonly string[] | undefined, b: readonly string[] | undefined): boolean {
  if (a === undefined || b === undefined) return a === b;
  return a.length === b.length && a.every((part, index) => part === b[index]);
}

/** Who is in the shared mod and where, and this person's own presence out. */
export class PresenceStore {
  readonly #you: PersonId;
  readonly #name: string;
  readonly #colour: string;
  readonly #missing: ((kind: string) => string | undefined) | undefined;
  readonly #now: () => number;
  readonly #schedule: (run: () => void, ms: number) => unknown;
  readonly #cancel: (timer: unknown) => void;
  readonly #people = new Map<PersonId, PersonPresence>();
  readonly #listeners = new Set<() => void>();
  readonly #senders = new Set<(message: unknown) => void>();
  #list: readonly PersonPresence[] = [];
  #local: PresenceWhere = {};
  #lastSent = Number.NEGATIVE_INFINITY;
  #timer: unknown;
  #waiting = false;

  constructor(options: PresenceStoreOptions) {
    this.#you = options.you;
    this.#name = options.name.slice(0, NAME_CHARACTERS) || '?';
    this.#colour =
      options.colour !== undefined && COLOUR.test(options.colour)
        ? options.colour
        : colourFor(options.you);
    this.#missing = options.missingPlugin;
    this.#now = options.now ?? Date.now;
    this.#schedule = options.schedule ?? ((run, ms) => setTimeout(run, ms));
    this.#cancel =
      options.cancel ?? ((timer) => clearTimeout(timer as ReturnType<typeof setTimeout>));
  }

  /** This person's id. */
  get you(): PersonId {
    return this.#you;
  }

  /** Everyone else, by name. The same array until something changes. */
  people(): readonly PersonPresence[] {
    return this.#list;
  }

  /** The others who have `id` (of `kind`, when given) open. */
  on(id: string, kind?: string): PersonPresence[] {
    return this.#list.filter((person) => isOn(person, id, kind));
  }

  /** Subscribes to changes of {@link people}; returns an unsubscribe function. */
  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }

  /** A message from `from`; see `PresenceFeed.receive`. */
  receive(from: string, message: unknown): void {
    const person = readPresence(message);
    if (person === null || person.who === this.#you) return;
    // Only the host passes on someone else's presence.
    if (from !== 'host' && person.who !== from) return;
    this.#people.set(person.who, person);
    this.#changed();
  }

  /** `person` left: their marks go. */
  left(person: string): void {
    if (this.#people.delete(person)) this.#changed();
  }

  /** Clears every mark and stops sending. */
  clear(): void {
    if (this.#timer !== undefined) this.#cancel(this.#timer);
    this.#timer = undefined;
    this.#waiting = false;
    this.#senders.clear();
    this.#people.clear();
    this.#changed();
  }

  /**
   * This person's presence now. Sent at once when nothing was sent in the last fifth of a second,
   * else once that fifth has passed (the latest wins).
   */
  setLocal(where: PresenceWhere): void {
    const next: PresenceWhere = {
      ...(where.element === undefined
        ? {}
        : { element: { ns: where.element.ns, id: where.element.id, kind: where.element.kind } }),
      ...(where.section === undefined || where.section === ''
        ? {}
        : { section: where.section.slice(0, SECTION_CHARACTERS) }),
      ...(where.field === undefined || where.element === undefined
        ? {}
        : { field: where.field.slice(0, FIELD_DEPTH) }),
    };
    const now = this.#local;
    if (
      now.element?.id === next.element?.id &&
      now.element?.kind === next.element?.kind &&
      now.section === next.section &&
      sameField(now.field, next.field)
    ) {
      return;
    }
    this.#local = next;
    this.#send();
  }

  /** This person's presence as it would be sent now. */
  message(): PresenceMessage {
    const { element, section, field } = this.#local;
    return {
      type: 'presence',
      who: this.#you,
      name: this.#name,
      colour: this.#colour,
      ...(element === undefined ? {} : { element: { ...element } }),
      ...(section === undefined ? {} : { section }),
      ...(field === undefined ? {} : { field: [...field] }),
    };
  }

  /** See `PresenceFeed.onLocalPresence`: sends the presence now, then each change. */
  onLocalPresence(send: (message: unknown) => void): () => void {
    this.#senders.add(send);
    this.#lastSent = this.#now();
    send(this.message());
    return () => {
      this.#senders.delete(send);
    };
  }

  /**
   * The read-only line for a thing of `kind` ("Get the Ruby Tools plugin to change this."), or
   * `null` when this person may change it.
   */
  readOnly(kind: string): string | null {
    const plugin = this.#missing?.(kind);
    return plugin === undefined ? null : missingPluginWords(plugin);
  }

  #send(): void {
    if (this.#senders.size === 0) return;
    const gap = 1000 / PRESENCE_PER_SECOND;
    const wait = this.#lastSent + gap - this.#now();
    if (wait <= 0) {
      this.#flush();
      return;
    }
    if (this.#waiting) return;
    this.#waiting = true;
    this.#timer = this.#schedule(() => {
      this.#waiting = false;
      this.#timer = undefined;
      this.#flush();
    }, wait);
  }

  #flush(): void {
    this.#lastSent = this.#now();
    const message = this.message();
    for (const send of [...this.#senders]) send(message);
  }

  #changed(): void {
    this.#list = [...this.#people.values()].sort(
      (a, b) => a.name.localeCompare(b.name) || a.who.localeCompare(b.who),
    );
    for (const listener of [...this.#listeners]) listener();
  }
}
