/**
 * Contribution points: everything a plugin can add to MSM.
 *
 * Built-in plugins use exactly these interfaces; there are no private hooks.
 *
 * @packageDocumentation
 */

import type { CommandContext, CommandPlacement, CommandResult } from './app/commands';
import type { AppContributions } from './app/points';
import type { MaybePromise } from './async';
import type {
  BedrockLowerContext,
  BedrockLowering,
  BedrockSupport,
  ProjectEdition,
} from './bedrock';
import type { Json } from './json';
import type { ElementTemplate, ExampleProject, ProjectStarter } from './library';
import type { Asset, Element } from './model';
import type { OutputFile, OutputLayer, OutputSink } from './output';
import type { Problem, ProblemReporter } from './problems';
import type { PluginSearchData, validateSearchContributions } from './search';
import type { NeoForgeFacts, Target, TargetFacts } from './target';

/**
 * A kind of element, such as `minecraft:recipe` or `msm:block`.
 *
 * Everything lowers to files: a kind's {@link ElementKind.lower} turns one element into the
 * output files that represent it for a given target.
 *
 * @typeParam D - The shape of the data of elements of this kind.
 *
 * @stable
 */
export interface ElementKind<D extends Json = Json> {
  /** Kind id, a resource location such as `minecraft:recipe`. Unique across all plugins. */
  id: string;
  /** mcdoc type path, e.g. "::java::data::recipe::Recipe" */
  schema: string;
  /** kind-folder under content/<ns>/ */
  folder: string;
  /**
   * The registry the ids of elements of this kind belong to, without a `minecraft:` prefix,
   * for example `structure` or `worldgen/template_pool`: the name schema `#[id]` attributes
   * use, so that references to project elements resolve. Defaults to the kind id without
   * `minecraft:`; set it only when the two differ. Since 0.5.0.
   */
  registry?: string;
  /**
   * The id spaces this kind's elements hold (ADR 0156 D1 and D2): two elements clash when they
   * have the same id and their kinds' spaces meet, and a project holds any number of elements
   * with one id as long as no two of them clash. A space is a registry name as
   * {@link ElementKind.registry} writes it (`item`, `tag/block`, `worldgen/placed_feature`,
   * `block_definition`); the space `*` is the whole project and meets every space. Omitted means
   * `['*']`: the kind's ids are unique across the whole project, as before 1.51.0. Two elements
   * of the same kind always clash. A kind that writes one file at a folder named by the id holds
   * its registry (`['recipe']`), so a recipe may share its id with an item model or a loot table,
   * as in Minecraft. Declare only spaces whose files never meet another kind's at the same path:
   * two elements whose spaces do not meet must never lower to one output file. Since 1.51.0.
   *
   * @example
   * ```ts
   * idSpaces: ['tag/item'],
   * ```
   *
   * @experimental
   */
  idSpaces?: readonly string[];
  /**
   * Data for a newly created element of this kind. The host deep-copies it for every new
   * element. When omitted, new elements start with an empty object.
   */
  defaultData?: D;
  /**
   * Data for a newly created element of this kind on a given target, for kinds whose valid
   * starting data differs between targets (a field one target requires and another's schema
   * no longer has). When present, the host calls it instead of reading
   * {@link ElementKind.defaultData} for new elements, for the `kindDefault` it passes to
   * templates and for starters; it deep-copies the result like `defaultData`. Derive the
   * shape from the target's facts, never from a version literal. Must be pure and
   * deterministic in the target. May return a Promise (a sandboxed plugin's functions resolve
   * through a worker); hosts await the result. Since 1.0.0 (ADR 0036 D8).
   *
   * @example
   * ```ts
   * defaultDataFor: (target) =>
   *   target.worldgen.biomeAttributes ? { attributes: {} } : { effects: {} },
   * ```
   *
   * @param target - The facts of the target the new element is for.
   * @returns The new element's data, or a Promise of it.
   */
  defaultDataFor?: (target: TargetFacts) => MaybePromise<Json>;
  /**
   * RFC 6901 pointers into `data` that the schema-driven form hides because lowering owns
   * them, for example `/pack/pack_format` when lowering writes the pack format from the
   * target. The fields are still validated and still visible in the raw JSON editor.
   */
  hiddenPaths?: string[];
  /**
   * A hint telling the host which preview to show for elements of this kind, for example
   * `model`, `block_definition` or `item_definition`. The host ignores values it does not
   * recognise; omit it for kinds without a preview.
   */
  previewKind?: string;
  /**
   * Turns one element into output files for a target.
   *
   * Must be pure and deterministic: the same element and target always produce the same files
   * in the same order. May return a Promise (a sandboxed plugin's functions resolve through a
   * worker); hosts await the result. Built-in kinds return the files directly. A Promise
   * return since 1.0.0.
   *
   * @example
   * ```ts
   * lower: (element, target) => [
   *   {
   *     path: `data/${element.id.split(':')[0]}/${target.folders.data.recipe}/ruby.json`,
   *     contents: element.data,
   *     layer: 'datapack',
   *   },
   * ],
   * ```
   *
   * @param element - The element to lower.
   * @param target - The facts of the target being exported for ({@link TargetFacts} since
   *   1.0.0; a host passes its full {@link Target}).
   * @returns The files that represent the element, or a Promise of them.
   */
  lower(element: Element<D>, target: TargetFacts): MaybePromise<OutputFile[]>;
  /**
   * Turns one element into its part of a Bedrock add-on (ADR 0155 D4): its own files, its lines
   * in the add-on's shared files, and what of it is left out, each with its reason. Optional: a
   * kind without it is left out of the add-on with {@link ElementKind.bedrockLeftOut}.
   *
   * Pure and deterministic like {@link ElementKind.lower}. Where a file names a vanilla block,
   * item, biome, tag, picture, sound or function lines, the lowering writes a
   * {@link BedrockRef} and the host resolves it; Bedrock's names and format versions come from
   * `context.facts`, never from a literal. A built-in plugin loads its Bedrock code on first use
   * through a dynamic `import()`, so none of it reaches the host's start-up bundle. Since 1.52.0.
   *
   * @example
   * ```ts
   * lowerBedrock: (element, context) =>
   *   import('./bedrock/index').then((m) => m.lower(element, context)),
   * ```
   *
   * @param element - The element to lower.
   * @param context - The add-on facts, the target's facts and the element's Bedrock identifier.
   * @returns The element's part of the add-on, or a Promise of it.
   * @experimental
   */
  lowerBedrock?(element: Element<D>, context: BedrockLowerContext): MaybePromise<BedrockLowering>;
  /**
   * One plain sentence saying why elements of this kind are left out of a Bedrock add-on, for a
   * kind without {@link ElementKind.lowerBedrock} (ADR 0155 D6). British English, no ids. When
   * both are absent the host says a default sentence. Since 1.52.0.
   *
   * @example
   * ```ts
   * bedrockLeftOut: 'Bedrock has no advancements in an add-on.',
   * ```
   *
   * @experimental
   */
  bedrockLeftOut?: string;
  /**
   * How much of this kind's elements a Bedrock add-on takes (ADR 0160 D6): `full`, `partial` or
   * `none`, the kind's static answer for the Add dialog and the Creator, so nothing has to be
   * lowered to sort a list. When absent the host reads `partial` for a kind with
   * {@link ElementKind.lowerBedrock} and `none` for one without (`bedrockSupportOf`). Since
   * 1.56.0.
   *
   * @example
   * ```ts
   * bedrockSupport: 'full',
   * ```
   *
   * @experimental
   */
  bedrockSupport?: BedrockSupport;
  /**
   * What a NeoForge jar leaves out of elements of this kind (ADR 0159 D5): one plain sentence when
   * the whole kind is left out on every NeoForge version, or a function of the element and the
   * target's facts giving the sentence for that element on that target, or `undefined` when
   * nothing of it is left out there, so a part one NeoForge version lacks is said on that version
   * only. British English, no ids. Absent means nothing is left out, which is every kind's case
   * today: lowering writes the same files for Fabric and NeoForge. Since 1.55.0.
   *
   * @example
   * ```ts
   * neoforgeLeftOut: (element, facts) =>
   *   facts.neoforge === 'beta' && element.data.glows === true
   *     ? "NeoForge's test build for this version cannot make it glow yet."
   *     : undefined,
   * ```
   *
   * @experimental
   */
  neoforgeLeftOut?: string | ((element: Element<D>, facts: TargetFacts) => string | undefined);
  /**
   * A note a NeoForge jar gives on elements of this kind that it still carries whole (ADR 0159
   * F13, answered in ADR 0163): one plain sentence for every element of the kind on every NeoForge
   * version, or a function of the element, the target's facts and the target's NeoForge facts
   * (`Target.loadNeoForgeFacts`) giving the sentence for that element on that target, or
   * `undefined` when there is nothing to say. Unlike {@link ElementKind.neoforgeLeftOut} nothing
   * is left out and the jar's files do not change: the export shows the sentence as a note. British
   * English, no ids. Absent means no note. Since 1.57.0.
   *
   * @example
   * ```ts
   * neoforgeNote: (element, _facts, neoforge) =>
   *   neoforge.vanillaFluidLooks === true && element.data.glows === true
   *     ? 'On NeoForge for this version it does not glow in the game; it still works as you made it.'
   *     : undefined,
   * ```
   *
   * @experimental
   */
  neoforgeNote?:
    | string
    | ((element: Element<D>, facts: TargetFacts, neoforge: NeoForgeFacts) => string | undefined);
}

