/**
 * Test helpers for the Bedrock lowerings of recipes, loot tables and functions: the real add-on
 * facts and measured item tables of a built-in target, a lowering context over a made-up
 * project, and a resolver that answers item references as the host does (A4): a file whose
 * reference has no answer is removed whole.
 */
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  type BedrockAddonFacts,
  type BedrockFile,
  type BedrockItemTables,
  type BedrockLowerContext,
  type Element,
  isBedrockRef,
  type Json,
  type JsonObject,
} from '@msm/plugin-api';
import { defaultTargetId, targetById, targetFacts } from '@msm/targets';

/** The add-on facts and item tables of a built-in target. */
export async function loadFacts(
  targetId = defaultTargetId,
): Promise<{ facts: BedrockAddonFacts; tables: BedrockItemTables }> {
  const target = targetById(targetId)?.target;
  const facts = await target?.loadBedrockAddonFacts?.();
  const conversion = await target?.loadConversionFacts?.();
  const tables = await conversion?.bedrock.loadItemTables?.();
  if (facts === undefined || tables === undefined) throw new Error(`${targetId}: no facts`);
  return { facts, tables };
}

/** An element of the made-up project. */
export function element(kind: string, id: string, data: Json): Element {
  return {
    formatVersion: 1,
    id: id as Element['id'],
    kind,
    data,
    meta: { createdAt: '2026-12-11T00:00:00.000Z' },
  };
}

/** A lowering context over `project`, the element's id as its Bedrock identifier. */
export function contextFor(
  facts: BedrockAddonFacts,
  project: readonly Element[],
  bedrockId: string,
  targetId = defaultTargetId,
): BedrockLowerContext {
  const target = targetFacts(targetId);
  if (target === undefined) throw new Error(`no target ${targetId}`);
  return {
    facts,
    target,
    bedrockId,
    pictureOf: () => undefined,
    projectElement: (kind, id) => project.find((one) => one.kind === kind && one.id === id),
  };
}

/** A file's JSON. */
export function jsonOf(file: BedrockFile | undefined): JsonObject {
  const contents = file?.contents;
  if (contents === undefined || !('json' in contents)) throw new Error('no JSON file');
  return contents.json as JsonObject;
}

/** Why a file was removed: the Java name and the reason. */
export interface Refusal {
  java: string;
  reason: 'missing-name' | 'data-value';
}

/**
 * A file's JSON with its references answered as the host answers them over the measured item
 * tables (`name`, `name_with_data`, `data`, `key`), the six tier tags and the project's items
 * and tags; `refused` when a reference has no answer, which removes the file.
 */
export function resolveFile(
  file: BedrockFile | undefined,
  tables: BedrockItemTables,
  facts: BedrockAddonFacts,
  project: readonly string[] = [],
): { json: JsonObject; refused?: Refusal } {
  let refused: Refusal | undefined;
  const walk = (value: Json): Json => {
    if (isBedrockRef(value)) {
      const { ref, java, as } = value.$msm;
      const id = String(java);
      if (ref === 'item_tag') {
        const tag = id.slice(1);
        if (facts.recipes.ingredientTags.includes(tag) || project.includes(id)) return tag;
      } else if (ref === 'item' && project.includes(id)) {
        return as === 'data' ? 0 : id;
      } else if (ref === 'item') {
        const item = tables.toBedrock[id];
        if (item !== undefined && !tables.notCarried.includes(id)) {
          if (as === 'data') return item.data;
          if (as === 'key') return item.data === 0 ? item.name : `${item.name}:${item.data}`;
          if (as === 'name_with_data' || item.data === 0) return item.name;
          refused ??= { java: id, reason: 'data-value' };
          return null;
        }
      }
      refused ??= { java: id, reason: 'missing-name' };
      return null;
    }
    if (Array.isArray(value)) return value.map(walk);
    if (value === null || typeof value !== 'object') return value;
    return Object.fromEntries(Object.entries(value).map(([key, one]) => [key, walk(one)]));
  };
  const json = walk(jsonOf(file)) as JsonObject;
  return refused === undefined ? { json } : { json, refused };
}

const EXAMPLES = fileURLToPath(new URL('../../../../examples/', import.meta.url));

/** Every folder under `root` that holds an `msm.project.json`. */
async function projectFolders(root: string): Promise<string[]> {
  const out: string[] = [];
  const entries = await readdir(root, { withFileTypes: true });
  if (entries.some((entry) => entry.isFile() && entry.name === 'msm.project.json')) out.push(root);
  for (const entry of entries) {
    if (entry.isDirectory() && entry.name !== 'content' && entry.name !== 'assets') {
      out.push(...(await projectFolders(join(root, entry.name))));
    }
  }
  return out;
}

/** Every element file under a project's `content/`. */
async function elementsOf(folder: string): Promise<Element[]> {
  const files = await readdir(join(folder, 'content'), { recursive: true, withFileTypes: true });
  const out: Element[] = [];
  for (const file of files) {
    if (!file.isFile() || !file.name.endsWith('.json')) continue;
    out.push(JSON.parse(await readFile(join(file.parentPath, file.name), 'utf8')) as Element);
  }
  return out.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/** Every project of the library's mirror (`examples/`), with its target and elements. */
export async function libraryProjects(): Promise<{ targetId: string; elements: Element[] }[]> {
  const out: { targetId: string; elements: Element[] }[] = [];
  for (const folder of await projectFolders(EXAMPLES)) {
    const project = JSON.parse(await readFile(join(folder, 'msm.project.json'), 'utf8')) as {
      targets: string[];
    };
    out.push({
      targetId: project.targets[0] ?? defaultTargetId,
      elements: await elementsOf(folder),
    });
  }
  return out;
}
