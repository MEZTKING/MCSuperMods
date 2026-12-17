/**
 * The AI helper's tool executor (ADR 0041 D3-D5): runs every tool of the `@msm/ai` catalogue
 * against the open project session and the conversation's pending changeset, and answers with
 * JSON text.
 *
 * - Read tools see the project **with the pending changeset applied** (the scratch project),
 *   so the model sees its own proposals; `list_problems` reports the live project's problems.
 * - Proposal tools check first (kind, id, reserved namespaces, duplicates, schema errors,
 *   texture paths and patterns, starter values) and answer `isError` with the reasons; what
 *   passes becomes change items. Nothing touches the project until the user applies.
 * - `run_checks` runs the session's full check over the scratch project, expanded as an export
 *   would expand it (ADR 0082 D10: rule events and generated rule scripts are checked, and their
 *   problems land on the rule book).
 * - `propose_plan` and `checkpoint` wait for the user through the {@link DecisionHost}.
 *
 * - Plugin tools (`plugin_<id>_<name>`, ADR 0137 `aiTools`; B854) are checked against their
 *   schema again, then run in their plugin's worker. Data comes back wrapped and marked as data
 *   from the plugin (`pluginDataEnvelope`); a changeset is checked whole against the scratch
 *   project (`pluginChangeItems`) and becomes change items, cards in the tray like the helper's
 *   own proposals, carrying the plugin's name.
 *
 * - A tool only one run offers (`options.more`: a photo run's `propose_building_plan`, B1124)
 *   is handed to that run's own handler; main's loop has checked its input.
 *
 * Every tool obeys the run's abort signal: a cancelled run answers `cancelled`. Calls run one
 * at a time in the order they arrive, so the parallel `tool_use` blocks of one assistant turn see
 * each other's proposals (three starters in one namespace share their `msm:mod` element, and an
 * `update_element` may follow the `add_starter` that proposed the element).
 *
 * @packageDocumentation
 */

import {
  type AiPluginTool,
  type AiToolInputs,
  type AiToolName,
  type AiToolRequest,
  type AiToolResult,
  type CheckpointInput,
  checkPluginToolInput,
  isPluginToolName,
  LIST_PAGE_SIZE,
  type NoteMissingFeatureInput,
  type PlanDecision,
  type ProposePlanInput,
  parseToolInput,
  pluginDataEnvelope,
  READ_ELEMENT_MAX_BYTES,
  SEARCH_LIBRARY_DEFAULT,
  SEARCH_LIBRARY_TOTAL,
} from '@msm/ai';
import {
  clashes,
  type Element,
  elementKey,
  isValidNamespace,
  type Json,
  type Problem,
  type Project,
  type ResourceLocation,
  refsClash,
} from '@msm/core';
import type { Json as PluginJson, ProjectStarter, StarterParameter } from '@msm/plugin-api';
import {
  ART_RECIPE_IDS,
  type ArtRecipeId,
  artFramePngs,
  artRecipeInfo,
  blockloomDraws,
  DEFAULT_COLOUR,
  hashSeed,
  loadArt,
  PATTERN_RECIPES,
  PLACEHOLDER_PATTERNS,
  type PlaceholderPattern,
} from '@msm/plugin-library';
import type { SearchHit } from '@msm/search';
import type { BedrockExportPlatform } from '../../../shared/bedrock-export';
import type { TemplateCatalogueView } from '../../../shared/templates';
import {
  bundleToNewItems,
  type ChangeItem,
  type ChangesetPlanOptions,
  type PendingChangeset,
  planChangeItems,
} from '../changeset/changeset';
import { creatorValues, stampItems } from '../changeset/creator-sets';
import { isChangesetShape, pluginChangeItems } from '../changeset/plugin-changeset';
import { defaultRawValues, toValues, validateParameter } from '../components/wizard/wizard-model';
import type { SearchActionDescriptor } from '../search/sources/shared';
import { assetImportError } from '../session/asset-files';
import { assertElementIdAllowed, presentSingletonKinds } from '../session/element-defaults';
import type { ProjectSession } from '../session/project-session';
import { templateContext, templatesFor } from '../studios/templates';
import { addWish } from '../wishlist/wishlist';
import type { LibrarySearch } from './library-search';
import type { MinecraftFileReader } from './minecraft-file-tool';
import type { PluginAiToolSource } from './plugin-tool-source';
import { projectContextOf } from './project-context';
import { kindSchemaSummary, kindSchemaSummaryOptions } from './schema-summary';
import { UpgradeReportUnavailable, upgradeReportFor } from './upgrade-report-tool';
import type { WhatsInModRuns } from './whats-in-mod-tool';

/** What the executor asks the user (the panel answers; ADR 0041 D4 user-decision tools). */
export interface DecisionHost {
  /** Shows the plan and resolves with the user's decision; no deadline. */
  proposePlan(plan: ProposePlanInput, signal?: AbortSignal): Promise<PlanDecision>;
  /** Pauses in step mode until the user continues or stops; answers `continue` otherwise. */
  checkpoint(input: CheckpointInput, signal?: AbortSignal): Promise<'continue' | 'stop'>;
  /**
   * Adds a missing feature to the project's Wishlist (ADR 0053); resolves with the number of
   * open wishes. Without it the executor writes the Wishlist through the session.
   */
  noteMissingFeature?(input: NoteMissingFeatureInput): Promise<number>;
}

/** The error codes tool results carry in `{ error: { code, message } }`. */
export const ToolErrorCodes = {
  /** The run was cancelled while the tool ran. */
  cancelled: 'cancelled',
  /** No project is open. */
  noProject: 'no_project',
  /** The input failed the tool's schema, or a cursor is not one this tool returned. */
  invalidInput: 'invalid_input',
  /** The tool name is not in the catalogue. */
  unknownTool: 'unknown_tool',
  /** The kind is not registered. */
  unknownKind: 'unknown_kind',
  /** The id breaks a kind rule or is malformed. */
  invalidId: 'invalid_id',
  /** The id is in `msm` (always) or `minecraft` (for a kind that is not a vanilla kind). */
  reservedNamespace: 'reserved_namespace',
  /** The id is taken in the project or by a pending change. */
  duplicateId: 'duplicate_id',
  /** The asset path is taken in the project or by a pending change. */
  duplicateAsset: 'duplicate_asset',
  /** The element does not exist (with the pending changes applied). */
  notFound: 'not_found',
  /** The data has schema errors (listed in `problems`). */
  schemaErrors: 'schema_errors',
  /** The schemas could not be loaded. */
  schemasUnavailable: 'schemas_unavailable',
  /** A `create_texture` path that is not a safe path under `textures/`. */
  invalidTexturePath: 'invalid_texture_path',
  /** A `create_texture` recipe or pattern the library does not know. */
  unknownPattern: 'unknown_pattern',
  /** A `create_texture` finish the recipe does not offer. */
  unknownFinish: 'unknown_finish',
  /** The starter id is not in `list_starters`. */
  unknownStarter: 'unknown_starter',
  /** The starter does not support the project's target. */
  unsupportedStarter: 'unsupported_starter',
  /** `add_starter` values that fail the starter's parameters (listed in `values`). */
  invalidValues: 'invalid_values',
  /** The starter's bundle failed to build or holds something the project cannot hold. */
  starterFailed: 'starter_failed',
  /** The template id is not in `list_templates`. */
  unknownTemplate: 'unknown_template',
  /** The template's data function failed. */
  templateFailed: 'template_failed',
  /** Some elements of a `create_elements` call were rejected (see `results`). */
  rejected: 'rejected',
  /** A plugin's tool failed, was stopped or gave back something that cannot be read (B854). */
  pluginFailed: 'plugin_failed',
  /** A plugin tool's change does not fit the mod (B854). */
  pluginRefused: 'plugin_refused',
  /** `minecraft_file` without the Minecraft folder set up (ADR 0150 D2). */
  minecraftNotSetUp: 'minecraft_not_set_up',
  /** `minecraft_file`'s name or id is several files (listed in `choices`). */
  ambiguous: 'ambiguous',
  /** `bedrock_check` could not work out what goes to Bedrock; the message says why. */
  bedrockUnavailable: 'bedrock_unavailable',
  /** `performance_check` could not read the mod's functions; the message says why. */
  performanceUnavailable: 'performance_unavailable',
  /** Anything else; the message says what. */
  internal: 'internal_error',
} as const;

