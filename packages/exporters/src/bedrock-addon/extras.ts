/**
 * Bedrock extras (ADR 0160 D4, B1433): Bedrock components and values a project adds to one
 * block's, item's or mob's Bedrock file (`msm:bedrock_extras`). The kind's lowering gives one
 * file whose JSON is `{ for, file, merge }` and whose path is never written; the assembler finds
 * the element `for` names among those that go, merges `merge` into its file of type `file`, and
 * checks the components' names (and, for blocks and items, their first-level fields) against the
 * facts' `components`: a name the facts do not list is a warning, the value going as written.
 *
 * MSM keeps writing the file's `format_version` and its identifier: a change to either is named
 * and not used. Everything else merges object by object, anything that is not an object taking
 * the place of what MSM wrote.
 *
 * Owner: B1433.
 */

import type {
  BedrockAddonFacts,
  BedrockComponentShape,
  BedrockPack,
  Json,
  JsonObject,
} from '@msm/plugin-api';
import { type OwnLine, pointerToken } from './own-files';

/** The kind of Bedrock extras. @experimental */
export const BEDROCK_EXTRAS_KIND = 'msm:bedrock_extras';

/** Which of an element's Bedrock files extras go into. @experimental */
export type BedrockExtrasFile = 'block' | 'item' | 'entity' | 'spawn_rules' | 'client_entity';

/** An extras element's data, as its lowering passes it. @experimental */
export interface BedrockExtras {
  for: string;
  file: string;
  merge: Json;
}

const isObject = (value: Json | undefined): value is JsonObject =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

/** Reads the data an extras element's lowering passes, or `undefined` when it is not that. */
export function readExtras(json: Json | undefined): BedrockExtras | undefined {
  if (!isObject(json)) return undefined;
  return {
    for: typeof json.for === 'string' ? json.for : '',
    file: typeof json.file === 'string' ? json.file : '',
    merge: json.merge ?? null,
  };
}

/** The pack and folder of each file type extras may name. @experimental */
export function extrasFolder(
  file: string,
  facts: BedrockAddonFacts,
): { pack: BedrockPack; folder: string } | undefined {
  const b = facts.paths.behaviour;
  const folders: Readonly<Record<string, { pack: BedrockPack; folder: string }>> = {
    block: { pack: 'behaviour', folder: b.blocks },
    item: { pack: 'behaviour', folder: b.items },
    entity: { pack: 'behaviour', folder: b.entities },
    spawn_rules: { pack: 'behaviour', folder: b.spawnRules },
    client_entity: { pack: 'resources', folder: facts.paths.resources.clientEntities },
  };
  return Object.hasOwn(folders, file) ? folders[file] : undefined;
}

/** A file type in words. */
export const EXTRAS_FILE_WORDS: Readonly<Record<string, string>> = {
  block: 'block file',
  item: 'item file',
  entity: 'mob file',
  spawn_rules: 'spawn rules',
  client_entity: 'look on Bedrock',
};

/** The document key whose components the facts list, by file type. */
const COMPONENT_ROOTS: Readonly<Record<string, 'blocks' | 'items' | 'entities'>> = {
  'minecraft:block': 'blocks',
  'minecraft:item': 'items',
  'minecraft:entity': 'entities',
};

const PREFIX = 'minecraft:';

/** Checks one `components` object of the merge against the facts. */
function checkComponents(
  components: Json | undefined,
  list: 'blocks' | 'items' | 'entities',
  facts: BedrockAddonFacts,
  at: string,
  lines: OwnLine[],
): void {
  const known = facts.components;
  if (known === undefined || !isObject(components)) return;
  for (const [key, value] of Object.entries(components)) {
    if (!key.startsWith(PREFIX)) continue;
    const name = key.slice(PREFIX.length);
    const where = `${at}/${pointerToken(key)}`;
    if (list === 'entities') {
      if (!known.entities.includes(name)) lines.push(unknownComponent(key, where));
      continue;
    }
    const shapes: Readonly<Record<string, BedrockComponentShape>> = known[list];
    if (!Object.hasOwn(shapes, name)) {
      lines.push(unknownComponent(key, where));
      continue;
    }
    const fields = (shapes[name] as BedrockComponentShape).fields;
    if (fields === undefined || !isObject(value)) continue;
    for (const field of Object.keys(value)) {
      if (Object.hasOwn(fields, field)) continue;
      lines.push({
        part: `the field ${field} of the component ${key}`,
        reason: 'not-checked',
        words:
          "Bedrock's list of this component's fields does not name it, so it goes as you wrote it.",
        at: `${where}/${pointerToken(field)}`,
      });
    }
  }
}

function unknownComponent(key: string, at: string): OwnLine {
  return {
    part: `the component ${key}`,
    reason: 'not-checked',
    words: "Bedrock's list of components does not name it, so it goes as you wrote it.",
    at,
  };
}

/** The component names of a merge: its `components`, a block's permutations, a mob's groups. */
function checkDocument(merge: JsonObject, facts: BedrockAddonFacts, lines: OwnLine[]): void {
  for (const [root, list] of Object.entries(COMPONENT_ROOTS)) {
    const body = merge[root];
    if (!isObject(body)) continue;
    const at = `/merge/${pointerToken(root)}`;
    checkComponents(body.components, list, facts, `${at}/components`, lines);
    const permutations = body.permutations;
    if (Array.isArray(permutations)) {
      permutations.forEach((permutation, index) => {
        if (isObject(permutation)) {
          checkComponents(
            permutation.components,
            list,
            facts,
            `${at}/permutations/${index}/components`,
            lines,
          );
        }
      });
    }
    const groups = body.component_groups;
    if (isObject(groups)) {
      for (const [group, components] of Object.entries(groups)) {
        checkComponents(
          components,
          list,
          facts,
          `${at}/component_groups/${pointerToken(group)}`,
          lines,
        );
      }
    }
  }
}

/** Whether a pointer inside the file is one MSM keeps writing: the format and the identifier. */
function kept(path: readonly string[]): boolean {
  if (path.length === 1 && path[0] === 'format_version') return true;
  return (
    path.length === 3 &&
    (path[0] as string).startsWith(PREFIX) &&
    path[1] === 'description' &&
    path[2] === 'identifier'
  );
}

function mergeInto(target: Json | undefined, merge: Json, path: string[], lines: OwnLine[]): Json {
  if (!isObject(merge)) return merge;
  const base: JsonObject = isObject(target) ? target : {};
  const out: JsonObject = { ...base };
  for (const [key, value] of Object.entries(merge)) {
    const inner = [...path, key];
    if (kept(inner)) {
      lines.push({
        part: `its change to ${inner.join('.')}`,
        reason: 'identifier-clash',
        words:
          'MCSuperMods writes the name and the format version itself, so this change is not used.',
        at: `/merge/${inner.map(pointerToken).join('/')}`,
      });
      continue;
    }
    out[key] = mergeInto(base[key], value, inner, lines);
  }
  return out;
}

/**
 * Merges extras into the JSON of their element's file and checks their components.
 *
 * @param target - The file MSM wrote for the element.
 * @param merge - The extras' `merge`, an object.
 * @param facts - The add-on facts.
 * @returns The merged file and the lines for the extras element (each with its field).
 * @experimental
 */
export function mergeExtras(
  target: Json,
  merge: JsonObject,
  facts: BedrockAddonFacts,
): { json: Json; lines: OwnLine[] } {
  const lines: OwnLine[] = [];
  checkDocument(merge, facts, lines);
  const json = mergeInto(target, merge, [], lines);
  return { json, lines };
}
