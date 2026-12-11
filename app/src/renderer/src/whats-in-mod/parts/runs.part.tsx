/**
 * **What runs when** (ADR 0151 D9; B1249), a part of the page **What this mod does** found by the
 * page's parts registry (`parts/index.ts`'s glob of `*.part.tsx`, B1248): the mod's functions by
 * what starts them, as a tree (`liveviews/functions/starters.ts`): **When the world loads**,
 * **Every tick**, **When a player earns an advancement**, **When an enchantment works**, **When a
 * player presses a dialog button**, **When a command block runs it**, **Later**, **When another
 * function runs it** and **Nothing starts this**. Each function shows its first plain sentence
 * (the comment it starts with, else its first command in words, as the Command blocks tab says
 * them), **Open** (its element in the Function editor, with its plain frame and marks; a function
 * an MSM thing writes opens that thing) and **Run in Try it** (as the Function editor's).
 *
 * The graph is built in the live views worker (its `function_graph` lane, `functions/graph.ts`
 * over `@msm/sim`'s command reader) from the mod lowered in memory, as Try it lowers it; it is
 * read again each time the page's model is built, which is 300 ms after the mod last changed.
 *
 * Test ids: `whats-in-mod-runs` (with `data-state` and `data-ms`, the worker's time),
 * `whats-in-mod-runs-<group>`, `runs-node` (with `data-function` and `data-via`), `runs-open`,
 * `runs-try`, `runs-loop`, `runs-named-later`.
 *
 * @packageDocumentation
 */

import { type Element, type ElementRef, lowerProjectAsync, type Project } from '@msm/core';
import type { Json, Target } from '@msm/plugin-api';
import { useEffect, useMemo, useState } from 'react';
import { commandSentence } from '../../components/command-builder/sentence';
import { runInTryIt as runFunctionInTryIt } from '../../components/function-editor/run-in-tryit';
import { Button } from '../../components/ui/Button';
import { type LiveViewClient, sharedLiveViewClient } from '../../liveviews/client';
import { factsOf } from '../../liveviews/frame/live-data';
import {
  delayWords,
  type FunctionGraph,
  type FunctionGraphInput,
  functionWords,
  loopedFunctions,
  NAMED_AT_THE_TIME,
  RUNS_LANE,
  type RunsFunction,
  type RunsGroup,
  type RunsNode,
  runsTree,
} from '../../liveviews/functions/starters';
import type { ProjectSession } from '../../session/project-session';
import type { WhatsInModHost, WhatsInModPart, WhatsInModPartProps } from '.';

/** The element kind a function element has. */
const FUNCTION_KIND = 'minecraft:function';
/** The element kind whose command blocks the graph reads. */
const STRUCTURE_TEMPLATE_KIND = 'minecraft:structure_template';

/** How many of a group's functions show before **Show all**. */
export const RUNS_SHOWN = 40;

/** What a function opens: its element, or the MSM thing that wrote it. */
export interface RunsOwner {
  readonly ref: ElementRef;
  readonly madeBy: boolean;
}

/** What the part reads from the mod: the worker's input and what each function opens. */
export interface RunsSource {
  readonly input: FunctionGraphInput;
  /** By function id. */
  readonly owners: ReadonlyMap<string, RunsOwner>;
}

/** The data folders the graph reads, of a target's facts. */
function wantedFolders(target: Pick<Target, 'folders'>): string[] {
  const data = target.folders.data as Readonly<Partial<Record<string, string>>>;
  const folders = [data.function, data.advancement, data.enchantment, data.dialog];
  if (data.tags !== undefined && data.function !== undefined) {
    folders.push(`${data.tags}/${data.function}`);
  }
  return folders.filter((folder): folder is string => folder !== undefined);
}

const decoder = new TextDecoder();

/** The origins of an expansion, as `ExpandProjectResult` gives them. */
type Origins = ReadonlyMap<string, { readonly elementId: string; readonly elementKind?: string }>;

/**
 * The worker's input from a project lowered in memory, and what each function opens: the
 * function's own element when the saved mod has it, else the element that made it.
 */
