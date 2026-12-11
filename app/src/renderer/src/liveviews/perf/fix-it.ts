/**
 * **Fix it** for Will it slow the game? (ADR 0154 D6, B1292): the three safe rewrites, each
 * worked out first ({@link perfFixFor}, which the page shows before anything changes) and then
 * applied as one undo step ({@link applyPerfFix}, through the session's `applyChangeset`):
 *
 * - `perf.all-entities` on a line whose function names one kind elsewhere: **Add type=<kind>**
 *   to the line's `@e`.
 * - `perf.schedule-every-tick` on a line that only schedules a function a tick later: **Run it
 *   every tick instead**, the function put in `#minecraft:tick` and the line taken out.
 * - `perf.long-tick` and `perf.execute-as-all` in a function of `#minecraft:tick`: **Run it every
 *   second instead**, the line moved into a new function `<function>_every_second` that the tick
 *   function runs when its counter reaches 20 ticks; the counter's scoreboard is made in the
 *   mod's load function (made, and put in `#minecraft:load`, when there is none).
 *
 * Only the project's own functions are changed: a function the Rules or another part of MSM made
 * has no fix (its finding points to the rule, D6). A finding whose line no longer reads as it did
 * has none either. Everything else is a suggestion in words.
 *
 * @packageDocumentation
 */

import type { Element, Json, Project, ResourceLocation } from '@msm/core';
import type { PerfFinding } from '@msm/sim';
import type { ChangeItem, NewChangeItem } from '../../changeset/changeset';

/** The kinds the fixes change. */
const FUNCTION_KIND = 'minecraft:function';
const FUNCTION_TAG_KIND = 'minecraft:tag/function';
/** The function tags of Minecraft that run functions every tick and at load. */
export const TICK_TAG = 'minecraft:tick';
export const LOAD_TAG = 'minecraft:load';

/** Ticks between runs for **Run it every second instead** (20 ticks a second). */
export const EVERY_SECOND_TICKS = 20;

/** Which of the three rewrites. */
export type PerfFixKind = 'add-type' | 'move-to-tick' | 'every-second';

/** One element a fix changes, before and after, for the page to show first. */
export interface PerfFixChange {
  readonly elementId: string;
  readonly kind: string;
  /** Its lines (a function) or values (a tag) now; `null` when the fix makes it. */
  readonly before: readonly string[] | null;
  /** Its lines or values after the fix. */
  readonly after: readonly string[];
}

/** A worked-out fix. */
export interface PerfFix {
  readonly kind: PerfFixKind;
  /** The button's words, and the undo step's label. */
  readonly label: string;
  /** What it does, in a sentence, shown with the changes before it is applied. */
  readonly summary: string;
  readonly changes: readonly PerfFixChange[];
  /** The changeset items that make it. */
  readonly items: readonly NewChangeItem[];
}

/** The part of the session a fix needs. */
export interface PerfFixSession {
  applyChangeset(items: readonly ChangeItem[], label: string): Promise<unknown>;
}

type JsonObject = { [key: string]: Json };

const asObject = (value: Json | undefined): JsonObject | undefined =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? value : undefined;

const elementsOf = (project: Project): Element[] =>
  project.namespaces.flatMap((namespace) => namespace.elements);

const findOf = (project: Project, kind: string, id: string): Element | undefined =>
  elementsOf(project).find((element) => element.kind === kind && element.id === id);

/** A function element's lines, or `undefined` when its data has none. */
function linesOf(element: Element | undefined): string[] | undefined {
  const lines = asObject(element?.data)?.lines;
  return Array.isArray(lines) && lines.every((line) => typeof line === 'string')
    ? (lines as string[])
    : undefined;
}

/** A function tag's members as ids (`"ns:id"` or `{ "id": "ns:id" }`). */
function tagIds(element: Element | undefined): string[] {
  const values = asObject(element?.data)?.values;
  if (!Array.isArray(values)) return [];
  return values.flatMap((value) => {
    const id = typeof value === 'string' ? value : asObject(value)?.id;
    return typeof id === 'string' ? [id] : [];
  });
}