/**
 * A custom editor for one element kind. Kinds without one use the schema-driven form.
 *
 * @stable
 */
export interface EditorContribution {
  /** The {@link ElementKind.id} this editor edits. */
  kindId: string;
  /** React component; typed in Phase 1 */
  component: unknown;
}

/**
 * Everything an {@link Exporter} receives for one export run.
 *
 * @stable
 */
export interface ExporterInput {
  /** The project's name, used for archive and folder names. */
  projectName: string;
  /**
   * The target being exported for: the full {@link Target}, hooks included (an exporter may
   * call {@link Target.loadJavaProject} or {@link Target.javaProject}). A sandboxed
   * third-party exporter receives the target's facts only, since functions cannot cross the
   * sandbox.
   */
  target: Target;
  /** The merged, validated output files of every element. */
  files: OutputFile[];
  /** Where to write the packaged result. */
  sink: OutputSink;
  /** Where to report problems found while packaging. */
  problems: ProblemReporter;
  /** Facts about the exporting host, written into export metadata such as `msm.export.json`. */
  meta: {
    /** The version of MSM performing the export. */
    msmVersion: string;
    /** Ids of the plugins the project requires. */
    plugins: string[];
  };
  /**
   * The value of every option the exporter declares in {@link Exporter.options}, keyed by
   * {@link ExporterOption.id}. The host fills in each option's default when the user chose
   * no value, so every declared id is present. Empty when the exporter declares no options.
   * Since 0.6.0.
   */
  options: Record<string, Json>;
}