export async function runsSourceOf(
  project: Project,
  lower: (
    project: Project,
    onLowered: (element: Element, files: readonly { path: string }[]) => void,
  ) => Promise<readonly { path: string; contents: Uint8Array | Json }[]>,
  target: Pick<Target, 'folders'>,
  saved: Project = project,
  origins?: Origins,
): Promise<RunsSource> {
  const madeBy = new Map<string, Element>();
  const files = await lower(project, (element, lowered) => {
    for (const file of lowered) if (!madeBy.has(file.path)) madeBy.set(file.path, element);
  });
  const folders = wantedFolders(target);
  const pattern = new RegExp(
    `^data/[a-z0-9_.-]+/(?:${folders.map((f) => f.replace(/[.]/g, '\\.')).join('|')})/`,
  );
  const text: Record<string, string> = {};
  for (const file of files) {
    if (!pattern.test(file.path)) continue;
    text[file.path] =
      file.contents instanceof Uint8Array
        ? decoder.decode(file.contents)
        : JSON.stringify(file.contents);
  }
  const templates: Record<string, unknown> = {};
  for (const namespace of project.namespaces) {
    for (const element of namespace.elements) {
      if (element.kind !== STRUCTURE_TEMPLATE_KIND) continue;
      const data = element.data as { block_entities?: unknown } | null;
      if (Array.isArray(data?.block_entities) && data.block_entities.length > 0) {
        templates[element.id] = { block_entities: data.block_entities };
      }
    }
  }

  // What each function opens.
  const savedKeys = new Set<string>();
  const kinds = new Map<string, string>();
  for (const namespace of saved.namespaces) {
    for (const element of namespace.elements) {
      savedKeys.add(`${element.kind} ${element.id}`);
      if (!kinds.has(element.id)) kinds.set(element.id, element.kind);
    }
  }
  const originOf = new Map<string, ElementRef>();
  for (const [key, origin] of origins ?? []) {
    const at = key.indexOf('#');
    const element = at < 0 ? key : key.slice(0, at);
    if (originOf.has(element)) continue;
    const kind = origin.elementKind ?? kinds.get(origin.elementId);
    if (kind !== undefined) originOf.set(element, { id: origin.elementId, kind });
  }
  const owners = new Map<string, RunsOwner>();
  const functionFolder = (target.folders.data as Readonly<Partial<Record<string, string>>>)
    .function;
  const functionPath = new RegExp(`^data/([a-z0-9_.-]+)/${functionFolder}/(.+)\\.mcfunction$`);
  for (const [path, element] of madeBy) {
    const match = functionPath.exec(path);
    if (match === null) continue;
    const id = `${match[1]}:${match[2]}`;
    const own = { id: element.id, kind: element.kind };
    if (savedKeys.has(`${element.kind} ${element.id}`)) {
      owners.set(id, { ref: own, madeBy: element.kind !== FUNCTION_KIND });
      continue;
    }
    const origin =
      originOf.get(`${element.kind} ${element.id}`) ?? originOf.get(element.id) ?? undefined;
    owners.set(
      id,
      origin === undefined ? { ref: own, madeBy: false } : { ref: origin, madeBy: true },
    );
  }
  return { input: { files: text, templates }, owners };
}

/** The window's way to the part's source: the expanded mod (the saved one without schemas). */
export async function sessionRunsSource(
  session: Pick<ProjectSession, 'expandedProject' | 'registry' | 'target'>,
  saved: Project,
): Promise<RunsSource> {
  let project = saved;
  let origins: Origins | undefined;
  try {
    const expansion = await session.expandedProject();
    project = expansion.project;
    origins = expansion.origins;
  } catch {
    // No schemas yet: the saved mod as it is, as the page's model does.
  }
  const target = session.target;
  return runsSourceOf(
    project,
    async (lowered, onLowered) =>
      (await lowerProjectAsync(lowered, session.registry, target, { onLowered })).files,
    target,
    saved,
    origins,
  );
}

/** A function's first plain sentence: its own comment, else its first command in words. */
export function functionSentence(fn: RunsFunction | undefined): string {
  if (fn === undefined) return '';
  if (fn.comment !== undefined) return /[.!?]$/.test(fn.comment) ? fn.comment : `${fn.comment}.`;
  if (fn.first === undefined) return 'Has no commands.';
  return commandSentence(fn.first);
}

/** How a node's parent starts it, in words, or `undefined` for a root. */
function relationWords(node: RunsNode): string | undefined {
  if (node.via === 'root') return undefined;
  const through =
    node.tag === undefined
      ? ''
      : ` (through the list ${functionWords(node.tag.replace(/^#/, ''))})`;
  return node.via === 'call'
    ? `Runs${through}`
    : `Later, after ${delayWords(node.delay)}${through}`;
}

