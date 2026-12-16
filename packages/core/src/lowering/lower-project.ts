/**
 * The lowering driver: turns every element of a project into output files.
 *
 * @packageDocumentation
 */

import type { Element, OutputFile, Plugin, Problem, Project } from '@msm/plugin-api';
import { compareElements } from '../model/element-ref';
import { ProblemCodes } from '../problems/codes';
import type { ElementKindRegistry } from '../registry/element-kind-registry';
import {
  type ExpandProjectResult,
  expandProjectSync,
  mapProblemsToOrigins,
} from './expand-project';
import { type MergeEntry, mergeOutputFiles } from './merge-outputs';
import { inTargetFormats, type LoweringTarget } from './target-formats';

/** The result of {@link lowerProject}. */
export interface LowerResult {
  /** Every output file, sorted by layer and then by path. */
  files: OutputFile[];
  /** Lowering problems, in element order. */
  problems: Problem[];
}

/** Options of {@link lowerProject} and `lowerProjectAsync`. */
export interface LowerProjectOptions {
  /**
   * The registered plugins, in registration order. When given, the project is expanded first
   * (ADR 0082 D9: `expandProject`, or `expandProjectSync` for {@link lowerProject}) and the
   * patched copy is lowered; the expansion problems come first and lowering problems on patched
   * places are reported on the patches' origins. Omit it for a project that is already
   * expanded (expanding twice would let expanders read their own patches as saved data).
   */
  plugins?: readonly Plugin[];
  /**
   * Told each element's own files as its kind lowered them, before any merge (B855: the export
   * steps of ADR 0137 D2 may change only files their own kinds made). Not called for an
   * element that failed to lower.
   */
  onLowered?(element: Element, files: readonly OutputFile[]): void;
}

/**
 * Prepends the expansion problems to a lowering result and reports its problems on patched
 * places on their origins.
 */
export function withExpansion(result: LowerResult, expansion: ExpandProjectResult): LowerResult {
  return {
    files: result.files,
    problems: [...expansion.problems, ...mapProblemsToOrigins(result.problems, expansion.origins)],
  };
}

/** Compares two strings by UTF-16 code units. */
export function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Whether a value is a Promise or another thenable. */
export function isPromiseLike(value: unknown): value is PromiseLike<unknown> {
  return (
    (typeof value === 'object' || typeof value === 'function') &&
    value !== null &&
    typeof (value as { then?: unknown }).then === 'function'
  );
}

/**
 * The elements of a project in lowering order: namespace order, then id order, then kind order
 * (two elements may share an id when their kinds' id spaces do not meet, ADR 0156).
 */
export function elementsInLoweringOrder(project: Project): Element[] {
  const namespaces = [...project.namespaces].sort((a, b) => compare(a.name, b.name));
  return namespaces.flatMap((namespace) => [...namespace.elements].sort(compareElements));
}

/** The problem reported for an element whose kind is not registered. */
export function unknownKindProblem(element: Element): Problem {
  return {
    severity: 'error',
    code: ProblemCodes.loweringUnknownKind,
    elementId: element.id,
    elementKind: element.kind,
    message: `${element.id}: kind "${element.kind}" is not registered, so the element cannot be exported.`,
  };
}

/** The problem reported for a `lower` call that threw or rejected. */
export function loweringFailedProblem(element: Element, error: unknown): Problem {
  return {
    severity: 'error',
    code: ProblemCodes.loweringFailed,
    elementId: element.id,
    elementKind: element.kind,
    message: `${element.id}: lowering failed: ${error instanceof Error ? error.message : String(error)}`,
  };
}

/**
 * One element's lowered files in the target's own formats (ADR 0158 A5, `inTargetFormats`):
 * unchanged on a target that renames no folder and converts nothing; otherwise moved and
 * converted, each conversion problem pushed onto `problems` with the element named.
 */
