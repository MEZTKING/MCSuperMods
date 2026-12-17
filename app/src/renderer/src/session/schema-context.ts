/**
 * Loads the schema model for a project's target through the platform (vendored files are
 * served by main, plan D10) and derives the project's own registry ids for `#[id]` checks.
 *
 * @packageDocumentation
 */

import { defaultKindRegistry, type Project, parseJsonPointer, type Reference } from '@msm/core';
import type { Element, Json, OutputFile, Plugin, Target, TargetFacts } from '@msm/plugin-api';
import {
  blockGeneratedBlockIds,
  blockGeneratedModelIds,
  blockItemIdOf,
  blockStateFlag,
  blockTypeOf,
  boatChestId,
  boatCompanionIds,
  boatOf,
  bundleModelIds,
  fluidBucketId,
  fluidCauldronHasLevels,
  fluidCompanionIds,
  fluidRegistryIds,
  potionVariantIds,
} from '@msm/plugin-blocks-items';
import {
  BUCKETABLE_COMPONENT,
  bucketItemId,
  defaultTradeSets,
  vehicleItemPicture,
} from '@msm/plugin-entities';
import { GAMES_CHECKER_CATEGORIES, GAMES_KIND_IDS, gamesGeneratedIds } from '@msm/plugin-games';
import { RULES_KIND, rulesGeneratedIds } from '@msm/plugin-rules';
import { loadWorldDesignLowering, worldDesignLoweringIfLoaded } from '@msm/plugin-worldgen';
import {
  BUILT_IN_EXTENSIONS,
  createRegistryIndex,
  createSchemaIndex,
  parseVanillaMcdocSymbols,
  type RegistryIndex,
  type SchemaIndex,
  type SchemaProblem,
  type VanillaMcdocSymbols,
} from '@msm/schemas';
import type { PlatformAdapter } from '../../../shared/platform';
import { builtInPlugins } from '../plugins/built-in';

/**
 * Everything validation and the forms need for one target. Element data is always in the current
 * formats (the plugins are version-free; an older target converts only the lowered files, ADR
 * 0158 A5), so on an older target the element side ({@link schemaIndex}, {@link registries}) is
 * the target its elements are converted from ({@link elementsTarget}) and the lowered side
 * ({@link lowered}) the target's own (B1377b). A current target has one side.
 */
export interface SchemaContext {
  /** The target the schemas belong to: the project's target. */
  target: Target;
  /**
   * The target whose formats an older target's elements are in (`elementFormatsTarget`). Absent
   * on a current target and in a context made by hand: then {@link target}.
   */
  elementsTarget?: Target;
  /** Version-gated schema index over {@link elementsTarget}'s vanilla-mcdoc export: element data. */
  schemaIndex: SchemaIndex;
  /**
   * Vanilla registry ids (mcmeta `registries.json`, ids without a namespace) plus
   * {@link SEEDED_VANILLA_IDS} and {@link WEIGHED_SOUND_EVENT} (the vanilla sound events).
   */
  vanillaRegistries: Readonly<Record<string, readonly string[]>>;
  /**
   * The registry index for `project`: vanilla ids plus the project's own models, textures,
   * sounds and data pack ids. With `kindId` the view is kind-aware (ADR 0057 D3): for an MSM
   * kind (`msm:*`) the project's `sounds.json` event keys are `sound_event` ids too, since the
   * MSM runtime registers them ({@link soundAwareRegistryIds}); for any other kind, or without
   * `kindId`, they are only `weighed_sound_event` ids. Memoised on the project and on the set
   * of project ids.
   */
  registries(project: Project, kindId?: string): RegistryIndex;
  /**
   * The context of the lowered files an export, Play or a check writes for an older target: its
   * own vanilla-mcdoc export, its vanilla ids, and the project's ids under the registry names of
   * the folders its game reads (`folders.dataRenamed`). Absent on a current target and in a
   * context made by hand: then this context.
   */
  lowered?: SchemaContext;
  /**
   * The finder of the structured forms the schemas leave untyped (ADR 0163 D10), for the
   * reference index over a project with these element ids (`structuredFinder`, a lazy chunk
   * loaded with the schemas). Absent in a context made by hand: then the index has none.
   */
  structuredReferences?: (knownIds: ReadonlySet<string>) => (element: Element) => Reference[];
}

const decoder = new TextDecoder('utf-8', { fatal: true });

