/**
 * **Who is here** (ADR 0162 D4, brief B1480): each person in the shared mod with their coloured
 * initial and what they have open, in words. Shown by the panel (B1481); lazy with it.
 *
 * @packageDocumentation
 */

import type { Project } from '@msm/core';
import { displayNameOf } from '../../session/plain-problems';
import type { PersonPresence, PresenceStore } from '../../session/together/presence/store';
import { Initial, usePeople } from './PresenceBadge';

/** What a person has open, in words: "Ruby block, in Looks", or "Looking around". */
export function openWords(person: PersonPresence, project: Project | null): string {
  if (person.element === undefined) return 'Looking around';
  const { id, kind } = person.element;
  const element = project?.namespaces
    .flatMap((namespace) => namespace.elements)
    .find((each) => each.id === id && each.kind === kind);
  const name = element === undefined ? 'something new' : displayNameOf(element);
  return person.section === undefined ? name : `${name}, in ${person.section}`;
}

/** The list: everyone else in the mod and what they have open. */
export function WhoIsHere(props: { store: PresenceStore; project: Project | null }) {
  const people = usePeople(props.store);
  return (
    <section aria-label="Who is here" data-testid="who-is-here" className="flex flex-col gap-1">
      <h3 className="font-medium text-sm">Who is here</h3>
      {people.length === 0 ? (
        <p className="text-muted text-sm" data-testid="who-is-here-empty">
          Nobody else is here yet.
        </p>
      ) : (
        <ul className="flex flex-col gap-1">
          {people.map((person) => (
            <li
              key={person.who}
              className="flex min-w-0 items-center gap-2 text-sm"
              data-testid={`who-is-here-${person.who}`}
            >
              <Initial person={person} />
              <span className="font-medium">{person.name}</span>
              <span className="min-w-0 truncate text-muted">
                {openWords(person, props.project)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default WhoIsHere;
