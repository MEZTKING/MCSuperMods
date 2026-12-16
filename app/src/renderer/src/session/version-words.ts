/**
 * What a Minecraft version does not have yet, in plain words (ADR 0149 D5; B1213): a Paper plugin
 * or a Java project. A release says that this Minecraft does not have it yet and how to move the
 * mod back; a test version keeps the test version's sentence; an older version (ADR 0158 D9) says
 * that MCSuperMods makes it only for newer versions and names the one to move to. The session loads this module when
 * an export runs, so it stays out of the first paint; the table's entries for the two codes show
 * the problem's own message (`plain-problems.ts`). It also says a Bedrock mod's versions, Bedrock's
 * first (ADR 0160 D1, B1427).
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

/** The facts of a Minecraft version the words name: its version, channel and support line. */
export interface VersionWordsFacts {
  readonly mcVersion: string;
  readonly channel: 'release' | 'snapshot';
  /** `'older'` for an older version (ADR 0158 D3), which never gets the part. */
  readonly support?: 'older' | undefined;
}

/**
 * Why the open version has no `part` yet (ADR 0149 D5): for a release, that this Minecraft does
 * not have it yet and how to move the mod back to `backTo` (the newest other version that has it,
 * from the facts; `null` when none has); for a test version, the test version's sentence; for an
 * older version, that MCSuperMods makes it only for newer ones and how to move the mod to `backTo`.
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
  if (open.support === 'older') {
    // ADR 0158 D9: an older version is not given the part; the words name the version that has it.
    const older = `Minecraft ${open.mcVersion} is an older version, and MCSuperMods makes ${what} only for newer ones`;
    return backTo === null
      ? `${older}.`
      : `${older}: move your mod to Minecraft ${backTo} with File, Move to another Minecraft version… to ${use}.`;
  }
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

/**
 * The paired Bedrock version as the export says it (the exporter's `bedrockVersionName`): the
 * second and third of the facts' five numbers.
 */
export function bedrockVersionName(version: readonly number[]): string {
  const [, minor = 0, patch = 0] = version;
  return `${minor}.${patch}`;
}

/**
 * What the version picker says first in a Bedrock or Both mod (ADR 0160 D1 as planned): the
 * paired Bedrock version, then the Java version the mod is made with; only the Java version
 * while the Bedrock one is not known yet.
 */
export function madeForBedrockWords(bedrockVersion: string | null, mcVersion: string): string {
  const java = `made with Minecraft Java ${mcVersion}`;
  return bedrockVersion === null
    ? `${java.charAt(0).toUpperCase()}${java.slice(1)}`
    : `For Bedrock ${bedrockVersion}, ${java}`;
}
