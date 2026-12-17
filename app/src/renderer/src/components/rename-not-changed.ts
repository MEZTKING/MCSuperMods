/**
 * The places a rename left (ADR 0163 D10): the old id still written as a token inside text the
 * reference index does not see, such as a script line or NBT text (reserve B1512 would change
 * them). Read after the rename, every place that still names the old id and holds no reference
 * is one the rename did not change. Pure and importing nothing of the first paint, so `App.tsx`
 * loads it after a rename (ADR 0161 F15).
 *
 * @packageDocumentation
 */

import type { Element, Project, Reference, ResourceLocation } from '@msm/core';

/** A written id: the text references' token rule (ADR 0016). */
const TOKEN = /[a-z0-9_.\-/:]+/g;

/** How many places the sentence names before "and N more". */
const SHOWN = 5;

/**
 * Where `oldId` is still written as a whole token in a string or key of `project`'s elements
 * with no reference at that place: "Chime script, line 4" for a line, the thing's name
 * otherwise, each once, in project order.
 *
 * @param project - The project after the rename.
 * @param referencesFrom - The references one element makes (the session's `references.from`).
 * @param oldId - The id before the rename.
 * @param nameOf - A thing's name in words (`displayNameOf`).
 */
export function placesNotChanged(
  project: Project | null,
  referencesFrom: (id: ResourceLocation, kind: string) => readonly Reference[],
  oldId: string,
  nameOf: (element: Element) => string,
): string[] {
  const places: string[] = [];
  for (const element of project?.namespaces.flatMap((namespace) => namespace.elements) ?? []) {
    let references: readonly Reference[] | undefined;
    const check = (text: string, path: string, key: boolean) => {
      if (!text.includes(oldId) || text.match(TOKEN)?.includes(oldId) !== true) return;
      references ??= referencesFrom(element.id, element.kind);
      if (references.some((entry) => entry.path === path && (entry.key === true) === key)) return;
      const line = /^\/lines\/(\d+)$/.exec(path)?.[1];
      const name = nameOf(element);
      const where = line === undefined ? name : `${name}, line ${Number(line) + 1}`;
      if (!places.includes(where)) places.push(where);
    };
    const visit = (value: unknown, path: string) => {
      if (typeof value === 'string') check(value, path, false);
      else if (value !== null && typeof value === 'object') {
        for (const [name, item] of Object.entries(value)) {
          const at = `${path}/${name.replaceAll('~', '~0').replaceAll('/', '~1')}`;
          if (!Array.isArray(value)) check(name, at, true);
          visit(item, at);
        }
      }
    };
    visit(element.data, '');
  }
  return places;
}

/**
 * The sentence after a rename naming the places it did not change, or `''` when there are none.
 *
 * @param places - {@link placesNotChanged}'s places.
 */
export function notChangedSentence(places: readonly string[]): string {
  if (places.length === 0) return '';
  const more = places.length > SHOWN ? ` and ${places.length - SHOWN} more` : '';
  return `Ids inside scripts and NBT text were not changed: ${places.slice(0, SHOWN).join('; ')}${more}.`;
}

/**
 * The message after a rename with the places it did not change, or `undefined` when there are
 * none (`App.tsx` keeps its message then).
 *
 * @param text - The message the rename showed ("Renamed … ; N references rewritten.").
 * @param project - The project after the rename.
 * @param referencesFrom - The references one element makes (the session's `references.from`).
 * @param oldId - The id before the rename.
 * @param nameOf - A thing's name in words (`displayNameOf`).
 */
export function renamedText(
  text: string,
  project: Project | null,
  referencesFrom: (id: ResourceLocation, kind: string) => readonly Reference[],
  oldId: string,
  nameOf: (element: Element) => string,
): string | undefined {
  const sentence = notChangedSentence(placesNotChanged(project, referencesFrom, oldId, nameOf));
  return sentence === '' ? undefined : `${text} ${sentence}`;
}
