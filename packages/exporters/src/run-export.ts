/**
 * The export pipeline: lower → add assets → merge → steps → validate → package.
 *
 * @packageDocumentation
 */

import {
  type ElementKindRegistry,
  isPaperOnlyFile,
  lowerProjectAsync,
  type MergeEntry,
  mergeOutputFiles,
  utf8,
} from '@msm/core';
import {
  type Exporter,
  type ExporterOption,
  isProjectRelativePath,
  type Json,
  type OutputFile,
  type OutputSink,
  type Problem,
  type Project,
  type Target,
} from '@msm/plugin-api';
import {
  type RegistryIndex,
  type SchemaIndex,
  type SchemaNode,
  type SchemaProblem,
  validateJson,
} from '@msm/schemas';
import { assetOutputFiles } from './assets';
import { ExportProblemCodes } from './problem-codes';
import type { NoModRulesExporter } from './rules-overlay';
import { comparePaths } from './zip';

/** Everything one export run needs. */
export interface ExportRequest {
  project: Project;
  registry: ElementKindRegistry;
  target: Target;
  /** Schema index for `target`, used by the validation gate. */
  schemaIndex: SchemaIndex;
  /** When given, `#[id]` strings are checked against it (warnings only). */
  registries?: RegistryIndex;
  /**
   * The registry index for one output file, when the host keeps more than one view (the app
   * accepts project sound event keys as `sound_event` ids in `msm` layer files only, ADR 0057
   * D3). A returned index replaces {@link registries} for that file; `undefined` falls back
   * to it.
   */
  registriesFor?: (file: OutputFile) => RegistryIndex | undefined;
  /**
   * Post-processes one file's schema problems before they are reported, for host-specific
   * problems (the app turns a bare project sound event key in a vanilla `sound_event` field
   * into the error `schema.unregistered-sound-event`). Receives the file, its problems, its
   * parsed JSON and the registry index it was checked against.
   */
  rewriteSchemaProblems?: (
    file: OutputFile,
    problems: SchemaProblem[],
    data: Json,
    registries: RegistryIndex | undefined,
  ) => SchemaProblem[];
  exporter: Exporter;
  sink: OutputSink;
  /**
   * Checks one output file that carries a `language` (such as `mcfunction`) and returns its
   * problems. The host injects it (the renderer passes an IPC-backed checker; tests pass the
   * Node service), so the exporters never import a language service. Error problems block
   * the export; warnings and infos pass through. When absent, such files are reported with
   * one `export.language-unchecked` info per language.
   */
  validateText?: (file: OutputFile) => Promise<Problem[]>;
  /** Reads one project asset's bytes, given its namespace and asset path. */
  readAsset(namespace: string, path: string): Promise<Uint8Array>;
  meta: { msmVersion: string; plugins: string[] };
  /**
   * The user's values for the exporter's declared options ({@link Exporter.options}), keyed
   * by option id. Missing or ill-typed values fall back to each option's default (see
   * {@link resolveExporterOptions}); ids the exporter does not declare are ignored.
   */
  options?: Record<string, Json>;
  /**
   * Steps run between the merge and the validation gate, in order (ADR 0137 D2 `exportSteps`,
   * B855: the app's plugins' steps). Each sees the files the exporter packages after the steps
   * before it, and may add files and problems and replace only files its own kinds made; a
   * step that does anything else is left out whole. Everything still passes the gate.
   */
  steps?: readonly ExportStep[];
}

/**
 * What one {@link ExportStep} receives.
 */
export interface ExportStepRunInput {
  /** The files the exporter packages, sorted by layer then path. Read only. */
  files: readonly OutputFile[];
  /** The paths of the files only the step's kinds made: the only files it may replace. */
  ownFiles: readonly string[];
}

/**
 * What one {@link ExportStep} gives back. A replaced file keeps the `schema` and `language` of
 * the file it replaces, so the gate checks it as before.
 */
export interface ExportStepOutcome {
  /** New files; a path already in the export refuses the whole step. */
  add?: readonly OutputFile[];
  /** Files replacing own files (same layer and path); any other refuses the whole step. */
  replace?: readonly OutputFile[];
  /** Problems; an error blocks the export as a validator's does. */
  problems?: readonly Problem[];
}

/** A step between the merge and the validation gate ({@link ExportRequest.steps}). */
export interface ExportStep {
  /** Who runs it, as the user knows it: refusals and failures name it. */
  name: string;
  /** The element kinds whose files it may replace. */
  kinds: readonly string[];
  /** Runs the step. A throw (a deadline, a crash) leaves the step out with a warning. */
  run(input: ExportStepRunInput): Promise<ExportStepOutcome>;
}