/** The project's own function of `finding` with its lines, when the line still reads as found. */
function ownLine(
  project: Project,
  finding: PerfFinding,
): { element: Element; lines: string[]; index: number } | null {
  const element = findOf(project, FUNCTION_KIND, finding.function);
  const lines = linesOf(element);
  const index = finding.line - 1;
  if (element === undefined || lines === undefined) return null;
  const line = lines[index];
  // A macro line (`$`) is never rewritten: its values come only when it runs.
  if (line === undefined || line.trimStart().startsWith('$')) return null;
  if (line.trim() !== finding.text.trim()) return null;
  return { element, lines, index };
}

const update = (element: Element, data: Json): NewChangeItem => ({
  op: 'update',
  elementId: element.id,
  kind: element.kind,
  before: element.data,
  after: data,
});

const create = (id: string, kind: string, data: Json): NewChangeItem => ({
  op: 'create',
  elementId: id as ResourceLocation,
  kind,
  after: data,
});

/** The change of a function's lines. */
function linesChange(element: Element, lines: readonly string[]): [PerfFixChange, NewChangeItem] {
  return [
    { elementId: element.id, kind: FUNCTION_KIND, before: linesOf(element) ?? [], after: lines },
    update(element, { ...asObject(element.data), lines: [...lines] }),
  ];
}

/** A function tag with `id` added: made when the project has none, else its values extended. */
function tagWith(project: Project, tag: string, id: string): [PerfFixChange, NewChangeItem] | null {
  const element = findOf(project, FUNCTION_TAG_KIND, tag);
  if (element === undefined) {
    return [
      { elementId: tag, kind: FUNCTION_TAG_KIND, before: null, after: [id] },
      create(tag, FUNCTION_TAG_KIND, { values: [id] }),
    ];
  }
  const ids = tagIds(element);
  if (ids.includes(id)) return null;
  const data = asObject(element.data) ?? {};
  const values = Array.isArray(data.values) ? data.values : [];
  return [
    { elementId: tag, kind: FUNCTION_TAG_KIND, before: ids, after: [...ids, id] },
    update(element, { ...data, values: [...values, id] }),
  ];
}

/** Puts `pairs` into the fix's lists. */
function fix(
  kind: PerfFixKind,
  label: string,
  summary: string,
  pairs: readonly ([PerfFixChange, NewChangeItem] | null)[],
): PerfFix {
  const present = pairs.filter((pair): pair is [PerfFixChange, NewChangeItem] => pair !== null);
  return {
    kind,
    label,
    summary,
    changes: present.map(([change]) => change),
    items: present.map(([, item]) => item),
  };
}

// ---------------------------------------------------------------------------------------------
// Add type=<kind>.

/**
 * `line` with `type=<kind>` added to the selector written `selector`: `@e` becomes
 * `@e[type=<kind>]`, `@e[tag=a]` becomes `@e[tag=a,type=<kind>]`; `null` when it is not there.
 */
export function withEntityType(line: string, selector: string, kind: string): string | null {
  let from = 0;
  for (;;) {
    const at = line.indexOf(selector, from);
    if (at < 0) return null;
    const after = line[at + selector.length];
    // A bare `@e` must not be the start of a longer selector (`@e[...]`).
    if (selector === '@e' && after === '[') {
      from = at + 1;
      continue;
    }
    const inner = selector === '@e' ? '' : selector.slice(3, -1).trim();
    const narrowed = `@e[${inner === '' ? '' : `${inner},`}type=${kind}]`;
    return `${line.slice(0, at)}${narrowed}${line.slice(at + selector.length)}`;
  }
}

