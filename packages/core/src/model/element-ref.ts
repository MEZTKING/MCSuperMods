/**
 * Ids unique within an id space (ADR 0156): an element is addressed by its id and its kind, and
 * two elements clash only when they have the same id and their kinds' id spaces meet.
 *
 * @packageDocumentation
 */

import type { Element, Project, ResourceLocation } from '@msm/plugin-api';

/** An element named by its id and its kind (ADR 0156 D4). */
export interface ElementRef {
  /** The element's id. */
  readonly id: ResourceLocation | string;
  /** The element's kind id. */
  readonly kind: string;
}

/**
 * The id spaces of a kind, by kind id: the host's lookup, for example
 * `(kind) => idSpacesOf(registry, kind)`.
 */
export type IdSpacesLookup = (kindId: string) => readonly string[];

/** The space that is the whole project: it meets every space. */
export const WHOLE_PROJECT_SPACE = '*';

const WHOLE: readonly string[] = Object.freeze([WHOLE_PROJECT_SPACE]);

/**
 * A string key for maps of elements: the kind and the id joined by a space (neither holds one).
 * Never persisted.
 *
 * @param ref - The element, or its id and kind.
 */
export function elementKey(ref: ElementRef): string {
  return `${ref.kind} ${ref.id}`;
}

/**
 * The id spaces of a kind (ADR 0156 D2): its {@link ElementKind.idSpaces}, `['*']` when it
 * declares none, and `['*']` for a kind that is not registered (an element of an unregistered
 * kind is still loaded whatever its id, but a new element may not take its id).
 *
 * @param registry - Anything that finds a registered kind by id, such as `ElementKindRegistry`.
 * @param kindId - The kind id.
 */
export function idSpacesOf(
  registry: { get(id: string): { readonly idSpaces?: readonly string[] } | undefined },
  kindId: string,
): readonly string[] {
  return registry.get(kindId)?.idSpaces ?? WHOLE;
}

/**
 * Whether two lists of id spaces meet: either holds `*`, or they share a space.
 *
 * @param a - One kind's spaces.
 * @param b - Another kind's spaces.
 */
export function spacesMeet(a: readonly string[], b: readonly string[]): boolean {
  if (a.includes(WHOLE_PROJECT_SPACE) || b.includes(WHOLE_PROJECT_SPACE)) return true;
  return a.some((space) => b.includes(space));
}

/**
 * Whether two elements (or refs) clash: the same id, and the same kind or kinds whose spaces
 * meet.
 *
 * @param a - One element.
 * @param b - Another.
 * @param spacesOf - The id spaces of a kind.
 */
export function refsClash(a: ElementRef, b: ElementRef, spacesOf: IdSpacesLookup): boolean {
  if (a.id !== b.id) return false;
  if (a.kind === b.kind) return true;
  return spacesMeet(spacesOf(a.kind), spacesOf(b.kind));
}

/**
 * The elements of a project that clash with `element` (ADR 0156 D1), in project order. The
 * element itself (the same id and kind as `options.except`) is left out.
 *
 * @param project - The project.
 * @param element - The element, or the id and kind, to check.
 * @param spacesOf - The id spaces of a kind.
 * @param options - `except`: an element not counted, for example the one being renamed.
 */
export function clashes(
  project: Project,
  element: ElementRef,
  spacesOf: IdSpacesLookup,
  options: { readonly except?: ElementRef } = {},
): Element[] {
  const found: Element[] = [];
  for (const namespace of project.namespaces) {
    for (const other of namespace.elements) {
      if (other.id !== element.id) continue;
      if (
        options.except !== undefined &&
        other.id === options.except.id &&
        other.kind === options.except.kind
      ) {
        continue;
      }
      if (refsClash(element, other, spacesOf)) found.push(other);
    }
  }
  return found;
}

/**
 * The ids held by more than one element of a project, each with its kinds in kind order.
 *
 * @param project - The project.
 * @returns Shared id to the kinds that hold it; an id held once is not listed.
 */
export function sharedIds(project: Project): Map<string, string[]> {
  const kinds = new Map<string, string[]>();
  for (const namespace of project.namespaces) {
    for (const element of namespace.elements) {
      const list = kinds.get(element.id);
      if (list === undefined) kinds.set(element.id, [element.kind]);
      else list.push(element.kind);
    }
  }
  const shared = new Map<string, string[]>();
  for (const [id, list] of kinds) {
    if (list.length > 1) shared.set(id, [...list].sort(compareText));
  }
  return shared;
}

/**
 * Orders elements by id, then by kind (ADR 0156 D4): the order of load, lowering, expansion and
 * saving. For elements with unique ids it is the order by id.
 *
 * @param a - One element.
 * @param b - Another.
 */
export function compareElements(a: ElementRef, b: ElementRef): number {
  return compareText(a.id, b.id) || compareText(a.kind, b.kind);
}

function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Thrown when a command names an element by an id two elements share and no kind (ADR 0156 D4):
 * no edit ever lands on the wrong element silently.
 */
export class AmbiguousElementError extends Error {
  /** The shared id. */
  readonly id: string;
  /** The kinds that hold it, in kind order. */
  readonly kinds: readonly string[];

  /**
   * @param id - The shared id.
   * @param kinds - The kinds that hold it.
   */
  constructor(id: string, kinds: readonly string[]) {
    const sorted = [...kinds].sort(compareText);
    super(`Two things share the id "${id}" (${sorted.join(', ')}); say which kind.`);
    this.name = 'AmbiguousElementError';
    this.id = id;
    this.kinds = sorted;
  }
}
