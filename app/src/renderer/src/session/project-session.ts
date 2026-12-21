/**
 * The renderer-hosted project session (ADR 0007): one element-kind registry, one command
 * stack, load/save through the platform's file system with a save manifest (ADR 0012), live
 * schema problems (plan D5), live mcfunction problems through an injected checker (ADR 0014),
 * project assets, the reference index and rename refactor (ADR 0016), and export of the
 * resource and data packs and install of the resource pack. It also collects the plugins'
 * library contributions (templates, starters, examples; ADR 0020) and adds content bundles to
 * new or open projects. No DOM access, so it is testable with an in-memory platform.
 *
 * Project expanders (ADR 0082 D9; Rules) run once per path: the live validation, the full
 * check, every export (packs, content jar, Java eject, plugin exporters, Test in Minecraft and
 * modpack builds through {@link ProjectSession.buildContentJar}) validate and lower the expanded
 * copy (`expandProject` of `@msm/core` with every registered plugin in registration order),
 * never the saved project, and problems found in patched data are moved to the rule that made
 * them (`mapProblemsToOrigins`).
 *
 * @packageDocumentation
 */

import {
  type BringBackThing,
  type CommandEffect,
  type CommandEvent,
  CommandStack,
  commands,
  createElement,
  createEmptyProject,
  DuplicateElementError,
  EDITION_SETTING,
  type Element,
  ElementKindRegistry,
  type ElementRef,
  type ExpandProjectResult,
  elementFilePath,
  elementKey,
  expandProject,
  findElement,
  type IdSpacesLookup,
  inTargetFormats,
  isValidNamespace,
  type Json,
  LOADERS_SETTING,
  loadProject,
  lowerProjectAsync,
  mapProblemsToOrigins,
  mediaTypeForPath,
  type Problem,
  ProblemCodes,
  type Project,
  type ProjectCommand,
  type ProjectEdition,
  type ProjectFileSystem,
  type ProjectLoader,
  type Reference,
  type ReferenceIndex,
  type ResourceLocation,
  registerPlugin,
  renamedDataPath,
  type SaveManifest,
  saveProject,
  sharedIds,
  spacesMeet,
  stableStringify,
  type UpgradeReport,
  type UpgradeTodoItem,
} from '@msm/core';
import {
  combinedFileNames,
  commandLiteralsOf,
  contentJarFileName,
  createFabricContentJarExporter,
  createJavaProjectExporter,
  createMemorySink,
  createZipBytes,
  createZipSink,
  dataPackExporter,
  ExportProblemCodes,
  type ExportReport,
  type ExportStep,
  FABRIC_MOD_ID_PATTERN,
  FABRIC_MOD_JSON_FILE,
  fluidProfessionIdsOf,
  JAVA_PROJECT_MOD_JSON,
  MOD_ONLY_FUNCTION,
  MOD_ONLY_REFERENCE,
  modOnlyIdsOf,
  needsJarNotes,
  packFileName,
  resourcePackExporter,
  runExport,
  sanitiseModId,
  vanillaSafeExporter,
} from '@msm/exporters';
// Types only: the Paper exporter is its own chunk, reached by `import()` (ADR 0134 D10).
import type { PaperCheck } from '@msm/exporters/paper-plugin';
import type { PublishRoute } from '@msm/interop';
import type {
  BundleContext,
  Command,
  ContentBundle,
  ElementKind,
  ElementTemplate,
  ExampleProject,
  Exporter,
  ExporterOption,
  HookEvent,
  ImportResult,
  MaybePromise,
  MigrationReport,
  OutputFile,
  OutputSink,
  Plugin,
  ProjectStarter,
  StarterParameter,
  Target,
  TargetFacts,
} from '@msm/plugin-api';
import { particleSpritePath, potionNeedsJarProblem } from '@msm/plugin-blocks-items';
import { loadRulesCompiler, RULES_KIND } from '@msm/plugin-rules';
import { MSM_RUNTIME_TYPINGS } from '@msm/plugin-scripting';
import { loadWorldDesignLowering } from '@msm/plugin-worldgen';
import { type SchemaNode, type VanillaMcdocSymbols, validateJson } from '@msm/schemas';
import { targetFacts } from '@msm/targets';
import type { HistoryPointView } from '../../../shared/history';
import { PluginProblemCodes } from '../../../shared/ipc-channels';
import type {
  AppSettingsPatch,
  AppSettingsView,
  AssetCacheInfoView,
  GameLocationList,
  GameLocationRef,
  MinecraftStatus,
  PlatformAdapter,
  PlayLoader,
  RecentProjectView,
  RootResult,
  TestInMinecraftResult,
  TestInMinecraftStatus,
  WorldInfo,
} from '../../../shared/platform';
import { type ChangeAsset, type ChangeItem, planChangeItems } from '../changeset/changeset';
import type { ExternalPluginState, ExternalPluginStatus } from '../plugins/external-plugins';
import type { BuiltRoute } from '../publish/build-files';
import {
  parseWishlist,
  serialiseWishlist,
  WISHLIST_FILE,
  type WishlistEntry,
} from '../wishlist/wishlist';
import { assetImportError } from './asset-files';
import { withClientNeedsJar } from './client-needs-jar';
import {
  assertElementIdAllowed,
  defaultElementData,
  isMergeableKind,
  mergeShared,
  namespaceFromFolderName,
  PACK_MCMETA_KIND,
  presentSingletonKinds,
} from './element-defaults';
import type { BuiltModJar, ExportModResult, ModJarHost } from './export-mod';
import {
  deleteWarning,
  EXPORTED_IDS_FILE,
  type ExportedIdsRecord,
  type ExportedIdsScope,
  type ExportedIdsWarning,
  type ExportedVia,
  exportedIdsOf,
  mergeExportedIds,
  parseExportedIds,
  renameWarning,
  serialiseExportedIds,
} from './exported-ids';
import { HISTORY_SETTING, HistoryPoints } from './history-points';
import type {
  BringBackChoicesOutcome,
  BringBackOutcome,
  RestoreFromPointOutcome,
  RestoreHost,
} from './history-restore';
import { hudPictureProblems } from './hud-pictures';
import {
  collectImporters,
  importerFor,
  type RegisteredImporter,
  type TargetImporters,
} from './importers';
import {
  checkFunctionElement,
  FUNCTION_KIND,
  functionLines,
  functionUri,
  type McfunctionChecker,
  mcfunctionCheckerFromPlatform,
  mcfunctionProjectIds,
  mcfunctionTextValidator,
} from './mcfunction-problems';
import type { MinecraftChangesFound, MinecraftChangesView } from './minecraft-changes';
import { flushPendingEdits } from './pending-edits';
import { pluginsInUse } from './project-plugins';
import {
  buildSessionReferenceIndex,
  type RenameReferences,
  renameReferences,
  type SessionReferences,
} from './references';
import {
  createRulesView,
  RulesSessionProblemCodes,
  type RulesView,
  rulesNeedJarProblem,
  rulesNotInEjectProblems,
} from './rules-view';
import {
  dataRegistryIds,
  loadSchemaContext,
  outputKindFor,
  projectRegistryIds,
  rewriteSoundEventProblems,
  type SchemaContext,
  UNREGISTERED_SOUND_EVENT,
  withExpandedRuleBooks,
} from './schema-context';
import {
  checkRuleScript,
  checkScriptElement,
  type RuleScriptSource,
  ruleScriptSource,
  ruleScriptSources,
  SCRIPT_KIND,
  SCRIPT_TYPINGS_FILE,
  type ScriptingChecker,
  scriptLines,
  scriptTextValidator,
  scriptTranspiler,
} from './scripting-problems';
import { signGuiPictureProblems } from './sign-gui-pictures';
import {
  type BlockTexture,
  modelTextures,
  type TextureLayer,
  TextureLayerCache,
  transparentTextureProblems,
} from './texture-layers';
import type { TogetherHook } from './together/bridge';
import type { TogetherOptions, TogetherSessionPort } from './together/port';
import type { ChangeSets, DryRunFileSystem, DryRunSide, UpgradeDryRun } from './upgrade/dry-run';
import type { SavedUpgrade } from './upgrade/saved-report';
import {
  blockingValidatorErrors,
  changedKinds,
  collectValidators,
  expandedValidatorProblems,
  projectElements,
  type RegisteredValidator,
  runValidator,
  validatorsFor,
} from './validator-problems';

/** Everything the UI renders from the session. Replaced, never mutated. */
/** {@link ProjectSession.loweredElements}' answer (B819). */
export interface LoweredElements {
  /** The project after its expanders. */
  readonly expanded: Project;
  /** The target it was lowered on. */
  readonly target: Target;
  /** Each thing's own lowered files by element id (before files at one path are merged). */
  readonly files: ReadonlyMap<string, readonly OutputFile[]>;
  /**
   * The same by id and kind (`elementKey`, ADR 0156): two things of different kinds may share a
   * name, and {@link files} then holds only the last of them.
   */
  readonly filesByKey?: ReadonlyMap<string, readonly OutputFile[]>;
}

export interface SessionSnapshot {
  /** The absolute project directory, or `null` when no project is open. */
  root: string | null;
  /** The current (frozen) project state. */
  project: Project | null;
  dirty: boolean;
  canUndo: boolean;
  canRedo: boolean;
  undoLabel: string | undefined;
  redoLabel: string | undefined;
  /**
   * Every live problem: load problems (with `file`), session warnings, then schema problems
   * (with `elementId` and an RFC 6901 `path`) in element order, then the plugins' project
   * validator problems in validator order.
   */
  problems: readonly Problem[];
  /**
   * The project's changes to Minecraft's own files (ADR 0150 D8, B1225), once a pass has found
   * any: the element list's **Changes to Minecraft**, the banner, the marks and the exports'
   * counts read it. Absent when the project changes none of Minecraft's files.
   */
  minecraftChanges?: MinecraftChangesView;
}

const EMPTY: SessionSnapshot = {
  root: null,
  project: null,
  dirty: false,
  canUndo: false,
  canRedo: false,
  undoLabel: undefined,
  redoLabel: undefined,
  problems: [],
};

/** The outcome of a new/open request. */
export type OpenOutcome =
  | { ok: true }
  | { ok: false; reason: string }
  | { ok: false; cancelled: true };

/** Where {@link ProjectSession.exportResourcePack} delivers the pack. */
export type ExportMode = 'zip' | 'install';

/** Which pack {@link ProjectSession.exportPack} builds. */
export type PackKind = 'resource' | 'data';

/**
 * How {@link ProjectSession.exportPack} delivers the pack: `zip` asks where to save it,
 * `install` writes it into the game (resource packs into `resourcepacks/`, data packs into a
 * world's `datapacks/`), and `combined` writes both packs into one folder the user picks.
 */
export type PackDelivery = 'zip' | 'install' | 'combined';

/** Options of {@link ProjectSession.exportPack}. */
export interface ExportPackOptions {
  /** The world folder under `saves/` for a data pack `install`. */
  worldDir?: string;
}

/** The result of {@link ProjectSession.renameElement}. */
export interface RenameResult {
  /** `false` when the rename was refused as `refs.rename-conflict`. */
  renamed: boolean;
  /** How many references were rewritten. */
  references: number;
}

/** Options of {@link ProjectSession.renameElement} (ADR 0156 D5). */
export interface RenameOptions {
  /** The element's kind: required when another element shares `oldId`. */
  readonly kind?: string;
  /**
   * Function-line references the user ticked among {@link RenameReferences.textApart}: for an
   * id two things share, only these text references are rewritten.
   */
  readonly textReferences?: readonly Reference[];
}

/**
 * What the card "What your server gets" reads (B788, ADR 0134 D4): the Paper check of the open
 * mod, the same rule the export runs ({@link ProjectSession.paperPluginPreview}). Nothing is
 * written.
 */
export interface PaperPluginPreview {
  /** What the plugin would carry, refuse and leave out (`checkPaperPlugin`). */
  readonly check: PaperCheck;
  /** The jar's file name, `<mod id>-<version>-paper.jar`. */
  readonly fileName: string;
}

/** The result of an export: the pipeline report plus where the pack went. */
export type ExportResult = ExportReport & {
  /** The written zip or installed pack path; absent when blocked or cancelled. */
  location?: string;
  /** `true` when the user cancelled the save dialog. */
  cancelled?: boolean;
};

/**
 * What "Export as a map…" carries beside the world (ADR 0116 D2), from
 * {@link ProjectSession.buildMapContent}: both vanilla packs, or, for a project that needs the
 * mod jar, the content jar. Blocked when the report has errors (nothing to carry then).
 */
export interface MapContent {
  report: ExportReport;
  /** Whether the project needs the mod jar (the map is then a `.mrpack`). */
  needsJar: boolean;
  dataPack?: { fileName: string; data: Uint8Array };
  resourcePack?: Uint8Array;
  jar?: { modId: string; data: Uint8Array };
  /** Records the ids that leave MSM with the map (ADR 0102 D4); call once it is written. */
  recordExport(): Promise<void>;
}

/** Codes that say a vanilla data pack leaves something out that only the mod jar has. */
const MAP_NEEDS_JAR_CODES: ReadonlySet<string> = new Set([
  ExportProblemCodes.needsJar,
  ExportProblemCodes.modOnlyReference,
  ExportProblemCodes.modOnlyFunction,
  RulesSessionProblemCodes.needsJar,
  'controls.needs-jar',
  'vehicles.needs-jar',
  'blocks-items.potion-needs-jar',
]);

/** The result of {@link ProjectSession.testInMinecraft}: the export report plus the run. */
/**
 * The mod loaders Play and Test in Minecraft can run a mod on, in the mod's order (ADR 0159 D6,
 * B1414): the known names of its `msm.loaders`, each once, else Fabric alone. A few lines of
 * their own here rather than `@msm/core/loaders`' reader, so the window's first paint does not
 * carry that reader.
 */
export function playLoaders(project: Project | null): PlayLoader[] {
  const value = project?.settings[LOADERS_SETTING];
  const known = Array.isArray(value)
    ? [
        ...new Set(
          value.filter((name): name is PlayLoader => name === 'fabric' || name === 'neoforge'),
        ),
      ]
    : [];
  return known.length === 0 ? ['fabric'] : known;
}

/** The loader a mod plays on first. */
export function firstPlayLoader(project: Project | null): PlayLoader {
  return playLoaders(project)[0] ?? 'fabric';
}

export type TestInMinecraftOutcome = ExportReport & {
  /** What the install and launch did; absent when the export was blocked. */
  test?: TestInMinecraftResult;
};

/** The result of {@link ProjectSession.importAssets}. */
export interface ImportAssetsResult {
  /** Asset paths (relative to `assets/<ns>/`) written, in input order. */
  imported: string[];
  /** Files that were not imported, with the reason. */
  rejected: { name: string; reason: string }[];
}

/** A target as the session needs it (a `TargetBundle` from `@msm/targets` satisfies this). */
export interface SessionTarget {
  target: Target;
}

/** A version as a picker lists it before it is loaded (`TargetIdentity` of `@msm/targets`). */
export type SessionTargetChoice = Pick<TargetFacts, 'id' | 'mcVersion' | 'channel' | 'support'>;

/** "Minecraft <version>", with "(older version)" for an older one (ADR 0158 D3). */
function versionName(choice: SessionTargetChoice): string {
  return `Minecraft ${choice.mcVersion}${choice.support === 'older' ? ' (older version)' : ''}`;
}

/** Options for {@link ProjectSession}. */
export interface ProjectSessionOptions {
  /** Plugins to register. */
  plugins?: readonly Plugin[];
  /**
   * Third-party plugin facades (ADR 0035; built by `plugins/external-plugins.ts` before the
   * session is constructed), registered after {@link plugins}. One whose registration throws
   * is skipped.
   */
  externalPlugins?: readonly Plugin[];
  /** The live states of the third-party plugins (Settings > Plugins, `plugin.unavailable`). */
  externalPluginStatus?: ExternalPluginStatus;
  /** The third-party plugins' mcdoc symbol exports, merged into every schema context. */
  externalSymbols?: readonly VanillaMcdocSymbols[];
  /** Clock for element timestamps. */
  now?: () => string;
  /** Built-in targets, newest first; the first is the default for new projects. */
  targets?: readonly SessionTarget[];
  /**
   * Every built-in version, loaded or not (`targetChoices` of `@msm/targets`, ADR 0158 A2): what
   * a version picker lists. Default: the {@link targets}.
   */
  targetChoices?: readonly SessionTargetChoice[];
  /**
   * Loads a version that is not among {@link targets} yet (an older one: `loadTarget` of
   * `@msm/targets`), before a project on it is made or opened; rejects when it cannot load.
   */
  loadTarget?(id: string): Promise<SessionTarget | undefined>;
  /** Debounce for live validation in milliseconds (default 150). */
  validationDelay?: number;
  /**
   * Checks function sources (ADR 0014): live problems for `minecraft:function` elements and
   * the export gate's `validateText`. Without it functions get only schema problems and the
   * export reports them as unchecked.
   */
  mcfunction?: McfunctionChecker;
  /**
   * The TypeScript service for scripts (ADRs 0031 and 0032): live problems for `msm:script`
   * elements, the export gate's `validateText` for `typescript` files and the content jar's
   * transpiler. Without it scripts get only schema problems and a project with scripts
   * cannot be exported as a mod jar (`export.transpiler-missing`).
   */
  scripting?: ScriptingChecker;
  /** The script typings (`msm-runtime.d.ts`); default `MSM_RUNTIME_TYPINGS` of the plugin. */
  scriptTypings?: string;
  /**
   * Target-aware replacements for registered importers (default: the structure importers,
   * which need the target's data version).
   */
  targetImporters?: TargetImporters;
}

/** The result of {@link ProjectSession.importFiles}. */
export interface ImportFilesResult {
  /** Element ids added, in file order. */
  imported: ResourceLocation[];
  /**
   * Everything worth telling the user: unsupported or failed files, the importers' own
   * problems and skipped duplicates (`import.duplicate-id`).
   */
  problems: Problem[];
}

/** The result of {@link ProjectSession.replaceElementFromFile}. */
export interface ReplaceFromFileResult {
  /** Whether the element's data was replaced. */
  replaced: boolean;
  /**
   * The importer's own problems, plus `import.unsupported-file`, `import.failed` or
   * `import.kind-mismatch` when nothing was replaced.
   */
  problems: Problem[];
}

/**
 * Anything that builds a {@link ContentBundle}: a {@link ProjectStarter}, an
 * {@link ExampleProject}, or a host-made source.
 */
export interface ContentBundleBuilder {
  /** Shown in the undo label and in error messages. */
  title: string;
  /** The starter's parameters; their defaults fill {@link BundleContext.values}. */
  parameters?: readonly StarterParameter[];
  /** Builds the bundle for a namespace; must be pure. May return a Promise (ADR 0036). */
  build(context: BundleContext): MaybePromise<ContentBundle>;
}

/** Every parameter of a bundle source at its default (ADR 0036 D5). */
function defaultValues(source: ContentBundleBuilder): Record<string, Json> {
  return Object.fromEntries(
    (source.parameters ?? []).map((parameter) => [parameter.id, parameter.default]),
  );
}

/**
 * A kind's `defaultDataFor(target)` result (ADR 0036 D8), or `undefined` when the kind has no
 * such hook or it throws or rejects (the caller falls back to `defaultData`).
 */
async function defaultDataFor(kind: ElementKind, target: TargetFacts): Promise<Json | undefined> {
  if (kind.defaultDataFor === undefined) return undefined;
  try {
    return await kind.defaultDataFor(target);
  } catch {
    return undefined;
  }
}

/** Options of {@link ProjectSession.newProject}. */
export interface NewProjectOptions {
  /** The starter whose bundle fills the new project. */
  starter?: ProjectStarter;
  /**
   * The id of a starter in {@link ProjectSession.library} (the New project dialog's choice);
   * `null` or absent with no {@link starter} is a blank project. Ignored when {@link starter}
   * is given.
   */
  starterId?: string | null;
  /** Any other bundle source, for example an example opened as a new project. */
  bundle?: ContentBundleBuilder;
  /** The target of the new project (ADR 0037 D4); default {@link ProjectSession.defaultTargetId}. */
  targetId?: string;
  /**
   * `BundleContext.values` for the starter's wizard (ADR 0040); merged over the parameters'
   * defaults.
   */
  values?: Record<string, Json>;
  /**
   * The project folder (absolute; created when missing, must be empty), so no folder picker is
   * shown: Very easy's name-only New (ADR 0083 D6). Its base name is the project name.
   */
  folder?: string;
  /**
   * The loaders chosen under **Which mod loader is it for?** (ADR 0159 D6), written as the
   * project's `msm.loaders` setting; absent or Fabric alone writes no setting.
   */
  loaders?: readonly ProjectLoader[];
  /**
   * The edition chosen under **Which Minecraft is it for?** (ADR 0160 D2), written as the
   * project's `msm.edition` setting; absent or Java writes no setting.
   */
  edition?: ProjectEdition | undefined;
  /**
   * Why the namespace the folder's name gives cannot be the mod's, or `undefined` when it can
   * (New project's answer for a mod made for Bedrock, ADR 0163 D7): nothing is made then.
   */
  refuseNamespace?(namespace: string): string | undefined;
}

/** Options of {@link ProjectSession.addBundle}. */
export interface AddBundleOptions {
  /** The project namespace the bundle is built for; created when the project lacks it. */
  namespace: string;
  /** The undo label; default `Copy example <title>`. */
  label?: string;
}

/** The result of {@link ProjectSession.addBundle}. */
export interface AddBundleResult {
  /** Element ids added, in bundle order. */
  added: ResourceLocation[];
  /**
   * Element ids skipped because the project (or the bundle, earlier) already has them, or,
   * for `pack.mcmeta` and mod metadata elements, already has one of that kind.
   */
  duplicates: ResourceLocation[];
  /**
   * Language files and tags the project already had, merged with the bundle's (missing keys or
   * values added, nothing overwritten; `mergeShared`), in bundle order. Includes those that
   * already held everything.
   */
  merged: ResourceLocation[];
  /** Assets written and recorded, as `<namespace>:<path>`. */
  assets: string[];
  /** Assets skipped because the project already records that path, as `<namespace>:<path>`. */
  skippedAssets: string[];
}

/** Options of {@link ProjectSession.applyChangeset}. */
export interface ApplyChangesetOptions {
  /**
   * Bytes written over asset files (the Creator's replaced textures), in the same undo step:
   * Undo restores the previous bytes (or removes a file that did not exist), Redo writes these
   * again (ADR 0045). Asset records are not changed. Writes equal to the current bytes are
   * left out.
   */
  writes?: readonly ChangeAsset[];
  /**
   * Assets whose records go in the same undo step (ADR 0150 D3: **Put Minecraft's back** on a
   * picture and its sidecar). Their bytes move to the trash as {@link ProjectSession.removeAsset}
   * moves them, and Undo brings them back. An asset the project does not record is left out.
   */
  removes?: readonly { readonly namespace: string; readonly path: string }[];
  /**
   * A point made before the change (ADR 0153 D3; B1277): `before` is its label ("Before the AI
   * helper's changes") and the undo label its reason. Made from the mod in memory and the
   * pictures and sounds on disk before anything is written; a point that fails never stops it.
   */
  history?: { readonly before: string };
  /**
   * A big change without a point before it (ADR 0162 D-l): while working together, a guest's waits
   * for the host's **Allow**. Every change with `history` is big already.
   */
  big?: true;
  /**
   * Project settings set in the same undo step (ADR 0151: Add to my open mod keeps the packs it
   * came from under `msm.source`); Undo puts the earlier values back.
   */
  settings?: Readonly<Record<string, Json>>;
}

export type {
  BringBackChoice,
  BringBackChoicesOutcome,
  BringBackOutcome,
  RestoreFromPointOutcome,
} from './history-restore';

type RestoreJobs = typeof import('./history-restore');
type RestoreArgs<K extends keyof RestoreJobs> = RestoreJobs[K] extends (
  host: RestoreHost,
  ...rest: infer A
) => unknown
  ? A
  : never;

/** The result of {@link ProjectSession.applyChangeset}. */
export interface ApplyChangesetResult {
  /** Item ids applied, in order. */
  applied: string[];
  /** Accepted item ids left out because they no longer fit the project. */
  skipped: string[];
  /** Files `options.writes` changed, as `<namespace>:<path>`. */
  written: string[];
  /** Assets `options.removes` removed, as `<namespace>:<path>`. */
  removed?: string[];
}

/**
 * The plugins' hooks and export steps (ADR 0137 D2 `hooks` and `exportSteps`, B855), given by
 * `plugins/hooks.ts` once the plugins have started ({@link ProjectSession.setPluginHooks}).
 * Opening and saving never wait for a hook.
 */
export interface SessionPluginHooks {
  /** `opened`, `saved`, `exported` or `playStarted`: sent, never waited for. */
  notify(event: HookEvent): void;
  /** Elements changed (each with its kind, or its kind before when it went). */
  elementsChanged(changes: readonly { id: ResourceLocation; kind: string }[]): void;
  /** `beforeExport` or `beforePlay`: the hooks' problems (an error blocks), 2 s a hook at most. */
  before(
    event: Extract<HookEvent, { hook: 'beforeExport' } | { hook: 'beforePlay' }>,
  ): Promise<Problem[]>;
  /** The plugins' export steps for one export, in folder order. */
  exportSteps(exporterId: string, target: TargetFacts): readonly ExportStep[];
}

/** The undo label of {@link ProjectSession.applyChangeset} (ADR 0041 D5). */
export const APPLY_CHANGESET_LABEL = 'Apply AI helper changes';

/**
 * The library contributions of the registered plugins (ADR 0020), filtered to what the
 * registered kinds support.
 */
export interface SessionLibrary {
  /**
   * Element templates in plugin order; a template counts only when its kind is one of its
   * own plugin's kinds. The first template with a given id wins.
   */
  templates: readonly ElementTemplate[];
  /** Project starters whose `requiresKinds` are all registered; first id wins. */
  starters: readonly ProjectStarter[];
  /** Examples whose `requiresKinds` are all registered; first id wins. */
  examples: readonly ExampleProject[];
}

/** A bundle checked against a project state, ready to write and apply. */
interface PreparedBundle {
  elements: Element[];
  /** Elements the project (or the bundle, earlier) already has, by id and kind (ADR 0156). */
  duplicates: ElementRef[];
  assets: { namespace: string; path: string; bytes: Uint8Array }[];
  skippedAssets: string[];
}

/**
 * `bundle` without its elements of the singleton kinds `state` already has
 * ({@link presentSingletonKinds}), and the ids left out.
 */
function withoutPresentSingletons(
  bundle: ContentBundle,
  state: Project,
): { bundle: ContentBundle; dropped: ResourceLocation[] } {
  const present = presentSingletonKinds(state);
  if (present.size === 0) return { bundle, dropped: [] };
  const dropped = bundle.elements.filter((entry) => present.has(entry.kind));
  if (dropped.length === 0) return { bundle, dropped: [] };
  return {
    bundle: { ...bundle, elements: bundle.elements.filter((entry) => !present.has(entry.kind)) },
    dropped: dropped.map((entry) => entry.id),
  };
}

/**
 * The bundle's language files and tags whose id `state` already has with the same kind: the
 * merged data of each ({@link mergeShared}; only those that change are in `updates`, keyed by
 * {@link elementKey}), and the remaining duplicates.
 */
function sharedMerges(
  bundle: ContentBundle,
  duplicates: readonly ElementRef[],
  state: Project,
): {
  merged: ResourceLocation[];
  updates: Map<string, { id: ResourceLocation; kind: string; data: Json }>;
  rest: ResourceLocation[];
} {
  const merged: ResourceLocation[] = [];
  const updates = new Map<string, { id: ResourceLocation; kind: string; data: Json }>();
  const rest: ResourceLocation[] = [];
  const done = new Set<string>();
  for (const duplicate of duplicates) {
    const id = duplicate.id as ResourceLocation;
    const element = findElement(state, id, duplicate.kind);
    const entries = bundle.elements.filter(
      (entry) => entry.id === id && entry.kind === duplicate.kind,
    );
    const mergeable = element !== undefined && isMergeableKind(element.kind);
    if (!mergeable) {
      rest.push(id);
      continue;
    }
    const key = elementKey(duplicate);
    if (done.has(key)) continue;
    done.add(key);
    merged.push(id);
    let data = element.data;
    for (const entry of entries) data = mergeShared(element.kind, data, entry.data);
    if (stableStringify(data) !== stableStringify(element.data)) {
      updates.set(key, { id, kind: element.kind, data });
    }
  }
  return { merged, updates, rest };
}

function dedupeById<T extends { id: string }>(entries: readonly T[]): T[] {
  const seen = new Set<string>();
  return entries.filter((entry) => {
    if (seen.has(entry.id)) return false;
    seen.add(entry.id);
    return true;
  });
}

