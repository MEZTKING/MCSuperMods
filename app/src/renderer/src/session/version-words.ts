/**
 * What a Minecraft version does not have yet, in plain words (ADR 0149 D5; B1213): a Paper plugin
 * or a Java project. A release says that this Minecraft does not have it yet and how to move the
 * mod back; a test version keeps the test version's sentence. The session loads this module when
 * an export runs, so it stays out of the first paint; the table's entries for the two codes show
 * the problem's own message (`plain-problems.ts`).
 *
 * @packageDocumentation
 */

import type { Problem } from '@msm/core';
import { NOT_YET_CODES } from './plain-problems';

/** Why a test version has no Paper plugin (kept from B788). */
const NO_PAPER_ON_TEST_VERSION =
  'This mod is made for a test version of Minecraft. PaperMC makes Paper only for released versions, so move your mod to a released version to make a Paper plugin.';
const NO_JAVA_PROJECT_ON_TEST_VERSION =
  'This mod is made for a test version of Minecraft. Move your mod to a released version to export it as a Java project.';

/** What some Minecraft versions do not have yet (ADR 0149 D5): a Paper plugin, a Java project. */
export type NotYetPart = 'paper' | 'java-project';

/** The facts of a Minecraft version the words name: its version and its channel. */
export interface VersionWordsFacts {
  readonly mcVersion: string;
  readonly channel: 'release' | 'snapshot';
}

/**
 * Why the open version has no `part` yet (ADR 0149 D5): for a release, that this Minecraft does
 * not have it yet and how to move the mod back to `backTo` (the newest other version that has it,
 * from the facts; `null` when none has); for a test version, the test version's sentence.
 */
export function notYetWords(
  part: NotYetPart,
  open: VersionWordsFacts,
  backTo: string | null,
): string {
  if (open.channel === 'snapshot') {
    return part === 'paper' ? NO_PAPER_ON_TEST_VERSION : NO_JAVA_PROJECT_ON_TEST_VERSION;
  }
  const what = part === 'paper' ? 'Paper server plugins' : 'Java projects';
  const use = part === 'paper' ? 'make one' : 'export one';
  const first = `Minecraft ${open.mcVersion} does not have ${what} yet`;
  return backTo === null
    ? `${first}.`
    : `${first}: move your mod back to Minecraft ${backTo} with File, Move to another Minecraft version… to ${use}.`;
}

/**
 * `problems` with the message of each not-yet code said for the open version ({@link notYetWords}),
 * so every place that shows a problem's words (Things to fix, the Paper card, the AI helper) says
 * the version's own sentence. `backTo` names, for each part, the version to move back to.
 */
export function withVersionWords<P extends Problem>(
  problems: readonly P[],
  open: VersionWordsFacts,
  backTo: Readonly<Record<NotYetPart, string | null>>,
): P[] {
  return problems.map((problem) => {
    const part: NotYetPart | undefined =
      problem.code === NOT_YET_CODES.paper
        ? 'paper'
        : problem.code === NOT_YET_CODES['java-project']
          ? 'java-project'
          : undefined;
    return part === undefined
      ? problem
      : { ...problem, message: notYetWords(part, open, backTo[part]) };
  });
}