/** One of {@link ToolErrorCodes}. */
export type ToolErrorCode = (typeof ToolErrorCodes)[keyof typeof ToolErrorCodes];

/** A tool failure with a code and optional details, answered as an `isError` result. */
export class ToolError extends Error {
  readonly code: ToolErrorCode;
  readonly details: Record<string, unknown>;
  constructor(code: ToolErrorCode, message: string, details: Record<string, unknown> = {}) {
    super(message);
    this.name = 'ToolError';
    this.code = code;
    this.details = details;
  }
}

/** A handler's answer: the JSON value and whether it is an error. */
interface ToolOutcome {
  value: unknown;
  isError?: boolean;
}

/** A problem as tool results show it. */
interface ProblemView {
  severity: Problem['severity'];
  code: string;
  message: string;
  elementId?: string;
  path?: string;
}

function problemView(problem: Problem, withElement = false): ProblemView {
  const view: ProblemView = {
    severity: problem.severity,
    code: problem.code,
    message: problem.message,
  };
  if (withElement && problem.elementId !== undefined) view.elementId = problem.elementId;
  if (problem.path !== undefined && problem.path !== '') view.path = problem.path;
  return view;
}

/** Most problems listed per element in a `run_checks` result. */
const MAX_PROBLEMS_PER_ELEMENT = 50;

/** Namespaces no proposal may create elements or textures in. */
const RESERVED_NAMESPACE = 'msm';
const VANILLA_NAMESPACE = 'minecraft';

function elementsOf(project: Project): Element[] {
  return project.namespaces.flatMap((namespace) => namespace.elements);
}

function findElement(project: Project, id: string, kind?: string): Element | undefined {
  for (const namespace of project.namespaces) {
    const found = namespace.elements.find(
      (element) => element.id === id && (kind === undefined || element.kind === kind),
    );
    if (found !== undefined) return found;
  }
  return undefined;
}

/**
 * The one element with `id` (and `kind`, when given), ADR 0156 D7: given a shared id without a
 * kind, it answers with the kinds that hold it instead of guessing.
 *
 * @throws ToolError `not_found` when none has it, `ambiguous` (with `choices`, the kinds) when
 *   several share it and no kind was given.
 */
function elementNamed(project: Project, id: string, kind: string | undefined): Element {
  const found: Element[] = [];
  for (const namespace of project.namespaces) {
    for (const element of namespace.elements) {
      if (element.id === id && (kind === undefined || element.kind === kind)) found.push(element);
    }
  }
  if (found.length === 0) {
    throw new ToolError(
      ToolErrorCodes.notFound,
      kind === undefined ? `There is no element ${id}.` : `There is no ${kind} element ${id}.`,
    );
  }
  if (found.length > 1) {
    const kinds = found.map((element) => element.kind).sort();
    throw new ToolError(
      ToolErrorCodes.ambiguous,
      `${kinds.length} things share the id ${id} (${kinds.join(', ')}): call again with kind.`,
      { choices: kinds },
    );
  }
  return found[0] as Element;
}

/** The key of a pending item's element: its kind and id (`elementKey`). */
function itemKey(item: { readonly elementId?: string; readonly kind?: string }): string {
  return elementKey({ id: item.elementId ?? '', kind: item.kind ?? '' });
}

function namespaceOf(id: string): string {
  return id.slice(0, id.indexOf(':'));
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** One page of `items` from `cursor` (an offset this tool returned), `size` items long. */
function page<T>(
  items: readonly T[],
  cursor: string | undefined,
  size: number = LIST_PAGE_SIZE,
): { items: T[]; nextCursor?: string } {
  let start = 0;
  if (cursor !== undefined) {
    if (!/^\d+$/.test(cursor) || Number(cursor) > items.length) {
      throw new ToolError(
        ToolErrorCodes.invalidInput,
        `The cursor ${JSON.stringify(cursor)} is not one this tool returned.`,
      );
    }
    start = Number(cursor);
  }
  const end = start + size;
  const out: { items: T[]; nextCursor?: string } = { items: items.slice(start, end) };
  if (end < items.length) out.nextCursor = String(end);
  return out;
}

/**
 * What `create_texture`'s result says when Blockloom does not draw the recipe (ADR 0141 D7).
 */
export const CREATE_TEXTURE_PLACEHOLDER_NOTE =
  "Blockloom can't draw this yet; MSM put a plain placeholder there.";

/** The `#rrggbb` colour as RGB. */
/**
 * The recipe `create_texture` draws (ADR 0092 D15): `recipe` when given, else the older
 * `pattern` through `PATTERN_RECIPES` (ADR 0092 D14).
 */
function drawnRecipe(recipe: string | undefined, pattern: string | undefined): ArtRecipeId {
  if (recipe !== undefined) {
    if ((ART_RECIPE_IDS as readonly string[]).includes(recipe)) return recipe as ArtRecipeId;
    throw new ToolError(
      ToolErrorCodes.unknownPattern,
      `Unknown recipe ${JSON.stringify(recipe)}; use one of ${ART_RECIPE_IDS.join(', ')}.`,
    );
  }
  if (pattern !== undefined && (PLACEHOLDER_PATTERNS as readonly string[]).includes(pattern)) {
    return PATTERN_RECIPES[pattern as PlaceholderPattern];
  }
  throw new ToolError(
    ToolErrorCodes.unknownPattern,
    pattern === undefined
      ? `Give a recipe; use one of ${ART_RECIPE_IDS.join(', ')}.`
      : `Unknown pattern ${JSON.stringify(pattern)}; give a recipe instead, one of ${ART_RECIPE_IDS.join(', ')}.`,
  );
}

function rgbOf(colour: string): [number, number, number] {
  return [1, 3, 5].map((at) => Number.parseInt(colour.slice(at, at + 2), 16)) as [
    number,
    number,
    number,
  ];
}

/** The wizard's editing value of one parameter (text, a boolean, or ticked values). */
type RawParameterValue = NonNullable<Parameters<typeof validateParameter>[1]>;

/** The wizard's editing value for a model-supplied parameter value, or `undefined`. */
function rawParameterValue(
  parameter: StarterParameter,
  value: unknown,
): RawParameterValue | undefined {
  const type: string = parameter.type;
  if (type === 'boolean') return typeof value === 'boolean' ? value : undefined;
  if (type === 'number') {
    if (typeof value === 'number') return String(value);
    return typeof value === 'string' ? value : undefined;
  }
  if (type === 'set') {
    return Array.isArray(value) && value.every((entry) => typeof entry === 'string')
      ? (value as unknown as RawParameterValue)
      : undefined;
  }
  return typeof value === 'string' ? value : undefined;
}

/** Rejects with `cancelled` when `signal` aborts first. */
function withSignal<T>(work: () => Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) return Promise.reject(new ToolError(ToolErrorCodes.cancelled, 'cancelled'));
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(new ToolError(ToolErrorCodes.cancelled, 'cancelled'));
    signal.addEventListener('abort', onAbort, { once: true });
    work().then(
      (value) => {
        signal.removeEventListener('abort', onAbort);
        if (signal.aborted) onAbort();
        else resolve(value);
      },
      (error: unknown) => {
        signal.removeEventListener('abort', onAbort);
        reject(signal.aborted ? new ToolError(ToolErrorCodes.cancelled, 'cancelled') : error);
      },
    );
  });
}

/** A starter parameter as `search_library` shows it: its id, label, type, default and range. */
function libraryParameter(parameter: StarterParameter): Record<string, unknown> {
  const out: Record<string, unknown> = {
    id: parameter.id,
    label: parameter.label,
    type: parameter.type,
  };
  const value = plainJson(parameter.default);
  if (value !== undefined) out.default = value;
  if (parameter.type === 'choice' || parameter.type === 'set') {
    out.choices = parameter.choices.map((choice) => choice.value);
  }
  if (parameter.type === 'number') {
    if (parameter.min !== undefined) out.min = parameter.min;
    if (parameter.max !== undefined) out.max = parameter.max;
  }
  return out;
}

