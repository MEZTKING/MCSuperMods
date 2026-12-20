/**
 * The `Target` contract: one Minecraft version's facts.
 *
 * Every version-specific value MSM uses is a field of {@link TargetFacts} (data) or
 * {@link Target} (data plus hooks), and targets are only implemented in `packages/targets`.
 * No other package hard-codes a version number.
 *
 * @packageDocumentation
 */

import type { BedrockAddonFacts } from './bedrock';
import type { Json, JsonObject, ResourceLocation } from './json';
import type { Project } from './model';
import type { OutputFile } from './output';
import type { Problem } from './problems';

/**
 * A pack format number. Minecraft writes it as `major` or `major.minor` in `pack.mcmeta`.
 */
export interface PackFormat {
  /** The major pack format number. */
  major: number;
  /** The minor pack format number; `0` when the version has no minor format. */
  minor: number;
}

/**
 * One change applied to an element by {@link Target.migrateFrom}.
 */
export interface MigrationChange {
  /** The element that was changed. */
  elementId: ResourceLocation;
  /** Human-readable description of the change, in British English. */
  description: string;
  /**
   * What the host does with the element when it applies the report: `update` replaces the
   * element's data with {@link MigrationChange.data}, `remove` deletes the element. Absent
   * means `update` when `data` is present and an informational entry otherwise. Since 1.0.0.
   */
  kind?: 'update' | 'remove';
  /**
   * The element's new data. Absent means the change is informational (or a `remove`): the
   * host leaves the element's data as it is. Since 1.0.0.
   */
  data?: Json;
  /**
   * What was done inside the element, one entry per value the migration touched, in the order
   * it did them (ADR 0136 D3). Absent on hooks written before 1.29.0 and on changes that only
   * inform. A host maps a validation problem's path through these entries, so that a value the
   * migration moved is not reported as a new problem at its new place. Since 1.29.0.
   */
  details?: MigrationDetail[];
}

/**
 * What a migration step did to one value inside an element (ADR 0136 D3). Since 1.29.0.
 *
 * @example
 * ```ts
 * const detail: MigrationDetail = {
 *   op: 'drop',
 *   path: '/default_block',
 *   before: { Name: 'minecraft:stone' },
 *   changeId: 'formats:minecraft:resource/worldgen/noise_settings#/default_block',
 * };
 * ```
 */
export interface MigrationDetail {
  /**
   * The kind of step: `rename-id` replaced an id with its new name, `drop` removed a field,
   * `move` moved a value to another place (see {@link MigrationDetail.from}), `set` gave a field
   * a value the newer version requires. Since 1.29.0.
   */
  op: MigrationDetailOp;
  /**
   * Where the value is after the step, as an RFC 6901 JSON pointer into the element's data
   * (`''` is the whole data). For `drop`, where the value was. Since 1.29.0.
   */
  path: string;
  /**
   * For `move` only: the RFC 6901 pointer the value was at before the step, so a host can map a
   * path from before the move to after it. Since 1.29.0.
   */
  from?: string;
  /** The value before the step; absent for `set` on a field that did not exist. Since 1.29.0. */
  before?: Json;
  /** The value after the step; absent for `drop`. Since 1.29.0. */
  after?: Json;
  /** The {@link TargetChange.id} this step answers. Since 1.29.0. */
  changeId: string;
  /**
   * One plain sentence for the user, in British English, when the change set has one; a host
   * otherwise words the entry from a template for its `op`. Since 1.29.0.
   */
  sentence?: string;
}

/**
 * The kinds of {@link MigrationDetail.op}. Since 1.29.0.
 */
export type MigrationDetailOp = 'rename-id' | 'drop' | 'move' | 'set';

/**
 * A value a migration dropped, kept so moving back can put it again (ADR 0136 D7). The host saves
 * these with the report. On a move back it puts a value back when the element exists, the parent
 * object at {@link MigrationReverse.path} exists and the key is absent; otherwise it lists the
 * value as not put back ("element gone", "place taken"). Since 1.29.0.
 */
export interface MigrationReverse {
  /** The element the value was dropped from. Since 1.29.0. */
  elementId: ResourceLocation;
  /** Where the value was, as an RFC 6901 JSON pointer into the element's data. Since 1.29.0. */
  path: string;
  /** The value as it was before the move. Since 1.29.0. */
  value: Json;
  /**
   * A hash of the element's data just after the move, so a host can tell an element edited since
   * the move from one left as moved. The host computes it, with one function for writing and
   * checking; the API does not fix the function. Since 1.29.0.
   */
  afterHash: string;
}

/**
 * One thing to check in the game after a move, from a change-set entry that touches the project
 * (ADR 0136 D12). Since 1.29.0.
 */
export interface MigrationInGameCheck {
  /** The {@link TargetChange.id} whose {@link TargetChange.inGameCheck} this is. Since 1.29.0. */
  changeId: string;
  /** What to check, one plain sentence in British English. Since 1.29.0. */
  check: string;
  /** The project's elements the check concerns, when it concerns some. Since 1.29.0. */
  elementIds?: ResourceLocation[];
}

/**
 * The outcome of migrating a project from one target to another. {@link Target.migrateFrom}
 * returns it without touching the project; the host applies every change as one undo step.
 */
export interface MigrationReport {
  /** Every change the migration applied. */
  changes: MigrationChange[];
  /** Anything the migration could not handle automatically and the user must review. */
  problems: Problem[];
  /**
   * What to check in the game after the move: the change set's checks for the changes that touch
   * this project. Absent when the hook has none. Since 1.29.0.
   */
  inGameChecks?: MigrationInGameCheck[];
  /**
   * Every value the migration dropped, so moving back can put it again (ADR 0136 D7). The host
   * saves them with the report. Absent when nothing was dropped or the hook predates 1.29.0.
   * Since 1.29.0.
   */
  reverses?: MigrationReverse[];
}

/**
 * What a target records about how Minecraft changed since the target before it (ADR 0136 D2):
 * the generated part written by the target tools from both targets' vendored data and the
 * curated part written by a person, merged. Lives only in target packages; read through
 * {@link TargetFacts.changes}. Since 1.29.0.
 */
export interface TargetChangeSet {
  /** The id of the target this one follows: {@link Target.previous}. Since 1.29.0. */
  from: string;
  /** The id of the target that carries this set. Since 1.29.0. */
  to: string;
  /** The pins of both ends' vendored data the set was computed from. Since 1.29.0. */
  refs: {
    /** The older target's vanilla-mcdoc commit and mcmeta prefix. */
    from: TargetChangeRefs;
    /** This target's vanilla-mcdoc commit and mcmeta prefix. */
    to: TargetChangeRefs;
  };
  /** Every change, sorted by {@link TargetChange.id}. Since 1.29.0. */
  changes: TargetChange[];
  /**
   * What the newer version adds, as counts by kind and registry (such as `ids:block`); the list
   * itself is kept outside the set and read when needed. Since 1.29.0.
   */
  additions: Record<string, number>;
  /**
   * Minecraft's own data and resource pack files that were added, removed, moved or changed
   * since {@link from} (ADR 0136 D11): paths and the kind of change only, never a file's
   * contents. A host tells a mod that replaces or adds to one of them "Minecraft changed this
   * one too". Absent when the target tools had no file index for both ends. Since 1.30.0.
   */
  vanillaFiles?: VanillaFileChanges;
}

/**
 * The vanilla files that changed between two targets (ADR 0136 D11, B823): every path under
 * `data/` and `assets/` of the game's own packs, as the target tools compared them from the
 * file trees of both versions (`source` `mcmeta-trees`). Each list is sorted by code point. A
 * path is the file's path in the game's jar and in a pack, so a lowered
 * {@link OutputFile.path} (`data/minecraft/loot_table/chests/simple_dungeon.json`) is compared
 * with it as it is. Since 1.30.0.
 *
 * @example
 * ```ts
 * const files: VanillaFileChanges = {
 *   from: 'mc-<older>',
 *   to: 'mc-<newer>',
 *   refs: { from: '<older version>', to: '<newer version>' },
 *   leftOut: ['data/*​/structure/**​/*.nbt'],
 *   added: ['data/minecraft/recipe/new_block.json'],
 *   removed: [],
 *   moved: { 'assets/minecraft/textures/gui/old.png': 'assets/minecraft/textures/gui/new.png' },
 *   changed: ['data/minecraft/loot_table/chests/simple_dungeon.json'],
 * };
 * ```
 */
export interface VanillaFileChanges {
  /** The older target's id. Since 1.30.0. */
  from: string;
  /** The newer target's id. Since 1.30.0. */
  to: string;
  /** The Minecraft version each end's file list was read for. Since 1.30.0. */
  refs: {
    /** The older end's version. */
    from: string;
    /** The newer end's version. */
    to: string;
  };
  /**
   * The paths never compared, as patterns in which `<name>` stands for any text: structure
   * templates, which change with the data version in every release. Since 1.30.0.
   */
  leftOut: string[];
  /** Files only the newer version has (not counting {@link moved} ones). Since 1.30.0. */
  added: string[];
  /** Files only the older version had (not counting {@link moved} ones). Since 1.30.0. */
  removed: string[];
  /**
   * Files the newer version keeps unchanged under another path: the older path to the newer.
   * Since 1.30.0.
   */
  moved: Record<string, string>;
  /** Files at the same path whose contents changed. Since 1.30.0. */
  changed: string[];
}

/**
 * The vendored data pins of one end of a {@link TargetChangeSet}. Since 1.29.0.
 */
export interface TargetChangeRefs {
  /** The vanilla-mcdoc commit: {@link TargetFacts.mcdocRef}. */
  mcdoc: string;
  /** The mcmeta version prefix: {@link TargetFacts.mcmetaRef}. */
  mcmeta: string;
}

/**
 * One change in Minecraft between a target and the one before it (ADR 0136 D2). Since 1.29.0.
 *
 * @example
 * ```ts
 * const change: TargetChange = {
 *   id: 'formats:minecraft:resource/worldgen/noise_settings#/default_block',
 *   area: 'formats',
 *   what: 'field-removed',
 *   registry: 'minecraft:resource',
 *   subject: 'minecraft:resource/worldgen/noise_settings',
 *   field: '/default_block',
 *   handling: 'auto',
 *   source: 'mcdoc',
 * };
 * ```
 */
export interface TargetChange {
  /**
   * Stable id: `${area}:${subject}`, followed by `#${field}` for a field. Since 1.29.0.
   */
  id: string;
  /** Which part of the game changed. Since 1.29.0. */
  area: TargetChangeArea;
  /** What happened. Since 1.29.0. */
  what: TargetChangeWhat;
  /**
   * The registry the subject is a member of, or the dispatcher it is a member of for a data
   * format (`minecraft:resource`). Since 1.29.0.
   */
  registry?: string;
  /**
   * What changed: a registry member, a dispatcher member
   * (`minecraft:resource/worldgen/noise_settings`), a command path, a block, a file. Since
   * 1.29.0.
   */
  subject: string;
  /**
   * The field, for a change below the subject: an RFC 6901 pointer below the subject for a data
   * format, the property name for a block state. Since 1.29.0.
   */
  field?: string;
  /** The value or shape before, when one is recorded (a removed id's new name is in `to`). Since 1.29.0. */
  from?: Json;
  /** The value or shape after, when one is recorded. Since 1.29.0. */
  to?: Json;
  /** For a removed id: the registries that still hold it. Since 1.29.0. */
  stillIn?: string[];
  /**
   * Who acts: `auto`, a migration step does it; `manual`, the user must; `none`, only news.
   * Since 1.29.0.
   */
  handling: TargetChangeHandling;
  /** Where the change was found. Since 1.29.0. */
  source: TargetChangeSource;
  /**
   * From the diff tool only: a likely rename, split, merge or field move with its evidence. A
   * candidate is never applied by a migration until a person confirms it in the curated part.
   * Since 1.29.0.
   */
  candidate?: TargetChangeCandidate;
  /** Curated only: the plain sentence for the user, in British English. Since 1.29.0. */
  sentence?: string;
  /** Curated only: how the user can make the change by hand. Since 1.29.0. */
  hint?: string;
  /** Curated only: what to check in the game when the change touches a mod. Since 1.29.0. */
  inGameCheck?: string;
}

/**
 * The areas of {@link TargetChange.area}: ids in registries, data formats, commands, block
 * states, pack formats and folders, what players need, the Java side, and the vanilla files that
 * changed. Since 1.29.0.
 */
export type TargetChangeArea =
  | 'ids'
  | 'formats'
  | 'commands'
  | 'block-states'
  | 'packs'
  | 'players'
  | 'java'
  | 'vanilla-files';

/**
 * The kinds of {@link TargetChange.what}. Registries: `registry-moved`, `member-removed`,
 * `member-renamed`. Data formats: `type-added`, `type-removed`, `type-changed`,
 * `field-removed`, `field-addedRequired`, `field-addedOptional`, `field-madeOptional`,
 * `field-madeRequired`, `field-retyped`. Commands: `root-removed`, `path-removed`,
 * `argument-changed`. Block states: `property-added`, `property-removed`, `values-changed`,
 * `default-changed`. Packs and other facts: `value-changed`. Vanilla files: `file-changed`.
 * Since 1.29.0.
 */
export type TargetChangeWhat =
  | 'registry-moved'
  | 'member-removed'
  | 'member-renamed'
  | 'type-added'
  | 'type-removed'
  | 'type-changed'
  | 'field-removed'
  | 'field-addedRequired'
  | 'field-addedOptional'
  | 'field-madeOptional'
  | 'field-madeRequired'
  | 'field-retyped'
  | 'root-removed'
  | 'path-removed'
  | 'argument-changed'
  | 'property-added'
  | 'property-removed'
  | 'values-changed'
  | 'default-changed'
  | 'value-changed'
  | 'file-changed';

/**
 * The values of {@link TargetChange.handling}. Since 1.29.0.
 */
export type TargetChangeHandling = 'auto' | 'manual' | 'none';

/**
 * The values of {@link TargetChange.source}: the vendored registries, mcdoc, command tree, block
 * states or version file, mcmeta's file trees, or a person (`curated`). Since 1.29.0.
 */
export type TargetChangeSource =
  | 'registries'
  | 'mcdoc'
  | 'commands'
  | 'blocks'
  | 'version'
  | 'mcmeta-trees'
  | 'curated';

/**
 * A likely rename, split, merge or field move the diff tool found (ADR 0136 D11), never applied
 * until confirmed. Since 1.29.0.
 */
export interface TargetChangeCandidate {
  /** What the tool thinks happened. */
  kind: 'rename' | 'split' | 'merge' | 'field-move';
  /** The id or pointer the subject likely became. */
  to: string;
  /** How alike the names are, from 0 to 1. */
  name: number;
  /** How the newer shape compares with the older: the same, wider, narrower, alike, different, or no shape to compare. */
  shape: 'same' | 'superset' | 'subset' | 'similar' | 'differs' | 'none';
  /** Set when more than one candidate fits as well. */
  ambiguous?: true;
}

/**
 * Keys of {@link TargetFacts.folders}`.resource`: the resource pack folders whose names a target
 * supplies.
 *
 * - `model`: block and item models.
 * - `block_definition`: block state definitions.
 * - `item_definition`: item model definitions.
 * - `lang`: language files.
 * - `sounds_file`: the sound events file (a file name, not a folder).
 * - `textures`: texture images.
 * - `atlases`: texture atlas definitions.
 * - `font`: font definitions.
 */
export type ResourceFolderKey =
  | 'model'
  | 'block_definition'
  | 'item_definition'
  | 'lang'
  | 'sounds_file'
  | 'textures'
  | 'atlases'
  | 'font';

/**
 * Keys of {@link TargetFacts.folders}`.data`: the data pack folders whose names a target supplies.
 * Each value is a single folder name directly under `data/<namespace>/`.
 *
 * - `recipe`: recipes.
 * - `loot_table`: loot tables.
 * - `advancement`: advancements.
 * - `predicate`: predicates.
 * - `item_modifier`: item modifiers.
 * - `function`: functions (`.mcfunction` files).
 * - `tags`: the parent folder of every tag folder; tag kinds append `/<registry>`, for
 *   example `<tags>/item`.
 * - `enchantment`: enchantments.
 * - `damage_type`: damage types.
 * - `dimension_type`: dimension types.
 * - `chat_type`: chat types.
 * - `jukebox_song`: jukebox songs.
 * - `banner_pattern`: banner patterns.
 * - `painting_variant`: painting variants.
 * - `trim_material`: armour trim materials.
 * - `trim_pattern`: armour trim patterns.
 * - `dialog`: dialogs.
 * - `structure`: structure templates (`.nbt` files). Since 0.5.0.
 * - `dimension`: dimensions. Since 0.5.0.
 * - `worldgen`: the parent folder of every world generation registry folder; worldgen kinds
 *   append `/<registry>`, for example `<worldgen>/biome`, exactly as tag kinds append to
 *   `tags`. Since 0.5.0.
 * - `villager_trade`: villager trades. Since 1.8.0 (ADR 0060).
 * - `trade_set`: trade sets, the pools of trades a villager level draws from. Since 1.8.0
 *   (ADR 0060).
 * - `wolf_variant`: wolf variants. Since 1.9.0 (ADR 0064 D5).
 * - `cat_variant`: cat variants. Since 1.9.0 (ADR 0064 D5).
 * - `pig_variant`: pig variants. Since 1.9.0 (ADR 0064 D5).
 * - `cow_variant`: cow variants. Since 1.9.0 (ADR 0064 D5).
 * - `chicken_variant`: chicken variants. Since 1.9.0 (ADR 0064 D5).
 * - `frog_variant`: frog variants. Since 1.9.0 (ADR 0064 D5).
 * - `zombie_nautilus_variant`: zombie nautilus variants. Since 1.9.0 (ADR 0064 D5).
 * - `wolf_sound_variant`: wolf sound variants. Since 1.9.0 (ADR 0064 D5).
 * - `cat_sound_variant`: cat sound variants. Since 1.9.0 (ADR 0064 D5).
 * - `pig_sound_variant`: pig sound variants. Since 1.9.0 (ADR 0064 D5).
 * - `cow_sound_variant`: cow sound variants. Since 1.9.0 (ADR 0064 D5).
 * - `chicken_sound_variant`: chicken sound variants. Since 1.9.0 (ADR 0064 D5).
 * - `instrument`: instruments (goat horns). Since 1.9.0 (ADR 0064 D5).
 * - `enchantment_provider`: enchantment providers. Since 1.9.0 (ADR 0064 D5).
 * - `trial_spawner`: trial spawner configurations. Since 1.9.0 (ADR 0064 D5).
 * - `timeline`: timelines. Since 1.9.0 (ADR 0064 D5).
 * - `world_clock`: world clocks. Since 1.9.0 (ADR 0064 D5).
 * - `decorated_pot_pattern`: decorated pot patterns. Since 1.19.0 (ADR 0106 D1).
 * - `block_transformer`: block transformers (what axes, shovels and hoes do to blocks). Since
 *   1.19.0 (ADR 0106 D1).
 * - `test_environment`: GameTest environments. Since 1.19.0 (ADR 0106 D1).
 * - `test_instance`: GameTest instances. Since 1.19.0 (ADR 0106 D1).
 * - `sulfur_cube_archetype`: sulfur cube archetypes. Since 1.19.0 (ADR 0106 D1).
 * - `context_int_provider`: named whole-number providers, such as compost chances. Since
 *   1.19.0 (ADR 0106 D1).
 * - `context_float_provider`: named decimal-number providers, such as cooking speeds. Since
 *   1.19.0 (ADR 0106 D1).
 */
export type DataFolderKey =
  | 'recipe'
  | 'loot_table'
  | 'advancement'
  | 'predicate'
  | 'item_modifier'
  | 'function'
  | 'tags'
  | 'enchantment'
  | 'damage_type'
  | 'dimension_type'
  | 'chat_type'
  | 'jukebox_song'
  | 'banner_pattern'
  | 'painting_variant'
  | 'trim_material'
  | 'trim_pattern'
  | 'dialog'
  | 'structure'
  | 'dimension'
  | 'worldgen'
  | 'villager_trade'
  | 'trade_set'
  | 'wolf_variant'
  | 'cat_variant'
  | 'pig_variant'
  | 'cow_variant'
  | 'chicken_variant'
  | 'frog_variant'
  | 'zombie_nautilus_variant'
  | 'wolf_sound_variant'
  | 'cat_sound_variant'
  | 'pig_sound_variant'
  | 'cow_sound_variant'
  | 'chicken_sound_variant'
  | 'instrument'
  | 'enchantment_provider'
  | 'trial_spawner'
  | 'timeline'
  | 'world_clock'
  | 'decorated_pot_pattern'
  | 'block_transformer'
  | 'test_environment'
  | 'test_instance'
  | 'sulfur_cube_archetype'
  | 'context_int_provider'
  | 'context_float_provider';

/**
 * Keys of {@link TargetFacts.folders}`.dataSince`: data pack folders that only some targets have,
 * because the game added them in a later version. A {@link DataFolderKey} must name a folder on
 * every target; one of these names a folder only where the target lists it, so a plugin asks
 * `folders.dataSince?.[key]` and gets `undefined` on a target whose game has no such folder.
 *
 * Each key is the folder's registry as Minecraft names it. A key starting `worldgen/` names a
 * folder under the world generation folder (`folders.data.worldgen`), and its value is the one
 * folder name below that folder, so every value stays a single path segment.
 *
 * - `dispense_behavior`: dispense behaviours, what a dispenser does with an item (ADR 0149 D4).
 *   Since 1.49.0.
 * - `villager_trade`, `trade_set`: villager trades and the trade sets a villager level draws
 *   from. Since 1.54.0 (ADR 0158 A4).
 * - `cat_sound_variant`, `pig_sound_variant`, `cow_sound_variant`, `chicken_sound_variant`: the
 *   sound variants of cats, pigs, cows and chickens. Since 1.54.0 (ADR 0158 A4).
 * - `world_clock`: world clocks. Since 1.54.0 (ADR 0158 A4).
 * - `decorated_pot_pattern`: decorated pot patterns. Since 1.54.0 (ADR 0158 A4).
 * - `block_transformer`: block transformers. Since 1.54.0 (ADR 0158 A4).
 * - `sulfur_cube_archetype`: sulfur cube archetypes. Since 1.54.0 (ADR 0158 A4).
 * - `context_int_provider`, `context_float_provider`: named whole-number and decimal-number
 *   providers. Since 1.54.0 (ADR 0158 A4).
 * - `worldgen/block_state_provider`, `worldgen/material_condition`, `worldgen/material_rule`:
 *   block state providers and the surface rule's conditions and rules as data, under the world
 *   generation folder. Since 1.54.0 (ADR 0158 A4).
 *
 * A key in both unions (the twelve above from `villager_trade` to `context_float_provider`) is
 * a {@link DataFolderKey} as well: {@link TargetFacts.folders}`.data` keeps naming its folder on
 * every target, as before 1.54.0, so code that reads `folders.data` still compiles, while
 * `folders.dataSince` says whether this target's game reads it. A kind that writes there asks `dataSince`; where the
 * key is absent the kind lowers to no file and says so, as it does for `dispense_behavior`.
 *
 * Since 1.49.0; fifteen members since 1.54.0.
 *
 * @experimental
 */
export type VersionedDataFolderKey =
  | 'dispense_behavior'
  | 'villager_trade'
  | 'trade_set'
  | 'cat_sound_variant'
  | 'pig_sound_variant'
  | 'cow_sound_variant'
  | 'chicken_sound_variant'
  | 'world_clock'
  | 'decorated_pot_pattern'
  | 'block_transformer'
  | 'sulfur_cube_archetype'
  | 'context_int_provider'
  | 'context_float_provider'
  | 'worldgen/block_state_provider'
  | 'worldgen/material_condition'
  | 'worldgen/material_rule';

/**
 * World generation facts of a target. Since 0.5.0.
 */
export interface WorldgenFacts {
  /**
   * The biome feature decoration step names, in the order the game runs them (the game's
   * decoration step enum). A biome's `features` list holds one list of placed features per
   * step, at the same index. Used to label steps and to bound step indices; never hard-code
   * them.
   */
  featureSteps: readonly string[];
  /**
   * Biome environment attribute ids the host's Biome Studio and climate map read from a
   * biome's `attributes` map, with their namespace. Optional (added within 0.5.0); a target
   * without it gets no attribute-based colours or spawn lists.
   */
  biomeAttributes?: BiomeAttributeFacts;
  /**
   * Whether noise settings (`worldgen/noise_settings`) have the `default_block` field, which
   * is required where it exists. A target whose schema removed the field sets `false`, so the
   * worldgen plugin's `defaultDataFor` and templates leave it out there. Absent means `true`
   * (the field exists). Since 1.0.0 (ADR 0036 D8).
   */
  noiseSettingsDefaultBlock?: boolean;
  /**
   * Vanilla's placed feature order: per decoration step name (a {@link featureSteps} entry),
   * the namespaced ids of the vanilla placed features that step runs, in the order the game's
   * feature sorter puts them, over every vanilla biome (the overworld's, then the Nether's and
   * the End's). A biome that lists two of these in one step against this order can close a
   * "Feature order cycle" with vanilla biomes; an added feature runs after all of them.
   * Ids only, no vanilla file. Optional: a target without it skips the checks that need it,
   * and a plugin reading it must handle its absence. Since 1.17.0 (ADR 0097 D1).
   */
  vanillaFeatureOrder?: Readonly<Record<string, readonly string[]>>;
  /**
   * The bounds of a dimension type's height: the lowest `min_y`, the highest block y
   * (`min_y + height - 1` may not pass it) and the step `min_y` and `height` are multiples of.
   * Optional: a target without it skips the height checks. Since 1.18.0 (ADR 0100 D5).
   */
  dimensionHeight?: DimensionHeightFacts;
  /**
   * Every environment attribute id the game's `environment_attribute` registry lists, with its
   * namespace (for example `minecraft:visual/sky_color`), sorted. The keys a dimension type's
   * or biome's `attributes` map may hold; Studios show only these. Optional: a target without
   * it skips the attribute checks. Since 1.18.0 (ADR 0100 D5).
   */
  environmentAttributes?: readonly string[];
  /**
   * What the host's live world generation preview needs from this target: the client jar's
   * data folders it reads vanilla's worldgen files from, and the parts it can only draw
   * approximately here. Optional: a target without it has no live map of vanilla files (a
   * world made only of project files still draws). Since 1.21.0 (ADR 0119 D16).
   */
  terrainPreview?: TerrainPreviewFacts;
  /**
   * What the World designer (the kind `msm:world_design`) names from this target: the noise
   * router's fields, the cell cache, the noise settings' fields, Minecraft's land by id, the
   * aquifer noises, the vein and bedrock rules, the carvers, the overworld's biomes with a plain
   * climate class and kind, its structures with their `has_structure` biome tags and the ores'
   * placed features. Ids, classes and booleans only, no vanilla file. Optional: a target without
   * it offers no World designer. Since 1.38.0 (ADR 0139 D11).
   *
   * @experimental
   */
  designer?: WorldDesignerFacts;
}

/**
 * What the World designer needs from a target ({@link WorldgenFacts.designer}): the B920 spike's
 * S12 facts, every id namespaced and found in the target's vendored registries. Since 1.38.0
 * (ADR 0139 D11).
 *
 * @experimental
 */
