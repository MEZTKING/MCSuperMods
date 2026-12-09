/**
 * The Rules' no-mod overlay (ADR 0144 A2, A3; B1102): what a rule book lowers for the hosts
 * without MSM's Fabric mod, beside Fabric's unchanged files, all on the `msm` layer under
 * `msm/<book ns>/paper/rules/`:
 *
 * - the sidecar `<book path>.json` (format 1): each enabled rule's route on each host, and the
 *   hook tags whose signal function the run functions stand in for;
 * - the data pack files `datapack/data/...`: each is the data pack file at the path after
 *   `datapack/` (the run functions, and a load function with its `minecraft:load` tag entry);
 * - the Paper script `script/<book path>.ts`.
 *
 * {@link applyNoModRules} applies it, for the Paper plugin and the vanilla data pack (the data
 * pack, the combined export and a Map): the overlay's data pack files join the `datapack` layer,
 * each hook tag gets the run functions in place of its signal function, and a signal function no
 * tag names any more is dropped. Exporters cannot import a plugin, so the sidecar is the whole
 * contract; it is written by `@msm/plugin-rules` (`compile/overlay.ts`).
 *
 * @packageDocumentation
 */

import { type MergeEntry, mergeOutputFiles, utf8 } from '@msm/core';
import type { Exporter, Json, JsonObject, OutputFile, Problem } from '@msm/plugin-api';
import type { ExportProblemCode } from './problem-codes';

/** The sidecar format this module reads. */
export const NO_MOD_RULES_FORMAT = 1;

/** A rule's route on one host: how it runs there, or that it is left out. */
export type NoModRoute = 'event' | 'function' | 'script' | 'left_out';

/** One enabled rule of a book, as its sidecar says. */
export interface NoModRule {
  /** The rule's key in its book. */
  key: string;
  /** The rule in plain words. */
  sentence: string;
  /** With MSM's Fabric mod. */
  fabric: NoModRoute;
  /** On a Paper server. */
  paper: NoModRoute;
  /** In a vanilla data pack or a Map. */
  datapack: NoModRoute;
  /** Why it is left out where it is, in plain words. */
  needs?: string;
}

/** One function-routed hook: the tag, the signal function it names and the run functions. */
export interface NoModHook {
  /** The hook tag's id, `<ns>:<path>` (a function tag). */
  tag: string;
  /** The signal function's id, which the run functions stand in for. */
  signal: string;
  /** The run functions' ids, in rule order. */
  functions: string[];
}

/** One rule book's sidecar. */
export interface NoModRuleBook {
  /** The sidecar's path, `msm/<ns>/paper/rules/<book path>.json`. */
  file: string;
  /** The book's id, `<ns>:<book path>`. */
  book: string;
  rules: NoModRule[];
  hooks: NoModHook[];
}

/** What {@link applyNoModRules} gives back. */
export interface NoModRules {
  /**
   * The files with the overlay applied, sorted by layer and then path: the overlay's data pack
   * files on the `datapack` layer at their data pack paths, the hook tags rewritten, the
   * replaced signal functions gone, and no sidecar, overlay data pack file or Paper script left
   * on the `msm` layer.
   */
  files: OutputFile[];
  /** Every sidecar, in path order. */
  books: NoModRuleBook[];
  /** The Paper scripts (`msm/<ns>/paper/rules/script/<book path>.ts`), in path order. */
  scripts: OutputFile[];
  /** The paths of the signal functions dropped, in path order. */
  dropped: string[];
  /** Files that could not be merged (`export.conflict`, errors). */
  problems: Problem[];
}

const OVERLAY_PATH = /^msm\/([^/]+)\/paper\/rules\/(.+)$/;
const DATAPACK_PREFIX = 'datapack/';
const SCRIPT_PREFIX = 'script/';
const ROUTES: ReadonlySet<string> = new Set(['event', 'function', 'script', 'left_out']);

/**
 * Whether a lowered file lies in a rule book's overlay folder, `msm/<ns>/paper/rules/` on the
 * `msm` layer: the files an exporter that applies the overlay must be handed.
 */
export function isNoModRulesFile(file: Pick<OutputFile, 'path' | 'layer'>): boolean {
  return file.layer === 'msm' && OVERLAY_PATH.test(file.path);
}

/**
 * The jar path of a Paper script, `msm/<ns>/script/rules/<book path>.ts`: where the book's own
 * script lies for Fabric, so the Paper runtime finds it as the Fabric runtime does. `undefined`
 * for any other path.
 */
export function paperScriptTarget(path: string): string | undefined {
  const match = OVERLAY_PATH.exec(path);
  if (match === null) return undefined;
  const [, namespace, rest] = match as unknown as [string, string, string];
  if (!rest.startsWith(SCRIPT_PREFIX) || !rest.endsWith('.ts')) return undefined;
  return `msm/${namespace}/script/rules/${rest.slice(SCRIPT_PREFIX.length)}`;
}

