/**
 * Which Minecraft a project is made for (ADR 0160 D1): `settings['msm.edition']`, one of
 * `"java"`, `"bedrock"` and `"both"`. A project without the setting is a Java project (every mod
 * made before Bedrock projects stays as it is, ADR 0160 D11), and the setting is written only
 * when the user chooses. A Bedrock project is a setting over a Java target, not a target: code
 * asks the edition here and a target's Bedrock facts by presence, never a target id. Imported as
 * `@msm/core/edition`, a subpath kept out of the package's index so the window's first paint does
 * not carry it.
 *
 * @packageDocumentation
 */

import type { Json, Problem, ProjectEdition } from '@msm/plugin-api';
import { ProblemCodes } from '../problems/codes';
import { EDITION_SETTING } from './edition-setting';

export { EDITION_SETTING } from './edition-setting';

/** Which Minecraft a project is made for: the plugin API's type (since 1.56.0). */
export type { ProjectEdition };

/** Every edition, in the order the app offers them. */
export const PROJECT_EDITIONS: readonly ProjectEdition[] = Object.freeze([
  'java',
  'bedrock',
  'both',
]);

/** The edition of a project without the setting. */
export const DEFAULT_EDITION: ProjectEdition = 'java';

/** Whether `value` is an edition MCSuperMods knows. */
export function isProjectEdition(value: unknown): value is ProjectEdition {
  return value === 'java' || value === 'bedrock' || value === 'both';
}

/** What {@link readProjectEdition} found: the edition, and a problem for a value not known. */
export interface ProjectEditionRead {
  readonly edition: ProjectEdition;
  readonly problems: readonly Problem[];
}

/**
 * Reads the project's edition from its settings: {@link DEFAULT_EDITION} when the setting is
 * absent; the value when it is one MCSuperMods knows; otherwise Java with the warning
 * `project.edition-unknown`.
 */
export function readProjectEdition(settings: Readonly<Record<string, Json>>): ProjectEditionRead {
  const value = settings[EDITION_SETTING];
  if (value === undefined) return { edition: DEFAULT_EDITION, problems: [] };
  if (isProjectEdition(value)) return { edition: value, problems: [] };
  return {
    edition: DEFAULT_EDITION,
    problems: [
      {
        severity: 'warning',
        code: ProblemCodes.projectEditionUnknown,
        message: `MCSuperMods does not know the edition ${JSON.stringify(value)}, so the mod is made for Java.`,
        file: 'msm.project.json',
      },
    ],
  };
}

/** The project's edition (see {@link readProjectEdition}): Java when absent or not known. */
export function projectEdition(settings: Readonly<Record<string, Json>>): ProjectEdition {
  const value = settings[EDITION_SETTING];
  return isProjectEdition(value) ? value : DEFAULT_EDITION;
}

/** Whether a project of `edition` is made for Bedrock (alone or with Java). */
export function editionHasBedrock(edition: ProjectEdition): boolean {
  return edition !== 'java';
}

/**
 * The value to write when the user chooses `edition`, or `undefined` when there is nothing to
 * write: Java on a project without the setting (a mod the user leaves on Java is not changed on
 * disk), or the edition the setting already holds.
 */
export function editionSetting(
  edition: ProjectEdition,
  current: Readonly<Record<string, Json>>,
): ProjectEdition | undefined {
  const now = current[EDITION_SETTING];
  if (now === undefined) return edition === DEFAULT_EDITION ? undefined : edition;
  return now === edition ? undefined : edition;
}
