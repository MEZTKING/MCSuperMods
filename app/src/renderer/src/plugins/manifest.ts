/**
 * Renderer-side checks of a third-party plugin (ADR 0035 D2): the API range before any code
 * runs, then the worker's description against the manifest (capabilities, reserved
 * namespaces, contribution shapes) and the schema exports against the plugin's namespace.
 * Main has already validated the manifest itself (`pluginManifestSchema`).
 *
 * @packageDocumentation
 */

import { ElementKindRegistry, PluginCompatibilityError, registerPlugin } from '@msm/core';
import { APP_POINT_NAMES, type AppPointName, type Problem } from '@msm/plugin-api';
import { parseVanillaMcdocSymbols, type VanillaMcdocSymbols } from '@msm/schemas';
import {
  PLUGIN_CAPABILITIES,
  type PluginCapability,
  PluginProblemCodes,
  UNSUPPORTED_PLUGIN_CAPABILITIES,
} from '../../../shared/ipc-channels';
import type { PluginManifest } from '../../../shared/platform';
import type { ContributionDescription, PluginDescription } from './sandbox/protocol';

/**
 * For each app point (ADR 0137 D2, manifest version 2): the field that names an entry and the
 * function an entry must have (`null`: data only, Tier 1). A canvas live view needs `draw`,
 * checked apart.
 */
export const APP_POINT_RULES: Readonly<
  Record<AppPointName, { key: string | null; fn: string | null; namespaced: boolean }>
> = Object.freeze({
  commands: { key: 'id', fn: 'run', namespaced: true },
  shortcuts: { key: 'command', fn: null, namespaced: true },
  homeRows: { key: null, fn: null, namespaced: false },
  settingsPages: { key: 'id', fn: null, namespaced: true },
  studioLayouts: { key: 'kind', fn: null, namespaced: true },
  studioSections: { key: 'id', fn: null, namespaced: true },
  views: { key: 'id', fn: 'render', namespaced: true },
  liveViews: { key: 'kind', fn: null, namespaced: true },
  fixes: { key: 'code', fn: 'fix', namespaced: true },
  aiTools: { key: 'name', fn: 'run', namespaced: false },
  themes: { key: 'id', fn: null, namespaced: true },
  tryItTools: { key: 'id', fn: 'use', namespaced: true },
  exportSteps: { key: 'id', fn: 'step', namespaced: true },
  hooks: { key: 'id', fn: 'run', namespaced: true },
  text: { key: 'language', fn: null, namespaced: false },
});

/** Namespaces no external plugin may use (ADR 0035 D2). */
export const RESERVED_NAMESPACES: readonly string[] = Object.freeze(['minecraft', 'msm']);

/** The function each supported contribution point must provide. */
export const REQUIRED_FUNCTIONS: Readonly<Record<PluginCapability, string>> = Object.freeze({
  elementKinds: 'lower',
  elementTemplates: 'data',
  projectStarters: 'build',
  examples: 'build',
  validators: 'validate',
  exporters: 'run',
  importers: 'import',
});

/** String fields each supported contribution point must have. */
const REQUIRED_STRINGS: Readonly<Record<PluginCapability, readonly string[]>> = Object.freeze({
  elementKinds: ['id', 'schema', 'folder'],
  elementTemplates: ['id', 'kind', 'title', 'description', 'category'],
  projectStarters: ['id', 'title', 'description', 'category'],
  examples: ['id', 'title', 'description', 'kind', 'category'],
  validators: ['id'],
  exporters: ['id', 'displayName'],
  importers: ['id', 'displayName'],
});

/** String-array fields each supported contribution point must have. */
const REQUIRED_STRING_ARRAYS: Readonly<Record<PluginCapability, readonly string[]>> = Object.freeze(
  {
    elementKinds: [],
    elementTemplates: [],
    projectStarters: ['layers', 'requiresKinds'],
    examples: ['requiresKinds'],
    validators: ['kinds'],
    exporters: ['layers'],
    importers: ['extensions'],
  },
);

/** The namespace of a plugin id: its first `.`-separated segment. */
export function pluginIdNamespace(id: string): string {
  return id.split('.')[0] ?? id;
}

