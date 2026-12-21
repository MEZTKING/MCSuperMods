/**
 * The Form tab: a `SchemaForm` over the selected element, with the kind's hidden paths, the
 * element's live problems and project completions. Studios are chosen through the Studio
 * registry (`studio-registry.ts`): the built-in ones here route language files
 * (`LangStudio`), pack metadata (`PackSettings`), functions (`FunctionEditor`), recipes of the
 * common types (`RecipeStudio`, with the shared **Every setting** below it) and tags
 * (`TagStudio`); area Studios come from `studios/<area>/studios.tsx`. Each built-in Studio but
 * the function editor names its common sections (ADR 0148 D1, B1194); the language, pack and
 * tag Studios are chunks of their own (out of the first paint). Edits go to
 * `session.setElementValue`, so the Raw JSON tab stays in sync.
 *
 * @packageDocumentation
 */

import type { Element, Json, Problem, Project } from '@msm/core';
import type { ElementKind } from '@msm/plugin-api';
import type { SchemaNode } from '@msm/schemas';
import { builtInTargets } from '@msm/targets';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MoreOptions } from '../components/ui/MoreOptions';
import { type ChangeOptions, type FormProblem, SchemaForm, type SchemaFormHandle } from '../forms';
import { literalChoices, resolveNode, structShape } from '../forms/schema-utils';
import { BedrockOnlyOf } from './bedrock/studios';
import { createCompletionSource } from './completions';
import {
  type CompleteFunction,
  FunctionEditor,
  type FunctionFocus,
  type FunctionProblem,
} from './FunctionEditor';
import { CommonSectionsContext } from './plain';
import { type PlainThings, PlainThingsContext } from './plain-things';
import { sectionEntriesFor, viewSectionsFor } from './plugin/plugin-studio-host';
import { usePluginStudioData } from './plugin/use-plugin-studio-data';
import { RECIPE_GRID_COALESCE, RecipeStudio, recipeLayout } from './RecipeStudio';
import { DISCOVERED_STUDIOS, mergeStudios, studioFor } from './studio-registry';
import type { StudioEntry, StudioProps } from './types';
import type { SchemaContextState } from './use-schema-context';

/** The language file Studio, a chunk of its own (ADR 0148 D9: new Studio code out of first paint). */
const LangStudio = lazy(() =>
  import('./LangStudio').then((module) => ({ default: module.LangStudio })),
);
/** Pack settings, a chunk of its own. */
const PackSettings = lazy(() =>
  import('./PackSettings').then((module) => ({ default: module.PackSettings })),
);
/** The Tag Studio, a chunk of its own. */
const TagStudio = lazy(() =>
  import('./TagStudio').then((module) => ({ default: module.TagStudio })),
);

/** What a built-in Studio shows while its chunk loads. */
const STUDIO_LOADING = <p className="px-2 text-muted text-sm">Loading…</p>;

/** The kinds with their own Studio. */
export const RECIPE_KIND = 'minecraft:recipe';
export const FUNCTION_KIND = 'minecraft:function';
const TAG_KIND_PREFIX = 'minecraft:tag/';

/** Props of {@link ElementForm}. */
export interface ElementFormProps {
  project: Project;
  element: Element;
  kind: ElementKind | undefined;
  /** The element's live problems. */
  problems: readonly Problem[];
  schema: SchemaContextState;
  /** Applies one edit to the element. */
  onChange(pointer: string, value: Json | undefined, options?: ChangeOptions): void;
  /** The field the UI asked to focus (from the Problems panel), or `null`. */
  focusPointer: string | null;
  /** UTF-16 offset within the function line at {@link focusPointer} to put the caret at. */
  focusColumn?: number | undefined;
  /** Called once the form has handled {@link focusPointer}. */
  onFocused(): void;
  /** Completions for the function editor (the source and the caret offset). */
  complete?: CompleteFunction | undefined;
}

function recipeType(data: Json): Json | undefined {
  return typeof data === 'object' && data !== null && !Array.isArray(data) ? data.type : undefined;
}

/** `data.lines` when it is a list of strings, else `undefined` (the schema form shows it). */
function functionLinesOf(data: Json): string[] | undefined {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return undefined;
  const lines = data.lines;
  if (!Array.isArray(lines) || !lines.every((line) => typeof line === 'string')) return undefined;
  return lines as string[];
}

/** Maps session problems to the form's problem shape. */
export function formProblems(problems: readonly Problem[]): FormProblem[] {
  return problems.map((problem) => ({
    path: problem.path ?? '',
    message: problem.message,
    severity: problem.severity === 'error' ? 'error' : 'warning',
  }));
}