/** A value as plain JSON, or `undefined` (functions and cycles are left out). */
function plainJson(value: unknown): PluginJson | undefined {
  if (value === undefined || typeof value === 'function') return undefined;
  try {
    const text = JSON.stringify(value);
    return text === undefined ? undefined : (JSON.parse(text) as PluginJson);
  } catch {
    return undefined;
  }
}

/**
 * One `search_library` result (ADR 0124 D12): the library id to use with add_starter,
 * template_data or kind_schema, its title and sentence, and for a flow or starter its parameters
 * with their defaults and the values understood from the words. A vanilla result is its id and
 * sort only, never a name from the user's jar.
 */
export function libraryItem(
  hit: SearchHit,
  starters: ReadonlyMap<string, ProjectStarter>,
): Record<string, unknown> | null {
  const { entry } = hit;
  const action = entry.action as SearchActionDescriptor;
  const about = {
    title: entry.title,
    ...(entry.sentence === undefined ? {} : { sentence: entry.sentence }),
    ...(entry.available ? {} : { available: false, reason: entry.unavailableReason ?? '' }),
  };
  switch (action.type) {
    case 'flow':
    case 'starter': {
      const starter = starters.get(action.starter);
      const values = { ...(action.values ?? {}), ...(hit.answers ?? {}) };
      return {
        source: action.type === 'flow' ? 'flow' : 'starter',
        id: action.starter,
        use: 'add_starter',
        ...about,
        parameters: (starter?.parameters ?? []).map(libraryParameter),
        ...(Object.keys(values).length === 0 ? {} : { values }),
      };
    }
    case 'template':
      return {
        source: 'template',
        id: action.template,
        kind: action.kind,
        use: 'template_data',
        ...about,
      };
    case 'example':
      return { source: 'example', id: action.example, ...about };
    case 'kind':
      return { source: 'kind', id: action.kind, use: 'kind_schema', ...about };
    case 'rule-part':
      return { source: 'rule', part: action.part, id: action.id, ...about };
    case 'vanilla':
      return { source: 'vanilla', id: action.id, sort: action.sort };
    default:
      return null;
  }
}

/** What else the executor may be given. */
export interface ToolExecutorOptions {
  /**
   * The library search of `search_library`; default the session's own (`library-search.ts`,
   * imported when first asked, so the engine stays out of the first paint).
   */
  library?: () => Promise<LibrarySearch>;
  /**
   * The plugin tools the run offers (B854) and how to run them; without it a `plugin_` name is
   * an unknown tool.
   */
  plugins?: {
    tools: readonly AiPluginTool[];
    source: Pick<PluginAiToolSource, 'run' | 'kindOwner'>;
  };
  /**
   * Tools only this run offers, by name, each answering what the model reads: a photo run's
   * `propose_building_plan` (B1124), whose input main has checked already.
   */
  more?: Readonly<Record<string, (input: unknown) => unknown>>;
  /**
   * The reader of the user's own Minecraft that `minecraft_file` uses (ADR 0150 D2, D11); default
   * the preload's `window.msm.minecraft`, none without it.
   */
  minecraftFiles?: MinecraftFileReader | null;
  /**
   * The Export for Bedrock channels that `bedrock_check` asks for the plan (ADR 0155 D15);
   * default the preload's `window.msm.bedrockExport`, none without it.
   */
  bedrockExport?: BedrockExportPlatform | null;
  /**
   * **What runs when** for `whats_in_mod` (ADR 0151 D16): the mod's functions graph (the window
   * passes `whats-in-mod-runs.ts`, the live views worker's lane over the mod lowered in memory, as
   * the page reads it); without it the part says it cannot be read.
   */
  whatsInModRuns?: (project: Project) => Promise<WhatsInModRuns>;
  /**
   * The kept templates index and My templates that `find_template` reads (ADR 0161 D10); default
   * the preload's `window.msm.templates`, none without it.
   */
  templates?: TemplateToolReader | null;
}

/** What `find_template` reads (ADR 0161 D10): main's kept templates index and My templates. */
export interface TemplateToolReader {
  catalogue(request: { refresh: 'never' }): Promise<TemplateCatalogueView>;
  list?(): Promise<readonly { readonly id: string; readonly version: string }[]>;
}

/** The sentence the model reads after a plugin tool's change became cards. */
export function pluginProposalMessage(pluginName: string, count: number): string {
  return `${pluginName} proposed ${count === 1 ? '1 change' : `${count} changes`}; they wait in the tray as cards, like your own proposals, until the user keeps them.`;
}

/**
 * Builds the executor of one conversation's tool requests.
 *
 * @param session - The open project session.
 * @param changeset - The conversation's pending changeset; proposals add items to it.
 * @param decisions - Asks the user about plans and checkpoints.
 * @param options - The library search of `search_library`, when not the session's own.
 * @returns A function answering each request; it never throws (failures are `isError`
 *   results).
 */