/** What an exporter that takes the overlay hands the export pipeline: this module's two tools. */
export interface NoModRulesTools {
  readonly applyNoModRules: typeof applyNoModRules;
  readonly isNoModRulesFile: typeof isNoModRulesFile;
}

/**
 * An exporter whose data pack takes the overlay though it does not package the `msm` layer: the
 * export pipeline (`runExport`) hands it the overlay's files already applied, and no other
 * `msm` file. The vanilla data pack exporter is one; a wrapper that spreads it stays one.
 *
 * `noModRules` loads this module: the exporter and the pipeline are part of the app's first
 * screen, the overlay's code is not, and one loader keeps it to one lazy import.
 */
export interface NoModRulesExporter extends Exporter {
  readonly noModRules: () => Promise<NoModRulesTools>;
}

/** Whether `exporter` is a {@link NoModRulesExporter}. */
export function takesNoModRules(exporter: Exporter): exporter is NoModRulesExporter {
  return typeof (exporter as Partial<NoModRulesExporter>).noModRules === 'function';
}

// This module is loaded only for an export (`runExport`, the data pack exporter and the Paper
// exporter import it lazily or are lazy themselves), so it takes nothing at run time from the
// modules the app's first screen shares: a value imported from one would split that module into
// a chunk of its own. Hence the two copies below, both held to their originals by their types.

/** `ExportProblemCodes.conflict`. */
const CONFLICT: ExportProblemCode = 'export.conflict';

/** Code-unit comparison, as `comparePaths` of `zip.ts`. */
const comparePaths = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

const isObject = (value: Json | undefined): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function jsonOf(file: OutputFile): Json | undefined {
  if (!(file.contents instanceof Uint8Array)) return file.contents;
  try {
    return JSON.parse(utf8.decode(file.contents)) as Json;
  } catch {
    return undefined;
  }
}

const route = (value: Json | undefined): NoModRoute =>
  typeof value === 'string' && ROUTES.has(value) ? (value as NoModRoute) : 'left_out';

/** A sidecar's contents read defensively, or `undefined` when the JSON is not a sidecar. */
function readSidecar(file: OutputFile, namespace: string, path: string): NoModRuleBook | undefined {
  const data = jsonOf(file);
  if (!isObject(data) || data.format !== NO_MOD_RULES_FORMAT || !Array.isArray(data.rules)) {
    return undefined;
  }
  const rules: NoModRule[] = [];
  for (const entry of data.rules) {
    if (!isObject(entry) || typeof entry.key !== 'string') continue;
    rules.push({
      key: entry.key,
      sentence: typeof entry.sentence === 'string' ? entry.sentence : entry.key,
      fabric: route(entry.fabric),
      paper: route(entry.paper),
      datapack: route(entry.datapack),
      ...(typeof entry.needs === 'string' && entry.needs !== '' ? { needs: entry.needs } : {}),
    });
  }
  const hooks: NoModHook[] = [];
  for (const entry of Array.isArray(data.hooks) ? data.hooks : []) {
    if (!isObject(entry) || typeof entry.tag !== 'string' || typeof entry.signal !== 'string') {
      continue;
    }
    hooks.push({
      tag: entry.tag,
      signal: entry.signal,
      functions: (Array.isArray(entry.functions) ? entry.functions : []).filter(
        (id): id is string => typeof id === 'string',
      ),
    });
  }
  return { file: file.path, book: `${namespace}:${path}`, rules, hooks };
}

/** The id a tag value names: the string itself, or the `id` of an object entry. */
function tagValueId(value: Json): string | undefined {
  if (typeof value === 'string') return value;
  if (isObject(value) && typeof value.id === 'string') return value.id;
  return undefined;
}

const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const split = (id: string): { namespace: string; path: string } | undefined => {
  const colon = id.indexOf(':');
  if (colon <= 0 || colon === id.length - 1) return undefined;
  return { namespace: id.slice(0, colon), path: id.slice(colon + 1) };
};

function sorted(files: readonly OutputFile[]): OutputFile[] {
  return [...files].sort((a, b) => comparePaths(a.layer, b.layer) || comparePaths(a.path, b.path));
}

/**
 * Applies the Rules' no-mod overlay to lowered files (ADR 0144 A2). Pure; files without an
 * overlay come back as they are, so applying it twice changes nothing.
 *
 * 1. Every `msm/<ns>/paper/rules/datapack/data/...` file becomes the `datapack`-layer file at the
 *    path after `datapack/`, merged with a file already there as the export pipeline merges
 *    (`merge: 'tag'` for the load tag two books, or a book and a game, both write); files that
 *    cannot merge are `export.conflict` errors.
 * 2. For each hook the sidecars list (two books on one hook: both, in sidecar path order), the
 *    hook tag's entry naming the signal function is replaced by the run functions, as optional
 *    entries in order. The tag is found by its id and by that entry, whatever the target calls
 *    its tag folders.
 * 3. A signal function of a listed hook that no tag names any more is dropped.
 *
 * The sidecars and the Paper scripts are taken out of the files and handed back apart: the
 * Paper exporter reads them, the data pack exporter needs neither.
 *
 * @param files - The lowered, merged files of an export (any layers).
 */
