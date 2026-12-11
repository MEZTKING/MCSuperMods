/**
 * **Take it out of the game** (ADR 0150 D3; B1228 over the spike B1223's S6 and S13): one of
 * Minecraft's recipes, advancements or loot tables taken out through the data pack's
 * `pack.mcmeta` `filter`, which hides the files of the packs below it (Minecraft's and other
 * mods'). The filter lives in the project's pack settings (`minecraft:pack_mcmeta`), whose data
 * the exports copy into `pack.mcmeta`: the data pack, a Map and a Paper plugin's data half take
 * it out (S6, S14), and so does the Fabric mod jar (and the Java eject), whose own `pack.mcmeta`
 * carries the filter (S6; ADR 0150 F5, fixed after the close). The exporters re-anchor rules
 * written by 1.5.32 (`@msm/exporters` `pack-filter.ts`).
 *
 * What the game does, as measured on both targets (S6):
 *
 * - a recipe taken out goes from crafting and the recipe book, but a recipe filtered without the
 *   advancements naming it fails the whole pack ("Unbound values in registry minecraft:recipe"),
 *   so each recipe goes with every advancement that names it (its recipe advancement,
 *   `recipes/<group>/<name>`);
 * - an advancement taken out takes everything after it off the tree, so the step names them;
 * - a loot table taken out is empty: a block drops nothing, a chest holds nothing.
 *
 * Each rule is written as the spike wrote it: the namespace and the file's path below it as a
 * pattern that matches it with or without `.json`. Pure but for the injected reads; one undo step
 * through the host's `apply`.
 *
 * @packageDocumentation
 */

import type { Element, Json, Project, ResourceLocation } from '@msm/core';
import type { TargetFacts } from '@msm/plugin-api';
import type { ChangeItem } from '../../changeset/changeset';
import { MINECRAFT_NAMESPACE, type MinecraftEntry } from '../../minecraft-files/catalogue';

/** The kind of the project's pack settings. */
export const PACK_SETTINGS_KIND = 'minecraft:pack_mcmeta';

/** The kinds the game lets a data pack take out, by the target folder record that holds them. */
export const TAKE_OUT_KINDS: Readonly<Record<string, 'recipe' | 'advancement' | 'loot_table'>> = {
  'minecraft:recipe': 'recipe',
  'minecraft:advancement': 'advancement',
  'minecraft:loot_table': 'loot_table',
};

/** What can be taken out of the game. */
export type TakeOutWhat = (typeof TAKE_OUT_KINDS)[string];

/** One `filter.block` rule of a `pack.mcmeta`. */
export interface FilterRule {
  readonly namespace: string;
  readonly path: string;
}

type JsonObject = { [key: string]: Json };

const isObject = (value: Json | undefined): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** What an entry of the picker is, when the game lets it be taken out; else `null`. */
export function takeOutWhat(entry: Pick<MinecraftEntry, 'kindId' | 'source' | 'packPath'>) {
  if (entry.source !== 'jar' || entry.kindId === undefined) return null;
  if (!entry.packPath.startsWith(`data/${MINECRAFT_NAMESPACE}/`)) return null;
  return TAKE_OUT_KINDS[entry.kindId] ?? null;
}

/** The file's path below its namespace without `.json`: `recipe/clock` for `data/minecraft/recipe/clock.json`. */
export function filePathOf(packPath: string): string {
  const rest = packPath.slice(packPath.indexOf('/', 'data/'.length) + 1);
  return rest.endsWith('.json') ? rest.slice(0, -'.json'.length) : rest;
}

/**
 * A path as a pattern that matches it exactly, with or without `.json`. The game finds a pattern
 * anywhere in the path (B1247 G5), so it is anchored at both ends: `recipe/stone` alone would also
 * take out `recipe/stone_bricks`.
 */
export function filterRule(packPath: string): FilterRule {
  const path = filePathOf(packPath).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return { namespace: `^${MINECRAFT_NAMESPACE}$`, path: `^${path}(\\.json)?$` };
}

