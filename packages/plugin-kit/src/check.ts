/**
 * `msm-plugin check`: everything the app checks before it loads a plugin, and what the
 * catalogue's review asks for (ADR 0137 D9, D12, D13), on a built plugin folder, without the app.
 *
 * - The manifest: `validateManifest` of `@msm/plugin-api`, and main's own rules (an id that ends
 *   in `.` or `-`, the files it names present, their sizes).
 * - The files: the bundle, schema exports inside the plugin's namespace, the data file's Tier 1
 *   points, locale files of words.
 * - The bundle: run once in a `node:vm` context to read its description, then checked as the
 *   app's renderer checks it (the same id, every point declared, each entry's key, fields and
 *   function, no reserved namespace, live views for own kinds only) with the app's limits.
 * - The review: calls the bundle seems to make without their permission, a kind a player can see
 *   or hear without a live view, labels that look like ids, the experimental and deprecated API
 *   members the sources import.
 *
 * The report is JSON (`--json`); the exit code is 1 when any problem is an error.
 *
 * @packageDocumentation
 */

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import {
  APP_PLUGIN_LIMITS,
  APP_POINT_NAMES,
  type AppPointName,
  CONTENT_CAPABILITIES,
  type ContentCapability,
  HOST_CALL_PERMISSIONS,
  type PluginManifest,
  type PluginPermissionCode,
  RESERVED_PLUGIN_NAMESPACES,
  validateManifest,
} from '@msm/plugin-api';
import { apiUseOf } from './api-use.ts';
import { BundleError, loadBundle } from './bundle.ts';
import {
  type ContributionDescription,
  describePlugin,
  type PluginDescription,
} from './harness/worker.ts';
import {
  APP_POINT_RULES,
  contributionNamespace,
  DATA_FILE_POINTS,
  MANIFEST_FILE,
  PLUGIN_FILE_LIMITS,
  pluginIdNamespace,
  REQUIRED_FUNCTIONS,
  REQUIRED_STRING_ARRAYS,
  REQUIRED_STRINGS,
  UNSUPPORTED_POINTS_V1,
  UNSUPPORTED_POINTS_V2,
} from './rules.ts';

/** How much a problem matters: an error refuses the plugin, as the app would. */
export type CheckSeverity = 'error' | 'warning' | 'info';

/** One thing the check found. */
export interface CheckProblem {
  /** How much it matters. */
  severity: CheckSeverity;
  /** The app's `plugin.*` code when the app reports the same, else a `kit.*` code. */
  code: string;
  /** What is wrong, in a sentence. */
  message: string;
  /** The file it is in, relative to the plugin folder. */
  file?: string;
  /** An RFC 6901 pointer into that file, when there is one. */
  path?: string;
}

/** The report of {@link checkPlugin}, as `--json` prints it. */
export interface CheckReport {
  /** Always 1: the report's own version. */
  reportVersion: 1;
  /** The plugin folder checked. */
  folder: string;
  /** The plugin, when its manifest could be read. */
  plugin: { id: string; name: string; version: string; manifestVersion: 1 | 2 } | null;
  /** Whether nothing is an error. */
  ok: boolean;
  /** Problems by severity. */
  counts: Record<CheckSeverity, number>;
  /** Every problem, errors first. */
  problems: CheckProblem[];
  /** The API members the sources import that are experimental or deprecated. */
  api: { experimental: string[]; deprecated: string[] };
}

/** Where to look. */
export interface CheckOptions {
  /** The plugin folder: `msm-plugin.json` and the files it names (a built `dist/`). */
  folder: string;
  /** The plugin's sources, scanned for the API members they import (default none). */
  sources?: string;
}