export function createToolExecutor(
  session: ProjectSession,
  changeset: PendingChangeset,
  decisions: DecisionHost,
  options: ToolExecutorOptions = {},
): (request: AiToolRequest, signal: AbortSignal) => Promise<AiToolResult> {
  const library =
    options.library ??
    (() => import('./library-search').then((module) => module.sessionLibrarySearch(session)));
  const minecraftReader = (): MinecraftFileReader | null => {
    if (options.minecraftFiles !== undefined) return options.minecraftFiles;
    // The preload's bridge; this module is also built without the DOM's types.
    const msm = (globalThis as { msm?: { minecraft?: MinecraftFileReader } }).msm;
    return msm?.minecraft ?? null;
  };
  const bedrockPlatform = (): BedrockExportPlatform | null => {
    if (options.bedrockExport !== undefined) return options.bedrockExport;
    const msm = (globalThis as { msm?: { bedrockExport?: BedrockExportPlatform } }).msm;
    return msm?.bedrockExport ?? null;
  };
  const planOptions: ChangesetPlanOptions = {
    renameReferences: (state, from, kind) => session.referencesForRename(state, from, kind),
  };
  let cache: { project: Project; version: number; state: Project } | null = null;
  /** Settles when the call before the newest one has finished. */
  let queue: Promise<void> = Promise.resolve();

  const live = (): Project => {
    const project = session.snapshot.project;
    if (project === null) throw new ToolError(ToolErrorCodes.noProject, 'No project is open.');
    return project;
  };

  /** The live project with the accepted pending items applied (memoised). */
  const scratch = (): Project => {
    const project = live();
    if (cache !== null && cache.project === project && cache.version === changeset.version) {
      return cache.state;
    }
    const state = changeset.scratchProject(project, planOptions);
    cache = { project, version: changeset.version, state };
    return state;
  };

  /**
   * The newest accepted, non-conflicting element item per element, keyed by its kind and id
   * (`itemKey`, ADR 0156: two things of different kinds may share an id).
   */
  const pendingItems = (): Map<string, ChangeItem> => {
    const map = new Map<string, ChangeItem>();
    for (const item of changeset.items) {
      if (!item.accepted || item.conflict !== undefined || item.elementId === undefined) continue;
      if (item.op === 'delete') map.delete(itemKey(item));
      else if (item.op !== 'asset') map.set(itemKey(item), item);
    }
    return map;
  };
  const spaces = (kind: string): readonly string[] => session.registry.idSpacesFor(kind);

  const requireKind = (kind: string): void => {
    if (session.registry.get(kind) === undefined) {
      throw new ToolError(
        ToolErrorCodes.unknownKind,
        `Unknown element kind ${JSON.stringify(kind)}. Call list_kinds for the kinds this project can hold.`,
      );
    }
  };

  /** Checks a new id for `kind`: namespace, reserved namespaces, kind rules. */
  const checkNewId = (id: string, kind: string): void => {
    const namespace = namespaceOf(id);
    if (!isValidNamespace(namespace)) {
      throw new ToolError(ToolErrorCodes.invalidId, `${id} does not have a valid namespace.`);
    }
    if (namespace === RESERVED_NAMESPACE) {
      throw new ToolError(
        ToolErrorCodes.reservedNamespace,
        `The "msm" namespace is reserved for MSM's runtime; use the project's namespace for ${id}.`,
      );
    }
    if (namespace === VANILLA_NAMESPACE && !kind.startsWith(`${VANILLA_NAMESPACE}:`)) {
      throw new ToolError(
        ToolErrorCodes.reservedNamespace,
        `A ${kind} element cannot use the "minecraft" namespace (only vanilla pack kinds may override vanilla ids); use the project's namespace for ${id}.`,
      );
    }
    try {
      assertElementIdAllowed(kind, id as ResourceLocation);
    } catch (error) {
      throw new ToolError(ToolErrorCodes.invalidId, messageOf(error));
    }
  };

  const validate = async (
    kind: string,
    id: string,
    data: Json,
    project: Project,
  ): Promise<Problem[]> => {
    try {
      return await session.validateElementData(kind, id as ResourceLocation, data, project);
    } catch (error) {
      throw new ToolError(
        ToolErrorCodes.schemasUnavailable,
        `The schemas could not be loaded, so ${id} cannot be checked: ${messageOf(error)}`,
      );
    }
  };

  const errorsOf = (problems: readonly Problem[]) =>
    problems
      .filter((problem) => problem.severity === 'error')
      .map((problem) => problemView(problem));
  const notesOf = (problems: readonly Problem[]) =>
    problems
      .filter((problem) => problem.severity !== 'error')
      .map((problem) => problemView(problem));

  const handlers: {
    [N in AiToolName]: (input: AiToolInputs[N], signal: AbortSignal) => Promise<ToolOutcome>;
  } = {
    // Read-only ---------------------------------------------------------------------------
    project_summary: async () => {
      live();
      const summary = changeset.summary();
      return {
        value: {
          ...projectContextOf(session, changeset),
          pending: {
            total: summary.total,
            accepted: summary.accepted,
            conflicts: summary.conflicts,
            byOp: summary.byOp,
            byKind: summary.byKind,
          },
        },
      };
    },

    list_kinds: async () => {
      const templates = new Set(session.library.templates.map((template) => template.kind));
      const items = [...session.registry.all()]
        .sort((a, b) => a.id.localeCompare(b.id))
        .map((kind) => {
          const plugin = session.kindPlugins.get(kind.id) ?? '';
          const mod = kind.id.startsWith('msm:');
          return {
            id: kind.id,
            category: plugin.startsWith('msm.') ? plugin.slice('msm.'.length) : plugin,
            registry: session.registry.registryFor(kind.id) ?? null,
            exportsTo: mod
              ? 'fabric-mod-jar'
              : plugin === 'msm.resourcepack'
                ? 'resource-pack'
                : 'data-pack',
            fabricJar: mod,
            hasTemplates: templates.has(kind.id),
          };
        });
      return { value: { items } };
    },

    kind_schema: async ({ kind }) => {
      requireKind(kind);
      const registered = session.registry.get(kind);
      let text: string;
      try {
        const context = await session.schemas();
        text = kindSchemaSummary(
          context.schemaIndex.resolveSchemaRef(registered?.schema ?? ''),
          kindSchemaSummaryOptions(kind),
        );
      } catch (error) {
        throw new ToolError(
          ToolErrorCodes.schemasUnavailable,
          `The schema of ${kind} is not available: ${messageOf(error)}`,
        );
      }
      const hidden = registered?.hiddenPaths ?? [];
      return {
        value: {
          kind,
          schema: text,
          ...(hidden.length === 0 ? {} : { hostManagedPaths: hidden }),
        },
      };
    },

    list_elements: async ({ kind, namespace, filter, cursor }) => {
      const state = scratch();
      const pending = pendingItems();
      const needle = filter?.toLowerCase();
      const all = elementsOf(state)
        .filter((element) => kind === undefined || element.kind === kind)
        .filter((element) => namespace === undefined || namespaceOf(element.id) === namespace)
        .filter((element) => needle === undefined || element.id.toLowerCase().includes(needle))
        .sort((a, b) => a.id.localeCompare(b.id))
        .map((element) => {
          const item = pending.get(elementKey(element));
          return {
            id: element.id,
            kind: element.kind,
            problems:
              item === undefined
                ? session.problemsFor(element.id, element.kind).length
                : item.problems.length,
            ...(item === undefined ? {} : { pending: item.op }),
          };
        });
      return { value: page(all, cursor) };
    },

    read_element: async ({ id, kind }) => {
      const element = elementNamed(scratch(), id, kind);
      const item = pendingItems().get(elementKey(element));
      const problems = (
        item === undefined ? session.problemsFor(element.id, element.kind) : item.problems
      ).map((problem) => problemView(problem));
      const json = JSON.stringify(element.data);
      const bytes = new TextEncoder().encode(json);
      const base = {
        id,
        kind: element.kind,
        problems,
        ...(item === undefined ? {} : { pending: item.op }),
      };
      if (bytes.length <= READ_ELEMENT_MAX_BYTES) {
        return { value: { ...base, data: element.data } };
      }
      const cut = new TextDecoder()
        .decode(bytes.slice(0, READ_ELEMENT_MAX_BYTES))
        .replace(/�+$/, '');
      return {
        value: {
          ...base,
          truncated: true,
          note: `The data is ${bytes.length} bytes of JSON; only the first ${READ_ELEMENT_MAX_BYTES} are shown as text.`,
          dataText: cut,
        },
      };
    },

    list_problems: async ({ elementId, severity, cursor }) => {
      live();
      const all = session.snapshot.problems
        .filter((problem) => elementId === undefined || problem.elementId === elementId)
        .filter((problem) => severity === undefined || problem.severity === severity)
        .map((problem) => problemView(problem, true));
      return { value: page(all, cursor) };
    },

    search_library: async ({ query, limit, cursor }, signal) => {
      const search = await withSignal(library, signal);
      const hits = await withSignal(() => search.search(query), signal);
      const starters = new Map(session.library.starters.map((starter) => [starter.id, starter]));
      // One item per library id: a tile or an extra door folds into its flow, which takes the
      // first values the words gave.
      const byId = new Map<string, Record<string, unknown>>();
      for (const hit of hits) {
        const item = libraryItem(hit, starters);
        if (item === null) continue;
        const key = `${String(item.source)} ${String(item.id)}`;
        const held = byId.get(key);
        if (held === undefined) byId.set(key, item);
        else if (held.values === undefined && item.values !== undefined) held.values = item.values;
      }
      const all = [...byId.values()].slice(0, SEARCH_LIBRARY_TOTAL);
      return { value: { query, ...page(all, cursor, limit ?? SEARCH_LIBRARY_DEFAULT) } };
    },

    list_templates: async ({ kind, category, cursor }) => {
      const kinds = session.registry.all().map((entry) => entry.id);
      const all = templatesFor(kinds, session.library.templates)
        .filter((template) => kind === undefined || template.kind === kind)
        .filter((template) => category === undefined || template.category === category)
        .map((template) => ({
          id: template.id,
          kind: template.kind,
          category: template.category,
          title: template.title,
          description: template.description,
          ...(template.prefix === undefined ? {} : { pathPrefix: template.prefix }),
          ...(template.defaultNamespace === undefined
            ? {}
            : { namespace: template.defaultNamespace }),
        }));
      return { value: page(all, cursor) };
    },

    template_data: async ({ templateId, id }) => {
      const state = scratch();
      const kinds = session.registry.all().map((entry) => entry.id);
      const template = templatesFor(kinds, session.library.templates).find(
        (entry) => entry.id === templateId,
      );
      if (template === undefined) {
        throw new ToolError(
          ToolErrorCodes.unknownTemplate,
          `Unknown template ${JSON.stringify(templateId)}. Call list_templates for the ids.`,
        );
      }
      let data: Json;
      try {
        data = await template.data(
          templateContext(
            id as ResourceLocation,
            state.namespaces.map((namespace) => namespace.name),
            session.kindDefault(template.kind),
            session.target,
          ),
        );
      } catch (error) {
        throw new ToolError(
          ToolErrorCodes.templateFailed,
          `The template ${templateId} failed: ${messageOf(error)}`,
        );
      }
      return { value: { templateId, kind: template.kind, id, data } };
    },

    list_starters: async () => {
      const target = session.target;
      const items = session.library.starters.map((starter) => ({
        id: starter.id,
        title: starter.title,
        description: starter.description,
        category: starter.category,
        layers: [...starter.layers],
        requiresKinds: [...starter.requiresKinds],
        ...(starter.creator === undefined
          ? {}
          : { creator: { group: starter.creator.group, blurb: starter.creator.blurb } }),
        parameters: structuredClone(starter.parameters ?? []),
        supported: starter.supports?.(target) ?? true,
      }));
      return { value: { items } };
    },

    target_facts: async () => {
      const target = session.target;
      let registries: string[] = [];
      try {
        registries = Object.keys((await session.schemas()).vanillaRegistries).sort();
      } catch {
        // Facts without the registry names.
      }
      const facts: Record<string, unknown> = {
        id: target.id,
        mcVersion: target.mcVersion,
        channel: target.channel,
        java: target.java,
        dataVersion: target.dataVersion,
        packFormats: target.packFormats,
        folders: target.folders,
        registries,
      };
      // The live world generation preview's jar folders (plugin API 1.21.0, ADR 0119 D16) are
      // for the jar reader, not the model, and the vanilla worldgen files they name never reach
      // the AI helper: leave them out.
      const { terrainPreview: _terrainPreview, ...worldgen } = target.worldgen;
      facts.worldgen = worldgen;
      if (target.fabric !== undefined) facts.fabric = target.fabric;
      if (target.geckolib !== undefined) facts.geckolib = target.geckolib;
      if (target.items !== undefined) facts.items = target.items;
      if (target.blocks !== undefined) {
        // Vanilla's strip, flatten, till, wax and age pairs (about 9 kB) and a target's sound
        // sets (over a hundred) are for the validators and the lowering, not the model (plugin
        // API 1.19.0, B522): leave them out to keep the answer small, as the key code tables.
        const { vanillaPairs: _pairs, soundSetEvents: _soundSets, ...blocks } = target.blocks;
        facts.blocks = blocks;
      }
      if (target.entities !== undefined) facts.entities = target.entities;
      if (target.particles !== undefined) facts.particles = target.particles;
      if (target.dev !== undefined) facts.dev = target.dev;
      if (target.controls !== undefined) {
        // The keyboard and mouse code tables (412 names) are for the Key bind Studio's capture,
        // not the model: leave them out to keep the answer small.
        const {
          keyboardNamesByCode: _keyboard,
          mouseNamesByCode: _mouse,
          ...controls
        } = target.controls;
        facts.controls = controls;
      }
      if (target.vehicles !== undefined) facts.vehicles = target.vehicles;
      // The vanilla command names and the argument type map (plugin API 1.17.0, about 1 kB).
      if (target.commands !== undefined) {
        // The command forms (plugin API 1.22.0, B550) are templates for the games lowering, not
        // for the model: leave them out to keep the answer small, as the key code tables. Their
        // fragments (plugin API 1.27.0, B723) are ready text for those templates, left out too.
        const { forms: _forms, fragments: _fragments, ...commands } = target.commands;
        facts.commands = commands;
      }
      // The change set against the previous version (`changes`, about 45 kB per target, ADR
      // 0136 D2) is for the move report, not the model: like the other large facts it is not
      // copied. The helper reads a move through the report (ADR 0136 D15).
      return { value: JSON.parse(JSON.stringify(facts)) as unknown };
    },

    upgrade_report: async ({ version }, signal) => {
      const project = live();
      try {
        const value = await withSignal(
          () =>
            upgradeReportFor(
              {
                target: session.target,
                targets: session.availableTargets,
                project,
                problems: session.snapshot.problems,
                savedMoves: () => session.savedUpgradeReports(),
                dryRun: async (targetId, runSignal) => {
                  const dry = await session.upgradeReport(targetId, { signal: runSignal });
                  return { report: dry.report, back: dry.direction === 'down' };
                },
              },
              version,
              signal,
            ),
          signal,
        );
        return { value };
      } catch (error) {
        if (error instanceof UpgradeReportUnavailable) {
          throw new ToolError(ToolErrorCodes.notFound, error.message);
        }
        if (error instanceof Error && error.name === 'DryRunCancelled') {
          throw new ToolError(
            ToolErrorCodes.internal,
            'The mod changed while MCSuperMods was checking the move. Call upgrade_report again.',
          );
        }
        throw error;
      }
    },

    bedrock_check: async ({ id, kind, cursor }, signal) => {
      const project = live();
      // Loaded when first asked: the gatherer and the card's words stay out of the first paint.
      const tool = await withSignal(() => import('./bedrock-check-tool'), signal);
      try {
        const plan = await withSignal(
          () =>
            tool.bedrockPlanOf(
              {
                project,
                target:
                  session.availableTargets.find((facts) => facts.id === session.target.id) ??
                  session.target,
                kindOf: (kindId) => session.registry.get(kindId),
                isPluginKind: (kindId) => {
                  const plugin = session.kindPlugins.get(kindId);
                  return session.externalPlugins.some((state) => state.id === plugin);
                },
              },
              bedrockPlatform(),
            ),
          signal,
        );
        if (id !== undefined) return { value: tool.bedrockCheckOne(plan, id, kind) };
        const { things, ...whole } = tool.bedrockCheckWhole(plan);
        return { value: { ...whole, ...page(things, cursor) } };
      } catch (error) {
        if (!(error instanceof tool.BedrockCheckUnavailable)) throw error;
        const code =
          error.code === 'not_found'
            ? ToolErrorCodes.notFound
            : error.code === 'ambiguous'
              ? ToolErrorCodes.ambiguous
              : ToolErrorCodes.bedrockUnavailable;
        throw new ToolError(
          code,
          error.message,
          error.choices.length === 0 ? {} : { choices: error.choices },
        );
      }
    },

    whats_in_mod: async ({ part, cursor }, signal) => {
      const project = live();
      // Loaded when first asked: the page's model and the function graph's words stay lazy.
      const tool = await withSignal(() => import('./whats-in-mod-tool'), signal);
      const model = await withSignal(
        () =>
          tool.whatsInModOf({
            project,
            expanded: () => session.expandedProject(),
            minecraftChanges: session.snapshot.minecraftChanges,
          }),
        signal,
      );
      let runs: WhatsInModRuns | null = null;
      if (part === undefined || part === 'runs') {
        const read = options.whatsInModRuns;
        runs =
          read === undefined
            ? { unavailable: 'The functions are read only in the app’s window.' }
            : await withSignal(
                () =>
                  read(project).catch(
                    (error: unknown): WhatsInModRuns => ({ unavailable: messageOf(error) }),
                  ),
                signal,
              );
      }
      if (part === undefined) return { value: tool.whatsInModOverview(model, runs) };
      const items = tool.whatsInModPart(model, part, runs);
      return {
        value: {
          part,
          label: tool.WHATS_IN_MOD_PART_LABELS[part],
          ...(runs !== null && 'unavailable' in runs ? { unavailable: runs.unavailable } : {}),
          ...page(items, cursor),
        },
      };
    },

    performance_check: async (input, signal) => {
      // Loaded when first asked: the tool and the page's words stay out of the first paint.
      const tool = await withSignal(() => import('./performance-tool'), signal);
      return withSignal(
        () => tool.performanceCheck(input, live(), session, page, ToolError),
        signal,
      );
    },

    // Loaded when first asked: the catalogue's card words stay out of the first paint.
    find_template: (input, signal) =>
      withSignal(
        async () => (await import('./template-tool')).findTemplate(input, options.templates, page),
        signal,
      ),

    script_api_typings: async () => ({ value: { typings: session.scriptTypings } }),

    pending_changes: async () => {
      const items = changeset.items.map((item) => ({
        itemId: item.itemId,
        op: item.op,
        ...(item.elementId === undefined ? {} : { elementId: item.elementId }),
        ...(item.kind === undefined ? {} : { kind: item.kind }),
        ...(item.from === undefined ? {} : { from: item.from }),
        ...(item.to === undefined ? {} : { to: item.to }),
        ...(item.asset === undefined
          ? {}
          : { asset: `assets/${item.asset.namespace}/${item.asset.path}` }),
        accepted: item.accepted,
        ...(item.conflict === undefined ? {} : { conflict: item.conflict }),
        problems: item.problems.map((problem) => problemView(problem)),
      }));
      return { value: { items } };
    },

    // Proposals -------------------------------------------------------------------------
    create_elements: async ({ elements }) => {
      const state = scratch();
      const results: Record<string, unknown>[] = [];
      const candidates: { id: ResourceLocation; kind: string; data: Json; index: number }[] = [];
      elements.forEach((entry, index) => {
        try {
          requireKind(entry.kind);
          checkNewId(entry.id, entry.kind);
          // ADR 0156: an id is taken only by a thing whose kind's id spaces meet this kind's.
          const twice = candidates.some((other) => refsClash(other, entry, spaces));
          if (twice || clashes(state, entry, spaces).length > 0) {
            throw new ToolError(
              ToolErrorCodes.duplicateId,
              twice
                ? `${entry.id} appears twice in this call.`
                : `An element ${entry.id} already exists (in the project or in your pending changes). Use update_element to change it, or choose another id.`,
            );
          }
          candidates.push({
            id: entry.id as ResourceLocation,
            kind: entry.kind,
            data: entry.data as Json,
            index,
          });
          results[index] = { id: entry.id };
        } catch (error) {
          if (!(error instanceof ToolError)) throw error;
          results[index] = {
            id: entry.id,
            added: false,
            error: { code: error.code, message: error.message },
          };
        }
      });
      // Check every candidate against the project with all of them in it, so references
      // between the elements of one batch resolve.
      const withCandidates = planChangeItems(
        state,
        candidates.map((entry) => ({
          itemId: entry.id,
          op: 'create',
          elementId: entry.id,
          kind: entry.kind,
          after: entry.data,
          accepted: true,
          problems: [],
        })),
      ).state;
      const accepted: typeof candidates = [];
      const notes = new Map<number, ProblemView[]>();
      for (const entry of candidates) {
        const problems = await validate(entry.kind, entry.id, entry.data, withCandidates);
        const errors = errorsOf(problems);
        if (errors.length > 0) {
          results[entry.index] = {
            id: entry.id,
            added: false,
            error: {
              code: ToolErrorCodes.schemaErrors,
              message: `The data of ${entry.id} does not match the ${entry.kind} schema.`,
            },
            problems: errors,
          };
          continue;
        }
        accepted.push(entry);
        notes.set(entry.index, notesOf(problems));
      }
      const added = changeset.add(
        ...accepted.map((entry) => ({
          op: 'create' as const,
          elementId: entry.id,
          kind: entry.kind,
          after: structuredClone(entry.data),
        })),
      );
      accepted.forEach((entry, at) => {
        const note = notes.get(entry.index) ?? [];
        results[entry.index] = {
          id: entry.id,
          added: true,
          itemId: added[at]?.itemId,
          ...(note.length === 0 ? {} : { notes: note }),
        };
      });
      const rejected = elements.length - accepted.length;
      return {
        value: {
          added: accepted.length,
          rejected,
          results,
          ...(rejected === 0
            ? {}
            : {
                error: {
                  code: ToolErrorCodes.rejected,
                  message: `${rejected} of ${elements.length} elements were rejected; the others were added to the changeset. Fix the rejected ones and call create_elements again for them only.`,
                },
              }),
        },
        isError: rejected > 0,
      };
    },

    update_element: async ({ id, kind, data }) => {
      const state = scratch();
      if (findElement(state, id, kind) === undefined) {
        throw new ToolError(
          ToolErrorCodes.notFound,
          `There is no element ${id}. Use create_elements for new elements.`,
        );
      }
      const element = elementNamed(state, id, kind);
      const problems = await validate(element.kind, id, data as Json, state);
      const errors = errorsOf(problems);
      if (errors.length > 0) {
        throw new ToolError(
          ToolErrorCodes.schemaErrors,
          `The data of ${id} does not match the ${element.kind} schema.`,
          { problems: errors },
        );
      }
      const item = changeset.proposeUpdate(element.id, element.kind, element.data, data as Json);
      const note = notesOf(problems);
      return {
        value: {
          itemId: item.itemId,
          op: item.op,
          id,
          ...(note.length === 0 ? {} : { notes: note }),
        },
      };
    },

    delete_element: async ({ id, kind }) => {
      const state = scratch();
      const element = elementNamed(state, id, kind);
      const referencedBy = [
        ...new Set(
          session
            .referencesForRename(state, element.id, element.kind)
            .map((reference) => reference.from)
            .filter((from) => from !== id),
        ),
      ].sort();
      const item = changeset.proposeDelete(element.id, element.kind, element.data);
      return {
        value: {
          id,
          ...(item === undefined
            ? { itemId: null, droppedPendingCreate: true }
            : { itemId: item.itemId }),
          referencedBy,
        },
      };
    },

    rename_element: async ({ from, to, kind }) => {
      const state = scratch();
      const element = elementNamed(state, from, kind);
      checkNewId(to, element.kind);
      if (clashes(state, { id: to, kind: element.kind }, spaces, { except: element }).length > 0) {
        throw new ToolError(ToolErrorCodes.duplicateId, `An element ${to} already exists.`);
      }
      const references = session.referencesForRename(state, element.id, element.kind);
      const [item] = changeset.add({
        op: 'rename',
        elementId: to as ResourceLocation,
        kind: element.kind,
        from: element.id,
        to: to as ResourceLocation,
        before: structuredClone(element.data),
      });
      return {
        value: {
          itemId: item?.itemId,
          from,
          to,
          references: references.map((reference) => ({
            elementId: reference.from,
            path: reference.path,
          })),
        },
      };
    },

    create_texture: async ({ namespace, path, recipe, pattern, colour, accent, finish, seed }) => {
      const state = scratch();
      if (!isValidNamespace(namespace)) {
        throw new ToolError(
          ToolErrorCodes.invalidId,
          `${JSON.stringify(namespace)} is not a valid namespace.`,
        );
      }
      if (namespace === RESERVED_NAMESPACE || namespace === VANILLA_NAMESPACE) {
        throw new ToolError(
          ToolErrorCodes.reservedNamespace,
          `Textures cannot be created in the "${namespace}" namespace; use the project's namespace.`,
        );
      }
      let inner = path.startsWith('textures/') ? path.slice('textures/'.length) : path;
      if (inner.endsWith('.png')) inner = inner.slice(0, -'.png'.length);
      const segments = inner.split('/');
      if (inner === '' || segments.some((part) => part === '' || part === '.' || part === '..')) {
        throw new ToolError(
          ToolErrorCodes.invalidTexturePath,
          `${JSON.stringify(path)} is not a texture path under textures/; use a path such as "block/ruby_ore" or "item/ruby".`,
        );
      }
      const drawn = drawnRecipe(recipe, pattern);
      const info = artRecipeInfo(drawn);
      if (finish !== undefined && !info.finishes.includes(finish)) {
        throw new ToolError(
          ToolErrorCodes.unknownFinish,
          info.finishes.length === 0
            ? `The recipe ${drawn} has no finishes; leave finish out.`
            : `The recipe ${drawn} has no finish ${JSON.stringify(finish)}; use one of ${info.finishes.join(', ')}.`,
        );
      }
      const assetPath = `textures/${inner}.png`;
      const variation = seed ?? hashSeed(namespace, inner, drawn);
      const main = colour === undefined ? DEFAULT_COLOUR : rgbOf(colour);
      const second = accent === undefined ? undefined : rgbOf(accent);
      // ADR 0141 D7: Blockloom draws the block faces it has a recipe for; any other recipe is
      // its slot's placeholder, and the result says so. One picture: the size follows the recipe.
      // The library draws the placeholder itself, of the slot's size (B960).
      const placeholder = !blockloomDraws(drawn, finish);
      // Blockloom's core is fetched on the first picture (B954).
      await loadArt();
      const bytes = artFramePngs({
        recipe: drawn,
        colour: main,
        accent: second,
        finish,
        seed: variation,
      })[0] as Uint8Array;
      const slash = assetPath.lastIndexOf('/');
      const reason = assetImportError(assetPath.slice(0, slash), assetPath.slice(slash + 1), bytes);
      if (reason !== undefined) {
        throw new ToolError(ToolErrorCodes.invalidTexturePath, reason);
      }
      const taken = state.namespaces
        .find((entry) => entry.name === namespace)
        ?.assets.some((asset) => asset.path === assetPath);
      if (taken === true) {
        throw new ToolError(
          ToolErrorCodes.duplicateAsset,
          `assets/${namespace}/${assetPath} already exists (in the project or in your pending changes).`,
        );
      }
      const [item] = changeset.add({ op: 'asset', asset: { namespace, path: assetPath, bytes } });
      return {
        value: {
          itemId: item?.itemId,
          file: `assets/${namespace}/${assetPath}`,
          textureId: `${namespace}:${inner}`,
          recipe: drawn,
          seed: variation,
          size: `${info.width}x${info.height}`,
          ...(placeholder ? { placeholder: true, note: CREATE_TEXTURE_PLACEHOLDER_NOTE } : {}),
        },
      };
    },

    add_starter: async ({ starterId, namespace, values }) => {
      const state = scratch();
      const starter = session.library.starters.find((entry) => entry.id === starterId);
      if (starter === undefined) {
        throw new ToolError(
          ToolErrorCodes.unknownStarter,
          `Unknown starter ${JSON.stringify(starterId)}. Call list_starters for the ids.`,
        );
      }
      const target = session.target;
      if (starter.supports !== undefined && !starter.supports(target)) {
        throw new ToolError(
          ToolErrorCodes.unsupportedStarter,
          `The starter ${starterId} does not support the project's target ${target.id}.`,
        );
      }
      if (namespace === RESERVED_NAMESPACE || namespace === VANILLA_NAMESPACE) {
        throw new ToolError(
          ToolErrorCodes.reservedNamespace,
          `A starter cannot be added in the "${namespace}" namespace; use the project's namespace.`,
        );
      }
      const parameters = starter.parameters ?? [];
      const raw: Record<string, RawParameterValue> = { ...defaultRawValues(parameters) };
      const problems: { parameter: string; message: string }[] = [];
      for (const [key, value] of Object.entries(values ?? {})) {
        const parameter = parameters.find((entry) => entry.id === key);
        if (parameter === undefined) {
          problems.push({
            parameter: key,
            message: `The starter has no parameter ${JSON.stringify(key)}.`,
          });
          continue;
        }
        const rawValue = rawParameterValue(parameter, value);
        const error =
          rawValue === undefined
            ? `Expected a ${parameter.type} value.`
            : validateParameter(parameter, rawValue);
        if (error !== null) {
          problems.push({ parameter: key, message: error });
          continue;
        }
        raw[key] = rawValue as RawParameterValue;
      }
      if (problems.length > 0) {
        throw new ToolError(
          ToolErrorCodes.invalidValues,
          `Some values do not fit the starter's parameters (see list_starters).`,
          { values: problems },
        );
      }
      let created: ReturnType<typeof bundleToNewItems>;
      const starterValues = toValues(parameters, raw);
      try {
        const bundle = await starter.build({
          namespace,
          projectName: state.name,
          target,
          values: starterValues,
        });
        for (const entry of bundle.elements) assertElementIdAllowed(entry.kind, entry.id);
        // A project has one pack.mcmeta and one mod metadata element: a starter's own are
        // dropped (and reported as conflicts) when the project or the changeset has one, in
        // any namespace, as they would clash on export.
        const singletons = presentSingletonKinds(state);
        const dropped = bundle.elements.filter((entry) => singletons.has(entry.kind));
        created = bundleToNewItems(
          { ...bundle, elements: bundle.elements.filter((entry) => !dropped.includes(entry)) },
          state,
          (kind) => session.registry.get(kind) !== undefined,
        );
        created.conflicts.push(...dropped.map((entry) => entry.id));
        // A Creator flow's elements carry `meta.creator`, so the set reopens in the Creator
        // ("Edit in Creator", ADR 0043 D5).
        if (starter.creator !== undefined) {
          created.items = stampItems(created.items, {
            flowId: starter.id,
            setId: crypto.randomUUID(),
            values: creatorValues(starterValues),
          });
        }
      } catch (error) {
        throw new ToolError(
          ToolErrorCodes.starterFailed,
          `The starter ${starterId} could not be built: ${messageOf(error)}`,
        );
      }
      const added = changeset.add(...created.items);
      return {
        value: {
          starterId,
          namespace,
          created: created.items.flatMap((item) =>
            item.elementId === undefined ? [] : [item.elementId],
          ),
          assets: created.items.flatMap((item) =>
            item.asset === undefined ? [] : [`assets/${item.asset.namespace}/${item.asset.path}`],
          ),
          itemIds: added.map((item) => item.itemId),
          conflicts: created.conflicts,
          assetConflicts: created.assetConflicts,
          ...(created.conflicts.length + created.assetConflicts.length === 0
            ? {}
            : {
                note: 'Ids and asset paths listed as conflicts already exist (or, for pack.mcmeta and mod metadata elements, the project already has one) and were not proposed again.',
              }),
        },
      };
    },

    minecraft_file: async (input, signal) => {
      const state = scratch();
      // Loaded when first asked: the picker's catalogue and copy model stay out of the first paint.
      const tool = await withSignal(() => import('./minecraft-file-tool'), signal);
      const value = await withSignal(
        () =>
          tool.proposeMinecraftFile(
            {
              target: session.target,
              kinds: session.registry.all(),
              project: state,
              reader: minecraftReader(),
              referencesForRename: (project, id) => session.referencesForRename(project, id),
              spaces: (kindId) => session.registry.idSpacesFor(kindId),
            },
            input,
            changeset,
          ),
        signal,
      ).catch((error: unknown) => {
        if (!(error instanceof tool.MinecraftFileUnavailable)) throw error;
        throw new ToolError(
          error.code as ToolErrorCode,
          error.message,
          error.choices.length === 0 ? {} : { choices: error.choices },
        );
      });
      return { value };
    },

    // Checks ----------------------------------------------------------------------------
    run_checks: async ({ scope }) => {
      const project = live();
      changeset.markConflicts(project, planOptions);
      const state = scratch();
      // `checkProject` expands the scratch project first (ADR 0082 D9), so rule problems are on
      // the books and the generated events and scripts are checked as the export checks them.
      const problems = await session.checkProject(state);
      const pending = pendingItems();
      const byElement = new Map<string, Problem[]>();
      const projectWide: Problem[] = [];
      for (const problem of problems) {
        if (problem.elementId === undefined) {
          projectWide.push(problem);
          continue;
        }
        const list = byElement.get(problem.elementId);
        if (list === undefined) byElement.set(problem.elementId, [problem]);
        else list.push(problem);
      }
      // A problem that names a kind belongs to that kind's element only (ADR 0156).
      const ofItem = (item: ChangeItem): Problem[] =>
        (byElement.get(item.elementId ?? '') ?? []).filter(
          (problem) => problem.elementKind === undefined || problem.elementKind === item.kind,
        );
      const byItem = new Map<string, Problem[]>();
      const pendingIds = new Map<string, ChangeItem>();
      for (const item of pending.values()) {
        byItem.set(item.itemId, ofItem(item));
        if (item.elementId !== undefined && !pendingIds.has(item.elementId)) {
          pendingIds.set(item.elementId, item);
        }
      }
      changeset.setProblems(byItem);
      const groups = [...byElement.entries()]
        .filter(([elementId]) => scope === 'all' || pendingIds.has(elementId))
        .map(([elementId, list]) => {
          const item = pendingIds.get(elementId);
          return {
            elementId,
            ...(item === undefined ? {} : { itemId: item.itemId }),
            problems: list
              .slice(0, MAX_PROBLEMS_PER_ELEMENT)
              .map((problem) => problemView(problem)),
            ...(list.length > MAX_PROBLEMS_PER_ELEMENT
              ? { more: list.length - MAX_PROBLEMS_PER_ELEMENT }
              : {}),
          };
        });
      const counted = [
        ...groups.flatMap((group) => byElement.get(group.elementId) ?? []),
        ...(scope === 'all' ? projectWide : []),
      ];
      const counts = { error: 0, warning: 0, info: 0 };
      for (const problem of counted) counts[problem.severity] += 1;
      const conflicts = changeset.items.flatMap((item) =>
        item.conflict === undefined ? [] : [{ itemId: item.itemId, reason: item.conflict }],
      );
      return {
        value: {
          scope,
          counts,
          elements: groups.slice(0, LIST_PAGE_SIZE),
          ...(groups.length > LIST_PAGE_SIZE
            ? { moreElements: groups.length - LIST_PAGE_SIZE }
            : {}),
          ...(scope === 'all' && projectWide.length > 0
            ? { projectProblems: projectWide.map((problem) => problemView(problem)) }
            : {}),
          ...(conflicts.length === 0 ? {} : { conflicts }),
        },
      };
    },

    // User decisions --------------------------------------------------------------------
    propose_plan: async (input, signal) => ({ value: await decisions.proposePlan(input, signal) }),

    checkpoint: async (input, signal) => ({
      value: { decision: await decisions.checkpoint(input, signal) },
    }),

    // Notes -------------------------------------------------------------------------------
    note_missing_feature: async (input) => {
      live();
      let open: number;
      if (decisions.noteMissingFeature !== undefined) {
        open = await decisions.noteMissingFeature(input);
      } else {
        const next = addWish(await session.readWishlist(), {
          source: 'ai',
          title: input.title,
          request: input.request,
          missing: input.missing,
          ...(input.builtInstead === undefined ? {} : { builtInstead: input.builtInstead }),
        });
        await session.writeWishlist(next);
        open = next.filter((entry) => entry.status === 'open').length;
      }
      return {
        value: {
          noted: true,
          openWishes: open,
          message: 'Added to the Wishlist (Help > Wishlist…). Tell the user.',
        },
      };
    },
  };

  /**
   * Runs a plugin's tool (B854): its data wrapped as data from the plugin, its changeset checked
   * whole against the scratch project and added as change items carrying the plugin's name.
   */
  const runPluginTool = async (
    tool: AiPluginTool,
    input: unknown,
    signal: AbortSignal,
  ): Promise<ToolOutcome> => {
    const source = options.plugins?.source;
    if (source === undefined) {
      throw new ToolError(ToolErrorCodes.unknownTool, `Unknown tool ${JSON.stringify(tool.name)}.`);
    }
    let reply: unknown;
    try {
      reply = await source.run(tool, input, signal);
    } catch (error) {
      if (signal.aborted) throw new ToolError(ToolErrorCodes.cancelled, 'cancelled');
      const code = (error as { code?: unknown }).code;
      throw new ToolError(
        ToolErrorCodes.pluginFailed,
        `${tool.pluginName} could not answer: ${messageOf(error)}`,
        typeof code === 'string' ? { pluginCode: code } : {},
      );
    }
    const shape =
      typeof reply === 'object' && reply !== null && !Array.isArray(reply)
        ? (reply as Record<string, unknown>)
        : undefined;
    if (shape !== undefined && 'changeset' in shape) {
      const proposed = shape.changeset;
      if (!isChangesetShape(proposed)) {
        throw new ToolError(
          ToolErrorCodes.pluginFailed,
          `${tool.pluginName} gave back a change MCSuperMods cannot read.`,
        );
      }
      const planned = pluginChangeItems(
        scratch(),
        tool.pluginId,
        proposed,
        (kind) => session.registry.get(kind) !== undefined,
        (kind) => source.kindOwner(kind),
      );
      if (!planned.ok) {
        throw new ToolError(
          ToolErrorCodes.pluginRefused,
          `${tool.pluginName}'s change was not proposed: ${planned.reason}`,
        );
      }
      if (planned.writes.length > 0) {
        throw new ToolError(
          ToolErrorCodes.pluginRefused,
          `${tool.pluginName}'s change was not proposed: it writes over a picture or sound already in the mod, which the helper cannot propose yet.`,
        );
      }
      const added = changeset.add(
        ...planned.items.map(({ itemId: _id, accepted: _kept, problems: _found, ...item }) => ({
          ...item,
          source: tool.pluginName,
        })),
      );
      return {
        value: {
          proposed: added.length,
          itemIds: added.map((item) => item.itemId),
          message: pluginProposalMessage(tool.pluginName, added.length),
          ...pluginDataEnvelope(tool, { title: proposed.title }),
        },
      };
    }
    if (shape !== undefined && 'data' in shape) {
      return { value: pluginDataEnvelope(tool, shape.data) };
    }
    throw new ToolError(
      ToolErrorCodes.pluginFailed,
      `${tool.pluginName} gave back an answer MCSuperMods cannot read.`,
    );
  };

  return async (request, signal) => {
    const answer = (value: unknown, isError: boolean): AiToolResult => ({
      requestId: request.requestId,
      content: JSON.stringify(value),
      isError,
    });
    const failure = (code: string, message: string, details: Record<string, unknown> = {}) =>
      answer({ error: { code, message, ...details } }, true);
    if (isPluginToolName(request.name)) {
      const tool = options.plugins?.tools.find((entry) => entry.name === request.name);
      if (tool === undefined) {
        return failure(ToolErrorCodes.unknownTool, `Unknown tool ${JSON.stringify(request.name)}.`);
      }
      // Checked again here, before the plugin's worker sees anything.
      const issues = checkPluginToolInput(tool.inputSchema, request.input);
      if (issues.length > 0) {
        return failure(ToolErrorCodes.invalidInput, 'The input does not match the tool schema.', {
          issues,
        });
      }
      return queued(() => runPluginTool(tool, request.input, signal));
    }
    const more = options.more?.[request.name];
    if (more !== undefined) return queued(async () => ({ value: more(request.input) }));
    const parsed = parseToolInput(request.name, request.input);
    if (!parsed.ok) {
      return 'UNKNOWN_TOOL' in parsed.error
        ? failure(ToolErrorCodes.unknownTool, `Unknown tool ${JSON.stringify(request.name)}.`)
        : failure(ToolErrorCodes.invalidInput, 'The input does not match the tool schema.', {
            issues: parsed.error.INVALID_INPUT.map((issue) => ({
              path: issue.path.map(String).join('.'),
              message: issue.message,
            })),
          });
    }
    const handler = handlers[parsed.name] as (
      input: unknown,
      signal: AbortSignal,
    ) => Promise<ToolOutcome>;
    return queued(() => handler(parsed.input, signal));

    /** Runs `work` after the calls before it (see the module comment) and answers with it. */
    async function queued(work: () => Promise<ToolOutcome>): Promise<AiToolResult> {
      const previous = queue;
      const running = withSignal(async () => {
        await previous;
        if (signal.aborted) throw new ToolError(ToolErrorCodes.cancelled, 'cancelled');
        return work();
      }, signal);
      queue = running.then(
        () => undefined,
        () => undefined,
      );
      try {
        const outcome = await running;
        return answer(outcome.value, outcome.isError === true);
      } catch (error) {
        if (error instanceof ToolError) return failure(error.code, error.message, error.details);
        return failure(ToolErrorCodes.internal, messageOf(error));
      }
    }
  };
}