export function applyNoModRules(files: readonly OutputFile[]): NoModRules {
  const rest: OutputFile[] = [];
  const books: NoModRuleBook[] = [];
  const scripts: OutputFile[] = [];
  const overlay: { file: OutputFile; from: string }[] = [];
  for (const file of files) {
    const match = file.layer === 'msm' ? OVERLAY_PATH.exec(file.path) : null;
    if (match === null) {
      rest.push(file);
      continue;
    }
    const [, namespace, inside] = match as unknown as [string, string, string];
    if (inside.startsWith(`${DATAPACK_PREFIX}data/`)) {
      overlay.push({
        file: { ...file, path: inside.slice(DATAPACK_PREFIX.length), layer: 'datapack' },
        from: file.path,
      });
      continue;
    }
    if (inside.startsWith(SCRIPT_PREFIX) && inside.endsWith('.ts')) {
      scripts.push(file);
      continue;
    }
    const book = inside.endsWith('.json')
      ? readSidecar(file, namespace, inside.slice(0, -'.json'.length))
      : undefined;
    if (book === undefined) rest.push(file);
    else books.push(book);
  }
  if (books.length === 0 && scripts.length === 0 && overlay.length === 0) {
    return { files: [...files], books: [], scripts: [], dropped: [], problems: [] };
  }
  books.sort((a, b) => comparePaths(a.file, b.file));
  scripts.sort((a, b) => comparePaths(a.path, b.path));
  overlay.sort((a, b) => comparePaths(a.from, b.from));

  // 1. The overlay's data pack files join the data pack.
  const entries: MergeEntry[] = [
    ...rest.map((file) => ({ file, source: 'the project' })),
    ...overlay.map(({ file, from }) => ({ file, source: `the rules' file ${from}` })),
  ];
  const merged = mergeOutputFiles(entries, { conflictCode: CONFLICT });
  let out = merged.files;

  // 2. The hooks, two books on one hook together.
  const hooks = new Map<string, NoModHook>();
  for (const book of books) {
    for (const hook of book.hooks) {
      const key = `${hook.tag}\u0000${hook.signal}`;
      let found = hooks.get(key);
      if (found === undefined) {
        found = { tag: hook.tag, signal: hook.signal, functions: [] };
        hooks.set(key, found);
      }
      for (const id of hook.functions) {
        if (!found.functions.includes(id)) found.functions.push(id);
      }
    }
  }
  const dropped: string[] = [];
  if (hooks.size > 0) {
    for (const hook of hooks.values()) {
      const tag = split(hook.tag);
      if (tag === undefined) continue;
      const pattern = new RegExp(
        `^data/${escapeRegExp(tag.namespace)}/[^/]+/[^/]+/${escapeRegExp(tag.path)}\\.json$`,
      );
      out = out.map((file) => {
        if (file.layer !== 'datapack' || !pattern.test(file.path)) return file;
        const data = jsonOf(file);
        if (!isObject(data) || !Array.isArray(data.values)) return file;
        if (!data.values.some((value) => tagValueId(value) === hook.signal)) return file;
        const others = new Set(
          data.values.map(tagValueId).filter((id) => id !== undefined && id !== hook.signal),
        );
        const values: Json[] = [];
        for (const value of data.values) {
          if (tagValueId(value) !== hook.signal) {
            values.push(value);
            continue;
          }
          for (const id of hook.functions) {
            if (others.has(id)) continue;
            others.add(id);
            values.push({ id, required: false });
          }
        }
        return { ...file, contents: { ...data, values } };
      });
    }

    // 3. A signal function no tag names any more is dropped.
    const named = new Set<string>();
    for (const file of out) {
      if (file.layer !== 'datapack' || !file.path.endsWith('.json')) continue;
      const data = jsonOf(file);
      if (!isObject(data) || !Array.isArray(data.values)) continue;
      for (const value of data.values) {
        const id = tagValueId(value);
        if (id !== undefined) named.add(id);
      }
    }
    const gone: RegExp[] = [];
    for (const signal of new Set([...hooks.values()].map((hook) => hook.signal))) {
      const id = split(signal);
      if (id === undefined || named.has(signal)) continue;
      gone.push(
        new RegExp(
          `^data/${escapeRegExp(id.namespace)}/[^/]+/${escapeRegExp(id.path)}\\.mcfunction$`,
        ),
      );
    }
    if (gone.length > 0) {
      out = out.filter((file) => {
        if (file.layer !== 'datapack' || !gone.some((pattern) => pattern.test(file.path))) {
          return true;
        }
        dropped.push(file.path);
        return false;
      });
    }
  }
  return {
    files: sorted(out),
    books,
    scripts,
    dropped: dropped.sort(comparePaths),
    problems: merged.problems,
  };
}