export interface WorldDesignerFacts {
  /** The noise router's fields, sorted: the keys a design's `noise_router` must have, no more. */
  readonly routerFields: readonly string[];
  /**
   * The density function type that caches a function on the noise cell grid, or null when the
   * target has none the lowering may use; it differs between targets (B920 S10).
   */
  readonly cellCache: { readonly type: string } | null;
  /**
   * The noise settings' top-level fields a design may write, sorted; a target whose schema
   * dropped `default_block` leaves it out (B920 S10).
   */
  readonly noiseSettingsFields: readonly string[];
  /** Minecraft's land, reshaped (B920 S2; ADR 0139 D3): what a design names by id. */
  readonly minecraftLand: {
    /** The overworld's noise settings, by id. */
    readonly noiseSettings: string;
    /** The overworld's named material (surface) rule, by id. */
    readonly materialRule: string;
    /** The density function families a design can start from, each its router inputs by field. */
    readonly families: Readonly<
      Record<'normal' | 'large_biomes' | 'amplified', MinecraftLandFamily>
    >;
    /** The vanilla climate noise ids a design's own climate reads (the biome size). */
    readonly climateNoises: { readonly temperature: string; readonly vegetation: string };
    /** The shift density functions of the climate noises, by axis. */
    readonly shift: { readonly x: string; readonly z: string };
    /** The multi-noise parameter list of **Like Minecraft** (ADR 0139 D5). */
    readonly biomeParameterList: string;
    /**
     * The continentalness at which vanilla's overworld lays deep ocean, ocean and coast: below
     * `deepOcean` deep ocean, below `ocean` ocean, below `coast` coast, land above (B1030 S29).
     * Since 1.40.0 (ADR 0139 D23).
     *
     * @experimental
     */
    readonly seaThresholds: DesignerSeaThresholds;
  };
  /** The four aquifer noises by role (B920 S5). */
  readonly aquiferNoises: {
    readonly barrier: string;
    readonly floodedness: string;
    readonly spread: string;
    readonly lava: string;
  };
  /** The named material rules a design's surface rule calls for **Big ore veins** (B920 S5), sorted. */
  readonly oreVeinRules: readonly string[];
  /** The overworld's bedrock floor rule, by id. */
  readonly bedrockFloorRule: string;
  /** The carvers overworld biomes use, for land kinds of my own (B920 S5), sorted. */
  readonly carvers: readonly string[];
  /**
   * The overworld biomes the mix offers, sorted by id, each with a plain climate class and kind
   * (B920 S3; ADR 0139 D5).
   */
  readonly biomes: readonly DesignerBiome[];
  /**
   * The overworld structures, sorted by id, each with the `has_structure` biome tag a land kind of
   * my own joins, written as a tag reference (`#minecraft:has_structure/<name>`) (B920 S4; ADR
   * 0139 D6). Nether and End structures are left out.
   */
  readonly structures: readonly { readonly id: string; readonly biomeTag: string }[];
  /**
   * The overworld ores by name: their placed features in vanilla's feature order and the
   * configured feature each places (B920 S4; ADR 0139 D6). Nether ores are left out.
   */
  readonly ores: Readonly<
    Record<DesignerOre, readonly { readonly placed: string; readonly feature: string }[]>
  >;
  /**
   * What a design's Nether names from this target: Minecraft's Nether by id, its five biomes,
   * its carver and its climate's spread. Optional: a target without it offers no Nether of a
   * design's own. Since 1.40.0 (ADR 0139 D16, D23).
   *
   * @experimental
   */
  readonly nether?: NetherDesignerFacts;
  /**
   * What a design's End names from this target: Minecraft's End by id, its middle and outer
   * biomes, the island density functions and the distances of the outer islands. Optional: a
   * target without it offers no End of a design's own. Since 1.40.0 (ADR 0139 D17, D23).
   *
   * @experimental
   */
  readonly end?: EndDesignerFacts;
}

/**
 * The continentalness thresholds of vanilla's overworld oceans and coast
 * ({@link WorldDesignerFacts.minecraftLand}), measured on the game (B1030 S29). Since 1.40.0
 * (ADR 0139 D23).
 *
 * @experimental
 */
export interface DesignerSeaThresholds {
  /** Below this, deep ocean. */
  readonly deepOcean: number;
  /** Below this (and from `deepOcean`), ocean. */
  readonly ocean: number;
  /** Below this (and from `ocean`), coast; land above. */
  readonly coast: number;
}

/**
 * A biome a design's Nether or End offers, with its plain name
 * ({@link NetherDesignerFacts.biomes}, {@link EndDesignerFacts.outerBiomes}). Since 1.40.0
 * (ADR 0139 D23).
 *
 * @experimental
 */
export interface DesignerNamedBiome {
  /** The biome's id, namespaced. */
  readonly id: string;
  /** Its plain English name, as the World designer shows it. */
  readonly name: string;
}

/**
 * The share of a climate value's samples below each value, as `[value, share]` pairs from -1 to 1
 * by 0.05 (41 pairs), measured on the game ({@link NetherDesignerFacts.climate}). Since 1.40.0
 * (ADR 0139 D23).
 *
 * @experimental
 */
export type DesignerClimateTable = readonly (readonly [number, number])[];

/**
 * The Nether facts of the World designer ({@link WorldDesignerFacts.nether}): the B1030 spike's
 * drafted facts, every id namespaced and found in the target's vendored registries. Since 1.40.0
 * (ADR 0139 D16, D23).
 *
 * @experimental
 */
export interface NetherDesignerFacts {
  /** Minecraft's Nether noise settings, by id. */
  readonly noiseSettings: string;
  /** Minecraft's Nether dimension type, by id. */
  readonly dimensionType: string;
  /** The multi-noise parameter list of Minecraft's Nether, by id. */
  readonly biomeParameterList: string;
  /** The Nether biomes, sorted by id, with plain names. */
  readonly biomes: readonly DesignerNamedBiome[];
  /** The carvers the Nether's biomes name, sorted. */
  readonly carvers: readonly string[];
  /**
   * Vanilla's Nether climate: the share of samples below each value from -1 to 1 by 0.05, for
   * temperature and vegetation (B1030 S16). What a mix of the design's own Nether biomes is laid
   * over when the land stays Minecraft's.
   */
  readonly climate: {
    readonly temperature: DesignerClimateTable;
    readonly vegetation: DesignerClimateTable;
  };
}

/**
 * The End facts of the World designer ({@link WorldDesignerFacts.end}): the B1030 spike's
 * drafted facts, every id namespaced and found in the target's vendored registries; distances in
 * blocks from the middle. Since 1.40.0 (ADR 0139 D17, D23).
 *
 * @experimental
 */
export interface EndDesignerFacts {
  /** Minecraft's End noise settings, by id. */
  readonly noiseSettings: string;
  /** Minecraft's End dimension type, by id. */
  readonly dimensionType: string;
  /** The End's named material (surface) rule, by id. */
  readonly materialRule: string;
  /** The middle island's biome, by id. */
  readonly middleBiome: string;
  /** The outer End biomes, sorted by id, with plain names. */
  readonly outerBiomes: readonly DesignerNamedBiome[];
  /** The End's island density function, by id. */
  readonly islands: string;
  /** The End's sloped cheese density function, by id. */
  readonly slopedCheese: string;
  /** Within this distance the middle biome stays (observed, B1030 S20). */
  readonly middleRadius: number;
  /** Where the outer island term starts. */
  readonly outerFrom: number;
  /** Where the outer island term reaches its full weight. */
  readonly outerFull: number;
}

/**
 * One density function family of Minecraft's land ({@link WorldDesignerFacts.minecraftLand}):
 * the density function ids a design's router names for each input. Since 1.38.0 (ADR 0139 D11).
 *
 * @experimental
 */
export interface MinecraftLandFamily {
  readonly finalDensity: string;
  readonly preliminarySurfaceLevel: string;
  readonly chunkSurfaceLevel: string;
  readonly depth: string;
  /**
   * The climate inputs of the family: large biomes has its own `continents`, `erosion`,
   * `temperature` and `vegetation`; normal and amplified share the overworld's.
   */
  readonly continents: string;
  readonly erosion: string;
  readonly ridges: string;
  readonly temperature: string;
  readonly vegetation: string;
}

/**
 * An overworld biome the World designer's mix offers ({@link WorldDesignerFacts.biomes}). `kind`
 * comes from vanilla's biome tags (`is_ocean`, `is_river`, `is_beach`, `is_mountain`, the cave
 * biomes; `land` otherwise); `climate` from the biome's temperature (`frozen` at 0 or below,
 * `cold` below 0.3, `temperate` below 0.95, `warm` from 0.95); `dry` when the biome has no
 * precipitation. Since 1.38.0 (ADR 0139 D11).
 *
 * @experimental
 */
export interface DesignerBiome {
  readonly id: string;
  readonly kind: 'land' | 'mountain' | 'ocean' | 'river' | 'beach' | 'cave';
  readonly climate: 'frozen' | 'cold' | 'temperate' | 'warm';
  readonly dry: boolean;
}

/**
 * The ores of {@link WorldDesignerFacts.ores}, by plain name. Since 1.38.0 (ADR 0139 D11).
 *
 * @experimental
 */
export type DesignerOre =
  | 'coal'
  | 'iron'
  | 'copper'
  | 'gold'
  | 'redstone'
  | 'lapis'
  | 'diamond'
  | 'emerald';

/**
 * A part of the world generation preview that is approximate on a target
 * ({@link TerrainPreviewFacts.approximate}): `biome_layout` where the target places biomes in a
 * way the data files do not describe, `end` where the End's land and biomes are not drawn as in
 * the game. Since 1.21.0 (ADR 0119 D6, D16).
 */
export type TerrainPreviewApproximatePart = 'biome_layout' | 'end';

/** The live world generation preview's facts ({@link WorldgenFacts.terrainPreview}). Since 1.21.0. */
export interface TerrainPreviewFacts {
  /**
   * The folders under `data/minecraft/` of the client jar whose JSON files the host extracts
   * into its local cache for the preview (for example `worldgen/noise_settings`,
   * `dimension_type`, `tags/worldgen/biome`), sorted. Each holds files of one registry, in
   * subfolders too; a file's id is `minecraft:` plus its path below the folder without `.json`.
   * The files stay in the user's local cache: never bundled, exported or sent anywhere.
   */
  dataFolders: readonly string[];
  /** The parts the preview labels as approximate on this target; empty when none. */
  approximate: readonly TerrainPreviewApproximatePart[];
}

/** The height bounds of a dimension type ({@link WorldgenFacts.dimensionHeight}). Since 1.18.0. */
export interface DimensionHeightFacts {
  /** The lowest `min_y` a dimension type may have. */
  minY: number;
  /** The highest block y: `min_y + height - 1` may not be above it. */
  maxY: number;
  /** `min_y` and `height` are whole multiples of this, and `height` is at least this. */
  step: number;
}

/**
 * Biome environment attribute ids (keys of a biome's `attributes`), with their namespace.
 * Added within 0.5.0.
 */
export interface BiomeAttributeFacts {
  /**
   * The colour attributes a biome commonly sets, in display order, for example the sky, fog
   * and water fog colours. Their plain value is an RGB colour.
   */
  colours: readonly string[];
  /** The sky colour attribute; one of {@link colours}. */
  skyColour: string;
  /** The attribute holding the biome's natural mob spawns (`spawns_by_category`, `spawn_costs`). */
  naturalMobSpawns: string;
}

/**
 * Block facts of a target: the names the `msm:block` definition format accepts for the
 * vanilla block set types and wood types a block family borrows its sounds and behaviour from.
 * The names are MSM's own, identical across targets where the game allows; how each maps to a
 * game constant is the runtime's concern, not a target fact. Since 1.10.0 (ADR 0067 D2, D9).
 */
export interface BlockFacts {
  /**
   * The block set type names a `door`, `trapdoor`, `button` or `pressure_plate` block's
   * `set_type` takes, in lower case (for example `wood`, `iron` or `stone`). A set type picks
   * vanilla's open and close sounds, whether hands open it, whether arrows press buttons and
   * which entities press plates. Since 1.10.0.
   */
  setTypes: readonly string[];
  /**
   * The wood type names a `fence_gate` block's `wood_type` takes, in lower case (for example
   * `oak` or `bamboo`), the game's wood type constants. A wood type picks the gate's open and
   * close sounds. Since 1.10.0.
   */
  woodTypes: readonly string[];
  /**
   * The namespaced sound event ids a container block (`msm:container`) plays by default when it
   * opens and closes (for example `minecraft:block.barrel.open`). Optional: a target without
   * them leaves the defaults to the runtime. Since 1.12.0 (ADR 0074 D7).
   */
  containerSounds?: { open: string; close: string };
  /**
   * The namespaced vanilla recipe type ids a machine block (`msm:machine`) may take in its
   * `recipe_types` (for example `minecraft:smelting`), besides its own machine recipes.
   * Optional: a target without them skips the checks that need them. Since 1.12.0 (ADR 0075
   * D7).
   */
  machineRecipeTypes?: readonly string[];
  /**
   * The default looks and sounds of a portal block (the `portal` block type): the namespaced
   * sound event ids it plays while idle (`ambientSound`), when an entity travels through it
   * (`travelSound`) and when an entity steps in (`triggerSound`), and the namespaced particle
   * type id it shows by default (`particle`, an option-less particle type such as
   * `minecraft:portal`). Optional: a target without them leaves the defaults to the runtime and
   * skips the checks that need them. Since 1.13.0 (ADR 0077 D7).
   */
  portal?: { ambientSound: string; travelSound: string; triggerSound: string; particle: string };
  /**
   * The environment attribute a bed block's `rule` follows, by MSM rule name: `bed` and
   * `straw_bed`, each mapped to the namespaced `environment_attribute` id that decides sleeping,
   * spawn setting and exploding per dimension (for example `minecraft:gameplay/bed_rule`).
   * Optional: a target without them skips the checks that need them. Since 1.17.0 (ADR 0094 D2,
   * D12).
   */
  bedRules?: Readonly<Record<string, string>>;
  /**
   * The sixteen dye colour names in the game's order (`white` first, `black` last), the values
   * a bed's `colour` takes and the colours a sign's text may be dyed. Optional. Since 1.17.0
   * (ADR 0094 D2, D12).
   */
  dyeColours?: readonly string[];
  /**
   * The namespaced block tag ids a `stem` block uses by default: `soil`, the blocks the stem
   * grows on, and `fruitSoil`, the blocks its fruit may grow onto (vanilla's melon stem's tags).
   * Optional: a target without them leaves the defaults to the runtime. Since 1.17.0 (ADR 0094
   * D2, D12).
   */
  stemTags?: { soil: string; fruitSoil: string };
  /**
   * The namespaced vanilla block model ids the block type lowerings name as `parent` (for
   * example `minecraft:block/template_torch`), each present in the target's client jar. The
   * user's own client jar supplies them; MSM never bundles them. Optional: a target without them
   * skips the checks that need them. Since 1.17.0 (ADR 0094 D10, D12).
   */
  modelTemplates?: readonly string[];
  /**
   * The namespaced particle type id a `torch` block shows when it names none (an option-less
   * particle type such as `minecraft:flame`). Optional: a target without it leaves the default
   * to the runtime. Since 1.17.0 (ADR 0094 D2, D12).
   */
  defaultTorchParticle?: string;
  /**
   * How the game registers a liquid: `two_fluids`, a source fluid and a flowing one
   * (`<namespace>:flowing_<path>` beside `<namespace>:<path>`), or `one_fluid`, a single fluid
   * whose state says whether it is a source. Lowering writes the flowing id into a project
   * fluid's tags only with `two_fluids`; the Fluid Studio words its notes by it. Informational:
   * the runtime keeps its own seam. Optional: a target without it is treated as `one_fluid`.
   * Since 1.18.0 (ADR 0099 D4).
   */
  fluidModel?: 'two_fluids' | 'one_fluid';
  /**
   * The namespaced fluid tag ids a project fluid joins by its `behaves_like`, so entities treat
   * it as vanilla's liquid ({@link FluidTagFacts}). Optional: a target without it leaves a
   * fluid in no tag. Since 1.18.0 (ADR 0099 D1, D4).
   */
  fluidTags?: FluidTagFacts;
  /**
   * Every vanilla block sound name of the target, bare (no namespace) and sorted (for example
   * `stone`, `wood` or `amethyst_cluster`): with {@link BlockFacts.soundModel} `sound_type` the
   * game's sound type constants in lower case, with `block_sound_set` the ids of the game's
   * `block_sound_set` registry without `minecraft:`. The names differ between targets (one
   * target may call a set `amethyst` where another calls it `amethyst_block`). The block
   * validators read these, not the format's own list, to check a block's `sound_type`.
   * Optional: a target without them skips the check. Since 1.19.0 (ADR 0105 D5).
   */
  soundTypes?: readonly string[];
  /**
   * How the game gives a block its sounds: `sound_type`, a fixed object built into the block
   * (a block's own sounds are built by the runtime), or `block_sound_set`, an entry of the
   * synchronised world registry `block_sound_set` that the block names by key (a block's own
   * sounds are a data file `data/<namespace>/block_sound_set/<path>.json` written by lowering,
   * read when a world loads, so a change needs the world opened again). Optional: a target
   * without it is treated as `sound_type`. Since 1.19.0 (ADR 0105 D1, D5, as amended after the
   * spike).
   */
  soundModel?: 'sound_type' | 'block_sound_set';
  /**
   * Each vanilla sound set's own events, volume and pitch ({@link SoundSetFacts}), keyed by the
   * bare names of {@link BlockFacts.soundTypes}. Lowering fills in the events, volume and pitch a
   * block's own sounds leave out from its `sound_type`'s set, where the game cannot do it itself
   * (`soundModel` `block_sound_set`: the block's own entry is all the game reads). Optional: a
   * target without them leaves those events out (silent), and the validators warn. Since 1.19.0
   * (ADR 0105 D1, D5).
   */
  soundSetEvents?: Readonly<Record<string, SoundSetFacts>>;
  /**
   * Vanilla's own tool and item pairs on vanilla blocks ({@link VanillaPairFacts}), so the
   * validators warn when a project pair on a vanilla block replaces one. Optional: a target
   * without them skips the warning. Since 1.19.0 (ADR 0105 D4, D5).
   */
  vanillaPairs?: VanillaPairFacts;
  /**
   * The namespaced block tag ids vanilla's growing and climbing plants survive on, by plant
   * ({@link PlantSoilFacts}): the default `soil` of a `column_plant` or `dripleaf` without its
   * own, offered by the Studio. Optional: a target without them leaves the defaults to the
   * runtime. Since 1.19.0 (ADR 0103 D5).
   */
  plantSoils?: PlantSoilFacts;
  /**
   * The namespaced ids of vanilla's cauldron blocks, sorted (for example `minecraft:cauldron`
   * and `minecraft:water_cauldron`): the empty cauldron and every filled one. A fluid's cauldron
   * companion `<namespace>:<path>_cauldron` may not take one of these ids, and the Fluid Studio
   * lists them. Optional: a target without them skips the check. Since 1.20.0 (ADR 0108 D6).
   */
  cauldrons?: readonly string[];
}

/**
 * One vanilla sound set ({@link BlockFacts.soundSetEvents}): the namespaced sound event id of each
 * event the set plays, and its volume and pitch. An event the set leaves out is silent in vanilla
 * too (a cactus flower has no step sound). Since 1.19.0 (ADR 0105 D1, D5).
 */
export interface SoundSetFacts {
  /** The sound when the block breaks. */
  break?: string;
  /** The sound when an entity walks on the block. */
  step?: string;
  /** The sound when the block is placed. */
  place?: string;
  /** The sound while a player mines the block. */
  hit?: string;
  /** The sound when an entity falls onto the block. */
  fall?: string;
  /** The set's volume (vanilla's default 1). */
  volume: number;
  /** The set's pitch (vanilla's default 1). */
  pitch: number;
}

/**
 * Vanilla's pairs on vanilla blocks ({@link BlockFacts.vanillaPairs}): each a map from the
 * namespaced id of the block used on to the namespaced id of the block it turns into. Block
 * state properties are left out (the game copies or sets them). A data pack may change the
 * strip, flatten and till pairs (the `block_transformer` registry); these are the game's own.
 * Since 1.19.0 (ADR 0105 D4, D5).
 */
export interface VanillaPairFacts {
  /** An axe strips a log or wood (for example `minecraft:oak_log` to `minecraft:stripped_oak_log`). */
  strip: Readonly<Record<string, string>>;
  /** A shovel flattens a block into a path (for example `minecraft:dirt` to `minecraft:dirt_path`). */
  flatten: Readonly<Record<string, string>>;
  /** A hoe tills a block (for example `minecraft:dirt` to `minecraft:farmland`). */
  till: Readonly<Record<string, string>>;
  /**
   * Honeycomb waxes a block (for example `minecraft:copper_block` to
   * `minecraft:waxed_copper_block`); an axe takes the wax off again, the reverse pair.
   */
  wax: Readonly<Record<string, string>>;
  /**
   * A block ages into the next stage over time (for example `minecraft:copper_block` to
   * `minecraft:exposed_copper`); an axe scrapes it back one stage, the reverse pair.
   */
  age: Readonly<Record<string, string>>;
}

/**
 * The block tags of vanilla's growing and climbing plants ({@link BlockFacts.plantSoils}), each
 * a namespaced block tag id without `#` (for example `minecraft:supports_cactus`). Since 1.19.0
 * (ADR 0103 D5).
 */
export interface PlantSoilFacts {
  /** The blocks sugar cane grows on (`column_plant` `cane`). */
  cane: string;
  /** The blocks that count as water beside a sugar cane's soil, besides water itself. */
  caneWater: string;
  /** The blocks a cactus grows on (`column_plant` `cactus`). */
  cactus: string;
  /** The blocks that hold a cactus flower although they would not otherwise (a support override). */
  cactusFlower: string;
  /** The blocks bamboo and its shoot grow on (`column_plant` `bamboo`). */
  bamboo: string;
  /** The blocks a big dripleaf grows on (`dripleaf` `big`). */
  bigDripleaf: string;
  /** The blocks a small dripleaf grows on (`dripleaf` `small`). */
  smallDripleaf: string;
  /** The blocks kelp may not stand on (a kelp-like `growing_plant`). */
  notKelp: string;
  /**
   * The tag naming vanilla's cave vine blocks (other tags include it: climbing, and the plants
   * bees help grow). Not a soil: a cave-vine-like plant may join it.
   */
  caveVines: string;
}

/**
 * The fluid tags of a target ({@link BlockFacts.fluidTags}), per `behaves_like` value; `none`
 * joins no tag. Since 1.18.0 (ADR 0099 D4).
 */
export interface FluidTagFacts {
  /**
   * The tags of a water-like fluid (for example `minecraft:water`, and the tag the swimming pose
   * follows where the game has one), each a vanilla fluid tag.
   */
  water: readonly string[];
  /** The tags of a lava-like fluid (for example `minecraft:lava`). */
  lava: readonly string[];
}

/**
 * How one MSM command argument type reads in the game's command tree: the Brigadier parser id
 * and the parser's properties, as the vendored command tree writes an argument node. Since
 * 1.17.0 (ADR 0096 D1, D6).
 */
export interface CommandArgumentFacts {
  /** The namespaced parser id (for example `brigadier:integer` or `minecraft:entity`). */
  parser: string;
  /**
   * The parser's fixed properties (for example `{ type: 'word' }` for a one-word string, or
   * `{ amount: 'single', type: 'players' }` for one player). Absent when the parser takes none.
   * Range limits (`min`, `max`) are the command's own and never appear here.
   */
  properties?: Readonly<Record<string, string>>;
  /**
   * True when the argument names an id of a registry the game does not send to players (a
   * structure, an advancement, a recipe): the parser takes any id (a key type) and the game
   * checks it only when the command runs, so a typing player gets no completions from the
   * registry. A registry-checked parser over such a registry would disconnect every player.
   * Absent means false. Since 1.20.0 (ADR 0111 D2, as amended after the spike).
   */
  keyOnly?: boolean;
}

/**
 * Command facts of a target: the vanilla command names a project command may not take, and how
 * MSM's argument types map to the game's parsers. Since 1.17.0 (ADR 0096 D6).
 */
export interface CommandFacts {
  /**
   * Every literal at the root of the game's command tree, sorted (for example `give`, `tp`,
   * `xp`), including the aliases that are their own literals. A project command's `name` or
   * alias must not be one of them.
   */
  vanillaNames: readonly string[];
  /**
   * MSM's argument type names, each mapped to the game's parser and properties: the twelve of
   * 1.17.0 (`integer`, `number`, `word`, `text`, `boolean`, `player`, `players`, `entity`,
   * `position`, `block_position`, `item`, `block`), then (since 1.20.0, ADR 0111 D2) the 32 the
   * game takes on every built-in target and sends to players' command trees: `dimension`,
   * `time`, `team_colour`, `hex_colour`, `rotation`, `angle`, `uuid`, `objective`,
   * `score_holder`, `score_holders`, `item_predicate`, `block_predicate`, `effect`,
   * `enchantment`, `biome`, `biome_or_tag`, `structure`, `structure_or_tag`, `entity_type`,
   * `particle`, `game_mode`, `text_component`, `int_range`, `identifier`, `team`, `slot`, `nbt`,
   * `message`, `dialog`, `loot_table`, `advancement` and `recipe`. The record's order is that
   * order. `text` and `message` take the rest of the line, so only the last argument may have
   * them.
   */
  argumentTypes: Readonly<Record<string, CommandArgumentFacts>>;
  /**
   * The exact command forms the game kits' lowering writes (ADR 0113 D8), each a template of
   * literal words and placeholders: `<name>` is required, `[name]` is optional and written only
   * together with every optional placeholder before it. The lowering replaces each placeholder
   * with ready command text (a name, a number, a position, a text component, a whole command
   * after `run`) and never adds words of its own, so a form that changes between versions
   * changes here only. Optional: a target without them cannot lower the game kits, and an
   * external plugin reading them must handle their absence. Since 1.22.0.
   */
  forms?: Readonly<Record<CommandFormName, string>>;
  /**
   * Pieces of command text the game types put into a placeholder of a form (ADR 0132, measured
   * by B720): an inline item modifier, a trader's offer. Templates as in {@link forms}; each
   * filled fragment is ready text for one placeholder (`trade_offer`, joined by commas, fills
   * `summon_trader`'s `<offers>`; `lodestone_tracker_modifier` fills `item_modify_entity`'s
   * `<item_modifier>`). Optional, as {@link forms}. Since 1.27.0.
   */
  fragments?: Readonly<Record<CommandFragmentName, string>>;
}

/**
 * The names of the command fragments in {@link CommandFacts.fragments}: `trade_offer` (one
 * offer of a trader, one item bought), `trade_offer_two` (two items bought) and
 * `lodestone_tracker_modifier` (an inline `set_components` item modifier that points a compass
 * at a position in a dimension). Since 1.27.0.
 *
 * Since 1.33.0 also the command block's pieces, as the B740 spike read them back and placed them
 * on a dedicated server of both built-in targets (K29): `command_block_entity` (the block entity
 * SNBT of an impulse, chain or repeating command block: `id` is `minecraft:command_block` for all
 * three, `<command_string>` the command as a quoted SNBT string without a leading `/`, `<auto>`
 * `1b` for always active or `0b` for needs redstone; it fills a structure's block entity or
 * `setblock`'s block text), `command_block_item` (the item text `/give` takes for a filled
 * command block: `<block>` is `minecraft:command_block`, `minecraft:chain_command_block` or
 * `minecraft:repeating_command_block`, `<block_entity>` a filled `command_block_entity`) and
 * `command_block_item_conditional` (the same with the block state `conditional` set to `true`;
 * the facing comes from how the player places it). Only an operator in creative can place
 * such an item.
 *
 * Since 1.34.0 also batch 3's items, as the B880 spike gave them on a dedicated server of both
 * built-in targets (`docs/reference/spikes/b880/README.md`, K35 and K45): `flag_banner` (a team's
 * flag worn on the carrier's head: `<colour>` is a dye colour such as `red`; the vanishing curse
 * leaves no banner on the ground at the carrier's death), `menu_item` (the game menu kept in a
 * hotbar slot: a carrot on a stick drawn as a compass, so its use is counted by the
 * `minecraft.used:minecraft.carrot_on_a_stick` statistic, GL36; `<text>` is a text component and
 * `<key>` the `custom_data` key that marks it) and `menu_item_predicate` (the item predicate that
 * finds that item by its key, for `execute if items` and `unless items`).
 */
export type CommandFragmentName =
  | 'trade_offer'
  | 'trade_offer_two'
  | 'lodestone_tracker_modifier'
  | 'command_block_entity'
  | 'command_block_item'
  | 'command_block_item_conditional'
  | 'flag_banner'
  | 'menu_item'
  | 'menu_item_predicate';

