/**
 * Will it slow the game? in Things to fix (ADR 0154 D9, B1292): the findings of reading the
 * mod's functions (`@msm/sim`'s `perf/`, B1289) that are Heavy, and every `perf.over-limit` and
 * `perf.recursion`, as warnings with the finding's id as their code, on the function and its line.
 * They never block an export or Play (warnings only). A finding in a function the Rules made
 * points to its rule book in the Rule book (the generated function is never edited, D6); one in
 * another function MSM made points to nothing it could open. Their words are in the lazy
 * `plain-problems-perf.ts`.
 *
 * The reading itself runs where the findings are read (the live views worker's lane `perf`,
 * B1291), never here: this chunk carries no evaluator (`@msm/sim` for types only), so it stays
 * small. That lane registers itself with {@link setPerfFindingsSource}; until one is registered
 * the session has no performance warnings.
 *
 * Loaded lazily by `ProjectSession` after each check pass, beside the changes to Minecraft.
 *
 * @packageDocumentation
 */

import type { Element, Problem, Project, ResourceLocation } from '@msm/core';
import type { OutputFile } from '@msm/plugin-api';
import type { PerfFinding } from '@msm/sim';
import type { PerfSummary } from '../liveviews/perf/summary';

/** The kind of function elements (`{ lines: string[] }`). */
export const PERF_FUNCTION_KIND = 'minecraft:function';

/** The kind of rule books, matched by string so the rules package stays out of this chunk. */
const RULE_BOOK_KIND = 'msm:rules';

/** The folder of the Rules' generated functions (`<ns>:msm_rules/run|load|signal/...`). */
const RULES_FOLDER = 'msm_rules/';

/** The finding ids that are always a warning, whatever their level (D9). */
export const PERF_ALWAYS_WARNED: readonly string[] = Object.freeze([
  'perf.over-limit',
  'perf.recursion',
]);

/** Whether a finding becomes a warning in Things to fix (D9): Heavy, over the limit, or a loop. */
export const isPerfWarning = (finding: PerfFinding): boolean =>
  finding.level === 'heavy' || PERF_ALWAYS_WARNED.includes(finding.id);

/** What the session gives a findings source. */
export interface PerfFindingsInput {
  /** The project as the pass checked it. */
  readonly project: Project;
  /** The target's id. */
  readonly targetId: string;
  /** Lowers the expanded project, as export and Try it see it. */
  lower(): Promise<{ readonly files: readonly OutputFile[] }>;
}

/** Where the findings come from: the reading of the project's lowered functions, or `null`. */
export type PerfFindingsSource = (
  input: PerfFindingsInput,
) => Promise<readonly PerfFinding[] | null>;

let source: PerfFindingsSource | null = null;

/**
 * Registers where the findings come from (the live views worker's lane `perf`, B1291); `null`
 * takes it away. One source at a time: the newer replaces the older.
 */
export function setPerfFindingsSource(next: PerfFindingsSource | null): void {
  source = next;
}

/** Whether a source is registered. */
export const hasPerfFindingsSource = (): boolean => source !== null;

/**
 * The whole reading the page reads (the summary of every function, its findings and levels), for
 * the AI helper's `performance_check` (ADR 0154 D12, B1295), or `null` when it cannot be made.
 */
export type PerfSummarySource = (input: PerfFindingsInput) => Promise<PerfSummary | null>;

let summarySource: PerfSummarySource | null = null;

/** Registers where the whole reading comes from (the lane `perf`, beside the findings source). */
export function setPerfSummarySource(next: PerfSummarySource | null): void {
  summarySource = next;
}

/** The registered source of the whole reading, or `null` (no window, or not started yet). */
export const perfSummarySource = (): PerfSummarySource | null => summarySource;

/** Where a function's finding points. */
export type PerfOwner =
  /** The project's own function: editable, the problem on its line. */
  | { readonly kind: 'function'; readonly element: Element }
  /** A function the Rules made from a rule book: the problem on the book. */
  | { readonly kind: 'rule'; readonly element: Element | undefined }
  /** A function something else MSM made (a games kind's): nothing to open. */
  | { readonly kind: 'made' };

const elementsOf = (project: Project): Element[] =>
  project.namespaces.flatMap((namespace) => namespace.elements);

/**
 * The rule book a Rules function was made from: `<ns>:msm_rules/run/<book path>/...` and
 * `<ns>:msm_rules/load/<book path>` name the book by its path (the longest path of a book in
 * that namespace wins); a signal function names none.
 */
export function ruleBookOf(project: Project, functionId: string): Element | undefined {
  const colon = functionId.indexOf(':');
  const namespace = functionId.slice(0, colon);
  const parts = functionId
    .slice(colon + 1 + RULES_FOLDER.length)
    .split('/')
    .slice(1);
  const books = new Map(
    elementsOf(project)
      .filter((element) => element.kind === RULE_BOOK_KIND)
      .map((element) => [element.id as string, element]),
  );
  for (let end = parts.length; end > 0; end--) {
    const book = books.get(`${namespace}:${parts.slice(0, end).join('/')}`);
    if (book !== undefined) return book;
  }
  return undefined;
}

/** Where a finding in `functionId` points. */
export function perfOwnerOf(project: Project, functionId: string): PerfOwner {
  const own = elementsOf(project).find(
    (element) => element.kind === PERF_FUNCTION_KIND && element.id === functionId,
  );
  if (own !== undefined) return { kind: 'function', element: own };
  const colon = functionId.indexOf(':');
  if (colon > 0 && functionId.startsWith(RULES_FOLDER, colon + 1)) {
    return { kind: 'rule', element: ruleBookOf(project, functionId) };
  }
  return { kind: 'made' };
}

/** The details line of a warning (shown under Show details): the function, its line and the text. */
function detailsOf(finding: PerfFinding): string {
  const text = finding.text.trim();
  return `In ${finding.function}, line ${finding.line}${text === '' ? '' : `: ${text}`}`;
}

/** The warnings of `findings` on `project` (D9): one per Heavy finding, over-limit and loop. */
export function perfProblems(findings: readonly PerfFinding[], project: Project): Problem[] {
  const out: Problem[] = [];
  const seen = new Set<string>();
  for (const finding of findings) {
    if (!isPerfWarning(finding)) continue;
    const key = `${finding.id}\u0000${finding.function}\u0000${finding.line}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const owner = perfOwnerOf(project, finding.function);
    const problem: Problem = {
      severity: 'warning',
      code: finding.id,
      message: detailsOf(finding),
    };
    if (owner.kind === 'function') {
      problem.elementId = owner.element.id as ResourceLocation;
      problem.elementKind = PERF_FUNCTION_KIND;
      problem.path = `/lines/${finding.line - 1}`;
    } else if (owner.kind === 'rule' && owner.element !== undefined) {
      problem.elementId = owner.element.id as ResourceLocation;
      problem.elementKind = RULE_BOOK_KIND;
    }
    out.push(problem);
  }
  return out;
}

/**
 * The session's pass (`ProjectSession`): the warnings of the registered source's findings, or
 * `null` when no source is registered or it has nothing for this project.
 */
export async function sessionPerfProblems(input: PerfFindingsInput): Promise<Problem[] | null> {
  const read = source;
  if (read === null) return null;
  const findings = await read(input);
  return findings === null ? null : perfProblems(findings, input.project);
}