/**
 * One user-facing option of an {@link Exporter}, rendered by the host's export dialog.
 * Only boolean options exist in 0.6.0. Since 0.6.0.
 *
 * @stable
 */
export interface ExporterOption {
  /** Option id, unique within the exporter; the key in {@link ExporterInput.options}. */
  id: string;
  /** Label shown in the export dialog, in British English. */
  label: string;
  /** Optional longer explanation shown with the option, in British English. */
  description?: string;
  /** The option's value type. */
  type: 'boolean';
  /** The value used when the user chose none. */
  default: boolean;
}

/**
 * Packages output files into a deliverable, such as pack zips or a mod jar.
 *
 * @stable
 */
export interface Exporter {
  /** Exporter id, for example `vanilla-packs`. Unique across all plugins. */
  id: string;
  /** Name shown in the export dialog, in British English. */
  displayName: string;
  /** The output layers this exporter packages. */
  layers: OutputLayer[];
  /**
   * Options the user can set in the export dialog; their values arrive in
   * {@link ExporterInput.options}. Since 0.6.0.
   */
  options?: ExporterOption[];
  /**
   * Packages the files. Output must be deterministic: stable ordering and fixed timestamps.
   *
   * @param input - The files, target and destination for this run.
   */
  run(input: ExporterInput): Promise<void>;
}

/**
 * A file the user chose to import.
 *
 * @stable
 */
export interface ImportedFile {
  /** The file's base name including its extension, for example `ruby_golem.bbmodel`. */
  name: string;
  /** The file's raw bytes. */
  bytes: Uint8Array;
}

/**
 * What an {@link Importer} produced from one file.
 *
 * @stable
 */
export interface ImportResult {
  /** New elements to add to the project. */
  elements: Element[];
  /** New assets to add to the project, with their bytes. */
  assets: { asset: Asset; bytes: Uint8Array }[];
  /** Anything the importer could not convert faithfully. */
  problems: Problem[];
}

/**
 * Converts an external file type into elements and assets.
 *
 * @stable
 */