/**
 * The names of the command forms in {@link CommandFacts.forms} (ADR 0113 D8): the `team`,
 * `scoreboard`, `bossbar`, `title` (action bar), `worldborder`, `place`, `forceload`, `loot` and
 * `random` lines the game kits write. Since 1.22.0.
 *
 * Since 1.26.0 also the forms Rules writes for games (`if_entity`, `if_score_run`,
 * `set_world_spawn`, `spawn_point`, `set_fire`; ADR 0115) and every other line the game kits
 * write: `function`, `tag`, `kill`, `execute` (`in`, `as`, `as ... at ... if predicate`,
 * `unless data storage`, `unless score`, `if score ... if score`, `in ... if block`, `store
 * result score`, each ending `run <command>`), `data modify storage`, `scoreboard players
 * remove`, `setblock`, `summon`, `tp`, `gamemode`, `defaultgamemode`, `difficulty`, `gamerule`,
 * `give`, `item replace entity`, `effect give`, `tellraw` and `dialog show`. A target that lists
 * forms lists every name.
 *
 * Since 1.27.0 also the lines the community game types write (ADR 0132), each run on a dedicated
 * server of both built-in targets by the B720 spike: `attribute` (base set, modifier add and
 * remove, get), `trigger` (bare, add, set), `time query gametime`, `execute store result storage
 * ... int <scale> run`, `function ... with storage`, `data modify storage ... set from entity` and
 * `from block`, `data get entity` and `storage`, `loot replace block`, `execute on attacker`,
 * `at`, `as ... at`, `if entity ... run`, `if items entity`, `if block ... if block`, `unless
 * block`, the four score comparisons (`if`/`unless score ... <comparison> ...`, alone or after
 * `as`), `execute store result score ... if entity`, `scoreboard players operation` and
 * `reset`, `item modify entity`, `clear`, `effect clear`, `fill`, `team empty`, `advancement
 * revoke ... only`, the item drop `summon minecraft:item` and the still trader `summon
 * minecraft:villager` with its offers.
 *
 * Since 1.33.0 also the lines batch 2's game types and stories write (ADR 0132), each run on a
 * dedicated server of both built-in targets by the B740 spike (`docs/reference/spikes/b740/`,
 * K22 to K32): `data_merge_block` (`data merge block`, a chest's `Items` and `LootTable`, K27),
 * `if_loaded_run` (`execute if loaded`), `schedule_function` (`schedule function ... <ticks>t`),
 * `advancement_grant_only` (with an optional criterion) and `advancement_revoke_from` (a story's
 * Start again, K30), `worldborder_damage_amount`, `worldborder_damage_buffer` and
 * `worldborder_warning_time` (seconds with the `s` suffix, as `worldborder_set_over_seconds`: a
 * bare number is ticks, K32; the warning time takes the same `minecraft:time` argument, but the
 * spike ran it only in ticks (verify at implementation)), `on_target_run` (an interaction's user,
 * K22), `fill_outline` (a barrier box, K25), `title_title` and `title_subtitle` (K24),
 * `summon_with_data` (`summon` with entity data: block displays, interactions, markers, falling
 * blocks), `as_unless_entity_run` (a builder outside a plot moved back, K25) and
 * `as_at_positioned_if_block_align_run` (TNT run's corner check, K23: `<x> <y> <z>` are the
 * offset from the runner, such as `~-0.3 ~-0.01 ~-0.3`).
 *
 * Since 1.34.0 also the lines batch 3's game types and the main lobby write (ADR 0132's
 * amendment for batch 3), each run on a dedicated server of both built-in targets by the B880
 * spike (`docs/reference/spikes/b880/`, K35 to K48) and passed by the offline function checker:
 * `fill_replace` (`fill ... replace <block_predicate>`; with `store_result_score_run` it counts
 * the blocks changed, such as a mine's mined share by `minecraft:cave_air replace
 * minecraft:air`, K39), `clear_all` (`clear` without a count: takes every matching item, and
 * with `store_result_score_run` gives how many were taken, K40's selling),
 * `effect_give_infinite` (an effect until death or `effect clear`, K35's carrier glow),
 * `return_run` and `return_value` (a held game's guard and early exits, K44), `forceload_add_chunk`
 * and `forceload_remove_chunk` (the one chunk at a column, loaded and released in the tick an
 * island is placed, K43; `forceload_add` covers at most 256 chunks), `as_unless_items_run` (the
 * menu item given back to whoever lacks it in `<item_slot>`, K45) and `storage_remove` (`data
 * remove storage`, the moving hill and the vote, K36 and K45). `place_template` with and without
 * its rotation, mirror, integrity and seed (an island, a mine's ore with its own seed, K39 and K43),
 * `store_result_storage_run` and `score_number_format` with a `fixed` format (a rank under the
 * name, K41) are the earlier forms; `place feature` is left out (ore veins are not offered,
 * GL29).
 */
export type CommandFormName =
  | 'team_add'
  | 'team_colour'
  | 'team_friendly_fire'
  | 'team_see_invisible_friends'
  | 'team_name_tags'
  | 'team_collision'
  | 'team_death_messages'
  | 'team_prefix'
  | 'team_suffix'
  | 'team_display_name'
  | 'team_join'
  | 'team_leave'
  | 'objective_add'
  | 'objective_display'
  | 'objective_render_type'
  | 'objective_number_format'
  | 'objective_display_name'
  | 'objective_auto_update'
  | 'score_set'
  | 'score_add'
  | 'score_get'
  | 'score_enable'
  | 'score_display_name'
  | 'score_number_format'
  | 'bossbar_add'
  | 'bossbar_max'
  | 'bossbar_value'
  | 'bossbar_colour'
  | 'bossbar_style'
  | 'bossbar_players'
  | 'bossbar_visible'
  | 'bossbar_name'
  | 'bossbar_remove'
  | 'bossbar_store_value'
  | 'actionbar'
  | 'worldborder_set'
  | 'worldborder_set_over_seconds'
  | 'worldborder_center'
  | 'worldborder_warning_distance'
  | 'place_template'
  | 'place_structure'
  | 'forceload_add'
  | 'forceload_remove'
  | 'forceload_query'
  | 'loot_spawn'
  | 'loot_give'
  | 'loot_insert'
  | 'random_value'
  | 'random_roll'
  | 'if_entity'
  | 'if_score_run'
  | 'set_world_spawn'
  | 'spawn_point'
  | 'set_fire'
  | 'run_function'
  | 'tag_add'
  | 'tag_remove'
  | 'kill'
  | 'in_run'
  | 'as_run'
  | 'as_at_if_predicate_run'
  | 'unless_storage_run'
  | 'storage_set_value'
  | 'unless_score_run'
  | 'if_score_if_score_run'
  | 'in_if_block_run'
  | 'store_result_score_run'
  | 'score_remove'
  | 'setblock'
  | 'summon'
  | 'teleport'
  | 'game_mode'
  | 'default_game_mode'
  | 'difficulty'
  | 'game_rule'
  | 'give'
  | 'item_replace_entity'
  | 'effect_give'
  | 'tellraw'
  | 'dialog_show'
  | 'attribute_base_set'
  | 'attribute_modifier_add'
  | 'attribute_modifier_remove'
  | 'attribute_get'
  | 'trigger'
  | 'trigger_add'
  | 'trigger_set'
  | 'time_query_gametime'
  | 'store_result_storage_run'
  | 'function_with_storage'
  | 'storage_set_from_entity'
  | 'storage_set_from_block'
  | 'data_get_entity'
  | 'data_get_storage'
  | 'loot_replace_block'
  | 'on_attacker_run'
  | 'at_run'
  | 'as_at_run'
  | 'if_entity_run'
  | 'if_items_run'
  | 'if_block_if_block_run'
  | 'unless_block_run'
  | 'if_score_compare_run'
  | 'unless_score_compare_run'
  | 'as_if_score_compare_run'
  | 'as_unless_score_compare_run'
  | 'store_result_score_if_entity'
  | 'score_operation'
  | 'score_reset'
  | 'item_modify_entity'
  | 'clear'
  | 'effect_clear'
  | 'fill'
  | 'team_empty'
  | 'advancement_revoke_only'
  | 'summon_item'
  | 'summon_trader'
  | 'data_merge_block'
  | 'if_loaded_run'
  | 'schedule_function'
  | 'advancement_grant_only'
  | 'advancement_revoke_from'
  | 'worldborder_damage_amount'
  | 'worldborder_damage_buffer'
  | 'worldborder_warning_time'
  | 'on_target_run'
  | 'fill_outline'
  | 'title_title'
  | 'title_subtitle'
  | 'summon_with_data'
  | 'as_unless_entity_run'
  | 'as_at_positioned_if_block_align_run'
  | 'fill_replace'
  | 'clear_all'
  | 'effect_give_infinite'
  | 'return_run'
  | 'return_value'
  | 'forceload_add_chunk'
  | 'forceload_remove_chunk'
  | 'as_unless_items_run'
  | 'storage_remove'
  | FunctionRouteCommandFormName;

/**
 * The command forms the Rules' function route writes (ADR 0144 D2 and D12; plan brief B1098),
 * part of {@link CommandFormName} since 1.43.0: the steps and conditions of a rule on a games
 * trigger made of commands only, which no earlier form carried. `damage` (one entity hurt by a
 * number of half hearts; `<entity>` is a single entity, so several are hurt through `as_run`
 * with `@s`), `xp_add_points` and `xp_add_levels` (a negative amount takes away),
 * `weather` and `weather_for` (`<weather>` is `clear`, `rain` or `thunder`; the timed form writes
 * seconds with `s`), `playsound` (`<source>` a sound category such as `master`; volume and pitch
 * optional), `particle` (`<dx> <dy> <dz>` the spread, then speed and count), `ride_mount` and
 * `ride_dismount` (`<entity>` and `<vehicle>` single entities), `setblock_destroy` (a block
 * removed with its drops, `<block>` usually `minecraft:air`), `if_block_run` (a block check in
 * the running dimension; `in_if_block_run` names one), and `if_predicate_run` and
 * `unless_predicate_run` (a predicate checked without an entity, such as an inline
 * `minecraft:random_chance`, `minecraft:weather_check` or `minecraft:time_check`, which
 * `as_at_if_predicate_run` cannot do when no entity runs the function, and with `unless` for a
 * condition's "not"). Each is filled on both built-in targets and tied to each target's
 * vendored command tree and the offline function checker. Since 1.43.0.
 *
 * @experimental
 */
export type FunctionRouteCommandFormName =
  | 'damage'
  | 'xp_add_points'
  | 'xp_add_levels'
  | 'weather'
  | 'weather_for'
  | 'playsound'
  | 'particle'
  | 'ride_mount'
  | 'ride_dismount'
  | 'setblock_destroy'
  | 'if_block_run'
  | 'if_predicate_run'
  | 'unless_predicate_run';

/**
 * The phases of one game tick, in the order the game runs them (ADR 0138; the B900 spike's R1,
 * measured with phase markers on both built-in targets): `player_actions` (a player using a
 * block or stepping on it, at the start of the tick), `server_functions_tick` (`#minecraft:tick`),
 * then per dimension `world_time`, `scheduled_block_ticks` (every redstone delay, buttons and
 * plates rechecking, command blocks), `fluid_ticks`, `random_ticks_and_chunks`, `spawners`,
 * `block_events` (a piston starts moving, a note block plays), `entities` (items, mobs, the TNT
 * fuse), `block_entities` (a moving piston finishes, hoppers move items), and `network`. Since
 * 1.35.0.
 *
 * @experimental
 */
export type RedstonePhaseName =
  | 'player_actions'
  | 'server_functions_tick'
  | 'world_time'
  | 'scheduled_block_ticks'
  | 'fluid_ticks'
  | 'random_ticks_and_chunks'
  | 'spawners'
  | 'block_events'
  | 'entities'
  | 'block_entities'
  | 'network';

/**
 * The update order a signal engine follows inside one tick (ADR 0138 D4): `tick_state`, one
 * fixed order of its own, compared with the game tick by tick (the state of every block at the
 * end of each tick), never change by change. The B900 spike (R3, R22) found the game's order of
 * changes inside a tick differs by place and turn while the tick-level trace of every redstone
 * build it ran did not. Since 1.35.0.
 *
 * @experimental
 */
export type RedstoneUpdateOrderName = 'tick_state';

/**
 * The redstone part families of {@link RedstoneFacts.parts} (34, the B900 spike's R20). Since
 * 1.35.0.
 *
 * @experimental
 */
export type RedstonePartFamily =
  | 'dust'
  | 'torch'
  | 'repeater'
  | 'comparator'
  | 'observer'
  | 'piston'
  | 'lever'
  | 'button'
  | 'plate'
  | 'lamp'
  | 'copper_bulb'
  | 'door'
  | 'trapdoor'
  | 'fence_gate'
  | 'note_block'
  | 'hopper'
  | 'dropper'
  | 'dispenser'
  | 'daylight_detector'
  | 'target'
  | 'trapped_chest'
  | 'tripwire'
  | 'lightning_rod'
  | 'redstone_block'
  | 'tnt'
  | 'rail'
  | 'sculk_sensor'
  | 'crafter'
  | 'bell'
  | 'command_block'
  | 'sticky'
  | 'jukebox'
  | 'shelf'
  | 'copper_golem_statue';

/**
 * One family of redstone parts: its blocks and the block state properties they have, from the
 * game's data reports (`blocks.json`), each tied to the target's vendored block list. Since
 * 1.35.0.
 *
 * @experimental
 */
export interface RedstonePartFacts {
  /** The family's block ids without `minecraft:`, sorted. */
  blocks: readonly string[];
  /**
   * Every block state property the family's blocks have, by name, with its values in the game's
   * order (all strings, as block states write them). A property belongs to at least one block of
   * the family, not necessarily to all (a piston head's `short`).
   */
  properties: Readonly<Record<string, readonly string[]>>;
}

/**
 * Delays and durations of redstone parts in game ticks (20 a second; 2 is one "redstone tick"),
 * each measured by the B900 spike (R4 to R19). A player's action happens at the start of tick N,
 * so a part that schedules itself `d` ticks later changes in tick N + d - 1 as a trace counts it;
 * a change scheduled from inside the scheduled ticks shows `d` ticks later. Since 1.35.0.
 *
 * @experimental
 */
export interface RedstoneTimingFacts {
  /** The timing rule above in words, as the spike wrote it. */
  note: string;
  /** Dust changes in the same tick as its source: 0. */
  dust: number;
  /** A lamp goes out this many ticks after its signal goes. */
  lampOff: number;
  /** A lamp lights this many ticks after its signal comes: 0, at once. */
  lampOn: number;
  /** A torch turns off and on this many ticks after the block it stands on changes. */
  torch: number;
  /** A repeater's delay in ticks by its `delay` setting, 1 to 4 (on and off alike). */
  repeater: Readonly<Record<1 | 2 | 3 | 4, number>>;
  /** A comparator's delay. */
  comparator: number;
  /** An observer pulses this many ticks after the change it sees. */
  observerDelay: number;
  /** An observer's pulse lasts this many ticks. */
  observerPulse: number;
  /** A piston takes this many ticks to finish moving, out or back. */
  pistonMove: number;
  /** The tick phase a piston starts moving in. */
  pistonStartsInPhase: RedstonePhaseName;
  /** The tick phase a moving piston finishes in. */
  pistonFinishesInPhase: RedstonePhaseName;
  /** A dropper or dispenser fires this many ticks after a rising edge. */
  dropperDispenser: number;
  /** A crafter crafts this many ticks after a rising edge. */
  crafter: number;
  /** A command block runs this many ticks after it is powered (inside the scheduled ticks). */
  commandBlock: number;
  /** Doors, trapdoors and fence gates open and shut in the same tick as their signal: 0. */
  doorsTrapdoorsGates: number;
  /** A note block plays in the same tick as its rising edge: 0. */
  noteBlock: number;
  /** A stone button stays pressed this long. */
  buttonStone: number;
  /** A wooden button (oak, bamboo and the rest) stays pressed this long. */
  buttonWood: number;
  /** A polished blackstone button stays pressed this long. */
  buttonPolishedBlackstone: number;
  /** Stone and wooden plates recheck this often and rise at the first check after the last thing leaves. */
  plateStoneWood: number;
  /** Weighted plates recheck this often. */
  plateWeighted: number;
  /** Tripwire string rechecks this often. */
  tripwire: number;
  /** A target block hit by an arrow gives its signal this long. */
  targetArrow: number;
  /** A lightning rod struck gives 15 this long. */
  lightningRod: number;
  /** A detector rail with a minecart on it powers this long. */
  detectorRail: number;
  /** A trapped chest held open rechecks this often. */
  trappedChestRecheck: number;
  /** A sculk sensor stays active this long. */
  sculkSensorActive: number;
  /** A sculk sensor cools down this long after being active. */
  sculkSensorCooldown: number;
  /** A hopper moves one item every this many ticks. */
  hopperPerItem: number;
  /** A daylight detector updates only when the game time is a multiple of this. */
  daylightDetectorEvery: number;
}

/**
 * The priorities the game scheduled redstone ticks with (lower runs first among ticks due in the
 * same game tick, then the order they were scheduled; the B900 spike's R1). Which repeater or
 * comparator gets which value was not worked out (verify at implementation). Since 1.35.0.
 *
 * @experimental
 */
export interface RedstonePriorityFacts {
  /** The values seen for repeaters. */
  repeater: readonly number[];
  /** The values seen for comparators. */
  comparator: readonly number[];
  /** A torch's. */
  torch: number;
  /** An observer's. */
  observer: number;
  /** A lamp's. */
  lamp: number;
  /** The rule in words (since 1.42.0 the B1076 spike's R34, as {@link rules} gives it). */
  note: string;
  /**
   * Which diode is scheduled with which priority, as the B1076 spike's R34 (`priority_race`)
   * measured it, in order: the first rule whose `part` and `when` match gives the priority. A
   * repeater facing a repeater or comparator -3, a repeater turning on -1, a comparator facing a
   * diode -1, otherwise 0; ticks of equal priority run in the order they were scheduled. The -2 a
   * repeater was seen with in B900 is not assigned (verify at implementation). Since 1.42.0.
   *
   * @experimental
   */
  rules?: readonly RedstonePriorityRule[];
}

/**
 * When a {@link RedstonePriorityRule} applies: `facing_diode` (the part's output points into a
 * repeater or comparator), `turning_on` (the scheduled change turns the part on) or `otherwise`
 * (always). Since 1.42.0.
 *
 * @experimental
 */
export type RedstonePriorityCondition = 'facing_diode' | 'turning_on' | 'otherwise';

/**
 * One rule of {@link RedstonePriorityFacts.rules}. Since 1.42.0.
 *
 * @experimental
 */
export interface RedstonePriorityRule {
  /** The part family the rule is for (`repeater` or `comparator`); absent for every part. */
  part?: 'repeater' | 'comparator';
  /** When it applies. */
  when: RedstonePriorityCondition;
  /** The priority the tick is scheduled with. */
  priority: number;
}

/**
 * A torch clocking itself burns out (the B900 spike's R4; the window and the recovery measured
 * by the B1076 spike's R33, `burnout_window` and `burnout_recovery`). Since 1.35.0.
 *
 * @experimental
 */
export interface RedstoneTorchBurnoutFacts {
  /** The torch turned off this many times before it stayed off. */
  offsBeforeBurnout: number;
  /** Those changes happened within this many ticks (B900's clock). */
  observedWithinTicks: number;
  /**
   * A burnt-out torch lights again by itself this many ticks after the off that burnt it out, if
   * its block is unpowered (R33: 160).
   */
  relightCheckAfter: number;
  /** How it recovers, in words. */
  recovery: string;
  /**
   * The window the offs are counted over: a torch burns out on an off with
   * `offsBeforeBurnout - 1` offs before it within this many ticks (R33: 8 offs over 56 ticks burn
   * it out, over 63 do not; 60 fits both, verify at implementation for a clock in between). Since
   * 1.42.0.
   *
   * @experimental
   */
  windowTicks?: number;
  /**
   * Whether a burnt-out torch lights again by itself after `relightCheckAfter` ticks, with no
   * neighbour change needed and none lighting it earlier (R33: yes). Since 1.42.0.
   *
   * @experimental
   */
  relightsBySelf?: boolean;
}

/**
 * Redstone dust (the B900 spike's R2). The words in the lists name kinds of block: `conductors`
 * (full, solid, not glass-like blocks), `glass`, `glowstone`, `leaves`, `hopper`, `slab_top`,
 * `slab_bottom` and `stairs_top`. Since 1.35.0.
 *
 * @experimental
 */
export interface RedstoneDustFacts {
  /** Strength lost a block: 1. */
  loss: number;
  /** The strongest signal: 15. */
  max: number;
  /** What dust powers: `block_under` and `block_pointed_into`. */
  powers: readonly ('block_under' | 'block_pointed_into')[];
  /** How strongly it powers them: `weak` (a powered block does not pass it on to more dust). */
  power: 'weak' | 'strong';
  /** Whether a dot (dust with no connections) set by a build powers the blocks beside it: no. */
  dotPowersSides: boolean;
  /** Whether a cross (a dot used by a player) powers all four sides: yes. */
  crossPowersAllSides: boolean;
  /** Whether a whole line changes in the same tick as its source: yes. */
  sameTick: boolean;
  /** What cuts dust going up a step, in words. */
  stepUpCutBy: string;
  /** Blocks over the lower dust that do not cut a step up. */
  stepUpNotCutBy: readonly string[];
  /** What dust can stand on. */
  standsOn: readonly string[];
  /** What dust cannot stand on. */
  notOn: readonly string[];
  /** Where a signal can go down a step from, in words. */
  stepDownCarriesOnlyFrom: string;
}

/**
 * Which parts strongly power a block, as measured by the B900 spike, in words (a strongly
 * powered block powers dust beside it; a weakly powered one does not). Comparators, observers,
 * buttons, plates and tripwire hooks were not measured (verify at implementation). Since 1.35.0.
 *
 * @experimental
 */
export interface RedstoneStrongPowerFacts {
  /** One line a part: `torch: the block above it` and so on. */
  measured: readonly string[];
}

/**
 * Buttons hit by arrows (the B900 spike's R11). Since 1.35.0.
 *
 * @experimental
 */
export interface RedstoneButtonFacts {
  /** Whether an arrow holds a wooden button down until it is gone: yes. */
  arrowHoldsWooden: boolean;
  /**
   * A held button releases this many ticks after the arrow is gone.
   *
   * @deprecated Since 1.48.0 (ADR 0138 Part 2's finding F2): no engine reads it. The B1076
   * spike's R37 measured the release by the button's own recheck,
   * {@link RedstoneThingFacts.buttonArrowRecheckTicks}, which is what an engine follows; this
   * member stays until 2.0 with the value B900 wrote.
   */
  releaseAfterArrowGone: number;
}

/**
 * Pistons (the B900 spike's R8). The lists name the blocks tried, without `minecraft:`; a block
 * in none of them was not tried. Since 1.35.0.
 *
 * @experimental
 */
export interface RedstonePistonFacts {
  /** The most blocks a piston pushes: 12 (13 will not move). */
  pushLimit: number;
  /** A sticky piston on a pulse shorter than this many ticks leaves its block behind. */
  stickyDropsBlockOnPulseShorterThan: number;
  /** Blocks a piston moves. */
  moves: readonly string[];
  /** Blocks that break when pushed. */
  breaks: readonly string[];
  /** Blocks a piston will not move. */
  willNotMove: readonly string[];
  /**
   * How slime and honey blocks pull their neighbours, in words, by block (`slime_block`,
   * `honey_block`) and `immovableNeighbours`. Measured, but left to a later brief (B913).
   *
   * @deprecated use `sticking`.
   */
  sticky: Readonly<Record<string, string>>;
  /**
   * Slime and honey sticking as structured facts (ADR 0138 D8, D16), from the B900 spike's R8
   * (`piston_sticking`, `piston_sticking_air`). Since 1.41.0.
   *
   * @experimental
   */
  sticking?: RedstoneStickingFacts;
  /**
   * What a piston does to every block of the target's registry, measured (ADR 0138 D9; the B1076
   * spike's R30): the exceptions to "moves, is pulled and sticks". `moves`, `breaks` and
   * `willNotMove` above stay the blocks B900 tried and agree with it. Since 1.42.0.
   *
   * @experimental
   */
  sweep?: RedstonePushSweepFacts;
}

/**
 * What a piston does to a block it pushes: `moves`, `breaks` (the piston extends without it) or
 * `stays` (the piston does not extend). Since 1.42.0.
 *
 * @experimental
 */
export type RedstonePushOutcome = 'moves' | 'breaks' | 'stays';

/**
 * What a pull does to a block (a sticky piston retracting, or a slime block a piston pushes
 * dragging the block beside it): `moves`, `stays`, or `pops` (it stays because it lost its
 * support and popped off, counted as `stays` in the sweep's counts). Since 1.42.0.
 *
 * @experimental
 */
export type RedstonePullOutcome = 'moves' | 'stays' | 'pops';

/**
 * One project block type's outcomes in the sweep (R30's project part, measured through the
 * runtime with a content jar). Since 1.42.0.
 *
 * @experimental
 */
export interface RedstoneProjectPushFacts {
  /** A piston pushing it. */
  push: RedstonePushOutcome;
  /** An extended sticky piston holding it, retracting. */
  pull: RedstonePullOutcome;
  /** A slime block a piston pushes, with this block beside it. */
  slimePull: RedstonePullOutcome;
}

/**
 * The blocks of a sweep that popped off instead of being pulled, counted as `stays` (R30), each
 * list sorted. Since 1.42.0.
 *
 * @experimental
 */
export interface RedstoneSweepPops {
  /** Popped when an extended sticky piston holding them retracted. */
  pull: readonly string[];
  /** Popped when a slime block beside them was pushed. */
  slimePull: readonly string[];
}

/**
 * The registry sweep of the B1076 spike (R30; ADR 0138 D9): every block of the target's vendored
 * registry in its default state, pushed by a piston, pulled by an extended sticky piston and
 * dragged by a slime block a piston pushes. A block in none of the lists moves, is pulled and
 * sticks. Ids without `minecraft:`, each list sorted. A block in another state (an extended
 * piston) can behave otherwise (R29). Since 1.42.0.
 *
 * @experimental
 */
export interface RedstonePushSweepFacts {
  /** The blocks of the registry the sweep went through (its whole block registry). */
  tried: number;
  /** The blocks it could not place where it tried (the air blocks, and soul fire on grass). */
  notTried: readonly string[];
  /** Blocks that break when pushed (and are neither pulled nor dragged). */
  breaks: readonly string[];
  /** Blocks a piston will not move (they stop a push). */
  stays: readonly string[];
  /** Blocks a piston pushes but a sticky piston does not pull: the glazed terracottas. */
  notPulled: readonly string[];
  /** Blocks a slime block does not drag: the glazed terracottas and `honey_block`. */
  notSticky: readonly string[];
  /** The blocks of `breaks` and `stays` that popped off instead. */
  pops: RedstoneSweepPops;
  /**
   * The project blocks by the runtime's block type (`block`, `slab`, `torch`, ... and `container`
   * and `machine`); a type with a second block of its own also has that block, by the type and
   * the block's word (`torch_wall`, `sign_wall`, `hanging_sign_wall`, `stem_attached`,
   * `dripleaf_stem`, `growing_plant_plant`, `flower_pot_poppy`). Each matches its vanilla
   * counterpart.
   */
  project: Readonly<Record<string, RedstoneProjectPushFacts>>;
}

/**
 * How sticky blocks move their neighbours with them (ADR 0138 D8; the B900 spike's R8): a sticky
 * block moved by a piston moves every touching block that will move, but a block it does not stick
 * to; a moved sticky block moves its own neighbours the same way, and the whole structure counts
 * toward `RedstonePistonFacts.pushLimit`. Block ids are without `minecraft:`. Since 1.41.0.
 *
 * @experimental
 */
export interface RedstoneStickingFacts {
  /** The sticky blocks, sorted: `honey_block` and `slime_block`. */
  blocks: readonly string[];
  /**
   * The pairs of sticky blocks that do not stick to each other, each pair sorted:
   * `['honey_block', 'slime_block']` (slime pulls every touching movable block but honey, honey
   * every one but slime).
   */
  notTogether: readonly (readonly [string, string])[];
  /**
   * Whether a block that will not move, touching a moved sticky block's side, stops the push:
   * no (it is neither pulled nor stops the push; it is left behind).
   */
  immovableNeighbourStopsPush: boolean;
  /**
   * Whether a sticky block resting on the ground pulls the ground block under it too: yes (slime
   * and honey on grass pulled the ground, which stopped the push in `piston_sticking`).
   */
  pullsGroundBelow: boolean;
  /**
   * Whether a block that will not move in front of any moved block stops the push: yes (the
   * B1076 spike's R28, `limit_in_the_way`). Since 1.42.0.
   *
   * @experimental
   */
  immovableInTheWayStopsPush?: boolean;
  /**
   * Whether every block of the structure counts toward the push limit, pushing and pulling: yes
   * (R28: 12 move, 13 do not, over the whole structure). Since 1.42.0.
   *
   * @experimental
   */
  structureCountsTowardLimit?: boolean;
  /**
   * Whether a block that breaks in the way counts toward the limit: no (R28: a cobweb after 12
   * counted blocks breaks). Since 1.42.0.
   *
   * @experimental
   */
  breakingBlocksCount?: boolean;
  /**
   * Whether a push blocked by a block that is moving there is tried again later: no (R29: the
   * piston stays powered and unextended and nothing wakes it). Since 1.42.0.
   *
   * @experimental
   */
  blockedByMovingBlockRetries?: boolean;
  /**
   * Whether a pull drags a retracted piston that sticks to the structure, with what sticks to it:
   * yes (R29, `structures_meet`). Since 1.42.0.
   *
   * @experimental
   */
  pullDragsRetractedPistons?: boolean;
}

/**
 * What wakes a quasi-connected part to act on its power: `neighbour_update`, a block next to it
 * changing (B900's `piston_qc` and `order_bud`). Since 1.41.0.
 *
 * @experimental
 */
export type RedstoneQuasiConnectivityWake = 'neighbour_update';

/**
 * A change near a quasi-connected part, as the B1076 spike's R25 (`qc_wakes`) tried them:
 * `block_placed_or_broken_beside` (beside the part), `block_placed_or_broken_above` (in the
 * space above it), `dust_beside_changes` (dust beside it changing strength),
 * `note_block_beside_played`, `block_beside_the_block_above` (placed or broken beside the space
 * above, not beside the part), `observer_beside_firing_elsewhere` (an observer beside it with its
 * output elsewhere), `lamp_beside` (a lamp beside it lighting) and `diagonal_block` (a block
 * placed diagonally). Since 1.42.0.
 *
 * @experimental
 */