/** The project's pack settings element, if it has one. */
export function packSettingsOf(project: Project | null): Element | undefined {
  for (const namespace of project?.namespaces ?? []) {
    const found = namespace.elements.find((element) => element.kind === PACK_SETTINGS_KIND);
    if (found !== undefined) return found;
  }
  return undefined;
}

/** The `filter.block` rules of pack settings data. */
export function filterRules(data: Json | undefined): FilterRule[] {
  const filter = isObject(data) ? data.filter : undefined;
  const block = isObject(filter) && Array.isArray(filter.block) ? filter.block : [];
  return block.flatMap((rule) =>
    isObject(rule) && typeof rule.path === 'string'
      ? [{ namespace: typeof rule.namespace === 'string' ? rule.namespace : '', path: rule.path }]
      : [],
  );
}

/** A rule without the anchors 1.5.32 did not write, so its rules still count as the same rule. */
const unanchored = (pattern: string): string =>
  pattern.replace(/^\^/, '').replace(/(?<!\\)\$$/, '');

const sameRule = (a: FilterRule, b: FilterRule): boolean =>
  unanchored(a.namespace) === unanchored(b.namespace) && unanchored(a.path) === unanchored(b.path);

/** Whether the project's pack settings take the file at `packPath` out (by MSM's own rule). */
export function isTakenOut(project: Project | null, packPath: string): boolean {
  const rule = filterRule(packPath);
  return filterRules(packSettingsOf(project)?.data).some((each) => sameRule(each, rule));
}

/** Pack settings data with `rules` added (`add`) or taken away. */
export function withRules(
  data: Json | undefined,
  rules: readonly FilterRule[],
  add: boolean,
): Json {
  const base: JsonObject = isObject(data) ? structuredClone(data) : {};
  const filter: JsonObject = isObject(base.filter) ? base.filter : {};
  const kept = filterRules(base).filter((rule) => !rules.some((each) => sameRule(each, rule)));
  const block = add ? [...kept, ...rules] : kept;
  if (block.length === 0) {
    delete filter.block;
  } else {
    filter.block = block.map((rule) => ({ namespace: rule.namespace, path: rule.path }));
  }
  if (Object.keys(filter).length === 0) delete base.filter;
  else base.filter = filter;
  return base;
}

/** What one advancement of Minecraft's says that taking things out needs. */
export interface AdvancementFacts {
  /** Its parent's id, when it has one. */
  readonly parent?: string;
  /** The recipes it names (its rewards and its criteria's `recipe`). */
  readonly recipes: readonly string[];
}

/** Minecraft's advancements by id (`minecraft:story/mine_stone`), as far as they were read. */
export type AdvancementIndex = ReadonlyMap<string, AdvancementFacts>;

const withNamespace = (id: string): string =>
  id.includes(':') ? id : `${MINECRAFT_NAMESPACE}:${id}`;

/** The facts of one advancement file. */
export function advancementFacts(data: Json | undefined): AdvancementFacts {
  if (!isObject(data)) return { recipes: [] };
  const recipes = new Set<string>();
  const rewards = isObject(data.rewards) ? data.rewards.recipes : undefined;
  if (Array.isArray(rewards)) {
    for (const recipe of rewards)
      if (typeof recipe === 'string') recipes.add(withNamespace(recipe));
  }
  const criteria = isObject(data.criteria) ? data.criteria : {};
  for (const criterion of Object.values(criteria)) {
    const conditions = isObject(criterion) ? criterion.conditions : undefined;
    const recipe = isObject(conditions) ? conditions.recipe : undefined;
    if (typeof recipe === 'string') recipes.add(withNamespace(recipe));
  }
  return {
    ...(typeof data.parent === 'string' ? { parent: withNamespace(data.parent) } : {}),
    recipes: [...recipes].sort(),
  };
}

/** The id of an advancement's pack path (`data/minecraft/advancement/story/root.json`). */
function advancementId(packPath: string, folder: string): string {
  const prefix = `data/${MINECRAFT_NAMESPACE}/${folder}/`;
  return `${MINECRAFT_NAMESPACE}:${packPath.slice(prefix.length, -'.json'.length)}`;
}