export interface Importer {
  /** Importer id, for example `blockbench`. Unique across all plugins. */
  id: string;
  /** Name shown in the import dialog, in British English. */
  displayName: string;
  /** File extensions this importer accepts, lower-case without the dot, for example `bbmodel`. */
  extensions: string[];
  /**
   * Converts one file. The importer does not modify the project; the host adds the result.
   *
   * @param file - The file to import.
   * @param namespace - The namespace the new elements and assets belong to.
   * @returns The elements, assets and problems produced.
   */
  import(file: ImportedFile, namespace: string): Promise<ImportResult>;
}

/**
 * A command: an entry in the command palette and, since 1.31.0, wherever
 * {@link Command.placement} puts it (ADR 0137 D2 `commands`). Its default keys are given by the
 * `shortcuts` point ({@link ShortcutContribution}). The host shows the plugin's name beside it,
 * finds it in search by its title and {@link Command.words}, and allows at most 50 a plugin.
 *
 * @example
 * ```ts
 * const command: Command = {
 *   id: 'sample.greetings.add',
 *   title: 'Add a greeting',
 *   placement: ['palette', 'toolbar-more'],
 *   run: () => ({
 *     changeset: {
 *       title: 'Add a greeting',
 *       changes: [{ op: 'add', id: 'sample:hello', kind: 'sample:greeting', data: { message: 'Hello' } }],
 *     },
 *   }),
 * };
 * ```
 *
 * @stable
 */
export interface Command {
  /** Command id, for example `msm.blocks-items.new-block`. Unique across all plugins. */
  id: string;
  /** Title shown in the palette, in British English. */
  title: string;
  /**
   * One plain sentence about what it does, shown with it in the palette. Since 1.31.0.
   *
   * @experimental
   */
  description?: string;
  /**
   * More words search finds it by, besides its title. Since 1.31.0.
   *
   * @experimental
   */
  words?: readonly string[];
  /**
   * Where it appears besides the palette; the palette only when absent. Since 1.31.0.
   *
   * @experimental
   */
  placement?: readonly CommandPlacement[];
  /**
   * For `element-menu`: the kinds whose elements' menus show it. Since 1.31.0.
   *
   * @experimental
   */
  kinds?: readonly string[];
  /**
   * Runs the command, on a user action. A third-party command has 10 s, with "Working… Stop"
   * shown after 1 s, and may return a changeset or a dialog to open ({@link CommandResult}).
   *
   * The context parameter and the result are since 1.31.0 (experimental): hosts pass the
   * context to every plugin command from then on. It is optional in the type so that commands
   * written for earlier versions, which take no argument and return nothing, keep fitting.
   *
   * @param context - What the command may reach ({@link CommandContext}).
   * @returns Nothing, or a {@link CommandResult}, or a Promise of either.
   */
  // biome-ignore lint/suspicious/noConfusingVoidType: commands written before 1.31.0 return void, which `undefined` would refuse.
  run(context?: CommandContext): MaybePromise<void | CommandResult>;
}

/**
 * The registry ids a {@link ProjectValidator} may look up: vanilla ids of the target plus the
 * project's own ids, as the host's registry index sees them.
 *
 * @stable
 */
export interface ValidationRegistry {
  /**
   * True when `id` is known in `registry`.
   *
   * @param registry - Registry name without a `minecraft:` prefix, e.g. `worldgen/biome`.
   * @param id - A namespaced id such as `minecraft:plains`.
   */
  has(registry: string, id: string): boolean;
  /**
   * Every known id of `registry`, namespaced and sorted; empty for an unknown registry.
   *
   * @param registry - Registry name without a `minecraft:` prefix.
   */
  ids(registry: string): readonly string[];
}

/**
 * Everything a {@link ProjectValidator} receives. Carries no Node or DOM types.
 *
 * @stable
 */
export interface ValidationInput {
  /**
   * Every element of the project (all kinds), in a stable order: by id, then by kind. Since
   * 1.51.0 two elements may share an id when their kinds' {@link ElementKind.idSpaces} do not
   * meet (a block state and an item definition, a block tag and an item tag), so find an element
   * by its id and its kind, or by the registry of a typed reference.
   */
  elements: readonly Element[];
  /** The facts of the target being validated for ({@link TargetFacts} since 1.0.0). */
  target: TargetFacts;
  /** Vanilla plus project ids, as the host's registry index sees them. */
  registry: ValidationRegistry;
  /**
   * Which Minecraft the project is made for (ADR 0160 D1), so a validator can hold a Bedrock or
   * Both project to Bedrock's rules; absent from a host before 1.56.0, read as `java`. Since
   * 1.56.0.
   *
   * @experimental
   */
  edition?: ProjectEdition;
}