function parseJsonBytes(bytes: Uint8Array, what: string): unknown {
  try {
    return JSON.parse(decoder.decode(bytes)) as unknown;
  } catch (error) {
    throw new Error(
      `The vendored ${what} file is not valid JSON: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

function parseRegistries(json: unknown): Record<string, string[]> {
  if (typeof json !== 'object' || json === null || Array.isArray(json)) {
    throw new Error('The vendored registries file is not a JSON object.');
  }
  const out: Record<string, string[]> = {};
  for (const [name, ids] of Object.entries(json)) {
    if (Array.isArray(ids)) out[name] = ids.filter((id): id is string => typeof id === 'string');
  }
  return out;
}

/** Strips `prefix` and `suffix` from `path`, or returns `undefined` when either is absent. */
function between(path: string, prefix: string, suffix: string): string | undefined {
  if (!path.startsWith(prefix) || !path.endsWith(suffix)) return undefined;
  const middle = path.slice(prefix.length, path.length - suffix.length);
  return middle === '' ? undefined : middle;
}

/**
 * Data pack kinds whose element ids form a registry of the same name (ADR 0015): the tier-A
 * kinds plus the tier-B generic kinds. Matched by kind id string, never by importing the
 * plugin; they count even when no plugin registers them (tests, unknown kinds on load).
 */
export const DATA_REGISTRY_KINDS: readonly string[] = Object.freeze([
  'advancement',
  'banner_pattern',
  'chat_type',
  'damage_type',
  'dialog',
  'dimension',
  'dimension_type',
  'enchantment',
  'function',
  'item_modifier',
  'jukebox_song',
  'loot_table',
  'painting_variant',
  'predicate',
  'recipe',
  'trim_material',
  'trim_pattern',
]);

const DATA_REGISTRIES = new Set(DATA_REGISTRY_KINDS);
const MINECRAFT_PREFIX = 'minecraft:';
const TAG_PREFIX = 'tag/';

/**
 * Resource pack kinds whose ids `projectRegistryIds` derives itself (models), or whose element
 * ids are not registry ids at all (the sounds file, `pack.mcmeta`).
 */
const NON_DATA_KINDS: ReadonlySet<string> = new Set([
  'minecraft:block_definition',
  'minecraft:item_definition',
  'minecraft:lang',
  'minecraft:model',
  'minecraft:pack_mcmeta',
  'minecraft:sounds',
]);

/**
 * Looks up the registry of a registered kind; `@msm/core`'s `ElementKindRegistry` is one.
 */
export interface KindRegistryLookup {
  /** The registry of `kindId`'s element ids, or `undefined` when the kind is not registered. */
  registryFor(kindId: string): string | undefined;
  /**
   * The id spaces of `kindId` (ADR 0156 D2): its `ElementKind.idSpaces`, or `['*']` (the whole
   * project) when it declares none or is not registered. Optional for lookups written before
   * ADR 0156; {@link idSpacesOfKind} reads a missing one as `['*']`.
   */
  idSpacesFor?(kindId: string): readonly string[];
}

/** The space that is the whole project (ADR 0156 D1). */
const WHOLE_PROJECT: readonly string[] = Object.freeze(['*']);

/** A {@link KindRegistryLookup} over the kinds of `plugins` (`ElementKind.registry` first). */
export function kindLookupFor(plugins: readonly Plugin[]): KindRegistryLookup {
  const registries = new Map<string, string>();
  const spaces = new Map<string, readonly string[]>();
  for (const plugin of plugins) {
    for (const kind of plugin.contributes.elementKinds ?? []) {
      registries.set(kind.id, kind.registry ?? defaultKindRegistry(kind.id));
      if (kind.idSpaces !== undefined) spaces.set(kind.id, kind.idSpaces);
    }
  }
  return {
    registryFor: (kindId) => registries.get(kindId),
    idSpacesFor: (kindId) => spaces.get(kindId) ?? WHOLE_PROJECT,
  };
}

/**
 * The id spaces of a kind through `kinds` (ADR 0156 D2): `['*']` when the lookup has no
 * {@link KindRegistryLookup.idSpacesFor} or the kind declares none.
 *
 * @param kind - An element kind id.
 * @param kinds - The registered kinds; defaults to the built-in plugins' kinds.
 */
export function idSpacesOfKind(
  kind: string,
  kinds: KindRegistryLookup = BUILT_IN_KIND_LOOKUP,
): readonly string[] {
  return kinds.idSpacesFor?.(kind) ?? WHOLE_PROJECT;
}

/** The kinds of the built-in plugins: the default lookup of the functions below. */
export const BUILT_IN_KIND_LOOKUP: KindRegistryLookup = kindLookupFor(builtInPlugins);

/**
 * The registry the ids of `kind`'s elements belong to: the registered kind's
 * `ElementKind.registry` (for example `structure` for `minecraft:structure_template`), else
 * the kind id without `minecraft:`, for example `recipe`, `model` or `tag/item`.
 *
 * @param kind - An element kind id.
 * @param kinds - The registered kinds; defaults to the built-in plugins' kinds.
 */
export function kindRegistry(
  kind: string,
  kinds: KindRegistryLookup = BUILT_IN_KIND_LOOKUP,
): string {
  return kinds.registryFor(kind) ?? defaultKindRegistry(kind);
}

function sortedRecord(map: Map<string, string[]>): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const name of [...map.keys()].sort()) out[name] = (map.get(name) ?? []).sort();
  return out;
}

/**
 * The data pack ids a project defines, per registry: `function`, `recipe`, `loot_table`,
 * `advancement`, `predicate`, `item_modifier`, the tier-B registries, `tag/<registry>` (tag
 * ids without `#`) and the registry of every other registered `minecraft:` kind outside the
 * resource pack (for example `structure`, `worldgen/biome`, `dimension`). A registered kind of
 * another namespace counts when it declares a plain `ElementKind.registry` (no `:`), for
 * example `msm:block` in `block` and `msm:item` in `item`. An element in the `block` registry
 * also registers its block item, so the item id is in `item` too: the block's own id, or its
 * `item.id` when the block item has its own id (seeds planting a crop, ADR 0068 D2), and none
 * when its data has `"item": false` (`blockItemIdOf`, the single source; {@link blockHasItem}).
 * An `msm:block` torch, sign, hanging sign or stem also registers its companion block
 * (`<id>_wall`, `<id>_attached`; `blockGeneratedBlockIds`, ADR 0094 D3) in `block`.
 * An `msm:entity` element (registry `entity_type`) also registers its spawn egg
 * `<id>_spawn_egg` in `item` unless `spawn_egg` is `false` ({@link entityHasSpawnEgg}); `msm:geo_model` and `msm:animation` ids land in their own
 * plain registries, which no vanilla schema reads. An `msm:vehicle` element (registry
 * `entity_type`) also registers its item under its own id in `item` (ADR 0090 D2; B415).
 * Ids of both are mod-only for vanilla data packs (ADR 0066, 0090 D14). An `msm:potion` element (registry `potion`)
 * also registers its `long_` and `strong_` versions ({@link potionRegistryIds}, ADR 0063 D9).
 * An `msm:block` machine (`msm:machine` on a type that takes it) also registers its id as a
 * `recipe_type` and a `recipe_serializer` (ADR 0075 D2; {@link isMachineBlock}), as the
 * runtime does, so its own recipes and other machines' `recipe_types` resolve.
 * An `msm:fluid` element (registry `fluid`, ADR 0099 D1) also registers its liquid block under
 * its own id in `block`, its bucket `<id>_bucket` in `item` and, on a target that keeps still and
 * flowing liquid apart (`fluidModel: 'two_fluids'`, only when `target` is given), its
 * `<ns>:flowing_<path>` in `fluid`; with `cauldron` and `bottle` (ADR 0108 D2, D3) also its
 * cauldron `<id>_cauldron` in `block` and its bottle `<id>_bottle` in `item`
 * (`fluidCompanionIds`). An `msm:entity` with `msm:bucketable` (ADR 0109 D1) also registers its
 * bucket `<id>_bucket` in `item`. An `msm:item` with `msm:boat` (ADR 0110 D1) also registers its
 * own id in `entity_type` and, with `chest`, its chest boat (`boatCompanionIds`) in `item` and
 * `entity_type`. An `msm:villager_profession` element (ADR 0098 D2) also
 * registers a `point_of_interest_type` of its id and, without `trade_sets`, the five trade sets
 * lowering writes (`defaultTradeSets`) in `trade_set` and their tags in `tag/villager_trade`.
 * A games element (ADR 0113; no registry of its own) registers the ids its lowering writes
 * (`gamesGeneratedIds`, B551b): its functions in `function`, its function tags (and
 * `minecraft:load`, `minecraft:tick`) in `tag/function`, an area's predicate in `predicate` and
 * a world setup's preset, sky biome, first-join advancement, start structure and
 * `#minecraft:normal` entry; its plain names are in {@link gamesCheckerIds}. The expanded copy of
 * the rule book that carries Rules' function bridge (ADR 0115 D5) registers the functions the
 * bridge lowers (`rulesGeneratedIds`, B557 follow-up); a saved book carries none, so the export
 * passes {@link withExpandedRuleBooks}.
 * Only registries with at least one id appear. Sorted,
 * namespaced, without duplicates.
 *
 * @param project - The project.
 * @param kinds - The registered kinds; defaults to the built-in plugins' kinds.
 * @param target - The target, for the ids that differ by target (a fluid's flowing id).
 */
export function dataRegistryIds(
  project: Project,
  kinds: KindRegistryLookup = BUILT_IN_KIND_LOOKUP,
  target?: Pick<TargetFacts, 'blocks'>,
): Record<string, string[]> {
  const map = new Map<string, Set<string>>();
  const add = (registry: string, id: string): void => {
    const ids = map.get(registry);
    if (ids === undefined) map.set(registry, new Set([id]));
    else ids.add(id);
  };
  for (const namespace of project.namespaces) {
    for (const element of namespace.elements) {
      const registered = kinds.registryFor(element.kind);
      if (!element.kind.startsWith(MINECRAFT_PREFIX)) {
        // The expanded rule book with the function bridge: the functions it lowers (B557).
        if (element.kind === RULES_KIND) {
          for (const id of rulesGeneratedIds(element.data).function) add('function', id);
        }
        // A games kind (no registry of its own): the ids its lowering writes (B551b).
        if (GAMES_KINDS.has(element.kind)) {
          for (const [registry, id] of gamesExtraIds(element)) add(registry, id);
        }
        // A world design (no registry of its own): the worldgen ids its lowering writes (B924).
        if (element.kind === WORLD_DESIGN_KIND) {
          for (const [registry, id] of worldDesignExtraIds(element, target)) add(registry, id);
        }
        // Another plugin's kind: only a declared, plain registry name counts.
        if (registered === undefined || registered.includes(':')) continue;
        add(registered, element.id);
        if (registered === BLOCK_REGISTRY) {
          const itemId = blockItemIdOf(element.id, element.data);
          if (itemId !== undefined) add(ITEM_REGISTRY, itemId);
        }
        if (element.kind === BLOCK_KIND) {
          for (const id of blockGeneratedBlockIds(element.id, element.data)) {
            add(BLOCK_REGISTRY, id);
          }
        }
        if (element.kind === ENTITY_KIND && entityHasSpawnEgg(element.data)) {
          add(ITEM_REGISTRY, spawnEggId(element.id));
        }
        if (element.kind === ENTITY_KIND && entityIsBucketable(element.data)) {
          add(ITEM_REGISTRY, bucketItemId(element.id));
        }
        if (element.kind === ITEM_KIND_ID) {
          for (const [registry, id] of boatExtraIds(element)) add(registry, id);
        }
        if (element.kind === VEHICLE_KIND) add(ITEM_REGISTRY, element.id);
        if (element.kind === POTION_KIND) {
          for (const id of potionRegistryIds(element)) add(registered, id);
        }
        if (element.kind === BLOCK_KIND && isMachineBlock(element.data)) {
          add(RECIPE_TYPE_REGISTRY, element.id);
          add(RECIPE_SERIALIZER_REGISTRY, element.id);
        }
        if (element.kind === FLUID_KIND) {
          for (const [registry, id] of fluidExtraIds(element.id, target)) add(registry, id);
          for (const [registry, id] of fluidCompanionExtraIds(element)) add(registry, id);
        }
        if (element.kind === PROFESSION_KIND) {
          for (const [registry, id] of professionExtraIds(element)) add(registry, id);
        }
        continue;
      }
      const registry = registered ?? defaultKindRegistry(element.kind);
      const isData =
        DATA_REGISTRIES.has(registry) ||
        registry.startsWith(TAG_PREFIX) ||
        (registered !== undefined && !NON_DATA_KINDS.has(element.kind));
      if (!isData) continue;
      add(registry, element.id);
      if (registry === BLOCK_REGISTRY) {
        const itemId = blockItemIdOf(element.id, element.data);
        if (itemId !== undefined) add(ITEM_REGISTRY, itemId);
      }
    }
  }
  return sortedRecord(new Map([...map].map(([name, ids]) => [name, [...ids]])));
}

/** The game kind, whose floor's corners the games plugin's expander fills in (B747). */
const GAME_KIND = 'msm:game';

/** The main lobby's kind, whose expander writes `behind` on its games (B881; B889 fills it). */
const MAIN_LOBBY_KIND = 'msm:main_lobby';

/** The kinds whose expanded copy the export's checks read in place of the saved one. */
const EXPANDED_KINDS: ReadonlySet<string> = new Set([RULES_KIND, GAME_KIND, MAIN_LOBBY_KIND]);

/**
 * `project` with each rule book and each game replaced by its copy in `expanded` (the expansion
 * the export lowers), so the registry view and the mcfunction checker know what the expanders'
 * output lowers: the rules expander's function bridge and its signal command (B557 follow-up),
 * and a game's floor rebuilt from its area's corners, which the floor's expander copies onto the
 * game (B747: a floor with only an `area` exported "Unknown function id .../floor/rebuild").
 * Every other element stays the project's own (an export may lower fewer, as the vanilla packs
 * leave potions out). `project` itself when nothing changed.
 *
 * @param project - The project as saved.
 * @param expanded - Its expansion.
 */
export function withExpandedRuleBooks(project: Project, expanded: Project): Project {
  const books = new Map<string, Element>();
  for (const namespace of expanded.namespaces) {
    for (const element of namespace.elements) {
      if (EXPANDED_KINDS.has(element.kind)) books.set(`${element.kind} ${element.id}`, element);
    }
  }
  let changed = false;
  const namespaces = project.namespaces.map((namespace) => {
    let swapped = false;
    const elements = namespace.elements.map((element) => {
      const copy = EXPANDED_KINDS.has(element.kind)
        ? books.get(`${element.kind} ${element.id}`)
        : undefined;
      if (copy === undefined || copy === element) return element;
      swapped = true;
      return copy;
    });
    if (!swapped) return namespace;
    changed = true;
    return { ...namespace, elements };
  });
  return changed ? { ...project, namespaces } : project;
}

const BLOCK_REGISTRY = 'block';
const ITEM_REGISTRY = 'item';
const BLOCK_KIND = 'msm:block';
const ENTITY_KIND = 'msm:entity';
const POTION_KIND = 'msm:potion';
const VEHICLE_KIND = 'msm:vehicle';
const FLUID_KIND = 'msm:fluid';
const ITEM_KIND_ID = 'msm:item';
const ENTITY_TYPE_REGISTRY = 'entity_type';
const PROFESSION_KIND = 'msm:villager_profession';
const RECIPE_TYPE_REGISTRY = 'recipe_type';

/**
 * The ids an `msm:fluid` element registers beside its own: the liquid block, the bucket and, on
 * a two-fluid `target`, the flowing fluid (ADR 0099 D1). Nothing for an unsafe id.
 */
function fluidExtraIds(
  id: string,
  target: Pick<TargetFacts, 'blocks'> | undefined,
): [string, string][] {
  try {
    const out: [string, string][] = [
      [BLOCK_REGISTRY, id],
      [ITEM_REGISTRY, fluidBucketId(id)],
    ];
    for (const fluid of fluidRegistryIds(target ?? {}, id)) out.push(['fluid', fluid]);
    return out;
  } catch {
    return [];
  }
}

const GAMES_KINDS: ReadonlySet<string> = new Set(GAMES_KIND_IDS);

/** The world design kind (ADR 0139 D1), which has no registry of its own. */
const WORLD_DESIGN_KIND = 'msm:world_design';

/** A world design's own worldgen and dimension type files: `data/<ns>/<registry>/<path>.json`. */
const WORLD_DESIGN_FILE =
  /^data\/([a-z0-9_.-]+)\/(worldgen\/[a-z0-9_]+|dimension_type)\/(.+)\.json$/;

/** The ids a design writes, per target facts and element (elements are immutable). */
const worldDesignIdCache = new WeakMap<object, WeakMap<Element, [string, string][]>>();

/**
 * The registry ids a world design's lowering writes (B924; ADR 0139 D2): its noises, density
 * functions, noise settings, biomes, placed and configured features, world preset and dimension
 * type, read from the paths of `lowerWorldDesign`'s files (loaded lazily, B1034b). Tag entries name ids, they add
 * none. Needs the target's full facts (the designer's facts); nothing without them or for a
 * design that does not lower (its validators say why).
 */
function worldDesignExtraIds(
  element: Element,
  target: Pick<TargetFacts, 'blocks'> | undefined,
): [string, string][] {
  if (target === undefined || !('worldgen' in target)) return [];
  // The lowering loads by `import()` (B1034b); `loadSchemaContext` awaits it, so by the time a
  // context asks it is here. Before that, nothing is cached and the load starts.
  const lowerWorldDesign = worldDesignLoweringIfLoaded();
  if (lowerWorldDesign === undefined) {
    void loadWorldDesignLowering().catch(() => undefined);
    return [];
  }
  let byElement = worldDesignIdCache.get(target);
  if (byElement === undefined) {
    byElement = new WeakMap();
    worldDesignIdCache.set(target, byElement);
  }
  const cached = byElement.get(element);
  if (cached !== undefined) return cached;
  let ids: [string, string][] = [];
  try {
    ids = lowerWorldDesign(element, target as TargetFacts).flatMap((file): [string, string][] => {
      const match = WORLD_DESIGN_FILE.exec(file.path);
      return match === null ? [] : [[match[2] as string, `${match[1]}:${match[3]}`]];
    });
  } catch {
    ids = [];
  }
  byElement.set(element, ids);
  return ids;
}

/**
 * The registry ids a games element's lowering writes (B551b; `gamesGeneratedIds`): its functions,
 * function tags, an area's predicate and a world setup's preset, biome, advancement and start
 * structure. The objective, team, entity tag and boss bar names are left to the mcfunction
 * checker ({@link gamesCheckerIds}).
 */
function gamesExtraIds(element: Element): [string, string][] {
  return Object.entries(gamesGeneratedIds(element))
    .filter(([category]) => !GAMES_CHECKER_CATEGORIES.includes(category))
    .flatMap(([registry, ids]) => ids.map((id): [string, string] => [registry, id]));
}

/**
 * The plain names the project's games elements make in their lowered functions, by mcfunction
 * checker category (B551b; `gamesGeneratedIds`): `objective`, `team`, `tag` (entity tags) and
 * `bossbar`. Sorted, without duplicates; only categories with at least one name appear.
 *
 * @param project - The project.
 */
export function gamesCheckerIds(project: Project): Record<string, string[]> {
  const map = new Map<string, Set<string>>();
  for (const namespace of project.namespaces) {
    for (const element of namespace.elements) {
      if (!GAMES_KINDS.has(element.kind)) continue;
      for (const [category, ids] of Object.entries(gamesGeneratedIds(element))) {
        if (!GAMES_CHECKER_CATEGORIES.includes(category)) continue;
        const set = map.get(category) ?? new Set<string>();
        for (const id of ids) set.add(id);
        map.set(category, set);
      }
    }
  }
  return sortedRecord(new Map([...map].map(([name, ids]) => [name, [...ids]])));
}

/**
 * The cauldron and bottle ids an `msm:fluid` element adds (ADR 0108 D2, D3;
 * `fluidCompanionIds`). Nothing for an unsafe id.
 */
function fluidCompanionExtraIds(element: Element): [string, string][] {
  try {
    const ids = fluidCompanionIds(element.id, element.data);
    return [
      ...(ids.block ?? []).map((id): [string, string] => [BLOCK_REGISTRY, id]),
      ...(ids.item ?? []).map((id): [string, string] => [ITEM_REGISTRY, id]),
    ];
  } catch {
    return [];
  }
}

/**
 * The ids an `msm:item` with `msm:boat` adds (ADR 0110 D1): its own id as an entity type and,
 * with `chest`, the chest boat as an item and an entity type (`boatCompanionIds`). Nothing for
 * an item without the component or with an unsafe id.
 */
function boatExtraIds(element: Element): [string, string][] {
  if (boatOf(element.data) === undefined) return [];
  try {
    const out: [string, string][] = [[ENTITY_TYPE_REGISTRY, element.id]];
    for (const id of boatCompanionIds(element.id, element.data)) {
      out.push([ITEM_REGISTRY, id], [ENTITY_TYPE_REGISTRY, id]);
    }
    return out;
  } catch {
    return [];
  }
}

/**
 * Whether an `msm:entity` element has `msm:bucketable` (ADR 0109 D1), so lowering writes its
 * bucket item `<id>_bucket`.
 *
 * @param data - The entity element's data.
 */
export function entityIsBucketable(data: unknown): boolean {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return false;
  const components = (data as { components?: unknown }).components;
  if (typeof components !== 'object' || components === null || Array.isArray(components)) {
    return false;
  }
  const bucketable = (components as Record<string, unknown>)[BUCKETABLE_COMPONENT];
  return typeof bucketable === 'object' && bucketable !== null && !Array.isArray(bucketable);
}

/**
 * The ids an `msm:villager_profession` element registers beside its own: its point of interest
 * type and, without `trade_sets`, the default trade sets and their villager trade tags (ADR 0098
 * D2, B476). Nothing for an unsafe id.
 */
function professionExtraIds(element: Element): [string, string][] {
  const out: [string, string][] = [['point_of_interest_type', element.id]];
  const data = element.data;
  const named =
    typeof data === 'object' && data !== null && !Array.isArray(data) && 'trade_sets' in data;
  if (named) return out;
  try {
    for (const set of defaultTradeSets(element.id)) {
      out.push(['trade_set', set], [`${TAG_PREFIX}villager_trade`, set]);
    }
  } catch {
    // An unsafe id: lowering reports it.
  }
  return out;
}
const RECIPE_SERIALIZER_REGISTRY = 'recipe_serializer';

/**
 * Whether `msm:block` data is a machine the runtime registers a recipe type for: `msm:machine`
 * on a type that takes it (`blockStateFlag` is `lit`). False for data whose `type` is unknown.
 *
 * @param data - The block element's data.
 */
export function isMachineBlock(data: Json | undefined): boolean {
  try {
    return blockStateFlag(blockTypeOf(data), data) === 'lit';
  } catch {
    return false;
  }
}

/**
 * The `potion` registry ids an `msm:potion` element registers (ADR 0063 D3, D9): its own id
 * plus `<ns>:long_<path>` and `<ns>:strong_<path>` when it has those versions, as the plugin's
 * lowering writes them. Only the element id when its data or id cannot be lowered.
 *
 * @param element - The `msm:potion` element.
 */
export function potionRegistryIds(element: Element): string[] {
  try {
    return potionVariantIds(element);
  } catch {
    return [element.id];
  }
}

/** The spawn egg item id of an entity: `<id>_spawn_egg`. */
export function spawnEggId(entityId: string): string {
  return `${entityId}_spawn_egg`;
}

/**
 * Whether an `msm:entity` element registers a spawn egg: `spawn_egg` absent or an object, as
 * the entity lowering decides (so `false` means no egg).
 *
 * @param data - The entity element's data.
 */
export function entityHasSpawnEgg(data: unknown): boolean {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return true;
  const egg = (data as { spawn_egg?: unknown }).spawn_egg;
  return egg === undefined || (typeof egg === 'object' && egg !== null && !Array.isArray(egg));
}

/**
 * The item model the entity lowering generates for a spawn egg with a texture,
 * `<ns>:item/<path>_spawn_egg`, or `undefined` when the egg has no texture (or no egg).
 *
 * @param entityId - The entity element's id.
 * @param data - Its data.
 */
export function spawnEggModelId(entityId: string, data: unknown): string | undefined {
  if (!entityHasSpawnEgg(data)) return undefined;
  const egg = (data as { spawn_egg?: { texture?: unknown } } | null)?.spawn_egg;
  if (typeof egg?.texture !== 'string' || egg.texture.trim() === '') return undefined;
  const colon = entityId.indexOf(':');
  return `${entityId.slice(0, colon)}:item/${spawnEggId(entityId.slice(colon + 1))}`;
}

/**
 * Whether a block element registers a block item: every block does, as in the game, unless its
 * data is an object with `"item": false`. The item's id is `blockItemIdOf` (the block's id or
 * its `item.id`).
 *
 * @param data - The block element's data.
 */
export function blockHasItem(data: unknown): boolean {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return true;
  return (data as { item?: unknown }).item !== false;
}

/** The event keys of a `minecraft:sounds` element's data (a map from event key to event). */
function soundEventKeys(data: unknown): string[] {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return [];
  return Object.keys(data).filter((key) => key !== '');
}

/** True when an item element's data carries bundle pictures. */
function isBundleTextures(data: unknown): data is { bundle_textures: Record<string, unknown> } {
  if (typeof data !== 'object' || data === null) return false;
  const pictures = (data as { bundle_textures?: unknown }).bundle_textures;
  return typeof pictures === 'object' && pictures !== null && !Array.isArray(pictures);
}

/**
 * The ids a project defines, per registry: `item_definition` (item model definition elements,
 * which a `minecraft:item_model` component names; only when there are any), `model` (model
 * elements, the item models of
 * entity spawn eggs with a texture and the models lowering generates for `msm:block` elements,
 * `blockGeneratedModelIds`: a typed block's `<ns>:block/<path>` models and the flat item model
 * of doors, panes, crops and saplings; an `msm:fluid`'s `<ns>:block/<path>` and
 * `<ns>:item/<path>_bucket`), `texture` (PNG assets
 * under `textures/`), `sound` (Ogg assets under `sounds/`), `weighed_sound_event` (every event
 * key of a `minecraft:sounds` element: key `foo.bar` in namespace `ns` is `ns:foo.bar`) and
 * the data pack registries of {@link dataRegistryIds}. Sorted, namespaced, without duplicates.
 *
 * Event keys are not `sound_event` ids: the game decodes a `sound_event` string as a
 * reference into its registry, where a key from a resource pack's `sounds.json` is not; such
 * a key is written `{ "sound_id": "ns:foo.bar" }` (registry `weighed_sound_event`). The
 * registry view of an MSM kind adds them to `sound_event` ({@link soundAwareRegistryIds}).
 *
 * @param project - The project.
 * @param kinds - The registered kinds; defaults to the built-in plugins' kinds.
 * @param target - The target, for the ids that differ by target ({@link dataRegistryIds}).
 */
export function projectRegistryIds(
  project: Project,
  kinds: KindRegistryLookup = BUILT_IN_KIND_LOOKUP,
  target?: Pick<TargetFacts, 'blocks'>,
): Record<string, string[]> {
  const model: string[] = [];
  const itemDefinition: string[] = [];
  const texture: string[] = [];
  const sound: string[] = [];
  const soundEvent = new Set<string>();
  for (const namespace of project.namespaces) {
    for (const element of namespace.elements) {
      if (element.kind === 'minecraft:model') model.push(element.id);
      // An item model definition, which a `minecraft:item_model` component names (B508).
      if (element.kind === 'minecraft:item_definition') itemDefinition.push(element.id);
      if (element.kind === BLOCK_KIND)
        model.push(...blockGeneratedModelIds(element.id, element.data));
      if (element.kind === 'msm:item' && isBundleTextures(element.data)) {
        // The models a bundle's pictures generate (ADR 0095 D4, B451).
        const colon = element.id.indexOf(':');
        const ids = bundleModelIds(element.id.slice(0, colon), element.id.slice(colon + 1));
        for (const slot of Object.keys(element.data.bundle_textures) as (keyof typeof ids)[]) {
          if (ids[slot] !== undefined) model.push(ids[slot]);
        }
      }
      if (
        element.kind === 'msm:vehicle' &&
        typeof element.data === 'object' &&
        element.data !== null &&
        !Array.isArray(element.data)
      ) {
        // A vehicle with only `item.texture` gets a flat item model at `<ns>:item/<path>` (B414).
        const picture = vehicleItemPicture(
          element.data as Parameters<typeof vehicleItemPicture>[0],
        );
        if (picture !== undefined && 'texture' in picture) {
          const colon = element.id.indexOf(':');
          model.push(`${element.id.slice(0, colon)}:item/${element.id.slice(colon + 1)}`);
        }
      }
      if (element.kind === FLUID_KIND) {
        // The liquid block's model and the bucket's flat item model lowering writes (ADR 0099 D1, B477).
        const colon = element.id.indexOf(':');
        const ns = element.id.slice(0, colon);
        const path = element.id.slice(colon + 1);
        if (colon > 0) model.push(`${ns}:block/${path}`, `${ns}:item/${path}_bucket`);
        if (colon > 0) model.push(...fluidCompanionModelIds(ns, path, element.data));
      }
      if (element.kind === ENTITY_KIND) {
        const eggModel = spawnEggModelId(element.id, element.data);
        if (eggModel !== undefined) model.push(eggModel);
        // The bucket's flat item model lowering writes (ADR 0109 D1, `bucketItemFiles`).
        const colon = element.id.indexOf(':');
        if (colon > 0 && entityIsBucketable(element.data)) {
          model.push(`${element.id.slice(0, colon)}:item/${element.id.slice(colon + 1)}_bucket`);
        }
      }
      if (element.kind === ITEM_KIND_ID && boatOf(element.data)?.chest === true) {
        // The chest boat's flat item model lowering writes (ADR 0110 D1).
        try {
          const chest = boatChestId(element.id, element.data);
          const colon = chest.indexOf(':');
          model.push(`${chest.slice(0, colon)}:item/${chest.slice(colon + 1)}`);
        } catch {
          // An unsafe id: the schema reports it.
        }
      }
      if (element.kind === 'minecraft:sounds') {
        for (const key of soundEventKeys(element.data)) soundEvent.add(`${namespace.name}:${key}`);
      }
    }
    for (const asset of namespace.assets) {
      const textureId = between(asset.path, 'textures/', '.png');
      if (textureId !== undefined) texture.push(`${namespace.name}:${textureId}`);
      const soundId = between(asset.path, 'sounds/', '.ogg');
      if (soundId !== undefined) sound.push(`${namespace.name}:${soundId}`);
    }
  }
  return {
    ...dataRegistryIds(project, kinds, target),
    ...(itemDefinition.length === 0
      ? {}
      : { item_definition: [...new Set(itemDefinition)].sort() }),
    model: [...new Set(model)].sort(),
    sound: sound.sort(),
    texture: texture.sort(),
    [WEIGHED_SOUND_EVENT]: [...soundEvent].sort(),
  };
}

/**
 * The models a fluid's cauldron and bottle generate (ADR 0108 D2, D3): the cauldron's
 * `<ns>:block/<path>_cauldron` (full only) or its three levels `_cauldron_level1`, `_level2` and
 * `_full`, and the bottle's `<ns>:item/<path>_bottle`.
 */
function fluidCompanionModelIds(ns: string, path: string, data: Json | undefined): string[] {
  const out: string[] = [];
  const object = typeof data === 'object' && data !== null && !Array.isArray(data) ? data : {};
  if (typeof object.cauldron === 'object' && object.cauldron !== null) {
    const base = `${ns}:block/${path}_cauldron`;
    if (fluidCauldronHasLevels(data)) out.push(`${base}_level1`, `${base}_level2`, `${base}_full`);
    else out.push(base);
  }
  if (typeof object.bottle === 'object' && object.bottle !== null) {
    out.push(`${ns}:item/${path}_bottle`);
  }
  return out;
}

const KIND_PREFIX_MSM = 'msm:';

/** The registry the game decodes a plain sound event string against. */
export const SOUND_EVENT = 'sound_event';

/**
 * Whether elements of `kindId` take the project's `sounds.json` event keys as plain
 * `sound_event` ids: MSM's own kinds (`msm:*`), whose data the MSM runtime reads and whose
 * project sound events it registers (ADR 0057 D1, D3). Vanilla kinds do not.
 *
 * @param kindId - An element kind id.
 */
export function takesProjectSoundEvents(kindId: string): boolean {
  return kindId.startsWith(KIND_PREFIX_MSM);
}

/**
 * `ids` (from {@link projectRegistryIds}) with the project's event keys (its
 * {@link WEIGHED_SOUND_EVENT} ids) added to {@link SOUND_EVENT}: the project ids of an MSM
 * kind's registry view (ADR 0057 D3). Sorted, without duplicates.
 *
 * @param ids - The project's registry ids.
 */
export function soundAwareRegistryIds(
  ids: Readonly<Record<string, readonly string[]>>,
): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const [name, list] of Object.entries(ids)) out[name] = [...list];
  const keys = ids[WEIGHED_SOUND_EVENT] ?? [];
  if (keys.length === 0) return out;
  out[SOUND_EVENT] = [...new Set([...(ids[SOUND_EVENT] ?? []), ...keys])].sort();
  return out;
}

/**
 * The kind id the registry view of an MSM output file is asked for: any `msm:*` id selects
 * the kind-aware view ({@link takesProjectSoundEvents}); no element has this kind.
 */
const MSM_OUTPUT_KIND = 'msm:output';

/** The layer of the files the MSM runtime reads (definitions under `msm/<ns>/`). */
const MSM_LAYER = 'msm';
const MSM_OUTPUT_PREFIX = 'msm/';

/**
 * Whether a lowered output file takes the project's `sounds.json` event keys as plain
 * `sound_event` ids: a file of the `msm` layer (or under `msm/`), which the MSM runtime reads
 * and whose project sound events it registers (ADR 0057 D3). Vanilla data and resource pack
 * files do not.
 *
 * @param file - The output file's layer and path.
 */
export function outputTakesProjectSoundEvents(file: Pick<OutputFile, 'layer' | 'path'>): boolean {
  return file.layer === MSM_LAYER || file.path.startsWith(MSM_OUTPUT_PREFIX);
}

/**
 * The kind id whose registry view and sound event rules apply to an output file:
 * {@link MSM_OUTPUT_KIND} for an MSM file, `undefined` (the plain view) otherwise.
 *
 * @param file - The output file's layer and path.
 */
export function outputKindFor(file: Pick<OutputFile, 'layer' | 'path'>): string | undefined {
  return outputTakesProjectSoundEvents(file) ? MSM_OUTPUT_KIND : undefined;
}

/**
 * Vanilla ids MSM adds to the vendored registries: mcmeta lists no `tag/function` ids, but
 * the game always defines `#minecraft:tick` and `#minecraft:load`.
 */
export const SEEDED_VANILLA_IDS: Readonly<Record<string, readonly string[]>> = Object.freeze({
  'tag/function': Object.freeze(['load', 'tick']),
});

/**
 * The registry of `sounds.json` event keys, which mcmeta does not list: the ids a
 * `{ "sound_id": ... }` sound event names. It holds the project's event keys plus, as the
 * vanilla resource pack defines an event for each, the vanilla `sound_event` ids.
 */
export const WEIGHED_SOUND_EVENT = 'weighed_sound_event';

function withSeeds(
  vanilla: Readonly<Record<string, readonly string[]>>,
): Record<string, readonly string[]> {
  const out: Record<string, readonly string[]> = { ...vanilla };
  for (const [registry, ids] of Object.entries(SEEDED_VANILLA_IDS)) {
    out[registry] = [...new Set([...(vanilla[registry] ?? []), ...ids])];
  }
  if (out[WEIGHED_SOUND_EVENT] === undefined && vanilla.sound_event !== undefined) {
    out[WEIGHED_SOUND_EVENT] = vanilla.sound_event;
  }
  return out;
}

/**
 * `vanilla` with third-party plugin symbol exports added (ADR 0035): types and dispatchers
 * a plugin defines are added, and on a clash the vanilla (and earlier plugin) entry wins, as
 * `mergeMsmSymbols` does for MSM's own types. `loadExternalPlugins` has already refused
 * exports outside a plugin's namespace, so no clash is expected.
 */
export function mergeExternalSymbols(
  vanilla: VanillaMcdocSymbols,
  extra: readonly VanillaMcdocSymbols[],
): VanillaMcdocSymbols {
  if (extra.length === 0) return vanilla;
  const mcdoc: VanillaMcdocSymbols['mcdoc'] = { ...vanilla.mcdoc };
  const dispatchers: VanillaMcdocSymbols['dispatchers'] = { ...vanilla.dispatchers };
  for (const symbols of extra) {
    for (const [path, type] of Object.entries(symbols.mcdoc)) {
      if (!Object.hasOwn(mcdoc, path)) mcdoc[path] = type;
    }
    for (const [registry, members] of Object.entries(symbols.dispatchers)) {
      dispatchers[registry] = { ...members, ...dispatchers[registry] };
    }
  }
  return { ref: vanilla.ref, mcdoc, dispatchers };
}

/**
 * Reads and parses the target's vendored symbols and registries through the platform. An older
 * target's context is made by `older-schemas.ts` from two of these (B1377b).
 *
 * @param platform - Supplies `targets.readVendored`.
 * @param target - The target to load.
 * @param kinds - The registered kinds, whose registries receive the project's element ids;
 *   defaults to the built-in plugins' kinds.
 * @param extraSymbols - Third-party plugin symbol exports merged after the vanilla symbols
 *   (vanilla wins on a clash).
 * @param idsFor - Reads the project's ids before they join the vanilla ones: an older target's
 *   lowered side names them as its game does (`older-schemas.ts`).
 */
export async function loadSchemaContext(
  platform: Pick<PlatformAdapter, 'targets'>,
  target: Target,
  kinds: KindRegistryLookup = BUILT_IN_KIND_LOOKUP,
  extraSymbols: readonly VanillaMcdocSymbols[] = [],
  idsFor?: (ids: Record<string, string[]>) => Record<string, string[]>,
): Promise<SchemaContext> {
  const [symbolBytes, registryBytes, , structured] = await Promise.all([
    platform.targets.readVendored(target.id, 'vanillaMcdocSymbols'),
    platform.targets.readVendored(target.id, 'mcmetaRegistries'),
    // The world design lowering, for a design's registry ids (B1034b: a lazy chunk).
    loadWorldDesignLowering(),
    // The reference index's structured forms (ADR 0163 D10: a lazy chunk).
    import('./structured-references'),
  ]);
  const symbols = mergeExternalSymbols(
    parseVanillaMcdocSymbols(parseJsonBytes(symbolBytes, 'vanilla-mcdoc symbols')),
    extraSymbols,
  );
  const vanillaRegistries = withSeeds(parseRegistries(parseJsonBytes(registryBytes, 'registries')));
  const schemaIndex = createSchemaIndex(symbols, {
    mcVersion: target.mcVersion,
    extensions: BUILT_IN_EXTENSIONS,
    // An older target's renamed folders (ADR 0158 A4): a feature element keeps its kind and is
    // checked against the schema of the folder the target's game reads.
    ...(target.folders.dataRenamed && { dataRenamed: target.folders.dataRenamed }),
  });

  // Both views are rebuilt only when the project's ids change; the ids are recomputed only
  // when the project (an immutable command stack state) changes.
  let cachedProject: Project | null = null;
  let cachedIds: Record<string, string[]> | null = null;
  let cachedKey: string | null = null;
  let cached: { plain: RegistryIndex; msm: RegistryIndex | null } | null = null;
  return {
    target,
    schemaIndex,
    vanillaRegistries,
    structuredReferences: structured.structuredFinder,
    registries(project, kindId) {
      if (project !== cachedProject || cachedIds === null) {
        cachedIds = projectRegistryIds(project, kinds, target);
        if (idsFor) cachedIds = idsFor(cachedIds);
        cachedProject = project;
      }
      const ids = cachedIds;
      const key = JSON.stringify(ids);
      if (cached === null || key !== cachedKey) {
        cached = {
          plain: createRegistryIndex({ vanilla: vanillaRegistries, project: ids }),
          msm: null,
        };
        cachedKey = key;
      }
      if (kindId === undefined || !takesProjectSoundEvents(kindId)) return cached.plain;
      cached.msm ??= createRegistryIndex({
        vanilla: vanillaRegistries,
        project: soundAwareRegistryIds(ids),
      });
      return cached.msm;
    },
  };
}

// Sound event references the game cannot load. A `sound_event` field written as a string (a
// jukebox song's `sound_event`, a consumable's `sound`, an equippable's `equip_sound`, …) is
// decoded as a reference into the game's sound event registry. An event key that only a
// resource pack's `sounds.json` defines (a project `minecraft:sounds` element) is not in that
// registry, so the data pack entry fails to load; the inline form `{ "sound_id": "<key>" }`
// names it instead.

/** Problem code of a `sounds.json` event key written where a registered sound event belongs. */
export const UNREGISTERED_SOUND_EVENT = 'schema.unregistered-sound-event';

/** The `expected` text `validateJson` gives an unknown `sound_event` id. */
const SOUND_EVENT_EXPECTED = 'sound_event id';

/** The value at RFC 6901 `pointer` in `data`, or `undefined`. */
function soundValueAt(data: Json | undefined, pointer: string): Json | undefined {
  let segments: string[];
  try {
    segments = parseJsonPointer(pointer);
  } catch {
    return undefined;
  }
  let current: Json | undefined = data;
  for (const segment of segments) {
    if (Array.isArray(current)) current = current[Number(segment)];
    else if (typeof current === 'object' && current !== null) current = current[segment];
    else return undefined;
  }
  return current;
}

/** `x` becomes `minecraft:x`; a namespaced id is returned unchanged. */
function namespacedSoundId(id: string): string {
  return id.includes(':') ? id : `minecraft:${id}`;
}

/**
 * The message for an event key `id` written as a plain string in a `sound_event` field.
 *
 * @param id - The event key as written.
 */
export function unregisteredSoundEventMessage(id: string): string {
  const key = namespacedSoundId(id);
  return `Sound event ${JSON.stringify(id)} comes from a sounds element, not the game's sound event registry, so the game cannot load a plain string here. Write it as { "sound_id": ${JSON.stringify(key)} } instead.`;
}

/**
 * Rewrites the `schema.unknown-id` problems of `sound_event` strings that name a `sounds.json`
 * event key (an id of {@link WEIGHED_SOUND_EVENT}, usually from a project `minecraft:sounds`
 * element) into an error with code {@link UNREGISTERED_SOUND_EVENT} that asks for the
 * `{ "sound_id": ... }` form. Other problems pass through unchanged.
 *
 * Elements of MSM's own kinds (`msm:*`) are read by the MSM runtime, which registers the
 * project's event keys as sound events (ADR 0057 D1); they take a plain string only. Their
 * kind-aware registry view ({@link SchemaContext.registries} with the kind id) already
 * accepts project keys, so no such problem arises there; one that does (a view without the
 * kind) passes through unchanged, as the `{ "sound_id" }` advice does not apply to them.
 *
 * @param problems - The element's schema problems.
 * @param kindId - The element's kind id.
 * @param data - The element's data.
 * @param registries - The project's registry index.
 */
export function rewriteSoundEventProblems(
  problems: readonly SchemaProblem[],
  kindId: string,
  data: Json | undefined,
  registries: RegistryIndex,
): SchemaProblem[] {
  const out: SchemaProblem[] = [];
  for (const problem of problems) {
    if (problem.code !== 'schema.unknown-id' || problem.expected !== SOUND_EVENT_EXPECTED) {
      out.push(problem);
      continue;
    }
    const value = soundValueAt(data, problem.path);
    if (typeof value !== 'string' || !registries.has(WEIGHED_SOUND_EVENT, value)) {
      out.push(problem);
      continue;
    }
    if (takesProjectSoundEvents(kindId)) {
      out.push(problem);
      continue;
    }
    out.push({
      ...problem,
      severity: 'error',
      // A session code; `SchemaProblemCode` has no member for it.
      code: UNREGISTERED_SOUND_EVENT as SchemaProblem['code'],
      message: unregisteredSoundEventMessage(value),
    });
  }
  return out;
}