/** Reads some of Minecraft's files by their pack paths; a missing one is `null`. */
export type ReadPackFiles = (
  paths: readonly string[],
) => Promise<ReadonlyMap<string, Uint8Array | null>>;

/** At most this many files a read (`minecraft:readFiles` takes 64). */
const BATCH = 64;

/**
 * Minecraft's advancements below `folder/<first>/` read through `read` (only the facts are kept):
 * the tree of one tab, or with `first` the recipe advancements. `paths` is the listing's.
 */
export async function readAdvancementIndex(
  paths: readonly string[],
  folder: string,
  first: string,
  read: ReadPackFiles,
): Promise<AdvancementIndex> {
  const prefix = `data/${MINECRAFT_NAMESPACE}/${folder}/${first}/`;
  const wanted = paths.filter((path) => path.startsWith(prefix) && path.endsWith('.json'));
  const out = new Map<string, AdvancementFacts>();
  const decoder = new TextDecoder();
  for (let start = 0; start < wanted.length; start += BATCH) {
    const batch = wanted.slice(start, start + BATCH);
    const answers = await read(batch);
    for (const path of batch) {
      const bytes = answers.get(path) ?? null;
      let data: Json | undefined;
      try {
        data = bytes === null ? undefined : (JSON.parse(decoder.decode(bytes)) as Json);
      } catch {
        data = undefined;
      }
      out.set(advancementId(path, folder), advancementFacts(data));
    }
  }
  return out;
}

/** The advancements of `index` that name `recipe` (the recipe's own advancement), sorted. */
export function advancementsNaming(index: AdvancementIndex, recipe: string): string[] {
  return [...index]
    .filter(([, facts]) => facts.recipes.includes(recipe))
    .map(([id]) => id)
    .sort();
}

/** Everything after `id` on its tree (its children, theirs, ...), sorted. */
export function advancementsAfter(index: AdvancementIndex, id: string): string[] {
  const out = new Set<string>();
  let wave = [id];
  while (wave.length > 0) {
    const next: string[] = [];
    for (const [child, facts] of index) {
      if (facts.parent !== undefined && wave.includes(facts.parent) && !out.has(child)) {
        out.add(child);
        next.push(child);
      }
    }
    wave = next;
  }
  out.delete(id);
  return [...out].sort();
}

/** The pack path of one of Minecraft's advancements. */
export function advancementPackPath(id: string, folder: string): string {
  return `data/${MINECRAFT_NAMESPACE}/${folder}/${id.slice(id.indexOf(':') + 1)}.json`;
}

/** What taking a file out involves, worked out before the user says yes. */
export interface TakeOutPlan {
  readonly what: TakeOutWhat;
  /** The pack paths whose rules are written: the file, and for a recipe its advancements. */
  readonly packPaths: readonly string[];
  /** For a recipe: the advancements that go with it (ids). */
  readonly withIt: readonly string[];
  /** For an advancement: everything after it on its tree (ids), which leaves the tree too. */
  readonly after: readonly string[];
}

/** The recipe's id of a recipe's pack path. */
function recipeId(packPath: string): string {
  const path = filePathOf(packPath);
  return `${MINECRAFT_NAMESPACE}:${path.slice(path.indexOf('/') + 1)}`;
}

/** The first folder of an advancement's id path (`story` of `minecraft:story/mine_stone`). */
function tabOf(id: string): string {
  const path = id.slice(id.indexOf(':') + 1);
  return path.includes('/') ? path.slice(0, path.indexOf('/')) : path;
}

/**
 * Works out what taking `entry` out involves, reading Minecraft's advancements through `read`:
 * a recipe's advancements (every advancement below `recipes/` that names it), an advancement's
 * tree after it (the advancements of its own tab, as Minecraft keeps each tab in one folder).
 */