/**
 * The namespace a contribution id starts with: the text before the first `:`, `.`, `-`, `_`
 * or `/` (`sample:greeting`, `sample.empty-message` and `sample-greeting` are all `sample`).
 */
export function contributionNamespace(id: string): string {
  return id.split(/[:./_-]/)[0] ?? id;
}

/** Whether the host's plugin API version satisfies `range` (core's semver check). */
export function apiVersionProblem(
  manifest: Pick<PluginManifest, 'id' | 'apiVersion'>,
  apiVersion?: string,
): Problem | null {
  try {
    registerPlugin(
      new ElementKindRegistry(),
      { id: manifest.id, apiVersion: manifest.apiVersion, contributes: {} },
      apiVersion === undefined ? {} : { apiVersion },
    );
    return null;
  } catch (error) {
    return {
      severity: 'error',
      code: PluginProblemCodes.apiIncompatible,
      message:
        error instanceof PluginCompatibilityError
          ? error.message
          : `Plugin ${manifest.id}: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
}

/** The outcome of {@link checkDescription}. */
export interface DescriptionCheck {
  /** Warnings (unsupported points) and the errors that refuse the plugin. */
  problems: Problem[];
  /** Whether any problem refuses the plugin. */
  refused: boolean;
  /** The supported points the plugin contributes, with their entries. */
  points: Partial<Record<PluginCapability, ContributionDescription[]>>;
  /** The app points a version 2 plugin contributes (ADR 0137 D2), with their entries. */
  appPoints: Partial<Record<AppPointName, ContributionDescription[]>>;
}

const problem = (code: string, message: string, severity: Problem['severity'] = 'error') => ({
  severity,
  code,
  message,
});

/**
 * Checks a worker's description against its manifest: the same id; every contributed point
 * declared (`plugin.capability-missing`); `editors`, `commands` and `targets` ignored with a
 * warning (`plugin.capability-unsupported`); no id in the `minecraft` or `msm` namespace
 * (`plugin.reserved-namespace`); each entry with its data fields and function
 * (`plugin.refused`).
 *
 * Manifest version 2 (ADR 0137, B842): the app points are supported when declared, `commands`
 * among them (still unsupported in version 1, which is unchanged); each entry needs its key and
 * its function ({@link APP_POINT_RULES}), its id outside the reserved namespaces, and a live
 * view only for one of the plugin's own kinds. `editors` and `targets` stay unsupported.
 */
export function checkDescription(
  description: PluginDescription,
  manifest: PluginManifest,
): DescriptionCheck {
  const problems: Problem[] = [];
  const points: DescriptionCheck['points'] = {};
  if (description.id !== manifest.id) {
    problems.push(
      problem(
        PluginProblemCodes.refused,
        `The bundle registers plugin ${JSON.stringify(description.id)}, but the manifest names ${manifest.id}.`,
      ),
    );
  }
  const declared = new Set<string>(manifest.capabilities);
  const appPoints: DescriptionCheck['appPoints'] = {};
  const version2 = manifest.manifestVersion === 2;
  const ownKinds = new Set(
    (description.contributes.elementKinds ?? []).map((entry) => String(entry.data.id)),
  );
  for (const [point, entries] of Object.entries(description.contributes)) {
    if (entries.length === 0) continue;
    if (version2 && (APP_POINT_NAMES as readonly string[]).includes(point)) {
      const appPoint = point as AppPointName;
      if (!declared.has(appPoint)) {
        problems.push(
          problem(
            PluginProblemCodes.capabilityMissing,
            `${manifest.id} contributes ${point}, which its msm-plugin.json does not list in "capabilities".`,
          ),
        );
        continue;
      }
      problems.push(...checkAppEntries(manifest.id, appPoint, entries, ownKinds));
      appPoints[appPoint] = entries;
      continue;
    }
    if ((UNSUPPORTED_PLUGIN_CAPABILITIES as readonly string[]).includes(point)) {
      problems.push(
        problem(
          PluginProblemCodes.capabilityUnsupported,
          `${manifest.id} contributes ${point}, which external plugins cannot use; they are ignored.`,
          'warning',
        ),
      );
      continue;
    }
    if (!(PLUGIN_CAPABILITIES as readonly string[]).includes(point)) continue;
    const capability = point as PluginCapability;
    if (!declared.has(capability)) {
      problems.push(
        problem(
          PluginProblemCodes.capabilityMissing,
          `${manifest.id} contributes ${point}, which its msm-plugin.json does not list in "capabilities".`,
        ),
      );
      continue;
    }
    for (const entry of entries) {
      const id = entry.data.id;
      const label = typeof id === 'string' ? id : '(no id)';
      for (const field of REQUIRED_STRINGS[capability]) {
        if (typeof entry.data[field] !== 'string' || entry.data[field] === '') {
          problems.push(
            problem(
              PluginProblemCodes.refused,
              `${manifest.id}: ${point} entry ${label} has no string field "${field}".`,
            ),
          );
        }
      }
      for (const field of REQUIRED_STRING_ARRAYS[capability]) {
        const value = entry.data[field];
        if (!Array.isArray(value) || !value.every((item) => typeof item === 'string')) {
          problems.push(
            problem(
              PluginProblemCodes.refused,
              `${manifest.id}: ${point} entry ${label} has no string list "${field}".`,
            ),
          );
        }
      }
      if (!entry.functions.includes(REQUIRED_FUNCTIONS[capability])) {
        problems.push(
          problem(
            PluginProblemCodes.refused,
            `${manifest.id}: ${point} entry ${label} has no ${REQUIRED_FUNCTIONS[capability]} function.`,
          ),
        );
      }
      if (typeof id === 'string' && RESERVED_NAMESPACES.includes(contributionNamespace(id))) {
        problems.push(
          problem(
            PluginProblemCodes.reservedNamespace,
            `${manifest.id}: ${point} id ${id} uses the reserved ${contributionNamespace(id)} namespace.`,
          ),
        );
      }
    }
    points[capability] = entries;
  }
  return {
    problems,
    refused: problems.some((entry) => entry.severity === 'error'),
    points,
    appPoints,
  };
}

/** The problems of one app point's entries (see {@link checkDescription}). */
export function checkAppEntries(
  pluginId: string,
  point: AppPointName,
  entries: readonly ContributionDescription[],
  ownKinds: ReadonlySet<string>,
): Problem[] {
  const rules = APP_POINT_RULES[point];
  const problems: Problem[] = [];
  const seen = new Set<string>();
  for (const entry of entries) {
    if (rules.key === null) continue;
    const key = entry.data[rules.key];
    if (typeof key !== 'string' || key === '') {
      problems.push(
        problem(
          PluginProblemCodes.refused,
          `${pluginId}: a ${point} entry has no string field "${rules.key}".`,
        ),
      );
      continue;
    }
    if (seen.has(key)) {
      problems.push(
        problem(PluginProblemCodes.refused, `${pluginId}: ${point} has two entries ${key}.`),
      );
    }
    seen.add(key);
    const fn =
      point === 'liveViews' && entry.data.mode === 'canvas' ? 'draw' : (rules.fn ?? undefined);
    if (fn !== undefined && !entry.functions.includes(fn)) {
      problems.push(
        problem(
          PluginProblemCodes.refused,
          `${pluginId}: ${point} entry ${key} has no ${fn} function.`,
        ),
      );
    }
    if (rules.namespaced && RESERVED_NAMESPACES.includes(contributionNamespace(key))) {
      problems.push(
        problem(
          PluginProblemCodes.reservedNamespace,
          `${pluginId}: ${point} ${key} uses the reserved ${contributionNamespace(key)} namespace.`,
        ),
      );
    }
    if (point === 'liveViews' && !ownKinds.has(key)) {
      problems.push(
        problem(
          PluginProblemCodes.refused,
          `${pluginId}: the live view for ${key} is not for one of its own kinds.`,
        ),
      );
    }
  }
  return problems;
}

/** The outcome of {@link parsePluginSchemas}. */
export type SchemaCheck =
  | { ok: true; symbols: VanillaMcdocSymbols[] }
  | { ok: false; problem: Problem };

/**
 * Parses a plugin's schema exports and checks that every type path lies under
 * `::<namespace>::` and every dispatcher under `<namespace>:`, where the namespace is the
 * plugin id's first segment. Anything else is `plugin.refused` (a plugin cannot replace or
 * extend vanilla or MSM types).
 */
export function parsePluginSchemas(
  manifest: PluginManifest,
  texts: readonly string[],
): SchemaCheck {
  const namespace = pluginIdNamespace(manifest.id);
  const symbols: VanillaMcdocSymbols[] = [];
  for (const [index, text] of texts.entries()) {
    const file = manifest.schemas[index] ?? `schema ${index + 1}`;
    let parsed: VanillaMcdocSymbols;
    try {
      parsed = parseVanillaMcdocSymbols(JSON.parse(text) as unknown);
    } catch (error) {
      return {
        ok: false,
        problem: problem(
          PluginProblemCodes.refused,
          `${manifest.id}: ${file} is not an mcdoc symbol export: ${error instanceof Error ? error.message : String(error)}`,
        ),
      };
    }
    const outside = [
      ...Object.keys(parsed.mcdoc).filter((path) => !path.startsWith(`::${namespace}::`)),
      ...Object.keys(parsed.dispatchers).filter((name) => !name.startsWith(`${namespace}:`)),
    ];
    if (outside.length > 0) {
      return {
        ok: false,
        problem: problem(
          PluginProblemCodes.refused,
          `${manifest.id}: ${file} defines ${outside.slice(0, 3).join(', ')}${outside.length > 3 ? ' and more' : ''} outside its namespace ::${namespace}.`,
        ),
      };
    }
    symbols.push(parsed);
  }
  return { ok: true, symbols };
}

/** The Tier 1 points a manifest's `data` file may hold (`PluginDataFile`). */
export const DATA_FILE_POINTS: readonly AppPointName[] = Object.freeze([
  'shortcuts',
  'homeRows',
  'settingsPages',
  'studioLayouts',
  'studioSections',
  'themes',
  'liveViews',
]);

/** The outcome of {@link mergeDataFile}. */
export interface DataFileMerge {
  /** The app points: the data file's entries first, then the description's others. */
  appPoints: Partial<Record<AppPointName, ContributionDescription[]>>;
  /** Warnings, and the errors that refuse the plugin. */
  problems: Problem[];
}

/**
 * Tier 1 data (ADR 0137 D2; B841's notes; B842's decision): from both the manifest's `data`
 * file and the worker's description. The data file is read before any code runs, so it is the
 * place for Tier 1; a plugin whose words need code (a home row built from the open mod) may
 * still describe them. An entry in both keeps the data file's fields; the description's copy
 * is left out with a warning, but its functions stay on the entry (a canvas live view's
 * `draw`). A point in the file must be listed in `capabilities`; keys other than the Tier 1
 * points are ignored with a warning; a file that is not JSON refuses the plugin.
 *
 * @param manifest - The plugin's manifest (version 2 names the file; version 1 has none).
 * @param text - The data file's text from main, or `null`/`undefined` when there is none.
 * @param described - The app points of the worker's description ({@link checkDescription}).
 * @param ownKinds - The plugin's own kinds (a live view must be for one).
 */
export function mergeDataFile(
  manifest: PluginManifest,
  text: string | null | undefined,
  described: DescriptionCheck['appPoints'],
  ownKinds: ReadonlySet<string>,
): DataFileMerge {
  if (manifest.manifestVersion !== 2 || manifest.data === undefined) {
    return { appPoints: described, problems: [] };
  }
  if (typeof text !== 'string') {
    return {
      appPoints: described,
      problems: [
        problem(
          PluginProblemCodes.manifestInvalid,
          `${manifest.id}: its data file ${manifest.data} could not be read.`,
        ),
      ],
    };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    return {
      appPoints: described,
      problems: [
        problem(
          PluginProblemCodes.manifestInvalid,
          `${manifest.id}: its data file ${manifest.data} is not JSON (${error instanceof Error ? error.message : String(error)}).`,
        ),
      ],
    };
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return {
      appPoints: described,
      problems: [
        problem(
          PluginProblemCodes.manifestInvalid,
          `${manifest.id}: its data file ${manifest.data} must hold one object.`,
        ),
      ],
    };
  }
  const problems: Problem[] = [];
  const appPoints: DataFileMerge['appPoints'] = { ...described };
  const declared = new Set<string>(manifest.capabilities);
  for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
    if (!(DATA_FILE_POINTS as readonly string[]).includes(key)) {
      problems.push(
        problem(
          PluginProblemCodes.capabilityUnsupported,
          `${manifest.id}: its data file's ${key} is not a Tier 1 point; it is ignored.`,
          'warning',
        ),
      );
      continue;
    }
    const point = key as AppPointName;
    if (!Array.isArray(value)) {
      problems.push(
        problem(
          PluginProblemCodes.refused,
          `${manifest.id}: ${point} in its data file must be a list.`,
        ),
      );
      continue;
    }
    if (!declared.has(point)) {
      problems.push(
        problem(
          PluginProblemCodes.capabilityMissing,
          `${manifest.id}'s data file holds ${point}, which its msm-plugin.json does not list in "capabilities".`,
        ),
      );
      continue;
    }
    const rules = APP_POINT_RULES[point];
    const fromCode = described[point] ?? [];
    const keyOf = (data: Record<string, unknown>) =>
      rules.key === null ? undefined : (data[rules.key] as unknown);
    const fileEntries: ContributionDescription[] = value.map((entry) => {
      const data =
        typeof entry === 'object' && entry !== null && !Array.isArray(entry)
          ? (entry as Record<string, unknown>)
          : {};
      const twin = fromCode.find(
        (other) => rules.key !== null && keyOf(other.data) === keyOf(data),
      );
      return {
        data: data as ContributionDescription['data'],
        functions: twin?.functions ?? [],
      };
    });
    const fileKeys = new Set(fileEntries.map((entry) => keyOf(entry.data)));
    const rest = fromCode.filter((entry) => {
      const entryKey = keyOf(entry.data);
      if (rules.key === null || !fileKeys.has(entryKey)) return true;
      if (entry.functions.length === 0) {
        problems.push(
          problem(
            PluginProblemCodes.refused,
            `${manifest.id}: ${point} ${String(entryKey)} is in both its data file and its code; the data file's is used.`,
            'warning',
          ),
        );
      }
      return false;
    });
    const merged = [...fileEntries, ...rest];
    problems.push(...checkAppEntries(manifest.id, point, fileEntries, ownKinds));
    appPoints[point] = merged;
  }
  return { appPoints, problems };
}