function addTypeFix(project: Project, finding: PerfFinding): PerfFix | null {
  const kind = finding.names?.kind;
  const selector = finding.names?.selector;
  if (kind === undefined || selector === undefined || !selector.startsWith('@e')) return null;
  const own = ownLine(project, finding);
  if (own === null) return null;
  const line = own.lines[own.index] as string;
  const rewritten = withEntityType(line, selector, kind);
  if (rewritten === null) return null;
  const lines = own.lines.map((text, index) => (index === own.index ? rewritten : text));
  return fix(
    'add-type',
    `Add type=${kind}`,
    `This line then looks only at ${kind}, the kind the function already names, instead of every entity.`,
    [linesChange(own.element, lines)],
  );
}

// ---------------------------------------------------------------------------------------------
// Run it every tick instead.

/** `schedule function <id> <time> [append|replace]` alone on a line. */
const BARE_SCHEDULE =
  /^schedule function ([a-z0-9_.-]+:[a-z0-9_./-]+) \S+(?: (?:append|replace))?$/;

/** Whether a line before `index` may end the function, so the line after it may not run. */
const returnsBefore = (lines: readonly string[], index: number): boolean =>
  lines.slice(0, index).some((line) => /(^|\srun\s)return(\s|$)/.test(line.trim()));

function moveToTickFix(project: Project, finding: PerfFinding): PerfFix | null {
  const scheduled = finding.names?.scheduled;
  if (scheduled === undefined) return null;
  const own = ownLine(project, finding);
  if (own === null || returnsBefore(own.lines, own.index)) return null;
  const match = BARE_SCHEDULE.exec((own.lines[own.index] as string).trim());
  if (match === null || match[1] !== scheduled) return null;
  // It must already run every tick: from a tick function, or a loop started at load.
  const ticking = tagIds(findOf(project, FUNCTION_TAG_KIND, TICK_TAG));
  const loading = tagIds(findOf(project, FUNCTION_TAG_KIND, LOAD_TAG));
  const selfLoop = scheduled === finding.function;
  const runs =
    finding.rate === 'every-tick' ||
    ticking.includes(finding.function) ||
    (selfLoop && loading.includes(finding.function));
  if (!runs) return null;
  const lines = own.lines.filter((_, index) => index !== own.index);
  return fix(
    'move-to-tick',
    'Run it every tick instead',
    `${scheduled} goes into Minecraft's list of functions run every tick (#minecraft:tick), and this schedule line comes out.`,
    [linesChange(own.element, lines), tagWith(project, TICK_TAG, scheduled)],
  );
}

// ---------------------------------------------------------------------------------------------
// Run it every second instead.

/** The first id from `base`, `base_2`, ... no function of the project has. */
function freeFunctionId(project: Project, base: string): string {
  if (findOf(project, FUNCTION_KIND, base) === undefined) return base;
  for (let n = 2; ; n++) {
    const id = `${base}_${n}`;
    if (findOf(project, FUNCTION_KIND, id) === undefined) return id;
  }
}

/** The counter's names: one scoreboard a namespace, one holder a tick function. */
export function everySecondNames(functionId: string): {
  readonly objective: string;
  readonly holder: string;
  readonly runs: string;
} {
  const colon = functionId.indexOf(':');
  const namespace = functionId.slice(0, colon);
  const path = functionId.slice(colon + 1);
  return {
    objective: `${namespace}.every_second`,
    holder: `#${path.replaceAll('/', '_')}`,
    runs: `${functionId}_every_second`,
  };
}