export type RedstoneQuasiWakeCause =
  | 'block_placed_or_broken_beside'
  | 'block_placed_or_broken_above'
  | 'dust_beside_changes'
  | 'note_block_beside_played'
  | 'block_beside_the_block_above'
  | 'observer_beside_firing_elsewhere'
  | 'lamp_beside'
  | 'diagonal_block';

/**
 * Quasi-connectivity (the B900 spike's R8; the B1076 spike's R25 and R26): a part powered from
 * the block above its top acts only when it is woken. Since 1.35.0.
 *
 * @experimental
 */
export interface RedstoneQuasiConnectivityFacts {
  /** Whether it was measured: yes. */
  measured: boolean;
  /** Whether pistons are powered from the block above their top: yes. */
  pistonsPoweredFromAbove: boolean;
  /** Whether such a piston acts only on a neighbour's change: yes. */
  actsOnlyOnANeighbourUpdate: boolean;
  /**
   * The part families that are also powered by what would power a part in the block above them,
   * sorted: `piston` (sticky pistons are in the family; B900), and since 1.42.0 `dispenser` and
   * `dropper` (R26; not the crafter, which does not have it). Since 1.41.0.
   *
   * @experimental
   */
  parts?: readonly RedstonePartFamily[];
  /**
   * What makes such a part act on that power; it then stays as it is until the next one (B900's
   * `piston_qc`, `order_bud`): a neighbour update. Since 1.41.0.
   *
   * @experimental
   */
  wakesOn?: readonly RedstoneQuasiConnectivityWake[];
  /**
   * The changes that wake such a part, in the same tick (R25): a block placed or broken beside it
   * or in the space above it, dust beside it changing strength, a note block beside it played.
   * Since 1.42.0.
   *
   * @experimental
   */
  wokenBy?: readonly RedstoneQuasiWakeCause[];
  /**
   * The changes that do not wake it (R25): a block placed or broken beside the space above, an
   * observer beside it firing elsewhere, a lamp beside it lighting, a block placed diagonally.
   * Since 1.42.0.
   *
   * @experimental
   */
  notWokenBy?: readonly RedstoneQuasiWakeCause[];
  /**
   * Whether an upward piston's head passes the updates it gets to its base (R25: yes; it
   * retracts at once when the power beside its front block goes). Since 1.42.0.
   *
   * @experimental
   */
  headPassesUpdates?: boolean;
}

/**
 * The face of a moved block a part stands on or hangs from: `top` (the part stands on it), `side`
 * (it hangs from a side) or `bottom` (it hangs under it). Since 1.41.0.
 *
 * @experimental
 */
export type RedstoneAttachedFace = 'top' | 'side' | 'bottom';

/**
 * What one part family does when the block it is attached to moves (ADR 0138 D10). Since 1.41.0.
 *
 * @experimental
 */
export interface RedstoneAttachedPartFacts {
  /** The faces of the moved block this was measured on. */
  faces: readonly RedstoneAttachedFace[];
  /** Whether the part drops (becomes air): yes for every family measured so far. */
  drops: boolean;
  /**
   * The ticks after the block starts moving (turns into a moving piston) that the part drops: 0,
   * in the same tick.
   */
  dropsAfterTicks: number;
}

/**
 * Where a part is on a moved block (the B1076 spike's R31): on its `top`, on a `side`, under it
 * (`bottom`), on the face the piston pushes (`front`, in the way of the move) or hanging below it
 * (`hanging_below`, a hanging sign or a hanging lantern). Since 1.42.0.
 *
 * @experimental
 */
export type RedstoneAttachedPlace = 'top' | 'side' | 'bottom' | 'front' | 'hanging_below';

/**
 * The moved block a part is on (R31): a `block` a piston pushes (stone), a `slime_block` or a
 * `honey_block` (pushed and pulled back). Since 1.42.0.
 *
 * @experimental
 */
export type RedstoneAttachedCarrier = 'block' | 'slime_block' | 'honey_block';

/**
 * What a part does when the block it is on moves (R31): `drops` (it becomes air in the tick the
 * move starts), `breaks` (pushed into, it breaks), `moves` (it rides the block, and back),
 * `stays` (it stays where it is: a carpet on the piston head, a sign) or `stops_push` (the piston
 * does not move). Since 1.42.0.
 *
 * @experimental
 */
export type RedstoneAttachedOutcome = 'drops' | 'breaks' | 'moves' | 'stays' | 'stops_push';

/**
 * The kinds of attached part R31 measured. Since 1.42.0.
 *
 * @experimental
 */
export type RedstoneAttachedKind =
  | 'lever'
  | 'button'
  | 'redstone_torch'
  | 'dust'
  | 'repeater'
  | 'comparator'
  | 'plate'
  | 'door'
  | 'rail'
  | 'carpet'
  | 'ladder'
  | 'tripwire_hook'
  | 'sign'
  | 'hanging_sign'
  | 'lantern';

/**
 * One kind of attached part (R31): its blocks and, by place and carrier, what it does. A place
 * or carrier left out was not measured, or the part cannot stand there (on honey where
 * {@link RedstoneAttachedFacts.honeyHoldsParts} is false). Since 1.42.0.
 *
 * @experimental
 */
export interface RedstoneAttachedKindFacts {
  /** The kind's block ids without `minecraft:`, sorted, from the target's vendored registry. */
  blocks: readonly string[];
  /** What it does, by place and carrier. */
  places: Readonly<
    Partial<
      Record<
        RedstoneAttachedPlace,
        Readonly<Partial<Record<RedstoneAttachedCarrier, RedstoneAttachedOutcome>>>
      >
    >
  >;
}

/**
 * Parts attached to a block a piston moves (ADR 0138 D10, D16), by part family. Part 1 (B1078)
 * declares the families the `conductors_lever` trace of `fixtures/redstone-parity/` shows on both
 * targets: a lever on the side of a piston and dust on its top drop in the tick the piston starts
 * moving. Since 1.42.0 the B1076 spike's R31 by kind, place and carrier in `outcomes`. Since
 * 1.41.0.
 *
 * @experimental
 */
export interface RedstoneAttachedFacts {
  /** The families measured; a family left out was not measured. */
  parts: Readonly<Partial<Record<RedstonePartFamily, RedstoneAttachedPartFacts>>>;
  /**
   * What each kind of part does on a moved block, a moved slime block and a moved honey block
   * (R31). Since 1.42.0.
   *
   * @experimental
   */
  outcomes?: Readonly<Partial<Record<RedstoneAttachedKind, RedstoneAttachedKindFacts>>>;
  /**
   * Whether levers, buttons, torches, dust, repeaters, comparators, plates, doors, ladders,
   * tripwire hooks, rails and standing lanterns stand on a honey block (R40: no on some targets,
   * where they drop when built). Since 1.42.0.
   *
   * @experimental
   */
  honeyHoldsParts?: boolean;
}

/**
 * How one vanilla fluid spreads on flat ground (the B1076 spike's R36). Since 1.42.0.
 *
 * @experimental
 */
export interface RedstoneFluidSpreadFacts {
  /** It spreads one block every this many ticks (water 5, lava 30). */
  delay: number;
  /** Its level grows by this much a block from the source (water 1, lava 2). */
  levelStep: number;
  /** It reaches this many blocks from the source on flat ground (water 7, lava 3). */
  reach: number;
  /** The level of a falling column (water 8); absent where not measured. */
  fallingLevel?: number;
}

/**
 * Vanilla water and lava in the redstone area (ADR 0138 D12; the B1076 spike's R36). Block ids
 * are those the spike placed, without `minecraft:`. Since 1.42.0.
 *
 * @experimental
 */
export interface RedstoneFluidFlowFacts {
  /** Water. */
  water: RedstoneFluidSpreadFacts;
  /** Lava. */
  lava: RedstoneFluidSpreadFacts;
  /** The tick phase fluids run in: `fluid_ticks`. */
  phase: RedstonePhaseName;
  /** The phase they run after in the same game tick: `scheduled_block_ticks`. */
  after: RedstonePhaseName;
  /** Whether two water sources with a gap of one make a third: yes. */
  infiniteWater: boolean;
  /** Whether a waterlogged block is a source water flows out of: yes. */
  waterloggedAreSources: boolean;
  /** The blocks water and lava replace when they reach them (the same list for both). */
  washesAway: readonly string[];
  /** The blocks that stop water and lava and stay. */
  stops: readonly string[];
}

/**
 * Simple things that press plates and buttons (ADR 0138 D13 as accepted after the spike; the
 * B1076 spike's R37), in game ticks. TNT's crater and a killed mob's drops differ between runs in
 * the game and are not facts. Since 1.42.0.
 *
 * @experimental
 */
export interface RedstoneThingFacts {
  /** An item dropped from 2 blocks above a plate presses it this many ticks later. */
  itemFallFrom2Ticks: number;
  /** An arrow falling onto a plate presses it this many ticks later. */
  arrowToPlateTicks: number;
  /** An arrow falling onto a wooden button presses it this many ticks later. */
  arrowToButtonTicks: number;
  /** An arrow falling onto a target block gives its signal this many ticks later. */
  arrowToTargetTicks: number;
  /** A target hit by an arrow gives 15 this long. */
  targetArrowTicks: number;
  /** Plates recheck what is on them this often. */
  plateRecheckTicks: number;
  /** A wooden button held by an arrow rechecks this often. */
  buttonArrowRecheckTicks: number;
  /** A killed mob's body stays this long. */
  mobBodyTicks: number;
  /** Lit TNT explodes this many ticks after it is powered. */
  tntFuseTicks: number;
  /** A lightning rod struck by a bolt gives 15 this long. */
  lightningRodTicks: number;
  /** The plates items press (the stone plate and the wooden button ignore them). */
  itemsPress: readonly string[];
}

/**
 * A change in the world, as the vibration facts and the engine's callers name it (ADR 0138 D14;
 * the B1076 spike's R38): `block_destroy` (a block broken), `block_place_by_player`, `lever`,
 * `piston` (a piston moving), `note_block`, `door`, `trapdoor`, `set_without_event` (a block set
 * with no game event: a build, `setblock`), `dust`, `lamp`, `repeater`, `dispenser` (firing),
 * `player` (a player's change, heard as what it is) and `command` (a block set by `setblock` or
 * `fill`). Since 1.42.0.
 *
 * @experimental
 */
export type RedstoneChangeCause =
  | 'block_destroy'
  | 'block_place_by_player'
  | 'lever'
  | 'piston'
  | 'note_block'
  | 'door'
  | 'trapdoor'
  | 'set_without_event'
  | 'dust'
  | 'lamp'
  | 'repeater'
  | 'dispenser'
  | 'player'
  | 'command';

/**
 * Sculk sensors hearing the changes of the redstone area (ADR 0138 D14 as accepted after the
 * spike; the B1076 spike's R38). Ticks as the parity fixture counts them. Since 1.42.0.
 *
 * @experimental
 */
export interface RedstoneVibrationFacts {
  /** A sculk sensor hears this many blocks away (9 is out of range). */
  range: number;
  /** A calibrated sculk sensor's range. */
  calibratedRange: number;
  /**
   * The sensor turns active `distance + delayAfterDistance` ticks after the change (-1: the same
   * tick at 1 block, 7 ticks later at 8).
   */
  delayAfterDistance: number;
  /** Its power by distance, 1 to `range` blocks, as measured: 14, 12, 10, 8, 6, 4, 2, 1. */
  powerByDistance: readonly number[];
  /** The power rule in words: `max(1, 15 - floor(distance * 15 / range))`. */
  power: string;
  /** A sculk sensor stays active this long. */
  activeTicks: number;
  /** A calibrated sculk sensor stays active this long. */
  calibratedActiveTicks: number;
  /** Both then cool down this long; changes while active or cooling down are lost. */
  cooldownTicks: number;
  /** Whether a wool block on the line between stops the vibration (beside the line it does not). */
  woolOnLineBlocks: boolean;
  /** The changes a sensor hears (a piston one tick later than the rest). */
  heard: readonly RedstoneChangeCause[];
  /** The changes it does not hear. */
  notHeard: readonly RedstoneChangeCause[];
  /**
   * Where a calibrated sculk sensor reads its frequency from: `back` (not its sides). Since
   * 1.48.0 the rule is the B1184 probe's R54: back input k (1 to 15) hears frequency k only, 0
   * hears every frequency, a side input is ignored.
   */
  calibratedInputFrom: 'back';
  /**
   * Every game event of the target with its frequency, radius and tags (ADR 0138 D23 as
   * amended; the B1184 probe's R46: 61 events on both built-in targets, read through the game's
   * registry, its public frequency lookup and the tags `vibrations` and
   * `ignore_vibrations_sneaking`). Sorted by name. The B1184 probe's R51 measured how far and how
   * soon an event is heard: the strength by the distance `b` between the event's block (its
   * position floored) and the sensor's, `max(1, 15 - floor(15 b / range))`; the delay by the
   * exact distance `d` from the event's point to the sensor's centre, active at
   * `E + max(1, floor(d))`. Since 1.48.0.
   *
   * @experimental
   */
  events?: readonly RedstoneVibrationEventFacts[];
  /**
   * The game event each change of the engine sends (the B1184 probe's R47), by
   * {@link RedstoneChangeCause}: one event, a pair for a change that goes both ways (a lever on
   * and off, a piston out and in, a door or trapdoor opened and shut), or `null` for a change
   * that sends none. A cause the probe did not settle is left out (`player`: a player's change
   * sends the event of what it is). Where it differs from {@link heard} and {@link notHeard},
   * this stands: an empty dispenser fired sends `block_activate` (R47 corrects R38). Since
   * 1.48.0.
   *
   * @experimental
   */
  causeEvents?: Readonly<
    Partial<Record<RedstoneChangeCause, VibrationEventName | RedstoneCauseEventPair | null>>
  >;
  /**
   * The blocks that stop a vibration when a whole one stands on the line from the event's point
   * to the sensor's centre (the tag `occludes_vibration_signals`, the B1184 probe's R46 and R52:
   * the 16 wools), without `minecraft:`. Since 1.48.0.
   *
   * @experimental
   */
  occluders?: readonly string[];
  /**
   * The blocks a step or a landing on which, and the items whose landing, is sent but not heard
   * (the tag `dampens_vibrations` of blocks and of items, the B1184 probe's R46 and R52: 64
   * each), without `minecraft:`. Since 1.48.0.
   *
   * @experimental
   */
  dampeners?: RedstoneVibrationDampenerFacts;
  /**
   * When a comparator beside a sculk sensor, or through a block from it, reads the last
   * vibration's frequency (the B1184 probe's R53); 0 at any other time. Since 1.48.0.
   *
   * @experimental
   */
  comparatorReads?: RedstoneComparatorSensorReading;
  /**
   * Amethyst resonance (the B1184 probe's R55): a resonator beside a sensor that turns active
   * sends `<eventPrefix><frequency>` from its own centre at that tick. A sensor turning on sends
   * nothing another sensor hears. Since 1.48.0.
   *
   * @experimental
   */
  resonance?: RedstoneResonanceFacts;
  /**
   * Blocks moved between two `step` (or `swim`) events (the B1184 probe's R48 and R49). Whether
   * an event is sent is measured; the moment a step falls is "about right" (its phase differs
   * between runs). Since 1.48.0.
   *
   * @experimental
   */
  stepCadence?: RedstoneStepCadenceFacts;
}

/**
 * A game event's name without `minecraft:` (`step`, `block_change`, `resonate_7`), as the
 * target's game event registry names it (ADR 0138 D23; the B1184 probe's R46). A string, not a
 * union: the events are data ({@link RedstoneVibrationFacts.events}), and widening a union would
 * break a plugin's exhaustive switch. Since 1.48.0.
 *
 * @experimental
 */
export type VibrationEventName = string;

/**
 * One game event of the target (the B1184 probe's R46). Since 1.48.0.
 *
 * @experimental
 */
export interface RedstoneVibrationEventFacts {
  /** The event's name, without `minecraft:`. */
  name: VibrationEventName;
  /** Its frequency by the game's frequency lookup, 0 to 15. */
  frequency: number;
  /** Its radius in blocks (16 but for the jukebox's two, 10, and `shriek`, 32). */
  radius: number;
  /** Whether a sculk sensor hears it (it is in the tag `vibrations`). */
  heard: boolean;
  /**
   * Whether it is not heard when its source sneaks (the tag `ignore_vibrations_sneaking`). A
   * player who moves while sneaking sends no event at all (R48).
   */
  silencedBySneaking: boolean;
}

/**
 * The two events of a change that goes both ways (the B1184 probe's R47). Since 1.48.0.
 *
 * @experimental
 */
export interface RedstoneCauseEventPair {
  /** Turned on, pushed out or opened: `block_activate` or `block_open`. */
  on: VibrationEventName;
  /** Turned off, pulled in or shut: `block_deactivate` or `block_close`. */
  off: VibrationEventName;
}

/**
 * The block and item tags `dampens_vibrations` (the B1184 probe's R46), without `minecraft:`.
 * Since 1.48.0.
 *
 * @experimental
 */
export interface RedstoneVibrationDampenerFacts {
  /** A step or a landing on one of these is not heard. */
  blocks: readonly string[];
  /** One of these landing anywhere is not heard. */
  items: readonly string[];
}

/**
 * When a comparator reads a sculk sensor's last frequency (the B1184 probe's R53, the same for a
 * plain and a calibrated sensor and through a solid block). Since 1.48.0.
 *
 * @experimental
 */
export interface RedstoneComparatorSensorReading {
  /** Ticks after the sensor turns active that the reading starts (2). */
  from: number;
  /** Ticks after the sensor's active phase ends that the reading stops (2). */
  until: number;
}

/**
 * Amethyst resonance (the B1184 probe's R55). Since 1.48.0.
 *
 * @experimental
 */
export interface RedstoneResonanceFacts {
  /** The blocks that resonate (the tag `vibration_resonators`), without `minecraft:`. */
  resonators: readonly string[];
  /** The resonance event's name before its frequency (`resonate_`, for `resonate_1` to `resonate_15`). */
  eventPrefix: string;
}

/**
 * Blocks moved between two movement events (the B1184 probe's R48 and R49): nominal or measured
 * averages, used "about right". Since 1.48.0.
 *
 * @experimental
 */
export interface RedstoneStepCadenceFacts {
  /** A player walking (measured 1.51 to 1.73 blocks; nominal 1.67). */
  walk: number;
  /** A player sprinting (measured 1.40 to 1.68 blocks; nominal 1.67). */
  sprint: number;
  /** A player swimming, between `swim` events (about 1.65). */
  swim: number;
  /** A mob walking (a pig and a zombie, about 1.65). */
  mob: number;
}

/**
 * The hand actions on an item frame (the B1184 probe's R42 to R44): hung, an item put in, turned,
 * taken out, the empty frame taken down, and falling at its check. Since 1.48.0.
 *
 * @experimental
 */
export type RedstoneItemFrameAction = 'hang' | 'fill' | 'turn' | 'empty' | 'take_down' | 'fall';

/**
 * What one hand action on an item frame sends (the B1184 probe's R44), at the frame's position.
 * Since 1.48.0.
 *
 * @experimental
 */
export interface RedstoneItemFrameActionFacts {
  /**
   * The game events, in the order sent: from the player, but `take_down`'s `entity_die` (see
   * {@link RedstoneItemFrameHandFacts.takeDownDieSource}) and `fall`'s, which has no source.
   */
  events: readonly VibrationEventName[];
  /** An item frame's sound event, without `minecraft:` (`entity.item_frame.place`). */
  sound: string;
  /** A glow item frame's (`entity.glow_item_frame.place`). */
  glowSound: string;
}

/**
 * Item frames hung, used and hit by hand, and coming down (ADR 0138 D20 and D23 as amended; the
 * B1184 probe's R41 to R45), given with the lazy {@link PreviewFacts.frames}. A frame hangs on a
 * block's face when (1) the block counts as solid
 * (its collision shape's bounds average at least {@link solidBoundsAverage} of a block an edge,
 * or, with {@link solidIfWholeHeight}, are a whole block tall; the answer flipped for the blocks
 * of {@link PreviewFacts.solidFlips}), or the block is one of {@link sideOnly} and the face is a
 * side; (2) {@link box}, placed in the cell in front, does not cut into the block's collision
 * shape; and (3) no frame hangs on that face already and nothing in the cell in front collides
 * with the box. No exception on any block's default state of either built-in target. Since
 * 1.48.0.
 *
 * @experimental
 */
export interface RedstoneItemFrameHandFacts {
  /** The bounds' average edge, in blocks, at or above which a block counts as solid (0.7291666). */
  solidBoundsAverage: number;
  /** Whether bounds a whole block tall count as solid whatever their average (yes). */
  solidIfWholeHeight: boolean;
  /** Blocks that take a frame on their four sides only, without `minecraft:`. */
  sideOnly: readonly string[];
  /**
   * The frame's box in pixels of its own cell for a frame facing down (hung under a block),
   * `[x1, y1, z1, x2, y2, z2]`, turned for the other faces: 1 pixel thick, 12 by 12.
   */
  box: ShapeBox;
  /**
   * The frame's position, and every event's, is the face's plane plus this many blocks along the
   * frame's facing (the box's centre, 0.031).
   */
  offset: number;
  /** The steps an item turns through, 0 to `rotationSteps - 1`, for every item measured (8). */
  rotationSteps: number;
  /** A frame first checks whether its block still holds it this many ticks after it was hung (100). */
  firstCheck: number;
  /** Then every this many ticks (101); it comes down at the first check it is not held. */
  period: number;
  /** Each hand action's events and sounds. */
  actions: Readonly<Record<RedstoneItemFrameAction, RedstoneItemFrameActionFacts>>;
  /**
   * The source of `entity_die` when the player takes a frame down: `player` or the `frame`
   * itself (it differs between the built-in targets).
   */
  takeDownDieSource: 'player' | 'frame';
}

/**
 * One container fill a comparator read (the B900 spike's R6). Since 1.35.0.
 *
 * @experimental
 */
export interface RedstoneFillMeasurement {
  /** The container block, without `minecraft:`. */
  container: string;
  /** Its slots. */
  slots: number;
  /** The item put in, without `minecraft:`. */
  item: string;
  /** The item's stack size. */
  max: number;
  /** How many were put in. */
  count: number;
  /** The comparator's signal. */
  signal: number;
}

/**
 * One other block a comparator read (the B900 spike's R6): the block with its state as the game
 * writes it (such as `cake[bites=3]`), what it held (items as `<id> <count>`, or SNBT for a block
 * entity's data), and the signal. Since 1.35.0.
 *
 * @experimental
 */
export interface RedstoneComparatorReading {
  /** The block and its state, without `minecraft:`. */
  block: string;
  /** What it held, empty for nothing. */
  holding: readonly string[];
  /** The comparator's signal. */
  signal: number;
}

/**
 * Comparators (the B900 spike's R6). Since 1.35.0.
 *
 * @experimental
 */
export interface RedstoneComparatorFacts {
  /**
   * The container fill rule, in words: `floor(1 + 14 * sum(count / maxStack) / slots)`, 0 when
   * empty, measured on chests, barrels, hoppers, droppers, dispensers, shulker boxes and trapped
   * chests with stacks of 64, 16 and 1.
   */
  fillRule: string;
  /** Whether a comparator reads through one conductor (a chest behind stone): yes; not through glass. */
  readsThroughConductor: boolean;
  /** Subtract mode, in words. */
  subtract: string;
  /** Compare mode, in words. */
  compare: string;
  /** Every container fill the spike read. */
  fillMeasured: readonly RedstoneFillMeasurement[];
  /** Every other block the spike read. */
  otherBlocks: readonly RedstoneComparatorReading[];
  /** A copper golem statue's signal by its `copper_golem_pose`. */
  copperGolemStatue: Readonly<Record<string, number>>;
  /**
   * How a comparator reads a shelf (B909's RL9 case `shelf_reading`). Since 1.36.0.
   *
   * @experimental
   */
  shelf?: RedstoneShelfReading;
  /**
   * How a comparator reads an item frame (B909's RL9 cases `item_frame_reading` and
   * `comparator_item_frame`). Since 1.36.0.
   *
   * @experimental
   */
  itemFrame?: RedstoneItemFrameReading;
  /** What reads as 0 or blocks the reading, in words. */
  notRead: readonly string[];
}

/**
 * A comparator's reading of a shelf, as B909 measured it on both built-in targets: read from the
 * shelf's back only (the side away from its `facing`), one value a filled slot added together,
 * whatever the stack's size. Since 1.36.0.
 *
 * @experimental
 */
export interface RedstoneShelfReading {
  /** The side the comparator reads from: `back` (not the sides or the front). */
  readFrom: 'back';
  /** The value of each filled slot, by slot (slot 0 first): `[1, 2, 4]`; the signal is their sum. */
  slotValues: readonly number[];
  /** Whether the stack's size changes the reading: no (a stack of 64 reads as one item). */
  stackSizeCounts: boolean;
  /** The readings measured: the filled slots and the signal (1, 3 and 7). */
  measured: readonly { slots: readonly number[]; signal: number }[];
}

/**
 * A comparator's reading of an item frame, as B909 measured it on both built-in targets. Since
 * 1.36.0.
 *
 * @experimental
 */
export interface RedstoneItemFrameReading {
  /**
   * Where the frame must be: `through_solid_block`, hung on the far side of a solid block behind
   * the comparator (a frame in the block right behind it gives nothing).
   */
  where: 'through_solid_block';
  /**
   * Which frames are read: `facing_comparator_way`, only a frame facing the comparator's own way
   * (a frame facing the other way gives nothing).
   */
  frameFacing: 'facing_comparator_way';
  /** The signal by the item's rotation (index 0 to 7): `[1, 2, 3, 4, 5, 6, 7, 8]`. */
  byRotation: readonly number[];
  /** The signal of an empty frame: 0. */
  empty: number;
}

/**
 * Pressure plates (the B900 spike's R11): who presses each, in words, by plate kind (`stone`,
 * `wood`, `light_weighted`, `heavy_weighted`). Since 1.35.0.
 *
 * @experimental
 */
export interface RedstonePlateFacts {
  /** Players and mobs (armour stands too), not items or arrows. */
  stone: string;
  /** Every entity. */
  wood: string;
  /** `min(entities, 15)`. */
  light_weighted: string;
  /** `min(ceil(entities / 10), 15)`. */
  heavy_weighted: string;
}

/**
 * A target block hit by an arrow (the B900 spike's R12): 15 at the face's centre, less further
 * out. The rule between the measured points was not measured (verify at implementation). Since
 * 1.35.0.
 *
 * @experimental
 */
export interface RedstoneTargetFacts {
  /** The signal at the centre: 15. */
  centre: number;
  /** `[distance from the face centre in blocks, signal]`, as measured. */
  measured: readonly (readonly [distance: number, signal: number])[];
  /** The rule in words, as the spike wrote it. */
  note: string;
}

/**
 * A daylight detector (the B900 spike's R12): its signal by the time of day, as measured
 * (`1000`, `6000`, and `18000_inverted` for an inverted detector at that time). Since 1.35.0.
 *
 * @experimental
 */
export interface RedstoneDaylightDetectorFacts {
  /** Signal by time of day as measured. */
  measured: Readonly<Record<string, number>>;
}

/**
 * Redstone facts of a target (ADR 0138 D3; plan brief B901): what the B900 spike measured on
 * this version's dedicated server (`docs/reference/spikes/b900/facts.json`), so a signal engine
 * holds no number of its own. Block ids are without `minecraft:`. Where the spike measured
 * nothing the fact is left out and its JSDoc says "(verify at implementation)" (since 1.42.0 the
 * B1076 spike measured the torch burnout window and the quasi-connectivity of droppers and
 * dispensers, `docs/reference/spikes/b1076/`): the full list of conductors
 * (blocks whose full face is solid and which are not glass-like; measured cases only), and which
 * comparators, observers, buttons, plates and hooks strongly power a block. Since 1.35.0.
 *
 * @experimental
 */
export interface RedstoneFacts {
  /** The tick phases in the game's order (R1). */
  phases: readonly RedstonePhaseName[];
  /** The update order the engine follows inside one tick (F2). */
  updateOrder: RedstoneUpdateOrderName;
  /** Delays and durations in game ticks. */
  timing: RedstoneTimingFacts;
  /** The scheduled ticks' priorities. */
  priorities: RedstonePriorityFacts;
  /** A torch burning out. */
  torchBurnout: RedstoneTorchBurnoutFacts;
  /** Redstone dust. */
  dust: RedstoneDustFacts;
  /** Which parts strongly power a block. */
  strongPower: RedstoneStrongPowerFacts;
  /** Buttons and arrows. */
  buttons: RedstoneButtonFacts;
  /** Pistons. */
  pistons: RedstonePistonFacts;
  /** Quasi-connectivity. */
  quasiConnectivity: RedstoneQuasiConnectivityFacts;
  /** Comparators and what they read. */
  comparator: RedstoneComparatorFacts;
  /** Who presses each pressure plate. */
  plates: RedstonePlateFacts;
  /** A target block hit by an arrow. */
  target: RedstoneTargetFacts;
  /** A daylight detector by the time of day. */
  daylightDetector: RedstoneDaylightDetectorFacts;
  /** The 34 part families with their blocks and block state properties. */
  parts: Readonly<Record<RedstonePartFamily, RedstonePartFacts>>;
  /**
   * Whether a honey block holds levers, dust, torches, buttons and repeaters placed on it (they
   * drop off where not). Slime blocks hold them on every built-in target.
   */
  honeySupports: boolean;
  /**
   * Parts attached to a block a piston moves (ADR 0138 D10). Since 1.41.0.
   *
   * @experimental
   */
  attached?: RedstoneAttachedFacts;
  /**
   * Vanilla water and lava flowing in the redstone area (ADR 0138 D12, the B1076 spike's R36).
   * Since 1.42.0.
   *
   * @experimental
   */
  fluidFlow?: RedstoneFluidFlowFacts;
  /**
   * Things that press plates and buttons (ADR 0138 D13, R37). Since 1.42.0.
   *
   * @experimental
   */
  things?: RedstoneThingFacts;
  /**
   * Sculk sensors hearing the area's changes (ADR 0138 D14, R38). Since 1.42.0.
   *
   * @experimental
   */
  vibrations?: RedstoneVibrationFacts;
}