/** Calls a bundle's text seems to make, by the permission each needs. */
const CALL_PATTERNS: readonly [RegExp, PluginPermissionCode, string][] = [
  [/\.project\s*\.\s*(?:info|list|get|problems)\s*\(/, 'project:read', 'read the project'],
  [/\.assets\s*\.\s*list\s*\(/, 'project:read', 'list the project’s assets'],
  [/\.assets\s*\.\s*read\s*\(/, 'assets:read', 'read asset bytes'],
  [/\.storage\s*\.\s*(?:get|set|remove|keys)\s*\(/, 'storage', 'use its store'],
  [/\.fetch\s*\(/, 'network', 'send network requests'],
  [/\.(?:pickFile|saveFile)\s*\(/, 'files:pick', 'open the file dialogs'],
  [/\.copyText\s*\(/, 'clipboard:write', 'copy text'],
];

/** The fields that hold words a user reads. */
const LABEL_FIELDS: ReadonlySet<string> = new Set([
  'title',
  'label',
  'displayName',
  'button',
  'category',
  'sentence',
]);

/** Points whose entries' names are ids by design (their labels are elsewhere). */
const LABEL_EXEMPT_POINTS: ReadonlySet<string> = new Set(['aiTools', 'text']);

/** Whether a label reads as an id: no spaces and joined by `_ . : / -`, or holding a namespaced id. */
export function looksLikeId(label: string): boolean {
  const text = label.trim();
  if (text === '') return false;
  if (/^[a-z0-9]+(?:[_.:/-][a-z0-9]+)+$/.test(text)) return true;
  return /(?:^|[\s(])[a-z0-9_.-]+:[a-z0-9_./-]+(?:$|[\s).,])/.test(text);
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** The files under `dir`, relative and `/`-separated, skipping `node_modules` and hidden folders. */
export function listFiles(dir: string, filter: (path: string) => boolean = () => true): string[] {
  const out: string[] = [];
  const walk = (current: string): void => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
      const full = join(current, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile()) {
        const path = relative(dir, full).split(sep).join('/');
        if (filter(path)) out.push(path);
      }
    }
  };
  if (existsSync(dir)) walk(dir);
  return out.sort();
}

/** The lowest version a range such as `^1.31.0` allows, or `null` when it names none. */
export function lowestVersion(range: string): [number, number, number] | null {
  const match = /(\d+)\.(\d+)\.(\d+)/.exec(range);
  return match === null ? null : [Number(match[1]), Number(match[2]), Number(match[3])];
}

/**
 * Checks a built plugin folder.
 *
 * @param options - The folder and, optionally, its sources.
 * @returns The report; `ok` is false when any problem is an error.
 */
export function checkPlugin(options: CheckOptions): CheckReport {
  const folder = options.folder;
  const problems: CheckProblem[] = [];
  const add = (
    severity: CheckSeverity,
    code: string,
    message: string,
    where: { file?: string; path?: string } = {},
  ): void => {
    problems.push({ severity, code, message, ...where });
  };
  let plugin: CheckReport['plugin'] = null;
  let api: CheckReport['api'] = { experimental: [], deprecated: [] };

  const finish = (): CheckReport => {
    const order: Record<CheckSeverity, number> = { error: 0, warning: 1, info: 2 };
    problems.sort((a, b) => order[a.severity] - order[b.severity]);
    const counts: Record<CheckSeverity, number> = { error: 0, warning: 0, info: 0 };
    for (const problem of problems) counts[problem.severity] += 1;
    return {
      reportVersion: 1,
      folder,
      plugin,
      ok: counts.error === 0,
      counts,
      problems,
      api,
    };
  };

  // ---- The manifest ----
  const manifestPath = join(folder, MANIFEST_FILE);
  if (!existsSync(manifestPath)) {
    add('error', 'plugin.manifest-invalid', `There is no ${MANIFEST_FILE} in ${folder}.`);
    return finish();
  }
  const manifestBytes = readFileSync(manifestPath);
  if (manifestBytes.byteLength > PLUGIN_FILE_LIMITS.manifestBytes) {
    add('error', 'plugin.too-large', `${MANIFEST_FILE} is larger than 64 KB.`, {
      file: MANIFEST_FILE,
    });
    return finish();
  }
  let json: unknown;
  try {
    json = JSON.parse(manifestBytes.toString('utf8'));
  } catch (error) {
    add(
      'error',
      'plugin.manifest-invalid',
      `${MANIFEST_FILE} is not JSON: ${error instanceof Error ? error.message : String(error)}`,
      { file: MANIFEST_FILE },
    );
    return finish();
  }
  const validation = validateManifest(json);
  if (!validation.ok) {
    for (const problem of validation.problems) {
      add('error', problem.code, problem.message, { file: MANIFEST_FILE, path: problem.path });
    }
    return finish();
  }
  const manifest: PluginManifest = validation.manifest;
  plugin = {
    id: manifest.id,
    name: manifest.name,
    version: manifest.version,
    manifestVersion: manifest.manifestVersion,
  };
  if (manifest.id.endsWith('.') || manifest.id.endsWith('-')) {
    add('error', 'plugin.manifest-invalid', 'The plugin id must not end with "." or "-".', {
      file: MANIFEST_FILE,
      path: '/id',
    });
  }
  const namespace = pluginIdNamespace(manifest.id);

  // ---- The files it names ----
  const readNamed = (path: string, limit: number, what: string, pointer: string) => {
    const full = join(folder, path);
    if (!existsSync(full) || !statSync(full).isFile()) {
      add(
        'error',
        'kit.file-missing',
        `${MANIFEST_FILE} names ${path} (${what}), which is not in the folder.`,
        {
          file: MANIFEST_FILE,
          path: pointer,
        },
      );
      return null;
    }
    const bytes = readFileSync(full);
    if (bytes.byteLength > limit) {
      add(
        'error',
        'plugin.too-large',
        `${path} (${what}) is ${bytes.byteLength} bytes; the most is ${limit}.`,
        { file: path },
      );
      return null;
    }
    return bytes;
  };

  const mainBytes = readNamed(manifest.main, PLUGIN_FILE_LIMITS.mainBytes, 'the bundle', '/main');
  manifest.schemas.forEach((schema, index) => {
    const bytes = readNamed(
      schema,
      PLUGIN_FILE_LIMITS.schemaBytes,
      'a schema export',
      `/schemas/${index}`,
    );
    if (bytes === null) return;
    checkSchema(schema, bytes.toString('utf8'), namespace, add);
  });

  let dataFile: Record<string, unknown> | null = null;
  if (manifest.manifestVersion === 2) {
    if (manifest.data !== undefined) {
      const bytes = readNamed(
        manifest.data,
        PLUGIN_FILE_LIMITS.dataBytes,
        'the data file',
        '/data',
      );
      if (bytes !== null) {
        try {
          const parsed = JSON.parse(bytes.toString('utf8')) as unknown;
          if (isRecord(parsed)) dataFile = parsed;
          else
            add('error', 'plugin.manifest-invalid', `${manifest.data} must hold one object.`, {
              file: manifest.data,
            });
        } catch {
          add('error', 'plugin.manifest-invalid', `${manifest.data} is not JSON.`, {
            file: manifest.data,
          });
        }
      }
    }
    (manifest.locales ?? []).forEach((path, index) => {
      const bytes = readNamed(path, PLUGIN_FILE_LIMITS.localeBytes, 'words', `/locales/${index}`);
      if (bytes === null) return;
      let parsed: unknown;
      try {
        parsed = JSON.parse(bytes.toString('utf8'));
      } catch {
        add('warning', 'plugin.manifest-invalid', `${path} is not JSON; the app leaves it out.`, {
          file: path,
        });
        return;
      }
      if (!isRecord(parsed) || !Object.values(parsed).every((value) => typeof value === 'string')) {
        add(
          'warning',
          'plugin.manifest-invalid',
          `${path} must be one object of words; the app leaves it out.`,
          { file: path },
        );
        return;
      }
      for (const [key, value] of Object.entries(parsed)) {
        if (looksLikeId(value as string)) {
          add(
            'warning',
            'kit.label-looks-like-id',
            `The word ${key} in ${path} reads like an id: "${String(value)}".`,
            { file: path, path: `/${key}` },
          );
        }
      }
    });
  }

  // ---- The bundle and its description ----
  let description: PluginDescription | null = null;
  let bundleText = '';
  if (mainBytes !== null) {
    bundleText = mainBytes.toString('utf8');
    try {
      description = describePlugin(loadBundle(bundleText, manifest.main));
    } catch (error) {
      add(
        'error',
        'plugin.crashed',
        error instanceof BundleError
          ? error.message
          : `The bundle could not be read: ${error instanceof Error ? error.message : String(error)}`,
        { file: manifest.main },
      );
    }
  }

  const appPoints: Partial<Record<AppPointName, ContributionDescription[]>> = {};
  const ownKinds = new Set<string>();
  if (description !== null) {
    for (const entry of description.contributes.elementKinds ?? []) {
      ownKinds.add(String(entry.data.id));
    }
    checkDescription(description, manifest, ownKinds, appPoints, add);
  }
  if (dataFile !== null) checkDataFile(manifest, dataFile, appPoints, ownKinds, add);

  if (description !== null) {
    checkLimits(appPoints, add);
    checkLiveViews(manifest, appPoints, ownKinds, add);
    checkLabels(description, appPoints, add);
    checkPermissions(manifest, bundleText, add);
    checkUse(manifest, description, appPoints, add);
  }

  // ---- The sources: experimental and deprecated members ----
  if (options.sources !== undefined) {
    const files = listFiles(options.sources, (path) => /\.(?:[cm]?[jt]sx?)$/.test(path));
    const use = apiUseOf(
      files.map((file) => readFileSync(join(options.sources as string, file), 'utf8')),
    );
    api = { experimental: use.experimental, deprecated: use.deprecated.map((entry) => entry.name) };
    for (const entry of use.deprecated) {
      add(
        'warning',
        'plugin.deprecated-api',
        `The sources use ${entry.name}, which is deprecated: ${entry.note}`,
      );
    }
    if (use.experimental.length > 0) {
      add(
        'info',
        'kit.experimental-api',
        `The sources use ${use.experimental.length} experimental member(s) of the plugin API, which may change in a minor version: ${use.experimental.join(', ')}.`,
      );
    }
  }
  return finish();
}

type Add = (
  severity: CheckSeverity,
  code: string,
  message: string,
  where?: { file?: string; path?: string },
) => void;

/** A schema export: an object of types (`mcdoc`) and dispatchers, all inside the plugin's namespace. */
function checkSchema(file: string, text: string, namespace: string, add: Add): void {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    add('error', 'plugin.refused', `${file} is not an mcdoc symbol export (not JSON).`, { file });
    return;
  }
  if (!isRecord(parsed) || !isRecord(parsed.mcdoc)) {
    add('error', 'plugin.refused', `${file} is not an mcdoc symbol export (no "mcdoc" object).`, {
      file,
    });
    return;
  }
  const dispatchers = isRecord(parsed['mcdoc/dispatcher']) ? parsed['mcdoc/dispatcher'] : {};
  const outside = [
    ...Object.keys(parsed.mcdoc).filter((path) => !path.startsWith(`::${namespace}::`)),
    ...Object.keys(dispatchers).filter((name) => !name.startsWith(`${namespace}:`)),
  ];
  if (outside.length > 0) {
    add(
      'error',
      'plugin.refused',
      `${file} defines ${outside.slice(0, 3).join(', ')}${outside.length > 3 ? ' and more' : ''} outside its namespace ::${namespace}.`,
      { file },
    );
  }
}

/** The app's description check (`checkDescription` and `checkAppEntries` in the renderer). */
function checkDescription(
  description: PluginDescription,
  manifest: PluginManifest,
  ownKinds: ReadonlySet<string>,
  appPoints: Partial<Record<AppPointName, ContributionDescription[]>>,
  add: Add,
): void {
  const file = manifest.main;
  if (description.id !== manifest.id) {
    add(
      'error',
      'plugin.refused',
      `The bundle registers plugin ${JSON.stringify(description.id)}, but the manifest names ${manifest.id}.`,
      { file },
    );
  }
  const declared = new Set<string>(manifest.capabilities);
  const version2 = manifest.manifestVersion === 2;
  const unsupported = version2 ? UNSUPPORTED_POINTS_V2 : UNSUPPORTED_POINTS_V1;
  for (const [point, entries] of Object.entries(description.contributes)) {
    if (entries.length === 0) continue;
    if (version2 && (APP_POINT_NAMES as readonly string[]).includes(point)) {
      const appPoint = point as AppPointName;
      if (!declared.has(appPoint)) {
        add(
          'error',
          'plugin.capability-missing',
          `${manifest.id} contributes ${point}, which its msm-plugin.json does not list in "capabilities".`,
          { file: MANIFEST_FILE, path: '/capabilities' },
        );
        continue;
      }
      checkAppEntries(manifest.id, appPoint, entries, ownKinds, add, file);
      appPoints[appPoint] = entries;
      continue;
    }
    if (unsupported.includes(point)) {
      add(
        'warning',
        'plugin.capability-unsupported',
        `${manifest.id} contributes ${point}, which external plugins cannot use${version2 ? '' : ' with manifest version 1'}; they are ignored.`,
        { file },
      );
      continue;
    }
    if (!(CONTENT_CAPABILITIES as readonly string[]).includes(point)) continue;
    const capability = point as ContentCapability;
    if (!declared.has(capability)) {
      add(
        'error',
        'plugin.capability-missing',
        `${manifest.id} contributes ${point}, which its msm-plugin.json does not list in "capabilities".`,
        { file: MANIFEST_FILE, path: '/capabilities' },
      );
      continue;
    }
    for (const entry of entries) {
      const id = entry.data.id;
      const label = typeof id === 'string' ? id : '(no id)';
      for (const field of REQUIRED_STRINGS[capability]) {
        if (typeof entry.data[field] !== 'string' || entry.data[field] === '') {
          add(
            'error',
            'plugin.refused',
            `${manifest.id}: ${point} entry ${label} has no string field "${field}".`,
            { file },
          );
        }
      }
      for (const field of REQUIRED_STRING_ARRAYS[capability]) {
        const value = entry.data[field];
        if (!Array.isArray(value) || !value.every((item) => typeof item === 'string')) {
          add(
            'error',
            'plugin.refused',
            `${manifest.id}: ${point} entry ${label} has no string list "${field}".`,
            { file },
          );
        }
      }
      if (!entry.functions.includes(REQUIRED_FUNCTIONS[capability])) {
        add(
          'error',
          'plugin.refused',
          `${manifest.id}: ${point} entry ${label} has no ${REQUIRED_FUNCTIONS[capability]} function.`,
          { file },
        );
      }
      if (
        typeof id === 'string' &&
        RESERVED_PLUGIN_NAMESPACES.includes(contributionNamespace(id))
      ) {
        add(
          'error',
          'plugin.reserved-namespace',
          `${manifest.id}: ${point} id ${id} uses the reserved ${contributionNamespace(id)} namespace.`,
          { file },
        );
      }
    }
  }
  for (const capability of manifest.capabilities) {
    const fromCode = description.contributes[capability]?.length ?? 0;
    // A plugin's words come from its locale files (`text` in code is the built-ins' form).
    const fromLocales =
      capability === 'text' &&
      manifest.manifestVersion === 2 &&
      (manifest.locales?.length ?? 0) > 0;
    if (fromCode === 0 && !fromLocales && !DATA_FILE_POINTS.includes(capability as AppPointName)) {
      add(
        'info',
        'kit.capability-unused',
        `The manifest lists ${capability}, but the bundle contributes none.`,
        {
          file: MANIFEST_FILE,
          path: '/capabilities',
        },
      );
    }
  }
}

function checkAppEntries(
  pluginId: string,
  point: AppPointName,
  entries: readonly ContributionDescription[],
  ownKinds: ReadonlySet<string>,
  add: Add,
  file: string,
): void {
  const rules = APP_POINT_RULES[point];
  const seen = new Set<string>();
  for (const entry of entries) {
    if (rules.key === null) continue;
    const key = entry.data[rules.key];
    if (typeof key !== 'string' || key === '') {
      add(
        'error',
        'plugin.refused',
        `${pluginId}: a ${point} entry has no string field "${rules.key}".`,
        { file },
      );
      continue;
    }
    if (seen.has(key))
      add('error', 'plugin.refused', `${pluginId}: ${point} has two entries ${key}.`, { file });
    seen.add(key);
    const fn =
      point === 'liveViews' && entry.data.mode === 'canvas' ? 'draw' : (rules.fn ?? undefined);
    if (fn !== undefined && !entry.functions.includes(fn)) {
      add('error', 'plugin.refused', `${pluginId}: ${point} entry ${key} has no ${fn} function.`, {
        file,
      });
    }
    if (rules.namespaced && RESERVED_PLUGIN_NAMESPACES.includes(contributionNamespace(key))) {
      add(
        'error',
        'plugin.reserved-namespace',
        `${pluginId}: ${point} ${key} uses the reserved ${contributionNamespace(key)} namespace.`,
        { file },
      );
    }
    if (point === 'liveViews' && !ownKinds.has(key)) {
      add(
        'error',
        'plugin.refused',
        `${pluginId}: the live view for ${key} is not for one of its own kinds.`,
        { file },
      );
    }
  }
}

/** The data file's Tier 1 points (the app's `mergeDataFile`). */
function checkDataFile(
  manifest: PluginManifest,
  data: Record<string, unknown>,
  appPoints: Partial<Record<AppPointName, ContributionDescription[]>>,
  ownKinds: ReadonlySet<string>,
  add: Add,
): void {
  if (manifest.manifestVersion !== 2 || manifest.data === undefined) return;
  const file = manifest.data;
  const declared = new Set<string>(manifest.capabilities);
  for (const [key, value] of Object.entries(data)) {
    if (!(DATA_FILE_POINTS as readonly string[]).includes(key)) {
      add(
        'warning',
        'plugin.capability-unsupported',
        `The data file's ${key} is not a Tier 1 point; the app ignores it.`,
        { file, path: `/${key}` },
      );
      continue;
    }
    const point = key as AppPointName;
    if (!Array.isArray(value)) {
      add('error', 'plugin.refused', `${point} in the data file must be a list.`, {
        file,
        path: `/${key}`,
      });
      continue;
    }
    if (!declared.has(point)) {
      add(
        'error',
        'plugin.capability-missing',
        `The data file holds ${point}, which msm-plugin.json does not list in "capabilities".`,
        { file: MANIFEST_FILE, path: '/capabilities' },
      );
      continue;
    }
    const rules = APP_POINT_RULES[point];
    const fromCode = appPoints[point] ?? [];
    const keyOf = (entry: Record<string, unknown>) =>
      rules.key === null ? undefined : entry[rules.key];
    const entries: ContributionDescription[] = value.map((entry) => {
      const fields = isRecord(entry) ? entry : {};
      const twin = fromCode.find(
        (other) => rules.key !== null && keyOf(other.data) === keyOf(fields),
      );
      return { data: fields, functions: twin?.functions ?? [] };
    });
    const fileKeys = new Set(entries.map((entry) => keyOf(entry.data)));
    for (const entry of fromCode) {
      if (rules.key !== null && fileKeys.has(keyOf(entry.data)) && entry.functions.length === 0) {
        add(
          'warning',
          'plugin.refused',
          `${point} ${String(keyOf(entry.data))} is in both the data file and the code; the data file's is used.`,
          { file },
        );
      }
    }
    checkAppEntries(manifest.id, point, entries, ownKinds, add, file);
    appPoints[point] = [
      ...entries,
      ...fromCode.filter((entry) => rules.key === null || !fileKeys.has(keyOf(entry.data))),
    ];
  }
}

/** The counts ADR 0137 limits (`APP_PLUGIN_LIMITS`). */
function checkLimits(
  appPoints: Partial<Record<AppPointName, ContributionDescription[]>>,
  add: Add,
): void {
  const commands = appPoints.commands?.length ?? 0;
  if (commands > APP_PLUGIN_LIMITS.commandsPerPlugin) {
    add(
      'error',
      'plugin.too-large',
      `The plugin adds ${commands} commands; the most is ${APP_PLUGIN_LIMITS.commandsPerPlugin}.`,
    );
  }
  const rows = appPoints.homeRows ?? [];
  if (rows.length > APP_PLUGIN_LIMITS.homeRows) {
    add(
      'error',
      'plugin.too-large',
      `The plugin adds ${rows.length} Home rows; the most is ${APP_PLUGIN_LIMITS.homeRows}.`,
    );
  }
  for (const row of rows) {
    const cards = Array.isArray(row.data.cards) ? row.data.cards.length : 0;
    if (cards > APP_PLUGIN_LIMITS.homeRowCards) {
      add(
        'error',
        'plugin.too-large',
        `A Home row holds ${cards} cards; the most is ${APP_PLUGIN_LIMITS.homeRowCards}.`,
      );
    }
  }
}

/** Everything visible live (ADR 0137 D12): each own kind names how it is seen. */
function checkLiveViews(
  manifest: PluginManifest,
  appPoints: Partial<Record<AppPointName, ContributionDescription[]>>,
  ownKinds: ReadonlySet<string>,
  add: Add,
): void {
  const live = new Map<string, ContributionDescription>();
  for (const entry of appPoints.liveViews ?? []) live.set(String(entry.data.kind), entry);
  const views = new Map<string, ContributionDescription>();
  for (const entry of appPoints.views ?? []) views.set(String(entry.data.id), entry);
  for (const kind of [...ownKinds].sort()) {
    const entry = live.get(kind);
    if (entry === undefined) {
      add(
        'warning',
        'kit.no-live-view',
        manifest.manifestVersion === 2
          ? `The kind ${kind} names no live view: add a liveViews entry (fromFiles, canvas or view), or mode none with a reason when a player can neither see nor hear it.`
          : `The kind ${kind} names no live view: manifest version 1 cannot; with version 2, add a liveViews entry, or mode none with a reason when a player can neither see nor hear it.`,
      );
      continue;
    }
    const mode = entry.data.mode;
    if (
      mode === 'none' &&
      (typeof entry.data.reason !== 'string' || entry.data.reason.trim() === '')
    ) {
      add(
        'error',
        'kit.live-view-invalid',
        `The live view of ${kind} is none without a reason in plain words.`,
      );
    }
    if (mode === 'view') {
      const view = typeof entry.data.view === 'string' ? views.get(entry.data.view) : undefined;
      if (view === undefined) {
        add(
          'error',
          'kit.live-view-invalid',
          `The live view of ${kind} names the view ${String(entry.data.view)}, which the plugin does not have.`,
        );
      } else if (view.data.place !== 'liveView') {
        add(
          'error',
          'kit.live-view-invalid',
          `The view ${String(entry.data.view)} shows the live view of ${kind} but its place is ${String(view.data.place)}, not liveView.`,
        );
      }
    }
    if (mode === 'canvas') {
      for (const side of ['width', 'height'] as const) {
        const value = entry.data[side];
        const max =
          side === 'width' ? APP_PLUGIN_LIMITS.canvasWidth : APP_PLUGIN_LIMITS.canvasHeight;
        if (value !== undefined && (typeof value !== 'number' || value < 1 || value > max)) {
          add(
            'error',
            'plugin.too-large',
            `The canvas live view of ${kind} is ${String(value)} pixels ${side === 'width' ? 'wide' : 'high'}; the most is ${max}.`,
          );
        }
      }
    }
    if (!['fromFiles', 'canvas', 'view', 'none'].includes(String(mode))) {
      add(
        'error',
        'kit.live-view-invalid',
        `The live view of ${kind} has the mode ${String(mode)}; it is fromFiles, canvas, view or none.`,
      );
    }
  }
}

/** Labels a user reads that look like ids. */
function checkLabels(
  description: PluginDescription,
  appPoints: Partial<Record<AppPointName, ContributionDescription[]>>,
  add: Add,
): void {
  const points: Record<string, ContributionDescription[]> = {
    ...description.contributes,
    ...appPoints,
  };
  for (const [point, entries] of Object.entries(points)) {
    if (LABEL_EXEMPT_POINTS.has(point)) continue;
    entries.forEach((entry, index) => {
      const walk = (value: unknown, path: string): void => {
        if (Array.isArray(value)) {
          for (const [at, item] of value.entries()) walk(item, `${path}/${at}`);
          return;
        }
        if (!isRecord(value)) return;
        for (const [key, item] of Object.entries(value)) {
          const at = `${path}/${key}`;
          if (typeof item === 'string' && LABEL_FIELDS.has(key) && looksLikeId(item)) {
            add(
              'warning',
              'kit.label-looks-like-id',
              `${point} ${String(entry.data.id ?? index)}: the ${key} "${item}" reads like an id; write words a player understands.`,
              { path: at },
            );
          } else if (typeof item === 'object') {
            walk(item, at);
          }
        }
      };
      walk(entry.data, `/${point}/${index}`);
    });
  }
}

/** Calls the bundle seems to make without their permission, and permissions it seems not to use. */
function checkPermissions(manifest: PluginManifest, bundle: string, add: Add): void {
  const declared = new Set<string>(
    manifest.manifestVersion === 2
      ? (manifest.permissions ?? []).map((entry) =>
          typeof entry === 'string' ? entry : entry.code,
        )
      : [],
  );
  const seen = new Set<string>();
  for (const [pattern, permission, what] of CALL_PATTERNS) {
    if (!pattern.test(bundle)) continue;
    seen.add(permission);
    if (!declared.has(permission)) {
      add(
        'warning',
        'kit.permission-undeclared',
        `The bundle seems to ${what}, which needs the permission ${permission}; without it the app refuses the call with plugin.permission-denied.`,
        { file: manifest.main },
      );
    }
  }
  const withCalls = new Set<string>(Object.values(HOST_CALL_PERMISSIONS));
  for (const permission of declared) {
    if (withCalls.has(permission) && !seen.has(permission)) {
      add(
        'info',
        'kit.permission-unused',
        `The manifest asks for ${permission}, but the bundle seems not to use it; ask only for what the plugin needs.`,
        {
          file: MANIFEST_FILE,
          path: '/permissions',
        },
      );
    }
  }
}

/** App points with an API range that allows versions without them. */
function checkUse(
  manifest: PluginManifest,
  description: PluginDescription,
  appPoints: Partial<Record<AppPointName, ContributionDescription[]>>,
  add: Add,
): void {
  const usesApp = Object.values(appPoints).some((entries) => (entries?.length ?? 0) > 0);
  const lowest = lowestVersion(manifest.apiVersion);
  if (usesApp && lowest !== null && (lowest[0] < 1 || (lowest[0] === 1 && lowest[1] < 31))) {
    add(
      'warning',
      'kit.api-range-too-low',
      `The plugin uses app points, which plugin API 1.31.0 added, but its apiVersion ${manifest.apiVersion} allows older versions; declare ^1.31.0.`,
      {
        file: MANIFEST_FILE,
        path: '/apiVersion',
      },
    );
  }
  if (description.apiVersion !== manifest.apiVersion) {
    add(
      'info',
      'kit.api-range-differs',
      `The bundle declares apiVersion ${description.apiVersion}, the manifest ${manifest.apiVersion}; the app reads the manifest's.`,
      { file: manifest.main },
    );
  }
}
