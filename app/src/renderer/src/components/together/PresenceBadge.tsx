/**
 * Presence marks (ADR 0162 D4 and D11, brief B1480): a person's coloured initial on the element
 * list's row ({@link RowMarks}), at the Studio's head and at the field they are editing
 * ({@link StudioPresence}), with the line at the Studio's head for a thing a guest may not change
 * because it lacks the plugin. One lazy chunk, loaded only while the mod is shared: a mod not
 * shared draws the list and the head as before.
 *
 * @packageDocumentation
 */

import type { Element } from '@msm/core';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import type { PersonPresence, PresenceStore } from '../../session/together/presence/store';
import { initialOf } from '../../session/together/presence/store';
import { fieldControl, whereIn } from '../../session/together/presence/where';

/** The relative luminance of a `#rrggbb` colour (WCAG 2). */
function luminance(hex: string): number {
  const channel = (offset: number): number => {
    const value = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

/** The contrast of two luminances, from 1 to 21. */
const ratio = (a: number, b: number): number => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

/** White or near-black, whichever reads better on `colour` (`#rrggbb`). */
export function initialColour(colour: string): string {
  const back = luminance(colour);
  return ratio(back, 1) >= ratio(back, luminance('#1d1d1b')) ? '#ffffff' : '#1d1d1b';
}

/** The people of a store, as it changes. */
export function usePeople(store: PresenceStore): readonly PersonPresence[] {
  return useSyncExternalStore(
    (listener) => store.subscribe(listener),
    () => store.people(),
  );
}

/** What a person is doing here, in words, for a mark's title. */
function hereWords(person: PersonPresence): string {
  return person.section === undefined
    ? `${person.name} is here`
    : `${person.name} is here, in ${person.section}`;
}

/** One person's coloured initial. */
export function Initial(props: { person: PersonPresence; title?: string; testId?: string }) {
  const { person } = props;
  return (
    <span
      role="img"
      aria-label={props.title ?? person.name}
      title={props.title ?? person.name}
      data-testid={props.testId}
      data-person={person.who}
      className="inline-flex size-5 shrink-0 items-center justify-center rounded-full border border-border-strong font-semibold text-xs leading-none"
      style={{ backgroundColor: person.colour, color: initialColour(person.colour) }}
    >
      {initialOf(person.name)}
    </span>
  );
}

/** The most initials on a row before "+2". */
const ROW_MARKS = 3;

/** The initials of the people who have a thing open, on its row in the element list. */
export function RowMarks(props: { store: PresenceStore; id: string; kind: string }) {
  const people = usePeople(props.store).filter(
    (person) => person.element?.id === props.id && person.element.kind === props.kind,
  );
  if (people.length === 0) return null;
  const more = people.length - ROW_MARKS;
  return (
    <span className="flex shrink-0 items-center gap-0.5" data-testid={`presence-row-${props.id}`}>
      {people.slice(0, ROW_MARKS).map((person) => (
        <Initial key={person.who} person={person} title={hereWords(person)} />
      ))}
      {more > 0 && <span className="text-muted text-xs">+{more}</span>}
    </span>
  );
}

/**
 * The Studio's head while the mod is shared: the read-only line for a thing whose plugin this
 * person lacks, the initials of the others who have it open, and each one's initial at the field
 * they are editing. Tells the store what this person has open: the thing, and the section and
 * field around the focused control.
 */
export function StudioPresence(props: { store: PresenceStore; element: Element }) {
  const { store, element } = props;
  const here = useRef<HTMLDivElement>(null);
  const people = usePeople(store).filter(
    (person) => person.element?.id === element.id && person.element.kind === element.kind,
  );
  const [studio, setStudio] = useState<HTMLElement | null>(null);
  // Changes inside the Studio (a section opened, a list grown) move the field marks.
  const [, setTick] = useState(0);

  const ns = element.id.includes(':') ? (element.id.split(':')[0] as string) : 'minecraft';
  useEffect(() => {
    const key = { ns, id: element.id, kind: element.kind };
    store.setLocal({ element: key });
    const root = here.current?.closest<HTMLElement>('section[aria-label="Editor"]') ?? null;
    const form = root?.querySelector<HTMLElement>('[data-testid="editor-form"]') ?? null;
    setStudio(form);
    if (form === null) return () => store.setLocal({});
    const focus = (event: FocusEvent) =>
      store.setLocal({ element: key, ...whereIn(form, event.target) });
    const blur = (event: FocusEvent) => {
      if (event.relatedTarget instanceof Node && form.contains(event.relatedTarget)) return;
      store.setLocal({ element: key });
    };
    form.addEventListener('focusin', focus);
    form.addEventListener('focusout', blur);
    const watch = new MutationObserver(() => setTick((tick) => tick + 1));
    watch.observe(form, { childList: true, subtree: true });
    return () => {
      form.removeEventListener('focusin', focus);
      form.removeEventListener('focusout', blur);
      watch.disconnect();
      store.setLocal({});
    };
  }, [store, ns, element.id, element.kind]);

  const readOnly = store.readOnly(element.kind);
  return (
    <div ref={here} className="flex min-w-0 flex-wrap items-center gap-1">
      {readOnly !== null && (
        <span className="text-muted text-sm" data-testid="presence-read-only">
          {readOnly}
        </span>
      )}
      {people.length > 0 && (
        <span className="flex items-center gap-0.5" data-testid="presence-head">
          {people.map((person) => (
            <Initial key={person.who} person={person} title={hereWords(person)} />
          ))}
        </span>
      )}
      {studio !== null &&
        people.map((person) => {
          const at = person.field === undefined ? undefined : fieldControl(studio, person.field);
          return at === undefined
            ? null
            : createPortal(
                <span className="ml-1 inline-flex" data-presence-field="">
                  <Initial
                    person={person}
                    title={`${person.name} is changing this`}
                    testId={`presence-field-${person.who}`}
                  />
                </span>,
                at,
                person.who,
              );
        })}
    </div>
  );
}
