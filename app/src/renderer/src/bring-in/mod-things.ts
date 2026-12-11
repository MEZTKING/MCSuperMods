/**
 * The blocks, items and mobs a mod's files name (ADR 0151 D10; B1250), each with what its files
 * say about it and what is set in its code. A mod registers its things in its code, which MSM
 * never reads; its files still name them: block states and item definitions (B1237 C10: at least
 * as fully as its language files in four of five mods), language keys (`block.<ns>.*`,
 * `item.<ns>.*`, `entity.<ns>.*`), loot tables (`blocks/…`, `entities/…`) and mob pictures
 * (`textures/entity/…`, the only file that names a mob besides its language key). What each file
 * says: its look (block state, item definition, model), its drops, the recipes that make it and
 * the lists (tags) it is in; the rest ("how hard it is", "its health") is set in its code, and
 * B1251's numbers after a Play give it.
 *
 * Pure and linear in the project's size. Ids stay in the refs (More options, ADR 0130).
 *
 * @packageDocumentation
 */

import type { ElementRef, Json, JsonObject, Project } from '@msm/core';
import type { BringInModInfo, BringInOpened } from '../../../shared/bring-in';
import { wordsOfId } from '../session/plain-problems';

/** What a thing of a mod is. */
export type ModThingKind = 'block' | 'item' | 'mob';

/** One thing a file says about a thing, with the elements that say it. */
export interface ModThingFact {
  readonly sentence: string;
  readonly open: readonly ElementRef[];
}

/** A block, item or mob a mod's files name. */
export interface ModThing {
  /** `<kind> <id>`, unique in the list. */
  readonly key: string;
  readonly kind: ModThingKind;
  /** Its id (`<namespace>:<path>`), for More options. */
  readonly id: string;
  /** Its name: the mod's language, else its id in words. */
  readonly name: string;
  /** What its files say about it. */
  readonly facts: readonly ModThingFact[];
  /** What is set in its code, in one sentence. */
  readonly inCode: string;
}

/** The things of a mod, by kind, each sorted by name. */
export interface ModThings {
  readonly blocks: readonly ModThing[];
  readonly items: readonly ModThing[];
  readonly mobs: readonly ModThing[];
}

const BLOCK_STATE = 'minecraft:block_definition';
const ITEM_LOOK = 'minecraft:item_definition';
const LANG = 'minecraft:lang';
const LOOT = 'minecraft:loot_table';
const RECIPE = 'minecraft:recipe';
const TAG_KINDS: Readonly<Record<string, ModThingKind>> = Object.freeze({
  'minecraft:tag/block': 'block',
  'minecraft:tag/item': 'item',
  'minecraft:tag/entity_type': 'mob',
});

/** What is set in a thing's code, by its kind. */
export const IN_CODE_WORDS: Readonly<Record<ModThingKind, string>> = Object.freeze({
  block:
    'How hard it is to break, how it stands up to explosions and what it does are set in its code.',
  item: 'How many stack together, how long it lasts and what it does are set in its code.',
  mob: 'Its health, size and how it behaves are set in its code.',
});

/** The drops of a block or mob that no loot table gives. */
export const DROPS_IN_CODE_WORDS = 'What it drops is set in its code: no file gives its drops.';

function isObject(value: Json | undefined): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const namespaceOf = (id: string): string => (id.includes(':') ? id.slice(0, id.indexOf(':')) : '');
const pathOf = (id: string): string => (id.includes(':') ? id.slice(id.indexOf(':') + 1) : id);
const full = (id: string): string => (id.includes(':') ? id : `minecraft:${id}`);

/** The id a recipe makes (`result` or `output`, as text or `{ id }` / `{ item }`), or `undefined`. */
function recipeResultId(recipe: Json | undefined): string | undefined {
  if (!isObject(recipe)) return undefined;
  const result = recipe.result ?? recipe.output;
  if (typeof result === 'string') return result;
  if (!isObject(result)) return undefined;
  if (typeof result.id === 'string') return result.id;
  return typeof result.item === 'string' ? result.item : undefined;
}

