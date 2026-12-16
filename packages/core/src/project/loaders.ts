/**
 * The mod loaders a project is made for (ADR 0159 D6): `settings['msm.loaders']`, a list of
 * `"fabric"` and `"neoforge"` in the user's order, the first being the one Play runs. A project
 * without the setting is Fabric's (every mod made before NeoForge stays as it is, ADR 0159 D12),
 * and the setting is written only when the user chooses. Imported as `@msm/core/loaders`, a
 * subpath kept out of the package's index so the window's first paint does not carry it.
 *
 * @packageDocumentation
 */

import type { Json, Problem } from '@msm/plugin-api';
import { ProblemCodes } from '../problems/codes';
import { LOADERS_SETTING } from './loaders-setting';

export { LOADERS_SETTING } from './loaders-setting';

/** A mod loader MCSuperMods makes mods for. */
export type ProjectLoader = 'fabric' | 'neoforge';

/** Every loader, in the order the app offers them. */
export const PROJECT_LOADERS: readonly ProjectLoader[] = Object.freeze(['fabric', 'neoforge']);

/** The loaders of a project without the setting. */
export const DEFAULT_LOADERS: readonly ProjectLoader[] = Object.freeze(['fabric']);

/** Whether `name` is a loader MCSuperMods knows. */
export function isProjectLoader(name: unknown): name is ProjectLoader {
  return name === 'fabric' || name === 'neoforge';
}

/** What {@link readProjectLoaders} found: the loaders, and a problem for each name dropped. */
export interface ProjectLoadersRead {
  readonly loaders: readonly ProjectLoader[];
  readonly problems: readonly Problem[];
}

/**
 * Reads the project's loaders from its settings: {@link DEFAULT_LOADERS} when the setting is
 * absent; otherwise the known names in their order, once each. A name MCSuperMods does not know,
 * a value that is not a list of names, or a list with no known name is reported as a warning
 * (`project.unknown-loader`) and dropped; with nothing left, the project is Fabric's.
 */
export function readProjectLoaders(settings: Readonly<Record<string, Json>>): ProjectLoadersRead {
  const value = settings[LOADERS_SETTING];
  if (value === undefined) return { loaders: DEFAULT_LOADERS, problems: [] };
  const problems: Problem[] = [];
  const warn = (message: string): void => {
    problems.push({
      severity: 'warning',
      code: ProblemCodes.projectUnknownLoader,
      message,
      file: 'msm.project.json',
    });
  };
  if (!Array.isArray(value)) {
    warn('The mod loader setting is not a list of loaders, so the mod is made for Fabric.');
    return { loaders: DEFAULT_LOADERS, problems };
  }
  const loaders: ProjectLoader[] = [];
  for (const name of value) {
    if (isProjectLoader(name)) {
      if (!loaders.includes(name)) loaders.push(name);
    } else {
      warn(`MCSuperMods does not know the mod loader ${JSON.stringify(name)}, so it is left out.`);
    }
  }
  return { loaders: loaders.length === 0 ? DEFAULT_LOADERS : loaders, problems };
}

/**
 * The project's loaders (see {@link readProjectLoaders}): `["fabric"]` when the setting is
 * absent, the order kept, unknown names dropped.
 */
export function projectLoaders(settings: Readonly<Record<string, Json>>): readonly ProjectLoader[] {
  return readProjectLoaders(settings).loaders;
}

/**
 * The value to write when the user chooses `loaders`, or `undefined` when there is nothing to
 * write: Fabric alone on a project without the setting (a project the user leaves on Fabric is
 * not changed on disk). New choices are written in {@link PROJECT_LOADERS}' order; when the
 * project already names the same loaders, their order is kept (the first is where Play runs).
 */
export function loadersSetting(
  loaders: readonly ProjectLoader[],
  current: Readonly<Record<string, Json>>,
): ProjectLoader[] | undefined {
  const known = PROJECT_LOADERS.filter((loader) => loaders.includes(loader));
  const chosen = known.length === 0 ? [...DEFAULT_LOADERS] : known;
  if (current[LOADERS_SETTING] === undefined) {
    return sameLoaders(chosen, DEFAULT_LOADERS) ? undefined : chosen;
  }
  const now = projectLoaders(current);
  const same = now.length === chosen.length && chosen.every((loader) => now.includes(loader));
  return same ? [...now] : chosen;
}

/** Whether two lists name the same loaders in the same order. */
export function sameLoaders(a: readonly ProjectLoader[], b: readonly ProjectLoader[]): boolean {
  return a.length === b.length && a.every((loader, index) => loader === b[index]);
}