/**
 * Checks a bundle against `state`: every kind registered, every id valid and allowed, every
 * asset a safe path with valid bytes. Elements and assets the project already has are
 * reported, not thrown.
 *
 * @throws Error If the bundle is invalid.
 */
function prepareBundle(
  bundle: ContentBundle,
  state: Project,
  registry: ElementKindRegistry,
  now: (() => string) | undefined,
): PreparedBundle {
  const spaces: IdSpacesLookup = (kind) => registry.idSpacesFor(kind);
  // Every element the project has, then every one the bundle adds, by id (ADR 0156 D1: an id
  // is taken only by an element whose kind's spaces meet).
  const held = new Map<string, string[]>();
  for (const element of projectElements(state)) {
    const kinds = held.get(element.id);
    if (kinds === undefined) held.set(element.id, [element.kind]);
    else kinds.push(element.kind);
  }
  const clashes = (ref: ElementRef): boolean =>
    (held.get(ref.id) ?? []).some(
      (kind) => kind === ref.kind || spacesMeet(spaces(kind), spaces(ref.kind)),
    );
  const prepared: PreparedBundle = { elements: [], duplicates: [], assets: [], skippedAssets: [] };
  for (const entry of bundle.elements) {
    if (registry.get(entry.kind) === undefined) {
      throw new Error(`Unknown element kind ${JSON.stringify(entry.kind)} for ${entry.id}.`);
    }
    assertElementIdAllowed(entry.kind, entry.id);
    const element = createElement({
      id: entry.id,
      kind: entry.kind,
      data: structuredClone(entry.data),
      ...(now === undefined ? {} : { now }),
      ...(entry.notes === undefined ? {} : { notes: entry.notes }),
      ...(entry.tags === undefined ? {} : { tags: entry.tags }),
    });
    if (clashes(element)) {
      prepared.duplicates.push({ id: element.id, kind: element.kind });
      continue;
    }
    const kinds = held.get(element.id);
    if (kinds === undefined) held.set(element.id, [element.kind]);
    else kinds.push(element.kind);
    prepared.elements.push(element);
  }
  const recorded = assetKeys(state);
  for (const asset of bundle.assets) {
    if (!isValidNamespace(asset.namespace)) {
      throw new Error(`Invalid namespace name ${JSON.stringify(asset.namespace)}.`);
    }
    const slash = asset.path.lastIndexOf('/');
    const reason = assetImportError(
      slash < 0 ? '.' : asset.path.slice(0, slash),
      asset.path.slice(slash + 1),
      asset.bytes,
    );
    if (slash < 0 || reason !== undefined) {
      throw new Error(`Asset ${asset.namespace}:${asset.path}: ${reason ?? 'not in a folder.'}`);
    }
    const key = `${asset.namespace}\u0000${asset.path}`;
    if (recorded.has(key)) {
      prepared.skippedAssets.push(`${asset.namespace}:${asset.path}`);
      continue;
    }
    recorded.add(key);
    prepared.assets.push({ namespace: asset.namespace, path: asset.path, bytes: asset.bytes });
  }
  return prepared;
}

/**
 * One undoable command adding a prepared bundle: missing namespaces, then elements, then
 * asset records.
 */
function bundleCommand(
  prepared: PreparedBundle,
  label: string,
  spaces: IdSpacesLookup,
): ProjectCommand {
  const namespaces = new Set<string>();
  for (const element of prepared.elements) {
    namespaces.add(element.id.slice(0, element.id.indexOf(':')));
  }
  for (const asset of prepared.assets) namespaces.add(asset.namespace);
  const adds = prepared.elements.map((element) => commands.addElement(element, { spaces }));
  const assets = prepared.assets.map((asset) =>
    commands.addAsset(asset.namespace, {
      path: asset.path,
      mediaType: mediaTypeForPath(asset.path),
    }),
  );
  const namespaceAdds = [...namespaces].sort().map((name) => ({
    name,
    command: commands.addNamespace(name),
  }));
  return {
    id: 'app.add-bundle',
    label,
    apply(draft) {
      for (const { name, command } of namespaceAdds) {
        if (!draft.namespaces.some((entry) => entry.name === name)) command.apply(draft);
      }
      for (const command of adds) command.apply(draft);
      for (const command of assets) command.apply(draft);
    },
  };
}

type UpgradeModules = [typeof import('./upgrade/dry-run'), typeof import('./upgrade/saved-report')];
let upgradeModules: Promise<UpgradeModules> | null = null;

/**
 * The dry run and the saved reports (ADR 0136 D4, D6), loaded with the first move or report
 * (a lazy chunk with the upgrade code of `@msm/core`, not part of first paint).
 */
function loadUpgradeModules(): Promise<UpgradeModules> {
  upgradeModules ??= Promise.all([import('./upgrade/dry-run'), import('./upgrade/saved-report')]);
  return upgradeModules;
}

/** One upgrade dry run the session keeps (ADR 0136 D4, B816). */
interface DryRunEntry {
  /** The project state it ran on. */
  state: Project;
  /** Aborts it (an edit, a newer state, the session closing). */
  controller: AbortController;
  promise: Promise<UpgradeDryRun>;
  /** Its result, once it finished. */
  settled?: UpgradeDryRun;
}

/** Problem codes the session itself reports. */
export const SessionProblemCodes = {
  unknownTarget: 'project.unknown-target',
  overwritesSkippedFile: 'project.overwrites-skipped-file',
  schemasUnavailable: 'schema.unavailable',
  assetTrashFailed: 'assets.trash-failed',
  /** A modpack file a move to another version re-pins could not be written (B821, warning). */
  modpackRepinFailed: 'modpack.repin-failed',
  /** The injected mcfunction checker failed; the function is not checked. */
  mcfunctionUnavailable: 'mcfunction.unavailable',
  /** A rename onto an id that already exists (from `@msm/core`). */
  renameConflict: ProblemCodes.refsRenameConflict,
  /** An imported element whose id the project (or an earlier imported file) already has. */
  importDuplicateId: 'import.duplicate-id',
  /** A target without a `migrateFrom` hook: an upgrade only changes the target id. */
  noMigrationNeeded: 'target.no-migration-needed',
  /** An imported asset whose path the project already records. */
  importDuplicateAsset: 'import.duplicate-asset',
  /** No registered importer accepts the file's extension. */
  importUnsupported: 'import.unsupported-file',
  /** An importer threw, or produced something the project cannot hold. */
  importFailed: 'import.failed',
  /** A replacement file imported no element of the replaced element's kind. */
  importKindMismatch: 'import.kind-mismatch',
  /** The named plugin exporter is not registered. */
  unknownExporter: 'export.unknown-exporter',
  /** The injected TypeScript service failed; scripts are not checked (reported once). */
  scriptingUnavailable: 'session.scripting-unavailable',
  /** The Java project's root folder already holds files (ADR 0033 D4); nothing is written. */
  folderNotEmpty: 'export.folder-not-empty',
  /**
   * A `sounds.json` event key written as a plain string where the game reads a registered
   * sound event (error; the `{ "sound_id": ... }` form names it).
   */
  unregisteredSoundEvent: UNREGISTERED_SOUND_EVENT,
  /**
   * A vanilla data pack file left out because it names an id or `#tag` only the Fabric mod
   * jar provides (warning, ADR 0066).
   */
  modOnlyReference: MOD_ONLY_REFERENCE,
  /** A vanilla data pack function that names mod-only content (warning, ADR 0066). */
  modOnlyFunction: MOD_ONLY_FUNCTION,
  /** A vanilla pack export of a project with rules: rules need the mod jar (info, ADR 0082 D10). */
  rulesNeedJar: RulesSessionProblemCodes.needsJar,
  /** A rule that needs a script, left out of the Java eject (warning, ADR 0082 D10). */
  rulesNotInEject: RulesSessionProblemCodes.notInEject,
} as const;

/**
 * Where removed assets' bytes wait so that undo can restore them (project-relative). The
 * folder is emptied when a project is opened or created: the undo history starts empty then,
 * so nothing in it can be restored any more. It is not emptied on save, because the undo
 * history survives a save.
 */
export const ASSET_TRASH_DIR = '.msm/trash';

/**
 * Where the bytes of undoable asset writes wait (ADR 0045, project-relative): for each write,
 * `<token>/before` (the bytes it replaced, absent when there was no file) and `<token>/after`
 * (the bytes it wrote). Emptied with the trash when a project is opened or created.
 */
export const ASSET_UNDO_DIR = '.msm/undo';

/** The {@link CommandEffect} type of an undoable asset byte write (ADR 0045). */
export const ASSET_WRITE_EFFECT = 'app.asset-write';

/** The `data` of an {@link ASSET_WRITE_EFFECT} effect. */
interface AssetWriteData {
  /** The live file, `assets/<namespace>/<path>`. */
  file: string;
  /** The stored bytes it replaced, or `null` when no file existed. */
  before: string | null;
  /** The stored bytes it writes. */
  after: string;
}

function isAssetWrite(effect: CommandEffect): effect is CommandEffect & { data: AssetWriteData } {
  return effect.type === ASSET_WRITE_EFFECT && typeof effect.data === 'object';
}

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  return a.length === b.length && a.every((byte, index) => byte === b[index]);
}

/** Lowering problem codes {@link ProjectSession.checkProject} reports. */
/** Kinds whose changes can change the texture transparency warnings (ADR 0059 D4). */
const TEXTURE_KINDS: ReadonlySet<string> = new Set(['msm:block', 'minecraft:model']);

const LOWERING_CONFLICT_CODES: ReadonlySet<string> = new Set([
  ProblemCodes.loweringConflict,
  ProblemCodes.loweringMergeConflict,
]);

/** `namespace` + asset `path` pairs of a project, keyed `<ns>\u0000<path>`. */
function assetKeys(project: Project | null): Set<string> {
  const keys = new Set<string>();
  for (const namespace of project?.namespaces ?? []) {
    for (const asset of namespace.assets) keys.add(`${namespace.name}\u0000${asset.path}`);
  }
  return keys;
}