export async function planTakeOut(
  entry: Pick<MinecraftEntry, 'kindId' | 'source' | 'packPath' | 'id'>,
  target: Pick<TargetFacts, 'folders'>,
  listing: readonly string[],
  read: ReadPackFiles,
): Promise<TakeOutPlan | null> {
  const what = takeOutWhat(entry);
  if (what === null) return null;
  const folder = target.folders.data.advancement;
  if (what === 'recipe') {
    const index = await readAdvancementIndex(listing, folder, 'recipes', read);
    const withIt = advancementsNaming(index, recipeId(entry.packPath));
    return {
      what,
      packPaths: [entry.packPath, ...withIt.map((id) => advancementPackPath(id, folder))],
      withIt,
      after: [],
    };
  }
  if (what === 'advancement') {
    const id = entry.id;
    const index = await readAdvancementIndex(listing, folder, tabOf(id), read);
    return { what, packPaths: [entry.packPath], withIt: [], after: advancementsAfter(index, id) };
  }
  return { what, packPaths: [entry.packPath], withIt: [], after: [] };
}

/** A user namespace for a new pack settings element: the first that is not `minecraft`. */
function settingsNamespace(project: Project): string {
  return (
    project.namespaces.find((namespace) => namespace.name !== MINECRAFT_NAMESPACE)?.name ??
    project.namespaces[0]?.name ??
    MINECRAFT_NAMESPACE
  );
}

/**
 * The changeset items of taking `packPaths` out (`add`) or putting them back in the game, as one
 * undo step: the pack settings' filter (pack settings made when the project has none), and, when
 * taking out, the project's own change of the file (an element of `changeKind` at Minecraft's id),
 * which a filter would not hide (it hides only the packs below).
 */
export function filterChange(
  project: Project,
  packPaths: readonly string[],
  add: boolean,
  change?: { readonly id: ResourceLocation; readonly kind: string },
): ChangeItem[] {
  const rules = packPaths.map(filterRule);
  const items: ChangeItem[] = [];
  const settings = packSettingsOf(project);
  if (settings === undefined) {
    if (!add) return [];
    const id = `${settingsNamespace(project)}:pack` as ResourceLocation;
    items.push({
      itemId: `take-out:create:${id}`,
      op: 'create',
      elementId: id,
      kind: PACK_SETTINGS_KIND,
      after: withRules({ pack: { description: project.name } }, rules, true),
      accepted: true,
      problems: [],
    });
  } else {
    const after = withRules(settings.data, rules, add);
    items.push({
      itemId: `take-out:update:${settings.id}`,
      op: 'update',
      elementId: settings.id,
      kind: settings.kind,
      before: settings.data,
      after,
      accepted: true,
      problems: [],
    });
  }
  if (add && change !== undefined) {
    const own = project.namespaces
      .find((namespace) => namespace.name === MINECRAFT_NAMESPACE)
      ?.elements.find((element) => element.id === change.id && element.kind === change.kind);
    if (own !== undefined) {
      items.push({
        itemId: `take-out:delete:${own.kind} ${own.id}`,
        op: 'delete',
        elementId: own.id,
        kind: own.kind,
        before: own.data,
        accepted: true,
        problems: [],
      });
    }
  }
  return items;
}

/** The step's words for what taking a file out does in the game (S6). */
export function takeOutWords(plan: Pick<TakeOutPlan, 'what'>): string {
  switch (plan.what) {
    case 'recipe':
      return 'Crafting and the recipe book no longer have it. The advancement that unlocks it goes too, as the game needs.';
    case 'advancement':
      return 'It leaves the advancements screen, and so does everything after it on its tree.';
    default:
      return 'The game then finds the table empty: the block drops nothing, the chest holds nothing.';
  }
}

/** Where taking out works (S6, S14; the Fabric mod since ADR 0150 F5's fix). */
export const TAKE_OUT_ROUTES =
  'Your data pack, a Map, a Paper server and the Fabric mod all take it out.';

/** The line of a file the project takes out. */
export const TAKEN_OUT_WORDS = 'Taken out of the game by your pack.';
