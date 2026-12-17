/**
 * The function lines of a shared name for the rename dialog (ADR 0156 D5): two things of
 * different kinds share the id, and a function line names it without saying which, so the lines
 * are listed unticked under one sentence. Pure, so the session tests and `App.tsx`'s lazy load use
 * it without the dialog's chunk; `RenameSharedLines.tsx` draws it.
 *
 * @packageDocumentation
 */

import {
  type Element,
  findElement,
  type Project,
  parseJsonPointer,
  type Reference,
} from '@msm/core';
import { displayNameOf } from '../session/plain-problems';
import { sharedThingName } from './kind-words';

/** The function lines of a shared name, for {@link RenameElementDialog} (ADR 0156 D5). */
export interface SharedNameLines {
  /** This thing in words ("Ruby (how the block looks)"). */
  readonly thing: string;
  /** The other thing or things with the name, in words ("Ruby (how the item looks)"). */
  readonly other: string;
  /** Each line: the reference, where it is ("Ruby tools, line 3") and the line's text. */
  readonly lines: readonly {
    readonly reference: Reference;
    readonly where: string;
    readonly text: string;
  }[];
}

/**
 * The function lines of `element`'s shared name for the rename dialog: `textApart` (the session's
 * `renameReferencesFor`) with where each is and its text, and the things in words.
 */
export function sharedNameLines(
  project: Project,
  element: Element,
  textApart: readonly Reference[],
): SharedNameLines {
  const words = (entry: Element) => sharedThingName(displayNameOf(entry), entry.kind, true);
  const others = project.namespaces
    .flatMap((namespace) => namespace.elements)
    .filter((entry) => entry.id === element.id && entry.kind !== element.kind);
  return {
    thing: words(element),
    other: others.map(words).join(' and '),
    lines: textApart.map((reference) => {
      const from = findElement(project, reference.from, reference.fromKind);
      const line = Number(/^\/lines\/(\d+)$/.exec(reference.path)?.[1] ?? Number.NaN);
      // The line, or for a dotted key or string (ADR 0163 D10) the key or the string itself.
      const segments = parseJsonPointer(reference.path);
      const value = segments.reduce<unknown>(
        (data, name) => (data as Record<string, unknown> | undefined)?.[name],
        from?.data,
      );
      const text =
        reference.key === true ? (segments.at(-1) ?? '') : typeof value === 'string' ? value : '';
      const name = from === undefined ? reference.from : displayNameOf(from);
      return {
        reference,
        where: Number.isNaN(line) ? name : `${name}, line ${line + 1}`,
        text,
      };
    }),
  };
}

/** ADR 0156 D5's sentence over the unticked function lines of a shared name. */
export function sharedNameSentence(id: string, apart: SharedNameLines): string {
  return `These function lines name ${id}, which is also the name of ${apart.other}. Tick the ones that mean this ${apart.thing}.`;
}
