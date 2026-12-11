/**
 * The things a recipe names (B1228b): every item id and `#tag` in its ingredients and result,
 * and an item tag's first members, from the project's own tag over Minecraft's (read through the
 * view's vanilla reader). A small walk of the tag files, not the live views worker: the recipe
 * view shows a few members in turn, not a tag's whole resolution (the tag's own view does that).
 *
 * @packageDocumentation
 */

import type { Json, Project } from '@msm/plugin-api';
import { useEffect, useState } from 'react';
import { recipeResult } from '../../components/recipe-grid/recipe-words';
import type { VanillaFolderFiles } from '../vanilla-data';

type JsonObject = { [key: string]: Json };

const isObject = (value: Json | undefined): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** How many of a tag's members the view shows in turn. */
export const TAG_MEMBERS_SHOWN = 8;

/** The kind of a project's item tag. */
const ITEM_TAG_KIND = 'minecraft:tag/item';

const namespaced = (id: string): string => (id.includes(':') ? id : `minecraft:${id}`);

/** Every id and `#tag` a recipe names (ingredients and result), each once, in order. */
export function recipeThings(recipe: Json | undefined): string[] {
  const out = new Set<string>();
  const visit = (value: Json | undefined, key: string): void => {
    if (key === 'type' || key === 'group' || key === 'category' || key === 'pattern') return;
    if (typeof value === 'string') {
      if (value.trim() !== '') out.add(value);
      return;
    }
    if (Array.isArray(value)) {
      for (const entry of value) visit(entry, '');
      return;
    }
    if (isObject(value)) {
      if (key === 'key') {
        for (const entry of Object.values(value)) visit(entry, '');
        return;
      }
      for (const [inner, entry] of Object.entries(value)) {
        if (key !== '' && inner !== 'id' && inner !== 'item') continue;
        visit(entry, inner);
      }
    }
  };
  if (isObject(recipe)) {
    for (const [key, value] of Object.entries(recipe)) {
      if (key === 'result' || key === 'output') continue;
      visit(value, key);
    }
    const result = recipeResult(recipe).id;
    if (result !== undefined) out.add(result);
  }
  return [...out];
}

/** The `#tag` ids among {@link recipeThings}, without the `#`, namespaced. */
export function recipeTags(recipe: Json | undefined): string[] {
  return recipeThings(recipe)
    .filter((id) => id.startsWith('#'))
    .map((id) => namespaced(id.slice(1)));
}

/** A tag file's entries (`values`) and whether it replaces what is below. */
function entriesOf(data: Json | undefined): { values: string[]; replace: boolean } {
  if (!isObject(data)) return { values: [], replace: false };
  const values: string[] = [];
  for (const entry of Array.isArray(data.values) ? data.values : []) {
    if (typeof entry === 'string') values.push(entry);
    else if (isObject(entry) && typeof entry.id === 'string') values.push(entry.id);
  }
  return { values, replace: data.replace === true };
}

/**
 * The first members of an item tag: the project's tag file over Minecraft's (`vanilla`, the
 * `tags/item` folder, or `null` when it is not read), nested tags walked in order, each item
 * once, at most {@link TAG_MEMBERS_SHOWN}.
 */
export function tagMembers(
  tagId: string,
  project: Project,
  vanilla: VanillaFolderFiles | null,
  limit = TAG_MEMBERS_SHOWN,
): string[] {
  const own = new Map<string, Json>();
  for (const namespace of project.namespaces) {
    for (const element of namespace.elements) {
      if (element.kind === ITEM_TAG_KIND) own.set(namespaced(element.id), element.data);
    }
  }
  const out: string[] = [];
  const seen = new Set<string>();
  const walk = (id: string, depth: number): void => {
    if (out.length >= limit || depth > 8 || seen.has(id)) return;
    seen.add(id);
    const mine = entriesOf(own.get(id));
    const values = mine.replace
      ? mine.values
      : [...entriesOf(vanilla?.[id]).values, ...mine.values];
    for (const value of values) {
      if (out.length >= limit) return;
      if (value.startsWith('#')) walk(namespaced(value.slice(1)), depth + 1);
      else {
        const item = namespaced(value);
        if (!out.includes(item)) out.push(item);
      }
    }
  };
  walk(namespaced(tagId), 0);
  return out;
}

/** Whether showing a tag may need Minecraft's files: a tag of the `minecraft` namespace. */
export function needsMinecraftTag(tagId: string): boolean {
  return namespaced(tagId).startsWith('minecraft:');
}

const recipeTypeCache = new Map<string, Promise<readonly string[] | null>>();

/**
 * The recipe types a target has: its `recipe_serializer` registry, read once per target through
 * the preload bridge (`window.msm`, as `vanilla-data.ts` reads; nothing under `liveviews/` reads
 * the session). `null` when it cannot be read (no bridge), so nothing is said.
 */
export function recipeTypesOf(targetId: string): Promise<readonly string[] | null> {
  let entry = recipeTypeCache.get(targetId);
  if (entry === undefined) {
    entry = (async () => {
      const bytes = await (window as Partial<Window>).msm?.targets.readVendored(
        targetId,
        'mcmetaRegistries',
      );
      const list = (JSON.parse(new TextDecoder().decode(bytes)) as { recipe_serializer?: Json })
        .recipe_serializer;
      return Array.isArray(list) ? (list as string[]) : null;
    })().catch(() => null);
    recipeTypeCache.set(targetId, entry);
  }
  return entry;
}

/** {@link recipeTypesOf} as a hook: `null` until known. */
export function useRecipeTypes(targetId: string): readonly string[] | null {
  const [types, setTypes] = useState<readonly string[] | null>(null);
  useEffect(() => {
    let live = true;
    setTypes(null);
    void recipeTypesOf(targetId).then((found) => {
      if (live) setTypes(found);
    });
    return () => {
      live = false;
    };
  }, [targetId]);
  return types;
}