/** Joins words as a list: `a`, `a and b`, `a, b and c`. */
function listWords(words: readonly string[]): string {
  if (words.length <= 1) return words[0] ?? '';
  return `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
}

/** The items a loot table gives, by name, each once. */
function lootItems(table: Json | undefined, name: (id: string) => string): string[] {
  const out = new Set<string>();
  const visit = (entry: Json): void => {
    if (!isObject(entry)) return;
    if (Array.isArray(entry.children)) for (const child of entry.children) visit(child);
    const type = typeof entry.type === 'string' ? pathOf(entry.type) : 'item';
    if (type === 'item' && typeof entry.name === 'string') out.add(name(entry.name));
  };
  const pools = isObject(table) && Array.isArray(table.pools) ? table.pools : [];
  for (const pool of pools) {
    if (isObject(pool) && Array.isArray(pool.entries))
      for (const entry of pool.entries) visit(entry);
  }
  return [...out];
}

/** The ids a tag lists (`values`, plain or `{ id }`), tags of tags left out. */
function tagValues(data: Json | undefined): string[] {
  const values = isObject(data) && Array.isArray(data.values) ? data.values : [];
  const out: string[] = [];
  for (const value of values) {
    const id = typeof value === 'string' ? value : isObject(value) ? value.id : undefined;
    if (typeof id === 'string' && !id.startsWith('#')) out.push(full(id));
  }
  return out;
}

/** The mob a picture below `textures/entity/` stands for: its first folder or its file name. */
function mobOfPicture(path: string): string | undefined {
  const prefix = 'textures/entity/';
  if (!path.startsWith(prefix) || !path.endsWith('.png')) return undefined;
  const rest = path.slice(prefix.length, -'.png'.length);
  const first = rest.split('/')[0] ?? '';
  return first === '' ? undefined : first;
}

interface Collected {
  name?: string;
  look: ElementRef[];
  pictures: number;
}

/**
 * The blocks, items and mobs the files of `namespaces` name, with what each file says.
 *
 * @param project - The mod (the expanded project, or the saved one).
 * @param namespaces - The mod's own namespaces (Minecraft's is left out).
 */
export function modThings(project: Project, namespaces: readonly string[]): ModThings {
  const own = new Set(namespaces.filter((ns) => ns !== 'minecraft'));
  const lang = new Map<string, string>();
  const english: JsonObject[] = [];
  const others: JsonObject[] = [];
  const things: Record<ModThingKind, Map<string, Collected>> = {
    block: new Map(),
    item: new Map(),
    mob: new Map(),
  };
  const loot = new Map<string, { ref: ElementRef; data: Json }>();
  const recipes = new Map<string, ElementRef[]>();
  const tags = new Map<string, { name: string; ref: ElementRef }[]>();
  const add = (kind: ModThingKind, id: string): Collected => {
    let found = things[kind].get(id);
    if (found === undefined) {
      found = { look: [], pictures: 0 };
      things[kind].set(id, found);
    }
    return found;
  };

  for (const namespace of project.namespaces) {
    for (const element of namespace.elements) {
      const ref = { id: element.id, kind: element.kind };
      if (element.kind === LANG) {
        if (isObject(element.data)) {
          (pathOf(element.id).toLowerCase() === 'en_us' ? english : others).push(element.data);
        }
        continue;
      }
      if (element.kind === RECIPE) {
        const result = recipeResultId(element.data);
        if (result !== undefined) {
          const id = full(result);
          recipes.set(id, [...(recipes.get(id) ?? []), ref]);
        }
        continue;
      }
      const tagKind = TAG_KINDS[element.kind];
      if (tagKind !== undefined) {
        const name = wordsOfId(element.id);
        for (const id of tagValues(element.data)) {
          const key = `${tagKind} ${id}`;
          tags.set(key, [...(tags.get(key) ?? []), { name, ref }]);
        }
        continue;
      }
      if (!own.has(namespace.name)) continue;
      if (element.kind === BLOCK_STATE) add('block', element.id).look.push(ref);
      else if (element.kind === ITEM_LOOK) add('item', element.id).look.push(ref);
      else if (element.kind === LOOT) {
        loot.set(element.id, { ref, data: element.data });
        const path = pathOf(element.id);
        if (path.startsWith('entities/')) {
          add('mob', `${namespace.name}:${path.slice('entities/'.length)}`);
        }
      }
    }
    if (own.has(namespace.name)) {
      for (const asset of namespace.assets) {
        const mob = mobOfPicture(asset.path);
        if (mob !== undefined) add('mob', `${namespace.name}:${mob}`).pictures += 1;
      }
    }
  }
  for (const table of [...others, ...english]) {
    for (const [key, value] of Object.entries(table)) {
      if (typeof value === 'string' && value.trim() !== '') lang.set(key, value.trim());
    }
  }
  // Language keys name things too: `block.<ns>.<path>`, `item.<ns>.<path>`, `entity.<ns>.<path>`.
  const prefixes: readonly (readonly [string, ModThingKind])[] = [
    ['block', 'block'],
    ['item', 'item'],
    ['entity', 'mob'],
  ];
  for (const key of lang.keys()) {
    for (const [prefix, kind] of prefixes) {
      if (!key.startsWith(`${prefix}.`)) continue;
      const rest = key.slice(prefix.length + 1);
      const dot = rest.indexOf('.');
      const namespace = dot < 0 ? '' : rest.slice(0, dot);
      const path = dot < 0 ? '' : rest.slice(dot + 1);
      // A key with more after the thing's name (`….desc`, `….tooltip`) is not a thing of its own.
      if (!own.has(namespace) || path === '' || path.includes('.')) continue;
      add(kind, `${namespace}:${path}`);
    }
  }
  // A mob picture named after a mob and something more (`moth_red`) belongs to that mob.
  for (const id of [...things.mob.keys()]) {
    const entry = things.mob.get(id) as Collected;
    if (lang.has(`entity.${namespaceOf(id)}.${pathOf(id)}`) || loot.has(lootIdOf('mob', id))) {
      continue;
    }
    const owner = [...things.mob.keys()].find(
      (other) =>
        other !== id &&
        namespaceOf(other) === namespaceOf(id) &&
        pathOf(id).startsWith(`${pathOf(other)}_`),
    );
    if (owner !== undefined) {
      (things.mob.get(owner) as Collected).pictures += entry.pictures;
      things.mob.delete(id);
    }
  }
  // An item of a block's name is the block's item: one thing, as **Adds** shows it (ADR 0156).
  for (const [id, item] of things.item) {
    const block = things.block.get(id);
    if (block === undefined) continue;
    block.look.push(...item.look);
    things.item.delete(id);
  }

  const nameOf = (kind: ModThingKind, id: string): string => {
    const key = `${namespaceOf(id)}.${pathOf(id)}`;
    const order =
      kind === 'block' ? ['block', 'item'] : kind === 'item' ? ['item', 'block'] : ['entity'];
    for (const prefix of order) {
      const found = lang.get(`${prefix}.${key}`);
      if (found !== undefined) return found;
    }
    return wordsOfId(id);
  };
  const itemName = (id: string): string => {
    const key = `${namespaceOf(full(id))}.${pathOf(id)}`;
    return lang.get(`item.${key}`) ?? lang.get(`block.${key}`) ?? wordsOfId(id);
  };

  const build = (kind: ModThingKind): ModThing[] => {
    const out: ModThing[] = [];
    for (const [id, collected] of things[kind]) {
      const facts: ModThingFact[] = [];
      const blockState = collected.look.filter((ref) => ref.kind === BLOCK_STATE);
      const itemLook = collected.look.filter((ref) => ref.kind === ITEM_LOOK);
      if (blockState.length > 0) {
        facts.push({ sentence: 'Its look in the world: a block state.', open: blockState });
      }
      if (itemLook.length > 0) {
        facts.push({
          sentence:
            kind === 'block'
              ? 'Its look in your hand: an item definition.'
              : 'Its look: an item definition.',
          open: itemLook,
        });
      }
      if (kind === 'mob' && collected.pictures > 0) {
        facts.push({
          sentence:
            collected.pictures === 1
              ? 'It has 1 picture.'
              : `It has ${collected.pictures} pictures.`,
          open: [],
        });
      }
      if (kind !== 'item') {
        const table = loot.get(lootIdOf(kind, id));
        if (table === undefined) facts.push({ sentence: DROPS_IN_CODE_WORDS, open: [] });
        else {
          const items = lootItems(table.data, itemName);
          facts.push({
            sentence:
              items.length === 0
                ? 'Its drops are in a loot table, which gives nothing.'
                : `It drops ${listWords(items.slice(0, 4))}${items.length > 4 ? ' and more' : ''}.`,
            open: [table.ref],
          });
        }
      }
      const made = recipes.get(id) ?? [];
      if (made.length > 0) {
        facts.push({
          sentence: made.length === 1 ? 'Made by 1 recipe.' : `Made by ${made.length} recipes.`,
          open: made,
        });
      }
      const lists = [
        ...(tags.get(`${kind} ${id}`) ?? []),
        ...(kind === 'block' ? (tags.get(`item ${id}`) ?? []) : []),
      ];
      if (lists.length > 0) {
        const names = [...new Set(lists.map((list) => list.name))];
        facts.push({
          sentence: `In the ${names.length === 1 ? 'list' : 'lists'} ${listWords(names)}.`,
          open: lists.map((list) => list.ref),
        });
      }
      out.push({
        key: `${kind} ${id}`,
        kind,
        id,
        name: nameOf(kind, id),
        facts,
        inCode: IN_CODE_WORDS[kind],
      });
    }
    return out.sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  };
  return { blocks: build('block'), items: build('item'), mobs: build('mob') };
}

/** The loot table a block or mob drops by (`<ns>:blocks/<path>`, `<ns>:entities/<path>`). */
function lootIdOf(kind: ModThingKind, id: string): string {
  return `${namespaceOf(id)}:${kind === 'mob' ? 'entities' : 'blocks'}/${pathOf(id)}`;
}

/** How many things a mod's files name, in all. */
export function modThingCount(things: ModThings): number {
  return things.blocks.length + things.items.length + things.mobs.length;
}

/** One jar inside a mod, listed by name and size, never opened. */
export interface ModNestedJar {
  readonly path: string;
  readonly size: number;
}

/** What **What this mod does** reads of a mod's jar (its description, Mixin names, file list). */
export interface ModFileInfo {
  readonly mod: BringInModInfo;
  /** The jars inside it, by path. */
  readonly nested: readonly ModNestedJar[];
  /** How many class files it holds (never read but for Mixins' names). */
  readonly classes: number;
  /**
   * Files beside its code that are neither assets, data nor `META-INF/` (resources its code
   * reads, B1237's "about 12 % of a mod's files"); files at the root are its own description,
   * licence and Mixin files.
   */
  readonly otherFiles: number;
}

/** The summary of an opened mod (B1240's `BringInOpened`), or `null` for a pack. */
export function modFileInfo(opened: Pick<BringInOpened, 'mod' | 'entries'>): ModFileInfo | null {
  if (opened.mod === null) return null;
  const nested: ModNestedJar[] = [];
  let classes = 0;
  let otherFiles = 0;
  for (const entry of opened.entries) {
    if (entry.nested) nested.push({ path: entry.path, size: entry.size });
    else if (entry.kind === 'class') classes += 1;
    else if (
      entry.path.includes('/') &&
      !entry.path.startsWith('assets/') &&
      !entry.path.startsWith('data/') &&
      !entry.path.startsWith('META-INF/')
    ) {
      otherFiles += 1;
    }
  }
  nested.sort((a, b) => a.path.localeCompare(b.path));
  return { mod: opened.mod, nested, classes, otherFiles };
}