/** The outcome of one export run. */
export interface ExportReport {
  /** `true` when no error problem was found and the exporter finished. */
  ok: boolean;
  /** Every problem, in pipeline order: lowering, assets, merge, validation, exporter. */
  problems: Problem[];
  /** Paths written to the sink, in write order; empty when the export was blocked. */
  files: string[];
}

/**
 * The option values an exporter receives: one entry per declared option, holding the given
 * value when it has the option's type and the option's default otherwise. Undeclared ids
 * are dropped.
 *
 * @param declared - The exporter's options, if any.
 * @param given - The values the host or user supplied.
 * @returns The values keyed by option id.
 */
export function resolveExporterOptions(
  declared: readonly ExporterOption[] | undefined,
  given: Readonly<Record<string, Json>> = {},
): Record<string, Json> {
  const options: Record<string, Json> = {};
  for (const option of declared ?? []) {
    const value = Object.hasOwn(given, option.id) ? given[option.id] : undefined;
    options[option.id] = typeof value === 'boolean' ? value : option.default;
  }
  return options;
}

/** The JSON value to validate, or a problem when bytes are not UTF-8 JSON. */
function jsonContents(file: OutputFile): { value: Json } | { problem: Problem } {
  if (!(file.contents instanceof Uint8Array)) return { value: file.contents };
  try {
    return { value: JSON.parse(utf8.decode(file.contents)) as Json };
  } catch (error) {
    return {
      problem: {
        severity: 'error',
        code: ExportProblemCodes.invalidJson,
        file: file.path,
        message: `${file.path} is validated against ${file.schema} but is not UTF-8 JSON: ${error instanceof Error ? error.message : String(error)}`,
      },
    };
  }
}