/** The language of `locales/<language>.json`, or `null`. */
export function localeLanguage(path: string): string | null {
  const match = /^locales\/([A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*)\.json$/.exec(path);
  return match?.[1] ?? null;
}

/** The outcome of {@link parseLocales}. */
export interface LocaleParse {
  /** The words by language, then key. */
  locales: Record<string, Record<string, string>>;
  /** Warnings: a file left out (the plugin's own words are used for its language). */
  problems: Problem[];
}

/**
 * The plugin's words in other languages (ADR 0137 D10; B842's decision): every
 * `locales/<language>.json` main served is parsed here, before the worker starts, and handed
 * to the bootstrap whole, because `PluginContext.text()` answers at once. A file that is not
 * an object of strings is left out with a warning; the plugin still loads.
 */
export function parseLocales(
  manifest: PluginManifest,
  files: Record<string, string> | undefined,
): LocaleParse {
  const locales: LocaleParse['locales'] = {};
  const problems: Problem[] = [];
  if (manifest.manifestVersion !== 2) return { locales, problems };
  for (const path of manifest.locales ?? []) {
    const language = localeLanguage(path);
    const text = files?.[path];
    const leftOut = (why: string) =>
      problems.push(
        problem(
          PluginProblemCodes.manifestInvalid,
          `${manifest.id}: ${path} is left out (${why}); its own words are shown instead.`,
          'warning',
        ),
      );
    if (language === null) {
      leftOut('the name is not locales/<language>.json');
      continue;
    }
    if (typeof text !== 'string') {
      leftOut('it could not be read');
      continue;
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      leftOut('it is not JSON');
      continue;
    }
    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      Array.isArray(parsed) ||
      !Object.values(parsed).every((value) => typeof value === 'string')
    ) {
      leftOut('it must be one object of words');
      continue;
    }
    const words: Record<string, string> = Object.create(null) as Record<string, string>;
    for (const [key, value] of Object.entries(parsed as Record<string, string>)) words[key] = value;
    locales[language] = words;
  }
  return { locales, problems };
}