/**
 * Cross-element checks a plugin runs over the whole project, such as the order of features in
 * biomes. The host runs validators after schema checks and merges their problems into the
 * project's problems, so an error blocks export like any other. Since 0.5.0.
 *
 * @example
 * ```ts
 * const validator: ProjectValidator = {
 *   id: 'msm.example.non-empty',
 *   kinds: ['minecraft:recipe'],
 *   validate: ({ elements }) =>
 *     elements.length === 0
 *       ? [{ severity: 'info', code: 'example.empty', message: 'The project has no elements.' }]
 *       : [],
 * };
 * ```
 *
 * @stable
 */
export interface ProjectValidator {
  /** Unique id, for example `msm.worldgen.feature-order`. */
  id: string;
  /**
   * Kind ids whose elements this validator reads; the host re-runs it when an element of any
   * of them changes.
   */
  kinds: readonly string[];
  /**
   * Checks the project. Must be pure and deterministic. Problems carry `elementId` and an
   * RFC 6901 `path` where possible; codes are `<area>.<check>`. May return a Promise (a
   * Promise return since 1.0.0); hosts await the result.
   *
   * @param input - The project's elements, the target and the registry ids.
   * @returns The problems found (empty when there are none), or a Promise of them.
   */
  validate(input: ValidationInput): MaybePromise<Problem[]>;
}

/**
 * Where an {@link ElementPatch} comes from: the element and the place in its data that caused it,
 * so the host can report a problem found in patched data on the element the user edits. Since
 * 1.15.0 (ADR 0082 D9).
 *
 * @stable
 */
export interface ElementPatchOrigin {
  /** The id of the element that caused the patch, for example a rule book's id. */
  elementId: string;
  /**
   * The kind of the element that caused the patch. Needed only when another element shares its
   * id ({@link ElementKind.idSpaces}); the host then reports a problem on the patched place on
   * this element of that kind. Since 1.51.0 (ADR 0156 D6).
   *
   * @experimental
   */
  elementKind?: string;
  /**
   * An RFC 6901 pointer into that element's `data`, for example `/rules/0`; `''` for the
   * element as a whole.
   */
  pointer: string;
}

/**
 * One change a {@link ProjectExpander} makes to a copy of an element before it is lowered,
 * validated, exported or ejected. Never applied to the saved project. Since 1.15.0
 * (ADR 0082 D9).
 *
 * @example
 * ```ts
 * const patch: ElementPatch = {
 *   elementId: 'example:ruby_block',
 *   path: ['events', 'example:ruby_block_rules_on_use'],
 *   value: { actions: [{ type: 'play_sound', sound: 'minecraft:block.note_block.bell' }] },
 *   origin: { elementId: 'example:rules', pointer: '/rules/0' },
 * };
 * ```
 *
 * @stable
 */
export interface ElementPatch {
  /** The id of the element whose copy is changed. */
  elementId: string;
  /**
   * The kind of the element whose copy is changed. Required when another element shares its id
   * ({@link ElementKind.idSpaces}): a patch on a shared id without a kind is the host's error
   * `core.expansion-invalid-patch` and is not applied. When set, the patch applies only to the
   * element of this id and kind. Since 1.51.0 (ADR 0156 D6).
   *
   * @experimental
   */
  elementKind?: string;
  /**
   * The place in the element's `data` to set, as path segments: strings for object keys,
   * numbers for array indexes. Missing parent objects are created. An empty path replaces the
   * whole of `data`. Two patches on the same path are an error the host reports.
   */
  path: readonly (string | number)[];
  /** The value written at {@link ElementPatch.path}. */
  value: Json;
  /** The element and place that caused the patch. */
  origin: ElementPatchOrigin;
}

/**
 * Everything a {@link ProjectExpander} receives. Carries no Node or DOM types. Since 1.15.0
 * (ADR 0082 D9).
 *
 * @stable
 */
