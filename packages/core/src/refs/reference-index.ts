/**
 * The project reference index (ADR 0016): which elements point at which ids.
 *
 * @packageDocumentation
 */

import type { Element, Project, ResourceLocation } from '@msm/plugin-api';
import { collectReferences, type SchemaNode } from '@msm/schemas';
import { elementKey } from '../model/element-ref';

/** One reference from an element to an id. */
export interface Reference {
  /** The referencing element. */
  from: ResourceLocation;
  /**
   * The referencing element's kind: two elements of different kinds may share an id (ADR 0156
   * D5), so a rename rewrites the reference in the element of this id and kind. The index fills
   * it on every reference it builds; a reference without it names the element by id alone.
   */
  fromKind?: string;
  /**
   * RFC 6901 pointer into the referencing element's data: to the string, to a map entry
   * whose key is the reference (`key`), or to a function line (`/lines/<n>`, with `range`).
   */
  path: string;
  /**
   * The registry of the reference without a `minecraft:` prefix, for example `item`; a tag
   * reference has `tag/<registry>`. Text references have the empty registry: a token match
   * in mcfunction text is not typed.
   */
  registry: string;
  /** The referenced id, normalised to `namespace:path` (`minecraft:` default, no `#`). */
  to: string;
  /**
   * For a text reference, the UTF-16 range of the `namespace:path` token within the line; for
   * a dotted one, of the dotted form within the string or key.
   */
  range?: { start: number; end: number };
  /** Set when the reference is an object key at `path` rather than a string value. */
  key?: true;
  /**
   * Set when the id is written in its dotted form (`ns.path`, `/` as `.`) at `range` inside a
   * language or other dotted key (ADR 0163 D10); a rename writes the new id's dotted form.
   */
  dotted?: true;
}

/** Lookups over the references of one project state. */
export interface ReferenceIndex {
  /**
   * Every reference to `id` (normalised as {@link Reference.to}), optionally only those of
   * one registry, sorted by referencing element, path and range.
   */
  referencesTo(id: string, registry?: string): Reference[];
  /**
   * Every reference made by one element, sorted by path and range: with a kind, the element of
   * that id and kind; without one, every element with the id (one, unless the id is shared).
   */
  referencesFrom(elementId: ResourceLocation, kind?: string): Reference[];
  /** Every reference in the project, sorted by referencing element, path and range. */
  all(): Reference[];
}

const MINECRAFT = 'minecraft:';

/**
 * Normalises a reference as written to `namespace:path`: drops a leading `#` and adds the
 * `minecraft:` namespace when none is written.
 *
 * @param written - The id as written, for example `#stone` or `my_mod:ruby`.
 */
export function normaliseReferenceId(written: string): string {
  const id = written.startsWith('#') ? written.slice(1) : written;
  return id.includes(':') ? id : `${MINECRAFT}${id}`;
}

function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Orders references by element (id, then kind), path, range start and then whether they are keys. */
export function compareReferences(a: Reference, b: Reference): number {
  return (
    compareText(a.from, b.from) ||
    compareText(a.fromKind ?? '', b.fromKind ?? '') ||
    compareText(a.path, b.path) ||
    (a.range?.start ?? -1) - (b.range?.start ?? -1) ||
    Number(a.key === true) - Number(b.key === true) ||
    compareText(a.to, b.to)
  );
}

/** The schema references of one element, or none when its kind has no schema. */
function schemaReferences(
  element: Element,
  resolveSchema: (kind: string) => SchemaNode | undefined,
): Reference[] {
  let node: SchemaNode | undefined;
  try {
    node = resolveSchema(element.kind);
  } catch {
    // An unresolvable schema contributes no references, as an unknown kind does.
    return [];
  }
  if (node === undefined) return [];
  return collectReferences(element.data, node).map((collected) => {
    const tag = collected.id.startsWith('#');
    const registry =
      tag && !collected.registry.startsWith('tag/')
        ? `tag/${collected.registry}`
        : collected.registry;
    const reference: Reference = {
      from: element.id,
      fromKind: element.kind,
      path: collected.path,
      registry,
      to: normaliseReferenceId(collected.id),
    };
    if (collected.key === true) reference.key = true;
    return reference;
  });
}

/**
 * Builds the reference index of a project: every string its kind's schema types with an id
 * registry (via `collectReferences`), plus whatever `textReferences` finds, for example in
 * function lines with {@link collectTextReferences}. Elements whose kind has no schema
 * contribute only text references. Pure; the result reflects `project` as passed.
 *
 * @param project - The project state.
 * @param resolveSchema - The schema of an element kind, or `undefined` when unknown.
 * @param textReferences - Extra references of one element, for text the schema cannot see.
 */
export function buildReferenceIndex(
  project: Project,
  resolveSchema: (kind: string) => SchemaNode | undefined,
  textReferences?: (element: Element) => Reference[],
): ReferenceIndex {
  const all: Reference[] = [];
  for (const namespace of project.namespaces) {
    for (const element of namespace.elements) {
      all.push(...schemaReferences(element, resolveSchema));
      if (textReferences !== undefined) all.push(...textReferences(element));
    }
  }
  all.sort(compareReferences);
  const byTarget = new Map<string, Reference[]>();
  // By the referencing element's kind and id (`elementKey`, ADR 0156 D4); a reference without
  // `fromKind` is keyed by its id alone.
  const bySource = new Map<string, Reference[]>();
  const bySourceId = new Map<string, Reference[]>();
  const push = (map: Map<string, Reference[]>, key: string, reference: Reference) => {
    const list = map.get(key);
    if (list === undefined) map.set(key, [reference]);
    else list.push(reference);
  };
  for (const reference of all) {
    push(byTarget, reference.to, reference);
    push(bySourceId, reference.from, reference);
    push(
      bySource,
      reference.fromKind === undefined
        ? reference.from
        : elementKey({ id: reference.from, kind: reference.fromKind }),
      reference,
    );
  }
  const copy = (references: readonly Reference[]): Reference[] =>
    references.map((reference) => structuredClone(reference));
  return {
    referencesTo(id, registry) {
      const found = byTarget.get(normaliseReferenceId(id)) ?? [];
      return copy(
        registry === undefined
          ? found
          : found.filter((reference) => reference.registry === registry),
      );
    },
    referencesFrom(elementId, kind) {
      if (kind === undefined) return copy(bySourceId.get(elementId) ?? []);
      // The element's own references, and those a text finder gave without a kind.
      const own = bySource.get(elementKey({ id: elementId, kind })) ?? [];
      const untyped = bySource.get(elementId) ?? [];
      return copy(untyped.length === 0 ? own : [...own, ...untyped].sort(compareReferences));
    },
    all() {
      return copy(all);
    },
  };
}