const EMPTY_HIDDEN: readonly string[] = [];

/** Maps session problems to the function editor's shape (`/lines/<n>` plus `range`). */
export function functionProblems(problems: readonly Problem[]): FunctionProblem[] {
  return problems.map((problem) => ({
    path: problem.path ?? '',
    message: problem.message,
    severity: problem.severity,
    range: problem.range,
  }));
}

const LINE_POINTER = /^\/lines\/(\d+)(?:\/|$)/;

/** The function line a pointer addresses (`/lines/<n>`), or `null`. */
export function focusedLine(pointer: string | null): FunctionFocus | null {
  if (pointer === null) return null;
  const match = LINE_POINTER.exec(pointer);
  return match === null ? null : { line: Number(match[1]) };
}

/**
 * The `category` values the schema allows for a recipe's current `type`: the enum or literal
 * union of the `category` field of the member the type selects. Empty when there is none.
 */
export function recipeCategories(node: SchemaNode, data: Json): string[] {
  const root = resolveNode(node);
  if (root.kind !== 'struct' && root.kind !== 'dispatcher') return [];
  const field = structShape(root, data).fields.find((entry) => entry.key === 'category');
  if (field === undefined) return [];
  const type = resolveNode(field.type);
  if (type.kind === 'enum') return type.values.map((entry) => String(entry.value));
  if (type.kind === 'union') {
    return (literalChoices(type) ?? []).filter(
      (value): value is string => typeof value === 'string',
    );
  }
  return [];
}

const NO_KEYS: readonly string[] = [];

/**
 * Gives each gesture of a Studio's `coalesceKeys` its own coalescing key (the recipe grid,
 * for example, reports `pattern` and `key` with the same key synchronously, so they merge
 * into one undo step); the nonce keeps the next gesture (even within the stack's coalescing
 * window) a separate step.
 */
function useGestureCoalesce(
  keys: readonly string[],
): (options: ChangeOptions | undefined) => ChangeOptions | undefined {
  const gesture = useRef<string | null>(null);
  const counter = useRef(0);
  return useCallback(
    (options) => {
      const key = options?.coalesce;
      if (key === undefined || !keys.includes(key)) return options;
      if (gesture.current === null) {
        counter.current += 1;
        gesture.current = `${key}:${counter.current}`;
        queueMicrotask(() => {
          gesture.current = null;
        });
      }
      return { ...options, coalesce: gesture.current };
    },
    [keys],
  );
}

/** The function editor with problem focus by line (`/lines/<n>`) and column. */
function FunctionStudio(props: StudioProps) {
  const { focusPointer, onFocused } = props;
  const lines = functionLinesOf(props.element.data) ?? [];
  const lineFocus = focusedLine(focusPointer);
  // A function problem that is not line-addressed has nothing to focus.
  useEffect(() => {
    if (focusPointer !== null && lineFocus === null) onFocused();
  }, [focusPointer, lineFocus, onFocused]);
  const [functionFocus, setFunctionFocus] = useState<FunctionFocus | null>(null);
  const focusColumn = props.focusColumn;
  const focusKey = lineFocus === null ? null : `${lineFocus.line}:${focusColumn ?? 0}`;
  useEffect(() => {
    if (focusKey === null) return;
    const [line = 0, column = 0] = focusKey.split(':').map(Number);
    setFunctionFocus(column === 0 ? { line } : { line, column });
  }, [focusKey]);
  const functionFocused = useCallback(() => {
    setFunctionFocus(null);
    onFocused();
  }, [onFocused]);
  return (
    <FunctionEditor
      // Keyed by element so a pending edit is flushed to the right element on switch.
      key={props.element.id}
      lines={lines}
      onChange={props.onChange}
      problems={functionProblems(props.sessionProblems)}
      {...(props.complete === undefined ? {} : { complete: props.complete })}
      focusLine={functionFocus}
      onFocused={functionFocused}
      functionId={props.element.id}
    />
  );
}