export function elementFilesOnTarget(
  element: Element,
  files: OutputFile[],
  target: LoweringTarget,
  problems: Problem[],
): OutputFile[] {
  // `folders` read defensively: callers and tests may lower on a partial target's facts.
  if (target.folders?.dataRenamed === undefined && target.convertLowered === undefined) {
    return files;
  }
  const converted = inTargetFormats(files, target);
  for (const problem of converted.problems) {
    problems.push({
      ...problem,
      elementId: problem.elementId ?? element.id,
      elementKind: problem.elementKind ?? element.kind,
    });
  }
  return converted.files;
}

/** Merges the lowered entries and appends the merge problems to `problems`. */
export function finishLowering(entries: MergeEntry[], problems: Problem[]): LowerResult {
  const merged = mergeOutputFiles(entries);
  problems.push(...merged.problems);
  return { files: merged.files, problems };
}

/**
 * Lowers every element of a project with its kind's `lower` function, synchronously.
 *
 * Elements are lowered in namespace order, then id order, then kind order. An element whose kind is not
 * registered yields a `lowering.unknown-kind` error; a `lower` call that throws yields a
 * `lowering.failed` error with the thrown message and contributes no files; a `lower` call
 * that returns a Promise (a sandboxed plugin, ADR 0036) yields a
 * `lowering.async-not-supported` error naming the element and contributes no files: use
 * {@link lowerProjectAsync} for projects that may hold such kinds. Files that share
 * a layer and path go through {@link mergeOutputFiles}: they merge when all declare the same
 * `merge` mode (a disagreeing key is a `lowering.merge-conflict` error); otherwise the first
 * is kept and a `lowering.conflict` error names both elements. Files are returned as produced
 * (including `schema`) or merged, sorted by layer then path; merge problems follow the
 * per-element problems. With `options.plugins` the project is expanded first
 * ({@link LowerProjectOptions.plugins}); an expander returning a Promise is then a
 * `core.expansion-failed` error. On an older target (ADR 0158 A5) each element's files are
 * moved to the folders the target names (`folders.dataRenamed`) and converted by the target's
 * `convertLowered` before they are merged, so `onLowered`, the merge, validation and the
 * exporters see the target's own formats; the conversion's problems follow the element's.
 *
 * @param project - The project to lower; never changed.
 * @param registry - The kind registry.
 * @param target - The Minecraft target to lower for: the whole target, so that an older
 *   target's `convertLowered` runs (its facts alone only move the files).
 * @param options - The plugins whose project expanders run first.
 * @returns The output files and the problems found.
 */
export function lowerProject(
  project: Project,
  registry: ElementKindRegistry,
  target: LoweringTarget,
  options: LowerProjectOptions = {},
): LowerResult {
  if (options.plugins !== undefined) {
    const expansion = expandProjectSync(project, options.plugins, target);
    const { plugins: _plugins, ...rest } = options;
    return withExpansion(lowerProject(expansion.project, registry, target, rest), expansion);
  }
  const problems: Problem[] = [];
  const entries: MergeEntry[] = [];
  for (const element of elementsInLoweringOrder(project)) {
    const files = lowerElement(element, registry, target, problems);
    if (files.length > 0) options.onLowered?.(element, files);
    for (const file of files) {
      entries.push({ file, source: element.id, elementId: element.id, elementKind: element.kind });
    }
  }
  return finishLowering(entries, problems);
}

function lowerElement(
  element: Element,
  registry: ElementKindRegistry,
  target: LoweringTarget,
  problems: Problem[],
): OutputFile[] {
  const kind = registry.get(element.kind);
  if (kind === undefined) {
    problems.push(unknownKindProblem(element));
    return [];
  }
  try {
    const result = kind.lower(element, target);
    if (isPromiseLike(result)) {
      // Keep an unobserved rejection from surfacing as an unhandled rejection.
      Promise.resolve(result).catch(() => undefined);
      problems.push({
        severity: 'error',
        code: ProblemCodes.loweringAsyncNotSupported,
        elementId: element.id,
        elementKind: element.kind,
        message: `${element.id}: kind "${element.kind}" lowers asynchronously, which synchronous lowering does not support; the element was not exported.`,
      });
      return [];
    }
    return elementFilesOnTarget(element, result, target, problems);
  } catch (error) {
    problems.push(loweringFailedProblem(element, error));
    return [];
  }
}