function baseName(path: string): string {
  const parts = path.split(/[\\/]/).filter((part) => part !== '');
  return parts[parts.length - 1] ?? 'Untitled';
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Whether pointer `path` is `hidden` or inside it. */
function isUnder(path: string, hidden: string): boolean {
  return path === hidden || path.startsWith(`${hidden}/`);
}

/** The kind of buildings (structure templates), whose command blocks are checked (B749). */
const STRUCTURE_TEMPLATE_KIND = 'minecraft:structure_template';

/** Whether a building's palette has a command block, so its commands are worth checking. */
function hasCommandBlocks(element: Element): boolean {
  if (element.kind !== STRUCTURE_TEMPLATE_KIND) return false;
  const data = element.data;
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return false;
  const palette = data.palette;
  return (
    Array.isArray(palette) &&
    palette.some((entry) => typeof entry === 'string' && entry.includes('command_block'))
  );
}

function elementsById(project: Project | null): Map<ResourceLocation, Element> {
  const map = new Map<ResourceLocation, Element>();
  for (const namespace of project?.namespaces ?? []) {
    for (const element of namespace.elements) map.set(element.id, element);
  }
  return map;
}

/**
 * Every element of a project keyed by {@link elementKey} (its kind and id, ADR 0156 D4), in
 * project order: two elements that share an id are two entries.
 */
function elementsByKey(project: Project | null): Map<string, Element> {
  const map = new Map<string, Element>();
  for (const namespace of project?.namespaces ?? []) {
    for (const element of namespace.elements) map.set(elementKey(element), element);
  }
  return map;
}

/** The element of an expansion origin key's element part: `<id>`, or `<kind> <id>` for a shared id. */
function originElementKey(part: string, project: Project): string | undefined {
  if (part.includes(' ')) return part;
  const element = findElement(project, part as ResourceLocation);
  return element === undefined ? undefined : elementKey(element);
}

/** `{ kind }` when a kind is given, else nothing: the commands' options (ADR 0156 D4). */
function kindOption(kind: string | undefined): { kind?: string } {
  return kind === undefined ? {} : { kind };
}

/**
 * After a thing is removed, its Bedrock extras (`msm:bedrock_extras` naming its id in `for`, ADR
 * 0160 D4) go too when no other thing has that id (ids are unique within an id space, ADR 0156),
 * in the same undo step (FX11); since B1446 by kind, so a recipe's extras go with the recipe and
 * a block's with the block when the two share an id. Read by kind: the Bedrock plugin is not loaded for it.
 */
function removeExtrasOf(draft: Parameters<ProjectCommand['apply']>[0], id: string): void {
  // Bedrock's own kinds (`msm:bedrock_extras`, `msm:bedrock_file`) are no thing extras add to.
  const left = draft.namespaces
    .flatMap((namespace) => namespace.elements)
    .filter((one) => one.id === id && !one.kind.startsWith('msm:bedrock_'))
    .map((one) => one.kind);
  // Extras stay while a thing of a kind that has their file is left (B1446: by kind, so a recipe
  // and a block of one id each keep their own).
  const stays = (file: unknown): boolean => {
    const kinds =
      typeof file === 'string' && Object.hasOwn(EXTRAS_FILE_KINDS, file)
        ? EXTRAS_FILE_KINDS[file]
        : undefined;
    return kinds === undefined ? left.length > 0 : left.some((kind) => kinds.includes(kind));
  };
  for (const namespace of draft.namespaces) {
    namespace.elements = namespace.elements.filter((one) => {
      if (one.kind !== 'msm:bedrock_extras') return true;
      const data = one.data as { for?: unknown; file?: unknown } | null;
      return data?.for !== id || stays(data?.file);
    });
  }
}

/** The kinds whose Bedrock file each extras file type is (an item file may be a block's item). */
const EXTRAS_FILE_KINDS: Readonly<Record<string, readonly string[]>> = {
  block: ['msm:block'],
  item: ['msm:item', 'msm:block'],
  entity: ['msm:entity'],
  spawn_rules: ['msm:entity'],
  client_entity: ['msm:entity'],
  recipe: ['minecraft:recipe'],
  loot_table: ['minecraft:loot_table'],
  function: ['minecraft:function'],
};

/** The element data commands' options from the session's: a coalescing key and a kind. */
function editOptions(options: { coalesce?: string; kind?: string }): {
  coalesce?: string;
  kind?: string;
} {
  return {
    ...(options.coalesce === undefined ? {} : { coalesce: options.coalesce }),
    ...kindOption(options.kind),
  };
}

/** Whether two references are one: the same element, place, span and target. */
function sameReference(a: Reference, b: Reference): boolean {
  return (
    a.from === b.from &&
    (a.fromKind ?? '') === (b.fromKind ?? '') &&
    a.path === b.path &&
    a.to === b.to &&
    a.registry === b.registry &&
    a.range?.start === b.range?.start &&
    a.range?.end === b.range?.end
  );
}

/**
 * `problems` found on `element` given its kind when its id is shared (`shared`, ADR 0156 D6), so
 * two elements' problems stay apart; for an id held once they are returned as they are.
 */
function withElementKind(
  problems: readonly Problem[],
  element: Element,
  shared: ReadonlyMap<string, readonly string[]>,
): Problem[] {
  if (!shared.has(element.id)) return [...problems];
  return problems.map((problem) =>
    problem.elementId === element.id && problem.elementKind === undefined
      ? { ...problem, elementKind: element.kind }
      : problem,
  );
}

/**
 * `problems` with each problem on a shared id of `project` that names no kind given one
 * (ADR 0156 D6): `kindOf(problem)`, else none. Problems on ids held once are returned as they
 * are, so a project whose ids are unique sees no change.
 */
function withSharedKinds(
  problems: readonly Problem[],
  shared: ReadonlyMap<string, readonly string[]>,
  kindOf: (problem: Problem, kinds: readonly string[]) => string | undefined,
): Problem[] {
  if (shared.size === 0) return [...problems];
  return problems.map((problem) => {
    if (problem.elementId === undefined || problem.elementKind !== undefined) return problem;
    const kinds = shared.get(problem.elementId);
    if (kinds === undefined) return problem;
    const kind = kindOf(problem, kinds);
    return kind === undefined ? problem : { ...problem, elementKind: kind };
  });
}

/**
 * A validator's problems on shared ids given a kind (ADR 0156 D6): the one kind holding the id
 * that the validator reads, else the first by kind order.
 */
function withValidatorKinds(
  problems: readonly Problem[],
  validatorKinds: readonly string[],
  project: Project,
): Problem[] {
  return withSharedKinds(problems, sharedIds(project), (_problem, kinds) => {
    const read = kinds.filter((kind) => validatorKinds.includes(kind));
    return read.length === 1 ? read[0] : kinds[0];
  });
}

/**
 * A signature of each element an expansion patched: its expanded data and the origins of its
 * patches, so a validation pass can tell which expanded elements changed.
 */
function patchedSignatures(expansion: ExpandProjectResult): Map<string, string> {
  const origins = new Map<string, [string, string, string][]>();
  for (const [key, origin] of expansion.origins) {
    const hash = key.indexOf('#');
    const element = originElementKey(key.slice(0, hash), expansion.project);
    if (element === undefined) continue;
    const list = origins.get(element) ?? [];
    list.push([key.slice(hash + 1), origin.elementId, origin.pointer]);
    origins.set(element, list);
  }
  const elements = elementsByKey(expansion.project);
  const signatures = new Map<string, string>();
  for (const [key, list] of origins) {
    signatures.set(key, stableStringify({ data: elements.get(key)?.data ?? null, origins: list }));
  }
  return signatures;
}

/**
 * A lowered file's path as `target`'s game reads it: a data pack path moved by
 * `folders.dataRenamed` (ADR 0158 A4), as the lowering driver moves it before an export sees the
 * file, so a file's owner is found by the path the export has. Only data pack paths can move: no
 * other layer has a renamed folder.
 */
function pathOnTarget(path: string, target: Target): string {
  const renamed = target.folders.dataRenamed;
  return renamed ? renamedDataPath(path, renamed) : path;
}

/**
 * The layers an element's errors block in an export: its lowered files' layers; a rule book
 * always counts as `msm` (its rules reach the game only through the mod jar, ADR 0082 D10,
 * even when it lowers to nothing because every rule is plain).
 */
function blockingLower(
  registry: ElementKindRegistry,
  target: Target,
): (element: Element) => MaybePromise<readonly { layer: OutputFile['layer'] }[]> {
  return async (element) => {
    if (element.kind === RULES_KIND) return [{ layer: 'msm' }];
    const kind = registry.get(element.kind);
    if (kind === undefined) return [];
    return kind.lower(element, target);
  };
}

/** A project session over a {@link PlatformAdapter}. */
/** The `id` of a written `fabric.mod.json`, or `undefined` when it has none. */
function modIdOf(bytes: Uint8Array | undefined): string | undefined {
  if (bytes === undefined) return undefined;
  try {
    const parsed: unknown = JSON.parse(new TextDecoder().decode(bytes));
    if (typeof parsed !== 'object' || parsed === null) return undefined;
    const id = (parsed as Record<string, unknown>).id;
    return typeof id === 'string' && FABRIC_MOD_ID_PATTERN.test(id) ? id : undefined;
  } catch {
    return undefined;
  }
}

export class ProjectSession {
  readonly registry = new ElementKindRegistry();
  /** The id spaces of a kind (ADR 0156 D2), for the add and rename commands. */
  readonly #spaces: IdSpacesLookup = (kind) => this.registry.idSpacesFor(kind);
  readonly #platform: PlatformAdapter;
  readonly #fs: ProjectFileSystem;
  /** The open mod's points made by themselves (ADR 0153 D3, B1277). */
  readonly #history: HistoryPoints;
  readonly #now: (() => string) | undefined;
  #plugins: readonly Plugin[];
  #externalPluginIds: ReadonlySet<string>;
  #externalStatus: ExternalPluginStatus | undefined;
  /** Stops listening to {@link #externalStatus} (B842: the plugins can change while the session runs). */
  #unsubscribeStatus: (() => void) | undefined;
  #externalSymbols: readonly VanillaMcdocSymbols[];
  #library: SessionLibrary;
  /** The loaded targets: the given ones, then each one {@link loadTarget} loaded. */
  #targets: readonly SessionTarget[];
  readonly #validationDelay: number;
  readonly #mcfunction: McfunctionChecker | undefined;
  readonly #scripting: ScriptingChecker | undefined;
  readonly #scriptTypings: string;
  #importers: readonly RegisteredImporter[];
  #validators: readonly RegisteredValidator[];
  #exporters: readonly Exporter[];
  readonly #contentJarExporter: Exporter;
  readonly #javaProjectExporter: Exporter;
  #kindPlugins: ReadonlyMap<string, string>;
  #scriptingProblem: Problem | null = null;
  #validatorProblems = new Map<string, Problem[]>();
  #pendingValidators = new Set<string>();
  readonly #loadedSchemas = new Map<string, SchemaContext>();
  /** Counts the plugin sets taken by `setExternalPlugins`; see {@link schemasVersion}. */
  #schemasVersion = 0;
  /** `defaultDataFor(target)` results per target id, then per kind id (ADR 0036 D8). */
  readonly #kindDefaults = new Map<string, ReadonlyMap<string, Json>>();
  #availableTargets: readonly TargetFacts[] | null = null;
  #referenceCache: {
    state: Project;
    context: SchemaContext | null;
    index: ReferenceIndex;
  } | null = null;
  #renameProblems: Problem[] = [];
  /** The ids that already left MSM (ADR 0102 D4), read on open; `null` before. */
  #exportedIds: ExportedIdsRecord | null = null;
  readonly #listeners = new Set<(snapshot: SessionSnapshot) => void>();
  readonly #schemaCache = new Map<string, Promise<SchemaContext>>();
  #stack: CommandStack | null = null;
  /** Working together's bridge (ADR 0162, B1477), loaded the first time the mod is shared. */
  #together: TogetherHook | null = null;
  #unsubscribeStack: (() => void) | null = null;
  #root: string | null = null;
  #manifest: SaveManifest | undefined;
  #loadProblems: readonly Problem[] = [];
  #targetProblems: readonly Problem[] = [];
  #schemaLoadProblems: readonly Problem[] = [];
  /** Each element's own problems, by {@link elementKey} (ADR 0156 D4). */
  #schemaProblems = new Map<string, Problem[]>();
  /** The elements waiting for the schema pass, by {@link elementKey}. */
  #pending = new Set<string>();
  #lastState: Project | null = null;
  #timer: ReturnType<typeof setTimeout> | null = null;
  #validation: Promise<void> = Promise.resolve();
  #assetOps: Promise<void> = Promise.resolve();
  /** Numbers the stored asset writes (ADR 0045). */
  #writeCounter = 0;
  #assetProblems: Problem[] = [];
  /** Layers of project textures, cleared when asset bytes may have changed (ADR 0059 D4). */
  readonly #textureLayers = new TextureLayerCache();
  /** `blocks-items.transparent-texture-on-solid-block` warnings of the last texture pass. */
  #textureProblems: Problem[] = [];
  /** The changes to Minecraft of the last pass (ADR 0150 D8, B1225): their notes and view. */
  #minecraft: MinecraftChangesFound | null = null;
  /** What the changes pass keeps between passes (the kinds' places, the listing). */
  readonly #minecraftMemo: object = {};
  /** Will it slow the game?'s warnings of the last pass (ADR 0154 D9, B1292). */
  #perfProblems: Problem[] = [];
  /** The last expansion asked for, by project state and target (ADR 0082 D9). */
  #expansionCache: {
    project: Project;
    targetId: string;
    result: Promise<ExpandProjectResult>;
  } | null = null;
  /** The expansion the last validation pass read (for {@link rulesView}). */
  #lastExpansion: ExpandProjectResult | null = null;
  /** The expanders' own problems in the last validation pass (`rules.*`, `core.expansion-*`). */
  #expansionProblems: readonly Problem[] = [];
  /** {@link patchedSignatures} of the last validation pass. */
  #patchedSignatures = new Map<string, string>();
  /** The generated rule scripts of the export running now, by lowered path. */
  #ruleScripts = new Map<string, RuleScriptSource>();
  /**
   * The exporters' `transpileScript` option over the scripting service, empty without one (the
   * exporters then say `export.transpiler-missing` or leave scripts out, each in its own words).
   */
  #transpileScript: { transpileScript?: ReturnType<typeof scriptTranspiler> } = {};
  /**
   * The Paper exporter's `checkPaperScript` (ADR 0144 A8, B1109): what a script of the project's
   * own names beyond the Paper typings, asked of the scripting service; empty for a script that
   * may go into a Paper plugin. It throws without a service, and the script is then refused as
   * before. The check is loaded by `import()`, never at first paint.
   */
  readonly #checkPaperScript = async (path: string, source: string): Promise<string[]> =>
    (await import('./paper-script')).paperScriptOutside(
      this.#scripting,
      source,
      path,
      this.#scriptTypings,
    );
  /** Whether blocks, models or texture bytes changed since the last texture pass. */
  #texturesPending = false;
  /** The plugins' hooks and export steps (B855), or `null` before the plugins start. */
  #pluginHooks: SessionPluginHooks | null = null;
  #generation = 0;
  #snapshot: SessionSnapshot = EMPTY;

  /**
   * @param platform - Host services; `platform.fs` is scoped to the open root.
   * @param options - Plugins, targets, clock and validation debounce.
   */
  /** The options this session was made with, for {@link createScratch}. */
  #options: ProjectSessionOptions;
  /** Upgrade dry runs by target id, for one project state each (ADR 0136 D4, B816). */
  readonly #dryRuns = new Map<string, DryRunEntry>();
  /** The dry run's scratch session over the moved copy, kept warm once made. */
  #dryRunScratch: { session: ProjectSession; files: DryRunFileSystem } | null = null;
  /** One scratch run at a time. */
  #dryRunQueue: Promise<unknown> = Promise.resolve();
  /** The saved moves of the open project, newest first, once read. */
  #savedUpgrades: { root: string | null; list: SavedUpgrade[] } | null = null;
  /** {@link loweredElements}' answers by project state and target id (B819). */
  readonly #loweredElements = new WeakMap<Project, Map<string, Promise<LoweredElements>>>();
  /** `openUpgradeItemsOf` of the saved-report module, once it is loaded. */
  #openUpgradeItemsOf: typeof import('./upgrade/saved-report')['openUpgradeItemsOf'] | null = null;

  constructor(platform: PlatformAdapter, options: ProjectSessionOptions = {}) {
    this.#options = options;
    this.#platform = platform;
    this.#history = new HistoryPoints(platform.history, this.registry);
    this.#fs = this.#history.watch(platform.fs);
    this.#now = options.now;
    const builtIn = options.plugins ?? [];
    for (const plugin of builtIn) registerPlugin(this.registry, plugin);
    const external: Plugin[] = [];
    for (const plugin of options.externalPlugins ?? []) {
      try {
        registerPlugin(this.registry, plugin);
        external.push(plugin);
      } catch {
        // `loadExternalPlugins` already refuses clashes; a facade that still fails is skipped.
      }
    }
    this.#plugins = [...builtIn, ...external];
    this.#externalPluginIds = new Set(external.map((plugin) => plugin.id));
    this.#externalStatus = options.externalPluginStatus;
    this.#externalSymbols = options.externalSymbols ?? [];
    // A plugin that fails later blocks the export of its elements (`plugin.unavailable`).
    this.#unsubscribeStatus = this.#externalStatus?.subscribe(() => this.#publish());
    this.#targets = options.targets ?? [];
    this.#validationDelay = options.validationDelay ?? 150;
    this.#mcfunction = options.mcfunction;
    this.#scripting = options.scripting;
    this.#scriptTypings = options.scriptTypings ?? MSM_RUNTIME_TYPINGS;
    this.#library = this.#collectLibrary();
    const kindPlugins = new Map<string, string>();
    for (const plugin of this.#plugins) {
      for (const kind of plugin.contributes.elementKinds ?? []) {
        if (!kindPlugins.has(kind.id)) kindPlugins.set(kind.id, plugin.id);
      }
    }
    this.#kindPlugins = kindPlugins;
    this.#importers = Object.freeze(collectImporters(this.#plugins, options.targetImporters));
    this.#validators = Object.freeze(collectValidators(this.#plugins));
    this.#exporters = Object.freeze(
      dedupeById(this.#plugins.flatMap((plugin) => plugin.contributes.exporters ?? [])),
    );
    // One transpiler for every exporter that carries scripts (the mod jar, the Java project,
    // the Paper plugin): TypeScript in main, a generated rule script's errors on its rule.
    if (options.scripting !== undefined) {
      this.#transpileScript = {
        transpileScript: scriptTranspiler(options.scripting, (file) => this.#ruleScripts.get(file)),
      };
    }
    // The runtime version defaults to `meta.msmVersion`, the app's version (ADR 0026 D4);
    // main finds the open project's target's jar (packaged resources or
    // `engine-mod/build/libs/`). GeckoLib (ADR 0029
    // D4) is asked for only when the project has entities and nesting is on; main serves it from
    // its download cache or downloads it once for the open project's target.
    this.#contentJarExporter = createFabricContentJarExporter({
      // ADR 0038 D4: one runtime jar per target.
      loadRuntimeJar: async () => (await platform.exports.runtimeJar(this.target.id)) ?? undefined,
      loadGeckolibJar: async () =>
        (await platform.exports.geckolibJar(this.target.id)) ?? undefined,
      // Scripts are transpiled by TypeScript in main (ADR 0031 D2), for export and Test in
      // Minecraft alike.
      ...this.#transpileScript,
    });
    // ADR 0033 D2: main serves the Gradle wrapper (packaged resources or `engine-mod/`).
    // ADR 0142 D10 (B1013, wired by B1016): scripts go into the Java project too, transpiled
    // as for the mod jar; without a scripting service they are left out with
    // `export.scripts-not-ejected`, as before.
    this.#javaProjectExporter = createJavaProjectExporter({
      loadGradleWrapper: async () => (await platform.exports.gradleWrapper()) ?? undefined,
      ...this.#transpileScript,
    });
  }

  /**
   * Replaces the third-party plugins while the session runs (ADR 0137 D7, B842; spike B840 S9):
   * plugins start after first paint, and one can be started, stopped or started again with a
   * mod open. The kinds of a plugin are registered the first time it comes and stay registered
   * (the kind registry has no way back, so a stopped plugin's kinds stay, unavailable, as a
   * failed plugin's do; their elements still round-trip). The plugin lists (library, kinds by
   * plugin, importers, validators, exporters) are built again, the schema contexts are dropped
   * so they are built again with the plugins' symbols, load problems about kinds that are now
   * registered go, and the open mod is checked again.
   *
   * @param set - The plugins (facades in folder order), their schema exports and their states.
   */
  setExternalPlugins(set: {
    plugins: readonly Plugin[];
    symbols: readonly VanillaMcdocSymbols[];
    status: ExternalPluginStatus;
  }): void {
    const builtIn = this.#options.plugins ?? [];
    const external: Plugin[] = [];
    for (const plugin of set.plugins) {
      const fresh = (plugin.contributes.elementKinds ?? []).filter(
        (kind) => this.registry.get(kind.id) === undefined,
      );
      try {
        registerPlugin(this.registry, { ...plugin, contributes: { elementKinds: fresh } });
        external.push(plugin);
      } catch {
        // `plugins/registry.ts` already refuses clashes; a facade that still fails is skipped.
      }
    }
    this.#plugins = [...builtIn, ...external];
    this.#externalPluginIds = new Set(external.map((plugin) => plugin.id));
    if (this.#externalStatus !== set.status) {
      this.#unsubscribeStatus?.();
      this.#externalStatus = set.status;
      this.#unsubscribeStatus = set.status.subscribe(() => this.#publish());
    }
    this.#externalSymbols = set.symbols;
    this.#options = {
      ...this.#options,
      externalPlugins: set.plugins,
      externalSymbols: set.symbols,
      externalPluginStatus: set.status,
    };
    this.#library = this.#collectLibrary();
    const kindPlugins = new Map<string, string>();
    for (const plugin of this.#plugins) {
      for (const kind of plugin.contributes.elementKinds ?? []) {
        if (!kindPlugins.has(kind.id)) kindPlugins.set(kind.id, plugin.id);
      }
    }
    this.#kindPlugins = kindPlugins;
    this.#importers = Object.freeze(collectImporters(this.#plugins, this.#options.targetImporters));
    this.#validators = Object.freeze(collectValidators(this.#plugins));
    this.#exporters = Object.freeze(
      dedupeById(this.#plugins.flatMap((plugin) => plugin.contributes.exporters ?? [])),
    );
    // Built with the plugins' symbols of before: built again on the next use, and the views
    // holding a context ask again (`schemasVersion`, B862).
    this.#schemaCache.clear();
    this.#schemasVersion += 1;
    this.#loadedSchemas.clear();
    this.#kindDefaults.clear();
    this.#referenceCache = null;
    this.#expansionCache = null;
    const stack = this.#stack;
    if (stack !== null) {
      this.#loadProblems = this.#loadProblems.filter((problem) => {
        if (problem.code !== ProblemCodes.elementUnknownKind || problem.elementId === undefined) {
          return true;
        }
        const element = findElement(stack.state, problem.elementId, problem.elementKind);
        return element === undefined || this.registry.get(element.kind) === undefined;
      });
      for (const key of elementsByKey(stack.state).keys()) this.#pending.add(key);
      for (const entry of this.#validators) this.#pendingValidators.add(entry.validator.id);
      this.#scheduleValidation(0);
    }
    this.#publish();
  }

  /**
   * Takes the plugins' hooks and export steps (B855; `plugins/hooks.ts`), or `null` to drop
   * them. Scratch sessions never have any.
   */
  setPluginHooks(hooks: SessionPluginHooks | null): void {
    this.#pluginHooks = hooks;
  }

  /** Sends a hook notification; a failing hooks object never reaches the caller. */
  #notifyHooks(event: HookEvent): void {
    try {
      this.#pluginHooks?.notify(event);
    } catch {
      // A notification is never the user's problem.
    }
  }

  /**
   * The plugins' `beforePlay` hooks (B855, `game:hooks`): their problems, 2 s a hook at most;
   * an error blocks Play. Empty without plugins.
   */
  async pluginBeforePlay(): Promise<Problem[]> {
    if (this.#pluginHooks === null || this.#stack === null) return [];
    try {
      return await this.#pluginHooks.before({ hook: 'beforePlay' });
    } catch {
      return [];
    }
  }

  /**
   * The script typings (`msm-runtime.d.ts`, ADR 0032 D5) the Script Studio gives Monaco and
   * the session writes to `.msm/msm-runtime.d.ts`.
   */
  get scriptTypings(): string {
    return this.#scriptTypings;
  }

  /** The id of the plugin that contributes each registered kind, by kind id. */
  get kindPlugins(): ReadonlyMap<string, string> {
    return this.#kindPlugins;
  }

  /** The options the Fabric mod jar export declares, shown in its dialog (ADR 0027 D2). */
  get fabricJarOptions(): readonly ExporterOption[] {
    return this.#contentJarExporter.options ?? [];
  }

  /** The third-party plugins found at start-up and their states (ADR 0035 D4). */
  get externalPlugins(): readonly ExternalPluginState[] {
    return this.#externalStatus?.states ?? [];
  }

  /**
   * `plugin.unavailable` errors (ADR 0035 D4), one per element whose kind belongs to a
   * registered third-party plugin that has failed since start-up. They block export.
   */
  #unavailablePluginProblems(project: Project): Problem[] {
    const status = this.#externalStatus;
    if (status === undefined) return [];
    const failed = new Set(
      status.states
        .filter((state) => state.state === 'failed' && this.#externalPluginIds.has(state.id))
        .map((state) => state.id),
    );
    if (failed.size === 0) return [];
    const kinds = new Map<string, string>();
    for (const plugin of this.#plugins) {
      if (!failed.has(plugin.id)) continue;
      for (const kind of plugin.contributes.elementKinds ?? []) kinds.set(kind.id, plugin.id);
    }
    const problems: Problem[] = [];
    for (const element of projectElements(project)) {
      const pluginId = kinds.get(element.kind);
      if (pluginId === undefined) continue;
      problems.push({
        severity: 'error',
        code: PluginProblemCodes.unavailable,
        elementId: element.id,
        message: `${element.id} cannot be exported: its plugin ${pluginId} stopped working. Restart MCSuperMods to load it again.`,
      });
    }
    return problems;
  }

  /** The registered plugins' importers, in plugin order (first id wins). */
  get importers(): readonly RegisteredImporter[] {
    return this.#importers;
  }

  /** The registered plugins' exporters, in plugin order (first id wins). */
  get pluginExporters(): readonly Exporter[] {
    return this.#exporters;
  }

  #collectLibrary(): SessionLibrary {
    const registered = (kind: string): boolean => this.registry.get(kind) !== undefined;
    // A plugin may contribute a template for a kind another loaded plugin registers (worldgen's
    // dimension types, scripting's creative tab); only a template whose kind no plugin
    // registers is refused.
    const templates = this.#plugins.flatMap((plugin) =>
      (plugin.contributes.elementTemplates ?? []).filter((template) => registered(template.kind)),
    );
    const supported = (entry: { requiresKinds: readonly string[] }): boolean =>
      entry.requiresKinds.every(registered);
    return Object.freeze({
      templates: Object.freeze(dedupeById(templates)),
      starters: Object.freeze(
        dedupeById(
          this.#plugins.flatMap((plugin) => plugin.contributes.projectStarters ?? []),
        ).filter(supported),
      ),
      examples: Object.freeze(
        dedupeById(this.#plugins.flatMap((plugin) => plugin.contributes.examples ?? [])).filter(
          supported,
        ),
      ),
    });
  }

  /**
   * The registered plugins' templates, starters and examples (ADR 0020), filtered to the
   * registered kinds. Fixed for the session's lifetime.
   */
  get library(): SessionLibrary {
    return this.#library;
  }

  /**
   * Changes whenever the plugins change while the session runs (`setExternalPlugins`), so the
   * schema context from {@link schemas} may be out of date: a view holding one asks again
   * (`useSchemaContext`). A plugin added from a file with a mod open brings its schemas so
   * (B862). Published with the snapshot.
   */
  get schemasVersion(): number {
    return this.#schemasVersion;
  }

  /** The current snapshot. */
  get snapshot(): SessionSnapshot {
    return this.#snapshot;
  }

  /** Subscribes to snapshot changes; returns an unsubscribe function. */
  subscribe(listener: (snapshot: SessionSnapshot) => void): () => void {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }

  /** Command palette entries the registered plugins contribute, in plugin order. */
  get pluginCommands(): readonly Command[] {
    return this.#plugins.flatMap((plugin) => plugin.contributes.commands ?? []);
  }

  /**
   * The live problems of one element. With `kind`, only that element's when another shares the
   * id (ADR 0156 D4): a problem that names another kind is left out; one that names no kind is
   * on an id held once, or was not placed by its maker.
   */
  problemsFor(elementId: ResourceLocation, kind?: string): Problem[] {
    return this.#snapshot.problems.filter(
      (problem) =>
        problem.elementId === elementId &&
        (kind === undefined || problem.elementKind === undefined || problem.elementKind === kind),
    );
  }

  // Expansion (ADR 0082 D9) ---------------------------------------------------------------

  /**
   * The expansion of `project` for `target`: every registered plugin's project expanders, in
   * registration order, applied to a copy. One expansion per project state and target is kept,
   * so the live pass and an export of the same state share it.
   */
  #expand(project: Project, target: Target): Promise<ExpandProjectResult> {
    const cached = this.#expansionCache;
    if (cached !== null && cached.project === project && cached.targetId === target.id) {
      return cached.result;
    }
    const result = expandProject(project, this.#plugins, target);
    this.#expansionCache = { project, targetId: target.id, result };
    return result;
  }

  /**
   * The open project as lowering, validation and export see it (ADR 0082 D9): the expanded
   * copy, the origin of every patch and the expanders' problems. The saved project is not
   * changed.
   *
   * @throws Error If no project is open or the schemas cannot be loaded.
   */
  async expandedProject(): Promise<ExpandProjectResult> {
    const project = this.#requireStack().state;
    const context = await this.schemas();
    return this.#expand(project, context.target);
  }

  /**
   * Lowers the expanded open project in memory, as an export does (for Play and Reload,
   * ADR 0084): every output file (each with its `elementId`), with lowering problems and the
   * expanders' problems moved to the rules that made them. Writes nothing.
   *
   * @throws Error If no project is open or the schemas cannot be loaded.
   */
  async lowerExpandedProject(): Promise<{ files: OutputFile[]; problems: Problem[] }> {
    const project = this.#requireStack().state;
    const context = await this.schemas();
    const expansion = await this.#expand(project, context.target);
    const lowered = await lowerProjectAsync(expansion.project, this.registry, context.target);
    return {
      files: lowered.files,
      problems: [
        ...expansion.problems,
        ...mapProblemsToOrigins(lowered.problems, expansion.origins),
      ],
    };
  }

  /**
   * The files `id` becomes when the project is exported (Where it goes, ADR 0130 D4): the paths
   * of the files its kind lowers it to (after the project's expanders), sorted, each after its
   * pack or jar. `kind` names the element when another shares its id (ADR 0156 D4). On an older
   * target the paths and files are the target's (`inTargetFormats`, B1377c): a renamed folder by
   * its name there, a file the target refuses left out. Writes nothing.
   *
   * @throws Error If no project is open or the schemas cannot be loaded.
   */
  async filesOf(id: ResourceLocation, kind?: string): Promise<string[]> {
    const project = this.#requireStack().state;
    const context = await this.schemas();
    const expansion = await this.#expand(project, context.target);
    const element = findElement(expansion.project, id, kind);
    const registered = element === undefined ? undefined : this.registry.get(element.kind);
    if (element === undefined || registered === undefined) return [];
    // As the export writes them: an older target's names and formats, a refused file left out.
    const { files } = inTargetFormats(
      await registered.lower(element, context.target),
      context.target,
    );
    return files.map((file) => `${file.layer}: ${file.path}`).sort();
  }

  /**
   * Each thing's lowered files of `project` on the built-in target `targetId`, after the
   * project's expanders (ADR 0082 D9), with the expanded project and the target: what the
   * upgrade report's before and after views and its **Minecraft changed these too** read
   * (ADR 0136 D11, D13; B819), for the open project on its target and for a dry run's moved
   * copy on the target it moves to. The files are as the target's game reads them (an older
   * target's names and formats, `inTargetFormats`, B1377c). A thing whose lowering fails is left
   * out. Needs no schema context; one answer is kept per project state and target. Writes
   * nothing.
   *
   * @throws Error If `targetId` names no built-in target.
   */
  loweredElements(project: Project, targetId: string): Promise<LoweredElements> {
    const target = this.#targetById(targetId);
    if (target === undefined) {
      return Promise.reject(new Error(`Unknown target ${JSON.stringify(targetId)}.`));
    }
    let byTarget = this.#loweredElements.get(project);
    if (byTarget === undefined) {
      byTarget = new Map();
      this.#loweredElements.set(project, byTarget);
    }
    const known = byTarget.get(targetId);
    if (known !== undefined) return known;
    const made = (async (): Promise<LoweredElements> => {
      const expansion = await expandProject(project, this.#plugins, target);
      const files = new Map<string, readonly OutputFile[]>();
      const filesByKey = new Map<string, readonly OutputFile[]>();
      for (const element of projectElements(expansion.project)) {
        const kind = this.registry.get(element.kind);
        if (kind === undefined) continue;
        try {
          // As the game reads them: an older target's names and formats (B1377c).
          const lowered = inTargetFormats(await kind.lower(element, target), target).files;
          files.set(element.id, lowered);
          filesByKey.set(elementKey(element), lowered);
        } catch {
          // Left out: the live pass reports why.
        }
      }
      return { expanded: expansion.project, target, files, filesByKey };
    })();
    byTarget.set(targetId, made);
    made.catch(() => byTarget.delete(targetId));
    return made;
  }

  /**
   * Rules of the open project for the Studios (ADR 0082 D7): which rules name a subject and
   * which events they generate on it. The generated events come from the last validation pass
   * (so they may trail an edit by the validation debounce); {@link rulesViewNow} waits for it.
   */
  get rulesView(): RulesView {
    return createRulesView(this.#snapshot.project, this.#lastExpansion ?? undefined);
  }

  /** {@link rulesView} after any pending validation has run. */
  async rulesViewNow(): Promise<RulesView> {
    await this.flushValidation();
    return this.rulesView;
  }

  /**
   * The default target for new projects (ADR 0037): the first target on the `release`
   * channel (targets are listed newest first, and a snapshot is never the default), else the
   * first target; `undefined` with no targets.
   */
  get #defaultTarget(): Target | undefined {
    return (
      this.#targets.find((entry) => entry.target.channel === 'release')?.target ??
      this.#targets[0]?.target
    );
  }

  /** The id of the default target for new projects, or `undefined` with no targets. */
  get defaultTargetId(): string | undefined {
    return this.#defaultTarget?.id;
  }

  /**
   * The built-in targets as hook-free facts (`targetFacts` of `@msm/targets`; a target that
   * package does not know is listed as given), newest first (ADR 0037 D4).
   */
  get availableTargets(): readonly TargetFacts[] {
    this.#availableTargets ??= Object.freeze(
      this.#targets.map((entry) => targetFacts(entry.target.id) ?? entry.target),
    );
    return this.#availableTargets;
  }

  /** Every built-in version, loaded or not, newest first, older last (ADR 0158 A2). */
  get targetChoices(): readonly SessionTargetChoice[] {
    return this.#options.targetChoices ?? this.availableTargets;
  }

  /**
   * The facts of the version `id`, loading it first when it is not loaded yet (an older one,
   * ADR 0158 A2); `undefined` for a version MSM does not have. Rejects when it cannot be loaded.
   */
  async loadTarget(id: string): Promise<TargetFacts | undefined> {
    const known = this.#targetById(id);
    if (known !== undefined) return targetFacts(id) ?? known;
    const bundle = await this.#options.loadTarget?.(id);
    if (bundle === undefined) return undefined;
    if (this.#targetById(id) === undefined) {
      this.#targets = [...this.#targets, bundle];
      this.#availableTargets = null;
    }
    return targetFacts(id) ?? bundle.target;
  }

  /**
   * Loads the version `id` of a project about to be made or opened when it is a version MSM has
   * but has not loaded yet; `null` when nothing stops the project, else why in words.
   */
  async #loadTargetFor(id: string | undefined, doing: string): Promise<string | null> {
    if (id === undefined || this.#targetById(id) !== undefined) return null;
    const choice = this.#options.targetChoices?.find((entry) => entry.id === id);
    if (choice === undefined) return null;
    let why: string;
    try {
      if ((await this.loadTarget(id)) !== undefined) return null;
      why = 'MCSuperMods does not have it';
    } catch (error) {
      why = messageOf(error);
    }
    return `${versionName(choice)} could not be loaded, so ${doing}: ${why}.`;
  }

  /** The built-in target with `id`, or `undefined`. */
  #targetById(id: string): Target | undefined {
    return this.#targets.find((entry) => entry.target.id === id)?.target;
  }

  /** The open project's target, or `undefined` with no targets. */
  #currentTarget(): Target | undefined {
    try {
      return this.target;
    } catch {
      return undefined;
    }
  }

  /**
   * The default data for a new element of `kindId` on the open project's target: the kind's
   * `defaultDataFor(target)` result (ADR 0036 D8), cached per target when a project is opened
   * or created and after a target change, else its `defaultData`. `undefined` for an unknown
   * kind or a kind without defaults.
   */
  kindDefault(kindId: string): Json | undefined {
    const kind = this.registry.get(kindId);
    if (kind === undefined) return undefined;
    const target = this.#currentTarget();
    const cached =
      target === undefined ? undefined : this.#kindDefaults.get(target.id)?.get(kindId);
    return cached ?? kind.defaultData;
  }

  /**
   * Fills the {@link kindDefault} cache for `target` (once per target). A `defaultDataFor` that
   * throws or rejects leaves that kind on its `defaultData`.
   */
  async #fillKindDefaults(target: Target | undefined): Promise<void> {
    if (target === undefined || this.#kindDefaults.has(target.id)) return;
    const defaults = new Map<string, Json>();
    for (const kind of this.registry.all()) {
      if (kind.defaultDataFor === undefined) continue;
      const data = await defaultDataFor(kind, target);
      if (data !== undefined) defaults.set(kind.id, data);
    }
    this.#kindDefaults.set(target.id, defaults);
  }

  // Moving to another Minecraft version (ADR 0037 D4, ADR 0136 D3, D4, D6, D7) -------------

  /** Every target the session knows, for the chain. */
  #allTargets(): Target[] {
    return this.#targets.map((entry) => entry.target);
  }

  /**
   * The saved moves, newest first, when moving from `fromId` to `toId` goes back: the records
   * moving back puts dropped values back from, one saved move after another (ADR 0136 D7, B820).
   * `undefined` when the move goes up.
   */
  async #savedMovesBack(fromId: string, toId: string): Promise<SavedUpgrade[] | undefined> {
    const [dryRun] = await loadUpgradeModules();
    if (!dryRun.isMoveBack(this.#allTargets(), fromId, toId)) return undefined;
    return this.savedUpgradeReports();
  }

  /**
   * What moving the open project to `targetId` would apply (ADR 0037 D4, ADR 0136 D3): the
   * targets' migrations run in order on an in-memory copy (`migrationChain` and `runChain` of
   * `@msm/core`, so two hops work); when moving back, the inverse of the saved move up
   * (`invert`), which puts back what it dropped. Applied by nothing yet. A single hop gives the
   * hop's own changes (with the chain's in-game checks and reverses); a move where no target
   * has a hook gives no change and one info problem "No migration needed"; the project's own
   * target gives an empty report. Targets whose `previous` links give no path run the new
   * target's own hook, as before.
   *
   * @throws Error If no project is open or `targetId` is not a built-in target.
   */
  async upgradeTargetPreview(targetId: string): Promise<MigrationReport> {
    const stack = this.#requireStack();
    if (this.#targetById(targetId) === undefined) await this.#loadMoveTarget(targetId);
    const next = this.#targetById(targetId);
    if (next === undefined) throw new Error(`Unknown target ${JSON.stringify(targetId)}.`);
    const previous = this.target;
    if (previous.id === next.id && stack.state.targets[0] === next.id) {
      return { changes: [], problems: [] };
    }
    const [dryRun] = await loadUpgradeModules();
    const targets = this.#allTargets();
    const sets = await this.#moveChangeSets(previous, next);
    const saved = await this.#savedMovesBack(previous.id, next.id);
    return dryRun.previewMove(targets, previous, next, stack.state, saved, sets);
  }

  /**
   * Loads the version a move goes to when MSM has it but has not loaded it yet (an older one,
   * ADR 0158 A2), so **Move to another Minecraft version** can offer it before it is loaded;
   * rejects with the reason in words when it cannot be loaded.
   */
  async #loadMoveTarget(targetId: string): Promise<void> {
    const why = await this.#loadTargetFor(targetId, 'your mod cannot be moved to it');
    if (why !== null) throw new Error(why);
  }

  /** The change sets each move reads, loaded once per pair of targets (ADR 0158 A6). */
  #moveSets = new Map<string, Promise<ChangeSets>>();

  /**
   * The change sets of the move from `from` to `to`, loaded through `platform.targets.readVendored`
   * before the chain runs (`cachedMoveChangeSets` of the dry run's module).
   */
  async #moveChangeSets(from: Target, to: Target): Promise<ChangeSets> {
    const [dryRun] = await loadUpgradeModules();
    return dryRun.cachedMoveChangeSets(this.#moveSets, this.#allTargets(), from, to, (id, key) =>
      this.#platform.targets.readVendored(id, key),
    );
  }

  /**
   * The upgrade report of moving the open project to `targetId` (ADR 0136 D4): the dry run on
   * an in-memory copy (the chain, or the inverse when moving back), validated and lowered on
   * the new target by a scratch session over the copy (its own schema context and function
   * checks for that target; the project's `assets/` read in place; nothing written), compared
   * with the open project's own live problems and lowering (problem identity: code, element,
   * path and file, paths mapped through the migration's details), and made into the report.
   * The report, the report to apply and both sides' problems and lowered files come back.
   *
   * One dry run per target and project state is kept until the project changes; an edit
   * cancels a dry run still running (it rejects with {@link DryRunCancelled}, reason `stale`).
   * `options.signal` stops waiting for it (the run itself goes on for other callers).
   *
   * @throws Error If no project is open or `targetId` is not a built-in target.
   */
  async upgradeReport(
    targetId: string,
    options: { signal?: AbortSignal } = {},
  ): Promise<UpgradeDryRun> {
    const stack = this.#requireStack();
    // The project as asked about: an edit while an older version loads makes the run stale.
    const asked = stack.state;
    if (this.#targetById(targetId) === undefined) await this.#loadMoveTarget(targetId);
    if (this.#targetById(targetId) === undefined) {
      throw new Error(`Unknown target ${JSON.stringify(targetId)}.`);
    }
    const state = asked;
    // Runs for an older project state are of no use any more.
    for (const [id, entry] of this.#dryRuns) {
      if (entry.state === state) continue;
      entry.controller.abort('stale');
      this.#dryRuns.delete(id);
    }
    let entry = this.#dryRuns.get(targetId);
    if (entry === undefined) {
      const controller = new AbortController();
      const promise = this.#runDryRun(state, targetId, controller);
      const made: DryRunEntry = { state, controller, promise };
      entry = made;
      this.#dryRuns.set(targetId, made);
      promise.then(
        (result) => {
          made.settled = result;
        },
        () => {
          if (this.#dryRuns.get(targetId) === made) this.#dryRuns.delete(targetId);
        },
      );
    }
    const signal = options.signal;
    if (signal === undefined) return entry.promise;
    const [{ DryRunCancelled }] = await loadUpgradeModules();
    if (signal.aborted) throw new DryRunCancelled('cancelled');
    return new Promise<UpgradeDryRun>((resolve, reject) => {
      const stop = () => reject(new DryRunCancelled('cancelled'));
      signal.addEventListener('abort', stop, { once: true });
      (entry as DryRunEntry).promise.then(
        (result) => {
          signal.removeEventListener('abort', stop);
          resolve(result);
        },
        (error: unknown) => {
          signal.removeEventListener('abort', stop);
          reject(error);
        },
      );
    });
  }

  /** The dry run itself, for {@link upgradeReport}; an edit meanwhile aborts `controller`. */
  async #runDryRun(
    state: Project,
    targetId: string,
    controller: AbortController,
  ): Promise<UpgradeDryRun> {
    const from = this.target;
    const signal = controller.signal;
    const stale = (): void => {
      if (this.#stack?.state !== state && !signal.aborted) controller.abort('stale');
    };
    const [dryRun] = await loadUpgradeModules();
    const to = this.#targetById(targetId);
    const changeSets = to === undefined ? undefined : await this.#moveChangeSets(from, to);
    const saved = await this.#savedMovesBack(from.id, targetId);
    return dryRun.dryRunUpgrade({
      project: state,
      targets: this.#allTargets(),
      fromId: from.id,
      toId: targetId,
      ...(saved === undefined ? {} : { savedMoves: saved }),
      ...(changeSets === undefined ? {} : { changeSets }),
      signal,
      host: {
        before: async (): Promise<DryRunSide> => {
          await this.flushValidation();
          stale();
          const problems = [...this.#snapshot.problems];
          const lowered = await this.lowerExpandedProject();
          stale();
          return { problems: [...problems, ...lowered.problems], files: lowered.files };
        },
        after: (moved) => this.#dryRunAfter(moved, signal),
      },
    });
  }

  /**
   * Validates and lowers the moved copy in the dry run's scratch session (made once, then kept
   * so the new target's schema context stays loaded): the copy's project file and content are
   * put in its file system, it opens them as a snapshot, runs its full live pass and lowers.
   * One copy at a time.
   */
  #dryRunAfter(moved: Project, signal: AbortSignal): Promise<DryRunSide> {
    const run = async (): Promise<DryRunSide> => {
      const [{ createDryRunFileSystem, DryRunCancelled }, { projectFileBytes }] =
        await loadUpgradeModules();
      if (signal.aborted) throw new DryRunCancelled(String(signal.reason ?? 'cancelled'));
      if (this.#dryRunScratch === null) {
        const files = createDryRunFileSystem(this.#fs);
        this.#dryRunScratch = { session: this.createScratch(files.fs), files };
      }
      const { session, files } = this.#dryRunScratch;
      const bytes = await projectFileBytes(moved, this.registry);
      files.replace(Object.fromEntries(bytes));
      // An older version loaded for this move is loaded in the scratch session too (B1396).
      await session.loadTarget(moved.targets[0] ?? '');
      const opened = await session.loadSnapshot('upgrade dry run');
      if (!opened.ok) {
        throw new Error(
          `The moved copy could not be opened: ${'reason' in opened ? opened.reason : 'cancelled'}`,
        );
      }
      await session.flushValidation();
      if (signal.aborted) throw new DryRunCancelled(String(signal.reason ?? 'cancelled'));
      const problems = [...session.snapshot.problems];
      const lowered = await session.lowerExpandedProject();
      return { problems: [...problems, ...lowered.problems], files: lowered.files };
    };
    const next = this.#dryRunQueue.then(run, run);
    this.#dryRunQueue = next.catch(() => undefined);
    return next;
  }

  /** Cancels every dry run and lets the scratch session go. */
  #disposeDryRuns(): void {
    for (const entry of this.#dryRuns.values()) entry.controller.abort('closed');
    this.#dryRuns.clear();
    this.#dryRunScratch?.session.dispose();
    this.#dryRunScratch = null;
  }

  /**
   * Moves the open project to `targetId` as one undo step (ADR 0037 D4, ADR 0136 D6): the
   * project's targets become `[targetId]`, every `update` change with `data` replaces its
   * element's data and every `remove` change deletes its element (changes for elements the
   * project no longer has are skipped). Then, unless `options.keepCopy` is false, the project
   * as it was is copied into `.msm/upgrades/<from>-to-<to>-<date>/` with `report` (its
   * reverses are what moving back puts back) and the upgrade report (`options.upgradeReport`,
   * else the finished dry run of this move for the same project state, if any); the three
   * newest moves are kept. Then the new target's schema context loads and every element is
   * validated again. Undo reverts the target and the data together; the copy stays.
   *
   * @param report - The report {@link upgradeTargetPreview} (or {@link upgradeReport}'s
   *   `migration`) returned for `targetId`.
   * @returns Where the copy was saved, or why it was not.
   * @throws Error If no project is open or `targetId` is not a built-in target.
   */
  async upgradeTarget(
    targetId: string,
    report: MigrationReport,
    options: {
      keepCopy?: boolean;
      upgradeReport?: UpgradeReport;
      /** More effects of the one undo step (the modpacks' re-pins, B821). */
      effects?: readonly CommandEffect[];
    } = {},
  ): Promise<{ saved?: SavedUpgrade; saveError?: string }> {
    const stack = this.#requireStack();
    const next = this.#targetById(targetId);
    if (next === undefined) throw new Error(`Unknown target ${JSON.stringify(targetId)}.`);
    const undoLabel = `Move to Minecraft ${next.mcVersion}`;
    // ADR 0153 D3: the mod as it is now is a point first, moving up or back.
    await this.#history.run(
      'before',
      this.#withPluginsInUse(stack.state),
      `Before moving to Minecraft ${next.mcVersion}`,
      undoLabel,
    );
    const before = stack.state;
    const from = this.target;
    const existing = elementsById(before);
    const parts: ProjectCommand[] = [commands.setTargets([targetId])];
    for (const change of report.changes) {
      if (!existing.has(change.elementId)) continue;
      if (change.kind === 'remove') {
        parts.push(commands.removeElement(change.elementId));
      } else if (change.data !== undefined) {
        parts.push(commands.setElementData(change.elementId, structuredClone(change.data)));
      }
    }
    const dryRun = this.#dryRuns.get(targetId);
    const upgradeReport =
      options.upgradeReport ?? (dryRun?.state === before ? dryRun.settled?.report : undefined);
    // ADR 0162 D-l: a version move is a big change.
    this.#big(undoLabel, () =>
      stack.execute({
        id: 'app.upgrade-target',
        label: undoLabel,
        apply(draft) {
          for (const part of parts) part.apply(draft);
        },
        ...(options.effects === undefined || options.effects.length === 0
          ? {}
          : { effects: [...options.effects] }),
      }),
    );
    const outcome: { saved?: SavedUpgrade; saveError?: string } = {};
    if (options.keepCopy !== false && from.id !== next.id) {
      try {
        const [, { saveUpgrade }] = await loadUpgradeModules();
        outcome.saved = await saveUpgrade(this.#fs, {
          project: before,
          registry: this.registry,
          from: { targetId: from.id, mcVersion: from.mcVersion },
          to: { targetId: next.id, mcVersion: next.mcVersion },
          migration: report,
          ...(upgradeReport === undefined ? {} : { report: upgradeReport }),
          movedAt: this.#now?.() ?? new Date().toISOString(),
        });
        await this.savedUpgradeReports();
      } catch (error) {
        outcome.saveError = messageOf(error);
      }
    }
    await this.#fillKindDefaults(next);
    try {
      await this.schemas();
    } catch {
      // Reported by the validation pass as `schema.unavailable`.
    }
    await this.flushValidation();
    return outcome;
  }

  /**
   * The saved moves of the open project (ADR 0136 D6), newest first: each with the copy's
   * folder, the migration report that was applied and the upgrade report, for **What changed
   * when I moved** and moving back. Also refreshes what {@link openUpgradeItems} reads.
   *
   * @throws Error If no project is open.
   */
  async savedUpgradeReports(): Promise<SavedUpgrade[]> {
    this.#requireStack();
    const root = this.#root;
    const [, saved] = await loadUpgradeModules();
    const list = await saved.readSavedUpgrades(this.#fs);
    this.#openUpgradeItemsOf = saved.openUpgradeItemsOf;
    if (this.#root === root) this.#savedUpgrades = { root, list };
    return list;
  }

  /**
   * The After moving list (ADR 0136 D6, B810 V12), live: the items of part 3 of the newest
   * saved move to the open project's target that are still open in the project as it is now
   * (a problem item while its problem is still reported by the live pass, a value item while
   * the value is still at its place, a manual item until ticked). `null` when the project is
   * not on the target of its newest saved move, or the saved moves have not been read yet
   * ({@link savedUpgradeReports}, which {@link upgradeTarget} also calls).
   */
  openUpgradeItems(): { upgrade: SavedUpgrade; items: UpgradeTodoItem[] } | null {
    const stack = this.#stack;
    const saved = this.#savedUpgrades;
    if (stack === null || saved === null || saved.root !== this.#root) return null;
    const newest = saved.list[0];
    if (newest?.report === undefined) return null;
    if (newest.to.targetId !== stack.state.targets[0]) return null;
    const items = this.#openUpgradeItemsOf;
    if (items === null) return null;
    return { upgrade: newest, items: items(newest, this.#snapshot.problems, stack.state) };
  }

  /**
   * Ticks (or unticks) a manual After moving item of a saved move, kept in its folder.
   *
   * @param folder - The move's folder ({@link SavedUpgrade.folder}).
   * @param itemId - The item's id.
   * @param ticked - Whether it is done.
   * @throws Error If no project is open.
   */
  async setUpgradeItemTicked(folder: string, itemId: string, ticked: boolean): Promise<void> {
    this.#requireStack();
    const saved = (await this.savedUpgradeReports()).find((entry) => entry.folder === folder);
    if (saved === undefined) return;
    const set = new Set(saved.ticked);
    if (ticked) set.add(itemId);
    else set.delete(itemId);
    const [, { writeTicked }] = await loadUpgradeModules();
    await writeTicked(this.#fs, folder, [...set]);
    await this.savedUpgradeReports();
    this.#publish();
  }

  /**
   * The target the open project exports for: its first listed target when built in, else
   * the default target (the session then reports `project.unknown-target`).
   *
   * @throws Error If no built-in target is configured.
   */
  get target(): Target {
    const wanted = this.#stack?.state.targets[0];
    const found = this.#targets.find((entry) => entry.target.id === wanted);
    const target = found?.target ?? this.#defaultTarget;
    if (target === undefined) throw new Error('No Minecraft target is available.');
    return target;
  }

  /**
   * The schema model and registries for the current {@link target}, loaded through
   * `platform.targets.readVendored` on first use and memoised per target.
   */
  async schemas(): Promise<SchemaContext> {
    const target = this.target;
    let cached = this.#schemaCache.get(target.id);
    if (cached === undefined) {
      const load = (
        one: Target,
        idsFor?: (ids: Record<string, string[]>) => Record<string, string[]>,
      ) => loadSchemaContext(this.#platform, one, this.registry, this.#externalSymbols, idsFor);
      cached =
        target.support === 'older'
          ? // Its elements are in the current formats, its lowered files in its own (B1377b).
            import('./older-schemas').then((older) =>
              older.olderContext(load, target, this.#allTargets()),
            )
          : load(target);
      this.#schemaCache.set(target.id, cached);
      cached.then(
        (context) => this.#loadedSchemas.set(target.id, context),
        () => this.#schemaCache.delete(target.id),
      );
    }
    return cached;
  }

  /**
   * Asks for an empty directory and creates a project there: the default target, the
   * plugins that contribute element kinds, a namespace named after the folder and its
   * `pack.mcmeta` element. With a `starter` (or another `bundle` source) the bundle is built
   * for that namespace and added too: its asset bytes are written, its elements and asset
   * records go into the initial state (not an undo step), and the `pack.mcmeta` element is
   * added only when the bundle has none. A bundle that fails to build or check leaves no
   * project behind and is reported as `{ ok: false, reason }`.
   */
  async newProject(options: NewProjectOptions = {}): Promise<OpenOutcome> {
    const starter =
      options.starter ??
      (options.starterId === undefined || options.starterId === null
        ? undefined
        : this.#library.starters.find((entry) => entry.id === options.starterId));
    if (starter === undefined && typeof options.starterId === 'string') {
      return { ok: false, reason: `Unknown starter ${JSON.stringify(options.starterId)}.` };
    }
    const targetId = options.targetId ?? this.defaultTargetId;
    const notLoaded = await this.#loadTargetFor(options.targetId, 'the project cannot be made');
    if (notLoaded !== null) return { ok: false, reason: notLoaded };
    if (options.targetId !== undefined && this.#targetById(options.targetId) === undefined) {
      return { ok: false, reason: `Unknown target ${JSON.stringify(options.targetId)}.` };
    }
    if (!(await this.#confirmDiscard())) return { ok: false, cancelled: true };
    const path =
      options.folder ??
      (await this.#platform.dialogs.pickDirectory({
        title: 'Choose an empty folder for the new project',
        mustBeEmpty: true,
        purpose: 'project',
      }));
    if (path === null) return { ok: false, cancelled: true };
    const name = baseName(path);
    const namespace = namespaceFromFolderName(name);
    const refused = options.refuseNamespace?.(namespace);
    if (refused !== undefined) return { ok: false, reason: refused };
    const project = createEmptyProject(name, {
      targets: targetId === undefined ? [] : [targetId],
      plugins: this.#plugins
        .filter((plugin) => (plugin.contributes.elementKinds ?? []).length > 0)
        .map((plugin) => plugin.id),
    });
    // Fabric alone writes no setting (ADR 0159 D12); the dialogs pass the offered order.
    if (options.loaders?.some((loader) => loader !== 'fabric') === true) {
      project.settings[LOADERS_SETTING] = [...options.loaders];
    }
    // Java writes no setting (ADR 0160 D11): a mod made as before stays as it was on disk.
    if (options.edition !== undefined && options.edition !== 'java') {
      project.settings[EDITION_SETTING] = options.edition;
    }
    project.namespaces.push({ name: namespace, elements: [], assets: [] });
    const source = starter ?? options.bundle;
    let prepared: PreparedBundle;
    try {
      const facts = this.#newProjectTarget(targetId);
      const bundle: ContentBundle =
        source === undefined
          ? { elements: [], assets: [] }
          : await source.build({
              namespace,
              projectName: name,
              target: facts,
              values: { ...defaultValues(source), ...(options.values ?? {}) },
            });
      const elements = [...bundle.elements];
      const packKind = this.registry.get(PACK_MCMETA_KIND);
      if (packKind !== undefined && !elements.some((entry) => entry.kind === PACK_MCMETA_KIND)) {
        const id: ResourceLocation = `${namespace}:pack`;
        elements.unshift({
          id,
          kind: PACK_MCMETA_KIND,
          data: defaultElementData(
            PACK_MCMETA_KIND,
            id,
            (await defaultDataFor(packKind, facts)) ?? packKind.defaultData,
          ),
        });
      }
      prepared = prepareBundle(
        { elements, assets: bundle.assets },
        project,
        this.registry,
        this.#now,
      );
    } catch (error) {
      const what = source === undefined ? 'the project' : `"${source.title}"`;
      return { ok: false, reason: `Could not build ${what}: ${messageOf(error)}` };
    }
    const created = await this.#platform.project.createRoot(path);
    if (!created.ok) return created;
    await this.#writeBundleAssets(prepared);
    const initial = new CommandStack(project);
    initial.execute(bundleCommand(prepared, 'New project', this.#spaces));
    const state = await this.#madeDown(initial.state);
    const saved = await saveProject(this.#fs, this.#withPluginsInUse(state), this.registry);
    await loadRulesCompiler();
    this.#adopt(path, state, [], saved.manifest);
    await this.#fillKindDefaults(this.#currentTarget());
    await this.#emptyTrash();
    await this.#writeScriptTypings();
    await this.#readExportedIds();
    this.#notifyHooks({ hook: 'opened' });
    void this.#history.run('opened', this.#withPluginsInUse(state));
    return { ok: true };
  }

  /**
   * Adds a content bundle (a copied example, for instance) to the open project. The bundle
   * is built for `options.namespace`; its asset bytes are written immediately (like
   * {@link importAssets}), then its elements, asset records and any namespaces the project
   * lacks go in as one undoable command. Element ids and asset paths the project already has
   * are skipped and reported, not thrown, except language files and tags: those are merged
   * into the project's (missing keys or values added, as the Creator does; reported under
   * `merged`). The bundle's `pack.mcmeta` and mod metadata elements are skipped when the
   * project already has one of that kind in any namespace (they would write the same file;
   * reported under `duplicates`).
   *
   * @throws Error If no project is open, the namespace is invalid, or the bundle fails to
   *   build or check (nothing is added then).
   */
  async addBundle(
    source: ContentBundleBuilder,
    options: AddBundleOptions,
  ): Promise<AddBundleResult> {
    const stack = this.#requireStack();
    if (!isValidNamespace(options.namespace)) {
      throw new Error(`Invalid namespace name ${JSON.stringify(options.namespace)}.`);
    }
    const bundle = await source.build({
      namespace: options.namespace,
      projectName: stack.state.name,
      target: this.target,
      values: defaultValues(source),
    });
    const prepared = prepareBundle(
      withoutPresentSingletons(bundle, stack.state).bundle,
      stack.state,
      this.registry,
      this.#now,
    );
    await this.#writeBundleAssets(prepared);
    // The state may have moved on while the bytes were written: check again.
    const kept = withoutPresentSingletons(bundle, stack.state);
    const current = prepareBundle(kept.bundle, stack.state, this.registry, this.#now);
    const shared = sharedMerges(kept.bundle, current.duplicates, stack.state);
    if (current.elements.length > 0 || current.assets.length > 0 || shared.updates.size > 0) {
      const add = bundleCommand(
        current,
        options.label ?? `Copy example ${source.title}`,
        this.#spaces,
      );
      const merges = [...shared.updates.values()].map(({ id, kind, data }) =>
        commands.setElementData(id, data, { kind }),
      );
      stack.execute({
        ...add,
        apply(draft) {
          add.apply(draft);
          for (const merge of merges) merge.apply(draft);
        },
      });
    }
    return {
      added: current.elements.map((element) => element.id),
      merged: shared.merged,
      duplicates: [...kept.dropped, ...shared.rest],
      assets: current.assets.map((asset) => `${asset.namespace}:${asset.path}`),
      skippedAssets: current.skippedAssets,
    };
  }

  /** A new project moved down to an older target before it opens (`madeDown`, B1396). */
  async #madeDown(state: Project): Promise<Project> {
    const older = this.#targetById(state.targets[0] ?? '')?.support === 'older';
    if (!older || this.defaultTargetId === undefined) return state;
    const [dryRun] = await loadUpgradeModules();
    return dryRun.madeDown(state, this.#allTargets(), this.defaultTargetId, state.targets[0] ?? '')
      .project;
  }

  /** The facts of the target a new project is created for. */
  #newProjectTarget(targetId: string | undefined): TargetFacts {
    const found = this.#targets.find((entry) => entry.target.id === targetId)?.target;
    if (found === undefined) throw new Error('No Minecraft target is available.');
    return found;
  }

  async #writeBundleAssets(prepared: PreparedBundle): Promise<void> {
    for (const asset of prepared.assets) {
      const file = `assets/${asset.namespace}/${asset.path}`;
      await this.#fs.mkdirp(file.slice(0, file.lastIndexOf('/')));
      await this.#fs.writeFile(file, asset.bytes);
    }
  }

  /**
   * Asks for a project directory and loads it.
   */
  async openProject(): Promise<OpenOutcome> {
    if (!(await this.#confirmDiscard())) return { ok: false, cancelled: true };
    const path = await this.#platform.dialogs.pickDirectory({
      title: 'Open an MSM project',
      purpose: 'project',
    });
    if (path === null) return { ok: false, cancelled: true };
    const opened = await this.#platform.project.openRoot(path);
    if (!opened.ok) return opened;
    return this.#loadOpened(path);
  }

  /**
   * Opens a project from the recent list, with the same unsaved-changes guard and outcome as
   * {@link openProject}. Main refuses a root that is not in the list.
   */
  async openRecent(root: string): Promise<OpenOutcome> {
    if (!(await this.#confirmDiscard())) return { ok: false, cancelled: true };
    const opened = await this.#platform.project.openRecent(root);
    if (!opened.ok) return opened;
    return this.#loadOpened(root);
  }

  /**
   * Opens the project at `root` (for example a modpack member), with the same unsaved-changes
   * guard and outcome as {@link openProject}.
   */
  async openPath(root: string): Promise<OpenOutcome> {
    if (!(await this.#confirmDiscard())) return { ok: false, cancelled: true };
    const opened = await this.#platform.project.openRoot(root);
    if (!opened.ok) return opened;
    return this.#loadOpened(root);
  }

  /**
   * Opens a guest's working folder, which `open` asks main to open (ADR 0162 D-e: never in
   * Recent), under the key `root`.
   */
  async openWorkingFolder(root: string, open: () => Promise<RootResult>): Promise<OpenOutcome> {
    if (!(await this.#confirmDiscard())) return { ok: false, cancelled: true };
    const opened = await open();
    return opened.ok ? this.#loadOpened(root) : opened;
  }

  /** Closes the mod without saving: a guest's working folder once main has deleted it. */
  closeWithoutSaving(): void {
    this.#close();
  }

  /** The recent projects, newest first, each with whether it still exists. */
  recentProjects(): Promise<RecentProjectView[]> {
    return this.#platform.project.recent();
  }

  /** Removes one project from the recent list. */
  removeRecentProject(root: string): Promise<void> {
    return this.#platform.project.removeRecent(root);
  }

  /** Empties the recent list. */
  clearRecentProjects(): Promise<void> {
    return this.#platform.project.clearRecent();
  }

  async #loadOpened(path: string): Promise<OpenOutcome> {
    try {
      const { project, problems, manifest } = await loadProject(this.#fs, this.registry);
      // An older version's facts load on first use, before the session takes the project (ADR
      // 0158 A2).
      const notLoaded = await this.#loadTargetFor(project.targets[0], 'this project cannot open');
      if (notLoaded !== null) throw new Error(notLoaded);
      await loadRulesCompiler();
      this.#adopt(path, project, problems, manifest);
      await this.#fillKindDefaults(this.#currentTarget());
      await this.#emptyTrash();
      await this.#writeScriptTypings();
      await this.#readExportedIds();
      this.#notifyHooks({ hook: 'opened' });
      void this.#history.run('opened', project);
      return { ok: true };
    } catch (error) {
      await this.#platform.project.closeRoot();
      this.#close();
      return { ok: false, reason: messageOf(error) };
    }
  }

  /**
   * The number of element files the last open could not load and left untouched on disk.
   */
  get skippedFileCount(): number {
    return this.#skippedFiles().size;
  }

  /**
   * Saves the project. Saving is never blocked (ADR 0012): it deletes only element files
   * the last load or save owned, so files that failed to load stay on disk.
   *
   * @throws Error If no project is open, or two elements map to the same file.
   */
  async save(): Promise<void> {
    this.#requireStack();
    // ADR 0162 D6: a guest's Save asks the host.
    if (this.#together?.guest) {
      await this.#together.save();
      return this.#publish();
    }
    // Typing an editor still holds back is part of what the user saves; wait until it is on
    // the stack (a Rules edit lands asynchronously), else the files miss it and the project
    // stays unsaved.
    await flushPendingEdits();
    const stack = this.#requireStack();
    const state = stack.state;
    const saved = this.#withPluginsInUse(state);
    const result = await saveProject(
      this.#fs,
      saved,
      this.registry,
      this.#manifest === undefined ? {} : { manifest: this.#manifest },
    );
    this.#manifest = result.manifest;
    // A skipped file that this save overwrote is now the session's own file.
    const written = new Set(result.written);
    this.#loadProblems = this.#loadProblems.filter(
      (problem) => problem.file === undefined || !written.has(problem.file),
    );
    // An edit made while the files were written is not on disk: the project stays unsaved.
    if (stack.state === state) stack.markSaved();
    this.#publish();
    // B855: sent, never waited for (ADR 0137 D2: hooks cannot delay saving).
    this.#notifyHooks({ hook: 'saved' });
    // ADR 0153 D3, D11: a point of what was saved, never waited for; a failure is a status line.
    void this.#history.run('afterSave', saved);
  }

  /**
   * Makes a point of the mod as it is now, named by the user (ADR 0153 D4: **Save a point…**),
   * without saving it. Resolves with the point, or `null` when none was made (history off or
   * failed, said in the status line).
   *
   * @throws Error If no project is open.
   */
  savePoint(name: string): Promise<HistoryPointView | null> {
    return this.#history.run('named', this.#withPluginsInUse(this.#requireStack().state), name);
  }

  /**
   * Turns new points on or off for the open mod (ADR 0153 D9: **Turn history off for this mod**):
   * the project setting `msm.history`, as one undo step; the points already made stay.
   *
   * @throws Error If no project is open.
   */
  setHistoryEnabled(enabled: boolean): void {
    this.#requireStack().execute({
      ...commands.setSetting(HISTORY_SETTING, { enabled }),
      label: `Turn history ${enabled ? 'on' : 'off'}`,
    });
  }

  /**
   * Marks the mod as it is now as published (ADR 0152 D10, ADR 0153 D3): a point "Published
   * <version> to <site>", kept until the user deletes it. Never rejects.
   *
   * @throws Error If no project is open.
   */
  markPublished(version: string, site: string): Promise<HistoryPointView | null> {
    return this.#history.run(
      'published',
      this.#withPluginsInUse(this.#requireStack().state),
      version,
      site,
    );
  }

  /**
   * Goes back to point `id` (ADR 0153 D6; B1279; `history-restore.ts`): the mod as it is now is
   * a point first ("Before going back to <label>"), the point's files are read and checked
   * against its SHA-256, and the mod in memory becomes the point's as one undo step ("Go back
   * to <label>"): elements, settings, namespaces, targets and the name, with pictures and sounds
   * written back and removed through ADR 0045's asset effects. The mod is left unsaved. A point
   * on another Minecraft version moves the mod to that version too. A damaged file changes
   * nothing.
   *
   * @throws Error If no project is open.
   */
  restoreFromPoint(id: string): Promise<RestoreFromPointOutcome> {
    return this.#restore('goBack', id);
  }

  /**
   * What point `id` holds that can be brought back (ADR 0153 D6: **Bring back one thing**):
   * each element and picture or sound by name, with how it stands now, things gone or changed
   * first.
   *
   * @throws Error If no project is open.
   */
  bringBackChoices(id: string): Promise<BringBackChoicesOutcome> {
    return this.#restore('choicesOf', id);
  }

  /**
   * Brings one element or one picture or sound back from point `id` (ADR 0153 D6): added if it
   * is gone, set to the point's content if it is there, as one undo step ("Bring back <name>")
   * through {@link applyChangeset}, after a point of the mod as it is now.
   *
   * @throws Error If no project is open.
   */
  bringBackFromPoint(id: string, thing: BringBackThing): Promise<BringBackOutcome> {
    return this.#restore('bringBack', id, thing);
  }

  /** Runs a job of `history-restore.ts` with what it needs of the session. */
  async #restore<K extends 'goBack' | 'choicesOf' | 'bringBack'>(
    job: K,
    ...args: RestoreArgs<K>
  ): Promise<Awaited<ReturnType<RestoreJobs[K]>>> {
    const stack = this.#requireStack();
    const host: RestoreHost = {
      session: this,
      history: this.#platform.history,
      stack,
      live: () => this.#stack === stack,
      saved: (project) => this.#withPluginsInUse(project),
      stage: (writes) => this.#stageAssetWrites(writes),
      settle: () => this.#history.run('settle'),
      fill: () => this.#fillKindDefaults(this.target),
      fs: this.#fs,
    };
    const run = (await import('./history-restore'))[job] as unknown as (
      host: RestoreHost,
      ...rest: RestoreArgs<K>
    ) => Promise<Awaited<ReturnType<RestoreJobs[K]>>>;
    return job === 'goBack' ? this.#big('Go back', () => run(host, ...args)) : run(host, ...args);
  }

  /**
   * The project as it is saved: its `plugins` list names the third-party plugins whose kinds or
   * section data are in it (ADR 0137 D9, B858; `session/project-plugins.ts`), so that opening it
   * without one of them offers it. Written by the host on every save, never an undo step.
   */
  #withPluginsInUse(project: Project): Project {
    const external = this.#externalPluginIds;
    const plugins = pluginsInUse(
      {
        elements: project.namespaces.flatMap((namespace) => namespace.elements),
        list: project.plugins,
      },
      {
        kindPlugins: this.#kindPlugins,
        externalIds: external,
        versionOf: (id) => this.externalPlugins.find((state) => state.id === id)?.version ?? '',
      },
    );
    const same =
      plugins.length === project.plugins.length &&
      plugins.every((entry, index) => entry === project.plugins[index]);
    return same ? project : { ...project, plugins };
  }

  /** Adds an empty namespace. */
  addNamespace(name: string): void {
    this.#requireStack().execute(commands.addNamespace(name));
  }

  /**
   * Adds an element of a registered kind. Without `data`, the kind's default for the open
   * project's target ({@link kindDefault}) is used with its placeholders replaced by ids in the
   * element's namespace.
   *
   * @throws Error If the kind is unknown or the id breaks a kind rule (`<ns>:sounds`).
   */
  addElement(input: { id: ResourceLocation; kind: string; data?: Json }): void {
    const kind = this.registry.get(input.kind);
    if (kind === undefined) {
      throw new Error(`Unknown element kind ${JSON.stringify(input.kind)}.`);
    }
    assertElementIdAllowed(input.kind, input.id);
    const element = createElement({
      id: input.id,
      kind: input.kind,
      data: input.data ?? defaultElementData(input.kind, input.id, this.kindDefault(input.kind)),
      ...(this.#now === undefined ? {} : { now: this.#now }),
    });
    const stack = this.#requireStack();
    const add = commands.addElement(element, { spaces: this.#spaces });
    const namespace = input.id.slice(0, input.id.indexOf(':'));
    if (stack.state.namespaces.some((entry) => entry.name === namespace)) {
      stack.execute(add);
      return;
    }
    // A template may target a namespace the project lacks (for example `minecraft:tick`):
    // create it in the same undo step.
    const addNamespace = commands.addNamespace(namespace);
    const command: ProjectCommand = {
      id: 'app.add-element-in-new-namespace',
      label: add.label,
      apply(draft) {
        addNamespace.apply(draft);
        add.apply(draft);
      },
    };
    stack.execute(command);
  }

  /**
   * **Make them my own files** (ADR 0139 D9; B925): replaces the world design `designId` with
   * ordinary elements as one undo step (`commands.expandWorldDesign`). The caller (the World
   * designer's Hand off, `studios/world-designer/hand-off-files.ts`) has mapped the design's
   * files to these elements and checked they lower to the same files; an element the project
   * already has (a shared tag, a language file) takes the merged data and keeps its `meta`.
   *
   * @throws Error If no project is open or the command refuses (the design is gone, an id is
   *   already used by another kind); nothing changes then.
   */
  expandWorldDesign(
    designId: ResourceLocation,
    elements: readonly { id: ResourceLocation; kind: string; data: Json; notes?: string }[],
  ): void {
    const made = elements.map((entry) =>
      createElement({
        id: entry.id,
        kind: entry.kind,
        data: structuredClone(entry.data),
        ...(entry.notes === undefined ? {} : { notes: entry.notes }),
        ...(this.#now === undefined ? {} : { now: this.#now }),
      }),
    );
    this.#requireStack().execute(
      commands.expandWorldDesign(designId, made, { spaces: this.#spaces }),
    );
  }

  /**
   * **Open in the World designer** (ADR 0139 D8; B925 part 2): replaces the elements an old Make
   * a world flow wrote with one world design as one undo step
   * (`commands.collapseIntoWorldDesign`). The caller (`studios/world-designer/flow-world.ts`)
   * has recognised the world and checked the project lowers to the same files afterwards.
   *
   * @throws Error If no project is open or the command refuses; nothing changes then.
   */
  collapseIntoWorldDesign(change: {
    readonly design: { id: ResourceLocation; kind: string; data: Json; notes?: string };
    readonly removes: readonly { readonly id: ResourceLocation; readonly kind: string }[];
    readonly updates: readonly {
      readonly id: ResourceLocation;
      readonly kind: string;
      readonly data: Json;
    }[];
    /** Opened at the nearest preset (ADR 0139 D22, B1038): the undo label says so. */
    readonly nearest?: boolean;
  }): void {
    const design = createElement({
      id: change.design.id,
      kind: change.design.kind,
      data: structuredClone(change.design.data),
      ...(change.design.notes === undefined ? {} : { notes: change.design.notes }),
      ...(this.#now === undefined ? {} : { now: this.#now }),
    });
    this.#requireStack().execute(
      commands.collapseIntoWorldDesign(
        design,
        change.removes,
        change.updates,
        change.nearest === true
          ? { nearest: true, spaces: this.#spaces }
          : { spaces: this.#spaces },
      ),
    );
  }

  /**
   * Removes an element. `options.kind` names it when another element shares the id (ADR 0156
   * D4); without it, a shared id throws `AmbiguousElementError` and nothing changes. A thing's
   * Bedrock extras are removed with it in the same undo step when nothing else has its id.
   */
  removeElement(id: ResourceLocation, options: { kind?: string } = {}): void {
    const remove = commands.removeElement(id, kindOption(options.kind));
    this.#requireStack().execute({
      ...remove,
      apply(draft) {
        remove.apply(draft);
        removeExtrasOf(draft, id);
      },
    });
  }

  /** Replaces an element's data (`options.kind` as {@link removeElement}'s). */
  setElementData(id: ResourceLocation, data: Json, options: { kind?: string } = {}): void {
    this.#requireStack().execute(commands.setElementData(id, data, kindOption(options.kind)));
  }

  /**
   * Sets one value inside an element's data (RFC 6901 pointer; `undefined` deletes). Pass a
   * `coalesce` key such as `typing:<pointer>` so typing merges into one undo step, and `kind`
   * when another element shares the id (ADR 0156 D4).
   */
  setElementValue(
    id: ResourceLocation,
    pointer: string,
    value: Json | undefined,
    options: { coalesce?: string; kind?: string } = {},
  ): void {
    this.#requireStack().execute(
      commands.setElementValue(id, pointer, value, editOptions(options)),
    );
  }

  /**
   * Sets (or with `undefined`, deletes) one value in a plugin's own bag on an element,
   * `meta.plugins.<pluginId>` (ADR 0137 D2, B850: a data section with `where: 'meta'`): one
   * ordinary undoable edit, coalesced like {@link setElementValue}. A bag left empty is removed.
   *
   * @throws Error If no project is open or the element does not exist.
   */
  setElementPluginValue(
    id: ResourceLocation,
    pluginId: string,
    pointer: string,
    value: Json | undefined,
    options: { coalesce?: string; kind?: string } = {},
  ): void {
    this.#requireStack().execute(
      commands.setElementPluginValue(id, pluginId, pointer, value, editOptions(options)),
    );
  }

  // References ---------------------------------------------------------------------------

  /**
   * Lookups over the current project's references (ADR 0016). The index is rebuilt lazily
   * from the command stack's state, memoised on the state object and the loaded schemas;
   * before schemas have loaded only function-line references are found.
   */
  readonly references: SessionReferences = {
    to: (id, registry) => this.#referenceIndex()?.referencesTo(id, registry) ?? [],
    from: (elementId, kind) => this.#referenceIndex()?.referencesFrom(elementId, kind) ?? [],
  };

  /**
   * Renames an element and rewrites every reference to it (schema references of its kind's
   * registry and function-line references) as one undoable command. A rename onto an existing
   * id does not throw: it is reported as the problem `refs.rename-conflict`, which clears on
   * the next command.
   *
   * @returns Whether the element was renamed and how many references were rewritten.
   * @throws Error If no project is open, `oldId` does not exist, the new namespace does not
   *   exist or the new id breaks a kind rule.
   */
  renameElement(
    oldId: ResourceLocation,
    newId: ResourceLocation,
    options: RenameOptions = {},
  ): RenameResult {
    const stack = this.#requireStack();
    const element = findElement(stack.state, oldId, options.kind);
    if (element !== undefined) assertElementIdAllowed(element.kind, newId);
    const index = this.#referenceIndex();
    const found: RenameReferences =
      element === undefined || index === null
        ? { references: [], textApart: [] }
        : this.#renameReferences(index, stack.state, element);
    const ticked = options.textReferences ?? [];
    const references: Reference[] = [
      ...found.references,
      ...found.textApart.filter((reference) =>
        ticked.some((entry) => sameReference(entry, reference)),
      ),
    ];
    try {
      // ADR 0162 D-l: a rename with its references is a big change.
      this.#big(`Rename ${oldId}`, () =>
        stack.execute(
          commands.renameElement(oldId, newId, references, {
            ...kindOption(options.kind),
            spaces: this.#spaces,
          }),
        ),
      );
      return { renamed: true, references: references.length };
    } catch (error) {
      if (!(error instanceof DuplicateElementError)) throw error;
      const shared = element !== undefined && sharedIds(stack.state).has(oldId);
      this.#renameProblems = [
        {
          severity: 'error',
          code: SessionProblemCodes.renameConflict,
          elementId: oldId,
          ...(shared ? { elementKind: element.kind } : {}),
          message: `Cannot rename ${oldId} to ${newId}: an element with that id already exists.`,
        },
      ];
      this.#publish();
      return { renamed: false, references: 0 };
    }
  }

  /**
   * The references a rename of `oldId` (of `kind`, when another element shares the id) may
   * rewrite in `project`, split as ADR 0156 D5 asks: `references` are rewritten by themselves;
   * `textApart` are the function lines that name an id two things share, which the rename
   * dialog lists unticked. Both empty when the element is not in `project`.
   */
  renameReferencesFor(project: Project, oldId: ResourceLocation, kind?: string): RenameReferences {
    const element = findElement(project, oldId, kind);
    if (element === undefined) return { references: [], textApart: [] };
    const live = this.#stack !== null && this.#stack.state === project;
    const index = live ? this.#referenceIndex() : this.#indexFor(project);
    return index === null
      ? { references: [], textApart: [] }
      : this.#renameReferences(index, project, element);
  }

  #renameReferences(index: ReferenceIndex, project: Project, element: Element): RenameReferences {
    return renameReferences(index, element, this.registry, {
      shared: sharedIds(project).has(element.id),
    });
  }

  #referenceIndex(): ReferenceIndex | null {
    const stack = this.#stack;
    if (stack === null) return null;
    const state = stack.state;
    const targetId = this.#targets.length === 0 ? undefined : this.target.id;
    const context =
      (targetId === undefined ? undefined : this.#loadedSchemas.get(targetId)) ?? null;
    const cached = this.#referenceCache;
    if (cached !== null && cached.state === state && cached.context === context) {
      return cached.index;
    }
    const index = buildSessionReferenceIndex(state, this.registry, context);
    this.#referenceCache = { state, context, index };
    return index;
  }

  /**
   * The references a rename of `oldId` would rewrite in `project` (the F2 rename's choice:
   * text references and schema references in the registry of the element's kind; for an id two
   * things share, `kind` names the element and the text references are left out, ADR 0156 D5).
   * Uses the live index for the live project and builds one for any other state; before
   * schemas have loaded only function-line references are found. Empty when `oldId` is not in
   * `project`.
   */
  referencesForRename(project: Project, oldId: ResourceLocation, kind?: string): Reference[] {
    return this.renameReferencesFor(project, oldId, kind).references;
  }

  /** A fresh reference index of `project` with the loaded schemas of the current target. */
  #indexFor(project: Project): ReferenceIndex {
    const targetId = this.#targets.length === 0 ? undefined : this.target.id;
    const context =
      (targetId === undefined ? undefined : this.#loadedSchemas.get(targetId)) ?? null;
    return buildSessionReferenceIndex(project, this.registry, context);
  }

  // AI helper and Creator (ADR 0041 D4-D5, ADR 0043) ----------------------------------------

  /**
   * The schema problems of `data` as an element `id` of `kind` inside `project` (registries
   * from `project`, the kind's hidden paths left out). Changes no state.
   *
   * @throws Error If the kind is unknown or the schemas cannot be loaded.
   */
  async validateElementData(
    kind: string,
    id: ResourceLocation,
    data: Json,
    project: Project,
  ): Promise<Problem[]> {
    if (this.registry.get(kind) === undefined) {
      throw new Error(`Unknown element kind ${JSON.stringify(kind)}.`);
    }
    const context = await this.schemas();
    const element = createElement({ id, kind, data, now: () => '' });
    return this.#validateElement(element, context, project);
  }

  /**
   * The full check of an arbitrary project, as the live pass runs it over the open one, on
   * its expansion (ADR 0082 D9; problems in patched data move to the rule that made them, and
   * the expanders' own problems are included; generated rule scripts are checked like
   * scripts): the schema pass per element (with the registries and dangling `#[id]` references of
   * `project`), the mcfunction checker and the TypeScript check for elements without schema
   * errors, then every plugin validator, then the lowering conflicts (two elements writing one
   * output file, `lowering.conflict` and `lowering.merge-conflict`, found by lowering in
   * memory as the export does). Problems are in element order, then validator order, then
   * lowering order.
   * Changes no session state and publishes nothing. A failing schema load is returned as one
   * `schema.unavailable` warning.
   */
  async checkProject(project: Project): Promise<Problem[]> {
    let context: SchemaContext;
    try {
      context = await this.schemas();
    } catch (error) {
      return [
        {
          severity: 'warning',
          code: SessionProblemCodes.schemasUnavailable,
          message: `Schemas could not be loaded, so elements are not validated: ${messageOf(error)}`,
        },
      ];
    }
    const projectIds = mcfunctionProjectIds(project);
    const expansion = await this.#expand(project, context.target);
    const expanded = expansion.project;
    const elementProblems: Problem[] = [];
    let scriptFailure: unknown;
    const shared = sharedIds(expanded);
    for (const element of elementsByKey(expanded).values()) {
      const problems = this.#validateElement(element, context, project);
      const clean = !problems.some((problem) => problem.severity === 'error');
      const rules = clean ? ruleScriptSource(element) : undefined;
      if (clean && element.kind === FUNCTION_KIND && this.#mcfunction !== undefined) {
        problems.push(
          ...(await this.#functionProblems(this.#mcfunction, element, context, projectIds)),
        );
      } else if (clean && element.kind === SCRIPT_KIND && this.#scripting !== undefined) {
        try {
          problems.push(
            ...(await checkScriptElement(
              this.#scripting,
              element,
              scriptLines(element) ?? [],
              this.#scriptTypings,
            )),
          );
        } catch (error) {
          scriptFailure ??= error;
        }
      } else if (rules !== undefined && this.#scripting !== undefined) {
        try {
          problems.push(...(await checkRuleScript(this.#scripting, rules, this.#scriptTypings)));
        } catch (error) {
          scriptFailure ??= error;
        }
      } else if (clean && hasCommandBlocks(element)) {
        problems.push(...(await this.#commandBlockProblems(element, project, projectIds)));
      }
      elementProblems.push(
        ...mapProblemsToOrigins(withElementKind(problems, element, shared), expansion.origins),
      );
    }
    const input = this.#validatorInput(context, project, expanded);
    const results = await Promise.all(
      this.#validators.map(async (entry) =>
        withValidatorKinds(await runValidator(entry, input), entry.validator.kinds, expanded),
      ),
    );
    const ruleScripts = [...ruleScriptSources(expanded).values()].map((source) => source.lines);
    const lowering = mapProblemsToOrigins(
      await this.#loweringConflicts(expanded, context.target),
      expansion.origins,
    );
    return [
      ...(scriptFailure === undefined
        ? []
        : [
            {
              severity: 'warning' as const,
              code: SessionProblemCodes.scriptingUnavailable,
              message: `Scripts could not be checked: ${messageOf(scriptFailure)}`,
            },
          ]),
      ...elementProblems,
      ...expansion.problems,
      ...expandedValidatorProblems(results.flat(), expansion, ruleScripts),
      ...lowering,
    ];
  }

  /**
   * The lowering conflicts of `project`: two elements writing one output file
   * (`lowering.conflict`) or merging it with disagreeing keys (`lowering.merge-conflict`), as
   * the export's lowering step finds them. Lowers in memory only; other lowering problems
   * (unknown kinds, failing `lower` calls) are left to the export gate.
   */
  async #loweringConflicts(project: Project, target: Target): Promise<Problem[]> {
    const lowered = await lowerProjectAsync(project, this.registry, target);
    return lowered.problems.filter((problem) => LOWERING_CONFLICT_CODES.has(problem.code));
  }

  /**
   * Applies the accepted items of a changeset as one undo step (ADR 0041 D5). Items are
   * checked again against the live project, in order (`planChangeItems`): a `create` whose id
   * exists, an `update`, `delete` or `rename` whose element is missing or no longer has the
   * captured `before`, a rename onto a taken id and an `asset` whose path is recorded or
   * whose file exists are skipped. Asset bytes are written first (as {@link addBundle} does),
   * then one command `ai.apply-changeset` adds missing namespaces, creates, updates, deletes,
   * renames (rewriting references as the F2 rename does) and records the assets. The same
   * command carries `options.writes` as asset write effects (ADR 0045): their previous bytes
   * are kept in {@link ASSET_UNDO_DIR} and the new bytes are written once the command runs.
   * The normal validation pass follows; Undo reverts everything, moves created asset bytes to
   * the trash and restores the bytes of replaced files; Redo writes them again. Resolves when
   * the bytes are in place.
   *
   * @param items - The changeset's items; rejected ones (`accepted: false`) are left out.
   * @param label - The undo label; default "Apply AI helper changes".
   * @param options - `writes`: bytes written over existing asset files.
   * @throws Error If no project is open, or a write is not a valid asset file (nothing is
   *   applied then).
   */
  applyChangeset(
    items: readonly ChangeItem[],
    label: string = APPLY_CHANGESET_LABEL,
    options: ApplyChangesetOptions = {},
  ): Promise<ApplyChangesetResult> {
    const run = () => this.#applyChangeset(items, label, options);
    // ADR 0162 D-l: ADR 0153 D3's list, the changes that make a point first, are big.
    return options.history || options.big ? this.#big(label, run) : run();
  }

  async #applyChangeset(
    items: readonly ChangeItem[],
    label: string,
    options: ApplyChangesetOptions,
  ): Promise<ApplyChangesetResult> {
    const stack = this.#requireStack();
    const writes = options.writes ?? [];
    for (const write of writes) {
      const slash = write.path.lastIndexOf('/');
      const reason =
        !isValidNamespace(write.namespace) || slash < 0
          ? 'not a valid asset path.'
          : assetImportError(write.path.slice(0, slash), write.path.slice(slash + 1), write.bytes);
      if (reason !== undefined) throw new Error(`${write.namespace}:${write.path}: ${reason}`);
    }
    // Earlier byte moves must finish before the current bytes are read.
    await this.flushAssetFiles();
    // ADR 0153 D3: the mod as it is, before anything of the change is written.
    if (options.history !== undefined) {
      await this.#history.run(
        'before',
        this.#withPluginsInUse(stack.state),
        options.history.before,
        label,
      );
    }
    const effects = await this.#stageAssetWrites(writes);
    const accepted = items.filter((item) => item.accepted);
    const existing = new Set<string>();
    for (const item of accepted) {
      if (item.op !== 'asset' || item.asset === undefined) continue;
      const { namespace, path } = item.asset;
      if (await this.#fs.exists(`assets/${namespace}/${path}`)) {
        existing.add(`${namespace}\u0000${path}`);
      }
    }
    const plan = (state: Project) =>
      planChangeItems(state, accepted, {
        ...(this.#now === undefined ? {} : { now: this.#now }),
        renameReferences: (scratch, from, kind) => this.referencesForRename(scratch, from, kind),
        spaces: this.#spaces,
        assetExists: (namespace, path) => existing.has(`${namespace}\u0000${path}`),
      });
    const first = plan(stack.state);
    const applied = new Set(first.applied);
    await this.#writeBundleAssets({
      elements: [],
      duplicates: [],
      skippedAssets: [],
      assets: accepted.flatMap((item): ChangeAsset[] =>
        item.op === 'asset' && item.asset !== undefined && applied.has(item.itemId)
          ? [item.asset]
          : [],
      ),
    });
    // The state may have moved on while the bytes were written: plan again.
    const current = plan(stack.state);
    const removes = (options.removes ?? []).filter((entry) =>
      stack.state.namespaces
        .find((namespace) => namespace.name === entry.namespace)
        ?.assets.some((asset) => asset.path === entry.path),
    );
    const settingParts = Object.entries(options.settings ?? {}).map(([key, value]) =>
      commands.setSetting(key, value),
    );
    if (
      current.commands.length > 0 ||
      effects.length > 0 ||
      removes.length > 0 ||
      settingParts.length > 0
    ) {
      const parts = [
        ...current.commands,
        ...removes.map((entry) => commands.removeAsset(entry.namespace, entry.path)),
        ...settingParts,
      ];
      stack.execute({
        id: 'ai.apply-changeset',
        label,
        apply(draft) {
          for (const part of parts) part.apply(draft);
        },
        ...(effects.length === 0 ? {} : { effects }),
      });
      await this.flushAssetFiles();
    }
    return {
      ...(removes.length === 0
        ? {}
        : { removed: removes.map((entry) => `${entry.namespace}:${entry.path}`) }),
      applied: current.applied,
      skipped: current.skipped.map((entry) => entry.itemId),
      written: effects.map((effect) => {
        const file = (effect.data as AssetWriteData).file.slice('assets/'.length);
        const slash = file.indexOf('/');
        return `${file.slice(0, slash)}:${file.slice(slash + 1)}`;
      }),
    };
  }

  /**
   * Keeps the current and the new bytes of each write in {@link ASSET_UNDO_DIR} and returns
   * one {@link ASSET_WRITE_EFFECT} per write that changes the file. The live files are not
   * touched here: the effects write them when the command runs.
   */
  async #stageAssetWrites(writes: readonly ChangeAsset[]): Promise<CommandEffect[]> {
    const effects: CommandEffect[] = [];
    for (const write of writes) {
      const file = `assets/${write.namespace}/${write.path}`;
      const current = (await this.#fs.exists(file)) ? await this.#fs.readFile(file) : null;
      if (current !== null && sameBytes(current, write.bytes)) continue;
      this.#writeCounter += 1;
      const dir = `${ASSET_UNDO_DIR}/${this.#generation}-${this.#writeCounter}`;
      const before = current === null ? null : `${dir}/before`;
      if (current !== null) await this.#fs.writeFile(`${dir}/before`, current);
      await this.#fs.writeFile(`${dir}/after`, write.bytes);
      const data: AssetWriteData = { file, before, after: `${dir}/after` };
      effects.push({ type: ASSET_WRITE_EFFECT, data });
    }
    return effects;
  }

  /**
   * Undoes the last command; returns `false` if there was none, or while working together if
   * someone else has changed the same thing since (ADR 0162 D6).
   */
  undo(): boolean {
    return this.#together?.move(true) ?? this.#stack?.undo() ?? false;
  }

  /** Redoes the last undone command; returns `false` if there was none (or as {@link undo}). */
  redo(): boolean {
    return this.#together?.move(false) ?? this.#stack?.redo() ?? false;
  }

  /** The port of working together while the open mod is shared (ADR 0162), else `null`. */
  get together(): TogetherSessionPort | null {
    return this.#together?.port ?? null;
  }

  /**
   * Starts working together on the open mod (ADR 0162, B1477): loads the bridge between the
   * command stack and the runners and returns its port. Sharing again keeps the bridge.
   *
   * @throws Error If no project is open.
   */
  async shareTogether(options: TogetherOptions): Promise<TogetherSessionPort> {
    this.#requireStack();
    const { SessionBridge } = await import('./together/bridge');
    this.#together ??= new SessionBridge(this.#requireStack(), {
      fs: this.#fs,
      history: this.#history,
      registry: this.registry,
      save: () => this.save(),
      saved: (project) => this.#withPluginsInUse(project),
      flush: () => this.flushAssetFiles(),
    });
    return this.#together.share(options);
  }

  /** Stops working together; undo stays translated until the mod is closed (ADR 0162 D-d). */
  stopTogether(): void {
    this.#together?.stop();
  }

  #big<T>(label: string, run: () => T): T {
    const together = this.#together;
    return together === null ? run() : together.big(label, run);
  }

  // Assets ------------------------------------------------------------------------------

  /**
   * Imports files into `assets/<namespace>/<subfolder>/`. Each file is checked (safe name,
   * PNG header for textures, Ogg signature for sounds), written immediately (not undoable)
   * and then recorded with an undoable `addAsset` command. Re-importing an existing path
   * replaces its bytes and keeps the record.
   *
   * @param namespace - An existing namespace.
   * @param files - The files' names and bytes.
   * @param subfolder - For example `textures/block`, `textures/item` or `sounds`.
   * @throws Error If no project is open or the namespace does not exist.
   */
  async importAssets(
    namespace: string,
    files: readonly { name: string; data: Uint8Array }[],
    subfolder: 'textures/block' | 'textures/item' | 'sounds' | (string & {}),
  ): Promise<ImportAssetsResult> {
    const stack = this.#requireStack();
    const target = stack.state.namespaces.find((entry) => entry.name === namespace);
    if (target === undefined) throw new Error(`Namespace "${namespace}" does not exist.`);
    const result: ImportAssetsResult = { imported: [], rejected: [] };
    for (const file of files) {
      const reason = assetImportError(subfolder, file.name, file.data);
      if (reason !== undefined) {
        result.rejected.push({ name: file.name, reason });
        continue;
      }
      const path = `${subfolder}/${file.name}`;
      const dir = `assets/${namespace}/${subfolder}`;
      try {
        await this.#fs.mkdirp(dir);
        await this.#fs.writeFile(`${dir}/${file.name}`, file.data);
      } catch (error) {
        result.rejected.push({ name: file.name, reason: messageOf(error) });
        continue;
      }
      const current = stack.state.namespaces.find((entry) => entry.name === namespace);
      if (current?.assets.some((asset) => asset.path === path) !== true) {
        stack.execute(commands.addAsset(namespace, { path, mediaType: mediaTypeForPath(path) }));
      }
      result.imported.push(path);
    }
    if (result.imported.length > 0) {
      // Bytes replaced in place run no command; their layers may have changed.
      this.#texturesChanged();
      this.#scheduleValidation(this.#validationDelay);
    }
    return result;
  }

  /**
   * Imports files through the registered importers (DESIGN §7): each file goes to the first
   * importer that accepts its lower-case extension, run for the current target. Every element
   * and asset of every file is added as one undoable command, "Import <n> files", together
   * with the namespace when the project lacks it; asset bytes are written first (like
   * {@link importAssets}). Elements whose id the project (or an earlier file) already has
   * are skipped and reported as `import.duplicate-id`. Never throws for a bad file: an
   * unsupported extension, a throwing importer or a result the project cannot hold is an
   * error problem, and the other files are still imported.
   *
   * @param files - The files' names and bytes.
   * @param namespace - The namespace the new elements and assets belong to.
   * @throws Error If no project is open or the namespace name is invalid.
   */
  async importFiles(
    files: readonly { name: string; data: Uint8Array }[],
    namespace: string,
  ): Promise<ImportFilesResult> {
    const stack = this.#requireStack();
    if (!isValidNamespace(namespace)) {
      throw new Error(`Invalid namespace name ${JSON.stringify(namespace)}.`);
    }
    const target = this.target;
    const problems: Problem[] = [];
    const bundle: {
      elements: ContentBundle['elements'][number][];
      assets: ContentBundle['assets'][number][];
    } = {
      elements: [],
      assets: [],
    };
    let accepted = 0;
    for (const file of files) {
      const entry = importerFor(this.#importers, file.name);
      if (entry === undefined) {
        problems.push({
          severity: 'error',
          code: SessionProblemCodes.importUnsupported,
          file: file.name,
          message: `${file.name} was not imported: no importer accepts this kind of file.`,
        });
        continue;
      }
      let result: ImportResult;
      try {
        result = await entry.run({ name: file.name, bytes: file.data }, namespace, target);
      } catch (error) {
        problems.push({
          severity: 'error',
          code: SessionProblemCodes.importFailed,
          file: file.name,
          message: `${file.name} could not be imported by ${entry.importer.displayName}: ${messageOf(error)}`,
        });
        continue;
      }
      problems.push(...result.problems);
      const part: ContentBundle = {
        elements: result.elements.map((element) => ({
          id: element.id,
          kind: element.kind,
          data: element.data,
          ...(element.meta?.notes === undefined ? {} : { notes: element.meta.notes }),
          ...(element.meta?.tags === undefined ? {} : { tags: element.meta.tags }),
        })),
        assets: result.assets.map(({ asset, bytes }) => ({
          namespace,
          path: asset.path,
          bytes,
        })),
      };
      try {
        // Checks kinds, ids and asset bytes; duplicates are reported below.
        prepareBundle(part, stack.state, this.registry, this.#now);
      } catch (error) {
        problems.push({
          severity: 'error',
          code: SessionProblemCodes.importFailed,
          file: file.name,
          message: `${file.name} could not be imported: ${messageOf(error)}`,
        });
        continue;
      }
      if (part.elements.length + part.assets.length > 0) accepted += 1;
      bundle.elements.push(...part.elements);
      bundle.assets.push(...part.assets);
    }
    const prepared = prepareBundle(bundle, stack.state, this.registry, this.#now);
    await this.#writeBundleAssets(prepared);
    // The state may have moved on while the bytes were written: check again.
    const current = prepareBundle(bundle, stack.state, this.registry, this.#now);
    for (const { id } of current.duplicates) {
      problems.push({
        severity: 'warning',
        code: SessionProblemCodes.importDuplicateId,
        elementId: id as ResourceLocation,
        message: `${id} already exists, so the imported copy was skipped. Rename or remove the existing element, then import again.`,
      });
    }
    for (const asset of current.skippedAssets) {
      problems.push({
        severity: 'warning',
        code: SessionProblemCodes.importDuplicateAsset,
        message: `The asset ${asset} already exists, so the imported copy was skipped.`,
      });
    }
    if (current.elements.length > 0 || current.assets.length > 0) {
      const label = `Import ${accepted} file${accepted === 1 ? '' : 's'}`;
      stack.execute({ ...bundleCommand(current, label, this.#spaces), id: 'app.import-files' });
    }
    return { imported: current.elements.map((element) => element.id), problems };
  }

  /**
   * Replaces an element's data with the data a file imports to ("Replace from file…" in the
   * Structure Studio): the file goes to the importer that accepts its extension, run for the
   * current target like {@link importFiles}, and the first imported element of the same kind
   * replaces the data of `id`, which keeps its id and metadata. One undoable command,
   * "Replace <id> from <file>". Assets the importer returns are not added. Never throws for a
   * bad file: an unsupported extension, a throwing importer or a result without an element of
   * the element's kind is an error problem and changes nothing.
   *
   * @param id - The element to replace.
   * @param file - The file's name and bytes.
   * @param kind - The element's kind, when another element shares the id (ADR 0156 D4).
   * @throws Error If no project is open or the project has no element `id`.
   */
  async replaceElementFromFile(
    id: ResourceLocation,
    file: { name: string; data: Uint8Array },
    kind?: string,
  ): Promise<ReplaceFromFileResult> {
    const stack = this.#requireStack();
    const element = findElement(stack.state, id, kind);
    if (element === undefined) throw new Error(`There is no element ${id} to replace.`);
    const entry = importerFor(this.#importers, file.name);
    if (entry === undefined) {
      return {
        replaced: false,
        problems: [
          {
            severity: 'error',
            code: SessionProblemCodes.importUnsupported,
            file: file.name,
            elementId: id,
            message: `${file.name} was not imported: no importer accepts this kind of file.`,
          },
        ],
      };
    }
    const namespace = id.slice(0, id.indexOf(':'));
    let result: ImportResult;
    try {
      result = await entry.run({ name: file.name, bytes: file.data }, namespace, this.target);
    } catch (error) {
      return {
        replaced: false,
        problems: [
          {
            severity: 'error',
            code: SessionProblemCodes.importFailed,
            file: file.name,
            elementId: id,
            message: `${file.name} could not be imported by ${entry.importer.displayName}: ${messageOf(error)}`,
          },
        ],
      };
    }
    const problems: Problem[] = [...result.problems];
    const imported = result.elements.find((candidate) => candidate.kind === element.kind);
    if (imported === undefined) {
      problems.push({
        severity: 'error',
        code: SessionProblemCodes.importKindMismatch,
        file: file.name,
        elementId: id,
        message: `${file.name} holds no ${element.kind} element, so ${id} was not replaced.`,
      });
      return { replaced: false, problems };
    }
    // The project may have changed, or the element gone, while the file was imported.
    if (
      this.#requireStack() !== stack ||
      findElement(stack.state, id, element.kind) === undefined
    ) {
      throw new Error(`There is no element ${id} to replace.`);
    }
    stack.execute({
      ...commands.setElementData(id, imported.data, { kind: element.kind }),
      id: 'app.replace-from-file',
      label: `Replace ${id} from ${file.name}`,
    });
    return { replaced: true, problems };
  }

  /**
   * Removes an asset. The record goes through an undoable command; its bytes move to
   * {@link ASSET_TRASH_DIR} so that undo (which restores the record) can move them back.
   * Resolves when the bytes have moved.
   *
   * @param namespace - The asset's namespace.
   * @param path - The asset path relative to `assets/<namespace>/`.
   */
  async removeAsset(namespace: string, path: string): Promise<void> {
    this.#requireStack().execute(commands.removeAsset(namespace, path));
    await this.flushAssetFiles();
  }

  /**
   * Resolves when every pending asset byte move (to or from the trash after a remove, undo or
   * redo) has finished.
   */
  flushAssetFiles(): Promise<void> {
    return this.#assetOps;
  }

  /** Reads a project asset's bytes. */
  readAsset(namespace: string, path: string): Promise<Uint8Array> {
    return this.#fs.readFile(`assets/${namespace}/${path}`);
  }

  /**
   * The layer each project texture of block model `model` draws in (ADR 0059 D4), from the
   * texture pixels, cached per file; textures that cannot be read are left out.
   *
   * @param model - The block's model id.
   */
  async textureLayers(model: string): Promise<{ texture: string; layer: TextureLayer }[]> {
    const project = this.snapshot.project;
    if (project === null || model === '') return [];
    await this.#assetOps;
    const out: { texture: string; layer: TextureLayer }[] = [];
    for (const texture of modelTextures(project, model)) {
      const layer = await this.#textureLayer(texture);
      if (layer !== undefined) out.push({ texture: texture.texture, layer });
    }
    return out;
  }

  #textureLayer(texture: BlockTexture): Promise<TextureLayer | undefined> {
    return this.#textureLayers.layer(texture, (namespace, path) => this.readAsset(namespace, path));
  }

  /** Forgets cached texture layers and queues a texture pass (asset bytes changed). */
  #texturesChanged(): void {
    this.#textureLayers.clear();
    this.#texturesPending = true;
  }

  /**
   * The texture pass (ADR 0059 D4): re-reads the transparency warnings when blocks, models or
   * texture bytes changed, after pending asset byte moves.
   */
  async #checkTextures(project: Project, generation: number): Promise<void> {
    if (!this.#texturesPending) return;
    this.#texturesPending = false;
    await this.#assetOps;
    const problems = await transparentTextureProblems(project, (texture) =>
      this.#textureLayer(texture),
    );
    if (generation !== this.#generation) return;
    this.#textureProblems = problems;
  }

  // Export -------------------------------------------------------------------------------

  /**
   * Exports the resource pack with `runExport` and the `vanilla-packs` exporter. Schema
   * errors (and every other error problem) block the export; nothing is written then.
   *
   * - `zip`: asks where to save the zip (`platform.dialogs.saveFile`), as
   *   {@link exportPack}`('resource', 'zip')`.
   * - `install`: writes the zip into the game's `resourcepacks/` folder.
   *
   * @throws Error If no project is open.
   */
  async exportResourcePack(mode: ExportMode): Promise<ExportResult> {
    if (mode === 'zip') return this.exportPack('resource', 'zip');
    const built = await this.#buildPack('resource');
    if (built.data === undefined) return built.report;
    const { path } = await this.#platform.minecraft.installResourcePack(built.fileName, built.data);
    await this.#recordExport(built.project, built.target, 'resource-pack', 'install-resource-pack');
    return { ...built.report, location: path };
  }

  /**
   * Exports the resource pack (`vanilla-packs`) or the data pack (`vanilla-packs-data`) as a
   * zip the user saves. Every error problem blocks the export, including mcfunction errors
   * from the injected checker (`validateText`); warnings pass.
   *
   * @param pack - Which pack to build (ignored for `combined`, which builds both).
   * @param mode - `zip`: asks where to save it (`platform.dialogs.saveFile`); `install`: the
   *   game's `resourcepacks/` folder, or `saves/<options.worldDir>/datapacks/` for a data
   *   pack; `combined`: both packs into a folder the user picks (`platform.exports`).
   * @param options - `worldDir` for a data pack install.
   * @throws Error If no project is open, or a data pack install names no world.
   */
  async exportPack(
    pack: PackKind,
    mode: PackDelivery,
    options: ExportPackOptions = {},
  ): Promise<ExportResult> {
    if (mode === 'combined') return this.#exportCombined();
    if (pack === 'data' && mode === 'install' && options.worldDir === undefined) {
      throw new Error('Choose a world to install the data pack into.');
    }
    const built = await this.#buildPack(pack);
    if (built.data === undefined) return built.report;
    if (mode === 'install') {
      const { path } =
        pack === 'data'
          ? await this.#platform.minecraft.installDataPack(
              options.worldDir ?? '',
              built.fileName,
              built.data,
            )
          : await this.#platform.minecraft.installResourcePack(built.fileName, built.data);
      await this.#recordExport(
        built.project,
        built.target,
        packScope(pack),
        pack === 'data' ? 'install-data-pack' : 'install-resource-pack',
      );
      return { ...built.report, location: path };
    }
    const label = pack === 'data' ? 'Data pack' : 'Resource pack';
    const location = await this.#platform.dialogs.saveFile({
      title: `Export ${label.toLowerCase()}`,
      defaultName: built.fileName,
      filters: [{ name: label, extensions: ['zip'] }],
      data: built.data,
    });
    if (location === null) return { ...built.report, cancelled: true };
    await this.#recordExport(
      built.project,
      built.target,
      packScope(pack),
      pack === 'data' ? 'data-pack' : 'resource-pack',
    );
    return { ...built.report, location };
  }

  /** Installs the data pack into the world folder `worldDir` under `saves/`. */
  installDataPack(worldDir: string): Promise<ExportResult> {
    return this.exportPack('data', 'install', { worldDir });
  }

  /**
   * Builds what a map carries (ADR 0116 D2) in memory, with no dialog: the vanilla data and
   * resource packs, or the content jar (default options, runtime nested) when the project
   * registers anything only the mod jar provides or its vanilla data pack would leave something
   * out for the jar.
   *
   * @throws Error If no project is open.
   */
  async buildMapContent(): Promise<MapContent> {
    const project = this.#requireStack().state;
    const target = this.target;
    // A world design's registry ids need its lowering, a lazy chunk (B1034b).
    await loadWorldDesignLowering();
    const modOnly = modOnlyIdsOf(
      withExtraIds(
        dataRegistryIds(project, this.registry, target),
        fluidProfessionIdsOf(projectElements(project), target.blocks?.fluidModel === 'two_fluids'),
      ),
      commandLiteralsOf(projectElements(project)),
    );
    const data = await this.#buildPack('data');
    const needsJar =
      modOnly.size > 0 ||
      data.report.problems.some((problem) => MAP_NEEDS_JAR_CODES.has(problem.code));
    if (needsJar) {
      const built = await this.#buildContentJar({});
      return {
        report: built.report,
        needsJar,
        ...(built.data === undefined ? {} : { jar: { modId: built.modId, data: built.data } }),
        recordExport: () => this.#recordExport(built.project, built.target, 'jar', 'content-jar'),
      };
    }
    const resources = await this.#buildPack('resource');
    const relevant = (problems: readonly Problem[]) =>
      problems.filter((problem) => problem.code !== ExportProblemCodes.layerSkipped);
    const report: ExportReport = {
      ok: resources.report.ok && data.report.ok,
      problems: [...relevant(resources.report.problems), ...relevant(data.report.problems)],
      files: [...resources.report.files, ...data.report.files],
    };
    const blocked = resources.data === undefined || data.data === undefined;
    return {
      report,
      needsJar,
      ...(blocked || data.data === undefined
        ? {}
        : { dataPack: { fileName: data.fileName, data: data.data } }),
      ...(blocked || resources.data === undefined ? {} : { resourcePack: resources.data }),
      recordExport: () => this.#recordExport(data.project, data.target, 'data-pack', 'both-packs'),
    };
  }

  /** The worlds of the selected install target (rejects when there is none). */
  listWorlds(): Promise<WorldInfo[]> {
    return this.#platform.minecraft.listWorlds();
  }

  /**
   * Builds both packs, then asks for a folder and writes them there as
   * `combinedFileNames`. Nothing is asked or written when either pack is blocked; the
   * report merges both packs' problems.
   */
  async #exportCombined(): Promise<ExportResult> {
    const resources = await this.#buildPack('resource');
    const data = await this.#buildPack('data');
    // Each pack leaves out the other's layer; that note is noise when both are written.
    const relevant = (problems: readonly Problem[]) =>
      problems.filter((problem) => problem.code !== ExportProblemCodes.layerSkipped);
    const report: ExportReport = {
      ok: resources.report.ok && data.report.ok,
      problems: [
        ...relevant(resources.report.problems),
        // Both packs carry the Rules note; once is enough.
        ...relevant(data.report.problems).filter(
          (problem) => problem.code !== SessionProblemCodes.rulesNeedJar,
        ),
      ],
      files: [...resources.report.files, ...data.report.files],
    };
    if (resources.data === undefined || data.data === undefined) return report;
    const folder = await this.#platform.exports.pickFolder('Export both packs into a folder');
    if (folder === null) return { ...report, cancelled: true };
    const project = this.#requireStack().state;
    const names = combinedFileNames(project.name, this.target);
    await this.#platform.exports.writeFiles(folder, [
      { name: names.resources, data: resources.data },
      { name: names.data, data: data.data },
    ]);
    await this.#recordExport(data.project, data.target, 'data-pack', 'both-packs');
    return { ...report, location: folder };
  }

  /**
   * Runs a plugin's exporter (for example `structure-nbt` or `sponge-schematic`) through the
   * export pipeline into memory, then writes its files into a folder: `folder` when given,
   * else one the user picks (`platform.exports.pickFolder`). Errors, including project
   * validator errors, block as usual; nothing is asked or written then, nor when the
   * exporter wrote no files.
   *
   * @param exporterId - The id of a registered plugin exporter.
   * @param folder - A folder already picked in this session.
   * @param options - Values for the exporter's declared options, keyed by option id;
   *   missing ones take their default.
   * @throws Error If no project is open.
   */
  async runPluginExporter(
    exporterId: string,
    folder?: string,
    options: Record<string, Json> = {},
  ): Promise<ExportResult> {
    const exporter = this.#exporters.find((entry) => entry.id === exporterId);
    if (exporter === undefined) {
      return {
        ok: false,
        files: [],
        problems: [
          {
            severity: 'error',
            code: SessionProblemCodes.unknownExporter,
            message: `No plugin provides the exporter ${JSON.stringify(exporterId)}.`,
          },
        ],
      };
    }
    const sink = createMemorySink();
    const { report } = await this.#runPipeline(exporter, sink, options);
    if (!report.ok) return report;
    const written = sink.files();
    if (written.size === 0) return report;
    const chosen =
      folder ??
      (await this.#platform.exports.pickFolder(`${exporter.displayName}: choose a folder`));
    if (chosen === null) return { ...report, cancelled: true };
    await this.#platform.exports.writeFiles(
      chosen,
      [...written].map(([name, data]) => ({ name, data })),
    );
    return { ...report, location: chosen };
  }

  /** Closes the project without touching main (for scratch sessions); timers stop. */
  dispose(): void {
    this.#disposeDryRuns();
    this.#close();
  }

  /**
   * A new session with this session's plugins, targets and services over another file system
   * (a modpack member's snapshot, ADR 0046 D3). Its function checks follow its own target.
   * Dispose it when done.
   */
  createScratch(fs: ProjectFileSystem): ProjectSession {
    const { mcfunction: _own, ...options } = this.#options;
    // A scratch session's files are not the open mod's: it makes no points (ADR 0153 D3).
    const { history: _history, ...host } = this.#platform;
    const platform = { ...host, fs };
    const scratch: ProjectSession = new ProjectSession(platform, {
      ...options,
      ...(this.#platform.mcfunction === undefined
        ? {}
        : {
            mcfunction: mcfunctionCheckerFromPlatform(
              this.#platform.mcfunction,
              () => scratch.target.id,
            ),
          }),
    });
    return scratch;
  }

  /**
   * Builds the content jar in memory (no dialog): the report, the mod id the jar declares and,
   * when nothing blocked, its bytes. Used by the jar export and by modpack builds (ADR 0046
   * D3).
   *
   * @param options - Values for {@link fabricJarOptions}; missing ones take their default.
   * @throws Error If no project is open.
   */
  async buildContentJar(
    options: Record<string, Json> = {},
  ): Promise<{ report: ExportResult; modId: string; data?: Uint8Array }> {
    const { project: _project, target: _target, ...built } = await this.#buildContentJar(options);
    return built;
  }

  /**
   * Builds the data pack or the resource pack in memory, as {@link exportPack} builds it, without
   * asking where to save it (ADR 0152 D11: Publish to Modrinth). `data` is absent when an error
   * blocked the pack.
   *
   * @throws Error If no project is open.
   */
  async buildPack(
    pack: PackKind,
  ): Promise<{ report: ExportReport; fileName: string; data?: Uint8Array }> {
    const { project: _project, target: _target, ...built } = await this.#buildPack(pack);
    return built;
  }

  /**
   * Builds each of `routes` of a publish to Modrinth with its report (ADR 0152 D3), the Fabric mod
   * with the runtime inside; `publish/build-files.ts`, loaded on first use.
   *
   * @throws Error If no project is open.
   */
  async buildPublishFiles(routes: readonly PublishRoute[]): Promise<BuiltRoute[]> {
    return (await import('../publish/build-files')).buildPublishFiles(this, routes);
  }

  /**
   * Builds the NeoForge mod jar in memory, as **Export as a mod…** builds it, without asking where
   * to save it (ADR 0159 D6: Publish's NeoForge route and a NeoForge modpack's members; B1415).
   *
   * @throws Error If no project is open.
   */
  buildNeoForgeJar(options: Record<string, Json>): Promise<BuiltModJar> {
    return this.#exportModModule().then((m) => m.buildNeoForgeJar(this.#modJarHost(), options));
  }

  /** {@link buildContentJar} with the project and target it built. */
  async #buildContentJar(options: Record<string, Json>): Promise<{
    report: ExportResult;
    modId: string;
    data?: Uint8Array;
    project: Project;
    target: Target;
  }> {
    const sink = createMemorySink();
    const { report, project, target } = await this.#runPipeline(
      this.#contentJarExporter,
      sink,
      options,
    );
    const written = sink.files();
    const modId =
      modIdOf(written.get(FABRIC_MOD_JSON_FILE)) ?? sanitiseModId(project.name) ?? 'mod';
    if (!report.ok) return { report, modId, project, target };
    const data = createZipBytes([...written].map(([path, bytes]) => ({ path, data: bytes })));
    return { report, modId, data, project, target };
  }

  /**
   * Loads the project in this session's file system without opening a folder in main: for a
   * modpack member's read-only snapshot, whose session is built over a memory file system
   * (ADR 0046 D3). Nothing is written back.
   *
   * @param label - Shown as the project root (the member's path).
   */
  async loadSnapshot(label: string): Promise<OpenOutcome> {
    try {
      const { project, problems, manifest } = await loadProject(this.#fs, this.registry);
      await loadRulesCompiler();
      this.#adopt(label, project, problems, manifest);
      await this.#fillKindDefaults(this.#currentTarget());
      return { ok: true };
    } catch (error) {
      this.#close();
      return { ok: false, reason: messageOf(error) };
    }
  }

  /**
   * Exports the Fabric mod jar (`fabric-content-jar`, ADR 0026) and asks where to save it as
   * `<mod id>.jar`. Every error problem blocks, as for the packs; nothing is asked or written
   * then. A missing runtime jar is `export.runtime-missing` unless `separateRuntime` is set.
   *
   * @param options - Values for {@link fabricJarOptions}, keyed by option id; missing ones
   *   take their default.
   * @throws Error If no project is open.
   */
  async exportFabricJar(options: Record<string, Json> = {}): Promise<ExportResult> {
    const built = await this.#buildContentJar(options);
    if (built.data === undefined) return built.report;
    const { report } = built;
    const fileName = contentJarFileName(built.modId);
    const data = built.data;
    const location = await this.#platform.dialogs.saveFile({
      title: 'Export Fabric mod jar',
      defaultName: fileName,
      filters: [{ name: 'Fabric mod', extensions: ['jar'] }],
      data,
    });
    if (location === null) return { ...report, cancelled: true };
    await this.#recordExport(built.project, built.target, 'jar', 'content-jar');
    return { ...report, location };
  }

  /**
   * **Export as a mod…** (ADR 0159 D6; B1412): a jar for each of `loaders`, each saved where the
   * user chooses (`export-mod.ts`, which also builds a NeoForge jar alone for a host given
   * {@link #modJarHost}). Every error in any jar blocks all; nothing is asked then.
   *
   * @throws Error If no project is open.
   */
  async exportMod(
    options: Record<string, Json>,
    loaders: readonly ProjectLoader[],
  ): Promise<ExportModResult> {
    return (await this.#exportModModule()).exportMod(this.#modJarHost(), options, loaders);
  }

  /** `export-mod.ts`, loaded on first use: one `import()` for both of its doors. */
  #exportModModule(): Promise<typeof import('./export-mod')> {
    return import('./export-mod');
  }

  /** What `export-mod.ts` borrows of the session. */
  #modJarHost(): ModJarHost {
    return {
      fabric: (options) => this.#buildContentJar(options),
      pipeline: (exporter, sink, options, prepare) =>
        this.#runPipeline(exporter, sink, options, undefined, prepare),
      words: (problems, target) => this.#versionWords(problems, target),
      registry: this.registry,
      platform: this.#platform,
      transpile: this.#transpileScript,
      record: (project, target) => this.#recordExport(project, target, 'jar', 'content-jar'),
    };
  }

  /**
   * Exports the project as a standalone Fabric Gradle project with generated Java
   * (`java-project`, ADR 0033) into `<folder>/<mod id>/`. Every error problem blocks, as for
   * the packs; nothing is asked or written then. `folder` is used when given (a folder picked
   * in this session), else the user picks one. A root folder that already holds files is the
   * blocking problem `export.folder-not-empty`. `location` is the written project folder.
   * Scripts, and the rules that need one, are ejected when the session has a scripting service
   * (ADR 0142 D10); without one, rules that need a script are listed as `rules.not-in-eject`
   * warnings (ADR 0082 D10).
   *
   * @param folder - A folder already picked in this session.
   * @throws Error If no project is open, or main refuses the tree.
   */
  async exportJavaProject(folder?: string): Promise<ExportResult> {
    // A version without a Java project generator says so first, before its other gaps (an older
    // version has no Fabric yet either; ADR 0158 D9).
    const open = this.#stack === null ? undefined : this.target;
    if (
      open !== undefined &&
      open.javaProject === undefined &&
      open.loadJavaProject === undefined
    ) {
      const problem: Problem = {
        severity: 'error',
        code: ExportProblemCodes.noJavaProjectTarget,
        message: `Target ${open.id} has no Java generator, so the project cannot be exported as a Java project for it.`,
      };
      return { ok: false, files: [], problems: await this.#versionWords([problem], open) };
    }
    const sink = createMemorySink();
    const piped = await this.#runPipeline(this.#javaProjectExporter, sink);
    const { project, target } = piped;
    // ADR 0082 D10: plain rules are events. Rules that need a script go in with the scripts
    // (ADR 0142 D10, B1013; wired by B1016) when a scripting service transpiles them; without
    // one, scripts are left out and so are those rules.
    const notInEject =
      this.#scripting === undefined ? rulesNotInEjectProblems(project, piped.expansion) : [];
    const report: ExportReport = {
      ...piped.report,
      problems: await this.#versionWords([...piped.report.problems, ...notInEject], target),
    };
    if (!report.ok) return report;
    const written = sink.files();
    if (written.size === 0) return report;
    const modId =
      modIdOf(written.get(JAVA_PROJECT_MOD_JSON)) ?? sanitiseModId(project.name) ?? 'msm_mod';
    const chosen =
      folder ?? (await this.#platform.exports.pickFolder('Export Java project: choose a folder'));
    if (chosen === null) return { ...report, cancelled: true };
    const result = await this.#platform.exports.writeTree(
      chosen,
      [...written].map(([path, data]) => ({ path: `${modId}/${path}`, data })),
    );
    if (!result.ok) {
      return {
        ...report,
        ok: false,
        problems: [
          {
            severity: 'error',
            code: SessionProblemCodes.folderNotEmpty,
            file: result.root,
            message: `The folder ${result.root} already exists and is not empty.`,
          },
          ...report.problems,
        ],
      };
    }
    await this.#recordExport(project, target, 'jar', 'java-project');
    return { ...report, location: result.root };
  }

  /**
   * What a Paper plugin of the open mod would carry, refuse and leave out (ADR 0134 D4; B788):
   * the expanded project lowered in memory and checked by `checkPaperPlugin` with the mod-only
   * ids the vanilla data pack uses and the scripts of the project's own checked against the
   * Paper typings (ADR 0144 A8), each file named by the element that made it. The card "What
   * your server gets" and the hub's pill read it; the export runs the same check. The Paper
   * exporter is loaded by `import()` here, never at first paint. Writes nothing.
   *
   * @throws Error If no project is open or the schemas cannot be loaded.
   */
  async paperPluginPreview(): Promise<PaperPluginPreview> {
    const project = this.#requireStack().state;
    const paper = await import('@msm/exporters/paper-plugin');
    const context = await this.schemas();
    const target = context.target;
    const expansion = await this.#expand(project, target);
    const owners = new Map<string, ResourceLocation>();
    const { files } = await lowerProjectAsync(expansion.project, this.registry, target, {
      onLowered: (element, lowered) => {
        for (const file of lowered) if (!owners.has(file.path)) owners.set(file.path, element.id);
      },
    });
    const check = paper.checkPaperPlugin({
      files,
      target,
      modOnly: this.#modOnlyIds(project, target),
      elementOf: (path) => owners.get(path),
      // ADR 0144 A8 (B1109): the scripts of the project's own, checked as the export checks them.
      ...(target.paper === undefined
        ? {}
        : { scriptChecks: await paper.checkPaperScripts(files, this.#checkPaperScript) }),
    });
    const identity = paper.paperPluginIdentity({ projectName: project.name, files });
    return {
      check: { ...check, problems: await this.#versionWords(check.problems, target) },
      fileName: paper.paperPluginFileName(identity),
    };
  }

  /**
   * `problems` with the words of what the open version does not have yet (ADR 0149 D5; B1213):
   * a Paper plugin or a Java project, said for `target` with the newest other release that has
   * it to move back to.
   */
  async #versionWords<P extends Problem>(problems: readonly P[], target: Target): Promise<P[]> {
    const { withVersionWords } = await import('./version-words');
    const backTo = (has: (other: Target) => boolean): string | null =>
      this.#targets
        .map((entry) => entry.target)
        .find((other) => other.id !== target.id && other.channel === 'release' && has(other))
        ?.mcVersion ?? null;
    return withVersionWords(problems, target, {
      paper: backTo((other) => other.paper !== undefined),
      'java-project': backTo(
        (other) => other.loadJavaProject !== undefined || other.javaProject !== undefined,
      ),
    });
  }

  /**
   * Builds the open mod's Paper plugin jar in memory, as {@link exportPaperPlugin} writes it, without
   * asking where to save it: Play with friends puts it in a local Paper server's `plugins/`
   * (B789). `data` is absent when an error blocked the jar.
   *
   * @throws Error If no project is open.
   */
  async buildPaperPlugin(): Promise<{ report: ExportResult; fileName: string; data?: Uint8Array }> {
    const paper = await import('@msm/exporters/paper-plugin');
    const platform = this.#platform;
    let fileName: string | undefined;
    const sink = createMemorySink();
    const piped = await this.#runPipeline(
      paper.createPaperPluginExporter(),
      sink,
      undefined,
      undefined,
      async (_exporter, project, lowered, target) => {
        const owners = await this.#dataPackOwners(lowered, target, ['datapack', 'msm']);
        const exporter = paper.createPaperPluginExporter({
          loadPaperRuntimeJar: async () =>
            (await platform.exports.paperRuntimeJar?.(target.id)) ?? undefined,
          // ADR 0144 D7 (B1103): the script engine, read only when the jar carries a script;
          // the rule scripts are transpiled as for the mod jar, their errors on their rule.
          loadRhinoJar: async () =>
            (await platform.exports.paperRhinoJar?.(target.id)) ?? undefined,
          ...this.#transpileScript,
          // ADR 0144 A8 (B1109): a script of the project's own is carried when it names only
          // what the Paper host has.
          checkPaperScript: this.#checkPaperScript,
          modOnly: this.#modOnlyIds(project, target),
          elementOf: (path) => owners.get(path),
        });
        return {
          ...exporter,
          run: (input) => {
            fileName = paper.paperPluginFileName(
              paper.paperPluginIdentity({ projectName: input.projectName, files: input.files }),
            );
            return exporter.run(input);
          },
        };
      },
    );
    const report: ExportReport = {
      ...piped.report,
      problems: await this.#versionWords(piped.report.problems, piped.target),
    };
    const name = fileName ?? 'paper-plugin.jar';
    if (!report.ok) return { report, fileName: name };
    const written = sink.files();
    if (written.size === 0) return { report, fileName: name };
    const data = createZipBytes([...written].map(([path, bytes]) => ({ path, data: bytes })));
    return { report, fileName: name, data };
  }

  /**
   * Exports the open mod as one Paper plugin jar (`paper-plugin`, ADR 0134 D2; B788) and asks
   * where to save it as `<mod id>-<version>-paper.jar`. The exporter is loaded by `import()`.
   * Every error blocks, as for the Fabric mod jar; nothing is asked or written then. A target
   * without Paper facts is `export.no-paper-target`; no Paper runtime from main (`null` from
   * `exports.paperRuntimeJar`, or a host without it) is `export.paper.runtime-missing`.
   *
   * @throws Error If no project is open.
   */
  async exportPaperPlugin(): Promise<ExportResult> {
    const { report, fileName, data } = await this.buildPaperPlugin();
    if (!report.ok || data === undefined) return report;
    const location = await this.#platform.dialogs.saveFile({
      title: 'Export as a Paper plugin',
      defaultName: fileName,
      filters: [{ name: 'Paper plugin', extensions: ['jar'] }],
      data,
    });
    if (location === null) return { ...report, cancelled: true };
    return { ...report, location };
  }

  /**
   * The ids only MSM's mod jar registers in `project` (ADR 0066), as the vanilla data pack and
   * the Paper plugin refuse them: data registry ids, fluids and professions, and the project's
   * command literals.
   */
  #modOnlyIds(project: Project, target: Target): ReturnType<typeof modOnlyIdsOf> {
    return modOnlyIdsOf(
      withExtraIds(
        dataRegistryIds(project, this.registry, target),
        fluidProfessionIdsOf(projectElements(project), target.blocks?.fluidModel === 'two_fluids'),
      ),
      commandLiteralsOf(projectElements(project)),
    );
  }

  /** The element that lowers each file of `layers` in `lowered`, by path (the first one). */
  async #dataPackOwners(
    lowered: Project,
    target: Target,
    layers: readonly OutputFile['layer'][],
  ): Promise<Map<string, ResourceLocation>> {
    const owners = new Map<string, ResourceLocation>();
    for (const element of projectElements(lowered)) {
      const kind = this.registry.get(element.kind);
      if (kind === undefined) continue;
      try {
        for (const file of await kind.lower(element, target)) {
          const path = pathOnTarget(file.path, target);
          if (layers.includes(file.layer) && !owners.has(path)) owners.set(path, element.id);
        }
      } catch {
        // The export reports the lowering failure itself.
      }
    }
    return owners;
  }

  /**
   * What Test in Minecraft would do for the open project's target with the selected game
   * location (ADR 0026 D5).
   *
   * @throws Error If no project is open.
   */
  async testInMinecraftStatus(): Promise<TestInMinecraftStatus> {
    this.#requireStack();
    return this.#platform.testInMinecraft.status(this.target.id, ...this.#testLoader());
  }

  /** Test in Minecraft's loader as a call's last argument: NeoForge's, or none for Fabric. */
  #testLoader(): [] | ['neoforge'] {
    return firstPlayLoader(this.snapshot.project) === 'neoforge' ? ['neoforge'] : [];
  }

  /** The open mod's loaders Play can run it on, in its order ({@link playLoaders}). */
  playLoaders(): PlayLoader[] {
    return playLoaders(this.snapshot.project);
  }

  /**
   * The mod jar for `loader` in memory, as Play and Test in Minecraft install it (ADR 0159 D6,
   * B1414): {@link buildContentJar} for Fabric, the NeoForge mod jar (`export-mod.ts`, loaded on
   * first use) for NeoForge.
   *
   * @throws Error If no project is open.
   */
  async buildModJar(
    loader: PlayLoader,
  ): Promise<{ report: ExportResult; modId: string; data?: Uint8Array }> {
    if (loader === 'fabric') return this.buildContentJar();
    const { report, modId, data } = await (await import('./export-mod')).buildNeoForgeJar(
      this.#modJarHost(),
      {},
    );
    return data === undefined ? { report, modId } : { report, modId, data };
  }

  /**
   * Creates (or updates) the managed Prism instance for the target and makes it the install
   * target; returns the new status.
   *
   * @throws Error If no project is open, or main cannot create the instance.
   */
  async createTestInstance(): Promise<TestInMinecraftStatus> {
    this.#requireStack();
    return this.#platform.testInMinecraft.createInstance(this.target.id, ...this.#testLoader());
  }

  /**
   * Test in Minecraft (ADR 0026 D5): exports the Fabric mod jar with the runtime nested (as
   * {@link exportFabricJar} with default options; every error blocks), then main installs it
   * as `mods/<mod id>.jar` with Fabric API into the selected Fabric location and starts the
   * launcher when it can. An add-on that plays with its changed copy has the copy made again
   * and installed in place of the mod (ADR 0151 R2; B1349).
   *
   * @throws Error If no project is open, the changed copy cannot be made, or the install fails
   *   in main.
   */
  async testInMinecraft(): Promise<TestInMinecraftOutcome> {
    this.#requireStack();
    // B855: the plugins' `beforePlay` hooks; an error blocks as an export error does.
    const beforePlay = await this.pluginBeforePlay();
    if (beforePlay.some((problem) => problem.severity === 'error')) {
      return { ok: false, problems: beforePlay, files: [] };
    }
    if (this.#testLoader().length > 0) {
      return (await import('./test-neoforge')).testOnNeoForge(this.#modJarHost(), {
        started: () => this.#notifyHooks({ hook: 'playStarted' }),
        record: (project, target) =>
          this.#recordExport(project, target, 'jar', 'test-in-minecraft'),
      });
    }
    const sink = createMemorySink();
    const { report, project, target } = await this.#runPipeline(this.#contentJarExporter, sink, {});
    if (!report.ok) return report;
    const written = sink.files();
    const modId =
      modIdOf(written.get(FABRIC_MOD_JSON_FILE)) ?? sanitiseModId(project.name) ?? 'mod';
    const data = createZipBytes([...written].map(([path, bytes]) => ({ path, data: bytes })));
    const copy =
      'msm.addOn' in project.settings
        ? await (await import('../bring-in/add-on-play')).testChangedCopyOf(project)
        : undefined;
    const test = await this.#platform.testInMinecraft.run(target.id, modId, data, copy);
    if (test.launched) this.#notifyHooks({ hook: 'playStarted' });
    await this.#recordExport(project, target, 'jar', 'test-in-minecraft');
    return { ...report, test };
  }

  /** Runs the export pipeline for one pack into a zip; `data` is absent when blocked. */
  async #buildPack(pack: PackKind): Promise<{
    report: ExportReport;
    fileName: string;
    data?: Uint8Array;
    project: Project;
    target: Target;
  }> {
    const sink = createZipSink();
    // ADR 0063 D6 and finding P8: a brewing recipe naming a potion the game does not know
    // stops the whole data pack from loading, so vanilla packs leave potions out entirely.
    // ADR 0066: files naming ids only the mod jar registers stop a vanilla data pack loading,
    // so the data pack leaves them out, makes tag entries optional and warns.
    const { report, project, target, expansion } = await this.#runPipeline(
      pack === 'data' ? dataPackExporter : resourcePackExporter,
      sink,
      undefined,
      withoutPotions,
      pack === 'data'
        ? (exporter, full, lowered, facts) => this.#vanillaSafe(exporter, full, lowered, facts)
        : undefined,
    );
    const fileName = packFileName(project.name, target, pack);
    const warned = withRulesNeedJar(
      pack === 'data' ? withPotionNeedsJar(report, project) : report,
      project,
      expansion.project,
    );
    const noted = withClientNeedsJar(
      withCommandsNeedJar(
        withVehicleNeedsJar(withControlsNeedJar(warned, project), project),
        project,
      ),
      project,
    );
    if (!noted.ok) return { report: noted, fileName, project, target };
    return { report: noted, fileName, data: sink.finish(), project, target };
  }

  /**
   * The vanilla data pack exporter made safe to load (ADR 0066): `exporter` wrapped with
   * {@link vanillaSafeExporter} over the mod-only ids of `project` (the whole project, potions
   * included), attributing files to the elements of `lowered`; `exporter` itself when the
   * project has no mod-only ids.
   */
  async #vanillaSafe(
    exporter: Exporter,
    project: Project,
    lowered: Project,
    target: Target,
  ): Promise<Exporter> {
    // B457a: project command names and aliases are mod-only literals, so a function running one is kept.
    // B478/B480: fluids (block, bucket, flowing id) and professions (point of interest type) too.
    const modOnly = modOnlyIdsOf(
      withExtraIds(
        dataRegistryIds(project, this.registry, target),
        fluidProfessionIdsOf(projectElements(project), target.blocks?.fluidModel === 'two_fluids'),
      ),
      commandLiteralsOf(projectElements(project)),
    );
    if (modOnly.size === 0) return exporter;
    const owners = new Map<string, ResourceLocation>();
    for (const element of projectElements(lowered)) {
      const kind = this.registry.get(element.kind);
      if (kind === undefined) continue;
      try {
        for (const file of await kind.lower(element, target)) {
          const path = pathOnTarget(file.path, target);
          if (file.layer === 'datapack' && !owners.has(path)) owners.set(path, element.id);
        }
      } catch {
        // The export reports the lowering failure itself.
      }
    }
    return vanillaSafeExporter(exporter, modOnly, (path) => owners.get(path));
  }

  /**
   * Runs `runExport` for the current project after pending validation. Project validator
   * errors of elements in the exporter's layers block the report (they come first in it).
   */
  async #runPipeline(
    exporter: Exporter,
    sink: OutputSink,
    options?: Record<string, Json>,
    exported: (project: Project) => Project = (project) => project,
    prepare?: (
      exporter: Exporter,
      project: Project,
      lowered: Project,
      target: Target,
    ) => Promise<Exporter>,
  ): Promise<{
    report: ExportReport;
    project: Project;
    target: Target;
    expansion: ExpandProjectResult;
  }> {
    const stack = this.#requireStack();
    await this.flushValidation();
    await this.flushAssetFiles();
    const project = stack.state;
    const exportedProject = exported(project);
    const context = await this.schemas();
    // B855 (ADR 0137 D2, `game:hooks`): the plugins' `beforeExport` hooks (2 s each; an error
    // blocks) and their export steps between lowering and the validation gate.
    const hooks = this.#pluginHooks;
    let hookProblems: Problem[] = [];
    let steps: readonly ExportStep[] = [];
    if (hooks !== null) {
      try {
        hookProblems = await hooks.before({ hook: 'beforeExport', exporterId: exporter.id });
        steps = hooks.exportSteps(exporter.id, context.target);
      } catch {
        // A hook is never the user's problem.
      }
    }
    // ADR 0082 D9: the export lowers the expanded copy (rule events on their subjects, the
    // generated rule scripts on their books); the saved project is not changed.
    const expansion = await this.#expand(exportedProject, context.target);
    const lowered = expansion.project;
    const ruleScripts = ruleScriptSources(lowered);
    this.#ruleScripts = ruleScripts;
    const packager =
      prepare === undefined ? exporter : await prepare(exporter, project, lowered, context.target);
    const info = await this.#platform.app.info();
    // B557 follow-up: the registry view and the checker see the expanded rule books, so the ids
    // and the command the rules expander's output lowers (Rules' function bridge) are known.
    const known = withExpandedRuleBooks(project, lowered);
    const validateText = this.#textValidator(known, context.target, ruleScripts);
    // The lowered files in the target's own formats (an older target's, B1377b).
    const own = context.lowered ?? context;
    const exportReport = await runExport({
      project: lowered,
      registry: this.registry,
      target: context.target,
      schemaIndex: own.schemaIndex,
      registries: own.registries(known),
      // ADR 0057 D3: `msm` layer files take project sound event keys as `sound_event` ids;
      // vanilla files keep the plain view, where a bare key is an unregistered sound event.
      registriesFor: (file) => own.registries(known, outputKindFor(file)),
      rewriteSchemaProblems: (file, problems, data, registries) =>
        registries === undefined
          ? problems
          : rewriteSoundEventProblems(problems, outputKindFor(file) ?? '', data, registries),
      exporter: packager,
      sink,
      readAsset: (namespace, path) => this.readAsset(namespace, path),
      meta: { msmVersion: info.version, plugins: [...project.plugins] },
      ...(options === undefined ? {} : { options }),
      ...(validateText === undefined ? {} : { validateText }),
      ...(steps.length === 0 ? {} : { steps }),
    });
    const report: ExportReport = {
      ...exportReport,
      problems: [
        ...hookProblems.filter((problem) => problem.severity !== 'error'),
        ...mapProblemsToOrigins(exportReport.problems, expansion.origins),
      ],
    };
    // Expansion errors (`rules.*`, `core.expansion-*`) block like validator errors: rule books
    // count as `msm`, so they block the mod jar and the eject, not the vanilla packs.
    const blocking = [
      ...hookProblems.filter((problem) => problem.severity === 'error'),
      ...this.#unavailablePluginProblems(project),
      ...(await blockingValidatorErrors(
        [
          ...droppedElementProblems(
            [...this.#validatorProblems.values()].flat(),
            project,
            exportedProject,
          ),
          ...expansion.problems,
        ],
        lowered,
        blockingLower(this.registry, context.target),
        exporter.layers,
      )),
    ];
    this.#notifyHooks({
      hook: 'exported',
      exporterId: exporter.id,
      ok: blocking.length === 0 && report.ok,
    });
    if (blocking.length === 0) return { report, project, target: context.target, expansion };
    return {
      report: { ok: false, problems: [...blocking, ...report.problems], files: [] },
      project,
      target: context.target,
      expansion,
    };
  }

  /**
   * The export gate's `validateText`: mcfunction files through the injected mcfunction
   * checker, `typescript` files through the scripting checker (errors block, warnings pass).
   * `undefined` when neither checker is injected.
   */
  #textValidator(
    project: Project,
    target: Target,
    ruleScripts: ReadonlyMap<string, RuleScriptSource> = new Map(),
  ): ((file: OutputFile) => Promise<Problem[]>) | undefined {
    const mcfunction =
      this.#mcfunction === undefined
        ? undefined
        : mcfunctionTextValidator(this.#mcfunction, project, target);
    const scripts =
      this.#scripting === undefined
        ? undefined
        : scriptTextValidator(this.#scripting, this.#scriptTypings, (file) =>
            ruleScripts.get(file),
          );
    if (mcfunction === undefined && scripts === undefined) return undefined;
    return async (file) => {
      if (file.language === 'typescript') return scripts === undefined ? [] : scripts(file);
      return mcfunction === undefined ? [] : mcfunction(file);
    };
  }

  // Minecraft and settings ----------------------------------------------------------------

  /** The Minecraft installation and asset cache status for the current target. */
  async minecraftStatus(): Promise<MinecraftStatus> {
    return this.#platform.minecraft.status(this.target.mcVersion);
  }

  /**
   * Extracts preview assets from the client jar for the current target (ADR 0011). Progress
   * arrives on the bridge's `onMinecraftProgress`.
   */
  async extractVanillaAssets(): Promise<AssetCacheInfoView> {
    return this.#platform.minecraft.extract(this.target.mcVersion);
  }

  /** Reads the application settings. */
  getSettings(): Promise<AppSettingsView> {
    return this.#platform.settings.get();
  }

  /** Merges a change into the application settings; fields left out keep their value. */
  setSettings(settings: AppSettingsPatch): Promise<void> {
    return this.#platform.settings.set(settings);
  }

  /**
   * Every game location main found (official launcher, Prism, MultiMC, CurseForge), with
   * warnings such as a version mismatch computed against the current target (ADR 0019).
   */
  listLocations(): Promise<GameLocationList> {
    return this.#platform.minecraft.listLocations(this.target.mcVersion);
  }

  /**
   * Makes `ref` the install target for resource and data pack installs; `null` goes back to
   * the official launcher folder. Read the status again afterwards.
   */
  setInstallTarget(ref: GameLocationRef | null): Promise<void> {
    return this.#platform.settings.set({ installTarget: ref });
  }

  // Validation ---------------------------------------------------------------------------

  /**
   * Runs any pending validation now instead of after the debounce, and resolves when the
   * snapshot's problems are up to date.
   */
  flushValidation(): Promise<void> {
    if (this.#timer !== null) {
      clearTimeout(this.#timer);
      this.#timer = null;
    }
    return this.#runValidation();
  }

  #scheduleValidation(delay: number): void {
    if (this.#timer !== null) clearTimeout(this.#timer);
    this.#timer = setTimeout(() => {
      this.#timer = null;
      void this.#runValidation();
    }, delay);
  }

  #runValidation(): Promise<void> {
    this.#validation = this.#validation.then(() => this.#validatePending());
    return this.#validation;
  }

  async #validatePending(): Promise<void> {
    const generation = this.#generation;
    if (
      this.#stack === null ||
      (this.#pending.size === 0 && this.#pendingValidators.size === 0 && !this.#texturesPending)
    ) {
      return;
    }
    let context: SchemaContext;
    try {
      context = await this.schemas();
    } catch (error) {
      if (generation !== this.#generation) return;
      this.#schemaLoadProblems = [
        {
          severity: 'warning',
          code: SessionProblemCodes.schemasUnavailable,
          message: `Schemas could not be loaded, so elements are not validated: ${messageOf(error)}`,
        },
      ];
      this.#pending.clear();
      this.#pendingValidators.clear();
      this.#publish();
      return;
    }
    if (generation !== this.#generation || this.#stack === null) return;
    this.#schemaLoadProblems = [];
    const project = this.#stack.state;
    // ADR 0082 D9: the pass validates the expanded copy; an element whose expansion changed
    // (a rule book edit patches its subjects) is checked again, with its kind's validators.
    const expansion = await this.#expand(project, context.target);
    if (generation !== this.#generation || this.#stack === null) return;
    this.#lastExpansion = expansion;
    this.#expansionProblems = expansion.problems;
    const signatures = patchedSignatures(expansion);
    const elements = elementsByKey(expansion.project);
    const shared = sharedIds(expansion.project);
    const expandedKinds = new Set<string>();
    for (const key of new Set([...signatures.keys(), ...this.#patchedSignatures.keys()])) {
      if (signatures.get(key) === this.#patchedSignatures.get(key)) continue;
      const element = elements.get(key);
      if (element === undefined) continue;
      this.#pending.add(key);
      expandedKinds.add(element.kind);
    }
    this.#patchedSignatures = signatures;
    for (const entry of validatorsFor(this.#validators, expandedKinds)) {
      this.#pendingValidators.add(entry.validator.id);
    }
    const pending = [...this.#pending];
    this.#pending.clear();
    const functions: { element: Element; problems: Problem[] }[] = [];
    const scripts: { element: Element; problems: Problem[] }[] = [];
    const ruleScripts: { element: Element; source: RuleScriptSource; problems: Problem[] }[] = [];
    const commandBlocks: { element: Element; problems: Problem[] }[] = [];
    for (const key of pending) {
      const element = elements.get(key);
      if (element === undefined) {
        this.#schemaProblems.delete(key);
        continue;
      }
      const problems = mapProblemsToOrigins(
        withElementKind(this.#validateElement(element, context, project), element, shared),
        expansion.origins,
      );
      const source = ruleScriptSource(element);
      if (
        element.kind === FUNCTION_KIND &&
        this.#mcfunction !== undefined &&
        !problems.some((problem) => problem.severity === 'error')
      ) {
        // Published together with the checker's problems, so they do not flicker.
        functions.push({ element, problems });
      } else if (
        element.kind === SCRIPT_KIND &&
        this.#scripting !== undefined &&
        !problems.some((problem) => problem.severity === 'error')
      ) {
        scripts.push({ element, problems });
      } else if (
        source !== undefined &&
        this.#scripting !== undefined &&
        !problems.some((problem) => problem.severity === 'error')
      ) {
        ruleScripts.push({ element, source, problems });
      } else {
        this.#schemaProblems.set(key, problems);
        if (
          hasCommandBlocks(element) &&
          !problems.some((problem) => problem.severity === 'error')
        ) {
          commandBlocks.push({ element, problems });
        }
      }
    }
    await this.#runValidators(context, project, expansion);
    if (generation !== this.#generation || this.#stack === null) return;
    await this.#checkTextures(project, generation);
    if (generation !== this.#generation || this.#stack === null) return;
    this.#publish();
    // The changes to Minecraft (B1225, a lazy chunk): off the pass's path, then a publish.
    void import('./minecraft-changes')
      .then((changes) =>
        changes.sessionMinecraftChanges({
          project,
          target: this.target,
          kinds: this.registry.all(),
          minecraft: this.#platform.minecraft,
          fs: this.#fs,
          memo: this.#minecraftMemo,
          current: () => this.#requireStack().state,
          apply: (items, label, options) => this.applyChangeset(items, label, options),
        }),
      )
      .then((found) => {
        if (generation !== this.#generation || this.#stack?.state !== project) return;
        if (found === null && this.#minecraft === null) return;
        this.#minecraft = found;
        this.#publish();
      })
      .catch(() => undefined);
    // Will it slow the game?'s warnings (B1292, a lazy chunk): the same way, off the pass's path.
    void import('./perf-checks')
      .then((perf) =>
        perf.sessionPerfProblems({
          project,
          targetId: this.target.id,
          lower: () => this.lowerExpandedProject(),
        }),
      )
      .then((found) => {
        // `null`: no source yet, so there is nothing to show or take away.
        if (found === null || generation !== this.#generation) return;
        this.#perfProblems = found;
        this.#publish();
      })
      .catch(() => undefined);
    if (functions.length > 0) await this.#checkFunctions(functions, context, project, generation);
    if (scripts.length > 0) await this.#checkScripts(scripts, generation);
    if (ruleScripts.length > 0) await this.#checkRuleScripts(ruleScripts, generation);
    if (commandBlocks.length > 0)
      await this.#checkCommandBlocks(commandBlocks, project, generation);
  }

  /**
   * Runs the offline function checker over the commands of buildings' command blocks (B743's
   * `commandBlockCheckProblems`, K34; B749) after their schema check, on each target of the mod
   * when the platform's checker is there, else on the session's own checker; each problem points
   * at its block and lands in Things to fix after the building's other problems.
   */
  async #checkCommandBlocks(
    buildings: readonly { element: Element; problems: Problem[] }[],
    project: Project,
    generation: number,
  ): Promise<void> {
    const projectIds = mcfunctionProjectIds(project);
    for (const { element, problems: schemaProblems } of buildings) {
      const found = await this.#commandBlockProblems(element, project, projectIds);
      if (generation !== this.#generation || this.#stack === null) return;
      if (!this.#keepElementProblems(element, [...schemaProblems, ...found])) continue;
      this.#publish();
    }
  }

  /**
   * The offline checker's problems of one building's command blocks, on each checker of
   * {@link #commandBlockCheckers} (the version named when there are several), or one
   * `mcfunction.unavailable` warning when the checker fails.
   */
  async #commandBlockProblems(
    element: Element,
    project: Project,
    projectIds: Record<string, string[]>,
  ): Promise<Problem[]> {
    const checks = this.#commandBlockCheckers(project);
    if (checks.length === 0) return [];
    const found: Problem[] = [];
    try {
      const { commandBlockCheckProblems } = await import(
        '@msm/plugin-structures/validators-command-blocks'
      );
      const colon = element.id.indexOf(':');
      for (const { target, checker } of checks) {
        const uri = functionUri(
          element.id.slice(0, colon),
          `msm_command_blocks/${element.id.slice(colon + 1)}`,
          target.folders.data.function,
        );
        const problems = await commandBlockCheckProblems(element, (source) =>
          checker.check(source, { uri, projectIds }),
        );
        for (const problem of problems) {
          found.push(
            checks.length > 1
              ? { ...problem, message: `On Minecraft ${target.mcVersion}: ${problem.message}` }
              : problem,
          );
        }
      }
    } catch (error) {
      found.push({
        severity: 'warning',
        code: SessionProblemCodes.mcfunctionUnavailable,
        elementId: element.id,
        message: `The command blocks could not be checked: ${messageOf(error)}`,
      });
    }
    return found;
  }

  /**
   * The checkers command blocks are checked with: the session's own on its target, and the
   * platform's for each other target of the mod the session knows.
   */
  #commandBlockCheckers(project: Project): { target: Target; checker: McfunctionChecker }[] {
    const out: { target: Target; checker: McfunctionChecker }[] = [];
    const own = this.target;
    if (this.#mcfunction !== undefined) out.push({ target: own, checker: this.#mcfunction });
    const service = this.#platform.mcfunction;
    if (service === undefined) return out;
    for (const id of project.targets) {
      if (id === own.id && this.#mcfunction !== undefined) continue;
      const target = this.#targets.find((entry) => entry.target.id === id)?.target;
      if (target === undefined || out.some((entry) => entry.target.id === id)) continue;
      out.push({ target, checker: mcfunctionCheckerFromPlatform(service, () => target.id) });
    }
    return out;
  }

  /**
   * Runs the injected TypeScript checker over the generated scripts of rule books (ADR 0082
   * D3) after their schema check; the problems land on the book, at the rule whose marker the
   * line carries.
   */
  async #checkRuleScripts(
    books: readonly { element: Element; source: RuleScriptSource; problems: Problem[] }[],
    generation: number,
  ): Promise<void> {
    const checker = this.#scripting;
    if (checker === undefined) return;
    for (const { element, source, problems: schemaProblems } of books) {
      let problems: Problem[] = [];
      try {
        problems = await checkRuleScript(checker, source, this.#scriptTypings);
      } catch (error) {
        if (this.#scriptingProblem === null) {
          this.#scriptingProblem = {
            severity: 'warning',
            code: SessionProblemCodes.scriptingUnavailable,
            message: `Scripts could not be checked: ${messageOf(error)}`,
          };
        }
      }
      if (generation !== this.#generation || this.#stack === null) return;
      if (!this.#keepElementProblems(element, [...schemaProblems, ...problems])) continue;
      this.#publish();
    }
  }

  /**
   * Runs the injected TypeScript checker over script elements after their schema check and
   * publishes its problems after theirs. A failing checker is reported once, as
   * `session.scripting-unavailable`, until a check succeeds again.
   */
  async #checkScripts(
    scripts: readonly { element: Element; problems: Problem[] }[],
    generation: number,
  ): Promise<void> {
    const checker = this.#scripting;
    if (checker === undefined) return;
    for (const { element, problems: schemaProblems } of scripts) {
      const lines = scriptLines(element) ?? [];
      let problems: Problem[] = [];
      let failure: unknown;
      try {
        problems = await checkScriptElement(checker, element, lines, this.#scriptTypings);
      } catch (error) {
        failure = error;
      }
      if (generation !== this.#generation || this.#stack === null) return;
      if (failure === undefined) {
        this.#scriptingProblem = null;
      } else if (this.#scriptingProblem === null) {
        this.#scriptingProblem = {
          severity: 'warning',
          code: SessionProblemCodes.scriptingUnavailable,
          message: `Scripts could not be checked: ${messageOf(failure)}`,
        };
      }
      if (!this.#keepElementProblems(element, [...schemaProblems, ...problems])) continue;
      this.#publish();
    }
  }

  /**
   * Runs the injected mcfunction checker over function elements after their schema check and
   * publishes its problems after theirs. An element that changed meanwhile is already queued
   * for another pass, which replaces these problems.
   */
  async #checkFunctions(
    functions: readonly { element: Element; problems: Problem[] }[],
    context: SchemaContext,
    project: Project,
    generation: number,
  ): Promise<void> {
    const checker = this.#mcfunction;
    if (checker === undefined) return;
    const projectIds = mcfunctionProjectIds(project);
    for (const { element, problems: schemaProblems } of functions) {
      const problems = await this.#functionProblems(checker, element, context, projectIds);
      if (generation !== this.#generation || this.#stack === null) return;
      if (!this.#keepElementProblems(element, [...schemaProblems, ...problems])) continue;
      this.#publish();
    }
  }

  /**
   * The mcfunction checker's problems for one function element, or one
   * `mcfunction.unavailable` warning when the checker fails.
   */
  async #functionProblems(
    checker: McfunctionChecker,
    element: Element,
    context: SchemaContext,
    projectIds: ReturnType<typeof mcfunctionProjectIds>,
  ): Promise<Problem[]> {
    try {
      return await checkFunctionElement(
        checker,
        element,
        functionLines(element) ?? [],
        context.target,
        projectIds,
      );
    } catch (error) {
      return [
        {
          severity: 'warning',
          code: SessionProblemCodes.mcfunctionUnavailable,
          elementId: element.id,
          message: `The function could not be checked: ${messageOf(error)}`,
        },
      ];
    }
  }

  /**
   * What the plugin validators read: the elements of `expanded` (the expansion of `project`),
   * with the registry ids of `project` (an expansion adds no ids, and the registry view is
   * cached per project state).
   */
  #validatorInput(context: SchemaContext, project: Project, expanded: Project = project) {
    return {
      elements: projectElements(expanded),
      target: context.target,
      registry: context.registries(project),
    };
  }

  /**
   * Runs the pending project validators (those whose kinds changed) over the expanded project,
   * after the schema pass, with the registry index of the session's registered kinds; their
   * problems in patched data move to the rule that made it.
   */
  async #runValidators(
    context: SchemaContext,
    project: Project,
    expansion: ExpandProjectResult,
  ): Promise<void> {
    if (this.#pendingValidators.size === 0) return;
    const pending = this.#pendingValidators;
    this.#pendingValidators = new Set();
    const input = this.#validatorInput(context, project, expansion.project);
    const ruleScripts = [...ruleScriptSources(expansion.project).values()].map(
      (source) => source.lines,
    );
    const generation = this.#generation;
    // Validators of third-party plugins resolve through their workers (ADR 0035 D3); all run
    // at once and their problems are kept in validator order.
    const results = await Promise.all(
      this.#validators
        .filter((entry) => pending.has(entry.validator.id))
        .map(async (entry) => [entry.validator.id, await runValidator(entry, input)] as const),
    );
    if (generation !== this.#generation) return;
    for (const [id, problems] of results) {
      const kinds = this.#validators.find((entry) => entry.validator.id === id)?.validator.kinds;
      this.#validatorProblems.set(
        id,
        expandedValidatorProblems(
          withValidatorKinds(problems, kinds ?? [], expansion.project),
          expansion,
          ruleScripts,
        ),
      );
    }
  }

  /**
   * The schema pass of one element, against the kind-aware registry view of `project` (ADR
   * 0057 D3: project sound event keys are `sound_event` ids in MSM kinds only).
   */
  #validateElement(element: Element, context: SchemaContext, project: Project): Problem[] {
    const kind = this.registry.get(element.kind);
    if (kind === undefined) return [];
    const registries = context.registries(project, kind.id);
    let node: SchemaNode;
    try {
      node = context.schemaIndex.resolveSchemaRef(kind.schema);
    } catch {
      return [
        {
          severity: 'warning',
          code: SessionProblemCodes.schemasUnavailable,
          elementId: element.id,
          message: `The schema ${kind.schema} of kind ${kind.id} is not available for ${context.target.id}; the element is not validated.`,
        },
      ];
    }
    const hidden = kind.hiddenPaths ?? [];
    return rewriteSoundEventProblems(
      validateJson(element.data, node, { registries }),
      kind.id,
      element.data,
      registries,
    )
      .filter((problem) => !hidden.some((path) => isUnder(problem.path, path)))
      .map((schemaProblem) => {
        const problem: Problem = {
          severity: schemaProblem.severity,
          code: schemaProblem.code,
          elementId: element.id,
          message: schemaProblem.message,
        };
        if (schemaProblem.path !== '') problem.path = schemaProblem.path;
        return problem;
      });
  }

  /**
   * Keeps `problems` as `element`'s own (given its kind when its id is shared, ADR 0156 D6), or
   * returns `false` when the open project no longer has the element.
   */
  #keepElementProblems(element: Element, problems: readonly Problem[]): boolean {
    const state = this.#stack?.state ?? null;
    if (state === null || findElement(state, element.id, element.kind) === undefined) return false;
    this.#schemaProblems.set(
      elementKey(element),
      withElementKind(problems, element, sharedIds(state)),
    );
    return true;
  }

  /** Marks elements whose data changed (by structural identity) for validation. */
  #onCommand(event: CommandEvent): void {
    const before = elementsByKey(this.#lastState);
    const after = elementsByKey(event.state);
    // Function objectives are project-wide too: a new `scoreboard objectives add` in one
    // function changes the warnings in every other function.
    const idsKey = (project: Project | null) =>
      project === null
        ? ''
        : JSON.stringify([
            projectRegistryIds(project, this.registry),
            mcfunctionProjectIds(project).objective ?? [],
          ]);
    this.#renameProblems = [];
    const targetChanged =
      this.#lastState !== null && this.#lastState.targets[0] !== event.state.targets[0];
    if (targetChanged) {
      // A target change (upgrade, or its undo) changes the schema and the registries: check
      // everything again, against the new target's defaults too.
      this.#targetProblems = this.#targetProblemsFor(event.state);
      void this.#fillKindDefaults(this.#currentTarget());
    }
    if (targetChanged || idsKey(this.#lastState) !== idsKey(event.state)) {
      // Project-defined ids changed, so `#[id]` warnings anywhere may change.
      for (const id of after.keys()) this.#pending.add(id);
      // Validators read registry ids too.
      for (const entry of this.#validators) this.#pendingValidators.add(entry.validator.id);
    } else {
      for (const entry of validatorsFor(
        this.#validators,
        changedKinds(this.#lastState, event.state),
      )) {
        this.#pendingValidators.add(entry.validator.id);
      }
      for (const [id, element] of after) {
        if (before.get(id) !== element) this.#pending.add(id);
      }
    }
    for (const id of before.keys()) {
      if (!after.has(id)) {
        this.#schemaProblems.delete(id);
        this.#pending.delete(id);
      }
    }
    if (
      event.effects.some(isAssetWrite) ||
      [...assetKeys(this.#lastState)].join('\n') !== [...assetKeys(event.state)].join('\n')
    ) {
      this.#texturesChanged();
    } else if (
      [...changedKinds(this.#lastState, event.state)].some((kind) => TEXTURE_KINDS.has(kind))
    ) {
      this.#texturesPending = true;
    }
    if (this.#pluginHooks !== null) {
      // B855: the plugins' `elementChanged` hooks (debounced in `plugins/hooks.ts`).
      const changes: { id: ResourceLocation; kind: string }[] = [];
      for (const [key, element] of after) {
        if (before.get(key) !== element) changes.push({ id: element.id, kind: element.kind });
      }
      for (const [key, element] of before) {
        if (!after.has(key)) changes.push({ id: element.id, kind: element.kind });
      }
      if (changes.length > 0) {
        try {
          this.#pluginHooks.elementsChanged(changes);
        } catch {
          // A hook is never the user's problem.
        }
      }
    }
    this.#together?.event(event, this.#lastState);
    this.#syncAssetFiles(this.#lastState, event.state);
    this.#replayAssetWrites(event);
    this.#replayModpackRepins(event);
    this.#lastState = event.state;
    if (this.#pending.size > 0 || this.#pendingValidators.size > 0 || this.#texturesPending) {
      this.#scheduleValidation(this.#validationDelay);
    }
    this.#publish();
  }

  // Asset trash --------------------------------------------------------------------------

  /**
   * Moves the bytes of assets whose records disappeared into the trash, and moves trashed
   * bytes back for records that reappeared (undo of a remove, redo of an import). Runs after
   * every command, in order, without blocking the command itself.
   */
  #syncAssetFiles(before: Project | null, after: Project): void {
    const old = assetKeys(before);
    const now = assetKeys(after);
    const removed = [...old].filter((key) => !now.has(key));
    const added = [...now].filter((key) => !old.has(key));
    if (removed.length === 0 && added.length === 0) return;
    const generation = this.#generation;
    const split = (key: string): [string, string] => {
      const at = key.indexOf('\u0000');
      return [key.slice(0, at), key.slice(at + 1)];
    };
    this.#assetOps = this.#assetOps.then(async () => {
      if (generation !== this.#generation) return;
      for (const key of removed) {
        const [namespace, path] = split(key);
        await this.#moveAssetFile(
          `assets/${namespace}/${path}`,
          `${ASSET_TRASH_DIR}/${namespace}/${path}`,
          'move to the trash',
        );
      }
      for (const key of added) {
        const [namespace, path] = split(key);
        const live = `assets/${namespace}/${path}`;
        const trashed = `${ASSET_TRASH_DIR}/${namespace}/${path}`;
        if (await this.#fs.exists(live)) {
          // Freshly imported bytes win; an older trashed copy is stale.
          await this.#fs.remove(trashed).catch(() => {});
        } else {
          await this.#moveAssetFile(trashed, live, 'restore');
        }
      }
    });
  }

  /**
   * Writes the modpack files a move to another version re-pins (B821's effects, ADR 0136 D9):
   * the new files on execute and redo, the old ones on undo; a file that cannot be written is a
   * warning. The code loads only when a command carries such an effect.
   */
  #replayModpackRepins(event: CommandEvent): void {
    // `MODPACK_REPIN_EFFECT` of `../modpacks/upgrade`, kept out of the first paint. A repin is
    // the host's only: its folder is outside the mod (ADR 0162 D4 as found).
    if (
      event.type === 'remote' ||
      !event.effects.some((effect) => effect.type === 'app.modpack-repin')
    )
      return;
    const modpacks = this.#platform.modpacks;
    const generation = this.#generation;
    this.#assetOps = this.#assetOps.then(async () => {
      if (generation !== this.#generation) return;
      const { replayModpackRepins } = await import('../modpacks/upgrade');
      const failures = await replayModpackRepins(event, async (root, modpack) => {
        if (modpacks === undefined) throw new Error('Modpacks cannot be written here.');
        await modpacks.write(root, modpack);
      });
      if (failures.length === 0) return;
      for (const message of failures) {
        this.#assetProblems.push({
          severity: 'warning',
          code: SessionProblemCodes.modpackRepinFailed,
          message,
        });
      }
      this.#publish();
    });
  }

  /**
   * Performs the asset write effects of a command (ADR 0045): on execute and redo the stored
   * new bytes go to the live file, in order; on undo, in reverse order, the stored previous
   * bytes go back, or the file is removed when there was none. Queued with the trash moves.
   * Someone else's change (`remote`, ADR 0162) writes forward: its bytes were staged by the
   * working together bridge and its writes have no undo step here.
   */
  #replayAssetWrites(event: CommandEvent): void {
    const writes = event.effects.filter(isAssetWrite);
    if (writes.length === 0) return;
    const generation = this.#generation;
    const undo = event.type === 'undo';
    const ordered = undo ? [...writes].reverse() : writes;
    this.#assetOps = this.#assetOps.then(async () => {
      if (generation !== this.#generation) return;
      for (const { data } of ordered) {
        const source = undo ? data.before : data.after;
        try {
          if (source === null) {
            await this.#fs.remove(data.file);
          } else {
            await this.#fs.writeFile(data.file, await this.#fs.readFile(source));
          }
        } catch (error) {
          this.#assetProblems.push({
            severity: 'warning',
            code: SessionProblemCodes.assetTrashFailed,
            file: data.file,
            message: `Could not ${undo ? 'restore' : 'write'} ${data.file}: ${messageOf(error)}`,
          });
          this.#publish();
        }
      }
      // Layers read while the bytes were moving are stale.
      this.#textureLayers.clear();
    });
  }

  async #moveAssetFile(from: string, to: string, what: string): Promise<void> {
    try {
      if (!(await this.#fs.exists(from))) return;
      const data = await this.#fs.readFile(from);
      await this.#fs.writeFile(to, data);
      await this.#fs.remove(from);
    } catch (error) {
      this.#assetProblems.push({
        severity: 'warning',
        code: SessionProblemCodes.assetTrashFailed,
        file: from,
        message: `Could not ${what} ${from}: ${messageOf(error)}`,
      });
      this.#publish();
    }
  }

  // Exported ids (ADR 0102 D4, D5) ----------------------------------------------------------

  /** The record of ids that already left MSM, or `null` when none is recorded yet. */
  get exportedIds(): ExportedIdsRecord | null {
    return this.#exportedIds;
  }

  /**
   * Records that the open project's ids reached the game through Play or Reload (ADR 0102 D4):
   * the mod jar's ids for the open project and its target. Never throws.
   */
  async recordPlayed(via: Extract<ExportedVia, 'play' | 'reload'>): Promise<void> {
    const stack = this.#stack;
    const target = this.#currentTarget();
    if (stack === null || target === undefined) return;
    if (via === 'play') this.#notifyHooks({ hook: 'playStarted' });
    await this.#recordExport(stack.state, target, 'jar', via);
  }

  /**
   * The warning for renaming `oldId` to `newId` (ADR 0102 D5): the exported ids the rename
   * changes, or `null` when the element or none of its ids were exported. Without `newId`, every
   * exported id the element owns.
   */
  renameExportedIdsWarning(
    oldId: ResourceLocation,
    newId?: ResourceLocation,
    kind?: string,
  ): ExportedIdsWarning | null {
    const stack = this.#stack;
    if (stack === null) return null;
    const element = findElement(stack.state, oldId, kind);
    if (element === undefined) return null;
    return renameWarning(
      this.#exportedIds,
      stack.state,
      element,
      newId,
      this.registry,
      this.#currentTarget(),
    );
  }

  /**
   * The warning for deleting the elements `ids` (ADR 0102 D5): the exported ids that go, or
   * `null` when none of them were exported.
   */
  deleteExportedIdsWarning(
    ids: readonly (ResourceLocation | ElementRef)[],
  ): ExportedIdsWarning | null {
    const stack = this.#stack;
    if (stack === null) return null;
    const elements = ids.flatMap((entry) => {
      const element =
        typeof entry === 'string'
          ? findElement(stack.state, entry)
          : findElement(stack.state, entry.id as ResourceLocation, entry.kind);
      return element === undefined ? [] : [element];
    });
    if (elements.length === 0) return null;
    return deleteWarning(
      this.#exportedIds,
      stack.state,
      elements,
      this.registry,
      this.#currentTarget(),
    );
  }

  /** Reads `.msm/exported-ids.json` into the cache (`null` when absent or unreadable). */
  async #readExportedIds(): Promise<void> {
    this.#exportedIds = await this.#loadExportedIds();
  }

  async #loadExportedIds(): Promise<ExportedIdsRecord | null> {
    try {
      if (!(await this.#fs.exists(EXPORTED_IDS_FILE))) return null;
      const bytes = await this.#fs.readFile(EXPORTED_IDS_FILE);
      return parseExportedIds(new TextDecoder().decode(bytes));
    } catch {
      return null;
    }
  }

  /**
   * Merges the ids an export of `project` carried into `.msm/exported-ids.json` (ADR 0102 D4)
   * and the cache. A failed write is logged and never fails the export.
   */
  async #recordExport(
    project: Project,
    target: Target,
    scope: ExportedIdsScope,
    via: ExportedVia,
  ): Promise<void> {
    if (this.#stack === null) return;
    try {
      const current = (await this.#loadExportedIds()) ?? this.#exportedIds;
      const ids = exportedIdsOf(project, this.registry, target, scope);
      const record = mergeExportedIds(current, ids, {
        date: this.#now?.() ?? new Date().toISOString(),
        target: target.id,
        via,
      });
      const text = serialiseExportedIds(record);
      await this.#fs.mkdirp(EXPORTED_IDS_FILE.slice(0, EXPORTED_IDS_FILE.lastIndexOf('/')));
      await this.#fs.writeFile(EXPORTED_IDS_FILE, new TextEncoder().encode(text));
      this.#exportedIds = record;
    } catch (error) {
      console.warn(`MSM: could not write ${EXPORTED_IDS_FILE}: ${messageOf(error)}`);
    }
  }

  /**
   * The project's Wishlist (ADR 0053), from `msm.wishlist.json`; empty when there is none or
   * no project is open.
   */
  async readWishlist(): Promise<WishlistEntry[]> {
    if (this.snapshot.project === null) return [];
    try {
      if (!(await this.#fs.exists(WISHLIST_FILE))) return [];
      return parseWishlist(new TextDecoder().decode(await this.#fs.readFile(WISHLIST_FILE)));
    } catch {
      return [];
    }
  }

  /**
   * Writes the project's Wishlist (ADR 0053) to `msm.wishlist.json`. Not part of the undo
   * history: the Wishlist is a note about MSM, not project content.
   *
   * @throws Error If no project is open.
   */
  async writeWishlist(entries: readonly WishlistEntry[]): Promise<void> {
    if (this.snapshot.project === null) throw new Error('No project is open.');
    await this.#fs.writeFile(WISHLIST_FILE, new TextEncoder().encode(serialiseWishlist(entries)));
  }

  /**
   * Writes the script typings to `.msm/msm-runtime.d.ts` when the scripting kind is registered
   * and the file differs (ADR 0032 D5). Never fails the open or create.
   */
  async #writeScriptTypings(): Promise<void> {
    if (this.registry.get(SCRIPT_KIND) === undefined) return;
    try {
      const wanted = new TextEncoder().encode(this.#scriptTypings);
      if (await this.#fs.exists(SCRIPT_TYPINGS_FILE)) {
        const current = await this.#fs.readFile(SCRIPT_TYPINGS_FILE);
        if (
          current.length === wanted.length &&
          current.every((byte, index) => byte === wanted[index])
        ) {
          return;
        }
      }
      await this.#fs.mkdirp(SCRIPT_TYPINGS_FILE.slice(0, SCRIPT_TYPINGS_FILE.lastIndexOf('/')));
      await this.#fs.writeFile(SCRIPT_TYPINGS_FILE, wanted);
    } catch (error) {
      console.warn(`MSM: could not write ${SCRIPT_TYPINGS_FILE}: ${messageOf(error)}`);
    }
  }

  async #emptyTrash(): Promise<void> {
    try {
      await this.#fs.remove(ASSET_TRASH_DIR);
      await this.#fs.remove(ASSET_UNDO_DIR);
    } catch {
      // Leftover trash is harmless: load never reads `.msm/`.
    }
  }

  // Internals ----------------------------------------------------------------------------

  async #confirmDiscard(): Promise<boolean> {
    await flushPendingEdits();
    // The last mod's points are made before main lets it go.
    await this.#history.run('settle');
    if (!this.#snapshot.dirty) return true;
    return this.#platform.dialogs.confirmDiscard(
      'The current project has unsaved changes. Discard them?',
    );
  }

  #requireStack(): CommandStack {
    if (this.#stack === null) throw new Error('No project is open.');
    return this.#stack;
  }

  /** Element files that failed to load (error problems with `file`) and are not owned. */
  #skippedFiles(): Set<string> {
    const owned = new Set(this.#manifest?.elementFiles ?? []);
    const skipped = new Set<string>();
    for (const problem of this.#loadProblems) {
      if (problem.severity === 'error' && problem.file !== undefined && !owned.has(problem.file)) {
        skipped.add(problem.file);
      }
    }
    return skipped;
  }

  /** Warnings for elements that a save would write over a file that failed to load. */
  #overwriteProblems(project: Project): Problem[] {
    const skipped = this.#skippedFiles();
    if (skipped.size === 0) return [];
    const out: Problem[] = [];
    for (const namespace of project.namespaces) {
      for (const element of namespace.elements) {
        const folder = this.registry.folderFor(element.kind);
        if (folder === undefined) continue;
        const file = elementFilePath(element, folder);
        if (!skipped.has(file)) continue;
        out.push({
          severity: 'warning',
          code: SessionProblemCodes.overwritesSkippedFile,
          elementId: element.id,
          file,
          message: `Saving will replace ${file}, which could not be loaded. Rename ${element.id} to keep that file.`,
        });
      }
    }
    return out;
  }

  #targetProblemsFor(project: Project): Problem[] {
    const wanted = project.targets[0];
    if (wanted === undefined || this.#targets.some((entry) => entry.target.id === wanted)) {
      return [];
    }
    const fallback = this.#defaultTarget?.id;
    return [
      {
        severity: 'warning',
        code: SessionProblemCodes.unknownTarget,
        message:
          fallback === undefined
            ? `Target "${wanted}" is not supported by this version of MSM.`
            : `Target "${wanted}" is not supported by this version of MSM; using ${fallback} instead.`,
      },
    ];
  }

  /**
   * Takes a loaded project as the session's. Synchronous: every caller awaits
   * `loadRulesCompiler()` first, so the Rules sections' synchronous expansion
   * (`subjectRules`) has the compiler from the first render on (ADR 0144 A10).
   */
  #adopt(
    root: string,
    project: Project,
    problems: readonly Problem[],
    manifest: SaveManifest,
  ): void {
    this.#reset();
    this.#stack = new CommandStack(project);
    this.#unsubscribeStack = this.#stack.subscribe((event) => this.#onCommand(event));
    this.#root = root;
    this.#manifest = manifest;
    this.#loadProblems = problems;
    this.#targetProblems = this.#targetProblemsFor(project);
    this.#lastState = project;
    for (const key of elementsByKey(project).keys()) this.#pending.add(key);
    for (const entry of this.#validators) this.#pendingValidators.add(entry.validator.id);
    this.#texturesChanged();
    this.#publish();
    // Full pass on open, without the debounce.
    if (this.#pending.size > 0 || this.#pendingValidators.size > 0) this.#scheduleValidation(0);
  }

  #reset(): void {
    this.#together?.close();
    this.#together = null;
    this.#generation += 1;
    if (this.#timer !== null) clearTimeout(this.#timer);
    this.#timer = null;
    this.#unsubscribeStack?.();
    this.#unsubscribeStack = null;
    this.#stack = null;
    this.#root = null;
    this.#manifest = undefined;
    this.#loadProblems = [];
    this.#targetProblems = [];
    this.#schemaLoadProblems = [];
    this.#schemaProblems = new Map();
    this.#pending.clear();
    this.#validatorProblems = new Map();
    this.#pendingValidators = new Set();
    this.#lastState = null;
    this.#assetProblems = [];
    this.#textureProblems = [];
    this.#minecraft = null;
    this.#perfProblems = [];
    this.#textureLayers.clear();
    this.#texturesPending = false;
    this.#renameProblems = [];
    this.#exportedIds = null;
    this.#referenceCache = null;
    this.#scriptingProblem = null;
    this.#expansionCache = null;
    this.#lastExpansion = null;
    this.#expansionProblems = [];
    this.#patchedSignatures = new Map();
    this.#ruleScripts = new Map();
  }

  #close(): void {
    this.#reset();
    this.#publish();
  }

  #publish(): void {
    const stack = this.#stack;
    if (stack === null) {
      this.#snapshot = EMPTY;
    } else {
      const project = stack.state;
      const schemaProblems: Problem[] = [];
      for (const key of elementsByKey(project).keys()) {
        schemaProblems.push(...(this.#schemaProblems.get(key) ?? []));
      }
      const validatorProblems = this.#validators.flatMap(
        (entry) => this.#validatorProblems.get(entry.validator.id) ?? [],
      );
      this.#snapshot = {
        root: this.#root,
        project,
        dirty: stack.isDirty,
        canUndo: stack.canUndo,
        canRedo: stack.canRedo,
        undoLabel: stack.undoLabel(),
        redoLabel: stack.redoLabel(),
        problems: [
          ...this.#loadProblems,
          ...this.#targetProblems,
          ...this.#schemaLoadProblems,
          ...this.#assetProblems,
          ...(this.#scriptingProblem === null ? [] : [this.#scriptingProblem]),
          ...this.#renameProblems,
          ...this.#overwriteProblems(project),
          ...this.#unavailablePluginProblems(project),
          ...schemaProblems,
          ...this.#expansionProblems,
          ...validatorProblems,
          ...this.#textureProblems,
          ...particleTextureProblems(project, this.#currentTarget()),
          ...signGuiPictureProblems(project, this.#currentTarget()),
          ...hudPictureProblems(project, this.#currentTarget()),
          ...(this.#minecraft?.problems ?? []),
          ...this.#perfProblems,
        ],
        ...(this.#minecraft?.view && { minecraftChanges: this.#minecraft.view }),
      };
    }
    for (const listener of [...this.#listeners]) listener(this.#snapshot);
  }
}

/** What a vanilla pack carries into the exported-ids record (ADR 0102 D4). */
function packScope(pack: PackKind): ExportedIdsScope {
  return pack === 'data' ? 'data-pack' : 'resource-pack';
}

/** `ids` with `extra` merged in, per registry: sorted, without duplicates. */
export function withExtraIds(
  ids: Readonly<Record<string, readonly string[]>>,
  extra: Readonly<Record<string, readonly string[]>>,
): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const registry of new Set([...Object.keys(ids), ...Object.keys(extra)])) {
    out[registry] = [...new Set([...(ids[registry] ?? []), ...(extra[registry] ?? [])])].sort();
  }
  return out;
}

/** Kind id of potions (ADR 0063 D1), matched by string. */
const POTION_KIND = 'msm:potion';
/** Kind id of particle types (ADR 0080 D1), matched by string. */
const PARTICLE_ELEMENT_KIND = 'msm:particle';

/**
 * `problems` without those of elements `project` has and `lowered` (the project an export
 * lowers) has not: an element left out of an export cannot block it.
 */
function droppedElementProblems(
  problems: readonly Problem[],
  project: Project,
  lowered: Project,
): Problem[] {
  if (lowered === project) return [...problems];
  const kept = new Set(projectElements(lowered).map((element) => element.id));
  const all = new Set(projectElements(project).map((element) => element.id));
  return problems.filter(
    (problem) =>
      problem.elementId === undefined || kept.has(problem.elementId) || !all.has(problem.elementId),
  );
}

/**
 * `project` without its `msm:potion` elements (the same object when it has none): what the
 * vanilla pack exports lower (ADR 0063 D6). A data pack cannot register a potion, and a
 * brewing recipe naming an unknown potion makes the game reject the whole data pack (finding
 * P8 on both targets), so the potions' recipes and name keys go only into the mod jar.
 *
 * @param project - The project.
 */
export function withoutPotions(project: Project): Project {
  if (!project.namespaces.some((ns) => ns.elements.some((e) => e.kind === POTION_KIND))) {
    return project;
  }
  return {
    ...project,
    namespaces: project.namespaces.map((namespace) => ({
      ...namespace,
      elements: namespace.elements.filter((element) => element.kind !== POTION_KIND),
    })),
  };
}

/**
 * `report` with the `blocks-items.potion-needs-jar` warning (ADR 0063 D6) added once when
 * `project` has `msm:potion` elements: a vanilla data pack cannot register a potion, so its
 * brewing recipes do nothing. The exporter package cannot import the plugin, so the session
 * adds it to the vanilla data pack export (zip, world install and both packs); the Fabric mod
 * jar does not get it.
 *
 * @param report - The data pack export report.
 * @param project - The exported project.
 */
export function withPotionNeedsJar(report: ExportReport, project: Project): ExportReport {
  const potion = project.namespaces
    .flatMap((namespace) => namespace.elements)
    .find((element) => element.kind === POTION_KIND);
  if (potion === undefined) return report;
  return { ...report, problems: [...report.problems, potionNeedsJarProblem(potion.id)] };
}

/**
 * `report` with the `rules.needs-jar` note (ADR 0082 D10, R8) added once when `project` has
 * rules: vanilla packs carry no rules, which need the Fabric mod jar.
 *
 * @param report - A vanilla pack export report.
 * @param project - The exported project.
 */
export function withRulesNeedJar(
  report: ExportReport,
  project: Project,
  expanded?: Project,
): ExportReport {
  const note = rulesNeedJarProblem(project, expanded);
  return note === undefined ? report : { ...report, problems: [...report.problems, note] };
}

/** The code of the info about key binds and HUD elements in a vanilla pack (ADR 0088 D10). */
export const CONTROLS_NEEDS_JAR_CODE = 'controls.needs-jar';

/** The code of the info about vehicles in a vanilla pack (ADR 0090 D14). */
export const VEHICLES_NEEDS_JAR_CODE = 'vehicles.needs-jar';

/**
 * `report` with the `controls.needs-jar` info (ADR 0088 D10) added once when `project` has key
 * binds or HUD elements: vanilla packs carry none, as they need the Fabric mod jar.
 *
 * @param report - A vanilla pack export report.
 * @param project - The exported project.
 */
export function withControlsNeedJar(report: ExportReport, project: Project): ExportReport {
  const first = project.namespaces
    .flatMap((namespace) => namespace.elements)
    .find((element) => element.kind === 'msm:key_bind' || element.kind === 'msm:hud');
  if (first === undefined) return report;
  const problem: Problem = {
    severity: 'info',
    code: CONTROLS_NEEDS_JAR_CODE,
    elementId: first.id,
    message:
      'Key binds and HUD elements are not in vanilla packs: they need the Fabric mod jar. Export the Fabric mod jar to use them.',
  };
  return { ...report, problems: [...report.problems, problem] };
}

/**
 * `report` with the `export.needs-jar` infos (ADR 0096 D2; B457a) of `needsJarNotes`: one per
 * command and creative tab of `project`, which vanilla packs cannot carry.
 *
 * @param report - A vanilla pack export report.
 * @param project - The exported project.
 */
export function withCommandsNeedJar(report: ExportReport, project: Project): ExportReport {
  const notes = needsJarNotes(projectElements(project));
  return notes.length === 0 ? report : { ...report, problems: [...report.problems, ...notes] };
}

/**
 * `report` with the `vehicles.needs-jar` info (ADR 0090 D14) added once when `project` has
 * vehicles: vanilla packs carry none, and data files naming a vehicle's item are left out.
 *
 * @param report - A vanilla pack export report.
 * @param project - The exported project.
 */
export function withVehicleNeedsJar(report: ExportReport, project: Project): ExportReport {
  const first = project.namespaces
    .flatMap((namespace) => namespace.elements)
    .find((element) => element.kind === 'msm:vehicle');
  if (first === undefined) return report;
  const problem: Problem = {
    severity: 'info',
    code: VEHICLES_NEEDS_JAR_CODE,
    elementId: first.id,
    message:
      'Vehicles are not in vanilla packs: they need the Fabric mod jar. Export the Fabric mod jar to use them.',
  };
  return { ...report, problems: [...report.problems, problem] };
}

/** The code of the app-reported missing particle picture warning (ADR 0081 D1). */
export const PARTICLE_TEXTURE_MISSING_CODE = 'blocks-items.particle-texture-missing';

/**
 * One warning per frame of an `msm:particle` element (ADR 0080 D2) whose project sprite has no
 * picture in the project (`assets/<ns>/textures/particle/<name>.png`, folders from the target
 * through `particleSpritePath`): the game draws nothing for that frame. Vanilla sprites
 * (`minecraft:` or no namespace) are not checked; without a target nothing is reported.
 *
 * @param project - The project.
 * @param target - The project's target, or `undefined`.
 */
export function particleTextureProblems(
  project: Project,
  target: Pick<TargetFacts, 'particles' | 'folders'> | undefined,
): Problem[] {
  if (target === undefined) return [];
  const problems: Problem[] = [];
  for (const namespace of project.namespaces) {
    for (const element of namespace.elements) {
      const data = element.data;
      if (element.kind !== PARTICLE_ELEMENT_KIND) continue;
      const textures =
        typeof data === 'object' &&
        data !== null &&
        !Array.isArray(data) &&
        Array.isArray(data.textures)
          ? data.textures
          : [];
      textures.forEach((sprite, index) => {
        if (
          typeof sprite !== 'string' ||
          !sprite.includes(':') ||
          sprite.startsWith('minecraft:')
        ) {
          return;
        }
        const assetPath = particleSpritePath(target, sprite);
        if (assetPath === undefined) return;
        const [, owner, ...rest] = assetPath.split('/');
        const path = rest.join('/');
        const found = project.namespaces.some(
          (entry) => entry.name === owner && entry.assets.some((asset) => asset.path === path),
        );
        if (found) return;
        problems.push({
          severity: 'warning',
          code: PARTICLE_TEXTURE_MISSING_CODE,
          elementId: element.id,
          path: `/textures/${index}`,
          message: `Frame ${index + 1} names the picture "${sprite}", but the project has no ${assetPath}. Paint it with "New picture", split a strip into frames, or pick another picture; until then the game draws nothing for this frame.`,
        });
      });
    }
  }
  return problems;
}