/**
 * The kind of value a game rule holds: vanilla's two. Since 1.20.0 (ADR 0111 D5).
 */
export type GameRuleKindName = 'boolean' | 'integer';

/**
 * Game rule facts of a target: what the `msm:game_rule` kind and its validators check against.
 * Since 1.20.0 (ADR 0111 D5, D8, as amended after the spike).
 */
export interface GameRuleFacts {
  /** The kinds of value a game rule may hold, `boolean` and `integer`. */
  kinds: readonly GameRuleKindName[];
  /**
   * The categories of the game rule screen, bare and in the game's order (for example `player`,
   * `mobs` and `misc`); a game rule's `category` is one of them.
   */
  categories: readonly string[];
  /**
   * Every vanilla game rule id without `minecraft:`, sorted (for example `keep_inventory`). A
   * project game rule always has its own namespace, so these never clash; the Studio shows them
   * beside the project's rules.
   */
  vanillaNames: readonly string[];
  /**
   * The vanilla game rules the community game types set (ADR 0132), each set and read back on a
   * dedicated server by the B720 spike, sorted (for example `block_drops`, `immediate_respawn`
   * and `pvp`). Every name is one of {@link vanillaNames}; the older camel-case names (such as
   * `doTileDrops`) are refused by `gamerule`. Optional: absent where they have not been
   * measured. Since 1.27.0; since 1.33.0 also the rules batch 2's games set (B740: K24's
   * `show_advancement_messages`, K29's `command_blocks_work` and `max_command_sequence_length`,
   * K32's `max_entity_cramming`); since 1.34.0 also `max_block_modifications` (B880 K39: the most
   * blocks one `fill` or `place` may change, read so a mine fits).
   */
  forGames?: readonly string[];
  /**
   * Each vanilla game rule's value on a new world, by its id without `minecraft:` (every name of
   * {@link vanillaNames}): `true` or `false` for a boolean rule, a whole number for an integer
   * rule, as `gamerule <name>` answers on a fresh dedicated server with the default
   * `server.properties`. The vendored data holds no defaults, so they are measured (B901). A rule
   * behind an experiment answers only with its experiment on, and its default is the value it
   * then has. Optional: absent where not measured; a reader that needs one says the value is
   * known only in Minecraft. Since 1.35.0.
   *
   * @experimental
   */
  defaults?: Readonly<Record<string, boolean | number>>;
}

/**
 * How a statistic's number is shown: vanilla's formatters of a custom statistic. Since 1.20.0
 * (ADR 0111 D6).
 */
export type StatFormatName = 'default' | 'distance' | 'time';

/**
 * Statistic facts of a target: what the `msm:stat` kind and its validators check against, and
 * how a statistic is named as a scoreboard criterion. Since 1.20.0 (ADR 0111 D6, D8, as amended
 * after the spike).
 */
export interface StatFacts {
  /** The formatters a statistic may use, `default`, `distance` and `time`. */
  formats: readonly StatFormatName[];
  /**
   * What a custom statistic's scoreboard criterion starts with, followed by its namespace, a
   * dot and its path: `minecraft.custom:` gives `minecraft.custom:<namespace>.<path>`.
   */
  criterionPrefix: string;
  /** Every vanilla custom statistic id without `minecraft:`, sorted (for example `jump`). */
  vanillaCustomStats: readonly string[];
}

/**
 * How a `minecraft:fixed_placement` placement modifier lists its positions on a target: a list
 * of absolute `[x, y, z]` positions, all placed, stacked or in other chunks. A placed feature
 * runs only where its biome's features run, which a flat world without a solid layer never
 * does, so it cannot place a start platform in a void world (B547 Y6, Y8). Since 1.22.0 (ADR 0113
 * D8).
 */
export interface FixedPlacementShapeFacts {
  /** The placement modifier type, namespaced (`minecraft:fixed_placement`). */
  type: string;
  /**
   * The fewest positions the list may hold: `0` where an empty list loads, `1` where the game
   * refuses an empty list and with it the whole data pack.
   */
  minPositions: number;
}

/**
 * World facts of a target: what the game kits' world types and start lower against (ADR 0113
 * D8, ADR 0114). Since 1.22.0.
 */
export interface WorldFacts {
  /**
   * Every structure placement type, namespaced and sorted (for example
   * `minecraft:dimension_origin`, which has no fields and places one start in chunk 0 0 of every
   * dimension whose generator uses the set, its piece's bottom at `start_height - 1` and its
   * rotation random).
   */
  structurePlacements: readonly string[];
  /**
   * The vanilla void biome, namespaced (`minecraft:the_void`): empty spawn lists, and its own
   * stone start platform when the flat generator's `features` is true.
   */
  voidBiome: string;
  /** The vanilla noise settings of floating islands, namespaced (`minecraft:floating_islands`). */
  floatingIslandsSettings: string;
  /**
   * The vanilla noise settings of an End-like world, namespaced. Absent where it has not been
   * measured in the game.
   */
  endLikeSettings?: string;
  /** How `minecraft:fixed_placement` lists its positions. */
  fixedPlacementShape: FixedPlacementShapeFacts;
  /**
   * The advancement criterion trigger that fires on a player's first tick after being placed,
   * namespaced (`minecraft:tick`): with a reward function, the vanilla first-join pattern, once
   * per player.
   */
  firstJoinCriterion: string;
}

/**
 * Scoreboard and team facts of a target: what the `msm:team` and `msm:objective` kinds and their
 * validators check against (ADR 0113 D4, D5, D8). Since 1.22.0.
 */
export interface ScoreboardFacts {
  /**
   * The plain objective criteria measured in the game, sorted (for example `dummy` and
   * `health`). A project statistic's criterion comes from {@link StatFacts.criterionPrefix}.
   */
  criteria: readonly string[];
  /**
   * The team criteria measured in the game, sorted: each is followed by a dot and one of
   * {@link teamColours} (`killedByTeam.red` counts the deaths of a player killed by a member of
   * a red team, whatever the victim's own team; `teamkill.blue` counts the kills a player makes
   * of members of a blue team). Optional: absent where they have not been measured. Since
   * 1.27.0 (ADR 0132, the B720 spike K1).
   */
  teamCriteria?: readonly string[];
  /**
   * The custom statistic criteria the game types read, measured in the game, sorted (for
   * example `minecraft.custom:minecraft.deaths`, which counts as `deathCount` does, and
   * `minecraft.custom:minecraft.leave_game`, one more at each leaving). Any custom statistic
   * makes a criterion with {@link StatFacts.criterionPrefix}; these are the ones whose timing is
   * known. Optional. Since 1.27.0 (ADR 0132, the B720 spike K1).
   */
  customStatCriteria?: readonly string[];
  /**
   * The statistic types, bare and sorted (for example `mined`): the criterion
   * `minecraft.<type>:<namespace>.<path>` counts that statistic of one id, such as
   * `minecraft.mined:minecraft.stone`.
   */
  statTypes: readonly string[];
  /**
   * The display slots, in this order: `list`, `sidebar`, `below_name`, then
   * `sidebar.team.<colour>` for each of {@link ScoreboardFacts.teamColours}, shown only to the
   * players of a team of that colour.
   */
  displaySlots: readonly string[];
  /** The objective render types (`integer`, `hearts`). */
  renderTypes: readonly string[];
  /**
   * The number format keywords (`blank`; `fixed`, followed by a text component; `styled`,
   * followed by a style).
   */
  numberFormats: readonly string[];
  /** The team colours, in the game's order (`black` to `white`, sixteen on every target). */
  teamColours: readonly string[];
  /** The values of a team's `nametagVisibility` (for example `hideForOtherTeams`), sorted. */
  nameTagVisibility: readonly string[];
  /** The values of a team's `collisionRule` (for example `pushOwnTeam`), sorted. */
  collisionRules: readonly string[];
  /** The values of a team's `deathMessageVisibility`, sorted. */
  deathMessageVisibility: readonly string[];
}

/**
 * Entity facts of a target: vanilla names the mob definition format checks against. Since 1.11.0
 * (ADR 0070 D7, ADR 0071 D4).
 */
export interface EntityFacts {
  /**
   * The item ids a mob's `msm:ranged_attack` may fire as its `projectile`, namespaced (for
   * example `minecraft:arrow` or `minecraft:snowball`): the vanilla items that can be shot as a
   * projectile (the game's projectile items, such as arrows, eggs, snowballs, throwable potions,
   * charges and tridents). The list differs between targets when the game adds a projectile
   * item. Since 1.11.0.
   */
  projectileItems: readonly string[];
  /**
   * The namespaced entity type tag the vanilla saddle equips (for example
   * `minecraft:can_equip_saddle`); lowering adds a saddled mount's entity id to it. Since
   * 1.11.0.
   */
  saddleTag: string;
  /**
   * The namespaced sound event ids vanilla's merchants play while trading
   * ({@link TradeSoundFacts}); `yes` is the default `trade_sound` of an `msm:trader`. Optional:
   * a target without them leaves the defaults to the runtime. Since 1.18.0 (ADR 0098 D1, D5).
   */
  tradeSounds?: TradeSoundFacts;
  /**
   * Every vanilla block that already has a point of interest type, by the namespaced point of
   * interest type id (for example `minecraft:librarian` to `['minecraft:lectern']`, or
   * `minecraft:home` to the beds): the job sites and the other points of interest (beds, bells,
   * bee homes, portals). A villager profession's `job_site` may not be one of these blocks
   * (`entities.job-site-taken`). The keys are the target's `point_of_interest_type` registry.
   * Optional: a target without it skips the check. Since 1.18.0 (ADR 0098 D2, D5).
   */
  vanillaJobSites?: Readonly<Record<string, readonly string[]>>;
  /**
   * Every vanilla trade set, by namespaced id (for example `minecraft:mason/level_3` or
   * `minecraft:wandering_trader/common`), with how many trades it can draw and how many of those
   * only villagers can offer ({@link VanillaTradeSetFacts}). An `msm:trader` naming a set whose
   * `villagerOnly` is true is warned that it gets fewer offers or none. Optional: a target
   * without it skips the checks. Since 1.18.0 (ADR 0098 D1, D5, as amended after the spike).
   */
  vanillaTradeSets?: Readonly<Record<string, VanillaTradeSetFacts>>;
  /**
   * The bare ids of vanilla's villager types, sorted (for example `plains` and `taiga`): the
   * looks villagers take from their biome. A project villager type has its own namespace, so it
   * never replaces one; the Villager type Studio lists them. Optional: a target without them
   * skips the listing. Since 1.20.0 (ADR 0107 D6).
   */
  villagerTypes?: readonly string[];
}

/**
 * The sounds of vanilla's merchant screen ({@link EntityFacts.tradeSounds}), namespaced sound
 * event ids. Since 1.18.0 (ADR 0098 D1).
 */
export interface TradeSoundFacts {
  /** Played when a trade is made or an offer can be taken (for example `minecraft:entity.villager.yes`). */
  yes: string;
  /** Played when an offer cannot be taken or the trader refuses (for example `minecraft:entity.villager.no`). */
  no: string;
  /** The idle sound while a player has the screen open (for example `minecraft:entity.villager.trade`). */
  trading: string;
}

/**
 * One vanilla trade set ({@link EntityFacts.vanillaTradeSets}). Since 1.18.0 (ADR 0098 D1, as
 * amended after the spike).
 */
export interface VanillaTradeSetFacts {
  /** The number of distinct villager trades the set can draw from, its trade tags resolved. */
  trades: number;
  /**
   * The number of those trades carrying a `merchant_predicate` on the villager's variant (a
   * biome type): they give a mob that is not a villager no offer.
   */
  villagerOnlyTrades: number;
  /** True when `villagerOnlyTrades` is above 0: a project trader gets fewer offers from the set. */
  villagerOnly: boolean;
}

/**
 * Particle facts of a target: what the particle definition format and the particle validators
 * check against. Since 1.14.0 (ADR 0080 D9).
 */
export interface ParticleFacts {
  /**
   * The namespaced vanilla particle types that take options (for example `minecraft:dust` or
   * `minecraft:block`): the game's particle types whose spawns carry extra fields, as opposed to
   * option-less types such as `minecraft:flame`. A field that needs an option-less type (an
   * effect's `particle`, a leaves block's `falling_particle`, a portal's particle, a plain id in
   * `spawn_particle`) may not name one of these; an options object must name one of these or an
   * option-less type. The list differs between targets when the game adds or removes such a
   * type. Since 1.14.0.
   */
  withOptions: readonly string[];
  /**
   * The folder under `assets/<namespace>/` that holds particle description files
   * (`<folder>/<path>.json`, listing the sprites a particle type draws), for example
   * `particles`. A single path segment. Since 1.14.0.
   */
  descriptionFolder: string;
  /**
   * The folder under the textures folder ({@link TargetFacts.folders}`.resource.textures`) that
   * holds particle pictures, so the sprite `<namespace>:<name>` is the file
   * `assets/<namespace>/<textures>/<folder>/<name>.png`, for example `particle`. A single path
   * segment. Since 1.14.0.
   */
  textureFolder: string;
}

/**
 * The game rules a test world sets, by their registry ids without a namespace (the names the
 * `/gamerule` command takes, for example `keep_inventory`). Since 1.15.0 (ADR 0084 D10).
 */
export interface DevGameRuleFacts {
  /** The rule that makes the time of day advance; set to false to stop the clock. */
  advanceTime: string;
  /** The rule that makes the weather change; set to false to stop it. */
  advanceWeather: string;
  /** The rule that lets mobs spawn naturally; set to false to stop natural spawning. */
  spawnMobs: string;
  /** The rule that keeps a player's inventory on death. */
  keepInventory: string;
}

/**
 * Facts the host's test-in-game tools need: the game rules of the test world and which data
 * pack folders are read only when a world is loaded. Since 1.15.0 (ADR 0084 D10).
 */
export interface DevFacts {
  /** The game rules a test world sets. */
  gameRules: DevGameRuleFacts;
  /**
   * The folders under `data/<namespace>/` whose registries the game loads with the world, not
   * on `/reload`: world generation folders (such as `worldgen/biome`), `dimension`,
   * `dimension_type`, `enchantment`, `damage_type`, the mob variant folders and the like.
   * A change to a file in one of them takes effect only when the world is opened again. Paths
   * of one or two segments separated by `/`, sorted, without tag folders.
   */
  worldDataFolders: readonly string[];
}

/**
 * The default keys of the runtime's own controls (ADR 0088 D5): the key mappings the runtime
 * registers in its "MSM Vehicles" category when a project has at least one vehicle. Each value
 * is a name from {@link ControlFacts.keyNames}. Since 1.16.0 (ADR 0088 D9).
 */
export interface RuntimeKeyFacts {
  /** The vehicle's main weapon (a weapon with `key` `fire`). */
  fire: string;
  /** The vehicle's second weapon (a weapon with `key` `second`). */
  second: string;
  /** The vehicle's horn. */
  horn: string;
  /** Going down in a flying or hovering vehicle. */
  descend: string;
}

/**
 * Control facts of a target: the key names the game knows and the defaults of its own
 * controls, for key bind definitions, the vehicle keys and the Key bind Studio. Dumped from the
 * running client, never typed from memory. Since 1.16.0 (ADR 0088 D9).
 */
export interface ControlFacts {
  /**
   * Every valid key name (the game's input constant names), sorted: keyboard keys such as
   * `key.keyboard.r` and `key.keyboard.left.alt`, mouse buttons such as `key.mouse.left` and
   * `key.mouse.4`, and {@link ControlFacts.unboundKey}.
   */
  keyNames: readonly string[];
  /** The name of "no key" (an unbound control), for example `key.keyboard.unknown`. */
  unboundKey: string;
  /**
   * Each vanilla control (its translation key, such as `key.jump`) to its default key name.
   * A control whose default is {@link ControlFacts.unboundKey} has no key. The control names
   * differ between targets when the game renames a control.
   */
  vanillaKeys: Readonly<Record<string, string>>;
  /**
   * The vanilla controls of {@link ControlFacts.vanillaKeys} that are pressed together with a
   * modifier key (the debug key combinations), sorted. Their key pressed alone does something
   * else, so a default key equal to one of theirs is not a clash.
   */
  vanillaCombinations: readonly string[];
  /**
   * The key name of each keyboard code, indexed by code from 0 up. Codes are USB HID usage ids
   * (SDL scancodes: 4 is the A key), not the codes of a browser's `KeyboardEvent.keyCode`; a host
   * maps a `KeyboardEvent.code` to its usage id and looks the name up here. Unknown codes name
   * {@link ControlFacts.unboundKey}.
   */
  keyboardNamesByCode: readonly string[];
  /**
   * The key name of each mouse button code, indexed by code from 0 up. Buttons start at 1 (the
   * left button); 0 is not a button.
   */
  mouseNamesByCode: readonly string[];
  /** The default keys of the runtime's own vehicle controls. */
  runtimeKeys: RuntimeKeyFacts;
}

/**
 * Vehicle facts of a target: what the `msm:vehicle` format and its validators check against.
 * Since 1.16.0 (ADR 0090 D13).
 */
export interface VehicleFacts {
  /**
   * The movement modes a vehicle may use (ADR 0090 D3), such as `ground` or `air`, in the order
   * a host shows them.
   */
  modes: readonly string[];
  /**
   * The highest `max_speed` a vehicle may have, in blocks a tick (ADR 0090 D4): the driver's
   * client moves the vehicle and the server accepts moves up to about this speed.
   */
  maxSpeed: number;
}

/**
 * Item facts of a target: names the definition format checks against the game's own
 * constants. Since 1.1.0 (ADR 0042 D4).
 */
export interface ItemFacts {
  /**
   * The vanilla armour material names of the target's game version, in lower case (the
   * game's armour material constants, for example `iron` or `turtle_scute`). The
   * `blocks-items.unknown-armor-material` validator checks an `msm:armor` material given by
   * name against this list.
   */
  armorMaterials: readonly string[];
  /**
   * The vanilla compost chance providers of the target, keyed by the chance as the editor
   * shows it (for example `30%`) and valued with the `context_int_provider` id the
   * `minecraft:compostable` component's `layers` field takes. Optional: absent means the
   * target offers no friendly compost chances. Since 1.8.0 (ADR 0060 D4, D8).
   */
  compostProviders?: Record<string, string>;
  /**
   * How the target's vanilla bow and crossbow item definitions show the pull, so a custom bow
   * or crossbow can animate the same way (scaled by its draw speed). Without it they show one
   * model. Since 1.3.0.
   */
  rangedPull?: RangedPullFacts;
  /**
   * The data components (unprefixed ids, for example `enchantments`) whose value names an
   * element or tag of a data pack registry (an enchantment, a jukebox song, a trim material, a
   * mob variant). The runtime can apply such an `msm:components` entry only late, for a fixed
   * list, so the `blocks-items.passthrough-needs-data-pack` validator warns about the others.
   * Since 1.4.0 (ADR 0050).
   */
  dataPackComponents?: readonly string[];
  /**
   * The numbers of each vanilla tool as its tooltip shows them, by tier (`wooden`, `stone`,
   * `copper`, `iron`, `golden`, `diamond`, `netherite`) and tool type (`sword`, `pickaxe`,
   * `axe`, `shovel`, `hoe`, `spear`). The Creator's Stats tab shows them for a tool of a
   * vanilla tier. Since 1.4.0 (ADR 0050).
   */
  vanillaTools?: Readonly<Record<string, Readonly<Record<string, VanillaToolStats>>>>;
  /**
   * Dispense behaviours: what a dispenser does with an item, data since the game made them a data
   * pack registry (the folder {@link TargetFacts.folders}`.dataSince.dispense_behavior`) that an
   * item names in a data component. Absent on a target whose game has no such registry. Since
   * 1.49.0 (ADR 0149 D4).
   *
   * @experimental
   */
  dispenseBehaviours?: DispenseBehaviourFacts;
}

/**
 * The dispense behaviours of a target (ADR 0149 D4): the types a behaviour file's entries take
 * with their settings, the vanilla behaviours, and which vanilla items use which. A behaviour file
 * is a list of entries; the dispenser tries them in order and the first one that can happen does.
 * Since 1.49.0.
 *
 * @experimental
 */
export interface DispenseBehaviourFacts {
  /**
   * The data component (unprefixed id, for example `dispense_behavior`) an item names its
   * behaviour in: a behaviour's id, or a list of entries written in place.
   */
  component: string;
  /** Every behaviour type, in the order of the game's registry (unprefixed ids). */
  types: readonly DispenseBehaviourTypeFacts[];
  /** Every vanilla behaviour, sorted by id. */
  vanilla: readonly VanillaDispenseBehaviourFacts[];
  /**
   * The vanilla behaviour (unprefixed id) of every item that names no other: in the game's own
   * item data each item without a behaviour of its own names it.
   */
  fallback: string;
  /**
   * The vanilla behaviour (unprefixed id) the dropper block uses for every item, where droppers
   * read one; absent where the dropper has no behaviour of its own.
   */
  dropper?: string;
}

/**
 * One dispense behaviour type (ADR 0149 D4). Since 1.49.0.
 *
 * @experimental
 */
export interface DispenseBehaviourTypeFacts {
  /** The type's id without `minecraft:`, for example `shoot_projectile`. */
  id: string;
  /**
   * The settings an entry of this type takes besides `type`, in the schema's order; empty for a
   * type that takes none.
   */
  settings: readonly string[];
  /** The settings of {@link settings} an entry may leave out. */
  optional?: readonly string[];
}

/**
 * One vanilla dispense behaviour and the vanilla items that name it (ADR 0149 D4). Since 1.49.0.
 *
 * @experimental
 */
export interface VanillaDispenseBehaviourFacts {
  /** The behaviour's id without `minecraft:`, for example `filled_bucket`. */
  id: string;
  /** The types of its entries, in order (unprefixed ids). */
  types: readonly string[];
  /**
   * The vanilla items (unprefixed ids) whose component names it, as patterns read in order: a
   * plain id names one item, `*` followed by an ending names every vanilla item whose id ends so,
   * and `!` followed by an id leaves that item out again. Empty for the
   * {@link DispenseBehaviourFacts.fallback} (every other item) and for a behaviour no item names.
   */
  items: readonly string[];
  /** How many vanilla items name it (the patterns over the target's item registry give as many). */
  itemCount: number;
}

/** One vanilla tool's numbers (ADR 0050). Since 1.4.0. */
export interface VanillaToolStats {
  /** Attack damage, the player's base of 1 included. */
  attackDamage: number;
  /** Attacks per second, the player's base of 4 included. */
  attackSpeed: number;
  durability: number;
  /** Mining speed on the blocks it is made for; absent for swords and spears. */
  miningSpeed?: number;
  enchantability: number;
}

/** The pull animation facts of vanilla's `items/bow.json` and `items/crossbow.json`. Since 1.3.0. */
export interface RangedPullFacts {
  /** The boolean property that is true while the item is in use, for example `minecraft:using_item`. */
  usingItem: string;
  bow: {
    /** The numeric property counting use ticks, for example `minecraft:use_duration`. */
    useDuration: string;
    /** The `range_dispatch` scale of vanilla's bow. */
    scale: number;
    /** The thresholds of the `_pulling_1` and `_pulling_2` models. */
    thresholds: readonly [number, number];
  };
  crossbow: {
    /** The numeric pull property, for example `minecraft:crossbow/pull`. */
    pull: string;
    /** The thresholds of the `_pulling_1` and `_pulling_2` models. */
    thresholds: readonly [number, number];
    /** The select property of the loaded charge, for example `minecraft:charge_type`. */
    chargeType: string;
    /** Its cases for an arrow and a firework rocket. */
    arrow: string;
    rocket: string;
  };
}

/**
 * Fabric toolchain versions of a target. Since 0.6.0 (`minecraftDependency` is new in 0.6.0,
 * `gradle` in 0.8.0).
 */
export interface FabricFacts {
  /** Fabric Loader version, for example `0.<minor>.<patch>`. */
  loader: string;
  /** Fabric API version, as published on the Fabric Maven, for example `0.<n>.<n>+<game version>`. */
  api: string;
  /** Fabric Loom (Gradle plugin) version. */
  loom: string;
  /**
   * The version range written as the `minecraft` dependency in `fabric.mod.json`, for example
   * `~<game version>`.
   */
  minecraftDependency: string;
  /**
   * The Gradle version the ejected Java project's wrapper uses, written into
   * `gradle/wrapper/gradle-wrapper.properties` as `gradle-<version>-bin.zip`, for example
   * `<major>.<minor>.<patch>`. It equals the version of the wrapper the host serves with the
   * project. Required since 0.8.0 (ADR 0034).
   */
  gradle: string;
  /**
   * The Fabric API jar as published on Modrinth, for modpack exports that list it as a
   * download (`.mrpack`). The same bytes as on the Fabric Maven. Since 1.3.0 (ADR 0046 D7);
   * a target without it cannot export a `.mrpack`.
   */
  apiModrinth?: ModrinthFileFacts;
}

/**
 * Paper server facts of a target: Paper is a second host of the same Minecraft version, beside
 * Fabric (ADR 0134 D1). Used by the Paper plugin exporter, the Paper runtime's build and the
 * host's local Paper server. A target has them only when PaperMC publishes a STABLE build for its
 * version; PaperMC builds no snapshots. Paper supports only the newest Minecraft version, so a
 * target's pinned build stays downloadable but gets no fixes a few weeks after the next release.
 * Since 1.37.0.
 *
 * @experimental
 */
export interface PaperFacts {
  /**
   * The Maven version of `io.papermc.paper:paper-api` the Paper runtime is compiled against. It
   * names the server build, for example `<game version>.build.<n>-stable`, and ends with
   * `build.<minBuild>-stable`.
   *
   * @experimental
   */
  api: string;
  /**
   * The `api-version` written into an exported plugin's `paper-plugin.yml`, the game version
   * without a patch suffix, for example `<major>.<minor>`.
   *
   * @experimental
   */
  apiVersion: string;
  /**
   * The pinned Paper build: the one the runtime is compiled against, and the one the host and CI
   * download from PaperMC's download service. The Paper runtime refuses an older server build.
   *
   * @experimental
   */
  minBuild: number;
  /**
   * SHA-256 of that build's server jar, as 64 lower-case hex characters, compared before the jar
   * is first run.
   *
   * @experimental
   */
  sha256: string;
}

/**
 * The channel of a NeoForge build: `stable`, or `beta` while NeoForge may still make breaking
 * changes (its version then ends with `-beta`). A host says "NeoForge's test build" for a `beta`
 * one. Since 1.55.0 (ADR 0159 D1).
 *
 * @experimental
 */
export type NeoForgeChannel = 'stable' | 'beta';

/**
 * One launcher's NeoForge component, as read from its metadata service on the date in
 * {@link NeoForgeLaunchersFacts.checked}. Since 1.55.0 (ADR 0159 D6).
 *
 * @experimental
 */
export interface NeoForgeLauncherFacts {
  /**
   * The component uid an instance's `mmc-pack.json` names NeoForge by, for example
   * `net.neoforged`.
   *
   * @experimental
   */
  uid: string;
  /**
   * Whether the launcher's metadata offered the pinned build ({@link NeoForgeFacts.version}) on
   * the date checked. A host refuses this launcher for the target in words when it did not.
   *
   * @experimental
   */
  offersPinned: boolean;
  /**
   * The newest build the metadata offered for this game version when it did not offer the pinned
   * one; absent when it offered none for the version or when it offered the pinned one.
   *
   * @experimental
   */
  newest?: string;
}

/**
 * How the official Minecraft launcher gets NeoForge: the pinned installer
 * ({@link NeoForgeFacts.installer}) run with an argument naming the game folder, which must hold
 * the launcher's profile file. Since 1.55.0 (ADR 0159 D6).
 *
 * @experimental
 */
export interface NeoForgeOfficialLauncherFacts {
  /**
   * The installer's argument that installs the client into a folder, followed by the folder, for
   * example `--install-client`.
   *
   * @experimental
   */
  installClientArgument: string;
  /**
   * The file the game folder must hold for the installer to add its profile, for example
   * `launcher_profiles.json`.
   *
   * @experimental
   */
  profileFile: string;
}