/** The built-in Studios, in priority order (before the area Studios). */
export const BUILT_IN_STUDIOS: readonly StudioEntry[] = Object.freeze([
  {
    id: 'msm.lang',
    kindId: 'minecraft:lang',
    // B1194: the names by thing; the keys, the search and the whole map in More options.
    common: ['lang-names'],
    handlesFocus: true,
    component: (props: StudioProps) => (
      <Suspense fallback={STUDIO_LOADING}>
        <LangStudio
          formRef={props.formRef}
          element={props.element}
          node={props.node}
          problems={props.problems}
          completions={props.completions}
          onChange={props.onChange}
          focusPointer={props.focusPointer}
          onFocused={props.onFocused}
        />
      </Suspense>
    ),
  },
  {
    id: 'msm.pack-settings',
    kindId: 'minecraft:pack_mcmeta',
    // B1194: the name, description and picture, and the version in words.
    common: ['pack-about', 'pack-version'],
    handlesFocus: true,
    component: (props: StudioProps) => (
      <Suspense fallback={STUDIO_LOADING}>
        <PackSettings
          target={props.context.target}
          project={props.project}
          element={props.element}
          onChange={props.onChange}
          problems={props.problems}
          formRef={props.formRef}
          focusPointer={props.focusPointer}
          onFocused={props.onFocused}
        >
          {props.form}
        </PackSettings>
      </Suspense>
    ),
  },
  {
    id: 'msm.function',
    kindId: FUNCTION_KIND,
    matches: (element: Element) => functionLinesOf(element.data) !== undefined,
    component: FunctionStudio,
    handlesFocus: true,
  },
  {
    id: 'msm.recipe',
    kindId: RECIPE_KIND,
    matches: (element: Element) => recipeLayout(recipeType(element.data)) !== undefined,
    coalesceKeys: [RECIPE_GRID_COALESCE],
    // B1194: the grid (or the ingredients, or the cooking) and the result; the recipe book in
    // More options, and the whole form in the shared Every setting.
    common: [
      'recipe-grid-section',
      'recipe-ingredients-section',
      'recipe-cooking-section',
      'recipe-result-section',
    ],
    component: (props: StudioProps) => (
      <RecipeStudio
        key={props.element.id}
        data={props.element.data}
        onChange={props.onChange}
        completions={props.completions}
        problems={props.problems}
        categories={recipeCategories(props.node, props.element.data)}
      />
    ),
  },
  {
    id: 'msm.tag',
    matches: (element: Element) => element.kind.startsWith(TAG_KIND_PREFIX),
    // B1194: the members by name and Everything in it; ids, Replace and Optional in More options.
    common: ['tag-studio-members', 'tag-studio-live'],
    component: (props: StudioProps) => (
      <Suspense fallback={STUDIO_LOADING}>
        <TagStudio
          key={props.element.id}
          data={props.element.data}
          registry={props.element.kind.slice(TAG_KIND_PREFIX.length)}
          onChange={props.onChange}
          suggest={props.suggest}
          problems={props.problems}
          live={{
            project: props.project,
            element: props.element,
            mcVersion: props.target.mcVersion,
            registryIds: props.context
              .registries(props.project, props.element.kind)
              .ids(props.element.kind.slice(TAG_KIND_PREFIX.length)),
          }}
        />
      </Suspense>
    ),
  },
] satisfies StudioEntry[]);

/**
 * The Studios that show the kind's whole list of settings themselves (no "Every setting"): the
 * language file and pack settings in their More options, the function as its lines, a tag as
 * its list. The Recipe Studio takes the shared one (ADR 0148 D1).
 */
const SHOWS_OWN_FORM: ReadonlySet<string> = new Set([
  'msm.lang',
  'msm.pack-settings',
  'msm.function',
  'msm.tag',
]);

/**
 * The banner of a world an old Make a world flow wrote (ADR 0139 D8; B925 part 2), from a chunk
 * of its own (the recogniser is never in the first paint).
 */
const FlowWorldBanner = lazy(() =>
  import('./worldgen/MadeByDesign').then((module) => ({ default: module.FlowWorldBanner })),
);

/** The kinds of such a world's elements (`flow-world.ts` `FLOW_WORLD_KINDS`). */
const FLOW_WORLD_KINDS: ReadonlySet<string> = new Set([
  'minecraft:worldgen/world_preset',
  'minecraft:worldgen/noise_settings',
  'minecraft:worldgen/density_function',
  'minecraft:worldgen/noise',
  'minecraft:dimension_type',
]);

/** The plugins' data sections (ADR 0137 D2 `studioSections`, B850), from a chunk of their own. */
const PluginSections = lazy(() => import('./plugin/LayoutSection'));

/**
 * The kinds whose Studio (or schema form) ends with **More options > Bedrock only** in a mod made
 * for Bedrock or for both (ADR 0160 D4, B1446); the block, item and mob Studios draw their own.
 */
const BEDROCK_ONLY_KINDS: ReadonlySet<string> = new Set([
  'minecraft:recipe',
  'minecraft:loot_table',
  'minecraft:function',
]);