function everySecondFix(project: Project, finding: PerfFinding): PerfFix | null {
  const own = ownLine(project, finding);
  if (own === null) return null;
  // Only a function Minecraft runs every tick itself: a counter in one called once per entity
  // would count those calls, not ticks.
  if (!tagIds(findOf(project, FUNCTION_TAG_KIND, TICK_TAG)).includes(finding.function)) return null;
  if (returnsBefore(own.lines, own.index)) return null;
  const { objective, holder, runs } = everySecondNames(finding.function);
  const moved = own.lines[own.index] as string;
  const callOf = (id: string): string =>
    `execute if score ${holder} ${objective} matches ${EVERY_SECOND_TICKS}.. run function ${id}`;
  const count = `scoreboard players add ${holder} ${objective} 1`;
  const reset = `scoreboard players set ${holder} ${objective} 0`;
  const make = `scoreboard objectives add ${objective} dummy`;

  const pairs: ([PerfFixChange, NewChangeItem] | null)[] = [];
  // The counter already runs the function (an earlier fix): the line joins it.
  const existing = findOf(project, FUNCTION_KIND, runs);
  const existingLines = linesOf(existing);
  let runsId: string;
  if (existing !== undefined && existingLines !== undefined && own.lines.includes(callOf(runs))) {
    runsId = runs;
    pairs.push(
      linesChange(
        own.element,
        own.lines.filter((_, index) => index !== own.index),
      ),
    );
    pairs.push(linesChange(existing, [...existingLines, moved]));
  } else {
    runsId = freeFunctionId(project, runs);
    const tick = own.lines.flatMap((text, index) =>
      index === own.index ? [count, callOf(runsId)] : [text],
    );
    const lines = [
      `# Run once a second by ${finding.function} (Will it slow the game?'s fix).`,
      reset,
      moved,
    ];
    pairs.push(linesChange(own.element, tick));
    pairs.push([
      { elementId: runsId, kind: FUNCTION_KIND, before: null, after: lines },
      create(runsId, FUNCTION_KIND, { lines }),
    ]);
  }

  // The counter's scoreboard, made at load.
  const namespace = finding.function.slice(0, finding.function.indexOf(':'));
  const loads = tagIds(findOf(project, FUNCTION_TAG_KIND, LOAD_TAG))
    .map((id) => findOf(project, FUNCTION_KIND, id))
    .filter(
      (element): element is Element => element !== undefined && linesOf(element) !== undefined,
    );
  const load = loads.find((element) => element.id.startsWith(`${namespace}:`)) ?? loads[0];
  let loadId: string;
  if (load !== undefined) {
    loadId = load.id;
    const lines = linesOf(load) as string[];
    if (!lines.includes(make)) pairs.push(linesChange(load, [...lines, make]));
  } else {
    loadId = freeFunctionId(project, `${namespace}:load`);
    const lines = [make];
    pairs.push([
      { elementId: loadId, kind: FUNCTION_KIND, before: null, after: lines },
      create(loadId, FUNCTION_KIND, { lines }),
    ]);
    pairs.push(tagWith(project, LOAD_TAG, loadId));
  }

  return fix(
    'every-second',
    'Run it every second instead',
    `This line moves into ${runsId}, which ${finding.function} runs once every ${EVERY_SECOND_TICKS} ticks by a counter; the counter's scoreboard is made in ${loadId}.`,
    pairs,
  );
}

/**
 * The fix of `finding` on `project`, worked out but not applied; `null` when it has none (a
 * finding of another kind, a function MSM made, a line that changed, or no safe rewrite).
 */
export function perfFixFor(project: Project, finding: PerfFinding): PerfFix | null {
  switch (finding.id) {
    case 'perf.all-entities':
      return addTypeFix(project, finding);
    case 'perf.schedule-every-tick':
      return moveToTickFix(project, finding);
    case 'perf.long-tick':
    case 'perf.execute-as-all':
      return everySecondFix(project, finding);
    default:
      return null;
  }
}

/** Applies a worked-out fix as one undo step labelled with its button's words. */
export async function applyPerfFix(session: PerfFixSession, fixed: PerfFix): Promise<void> {
  const items: ChangeItem[] = fixed.items.map((item, index) => ({
    ...item,
    itemId: `perf-fix-${index}`,
    accepted: true,
    problems: [],
  }));
  await session.applyChangeset(items, fixed.label);
}