/**
 * The launchers that run a NeoForge instance of a target, each read on one date. Since 1.55.0
 * (ADR 0159 D6).
 *
 * @experimental
 */
export interface NeoForgeLaunchersFacts {
  /**
   * The date the launchers' metadata was read, as `YYYY-MM-DD`.
   *
   * @experimental
   */
  checked: string;
  /** Prism Launcher. @experimental */
  prism: NeoForgeLauncherFacts;
  /** MultiMC. @experimental */
  multimc: NeoForgeLauncherFacts;
  /** PolyMC, whose uid differs from Prism's and MultiMC's. @experimental */
  polymc: NeoForgeLauncherFacts;
  /** The official launcher, through the pinned installer. @experimental */
  official: NeoForgeOfficialLauncherFacts;
}

/**
 * GeckoLib's NeoForge build of a target, as published on Modrinth. Since 1.55.0 (ADR 0159 D5).
 *
 * @experimental
 */
export interface NeoForgeGeckolibFacts {
  /**
   * GeckoLib's version, for example `<major>.<minor>.<patch>`.
   *
   * @experimental
   */
  version: string;
  /**
   * Modrinth's `version_type` of the build: `release`, or GeckoLib's own test builds `beta` and
   * `alpha`.
   *
   * @experimental
   */
  channel: 'release' | 'beta' | 'alpha';
  /**
   * GeckoLib's mod id, the key of its `[[dependencies.<mod id>]]` entry in `neoforge.mods.toml`.
   *
   * @experimental
   */
  modId: string;
  /**
   * The Maven version range written as that dependency's `versionRange`, for example
   * `[<version>,)`.
   *
   * @experimental
   */
  dependency: string;
  /**
   * The jar as published on Modrinth.
   *
   * @experimental
   */
  file: ModrinthFileFacts;
}

/**
 * NeoForge facts of a target, loaded by {@link Target.loadNeoForgeFacts}: NeoForge is a third host
 * of the same Minecraft version, beside Fabric and Paper (ADR 0159 D1). Used by the NeoForge
 * content jar exporter, the NeoForge runtime's build, the host's NeoForge instances and its local
 * NeoForge server. A target has them only when NeoForge publishes a build for its version; a
 * `beta` build may be pinned when no stable one exists, and the host says so. Since 1.55.0.
 *
 * @experimental
 */
export interface NeoForgeFacts {
  /**
   * The pinned NeoForge build, for example `<mc minor>.<mc patch>.<build>` or
   * `<mc major>.<mc minor>.<mc patch>.<build>-beta`.
   *
   * @experimental
   */
  version: string;
  /**
   * The pinned build's channel; `beta` exactly when {@link NeoForgeFacts.version} ends with
   * `-beta`.
   *
   * @experimental
   */
  channel: NeoForgeChannel;
  /**
   * Where NeoForge is published: the Maven repository and the coordinates of its artifact,
   * `<group>:<artifact>:<version>`.
   *
   * @experimental
   */
  maven: {
    /** The repository's URL. @experimental */
    repository: string;
    /** The group id, for example `net.neoforged`. @experimental */
    group: string;
    /** The artifact id, for example `neoforge`. @experimental */
    artifact: string;
  };
  /**
   * The Gradle plugin the NeoForge runtime and an ejected project build with.
   *
   * @experimental
   */
  buildTool: {
    /** The plugin's id, for example `net.neoforged.moddev`. @experimental */
    pluginId: string;
    /** Its version. @experimental */
    version: string;
  };
  /**
   * The ranges written into an exported jar's `META-INF/neoforge.mods.toml`, in Maven range
   * syntax.
   *
   * @experimental
   */
  modsToml: {
    /** The `minecraft` dependency's `versionRange`, for example `[<mc>,<next>)`. @experimental */
    minecraft: string;
    /** The `neoforge` dependency's `versionRange`, from the pinned build up. @experimental */
    neoforge: string;
    /** A content jar's `loaderVersion` (its `lowcodefml` loader), for example `[1,)`. @experimental */
    loaderVersion: string;
  };
  /**
   * The pinned build's installer jar, which installs a server (and, for the official launcher, a
   * client): its download URL, SHA-256 as 64 lower-case hex characters, compared before the jar is
   * first run, and its size in bytes.
   *
   * @experimental
   */
  installer: {
    /** @experimental */
    url: string;
    /** @experimental */
    sha256: string;
    /** @experimental */
    bytes: number;
  };
  /**
   * The launchers that run a NeoForge instance, read on one date.
   *
   * @experimental
   */
  launchers: NeoForgeLaunchersFacts;
  /**
   * GeckoLib's NeoForge build; absent when GeckoLib has none for the version.
   *
   * @experimental
   */
  geckolib?: NeoForgeGeckolibFacts;
  /**
   * `true` when NeoForge for the version draws a project liquid that behaves like water or lava
   * with Minecraft's own water or lava pictures, not the liquid's own pictures and colour (it
   * takes NeoForge's water or lava fluid type there, whose look is NeoForge's); absent or `false`
   * when every project liquid keeps its own look. A liquid that behaves like neither keeps its
   * own look either way. A fluid kind says so with {@link ElementKind.neoforgeNote}. Since 1.57.0.
   *
   * @experimental
   */
  vanillaFluidLooks?: boolean;
  /**
   * The FancyModLoader version under the pinned build, for the record (nothing reads it).
   *
   * @experimental
   */
  fml: string;
}

/** One file of a Modrinth project version. Since 1.3.0 (ADR 0046). */
export interface ModrinthFileFacts {
  /** The Modrinth version id (8 characters). */
  versionId: string;
  /** The file's name, for example `fabric-api-<version>.jar`. */
  fileName: string;
  /** Its `https://cdn.modrinth.com/` download URL. */
  url: string;
  /** SHA-1 as 40 lower-case hex characters. */
  sha1: string;
  /** SHA-512 as 128 lower-case hex characters. */
  sha512: string;
  /** Size in bytes. */
  size: number;
}

/**
 * GeckoLib facts of a target: the GeckoLib build the content jar depends on and nests for
 * animated entities. Since 0.7.0 (ADR 0030).
 */
export interface GeckolibFacts {
  /** GeckoLib version, for example `<major>.<minor>.<patch>`. */
  version: string;
  /** GeckoLib's mod id, written as the key of its entry in `fabric.mod.json` `depends`. */
  modId: string;
  /** The version range written into `fabric.mod.json` `depends`, for example `>=<version>`. */
  dependency: string;
  /**
   * The jar's file name, used as the nested jar's name under `META-INF/jars/`, for example
   * `geckolib-fabric-<game version>-<version>.jar`.
   */
  fileName: string;
  /** Where the host downloads the jar from. */
  url: string;
  /** SHA-512 of the jar as 128 lower-case hex characters, checked after download. */
  sha512: string;
  /** The Modrinth version id of this build, for the Modrinth Maven and the Modrinth API. */
  modrinthVersionId?: string;
}

/**
 * One block, item or entity definition handed to a {@link JavaProjectGenerator}. Since 0.8.0
 * (ADR 0034).
 */
export interface DefinitionInput {
  /** The definition's id as a resource location, for example `<namespace>:ruby_ore`. */
  id: string;
  /**
   * The definition file's path in the content jar, for example
   * `msm/<namespace>/block/ruby_ore.json`.
   */
  path: string;
  /** The parsed definition (runtime definition format 1), as the content jar holds it. */
  definition: JsonObject;
}

/**
 * Everything a {@link JavaProjectGenerator} needs to write one ejected Java project. Built by
 * the `java-project` exporter from the lowered output files. Since 0.8.0 (ADR 0034).
 */
export interface JavaProjectInput {
  /** The mod id, taken from the project's `fabric.mod.json`. */
  modId: string;
  /** The Java package of the generated sources, derived by the exporter, for example `com.example.ruby`. */
  javaPackage: string;
  /** The simple name of the generated mod initialiser class, for example `RubyMod`. */
  modClassName: string;
  /** Block definitions (`msm/<namespace>/block/*.json`), in a stable order. */
  blocks: DefinitionInput[];
  /** Item definitions (`msm/<namespace>/item/*.json`), in a stable order. */
  items: DefinitionInput[];
  /** Entity definitions (`msm/<namespace>/entity/*.json`), in a stable order. */
  entities: DefinitionInput[];
  /**
   * Status effect definitions (`msm/<namespace>/effect/*.json`), in a stable order. Optional:
   * absent means the same as an empty array, so generators written for earlier versions
   * and hosts that do not set it keep working. Since 1.6.0 (ADR 0055).
   */
  effects?: DefinitionInput[];
  /**
   * The sound event keys the project's resource pack defines, namespaced (for example
   * `<namespace>:<key>`), sorted, without the `minecraft` namespace, collected from every
   * `assets/<namespace>/sounds.json`. Generators that emit Java register one sound event per
   * key. Optional: absent means the same as an empty array, so generators written for earlier
   * versions and hosts that do not set it keep working. Since 1.7.0 (ADR 0057).
   */
  soundEvents?: string[];
  /**
   * The project's biome addition definitions (`msm/<namespace>/biome_addition/*.json`), in a
   * stable order, for generators that emit the `BiomeModifications` calls. Optional: absent
   * means the same as an empty array, so generators written for earlier versions and hosts
   * that do not set it keep working. Since 1.8.0 (ADR 0060).
   */
  biomeAdditions?: DefinitionInput[];
  /**
   * The project's loot addition definitions (`msm/<namespace>/loot_addition/*.json`), in a
   * stable order, for generators that emit the loot table `MODIFY` listener. Optional: absent
   * means the same as an empty array. Since 1.8.0 (ADR 0060).
   */
  lootAdditions?: DefinitionInput[];
  /**
   * The project's potion definitions (`msm/<namespace>/potion/*.json`), in a stable order, for
   * generators that register potions. Optional: absent means the same as an empty array.
   * Since 1.9.0 (ADR 0063 D7).
   */
  potions?: DefinitionInput[];
  /**
   * The project's particle definitions (`msm/<namespace>/particle/*.json`), in a stable order,
   * for generators that register particle types and their client providers. Optional: absent
   * means the same as an empty array. Since 1.14.0 (ADR 0080 D11).
   */
  particles?: DefinitionInput[];
  /**
   * The project's command definitions (`msm/<namespace>/command/*.json`), in a stable order,
   * for generators that register the commands with Brigadier. Optional: absent means the same
   * as an empty array. Since 1.18.0 (ADR 0096 D6).
   */
  commands?: DefinitionInput[];
  /**
   * The project's creative tab definitions (`msm/<namespace>/creative_tab/*.json`), in a stable
   * order, for generators that register the tabs and list their members. Optional: absent means
   * the same as an empty array. Since 1.18.0 (ADR 0096 D6).
   */
  creativeTabs?: DefinitionInput[];
  /**
   * The project's rules for vanilla blocks (`msm/<namespace>/vanilla_block_rules/*.json`), in a
   * stable order, for generators that register the strip, flatten, till, wax, age and burn pairs
   * on vanilla blocks. Optional: absent means the same as an empty array. Since 1.20.0 (ADR 0105
   * D4, ADR 0112 D3).
   */
  vanillaBlockRules?: DefinitionInput[];
  /**
   * The project's villager profession definitions (`msm/<namespace>/villager_profession/*.json`),
   * in a stable order, for generators that register the job site points of interest and the
   * professions. Optional: absent means the same as an empty array. Since 1.20.0 (added
   * 2026-11-22 within 1.20.0; ADR 0098 D5, ADR 0112 D3).
   */
  villagerProfessions?: DefinitionInput[];
  /**
   * The project's fluid definitions (`msm/<namespace>/fluid/*.json`), in a stable order, for
   * generators that register the fluids with their liquid blocks, buckets, mixing rules,
   * cauldrons and bottles. Optional: absent means the same as an empty array. Since 1.20.0 (added
   * 2026-11-22 within 1.20.0; ADR 0099 D4, ADR 0108, ADR 0112 D3).
   */
  fluids?: DefinitionInput[];
  /**
   * The project's villager type definitions (`msm/<namespace>/villager_type/*.json`), in a stable
   * order, for generators that register the types and their biomes. Optional: absent means the
   * same as an empty array. Since 1.20.0 (added 2026-11-22 within 1.20.0; ADR 0107, ADR 0112 D3).
   */
  villagerTypes?: DefinitionInput[];
  /**
   * The project's game rule definitions (`msm/<namespace>/game_rule/*.json`), in a stable order.
   * Optional: absent means the same as an empty array. Since 1.20.0 (added 2026-11-22 within
   * 1.20.0; ADR 0111 D5, ADR 0112 D3).
   */
  gameRules?: DefinitionInput[];
  /**
   * The project's statistic definitions (`msm/<namespace>/stat/*.json`), in a stable order.
   * Optional: absent means the same as an empty array. Since 1.20.0 (added 2026-11-22 within
   * 1.20.0; ADR 0111 D6, ADR 0112 D3).
   */
  stats?: DefinitionInput[];
  /**
   * The project's screen definitions (`msm/<namespace>/screen/*.json`), in a stable order, for
   * the containers and machines that open a screen of their own. Optional: absent means the same
   * as an empty array. Since 1.39.0 (added 2026-12-07 within 1.39.0; ADR 0142 D2, D10; B1014b).
   *
   * @experimental
   */
  screens?: DefinitionInput[];
  /** `true` when the project has entities and the target has {@link TargetFacts.geckolib} facts. */
  geckolib: boolean;
}

/**
 * One text file a {@link JavaProjectGenerator} writes. Since 0.8.0 (ADR 0034).
 */
export interface GeneratedFile {
  /** Path relative to the ejected project's root, with `/` separators, for example `src/main/java/<package path>/RubyMod.java`. */
  path: string;
  /** The file's contents as UTF-8 text. */
  contents: string;
}

/**
 * Generates the version-specific Java sources and resources of an ejected project (the
 * `java-project` exporter, ADR 0033). The generated Java names one Minecraft version's
 * classes, so the generator is a target fact. Since 0.8.0 (ADR 0034).
 */
export interface JavaProjectGenerator {
  /**
   * Generates the Java sources and resources of the ejected project. Pure and deterministic:
   * the same input always yields the same files in the same order.
   *
   * @param input - The mod's identity and its parsed definitions.
   * @returns The generated files, relative to the project root.
   * @throws Error - When a definition cannot be generated; the message names the definition.
   *   The exporter reports it as `export.java-generation-failed` and writes nothing.
   */
  generate(input: JavaProjectInput): GeneratedFile[];
}

/**
 * A source a screen's progress bar reads (ADR 0142 D2): `progress`, the work done on the current
 * recipe out of the work it needs; `fuel`, the burn time left out of the fuel's burn time. Both
 * reach the client as container data. Since 1.39.0.
 *
 * @experimental
 */
export type ClientScreenBarSource = 'progress' | 'fuel';

/**
 * A width and a height in GUI pixels (ADR 0142 D2). Since 1.39.0.
 *
 * @experimental
 */
export interface ClientScreenSize {
  /** Width in GUI pixels. */
  readonly width: number;
  /** Height in GUI pixels. */
  readonly height: number;
}

/**
 * A grid of slots and the place of its top-left slot, in GUI pixels from the screen's top-left
 * corner (ADR 0142 D2). A slot's place is the top-left of its 16 by 16 item area. Since 1.39.0.
 *
 * @experimental
 */
export interface ClientSlotGridFacts {
  /** Slots in a row. */
  readonly columns: number;
  /** Rows of slots. */
  readonly rows: number;
  /** Left edge of the first slot. */
  readonly x: number;
  /** Top edge of the first slot. */
  readonly y: number;
}

/**
 * What a project screen may be and where the player's own slots go by default (ADR 0142 D2, D11;
 * plan brief B1002, from the B1000 spike). The same on both built-in targets. Since 1.39.0.
 *
 * @experimental
 */
export interface ClientScreenFacts {
  /** The largest background a screen may have (256 by 256). */
  readonly maxSize: ClientScreenSize;
  /** The default screen size the player inventory places below assume (176 by 166). */
  readonly defaultSize: ClientScreenSize;
  /** The distance between two slots' places in a row or a column, in GUI pixels (18). */
  readonly slotSize: number;
  /** The player's 27 inventory slots: 9 by 3 at (8, 84) in the default size. */
  readonly playerInventory: ClientSlotGridFacts;
  /** The player's 9 hotbar slots: 9 by 1 at (8, 142) in the default size. */
  readonly hotbar: ClientSlotGridFacts;
  /** The sources a progress bar may read. */
  readonly barSources: readonly ClientScreenBarSource[];
  /** The most slots of the block's own a screen may have, the player's not counted (54). */
  readonly maxSlots: number;
  /**
   * The range of one container data value on the wire: the game sends each as a signed 16-bit
   * number (B1000 CS6: 70000 arrived as 4464), so a bar's value and its maximum stay inside it.
   */
  readonly dataValues: { readonly min: number; readonly max: number };
}

/**
 * What a block may show on itself (ADR 0142 D4; the `msm:display` component). Since 1.39.0.
 *
 * @experimental
 */
export interface ClientDisplayFacts {
  /** The most items one block shows (9). */
  readonly maxItems: number;
  /**
   * Shown items in view past which the Studio warns (200; B1000 CS9 measured each shown item at
   * 0.03 to 0.06 ms a frame on software GL). A warning only: how many blocks are in view is not
   * in the project's files.
   */
  readonly warnItemsInView: number;
}

/**
 * Whether a target draws a project fluid's own fog (ADR 0142 D5): `own`, the fluid's colour and
 * distances, by the runtime's one client Mixin; `none`, the fog of the vanilla fluid it behaves
 * like. Since 1.39.0.
 *
 * @experimental
 */
export type ClientFluidFog = 'own' | 'none';

/**
 * An arm's rotation in radians about x, y and z (ADR 0142 D6). Since 1.39.0.
 *
 * @experimental
 */
export interface ClientArmRotation {
  /** Added to the head's pitch, in radians. */
  readonly x: number;
  /** Added to the head's yaw, in radians. */
  readonly y: number;
  /** Used as it is, in radians (the idle sway at age 0). */
  readonly z: number;
}

/**
 * Items in mobs' hands (ADR 0142 D6; B1000 CS13 to CS16). Since 1.39.0.
 *
 * @experimental
 */
export interface ClientHeldItemFacts {
  /**
   * The fixed aiming pose a mob takes while it charges a bow or crossbow and has no `aim`
   * animation: vanilla's bow-and-arrow arms as observed on the skeleton (B1000 CS16), the same
   * aggressive or not. Each arm's x is the head's pitch plus `x`, its y the head's yaw plus `y`,
   * its z `z`.
   */
  readonly aimPose: { readonly right: ClientArmRotation; readonly left: ClientArmRotation };
  /**
   * The item model properties that follow a mob using an item, so a pulled bow and a charging
   * crossbow draw by themselves (B1000 CS14, CF21): ids as item definitions name them.
   */
  readonly itemProperties: readonly string[];
}

/**
 * Particle emitters on the client (ADR 0142 D8). Since 1.39.0.
 *
 * @experimental
 */
export interface ClientEmitterFacts {
  /**
   * The most particles all emitters together spawn on one client in a tick (250; B1000 CS20:
   * vanilla holds about 16,000 live particles and 500 a tick took three quarters of them).
   */
  readonly maxPerTick: number;
}

/**
 * The strength curve of the portal overlay as vanilla draws it (B1000 CS18). Since 1.39.0.
 *
 * @experimental
 */
export interface ClientPortalCurve {
  /** What the strength gains each tick the player stands in the portal (0.0125). */
  readonly risePerTick: number;
  /** What the strength loses each tick after the player leaves (0.05). */
  readonly fallPerTick: number;
  /** The highest strength (0.8 as measured; verify at implementation). */
  readonly max: number;
}

/**
 * What a project portal's `travel.overlay` object may replace (ADR 0142 D9; B1000 CS18, CS19).
 * Since 1.39.0.
 *
 * @experimental
 */
export interface ClientPortalOverlayFacts {
  /** Whether the overlay's picture can be the project's own. */
  readonly picture: boolean;
  /** Whether the entry sound can be the project's own. */
  readonly sound: boolean;
  /** Whether the screen's wobble can be turned off. */
  readonly wobble: boolean;
  /** The strength curve the runtime draws the picture by. */
  readonly curve: ClientPortalCurve;
}

/**
 * Client facts of a target (ADR 0142 D11; plan brief B1002): what the client batch's screens,
 * block displays, fluid fog, held items, particle emitters and portal overlay read, as the B1000
 * spike measured them on this version's client (`docs/reference/spikes/b1000/README.md`,
 * "ClientFacts numbers"), plus MSM's own limits. Since 1.39.0.
 *
 * @experimental
 */
export interface ClientFacts {
  /** Project screens (ADR 0142 D2). */
  readonly screens: ClientScreenFacts;
  /** What a block shows (ADR 0142 D4). */
  readonly displays: ClientDisplayFacts;
  /** Whether a project fluid's own fog is drawn (ADR 0142 D5). */
  readonly fluidFog: ClientFluidFog;
  /** Items in mobs' hands and the aiming pose (ADR 0142 D6). */
  readonly heldItems: ClientHeldItemFacts;
  /** Particle emitters (ADR 0142 D8). */
  readonly emitters: ClientEmitterFacts;
  /** A portal's own overlay and entry sound (ADR 0142 D9). */
  readonly portalOverlay: ClientPortalOverlayFacts;
}

/**
 * Whether a target describes a released game version or a snapshot. Snapshot targets are shown
 * with a badge and are never the default for new projects. Since 1.0.0.
 */
export type TargetChannel = 'release' | 'snapshot';

/**
 * One Minecraft version's facts as plain data: what every plugin-facing function
 * ({@link ElementKind.lower}, {@link ProjectValidator.validate}, templates, starters and
 * examples) receives. Hosts and exporters work with the full {@link Target}, which adds the
 * hooks. Since 1.0.0 (these fields were on `Target` before).
 *
 * This interface is the documented home of every target data field.
 */
export interface TargetFacts {
  /** Target id: `mc-` followed by the Minecraft version, such as `mc-<version>`. */
  id: string;
  /** The Minecraft version this target describes, as the game names it. */
  mcVersion: string;
  /**
   * `release` for a released game version, `snapshot` for a development snapshot. Snapshot
   * targets are shown with a badge and are never the default for new projects. Since 1.0.0.
   */
  channel: TargetChannel;
  /**
   * `older` for an older line of Minecraft that the host keeps beside the current versions
   * because a user asked for it (ADR 0158 D3); absent for a current version. An older target's
   * {@link channel} stays `release`, but it is never the default for new projects, it is listed
   * after the current targets, and a host labels it as an older version. A host may keep an
   * older target's facts out of its start-up bundle and load them when a project or a choice
   * names it. Since 1.54.0.
   *
   * @experimental
   */
  support?: 'older';
  /** The Java feature release the game requires, for example `25`. */
  java: number;
  /** Resource pack and data pack formats written into `pack.mcmeta`. */
  packFormats: {
    /** Resource pack format. */
    resource: PackFormat;
    /** Data pack format. */
    data: PackFormat;
  };
  /** SpyglassMC/vanilla-mcdoc commit sha (40 hex chars). */
  mcdocRef: string;
  /**
   * misode/mcmeta version prefix; refs are `${mcmetaRef}-summary` and
   * `${mcmetaRef}-registries`.
   */
  mcmetaRef: string;
  /**
   * Vanilla folder names for resource packs and data packs, so lowering never hard-codes
   * them.
   */
  folders: {
    /**
     * Folder names under `assets/<namespace>/`, keyed by {@link ResourceFolderKey}.
     * `sounds_file` is a file name (directly under `assets/<namespace>/`), not a folder.
     */
    resource: Readonly<Record<ResourceFolderKey, string>>;
    /**
     * Folder names under `data/<namespace>/`, keyed by {@link DataFolderKey}. Every value is
     * a single path segment; `tags` is the parent of the per-registry tag folders and
     * `worldgen` the parent of the world generation registry folders.
     */
    data: Readonly<Record<DataFolderKey, string>>;
    /**
     * Folder names under `data/<namespace>/` of the data pack folders only some targets have,
     * keyed by {@link VersionedDataFolderKey}. A key is present only on a target whose game reads
     * that folder; absent (or the whole record absent) means the target's game has no such
     * folder, and a kind that writes there lowers to no file and says so. Every value is a single
     * path segment. Since 1.49.0 (ADR 0149 D4).
     *
     * @experimental
     */
    dataSince?: Readonly<Partial<Record<VersionedDataFolderKey, string>>>;
    /**
     * Data pack paths this target's game reads under another name: each key is the path under
     * `data/<namespace>/` that the current versions read (and that lowering writes), each value
     * the path this target's game reads instead, such as `worldgen/<name>` to
     * `worldgen/configured_<name>`. A path may have several segments; a tag folder is listed with
     * its own entry (`tags/worldgen/<name>`). The host moves every lowered file whose path under
     * `data/<namespace>/` starts with a key (a whole segment at a time) to the value before
     * validation and export, and its schema lookup honours the rename, so the file keeps its kind.
     * Absent on a target that renames nothing, which is
     * every current target. Since 1.54.0 (ADR 0158 A4).
     *
     * @experimental
     */
    dataRenamed?: Readonly<Record<string, string>>;
  };
  /**
   * The game's data version (the world and NBT format version), written as `DataVersion`
   * into structure template and schematic files. Required since 0.5.0.
   */
  dataVersion: number;
  /** World generation facts. Required since 0.5.0. */
  worldgen: WorldgenFacts;
  /**
   * Fabric toolchain versions, used by the content jar exporter and the Java eject. Optional,
   * since a future non-Fabric target may lack it; every MSM target from Phase 4 sets it.
   */
  fabric?: FabricFacts;
  /**
   * Paper server facts, used by the Paper plugin exporter and the host's local Paper server.
   * Optional: a target has them only when PaperMC publishes a STABLE build for its version
   * (never for a snapshot); the Paper exporter refuses a target without them. Paper is a second
   * host of the target, not a new target (ADR 0134 D1). Since 1.37.0.
   *
   * @experimental
   */
  paper?: PaperFacts;
  /**
   * The channel of NeoForge's pinned build for this target, when NeoForge publishes one: all a
   * host needs at start-up to say whether the target runs on NeoForge, and "NeoForge's test
   * build" for a `beta` one. The facts themselves load with {@link Target.loadNeoForgeFacts}, which
   * a target sets exactly when it sets this. Absent: NeoForge has no build for the version, and a
   * host says so in words. NeoForge is a third host of the target, not a new target (ADR 0159 D1).
   * Since 1.55.0.
   *
   * @experimental
   */
  neoforge?: NeoForgeChannel;
  /**
   * GeckoLib facts, used by the content jar exporter and the host's GeckoLib download when a
   * project has animated entities. Optional, since a target may lack a GeckoLib build; the
   * exporter reports a problem when a project with entities is exported for such a target.
   * A {@link GeckolibFacts} object since 0.7.0 (a version string before).
   */
  geckolib?: GeckolibFacts;
  /**
   * Item facts, such as the vanilla armour material names. Optional: a target without them
   * skips the checks that need them. Since 1.1.0 (ADR 0042 D4).
   */
  items?: ItemFacts;
  /**
   * Block facts: the set type and wood type names block families take, (since 1.12.0) the
   * container sounds and machine recipe types, and (since 1.13.0) the portal looks. Optional: a target without them skips the checks
   * that need them. Since 1.10.0 (ADR 0067 D9).
   */
  blocks?: BlockFacts;
  /**
   * Entity facts: the projectile item ids ranged mobs may fire and the saddle tag mounts join.
   * Optional: a target without them skips the checks that need them. Since 1.11.0 (ADR 0070 D7,
   * ADR 0071 D4).
   */
  entities?: EntityFacts;
  /**
   * Particle facts: the vanilla particle types that take options and the resource pack folders
   * of particle descriptions and pictures. Optional: a target without them skips the checks that
   * need them, and an external plugin reading them must handle their absence. Since 1.14.0
   * (ADR 0080 D9).
   */
  particles?: ParticleFacts;
  /**
   * Facts for testing a project in the game: the test world's game rules and the data folders
   * read only when a world loads. Optional: a target without them cannot drive the host's Play
   * and Reload, and an external plugin reading them must handle their absence. Since 1.15.0
   * (ADR 0084 D10).
   */
  dev?: DevFacts;
  /**
   * Control facts: the key names, vanilla's default bindings, the keyboard and mouse code
   * tables and the runtime's own vehicle keys. Optional: a target without them skips the checks
   * that need them, and an external plugin reading them must handle their absence. Since 1.16.0
   * (ADR 0088 D9).
   */
  controls?: ControlFacts;
  /**
   * Vehicle facts: the movement modes and the speed cap. Optional: a target without them skips
   * the checks that need them. Since 1.16.0 (ADR 0090 D13).
   */
  vehicles?: VehicleFacts;
  /**
   * Command facts: the vanilla command names and the parsers behind MSM's argument types.
   * Optional: a target without them skips the checks that need them, and an external plugin
   * reading them must handle their absence. Since 1.17.0 (ADR 0096 D6).
   */
  commands?: CommandFacts;
  /**
   * Game rule facts: the kinds and categories a project game rule may take and vanilla's own
   * rule names. Optional: a target without them skips the checks that need them. Since 1.20.0
   * (ADR 0111 D5, D8).
   */
  gameRules?: GameRuleFacts;
  /**
   * Statistic facts: the formatters a project statistic may use, its scoreboard criterion and
   * vanilla's own custom statistics. Optional: a target without them skips the checks that need
   * them. Since 1.20.0 (ADR 0111 D6, D8).
   */
  stats?: StatFacts;
  /**
   * World facts: the structure placements, the void biome, the floating-island noise settings,
   * the `fixed_placement` shape and the first-join criterion the game kits lower against.
   * Optional: a target without them skips the checks that need them, and an external plugin
   * reading them must handle their absence. Since 1.22.0 (ADR 0113 D8).
   */
  worlds?: WorldFacts;
  /**
   * Scoreboard facts: objective criteria, display slots, render types, number formats, team
   * colours and the team options' values. Optional: a target without them skips the checks that
   * need them. Since 1.22.0 (ADR 0113 D8).
   */
  scoreboard?: ScoreboardFacts;
  /**
   * The sixteen dye colours as the game draws them on banners and shields: dye name (as in
   * {@link BlockFacts.dyeColours}, without a namespace) to `#rrggbb` in lower case, the colour a
   * white pattern layer is multiplied by. Measured on screen (ADR 0121 D5, the B619 spike, 3S6),
   * because not every version has an accessor for it. Optional: a target without it leaves a
   * view that needs the values to say so, and an external plugin reading it must handle its
   * absence. Since 1.25.0.
   */
  dyes?: Readonly<Record<string, string>>;
  /**
   * The exact JSON forms the game types write into data pack files (ADR 0132, measured by the
   * B720 spike): advancement criteria, the loot condition that tests an entity's type and a loot
   * entry. A JSON string whose whole text is `<name>` is a placeholder the lowering replaces
   * with a JSON value (a string, or a whole object such as the filled `entity_is_type`); nothing
   * else is added, so a form that changes between versions changes here only. On every
   * built-in target an advancement's `entity` or `killing_entity` condition is one loot
   * condition, not a list, and an entity predicate is a map keyed by sub-predicate type; a
   * wrong form stops the server loading the whole data pack. Optional: a target without them
   * cannot lower the game types, and an external plugin reading them must handle their absence.
   * Since 1.27.0.
   */
  dataForms?: Readonly<Record<DataFormName, Json>>;
  /**
   * How Minecraft changed since {@link Target.previous} (ADR 0136 D2): the generated and curated
   * change set a target's migration and the host's upgrade report read. Absent on a target with
   * no previous target or whose change set is not written yet. Since 1.29.0. Since 1.54.0 a target
   * whose set is large gives {@link Target.loadChanges} instead; a target has one or the other,
   * never both.
   */
  changes?: TargetChangeSet;
  /**
   * Redstone facts (ADR 0138 D3): every number and block state property a signal engine reads,
   * as the B900 spike measured them on this version's dedicated server. Optional: a target
   * without them has no redstone in the preview, and an external plugin reading them must
   * handle their absence. Since 1.35.0.
   *
   * @experimental
   */
  redstone?: RedstoneFacts;
  /**
   * Client facts (ADR 0142 D11): what project screens, block displays, a fluid's own fog, items
   * in mobs' hands, particle emitters and a portal's own overlay may do, as the B1000 spike
   * measured them on this version's client. Optional: a target without them leaves the client
   * batch's views and checks that need them out, and an external plugin reading them must handle
   * their absence. Since 1.39.0.
   *
   * @experimental
   */
  client?: ClientFacts;
  /**
   * How `place template` behaves on the target's game (ADR 0145 A3): the same facts as
   * {@link BuildingFacts.placeTemplate}, given here as plain data so that a kind's lowering,
   * which sees only these facts and never {@link Target.loadBuildingFacts}, can read them. A
   * building's functions are written from them (the template entries a tick part, the chunks one
   * `forceload add` takes, the turn maps). Optional: a target without them cannot lower a
   * building, and the lowering says so. Since 1.45.0.
   *
   * @experimental
   */
  placeTemplate?: PlaceTemplateFacts;
}

