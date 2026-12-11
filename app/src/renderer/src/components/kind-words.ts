/**
 * Two things with one name (ADR 0156 D7): Minecraft lets a block's block state and its item
 * definition, a block tag and an item tag, or a configured and a placed feature share a name.
 * Where such things are shown together, each says what it is in words ("Ruby: how the block
 * looks", "Ruby: how the item looks"), and only then; ids stay under More options (ADR 0148).
 * Pure and small: the element list is drawn at first paint.
 *
 * @packageDocumentation
 */

import {
  type Element,
  type Problem,
  type Project,
  type ResourceLocation,
  sharedIds,
} from '@msm/core';
import { problemThingName } from '../session/plain-problems';

/** What a thing of a kind is, in words that follow its name ("Ruby: how the block looks"). */
const KIND_THING_WORDS: Readonly<Record<string, string>> = {
  'minecraft:block_definition': 'how the block looks',
  'minecraft:item_definition': 'how the item looks',
  'minecraft:model': 'its model',
  'minecraft:equipment': 'how the armour looks',
  'minecraft:recipe': 'how it is made',
  'minecraft:loot_table': 'what it drops',
  'minecraft:advancement': 'advancement',
  'minecraft:function': 'function',
  'minecraft:predicate': 'check',
  'minecraft:item_modifier': 'item change',
  'minecraft:worldgen/configured_feature': 'the feature',
  'minecraft:worldgen/placed_feature': 'where the feature goes',
  'minecraft:worldgen/configured_carver': 'the carver',
  'minecraft:worldgen/structure': 'the structure',
  'minecraft:worldgen/structure_set': 'where the structure goes',
  'minecraft:worldgen/template_pool': 'building pool',
  'minecraft:worldgen/processor_list': 'block changer',
  'minecraft:structure_template': 'building',
  'minecraft:particle': 'particle picture',
  'minecraft:sounds': 'sounds',
  'minecraft:lang': 'names and text',
};

const TAG_PREFIX = 'minecraft:tag/';

/** Words of a path part, lower case ("damage_type" reads "damage type"). */
function words(part: string): string {
  return part.replace(/_/g, ' ').trim();
}

/**
 * What a thing of `kind` is, in lower-case words that follow its name: the table's words, a
 * tag's registry and "tag" ("block tag"), else words of the kind's last part ("damage type").
 */
export function kindThingWords(kind: string): string {
  const own = KIND_THING_WORDS[kind];
  if (own !== undefined) return own;
  if (kind.startsWith(TAG_PREFIX)) {
    const registry = kind.slice(TAG_PREFIX.length).split('/').pop() ?? '';
    return `${words(registry === 'entity_type' ? 'mob' : registry)} tag`;
  }
  const last =
    kind
      .slice(kind.indexOf(':') + 1)
      .split('/')
      .pop() ?? kind;
  return words(last) || kind;
}

/** A row's label for a thing whose name another shown thing shares: "Ruby: how the block looks". */
export function sharedRowLabel(name: string, kind: string): string {
  return `${name}: ${kindThingWords(kind)}`;
}

/**
 * The thing's name inside a sentence when another thing shares its id: "Ruby (how the block
 * looks)"; the plain name otherwise.
 */
export function sharedThingName(name: string, kind: string | undefined, shared: boolean): string {
  return shared && kind !== undefined ? `${name} (${kindThingWords(kind)})` : name;
}

/** The ids two or more of `elements` hold (each of them then says its kind). */
export function repeatedIds(elements: readonly Element[]): ReadonlySet<string> {
  const seen = new Set<string>();
  const repeated = new Set<string>();
  for (const element of elements) {
    if (seen.has(element.id)) repeated.add(element.id);
    else seen.add(element.id);
  }
  return repeated;
}

/**
 * The kind to pass with an element's id to an opener (`select`, a Studio host's `openElement`):
 * `[kind]` when another thing of `project` shares the id (ADR 0156 D7), else nothing, so an id
 * held once opens as it always has.
 */
export function kindArgs(
  project: Project | null | undefined,
  element: { readonly id: string; readonly kind: string },
): [] | [string] {
  return isSharedId(project, element.id) ? [element.kind] : [];
}

/** Whether another element of `project` shares `id`. */
export function isSharedId(project: Project | null | undefined, id: string): boolean {
  return project != null && sharedIds(project).has(id);
}

/**
 * The display name of the thing a problem is on, with its kind's words when another thing shares
 * its id and the problem names the kind ("Ruby (how the block looks)"); "your mod" when it is on
 * none.
 */
export function problemThingWords(project: Project | null, problem: Problem): string {
  const name = problemThingName(project, problem);
  return problem.elementId === undefined || problem.elementKind === undefined
    ? name
    : sharedThingName(name, problem.elementKind, isSharedId(project, problem.elementId));
}

/** {@link problemThingWords} as a row heads it: "Ruby: how the block looks". */
export function problemThingLabel(project: Project | null, problem: Problem): string {
  const name = problemThingName(project, problem);
  return problem.elementId === undefined ||
    problem.elementKind === undefined ||
    !isSharedId(project, problem.elementId)
    ? name
    : sharedRowLabel(name, problem.elementKind);
}

/**
 * The element a problem is on, as `select` and `navigateTo` take it: with its kind when the
 * problem names one (an id two things share, ADR 0156 D7), else its id. Call it only on a problem
 * with an `elementId`.
 */
export function problemElement(
  problem: Problem,
): ResourceLocation | { readonly id: ResourceLocation; readonly kind: string } {
  const id = problem.elementId as ResourceLocation;
  return problem.elementKind === undefined ? id : { id, kind: problem.elementKind };
}