/** The problem of a `.json` file whose bytes are not UTF-8 JSON, or `undefined`. */
function notJson(file: OutputFile): Problem | undefined {
  if (!(file.contents instanceof Uint8Array)) return undefined;
  try {
    JSON.parse(utf8.decode(file.contents));
    return undefined;
  } catch (error) {
    return {
      severity: 'error',
      code: ExportProblemCodes.invalidJson,
      file: file.path,
      message: `${file.path} is not UTF-8 JSON: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
}

/** Validates one file against its schema; files without `schema` pass unchecked. */
function validateFile(
  file: OutputFile,
  schemaIndex: SchemaIndex,
  registries: RegistryIndex | undefined,
  rewrite: ExportRequest['rewriteSchemaProblems'],
): Problem[] {
  if (file.schema === undefined) return [];
  let node: SchemaNode;
  try {
    node = schemaIndex.resolveSchemaRef(file.schema);
  } catch {
    return [
      {
        severity: 'error',
        code: ExportProblemCodes.unknownSchema,
        file: file.path,
        message: `${file.path} names schema ${file.schema}, which the schema index does not know.`,
      },
    ];
  }
  const contents = jsonContents(file);
  if ('problem' in contents) return [contents.problem];
  const options = registries === undefined ? {} : { registries };
  const found = validateJson(contents.value, node, options);
  const schemaProblems =
    rewrite === undefined ? found : rewrite(file, found, contents.value, registries);
  return schemaProblems.map((schemaProblem) => {
    const problem: Problem = {
      severity: schemaProblem.severity,
      code: schemaProblem.code,
      file: file.path,
      message: `${file.path}: ${schemaProblem.message}`,
    };
    if (schemaProblem.path !== '') problem.path = schemaProblem.path;
    return problem;
  });
}

/**
 * Checks every file with a `language` through `validateText`, one file at a time in the
 * given (sorted) order. Problems without a `file` are attributed to the checked file; a
 * throw becomes `export.text-validation-failed`.
 */
async function validateTextFiles(
  files: readonly OutputFile[],
  validateText: ExportRequest['validateText'],
): Promise<Problem[]> {
  const problems: Problem[] = [];
  const unchecked = new Map<string, number>();
  for (const file of files) {
    if (file.language === undefined) continue;
    if (validateText === undefined) {
      unchecked.set(file.language, (unchecked.get(file.language) ?? 0) + 1);
      continue;
    }
    try {
      for (const problem of await validateText(file)) {
        problems.push(problem.file === undefined ? { ...problem, file: file.path } : problem);
      }
    } catch (error) {
      problems.push({
        severity: 'error',
        code: ExportProblemCodes.textValidationFailed,
        file: file.path,
        message: `${file.path} could not be checked as ${file.language}: ${error instanceof Error ? error.message : String(error)}`,
      });
    }
  }
  for (const [language, count] of [...unchecked].sort((a, b) => comparePaths(a[0], b[0]))) {
    problems.push({
      severity: 'info',
      code: ExportProblemCodes.languageUnchecked,
      message: `${count} ${language} file(s) were exported without being checked: no ${language} checker is available.`,
    });
  }
  return problems;
}

/** One file's place in an export: its layer and path. */
function fileKey(file: Pick<OutputFile, 'layer' | 'path'>): string {
  return `${file.layer}\u0000${file.path}`;
}

function sortFiles(files: readonly OutputFile[]): OutputFile[] {
  return [...files].sort((a, b) => comparePaths(a.layer, b.layer) || comparePaths(a.path, b.path));
}

/** Whether `value` has the shape of an {@link OutputFile} a step may give back. */
function isStepFile(value: unknown): value is OutputFile {
  if (typeof value !== 'object' || value === null) return false;
  const file = value as Partial<OutputFile>;
  return (
    typeof file.path === 'string' &&
    typeof file.layer === 'string' &&
    file.contents !== undefined &&
    (file.schema === undefined || typeof file.schema === 'string') &&
    (file.language === undefined || typeof file.language === 'string')
  );
}

/** What {@link runStep} shares with the export run. */
interface StepState {
  /** The kinds that made each file (steps' added files: the step's kinds). */
  madeBy: Map<string, Set<string>>;
  /** The files steps added. */
  added: Set<string>;
  /** The exporter's layers. */
  layers: ReadonlySet<string>;
  /** Files left out by layer; a step's files of other layers join the count. */
  skipped: Map<string, number>;
  problems: Problem[];
}

/**
 * Runs one export step over `files` and returns the files after it: unchanged, with the
 * problem saying why, when the step failed or was refused.
 */
async function runStep(
  step: ExportStep,
  files: OutputFile[],
  state: StepState,
): Promise<OutputFile[]> {
  const mine = new Set(step.kinds);
  const byKey = new Map(files.map((file) => [fileKey(file), file]));
  const own = files.filter((file) => {
    const kinds = state.madeBy.get(fileKey(file));
    return kinds !== undefined && kinds.size > 0 && [...kinds].every((kind) => mine.has(kind));
  });
  const ownKeys = new Set(own.map(fileKey));
  let outcome: ExportStepOutcome;
  try {
    outcome = await step.run({ files, ownFiles: own.map((file) => file.path) });
  } catch (error) {
    state.problems.push({
      severity: 'warning',
      code: ExportProblemCodes.stepFailed,
      message: `${step.name}: its export step was left out: ${error instanceof Error ? error.message : String(error)}`,
    });
    return files;
  }
  const refuse = (reason: string): OutputFile[] => {
    state.problems.push({
      severity: 'warning',
      code: ExportProblemCodes.stepRefused,
      message: `${step.name}: its export step was left out, with all its changes: ${reason}`,
    });
    return files;
  };
  if (typeof outcome !== 'object' || outcome === null) {
    return refuse('it gave back something that is not files.');
  }
  const add = outcome.add ?? [];
  const replace = outcome.replace ?? [];
  if (!Array.isArray(add) || !Array.isArray(replace) || ![...add, ...replace].every(isStepFile)) {
    return refuse('it gave back something that is not files.');
  }
  const next = new Map(byKey);
  for (const file of replace) {
    const key = fileKey(file);
    const before = byKey.get(key);
    if (before === undefined || !ownKeys.has(key)) {
      const kinds = [...(state.madeBy.get(key) ?? [])];
      const maker =
        before === undefined
          ? 'no such file is in the export'
          : kinds.length === 0
            ? 'a project file made it'
            : `${kinds.join(' and ')} made it`;
      return refuse(`it tried to change ${file.layer} file ${file.path}, and ${maker}.`);
    }
    next.set(key, {
      path: before.path,
      layer: before.layer,
      contents: file.contents,
      ...(before.schema === undefined ? {} : { schema: before.schema }),
      ...(before.language === undefined ? {} : { language: before.language }),
    });
  }
  const adding: OutputFile[] = [];
  const keys = new Set<string>();
  for (const file of add) {
    const key = fileKey(file);
    if (byKey.has(key) || keys.has(key)) {
      return refuse(`it tried to add ${file.layer} file ${file.path}, which is already there.`);
    }
    if (!isProjectRelativePath(file.path)) {
      return refuse(
        `it tried to add a file at ${JSON.stringify(file.path)}, which is not a safe path.`,
      );
    }
    keys.add(key);
    adding.push({
      path: file.path,
      layer: file.layer,
      contents: file.contents,
      ...(file.schema === undefined ? {} : { schema: file.schema }),
      ...(file.path.endsWith('.mcfunction')
        ? { language: 'mcfunction' }
        : file.language === undefined
          ? {}
          : { language: file.language }),
    });
  }
  const problems = outcome.problems ?? [];
  if (!Array.isArray(problems)) return refuse('its problems are not a list.');
  for (const file of adding) {
    if (!state.layers.has(file.layer)) {
      state.skipped.set(file.layer, (state.skipped.get(file.layer) ?? 0) + 1);
      continue;
    }
    const key = fileKey(file);
    next.set(key, file);
    state.added.add(key);
    state.madeBy.set(key, new Set(step.kinds));
  }
  state.problems.push(...problems);
  return sortFiles([...next.values()]);
}

/**
 * Runs one export.
 *
 * 1. Lowers the project with `lowerProjectAsync` (unknown kinds, thrown or rejected lowering
 *    and lowering conflicts are errors), so kinds of sandboxed third-party plugins, whose
 *    `lower` resolves through a worker, export like built-ins (ADR 0036 D2).
 * 2. Adds the project's assets (`assetOutputFiles`), an older target's texture sidecars in its
 *    own formats (its `convertLowered`, B1377c). What goes only to Bedrock (the two Bedrock
 *    kinds, kept `kept/bedrock/` files) is named in one `export.bedrock-only` info instead of
 *    an `export.asset-skipped` each (ADR 0163 D7); a project without any gets no such line.
 * 3. Keeps only files of the exporter's layers (an `export.layer-skipped` info per skipped
 *    layer), rejects unsafe paths (`export.unsafe-path`) and merges with core's
 *    `mergeOutputFiles`: an asset at a path a lowered file already uses is an
 *    `export.conflict` error. An exporter that takes the Rules' no-mod overlay without
 *    packaging the `msm` layer (a `NoModRulesExporter`: the vanilla data pack) is also handed the
 *    overlay's files, applied here by `applyNoModRules` (ADR 0144 A2), so the steps, the gate
 *    and the exporter see the data pack as it is written; no other `msm` file reaches it.
 * 3b. Runs `request.steps` in order ({@link ExportStep}): each may add files and problems and
 *    replace only files its own kinds made; a step that does more is left out whole
 *    (`export.step-refused`), one that throws too (`export.step-failed`), both warnings. A
 *    replaced file keeps the schema and language of the file it replaces; an added `.json`
 *    file without a schema is still checked as JSON, an added `.mcfunction` file as a function.
 * 4. Validates every file that names a `schema` against the schema index, with the
 *    registry index `registriesFor` gives for the file (else `registries`), then passes the
 *    problems through `rewriteSchemaProblems` when given. Schema errors block; warnings pass
 *    through.
 *    4b. Checks every file with a `language` through `request.validateText`; its error
 *    problems block, warnings pass through. Without a checker, one
 *    `export.language-unchecked` info per language; a throwing checker is
 *    `export.text-validation-failed`.
 * 5. When any error was found, returns `ok: false` without writing anything. Otherwise runs
 *    the exporter with `options` resolved by {@link resolveExporterOptions}, which writes to the sink; an exporter error problem or a throw makes the
 *    report not ok.
 *
 * @param request - The project, target, exporter, sink and host facts.
 * @returns The report: whether the export succeeded, its problems and the files written.
 */
export async function runExport(request: ExportRequest): Promise<ExportReport> {
  const { project, registry, target, schemaIndex, registries, exporter } = request;
  const problems: Problem[] = [];

  // The kinds that made each lowered file, for the steps' own files (B855).
  const madeBy = new Map<string, Set<string>>();
  const lowered = await lowerProjectAsync(
    project,
    registry,
    target,
    request.steps === undefined || request.steps.length === 0
      ? {}
      : {
          onLowered: (element, made) => {
            for (const file of made) {
              const key = fileKey(file);
              const kinds = madeBy.get(key) ?? new Set<string>();
              kinds.add(element.kind);
              madeBy.set(key, kinds);
            }
          },
        },
  );
  problems.push(...lowered.problems);
  const read = await assetOutputFiles(project, request.readAsset);
  // What goes only to Bedrock is named in one line, its code loaded only then (ADR 0163 D7).
  const bedrockOnly =
    read.problems.some((problem) => problem.file?.startsWith('kept/bedrock/')) ||
    project.namespaces.some((namespace) =>
      namespace.elements.some((element) => element.kind.startsWith('msm:bedrock_')),
    );
  problems.push(
    ...(bedrockOnly
      ? (await import('./bedrock-only')).withBedrockOnly(project, read.problems)
      : read.problems),
  );
  // An older target's texture sidecars in its own formats, like the lowered files (B1377c).
  let assets = read;
  if (target.convertLowered !== undefined) {
    assets = target.convertLowered(read.files);
    problems.push(...assets.problems);
  }

  const layers = new Set(exporter.layers);
  // ADR 0144 A2: the vanilla data pack takes the Rules' no-mod overlay, which lies on `msm`.
  // The overlay's code is loaded only for such an export, never with the app's first screen.
  const overlay = await (exporter as Partial<NoModRulesExporter>).noModRules?.();
  const skipped = new Map<string, number>();
  const entries: MergeEntry[] = [];
  const sources: [OutputFile[], string][] = [
    [lowered.files, 'the lowered project'],
    [assets.files, 'a project asset'],
  ];
  for (const [list, source] of sources) {
    for (const file of list) {
      if (!layers.has(file.layer) && overlay?.isNoModRulesFile(file) !== true) {
        // A game's Paper settings are left out without a word: only the Paper plugin carries
        // them (ADR 0134 D10), and the game plays without them.
        if (!isPaperOnlyFile(file)) skipped.set(file.layer, (skipped.get(file.layer) ?? 0) + 1);
        continue;
      }
      if (!isProjectRelativePath(file.path)) {
        problems.push({
          severity: 'error',
          code: ExportProblemCodes.unsafePath,
          file: file.path,
          message: `Output path ${JSON.stringify(file.path)} is not a safe relative path; it must not be absolute or contain backslashes, empty, "." or ".." segments.`,
        });
        continue;
      }
      entries.push({ file, source });
    }
  }
  const merged = mergeOutputFiles(entries, { conflictCode: ExportProblemCodes.conflict });
  problems.push(...merged.problems);
  for (const [layer, count] of [...skipped].sort((a, b) => comparePaths(a[0], b[0]))) {
    problems.push({
      severity: 'info',
      code: ExportProblemCodes.layerSkipped,
      message: `${count} ${layer} file(s) are not packaged by ${exporter.displayName} and were left out.`,
    });
  }

  let files = sortFiles(merged.files);
  if (overlay !== undefined) {
    const applied = overlay.applyNoModRules(files);
    problems.push(...applied.problems);
    files = sortFiles(applied.files.filter((file) => layers.has(file.layer)));
  }
  const added = new Set<string>();
  for (const step of request.steps ?? []) {
    files = await runStep(step, files, { madeBy, added, layers, skipped, problems });
  }
  if (request.steps !== undefined && request.steps.length > 0) {
    for (const [layer, count] of [...skipped].sort((a, b) => comparePaths(a[0], b[0]))) {
      const index = problems.findIndex(
        (problem) =>
          problem.code === ExportProblemCodes.layerSkipped &&
          problem.message.includes(` ${layer} file(s) `),
      );
      const problem: Problem = {
        severity: 'info',
        code: ExportProblemCodes.layerSkipped,
        message: `${count} ${layer} file(s) are not packaged by ${exporter.displayName} and were left out.`,
      };
      if (index === -1) problems.push(problem);
      else problems[index] = problem;
    }
  }
  for (const file of files) {
    const fileRegistries = request.registriesFor?.(file) ?? registries;
    problems.push(
      ...validateFile(file, schemaIndex, fileRegistries, request.rewriteSchemaProblems),
    );
    // A file a step added without a schema is still checked as JSON when it says it is.
    if (file.schema === undefined && added.has(fileKey(file)) && file.path.endsWith('.json')) {
      const problem = notJson(file);
      if (problem !== undefined) problems.push(problem);
    }
  }
  problems.push(...(await validateTextFiles(files, request.validateText)));

  const hasError = (): boolean => problems.some((problem) => problem.severity === 'error');
  if (hasError()) return { ok: false, problems, files: [] };

  const written: string[] = [];
  const sink: OutputSink = {
    async writeFile(path, contents) {
      if (!isProjectRelativePath(path)) {
        throw new Error(`Exporter wrote to unsafe path ${JSON.stringify(path)}.`);
      }
      await request.sink.writeFile(path, contents);
      written.push(path);
    },
  };
  try {
    await exporter.run({
      projectName: project.name,
      target,
      files,
      sink,
      problems: { report: (problem) => problems.push(problem) },
      meta: request.meta,
      options: resolveExporterOptions(exporter.options, request.options),
    });
  } catch (error) {
    problems.push({
      severity: 'error',
      code: ExportProblemCodes.failed,
      message: `${exporter.displayName} failed: ${error instanceof Error ? error.message : String(error)}`,
    });
  }
  return { ok: !hasError(), problems, files: written };
}