/** What the tree's buttons do. */
interface RunsActions {
  readonly functions: ReadonlyMap<string, RunsFunction>;
  readonly owners: ReadonlyMap<string, RunsOwner>;
  readonly looped: ReadonlySet<string>;
  open(ref: ElementRef): void;
  runInTryIt(id: string): void;
}

function Node(props: { node: RunsNode; actions: RunsActions }) {
  const { node, actions } = props;
  const fn = actions.functions.get(node.id);
  const owner = actions.owners.get(node.id);
  const relation = relationWords(node);
  const name = functionWords(node.id);
  return (
    <li
      data-testid="runs-node"
      data-function={node.id}
      data-via={node.via}
      className="flex flex-col gap-1"
    >
      <div className="flex flex-wrap items-center gap-2 rounded border border-border bg-panel px-2 py-1">
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-sm">
            {relation !== undefined && <span className="text-muted">{relation}: </span>}
            <span className="font-medium">{name}</span>
          </span>
          {node.cause !== undefined && (
            <span className="text-sm" data-testid="runs-cause">
              {node.cause}
            </span>
          )}
          {node.loop ? (
            <span className="text-muted text-xs" data-testid="runs-loop">
              Runs {name} again, so these functions go round in a loop.
            </span>
          ) : (
            <>
              <span className="text-sm" data-testid="runs-sentence">
                {functionSentence(fn)}
              </span>
              {actions.looped.has(node.id) && node.via === 'root' && (
                <span className="text-muted text-xs" data-testid="runs-in-loop">
                  Part of a loop: it runs again through what it runs.
                </span>
              )}
              {node.shownAbove && (
                <span className="text-muted text-xs">What it runs is shown above.</span>
              )}
              {node.deeper && (
                <span className="text-muted text-xs">And more: open it to see what it runs.</span>
              )}
              {fn?.macro === true && (
                <span className="text-muted text-xs">
                  It takes values when it runs, so Run in Try it is in the Function editor.
                </span>
              )}
            </>
          )}
        </span>
        {!node.loop && owner !== undefined && (
          <Button
            data-testid="runs-open"
            data-kind={owner.ref.kind}
            onClick={() => actions.open(owner.ref)}
          >
            {owner.madeBy ? 'Open what made it' : 'Open'}
          </Button>
        )}
        {!node.loop && fn !== undefined && !fn.macro && (
          <Button data-testid="runs-try" onClick={() => actions.runInTryIt(node.id)}>
            Run in Try it
          </Button>
        )}
      </div>
      {(node.children.length > 0 || node.dynamic.length > 0) && (
        <ul className="m-0 ml-4 flex list-none flex-col gap-1 border-border border-l pl-2">
          {node.children.map((child, index) => (
            <Node key={`${child.id} ${child.line ?? 0} ${index}`} node={child} actions={actions} />
          ))}
          {node.dynamic.map((one) => (
            <li
              key={`${one.via} ${one.line}`}
              data-testid="runs-named-later"
              className="rounded border border-border border-dashed px-2 py-1 text-muted text-sm"
            >
              {one.via === 'call' ? NAMED_AT_THE_TIME : 'Schedules a function named at the time'}.
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

function Group(props: { group: RunsGroup; actions: RunsActions }) {
  const { group, actions } = props;
  const [all, setAll] = useState(false);
  const roots = all ? group.roots : group.roots.slice(0, RUNS_SHOWN);
  return (
    <section
      aria-label={group.label}
      data-testid={`whats-in-mod-runs-${group.key}`}
      className="flex flex-col gap-1"
    >
      <h4 className="font-medium text-sm">{group.label}</h4>
      <ul className="m-0 flex list-none flex-col gap-1 p-0">
        {roots.map((node, index) => (
          <Node key={`${node.id} ${index}`} node={node} actions={actions} />
        ))}
      </ul>
      {!all && group.roots.length > RUNS_SHOWN && (
        <Button className="self-start" onClick={() => setAll(true)}>
          Show all {group.roots.length.toLocaleString('en-GB')}
        </Button>
      )}
    </section>
  );
}

/** Where the part stands. */
type RunsState =
  | { readonly status: 'loading' }
  | {
      readonly status: 'ready';
      readonly graph: FunctionGraph;
      readonly owners: ReadonlyMap<string, RunsOwner>;
      readonly ms: number;
    }
  | { readonly status: 'error'; readonly message: string };

/** What {@link RunsView} reads of the page's host. */
export type RunsHost = Pick<WhatsInModHost, 'session' | 'project' | 'target' | 'open'>;

/** Props of {@link RunsView}. */
export interface RunsViewProps {
  readonly host: RunsHost;
  /** Read again when this changes (the page's model, built 300 ms after an edit). */
  readonly revision: unknown;
  /** The mod's functions and what they open (default: lowered from the window's session). */
  readonly source?: (host: RunsHost) => Promise<RunsSource>;
  /** The live views client (default: the one the app's views share). */
  readonly client?: LiveViewClient;
  /** Runs a function in Try it (default: the Function editor's Run in Try it). */
  readonly runInTryIt?: (id: string) => void;
}

/** The part's body. */
export function RunsView(props: RunsViewProps) {
  const { host, revision } = props;
  const client = props.client ?? sharedLiveViewClient();
  const source = props.source ?? ((one: RunsHost) => sessionRunsSource(one.session, one.project));
  const [state, setState] = useState<RunsState>({ status: 'loading' });

  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const facts = factsOf(host.project);
        if (facts === null) throw new Error('The mod’s Minecraft version is not known.');
        const found = await source(host);
        if (!live) return;
        const data = client.setData({ project: {}, vanilla: null, facts });
        const started = performance.now();
        const graph = await client.run(RUNS_LANE, data, {
          kind: 'function_graph',
          ...found.input,
        });
        if (!live || graph === null) return;
        setState({
          status: 'ready',
          graph,
          owners: found.owners,
          ms: Math.round(performance.now() - started),
        });
      } catch (error) {
        if (live) {
          setState({
            status: 'error',
            message: error instanceof Error ? error.message : String(error),
          });
        }
      }
    })();
    return () => {
      live = false;
    };
  }, [revision, host.session, client]);

  const groups = useMemo(() => (state.status === 'ready' ? runsTree(state.graph) : []), [state]);
  const actions = useMemo<RunsActions | null>(() => {
    if (state.status !== 'ready') return null;
    return {
      functions: new Map(state.graph.functions.map((fn) => [fn.id, fn])),
      owners: state.owners,
      looped: loopedFunctions(state.graph),
      open: (ref) => host.open(ref),
      runInTryIt: props.runInTryIt ?? ((id) => runFunctionInTryIt(id)),
    };
  }, [state, host, props.runInTryIt]);

  return (
    <div
      className="flex flex-col gap-3"
      data-testid="whats-in-mod-runs"
      data-state={state.status}
      data-ms={state.status === 'ready' ? state.ms : undefined}
    >
      {state.status === 'loading' && <p className="text-muted text-sm">Reading its functions…</p>}
      {state.status === 'error' && (
        <p className="text-muted text-sm" role="status">
          Its functions could not be read: {state.message}
        </p>
      )}
      {state.status === 'ready' && state.graph.functions.length === 0 && (
        <p className="text-sm" data-testid="whats-in-mod-runs-none">
          Nothing in this mod runs by itself: it has no functions.
        </p>
      )}
      {actions !== null &&
        groups.map((group) => <Group key={group.key} group={group} actions={actions} />)}
      {state.status === 'ready' && state.graph.missing.length > 0 && (
        <p className="text-muted text-xs" data-testid="whats-in-mod-runs-missing">
          {state.graph.missing.length === 1
            ? 'One line runs a function this mod does not have (Minecraft’s or another mod’s).'
            : `${state.graph.missing.length.toLocaleString('en-GB')} lines run functions this mod does not have (Minecraft’s or another mod’s).`}
        </p>
      )}
    </div>
  );
}

function Runs({ model, host }: WhatsInModPartProps) {
  return <RunsView host={host} revision={model} />;
}

/** Whether a mod has anything that can hold or start a function (else the part is left out). */
export function mayRunFunctions(project: Pick<Project, 'namespaces'>): boolean {
  return project.namespaces.some((namespace) =>
    namespace.elements.some(
      (element) => !element.kind.startsWith('minecraft:') || isFunctionish(element.kind),
    ),
  );
}

/** Minecraft's kinds that are or start functions. */
function isFunctionish(kind: string): boolean {
  return (
    kind === FUNCTION_KIND ||
    kind === 'minecraft:tag/function' ||
    kind === 'minecraft:advancement' ||
    kind === 'minecraft:enchantment' ||
    kind === 'minecraft:dialog' ||
    kind === STRUCTURE_TEMPLATE_KIND
  );
}

export const part: WhatsInModPart = {
  id: 'runs',
  order: 30,
  title: 'What runs when',
  shows: (_model, host) => mayRunFunctions(host.project),
  Part: Runs,
};