/** No section in the main area: Bedrock only stands folded under its More options. */
const NO_COMMON_SECTIONS: ReadonlySet<string> = new Set();

/** The built-in Studios, then the discovered area Studios. */
const ALL_STUDIOS: readonly StudioEntry[] = mergeStudios(BUILT_IN_STUDIOS, DISCOVERED_STUDIOS);

/** The Form tab content for one element. */
export function ElementForm(props: ElementFormProps & { studios?: readonly StudioEntry[] }) {
  const { project, element, kind, schema, focusPointer, onFocused } = props;
  const formRef = useRef<SchemaFormHandle>(null);
  const studios = props.studios ?? ALL_STUDIOS;
  // The plugins' layouts and sections (B850): the Studio choice and the section slot follow them.
  const pluginStudios = usePluginStudioData();
  const sectionEntries = useMemo(
    () => sectionEntriesFor(pluginStudios, element.kind),
    [pluginStudios, element.kind],
  );
  const viewSectionEntries = useMemo(
    () => viewSectionsFor(pluginStudios, element.kind),
    [pluginStudios, element.kind],
  );

  const node = useMemo<SchemaNode | Error | null>(() => {
    if (schema.status !== 'ready' || kind === undefined) return null;
    try {
      return schema.context.schemaIndex.resolveSchemaRef(kind.schema);
    } catch (error) {
      return error instanceof Error ? error : new Error(String(error));
    }
  }, [schema, kind]);

  // The kind-aware view: project sound keys are sound events in MSM kinds (ADR 0057 D3).
  const registries =
    schema.status === 'ready' ? schema.context.registries(project, element.kind) : null;
  const completions = useMemo(
    () => createCompletionSource(project, registries),
    [project, registries],
  );
  const problems = useMemo(() => formProblems(props.problems), [props.problems]);
  const studio = kind === undefined ? undefined : studioFor(element, kind, studios);
  // The sections of the main area; the others show their title and a More options (ADR 0130 D3).
  const commonList = studio?.common;
  const commonSections = useMemo(
    () => (commonList !== undefined ? new Set(commonList) : null),
    [commonList],
  );
  const onChange = props.onChange;
  const withGesture = useGestureCoalesce(studio?.coalesceKeys ?? NO_KEYS);
  const change = useCallback(
    (pointer: string, value: Json | undefined, options?: ChangeOptions) => {
      const effective = withGesture(options);
      if (effective === undefined) onChange(pointer, value);
      else onChange(pointer, value, effective);
    },
    [onChange, withGesture],
  );
  const suggest = useCallback(
    (registry: string, prefix: string) => completions.suggest(registry, prefix),
    [completions],
  );
  // The plain id fields pick things by name from these (ADR 0130 D2).
  const texturesFolder =
    schema.status === 'ready' ? schema.context.target.folders.resource.textures : 'textures';
  const plainThings = useMemo<PlainThings | null>(
    () => (registries !== null ? { project, registries, texturesFolder } : null),
    [project, registries, texturesFolder],
  );

  const studioFocuses = studio?.handlesFocus === true;
  const ready = node !== null && !(node instanceof Error);
  useEffect(() => {
    if (!ready || focusPointer === null || studioFocuses) return;
    const form = formRef.current;
    if (form === null) return;
    void form.focusPointer(focusPointer).finally(onFocused);
  }, [ready, focusPointer, onFocused, studioFocuses]);

  if (kind === undefined) {
    return (
      <p className="text-muted">
        No plugin provides the kind <code className="font-mono">{element.kind}</code>; edit it as
        raw JSON.
      </p>
    );
  }
  if (schema.status === 'failed') {
    return (
      <p role="alert" className="text-error">
        The schemas could not be loaded, so the form is unavailable: {schema.message}
      </p>
    );
  }
  if (node === null || schema.status !== 'ready') {
    return <p className="text-muted">Loading the schema…</p>;
  }
  if (node instanceof Error) {
    const target = schema.context.target;
    if (newerOnly(kind.id, target.folders.dataSince)) {
      return (
        <p role="status" className="text-warning" data-testid="element-form-newer-only">
          Minecraft {target.mcVersion} does not have this: it is new in a later version, so it has
          no settings here and is left out of the mod. Move your mod to a newer Minecraft with File,
          Move to another Minecraft version… to edit it.
        </p>
      );
    }
    return (
      <p role="alert" className="text-error">
        The schema {kind.schema} is not available for this target: {node.message}
      </p>
    );
  }

  const form = (
    <SchemaForm
      ref={formRef}
      node={node}
      value={element.data}
      onChange={change}
      problems={problems}
      hiddenPaths={kind.hiddenPaths ?? EMPTY_HIDDEN}
      completions={completions}
      rootLabel={element.id}
    />
  );

  // The section slot (ADR 0137 D2 `studioSections`, B850): the plugins' sections on this kind, at
  // the end of the Studio and above Every setting. This is the one place they are drawn: the
  // data sections (Tier 1), then the coded ones (Tier 3, B852).
  const pluginSections =
    sectionEntries.length === 0 && viewSectionEntries.length === 0 ? null : (
      <Suspense fallback={null}>
        <PluginSections
          project={project}
          element={element}
          node={node}
          target={schema.context.target}
          onChange={change}
          setPluginValue={pluginStudios.setPluginValue}
          entries={sectionEntries}
          viewEntries={viewSectionEntries}
        />
      </Suspense>
    );

  const target = schema.context.target;
  const bedrockOnly = BEDROCK_ONLY_KINDS.has(element.kind) ? (
    <CommonSectionsContext.Provider value={NO_COMMON_SECTIONS}>
      <BedrockOnlyOf project={project} element={element} targetId={target.id} />
    </CommonSectionsContext.Provider>
  ) : null;
  const flowBanner =
    FLOW_WORLD_KINDS.has(element.kind) && target.worldgen?.designer !== undefined ? (
      <Suspense fallback={null}>
        <FlowWorldBanner project={project} element={element} target={target} />
      </Suspense>
    ) : null;

  if (studio === undefined) {
    // The schema form's id fields pick things by name here too (ADR 0148 D2, B1195's note).
    return (
      <PlainThingsContext.Provider value={plainThings}>
        {flowBanner}
        <div data-testid="schema-form">{form}</div>
        {bedrockOnly}
        {pluginSections}
      </PlainThingsContext.Provider>
    );
  }
  const Studio = studio.component;
  // Every setting of the kind in one list (ADR 0130 D3: before it, a Studio's "Advanced (all
  // fields)"), for Studios that do not show the list themselves.
  const everySetting = SHOWS_OWN_FORM.has(studio.id) ? null : (
    <section
      aria-label="Every setting"
      data-testid="every-setting"
      className="mt-2 flex flex-col gap-2 border-border border-t pt-2"
    >
      <h3 className="font-medium text-sm">Every setting</h3>
      <p className="text-muted text-xs">
        Everything this thing has in one list, the rare settings too.
      </p>
      <div className="pl-2">
        <MoreOptions storageKey="every-setting" label="Show every setting" autoOpen={false}>
          <div data-testid="schema-form">
            <SchemaForm
              node={node}
              value={element.data}
              onChange={change}
              problems={problems}
              hiddenPaths={kind.hiddenPaths ?? EMPTY_HIDDEN}
              completions={completions}
              rootLabel={element.id}
            />
          </div>
        </MoreOptions>
      </div>
    </section>
  );
  return (
    <CommonSectionsContext.Provider value={commonSections}>
      <PlainThingsContext.Provider value={plainThings}>
        {flowBanner}
        <Studio
          project={project}
          element={element}
          kind={kind}
          node={node}
          context={schema.context}
          target={schema.context.target}
          problems={problems}
          sessionProblems={props.problems}
          completions={completions}
          suggest={suggest}
          onChange={change}
          form={form}
          formRef={formRef}
          focusPointer={focusPointer}
          focusColumn={props.focusColumn}
          onFocused={onFocused}
          complete={props.complete}
        />
        {bedrockOnly}
        {pluginSections}
        {everySetting}
      </PlainThingsContext.Provider>
    </CommonSectionsContext.Provider>
  );
}

/**
 * Whether a `minecraft:` data kind's folder is one some built-in target has only from a version
 * on (`folders.dataSince`, plugin API 1.49.0) and the target in hand lacks (B1212): its schema is
 * missing there by design, so the form says so in words.
 */
function newerOnly(
  kindId: string,
  here: Readonly<Record<string, string | undefined>> | undefined,
): boolean {
  if (!kindId.startsWith('minecraft:')) return false;
  const key = kindId.slice('minecraft:'.length);
  if (here?.[key] !== undefined) return false;
  const since = (bundle: (typeof builtInTargets)[number]) =>
    bundle.target.folders.dataSince as Readonly<Record<string, string | undefined>> | undefined;
  return builtInTargets.some((bundle) => since(bundle)?.[key] !== undefined);
}