/**
 * The names of the JSON forms in {@link TargetFacts.dataForms} (ADR 0132):
 *
 * - `entity_is_type`: the loot condition "this entity is of type `<entity_type>`", which fills
 *   `<entity_condition>` below;
 * - `player_killed_entity`: the advancement criterion that fires for a player who kills an
 *   entity matching `<entity_condition>` (the killer's reward runs as the killer);
 * - `consume_item_with_data`: the criterion that fires when a player finishes eating or drinking
 *   an `<item>` whose `minecraft:custom_data` matches `<custom_data>` (SNBT text);
 * - `player_head_of_this`: a loot entry giving the player head of the entity the loot is made
 *   for (`this`).
 *
 * Since 1.27.0.
 *
 * Since 1.33.0 also the forms batch 2's game types and stories write, each loaded and fired on a
 * dedicated server of both built-in targets by the B740 spike:
 *
 * - `player_has_advancement`: the loot condition "this player has these advancements"
 *   (`minecraft:type_specific/player`; `<advancements>` is an object of advancement ids to
 *   `true`), a story step's guard (K30: a parent does not gate its child);
 * - `player_hurt_by_team`: the criterion that fires for a player hurt by an entity on `<team>`,
 *   directly or by its arrow (K22, a hider found by a hit);
 * - `player_killed_by_projectile`: `player_killed_entity` with the killing blow's
 *   `#minecraft:is_projectile` tag `<expected>` (`true` or `false`), so a bow kill is told from
 *   a knife kill (K24);
 * - `player_interacted_with_tagged`: the criterion that fires when a player who passes
 *   `<player_condition>` (such as a filled `player_has_advancement`) uses an entity whose data
 *   matches `<entity_nbt>` (SNBT text such as `{Tags:["ns.anna"]}`; K30, talking to a story's
 *   person);
 * - `player_in_box`: the criterion that fires for a player inside a box (`location` with a
 *   position box: `<x>`, `<y>` and `<z>` are each `{min, max}`) who has `<advancements>` as in
 *   `player_has_advancement` (K30, a story step's place with its guard).
 *
 * Since 1.34.0 also the dialog parts batch 3's games and main lobby write, each loaded and used
 * on a dedicated server of both built-in targets by the B880 spike (K38 and K45; a dialog's
 * button runs `/trigger`, which must be enabled for the player first, K28):
 *
 * - `dialog_command_button`: a `minecraft:multi_action` dialog's action that runs `<command>`
 *   (such as a filled `trigger_set` form: one button a kit or a game), with the label `<label>`
 *   (a text component);
 * - `dialog_choice_input`: a `minecraft:single_option` input keyed `<key>` with the label
 *   `<label>` and the list `<options>` of filled `dialog_choice_option`s (a vote's games);
 * - `dialog_choice_option`: one entry of that list, `<id>` the value written into the template
 *   and `<display>` its text component (`initial: true` may be added to one entry);
 * - `dialog_template_button`: an action of type `minecraft:dynamic/run_command` that runs
 *   `<template>`, a command with `$(<key>)` where an input's value goes (such as
 *   `trigger <objective> set $(choice)`), with the label `<label>`.
 */
export type DataFormName =
  | 'entity_is_type'
  | 'player_killed_entity'
  | 'consume_item_with_data'
  | 'player_head_of_this'
  | 'player_has_advancement'
  | 'player_hurt_by_team'
  | 'player_killed_by_projectile'
  | 'player_interacted_with_tagged'
  | 'player_in_box'
  | 'dialog_command_button'
  | 'dialog_choice_input'
  | 'dialog_choice_option'
  | 'dialog_template_button';

/**
 * Why a full block is not one of {@link BuildingBlockFacts.blocks}: `block_entity` (it has a
 * block entity), `glows` (it gives light), `falls` (it falls when nothing is under it),
 * `needs_support` (it drops when nothing holds it), `burns_out` (it becomes another block by
 * itself over time, as coral dies out of water and copper weathers) or `not_obtainable` (a
 * silk touch pickaxe does not give the block in survival). Since 1.44.0.
 *
 * @experimental
 */
export type BuildingBlockLeftOutReason =
  | 'block_entity'
  | 'glows'
  | 'falls'
  | 'needs_support'
  | 'burns_out'
  | 'not_obtainable';

/**
 * The full blocks a building may be made of when its blocks are chosen by colour (ADR 0145
 * D5's **Building blocks**), measured on the target's game. A full block is one that fills its
 * cube and lets no sky light in. Since 1.44.0.
 *
 * @experimental
 */
export interface BuildingBlockFacts {
  /** The namespaced block ids a building may use, sorted. */
  blocks: readonly string[];
  /** Every other full block of the target, by namespaced id, with the reason it is left out. */
  leftOut: Readonly<Record<string, BuildingBlockLeftOutReason>>;
}

/**
 * What the target's game made of one field of an old block entity when it was asked.
 * Since 1.44.0.
 *
 * @experimental
 */
export interface LegacyBlockEntityField {
  /** The old value the game was given, as SNBT. */
  from: string;
  /**
   * The members of today's block entity that differ because of the old value, as the SNBT of a
   * compound (the key may be another one, and one old field may become several); `null` when
   * nothing differs: the field is gone, went into the block's state, or holds what the game
   * writes anyway.
   */
  to: string | null;
  /** The block's state, when the field changed the block instead (a bed's colour, a note). */
  state?: string;
}

/**
 * What the target's game makes of one old block entity id. Since 1.44.0.
 *
 * @experimental
 */
export interface LegacyBlockEntityFacts {
  /** Today's block entity id; `null` when the block has no block entity any more. */
  id: string | null;
  /**
   * Old field names to today's, for the fields that only changed their name or went into the
   * block's state: a name renames the field with its value as it is, `null` drops it. A field
   * not named stays as it is. Absent when there is none.
   */
  fields?: Readonly<Record<string, string | null>>;
  /**
   * Every old field that was asked about, by name, with what the game made of the value given.
   * A field whose value changes its form (an item list, a spawner's mob) is only here.
   */
  forms: Readonly<Record<string, LegacyBlockEntityField>>;
}

/**
 * An old block whose state its block entity decides: a bed's colour, a skull's type and
 * rotation, a flower pot's contents, a banner's base, a note block's note. Since 1.44.0.
 *
 * @experimental
 */
export interface LegacyBlockEntityCase {
  /** The numeric block ids the case covers. */
  ids: readonly number[];
  /** The block entity's fields that decide, in order. */
  fields: readonly string[];
  /**
   * The state for each value. A key is the block's data value, `|`, and the fields' values
   * joined by `,` (numbers in decimal, strings as they are, a missing field empty); `*` in
   * place of the data value matches any. A value with no key keeps the state of
   * {@link LegacyBlockFacts.table}.
   */
  states: Readonly<Record<string, string>>;
  /**
   * Fields whose number becomes the value of a property of the state, by field name, when the
   * state has that property (a skull's rotation on the floor).
   */
  properties?: Readonly<Record<string, string>>;
}

/**
 * Blocks as worlds and schematics stored them before the flattening (numeric ids with a data
 * value), as the target's game upgrades them. Since 1.44.0.
 *
 * @experimental
 */
export interface LegacyBlockFacts {
  /**
   * `"<id>:<data>"` to the target's block state, for every id from 0 to 255 and data from 0 to
   * 15 (4,096 entries). A pair the game has no block for is `minecraft:air`. The blocks a block
   * entity decides are placed without one here; {@link LegacyBlockFacts.blockEntityCases} has
   * them with it.
   */
  table: Readonly<Record<string, string>>;
  /**
   * The blocks an old block entity decides. A flower pot's `Item` is the old item name; a
   * number there (files from before item names) is not covered.
   */
  blockEntityCases: readonly LegacyBlockEntityCase[];
  /**
   * Old block entity ids to today's, both the ids without a namespace (`Chest`, `MobSpawner`)
   * and the namespaced ids that followed them, with what became of each field.
   */
  blockEntityIds: Readonly<Record<string, LegacyBlockEntityFacts>>;
}

/**
 * A block name an older release used, and what the target's game makes of it. Since 1.44.0.
 *
 * @experimental
 */
export interface BlockRename {
  /** The old namespaced block name. */
  from: string;
  /** The target's block; `null` when the game has no block for the old name. */
  to: string | null;
  /**
   * The last data version at which `from` meant this: a file or chunk with a newer data version
   * that uses the name means the target's own block of that name, if there is one.
   */
  lastDataVersion: number;
}

/**
 * The folders of one dimension inside a world folder, with `/` between the parts.
 * Since 1.44.0.
 *
 * @experimental
 */
export interface SaveDimensionFolders {
  /**
   * What is added to the world folder's name to find the folder these paths start from, on a
   * server that keeps each dimension in a world folder of its own (`_nether`). Absent when the
   * paths start from the world folder itself.
   */
  worldSuffix?: string;
  /** The region files of the chunks. */
  region: string;
  /** The region files of the entities. */
  entities: string;
  /** The region files of the points of interest. */
  poi: string;
}

/**
 * One way a world folder is laid out: the folders of each dimension, by dimension id.
 * Since 1.44.0.
 *
 * @experimental
 */
export type SaveFolderLayout = Readonly<Record<string, SaveDimensionFolders>>;

/**
 * The fields of a chunk that a write into a save changes besides the blocks (ADR 0145 A1), as
 * data, so a writer holds no key of its own. Since 1.44.0.
 *
 * @experimental
 */
export interface SaveWriteFacts {
  /** The keys removed from every section of a touched chunk (the light arrays). */
  removedFromEverySection: readonly string[];
  /** The keys removed from a touched chunk (the height maps, which the game rebuilds). */
  removedFromChunk: readonly string[];
  /** The byte members set in a touched chunk, by key (the light flag, to 0). */
  chunkBytes: Readonly<Record<string, number>>;
  /** The key of the sections compound of a chunk in the points of interest files. */
  poiSectionsKey: string;
  /** The byte members set in the points of interest entry of every touched section. */
  poiSectionBytes: Readonly<Record<string, number>>;
  /** The chunk's list of block entities, replaced within the written box. */
  blockEntitiesKey: string;
  /** The list of entities in a chunk of the entity files, replaced within the written box. */
  entitiesKey: string;
  /** The members the game writes in every block entity besides its id, place and own fields. */
  blockEntity: {
    /** Keys written as an empty compound. */
    emptyCompounds: readonly string[];
    /** Keys written as a byte, with the value. */
    bytes: Readonly<Record<string, number>>;
  };
}

/**
 * What a reader or writer of the target's saves needs to know. Since 1.44.0.
 *
 * @experimental
 */
export interface BuildingSaveFacts {
  /** The ways a world folder is laid out. A reader tries them in this order. */
  folders: {
    /** The layout the target's game writes. */
    current: SaveFolderLayout;
    /** The layout of older releases, which the target's game converts when it opens the world. */
    older: SaveFolderLayout;
    /**
     * The older layout on servers that keep each dimension in a world folder of its own. Not
     * measured (verify at implementation).
     */
    bukkit: SaveFolderLayout;
  };
  /** The oldest chunk data version a reader takes; an older chunk is refused. */
  oldestDataVersion: number;
  /** The key of a chunk's status, as the target's game writes it. */
  statusKey: string;
  /** The status of a finished chunk, as the target's game writes it. */
  fullStatus: string;
  /** The names of the height maps of a finished chunk, sorted. */
  heightmaps: readonly string[];
  /** What a write changes. */
  write: SaveWriteFacts;
}

/**
 * Where a block at `(x, z)` from a template's origin lands after a turn or a mirror: the new
 * `x` is `x[0] * x + x[1] * z` and the new `z` is `z[0] * x + z[1] * z`. Since 1.44.0.
 *
 * @experimental
 */
export interface HorizontalMap {
  /** The new `x` from the old `x` and `z`. */
  x: readonly [number, number];
  /** The new `z` from the old `x` and `z`. */
  z: readonly [number, number];
}

/**
 * How `place template` behaves on the target's game (ADR 0145 A3). Since 1.44.0.
 *
 * @experimental
 */
export interface PlaceTemplateFacts {
  /** The most chunks one `forceload add` takes. */
  maxChunksPerForceload: number;
  /** The most template entries a function places in one tick part. */
  entriesPerPart: number;
  /** Whether every chunk under a template must be loaded, or the command places nothing. */
  needsLoadedChunks: boolean;
  /** The command's rotation arguments, each as the map about the template's origin. */
  rotations: Readonly<Record<'clockwise_90' | '180' | 'counterclockwise_90', HorizontalMap>>;
  /** The command's mirror arguments, each as the map about the template's origin. */
  mirrors: Readonly<Record<'left_right' | 'front_back', HorizontalMap>>;
}

/**
 * What copying a building into a project or a world needs to know about the target's game
 * (ADR 0145 D8): old blocks, old names, the save format and `place template`. Large and rarely
 * needed, so a target gives it through {@link Target.loadBuildingFacts}.
 *
 * A block state is written `minecraft:name[key=value,...]` with the properties sorted by key
 * and every property at the block's default left out, so a block's default state is its bare
 * name. Since 1.44.0.
 *
 * @experimental
 */
export interface BuildingFacts {
  /** Numeric block ids and old block entities. */
  legacyBlocks: LegacyBlockFacts;
  /**
   * Every named block state of the last release before the flattening
   * (`minecraft:log[axis=x,variant=birch]`, properties sorted by key) to the target's state,
   * for files that name blocks that way. The game answers without a block entity, so the
   * blocks of {@link LegacyBlockFacts.blockEntityCases} come out as their first form or as
   * `minecraft:air`.
   */
  legacyNamedStates: Readonly<Record<string, string>>;
  /**
   * The block names of every release since the flattening that the target's game takes for
   * another block or for none, sorted by `from`.
   */
  renames: readonly BlockRename[];
  /** The save format. */
  save: BuildingSaveFacts;
  /** The `place template` command; the same facts as {@link TargetFacts.placeTemplate}. */
  placeTemplate: PlaceTemplateFacts;
  /** The blocks a building made by colour may use. */
  buildingBlocks: BuildingBlockFacts;
}

/**
 * The pinned release of Chunker, the converter Convert a world runs as a child process (ADR
 * 0146 D2 and A1). A host downloads the asset from `url`, following redirects, checks `size`
 * and `sha256` before it keeps or runs the file, and never ships it. Since 1.46.0.
 *
 * @experimental
 */
export interface ChunkerReleaseFacts {
  /** The release's tag. */
  tag: string;
  /** The commit the tag names, 40 hex digits. */
  commit: string;
  /** The asset's file name. */
  asset: string;
  /** The asset's address. It answers with a redirect. */
  url: string;
  /** Every host a download touches, the address's own first. */
  hosts: readonly string[];
  /** The asset's size in bytes. */
  size: number;
  /** The asset's SHA-256, 64 lower-case hex digits, measured on the downloaded asset. */
  sha256: string;
  /** The licence's name. */
  licence: string;
  /** The licence's copyright line, for a host's list of licences. */
  copyright: string;
  /** The oldest Java release that runs the asset. */
  minJava: number;
  /** The main class; the asset's manifest names it, so `java -jar` is enough. */
  mainClass: string;
}

/**
 * One world format Chunker reads or writes. Since 1.46.0.
 *
 * @experimental
 */
export interface ConversionFormat {
  /** Chunker's name for the format, as its `-f` argument takes it. */
  format: string;
  /** The name a dialog shows. */
  name: string;
}

/**
 * What a host changes in its copy of a world before Chunker reads it as
 * {@link ConversionFormatFacts.java}: `prune_unfinished_chunks` (the region header entry of
 * every chunk with a status of {@link ChunkerRunFacts.skippedStatuses} is zeroed, since Chunker
 * cannot read the target's status key) and `stand_in_blocks` (the blocks of
 * {@link ConversionStandInFacts.blocks} are mapped). Since 1.46.0.
 *
 * @experimental
 */
export type ConversionCopyFix = 'prune_unfinished_chunks' | 'stand_in_blocks';

/**
 * The formats of a conversion and the target's route through them (ADR 0146 A1 and A2).
 * Since 1.46.0.
 *
 * @experimental
 */
export interface ConversionFormatFacts {
  /** The Java format Chunker reads the target's worlds as and writes a result for it as. */
  java: ConversionFormat;
  /**
   * Whether {@link ConversionFormatFacts.java} is the target's own format. When it is not, the
   * target's worlds go through the nearest format Chunker has, with the limits a host says
   * before a run.
   */
  javaIsOwn: boolean;
  /** What a host changes in its copy before a read; empty when the format is the target's own. */
  copyFixes: readonly ConversionCopyFix[];
  /**
   * Whether a result written as {@link ConversionFormatFacts.java} is then opened once by the
   * target's own game to become the target's format.
   */
  upgradeAfterWrite: boolean;
  /** The Bedrock format paired with the target: the newest Chunker writes. */
  bedrock: ConversionFormat;
  /** The older Java formats offered as a result, oldest first. */
  olderJava: readonly ConversionFormat[];
  /** The older Bedrock formats offered as a result, oldest first. */
  olderBedrock: readonly ConversionFormat[];
  /** Chunker's name for "the same format as the input". */
  input: string;
}

/**
 * The lines Chunker prints, each the source of a regular expression matched against one line
 * of its output without the line end. Since 1.46.0.
 *
 * @experimental
 */
export interface ChunkerConsoleFacts {
  /**
   * The first line: groups 1 and 2 are the edition and version Chunker detected, 3 and 4 the
   * ones it writes.
   */
  firstLine: string;
  /** A progress line; group 1 is the figure, 0 to 100 with two decimals. It is not time. */
  progress: string;
  /** The line before the quiet stretch in which a Bedrock result is packed. */
  compactionStart: string;
  /** The line after that stretch. */
  compactionEnd: string;
  /**
   * The lines naming a kind Chunker had no mapping for, once a kind and with no count; group 1
   * is what it names. Not anchored at the start: a progress figure can come before one on the
   * same line. An item without a mapping is worded as a block.
   */
  missing: Readonly<Record<'block' | 'entity' | 'blockEntity' | 'biome', string>>;
  /** The last line of a run that finished. With exit status 0 it is the only success. */
  lastLine: string;
  /** The line of a run that failed. */
  failed: string;
  /** A line that says the heap was too small. */
  outOfMemory: string;
  /** Lines that are no failure and no news (a newer Java's warnings about a library). */
  ignored: string;
}

/**
 * How Chunker is run and what a host's own counts may rely on (ADR 0146 A5 and A6).
 * Since 1.46.0.
 *
 * @experimental
 */
export interface ChunkerRunFacts {
  /** Every key of the `-c` converter settings with the value a run passes. */
  settings: Readonly<Record<string, boolean>>;
  /** The environment variables cleared for the child process. */
  clearedEnvironment: readonly string[];
  /** The ending of the settings files Chunker loads from the input folder; a host removes them. */
  settingsFileSuffix: string;
  /** In a block mapping, the old name that catches every block or item of another namespace. */
  catchAll: string;
  /** In a block mapping, the state list that passes every state through by name. */
  everyState: string;
  /**
   * The statuses of a Java chunk Chunker does not convert, without `minecraft:`. A host's
   * counts use the same list.
   */
  skippedStatuses: readonly string[];
  /** The lines of the output. */
  console: ChunkerConsoleFacts;
  /**
   * The exit statuses: `done`, `failed` (bad settings, out of memory, any error) and `stopped`
   * (ended by a signal on Linux; another system's status is not measured, so a host takes
   * anything but `done` for a run that did not finish).
   */
  exit: { done: number; failed: number; stopped: number };
  /**
   * The child's heap, set by the host: `megabytes` for a world of up to `worldBytes` on disk,
   * and `largeMegabytes` above that when the computer has at least `largeNeedsMemoryBytes` of
   * memory. Without that memory the host says the world may be too large and the user may
   * still try.
   */
  heap: {
    megabytes: number;
    worldBytes: number;
    largeMegabytes: number;
    largeNeedsMemoryBytes: number;
  };
  /** How many times the world's size must be free on the disk before a run. */
  freeSpaceFactor: number;
  /** The most finished chunks a side whose blocks, biomes and block entities are all compared. */
  everyChunkLimit: number;
  /** Above that, the number of chunk positions compared. */
  sampleSize: number;
}

/**
 * The facts of handing a world from one target to another (ADR 0146 A2), for any feature that
 * does so. Since 1.46.0.
 *
 * @experimental
 */
export interface ConversionSaveFacts {
  /** The key of a chunk's status, as the target's game writes it. */
  statusKey: string;
  /**
   * How a section's biomes are stored: `cells` (one entry a 4 by 4 by 4 cell, 64 a section) or
   * `blocks` (one entry a block, 4,096 a section).
   */
  biomeStorage: 'cells' | 'blocks';
  /**
   * Whether the target's game re-makes the biomes of a chunk written at an older data version
   * from the world's seed and generator when it next loads the chunk.
   */
  remakesOlderBiomes: boolean;
  /** The data version Chunker writes for {@link ConversionFormatFacts.java}. */
  chunkerDataVersion: number;
  /** The data version the target's own game writes. */
  dataVersion: number;
}

/**
 * A block Chunker's Java format lacks and the block that stands in for it. Since 1.46.0.
 *
 * @experimental
 */
export interface ConversionBlockStandIn {
  /** The stand-in, a namespaced block of {@link ConversionFormatFacts.java}'s release. */
  to: string;
  /**
   * The properties both blocks have with the same values, sorted: they pass through by name.
   * A property of the original that is not listed is dropped; the stand-in has no other
   * property. The two blocks agree on the default of every property listed.
   */
  states: readonly string[];
}

/**
 * The blocks and items a run replaces instead of leaving to Chunker (ADR 0146 A2 and A4).
 * Since 1.46.0.
 *
 * @experimental
 */
export interface ConversionStandInFacts {
  /**
   * The target's blocks that {@link ConversionFormatFacts.java}'s release lacks, by namespaced
   * id, sorted. Empty when the format is the target's own.
   */
  blocks: Readonly<Record<string, ConversionBlockStandIn>>;
  /** The block for a block of a mod the host does not know. */
  unknownBlock: string;
  /** The item for an item of a mod the host does not know. */
  unknownItem: string;
}

/**
 * A Bedrock block state: the block's name and its states, each with the type Bedrock stores
 * its value as (a writer that guesses the type from the text gets it wrong). Since 1.46.0.
 *
 * @experimental
 */
export interface BedrockBlockState {
  /** The namespaced Bedrock block name. */
  name: string;
  /** The states, sorted by key: the key, the stored type and the value. */
  states: readonly (readonly [
    key: string,
    type: 'byte' | 'int' | 'string',
    value: number | string,
  ])[];
  /** The block of the second layer at the same place (a waterlogged block's water). */
  layer2?: { name: string; states: BedrockBlockState['states'] };
}

/**
 * The Java blocks that one kind of Bedrock block entity chooses between (ADR 0146 A8): several
 * Java blocks share one Bedrock state and the block entity says which. Used both ways: a
 * reader picks the Java block, a writer puts the fields into Bedrock's block entity.
 * Since 1.46.0.
 *
 * @experimental
 */
export interface BedrockBlockEntityKind {
  /** The Bedrock block entity's `id`. */
  id: string;
  /** The Bedrock block names it decides, sorted. */
  blocks: readonly string[];
  /** The block entity's fields that choose, in the order of the keys below. */
  fields: readonly string[];
  /**
   * The Java block by `<Bedrock block name>|<the fields' values, joined by ":">`; `*` in place
   * of the name is any of {@link BedrockBlockEntityKind.blocks}. The Java block takes the
   * states {@link BedrockBlockTables.toJava} gives for the Bedrock state.
   */
  java: Readonly<Record<string, string>>;
}

/**
 * The measured block tables between the target's Java states and the paired Bedrock version's
 * (ADR 0146 A8), for single structures. A Java state is written as in {@link BuildingFacts}.
 * A Bedrock state's key is `name[key=value,...]` with the states sorted by key, a byte or an
 * int as its number, and the bare name when it has no states. Since 1.46.0.
 *
 * @experimental
 */
export interface BedrockBlockTables {
  /** Every Java state of the target to its Bedrock state. */
  toBedrock: Readonly<Record<string, BedrockBlockState>>;
  /**
   * Every Bedrock state key to the Java state that came back for it: a second measured table,
   * not the first one turned round.
   */
  toJava: Readonly<Record<string, string>>;
  /** The Bedrock states a block entity decides. */
  blockEntityKinds: readonly BedrockBlockEntityKind[];
}

/**
 * What a reader of Bedrock worlds needs to know (ADR 0146 A7 and A8): the layout of
 * `level.dat` and of the LevelDB keys and records, and the tables between the editions'
 * names. Since 1.46.0.
 *
 * @experimental
 */