export interface ExpansionInput {
  /**
   * Every element of the project (all kinds, not only the expander's own), in a stable order
   * (by id, then by kind), as saved: no other expander's patches are applied. Read only. Since
   * 1.51.0 two elements may share an id when their kinds' {@link ElementKind.idSpaces} do not
   * meet; a patch on such an id names its {@link ElementPatch.elementKind}.
   */
  elements: readonly Element[];
  /** The facts of the target being lowered for. */
  target: TargetFacts;
}

/**
 * What a {@link ProjectExpander} returns. Since 1.15.0 (ADR 0082 D9).
 *
 * @stable
 */
export interface ExpansionResult {
  /** The changes to apply to copies of elements, in order. */
  patches: ElementPatch[];
  /** Problems found while expanding, merged into the project's problems. */
  problems: Problem[];
}

/**
 * Changes other elements' data, on copies, before the project is lowered, validated, exported
 * or ejected: for example a rule book adding events to the blocks it names. The host runs every
 * expander over the saved elements, applies the patches in plugin order and lowers the patched
 * copies; the saved project never changes, so the patches are invisible in project files.
 * Since 1.15.0 (ADR 0082 D9).
 *
 * @example
 * ```ts
 * const expander: ProjectExpander = {
 *   id: 'msm.example.greetings',
 *   kinds: ['example:greeting'],
 *   expand: ({ elements }) => ({ patches: [], problems: [] }),
 * };
 * ```
 *
 * @stable
 */
export interface ProjectExpander {
  /** Unique id, for example `msm.rules.expand`. */
  id: string;
  /**
   * Kind ids whose elements drive this expander; the host re-runs it when an element of any of
   * them changes, and reports a thrown error on those elements.
   */
  kinds: readonly string[];
  /**
   * Works out the patches. Must be pure and deterministic: the same input always gives the same
   * patches in the same order. May return a Promise (a sandboxed plugin's functions resolve
   * through a worker); hosts await the result.
   *
   * @param input - The project's elements and the target.
   * @returns The patches and problems, or a Promise of them.
   */
  expand(input: ExpansionInput): MaybePromise<ExpansionResult>;
}

/**
 * Everything one plugin contributes. Every field is optional; omit the ones a plugin does not
 * use. Since 1.31.0 it also carries the app points of {@link AppContributions} (experimental),
 * which change the app itself (ADR 0137).
 *
 * @stable
 */
export interface PluginContributions extends AppContributions {
  /** Element kinds; see {@link ElementKind}. */
  elementKinds?: ElementKind[];
  /** Custom editors; see {@link EditorContribution}. */
  editors?: EditorContribution[];
  /** Exporters; see {@link Exporter}. */
  exporters?: Exporter[];
  /** Targets; see {@link Target}. */
  targets?: Target[];
  /** Importers; see {@link Importer}. */
  importers?: Importer[];
  /**
   * Commands; see {@link Command}. A third-party plugin may use them from 1.31.0 (manifest
   * version 2, an experimental point).
   */
  commands?: Command[];
  /** paths to extra mcdoc files, relative to the plugin package */
  schemas?: string[];
  /**
   * "New element" picker entries; see {@link ElementTemplate}. Each template's `kind` must be
   * one of this plugin's own {@link PluginContributions.elementKinds}. Since 0.4.0.
   */
  elementTemplates?: ElementTemplate[];
  /** "New project" starters; see {@link ProjectStarter}. Since 0.4.0. */
  projectStarters?: ProjectStarter[];
  /** Examples gallery entries; see {@link ExampleProject}. Since 0.4.0. */
  examples?: ExampleProject[];
  /** Cross-element project checks; see {@link ProjectValidator}. Since 0.5.0. */
  validators?: ProjectValidator[];
  /**
   * Changes to copies of elements made before lowering; see {@link ProjectExpander}. Since
   * 1.15.0.
   */
  projectExpanders?: ProjectExpander[];
  /**
   * The plugin's search data: its words, behaviours, extra doors and question hints; see
   * {@link PluginSearchData}. Called once by the host when it builds its search index, not at
   * start, so a built-in plugin can keep the data in its own lazily loaded module. The result is
   * data only: the host copies it through {@link validateSearchContributions}, which drops
   * anything that is not plain data, past the limits or about another plugin's things. A
   * third-party plugin's call resolves through its sandbox. Since 1.23.0 (ADR 0124 D13).
   *
   * @example
   * ```ts
   * searchData: () => import('./search').then((module) => module.SEARCH),
   * ```
   *
   * @returns The search data, or a Promise of it.
   */
  searchData?(): MaybePromise<PluginSearchData>;
}
