/**
 * The session's view of the core reference index (ADR 0016): schema references through the
 * registered kinds' schemas, and text references inside function lines.
 *
 * @packageDocumentation
 */

import {
  buildReferenceIndex,
  collectTextReferences,
  type Element,
  type ElementKindRegistry,
  normaliseReferenceId,
  type Project,
  type Reference,
  type ReferenceIndex,
  type ResourceLocation,
} from '@msm/core';
import type { SchemaNode } from '@msm/schemas';
import { FUNCTION_KIND, functionLines } from './mcfunction-problems';
import {
  BUILT_IN_KIND_LOOKUP,
  type KindRegistryLookup,
  kindRegistry,
  type SchemaContext,
} from './schema-context';

/** Every element id of `project` (the ids text references are matched against). */
export function projectElementIds(project: Project): Set<string> {
  const ids = new Set<string>();
  for (const namespace of project.namespaces) {
    for (const element of namespace.elements) ids.add(element.id);
  }
  return ids;
}

const BEDROCK_EXTRAS = 'msm:bedrock_extras';

/** The registry of the thing each extras file type adds to; a mob's files are `entity_type`. */
const EXTRAS_REGISTRY: Readonly<Record<string, string>> = {
  block: 'block',
  item: 'item',
  recipe: 'recipe',
  loot_table: 'loot_table',
  function: 'function',
};

/**
 * The block, item, mob, recipe, loot table or function a Bedrock extras element adds to (ADR 0160
 * D4, B1438; the last three B1446), as a typed
 * reference at `/for` in the registry of the kind its `file` belongs to, so renaming the thing
 * renames what its Bedrock only settings name, in the same undo step.
 */
function extrasReference(element: Element): Reference[] {
  const data = element.data as { for?: unknown; file?: unknown } | null;
  const to = data?.for;
  if (typeof to !== 'string' || to === '') return [];
  const file = data?.file;
  return [
    {
      from: element.id,
      fromKind: element.kind,
      path: '/for',
      registry:
        typeof file === 'string' && Object.hasOwn(EXTRAS_REGISTRY, file)
          ? (EXTRAS_REGISTRY[file] as string)
          : 'entity_type',
      to: normaliseReferenceId(to),
    },
  ];
}

/**
 * Builds the reference index of `project`. Without a loaded schema context only text
 * references are found; with one, also the structured forms the schemas leave untyped (a
 * model's texture ids, dotted keys, a mob's model, animation set and event ids).
 *
 * @param project - The project state.
 * @param registry - The element kinds (for each kind's schema ref).
 * @param context - The loaded schema context, or `null` while schemas load.
 */
export function buildSessionReferenceIndex(
  project: Project,
  registry: ElementKindRegistry,
  context: SchemaContext | null,
): ReferenceIndex {
  const knownIds = projectElementIds(project);
  const resolveSchema = (kindId: string): SchemaNode | undefined => {
    if (context === null) return undefined;
    const kind = registry.get(kindId);
    return kind === undefined ? undefined : context.schemaIndex.resolveSchemaRef(kind.schema);
  };
  // The structured forms (ADR 0163 D10) come with the schemas, as typed references do.
  const structured = context?.structuredReferences?.(knownIds);
  const textReferences = (element: Element): Reference[] => {
    if (element.kind === BEDROCK_EXTRAS) return extrasReference(element);
    if (element.kind === FUNCTION_KIND) {
      const lines = functionLines(element);
      return lines === undefined ? [] : collectTextReferences(element, lines, knownIds);
    }
    return structured?.(element) ?? [];
  };
  return buildReferenceIndex(project, resolveSchema, textReferences);
}

/** The references a rename may rewrite, split as ADR 0156 D5 asks. */
export interface RenameReferences {
  /** Rewritten by the rename: the typed references of the element's registry, and text ones when its id is held once. */
  readonly references: Reference[];
  /**
   * Function-line references to an id two things share (ADR 0156 D5): text references are
   * untyped and may mean the other thing, so they are not rewritten unless the user ticks them
   * (they start unticked). Empty when the id is held once.
   */
  readonly textApart: Reference[];
}

/**
 * The references a rename of `element` must rewrite: every text reference (function lines are
 * untyped) and every schema reference in the registry of the element's kind, so a recipe
 * `demo:ruby` and an item `demo:ruby` written elsewhere are not confused. When `shared` (another
 * element has the id, ADR 0156 D5), the text references are set apart, not rewritten.
 *
 * @param index - The project's reference index.
 * @param element - The element being renamed.
 * @param kinds - The registered kinds (the session's kind registry); defaults to the built-in
 *   plugins' kinds.
 * @param options - `shared`: another element holds the id.
 */
export function renameReferences(
  index: ReferenceIndex,
  element: Element,
  kinds: KindRegistryLookup = BUILT_IN_KIND_LOOKUP,
  options: { readonly shared?: boolean } = {},
): RenameReferences {
  const registry = kindRegistry(element.kind, kinds);
  const references: Reference[] = [];
  const textApart: Reference[] = [];
  for (const reference of index.referencesTo(element.id)) {
    if (reference.registry === registry) references.push(reference);
    else if (reference.registry === '') {
      if (options.shared === true) textApart.push(reference);
      else references.push(reference);
    }
  }
  return { references, textApart };
}

/**
 * The references a rename of `element` rewrites by itself ({@link renameReferences}'s
 * `references`): the typed references of its registry, and the text references unless `shared`.
 *
 * @param index - The project's reference index.
 * @param element - The element being renamed.
 * @param kinds - The registered kinds; defaults to the built-in plugins' kinds.
 * @param options - `shared`: another element holds the id (text references are left out).
 */
export function referencesForRename(
  index: ReferenceIndex,
  element: Element,
  kinds: KindRegistryLookup = BUILT_IN_KIND_LOOKUP,
  options: { readonly shared?: boolean } = {},
): Reference[] {
  return renameReferences(index, element, kinds, options).references;
}

/** Lookups the session exposes over the current project's references. */
export interface SessionReferences {
  /** Every reference to `id`, optionally only those of one registry (`''` for text). */
  to(id: string, registry?: string): Reference[];
  /** Every reference made by one element; with `kind`, only that element's when two share the id. */
  from(elementId: ResourceLocation, kind?: string): Reference[];
}