export interface BedrockFacts {
  /** The paired Bedrock version as `level.dat` holds it (five numbers). */
  version: readonly number[];
  /** The storage versions a reader takes (the first number of `level.dat`), newest first. */
  storageVersions: readonly number[];
  /** The names in `level.dat`, and the file beside it that holds the world's name. */
  level: {
    name: string;
    nameFile: string;
    version: string;
    storageVersion: string;
    seed: string;
    spawn: readonly [x: string, y: string, z: string];
  };
  /** The dimension numbers in a chunk key; the Overworld has none. */
  dimensions: Readonly<Record<string, number>>;
  /**
   * The sub-chunks and biome palettes of a chunk by dimension: the lowest index and how many.
   * A record outside the range is ignored; a missing sub-chunk is air.
   */
  sections: Readonly<Record<string, { minIndex: number; count: number }>>;
  /** The tag bytes of a chunk's records. */
  tags: {
    /** Heights, then one biome palette a sub-chunk. */
    data3d: number;
    /** One byte, one of {@link BedrockFacts.chunkVersions}. */
    version: number;
    /** Heights, then one biome a column: the older form. */
    data2d: number;
    /** One sub-chunk; its index follows the tag in the key. */
    subChunk: number;
    /** Block entities, compounds one after another. */
    blockEntity: number;
    /** Entities, compounds one after another: the older storage. */
    entity: number;
    /** One byte; the one record every chunk of every version has. */
    legacyVersion: number;
    /** Tags a reader knows for a chunk's and never decodes. */
    other: readonly number[];
  };
  /** The values of a chunk's version record a reader takes, newest first. */
  chunkVersions: readonly number[];
  /** The sub-chunk layout. */
  subChunk: {
    /** The version bytes a reader takes, newest first. */
    versions: readonly number[];
    /** The version bytes followed by a layer count and then the index again. */
    withIndex: readonly number[];
    /** The version bytes with one layer and no layer count. */
    withoutLayerCount: readonly number[];
    /**
     * The chunk version values at which the Overworld's stored indices start at 0: the stored
     * index is the real one plus `shift`.
     */
    shiftedChunkVersions: readonly number[];
    shift: number;
  };
  /** The text keys and prefixes of the records that are not a chunk's. */
  keys: {
    /** Before a chunk key: the ids of the chunk's actors, 8 bytes each. */
    actorDigest: string;
    /** Before an 8-byte actor id: one actor. */
    actor: string;
    localPlayer: string;
    /** The prefixes of the other players' keys. */
    players: readonly string[];
    /** The prefix of a map's key. */
    map: string;
    portals: string;
    /** Every other whole key a reader knows and never decodes. */
    other: readonly string[];
    /** Every other prefix a reader knows and never decodes. */
    otherPrefixes: readonly string[];
  };
  /** The `version` number of a block palette entry by Bedrock version (`major.minor.patch`). */
  paletteVersions: Readonly<Record<string, number>>;
  /** The `version` number a writer puts in a palette entry: the paired version's. */
  paletteVersion: number;
  /** The Bedrock biome number of each Java biome that has one, by namespaced id, sorted. */
  biomeIds: Readonly<Record<string, number>>;
  /** The target's biomes without a Bedrock biome, sorted; each becomes `fallbackBiome`. */
  biomesWithoutId: readonly string[];
  /** What a biome without a Bedrock biome becomes, and what that comes back as. */
  fallbackBiome: { id: number; java: string };
  /**
   * Loads the block tables on first use: they are the largest part of these facts. Every call
   * resolves to the same tables.
   *
   * @returns The tables.
   */
  loadBlockTables(): Promise<BedrockBlockTables>;
  /**
   * Loads the measured item tables on first use (ADR 0155 D7 and A4), read together with the
   * block tables, whose inflated form they share. Optional: a target without it names no item
   * on Bedrock, and a host leaves out every reference to a vanilla item. Every call resolves to
   * the same tables. Since 1.52.0.
   *
   * @returns The tables.
   * @experimental
   */
  loadItemTables?(): Promise<BedrockItemTables>;
}

/**
 * A Bedrock item: its namespaced name and its data value (ADR 0155 A4). Since 1.52.0.
 *
 * @experimental
 */
export interface BedrockItem {
  name: string;
  data: number;
}

/**
 * The measured item tables between the target's Java items and the paired Bedrock version's
 * (ADR 0155 D7 and A4): every item of the target's item registry, one stack of one without
 * components, to Bedrock and back through the pinned converter. Since 1.52.0.
 *
 * @experimental
 */
export interface BedrockItemTables {
  /** Every Java item of the target that reaches Bedrock, to the Bedrock item it becomes. */
  toBedrock: Readonly<Record<string, BedrockItem>>;
  /**
   * Every Bedrock item the target's items become, by its key (the name, and `:` and the data
   * value when it is not 0), to the Java item that came back for it: a measured table, not the
   * first one turned round.
   */
  toJava: Readonly<Record<string, string>>;
  /** Every Java item to the Java item that came back for it (`minecraft:air` for none). */
  back: Readonly<Record<string, string>>;
  /** The Java items that reach Bedrock as an empty slot, sorted. */
  notCarried: readonly string[];
}

/**
 * Something of the one carried player that a run does not carry (ADR 0146 A3).
 * Since 1.46.0.
 *
 * @experimental
 */
export type ConversionPlayerLoss =
  | 'other_players'
  | 'ender_chest'
  | 'spawn_point'
  | 'experience'
  | 'effects'
  | 'health_and_hunger'
  | 'map_numbers';

/**
 * Something inside a carried block entity that a run does not carry (ADR 0146 A3).
 * Since 1.46.0.
 *
 * @experimental
 */
export type ConversionBlockEntityLoss =
  | 'hive_bees'
  | 'vault_key_item'
  | 'spawner_weighted_list'
  | 'crossbow_loaded_arrow'
  | 'loot_table_seed'
  | 'furnace_recipes_used'
  | 'custom_data'
  | 'firework_star_colour'
  | 'commands_not_translated';

/**
 * Something of a world that a run never carries (ADR 0146 A3). Since 1.46.0.
 *
 * @experimental
 */
export type ConversionNeverCarried =
  | 'entities'
  | 'scoreboard'
  | 'boss_bars'
  | 'scheduled_functions'
  | 'force_loaded_chunks'
  | 'raids'
  | 'dragon_fight'
  | 'advancements_and_statistics'
  | 'data_packs'
  | 'structure_knowledge'
  | 'pending_ticks'
  | 'inhabited_time'
  | 'map_scale'
  | 'map_marks';

/**
 * The fixed lists a dialog and a report name: what a run through Chunker leaves out in every
 * direction, a Java to Java run included (ADR 0146 A3). Since 1.46.0.
 *
 * @experimental
 */
export interface ConversionLeftOutFacts {
  /** What the one carried player loses. */
  player: readonly ConversionPlayerLoss[];
  /** What is lost inside a carried block entity. */
  blockEntity: readonly ConversionBlockEntityLoss[];
  /** What is never carried. */
  never: readonly ConversionNeverCarried[];
  /** The only entities that are carried, by namespaced id, sorted. */
  carriedEntities: readonly string[];
  /** The Java blocks counted as air on both sides, by namespaced id, sorted. */
  countedAsAir: readonly string[];
  /** The Java blocks that become air on the way to Bedrock, by namespaced id, sorted. */
  becomeAir: readonly string[];
}

/**
 * What converting a world between Java and Bedrock, or between versions, needs to know about
 * the target's game and the pinned converter (ADR 0146 D4 as amended by A9). No Bedrock
 * version, Chunker format name or console pattern lives outside a target: a host takes these
 * through {@link Target.loadConversionFacts} and passes them on as arguments. Since 1.46.0.
 *
 * @experimental
 */
export interface ConversionFacts {
  /** The pinned release of the converter. */
  chunker: ChunkerReleaseFacts;
  /** The formats and the target's route. */
  formats: ConversionFormatFacts;
  /** How the converter is run. */
  run: ChunkerRunFacts;
  /** The handover facts of the target's saves. */
  save: ConversionSaveFacts;
  /** The blocks and items a run replaces. */
  standIns: ConversionStandInFacts;
  /** The Bedrock layout and the tables between the editions. */
  bedrock: BedrockFacts;
  /** What a run leaves out. */
  leftOut: ConversionLeftOutFacts;
}

/**
 * What Try it needs to play vanilla blocks, items and mobs as the game does (ADR 0147 D16 as
 * amended by A18): every block state's shapes, light, sounds and placement, the surfaces, the
 * plants the game moves by position, the sound types, a mob's life and hits, and fuel. Measured
 * on the target's own game by the parity sweep `BlockStateSweepParityTest` (the hurt window, the
 * removal delay and the cooldown's floor by the B1156 spike), never read from the game's code.
 * Large and needed only by the preview, so a target gives it through
 * {@link Target.loadPreviewFacts}. Only the target's vanilla (`minecraft`) blocks and items are
 * listed. Since 1.47.0.
 *
 * @experimental
 */
export interface PreviewFacts {
  /** Every vanilla block's states. */
  blockStates: BlockStateTable;
  /** Per block id, only blocks whose friction, speed or jump factor differ from 0.6, 1 and 1. */
  surfaces: Readonly<Record<string, SurfaceFacts>>;
  /** Per block id, the plants the game offsets by position (39 on both built-in targets). */
  offsets: Readonly<Record<string, PlantOffsetFacts>>;
  /**
   * Per sound type or sound set name (the names a state's {@link BlockStateRows.soundType}
   * gives, those of {@link BlockFacts.soundTypes}); on a target whose blocks name sound sets,
   * built from {@link BlockFacts.soundSetEvents}.
   */
  soundTypes: Readonly<Record<string, SoundTypeFacts>>;
  /** A mob's health, hurt window and the damage of a player's hits. */
  mobLife: MobLifeFacts;
  /** Per item id, its burn time in a furnace and what it leaves in the fuel slot. */
  fuel: Readonly<Record<string, FuelFacts>>;
  /** What the light engine needs beyond the rows. */
  light: LightFacts;
  /**
   * The blocks (namespaced ids, as {@link BlockStateTable.blocks} keys them) whose "counts as
   * solid" answer for hanging an item frame is the opposite of the bounds test of
   * {@link RedstoneItemFrameHandFacts} (ADR 0138 D23 as amended; the B1184 probe's R41: the
   * blocks whose game's own solid answer differs from the test, 146 and 147 on the built-in
   * targets). Measured on default states; other states follow the same rule over their own
   * collision shapes. Since 1.48.0.
   *
   * @experimental
   */
  solidFlips?: readonly string[];
  /**
   * Item frames hung, used and hit by hand, and coming down (ADR 0138 D20 and D23 as amended; the
   * B1184 probe's R41 to R45). Here rather than in {@link RedstoneFacts}: the hanging rule and a
   * frame's check need the collision shapes of {@link blockStates} anyway, so the numbers ride
   * in the same lazy facts and cost the start-up bundle nothing. Since 1.48.0.
   *
   * @experimental
   */
  frames?: RedstoneItemFrameHandFacts;
}

/**
 * A box in pixels (sixteenths of a block; 33 shapes need decimals), `[x1, y1, z1, x2, y2, z2]`.
 * Since 1.47.0.
 *
 * @experimental
 */
export type ShapeBox = readonly [number, number, number, number, number, number];

/**
 * One field over a block's states: one value for all, or a table over only the properties it
 * depends on (`by`: indexes into {@link BlockStateRows.properties}; `values` counted with the
 * last of them fastest). Since 1.47.0.
 *
 * @experimental
 */
export type StateField<T> = T | { readonly by: readonly number[]; readonly values: readonly T[] };

/**
 * The block states of {@link PreviewFacts}: a shared shape table and a row per block. Since
 * 1.47.0.
 *
 * @experimental
 */
export interface BlockStateTable {
  /** Shapes, de-duplicated, each a list of boxes; index 0 is empty, 1 the full cube. */
  shapes: readonly (readonly ShapeBox[])[];
  /** Per block id. */
  blocks: Readonly<Record<string, BlockStateRows>>;
}

/**
 * One block's states in {@link BlockStateTable}. A state is numbered by its properties' value
 * indexes, the last property fastest, as the game counts states. Since 1.47.0.
 *
 * @experimental
 */
export interface BlockStateRows {
  /** Each property's name and values, in the game's order. */
  properties: readonly (readonly [string, readonly string[]])[];
  /** The default state's index (the last property fastest, as the game counts states). */
  defaultState: number;
  /** The collision shape's index; a plant the game moves by position is given unmoved. */
  collision: StateField<number>;
  /** The outline shape's index; a plant the game moves by position is given unmoved. */
  outline: StateField<number>;
  /** The block light the state gives, 0 to 15. */
  lightEmission: StateField<number>;
  /** 0, 1 or 15; a state with `faceOcclusion` blocks by its face shapes instead. */
  lightBlock: StateField<number>;
  /**
   * Shape indices of the six faces (down, up, north, south, west, east), for states that block
   * light by shape; null for the others.
   */
  faceOcclusion?: StateField<readonly [number, number, number, number, number, number] | null>;
  /**
   * Bits, low first: sky light passes down, can occlude, solid render, replaceable, replaceable
   * when clicked, replaceable beside, sturdy top, air.
   */
  flags: StateField<number>;
  /**
   * A sound type or set name; null for none (water, lava and bubble columns where blocks name
   * sound sets).
   */
  soundType: StateField<string | null>;
  /** The fluid in the state as `<fluid id>#<amount>` (`minecraft:water#8`); null for none. */
  fluid?: StateField<string | null>;
  /** Only scaffolding: its collision depends on who collides (A1). */
  collisionByEntity?: true;
  /** The block has a block entity. */
  blockEntity?: true;
}

/**
 * A block's walking surface where it differs from the default friction 0.6, speed factor 1 and
 * jump factor 1 (a member left out has the default). Since 1.47.0.
 *
 * @experimental
 */
export interface SurfaceFacts {
  friction?: number;
  speedFactor?: number;
  jumpFactor?: number;
}

/**
 * How far the game moves a plant by its position. Offsets in blocks, in 16 steps an axis: x and
 * z within plus or minus `xz`, y from `-y` to 0. The model always moves; `collision` and
 * `outline` when that shape moves with it too (the shapes in {@link BlockStateRows} are given
 * unmoved). Since 1.47.0.
 *
 * @experimental
 */
export interface PlantOffsetFacts {
  xz: number;
  y?: number;
  collision?: true;
  outline?: true;
}

/**
 * One sound type or set: the namespaced sound event id of each event it has (an event left out
 * is silent, as is `minecraft:intentionally_empty`), and its volume and pitch. Since 1.47.0.
 *
 * @experimental
 */
export interface SoundTypeFacts {
  break?: string;
  step?: string;
  place?: string;
  hit?: string;
  fall?: string;
  volume: number;
  pitch: number;
}

/**
 * An item's attack damage and attack speed in the main hand. Since 1.47.0.
 *
 * @experimental
 */
export interface ItemCombatFacts {
  damage: number;
  attackSpeed: number;
}

/**
 * How a mob is hurt and dies, and how hard a player hits it (ADR 0147 A6). Since 1.47.0.
 *
 * @experimental
 */
export interface MobLifeFacts {
  /** The bare hand. */
  hand: ItemCombatFacts;
  /** Ticks after a hit during which only a stronger hit lands, dealing the difference (10). */
  hurtTicks: number;
  /** Ticks from 0 health to removal (20). */
  removeAfterDeathTicks: number;
  /** The attack cooldown's floor (0.2): damage * (floor + (1 - floor) * s * s). */
  cooldownFloor: number;
  /** Per vanilla item that differs from the hand. */
  items: Readonly<Record<string, ItemCombatFacts>>;
}

/**
 * An item burnt in a furnace: its burn time and, when it leaves one, the id of what stays in
 * the fuel slot. Since 1.47.0.
 *
 * @experimental
 */
export interface FuelFacts {
  ticks: number;
  remainder?: string;
}

/**
 * The light levels' range: the brightest level and the sky light under an open sky. Since
 * 1.47.0.
 *
 * @experimental
 */
export interface LightFacts {
  max: number;
  skyFull: number;
}

/**
 * One release of Minecraft Java and the pack formats it reads (ADR 0151 D5 and D15). Since
 * 1.50.0.
 *
 * @experimental
 */
export interface PackHistoryRelease {
  /** The version's name as the launcher shows it, as mcmeta's version list gives its `id`. */
  name: string;
  /** The data pack format the version writes and reads as its own. */
  data: PackFormat;
  /** The resource pack format the version writes and reads as its own. */
  resource: PackFormat;
  /** The day the version was released, as `YYYY-MM-DD` (UTC). */
  released: string;
}

/**
 * A data pack folder Minecraft renamed (ADR 0151 D5): a pack whose data pack format is below
 * {@link PackFolderRename.since} keeps its files under {@link PackFolderRename.from}, which the
 * target's game reads under {@link PackFolderRename.to}. Paths are below `data/<namespace>/`,
 * one or two segments separated by `/`. Since 1.50.0.
 *
 * @experimental
 */
export interface PackFolderRename {
  /** The folder's old name, for example `loot_tables` or `tags/items`. */
  from: string;
  /** The folder's name on the target, for example `loot_table` or `tags/item`. */
  to: string;
  /**
   * The first data pack format that reads the folder under {@link PackFolderRename.to}. It may
   * be a development version's format, between two releases of {@link PackHistory.releases}.
   */
  since: PackFormat;
}

/**
 * Which Minecraft versions read which pack formats, up to the target's own, and the data pack
 * folders renamed on the way (ADR 0151 D5 and D15). A host names the versions a brought-in
 * pack was made for from its formats and renames an older pack's folders from these facts, so
 * no version literal lives outside a target. Loaded through {@link Target.loadPackHistory}.
 * Since 1.50.0.
 *
 * @experimental
 */
export interface PackHistory {
  /**
   * Every release from the oldest with a data pack format to the target's own, newest first.
   * The first entry's formats are the target's {@link TargetFacts.packFormats}.
   */
  releases: readonly PackHistoryRelease[];
  /** The data pack folder renames, sorted by `from`. */
  renames: readonly PackFolderRename[];
}

/**
 * One Minecraft version, contributed by a `@msm/target-mc-<version>` package: the
 * {@link TargetFacts} plus the hooks hosts and exporters call. A `Target` is assignable to
 * `TargetFacts`, so a host passes it to any plugin-facing function as it is.
 *
 * @example
 * ```ts
 * const target: Target = {
 *   id: 'mc-<version>',
 *   mcVersion: '<version>',
 *   channel: 'release',
 *   // ...the remaining TargetFacts fields
 *   migrateFrom: (previous, project) => ({ changes: [], problems: [] }),
 * };
 * ```
 */
export interface Target extends TargetFacts {
  /**
   * The id of the target this one follows (ADR 0136 D2), the end its {@link TargetFacts.changes}
   * and {@link Target.migrateFrom} start from. Names a target the host knows; following
   * `previous` from any target never comes back to it. Absent on the oldest target. Since 1.29.0.
   */
  previous?: string;
  /**
   * The Java generator of the `java-project` exporter (ADR 0033). Optional: a target without
   * it or {@link Target.loadJavaProject} cannot eject a Java project, and the exporter reports
   * a problem. Since 0.8.0; since 1.24.0 a target may give {@link Target.loadJavaProject}
   * instead.
   */
  javaProject?: JavaProjectGenerator;
  /**
   * Loads the Java generator of the `java-project` exporter on first use, so a host can keep
   * the generator's code out of its start-up bundle (ADR 0126). Optional. A host that ejects
   * uses {@link Target.javaProject} when it is present and calls this otherwise; a target
   * without either cannot eject a Java project. A target that sets both resolves to the same
   * generator. The promise rejects when the generator cannot be loaded; the exporter reports
   * that as `export.java-generation-failed` and writes nothing. Since 1.24.0.
   *
   * @example
   * ```ts
   * loadJavaProject: () => import('./java-project/index').then((m) => m.javaProjectGenerator),
   * ```
   *
   * @returns The target's generator.
   */
  loadJavaProject?(): Promise<JavaProjectGenerator>;
  /**
   * Loads the facts for copying a building (ADR 0145 D8) on first use: the tables are large,
   * so a host keeps them out of its start-up bundle. Optional: a target without it cannot read
   * files and worlds older than itself, and a host says so. Every call resolves to the same
   * facts; the promise rejects when they cannot be loaded. The hook is not part of
   * {@link TargetFacts}, so a plugin's own code never sees it. Since 1.44.0.
   *
   * @example
   * ```ts
   * loadBuildingFacts: () => import('./building-facts/index').then((m) => m.loadBuildingFacts()),
   * ```
   *
   * @returns The target's facts.
   * @experimental
   */
  loadBuildingFacts?(): Promise<BuildingFacts>;
  /**
   * Loads the facts for converting a world (ADR 0146 D4 and A9) on first use, so a host keeps
   * them out of its start-up bundle. Optional: a target without it cannot be converted to or
   * from, and a host says so. Every call resolves to the same facts; the promise rejects when
   * they cannot be loaded. The hook is not part of {@link TargetFacts}, so a plugin's own code
   * never sees it. Since 1.46.0.
   *
   * @example
   * ```ts
   * loadConversionFacts: () =>
   *   import('./conversion-facts/index').then((m) => m.loadConversionFacts()),
   * ```
   *
   * @returns The target's facts.
   * @experimental
   */
  loadConversionFacts?(): Promise<ConversionFacts>;
  /**
   * Loads the facts Try it plays vanilla blocks, items and mobs by (ADR 0147 D16) on first use,
   * so a host keeps the tables out of its start-up bundle. Optional: a target without it leaves
   * vanilla blocks full cubes in the preview, and a host says so. Every call resolves to the
   * same facts; the promise rejects when they cannot be loaded. The hook is not part of
   * {@link TargetFacts}, so a plugin's own code never sees it. Since 1.47.0.
   *
   * @example
   * ```ts
   * loadPreviewFacts: () => import('./preview-facts/index').then((m) => m.loadPreviewFacts()),
   * ```
   *
   * @returns The target's facts.
   * @experimental
   */
  loadPreviewFacts?(): Promise<PreviewFacts>;
  /**
   * Loads the target's NeoForge facts (ADR 0159 D1, D5) on first use, so a host keeps them out of
   * its start-up bundle: the NeoForge content jar exporter, the NeoForge runtime's build, the
   * host's NeoForge instances and its local NeoForge server read them. A target sets it exactly
   * when it sets {@link TargetFacts.neoforge}, and the facts' `channel` equals that member. Every
   * call resolves to the same facts; the promise rejects when they cannot be loaded. The hook is
   * not part of {@link TargetFacts}. Since 1.55.0.
   *
   * @example
   * ```ts
   * loadNeoForgeFacts: () => import('./neoforge-facts').then((m) => m.loadNeoForgeFacts()),
   * ```
   *
   * @returns The target's NeoForge facts.
   * @experimental
   */
  loadNeoForgeFacts?(): Promise<NeoForgeFacts>;
  /**
   * Loads the pack history (ADR 0151 D5 and D15) on first use, so a host keeps it out of its
   * start-up bundle: which releases read which pack formats, up to this target's own, and the
   * data pack folders renamed on the way. Optional: a host without it names no version for a
   * brought-in pack's formats and renames no folders, and says so. Every call resolves to the
   * same facts; the promise rejects when they cannot be loaded. The hook is not part of
   * {@link TargetFacts}, so a plugin's own code never sees it. Since 1.50.0.
   *
   * @example
   * ```ts
   * loadPackHistory: () => import('./pack-history').then((m) => m.loadPackHistory()),
   * ```
   *
   * @returns The target's pack history.
   * @experimental
   */
  loadPackHistory?(): Promise<PackHistory>;
  /**
   * Loads the add-on facts of the target's paired Bedrock version (ADR 0155 D2 and D5) on first
   * use, so a host keeps them out of its start-up bundle: format versions, identifier rules,
   * paths, component names and the command table an Export to Bedrock writes by. Optional: a
   * target without it cannot be exported to Bedrock, and a host says so. The paired version is
   * the one {@link BedrockFacts.version} names. Every call resolves to the same facts; the promise
   * rejects when they cannot be loaded. The hook is not part of {@link TargetFacts}, so a plugin's
   * own code never sees it: a Bedrock lowering is given the facts in its context. Since 1.52.0.
   *
   * @example
   * ```ts
   * loadBedrockAddonFacts: () =>
   *   import('./bedrock-addon-facts/index').then((m) => m.loadBedrockAddonFacts()),
   * ```
   *
   * @returns The target's add-on facts.
   * @experimental
   */
  loadBedrockAddonFacts?(): Promise<BedrockAddonFacts>;
  /**
   * Converts lowered files from the current versions' formats to this older target's own
   * (ADR 0158 A5): an older target reads some formats differently, and the conversion lives in
   * the target so plugins stay free of versions. The host calls it after every lowering on this
   * target and before validation, the live views and the exporters, once
   * {@link TargetFacts.folders}`.dataRenamed` has moved the files' paths. Pure and deterministic:
   * it returns new files and never changes the ones it is given; a file already in this target's
   * shape comes back unchanged. What it cannot keep is dropped (a field or component this version
   * lacks) or refused (a value or file this version cannot hold): the file is changed or left out
   * and a problem says so in one plain sentence, naming the element when it can. Absent on every
   * current target, whose lowered files are written as they are. Since 1.54.0.
   *
   * @param files - The lowered files, with their paths as this target's game reads them.
   * @returns The converted files and the problems of anything dropped or refused.
   * @experimental
   */
  convertLowered?(files: readonly OutputFile[]): LoweredConversion;
  /**
   * Loads this target's change set from {@link Target.previous} on first use (ADR 0158 A6): a
   * set that spans several releases is kept as vendored data beside the target's other vendored
   * files rather than as code, so a host keeps it out of its start-up bundle. The host passes
   * `readJson`, which reads and parses one of the set's files by name; the target merges them
   * into the same {@link TargetChangeSet} that {@link TargetFacts.changes} holds on other
   * targets. A target has `changes` or `loadChanges`, never both. Every call resolves to an equal
   * set; the promise rejects when a file cannot be read. The hook is not part of
   * {@link TargetFacts}, so a plugin's own code never sees it. Since 1.54.0.
   *
   * @example
   * ```ts
   * loadChanges: (readJson) => import('./changes/load').then((m) => m.loadChanges(readJson)),
   * ```
   *
   * @param readJson - Reads one file of the set, already parsed.
   * @returns The merged change set.
   * @experimental
   */
  loadChanges?(readJson: (file: TargetChangeSetFile) => Promise<unknown>): Promise<TargetChangeSet>;
  /**
   * Works out how to move a project written for this older target up to `next`, a newer target
   * (ADR 0158 A6). The host calls it for a move up from this target before `next`'s own
   * {@link Target.migrateFrom}, so the project reaches the newer target's formats first: it
   * converts this target's formats to the current ones, the inverse of
   * {@link Target.convertLowered}. Pure: returns the changes without mutating `project`; the host
   * applies them, with the newer target's, as one undo step. Given only by an older target
   * ({@link TargetFacts.support} `older`). Since 1.54.0.
   *
   * @param next - The newer target the project moves to.
   * @param project - The project to migrate; read only.
   * @returns What would change and what needs the user's attention.
   * @experimental
   */
  migrateTo?(next: Target, project: Project): MigrationReport;
  /**
   * Works out how to move a project written for `previous` to this target.
   *
   * Pure: returns the changes without mutating `project`; the host applies them as one undo
   * step (an `update` change replaces an element's data, a `remove` change deletes it). Omit
   * the hook when no migration is needed.
   *
   * On an older target ({@link TargetFacts.support} `older`, since 1.54.0) the host also calls it
   * for a move down: `previous` is then the newer target the project was written for, and no
   * saved report of an earlier move up can be reversed (ADR 0158 A6). The report lists in its
   * problems everything that cannot come to this older version (kinds, folders, components and
   * values it lacks), and records what it drops in {@link MigrationReport.reverses} so a move
   * back up can put it again.
   *
   * @param previous - The target the project was written for.
   * @param project - The project to migrate; read only.
   * @returns What would change and what needs the user's attention.
   */
  migrateFrom?(previous: Target, project: Project): MigrationReport;
}

/**
 * What {@link Target.convertLowered} gives back: the lowered files in an older target's formats
 * and the problems of anything dropped or refused on the way. Since 1.54.0 (ADR 0158 A5).
 *
 * @experimental
 */
export interface LoweredConversion {
  /** The files as the older target's game reads them, in the order given. */
  files: OutputFile[];
  /** One problem for each part dropped or file refused, in plain words; empty when none. */
  problems: Problem[];
}

/**
 * The files of a change set kept as vendored data, which {@link Target.loadChanges} reads by
 * name (ADR 0158 A6): `generated`, the set the target tools wrote; `curated`, the part a person
 * wrote, when it is vendored too; `vanillaFiles`, the paths of Minecraft's own files that
 * changed ({@link TargetChangeSet.vanillaFiles}). Since 1.54.0.
 *
 * @experimental
 */
export type TargetChangeSetFile = 'generated' | 'curated' | 'vanillaFiles';
