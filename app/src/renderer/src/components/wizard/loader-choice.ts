/**
 * **Which mod loader is it for?** (ADR 0159 D6): the words and rules of the loader choice in New
 * project, New's More options and Pack settings, and the version picker's NeoForge line, read from
 * the target's `neoforge` fact (`'stable'`, `'beta'` or absent). Kept apart from `wizard-model.ts`,
 * which the window's first paint holds: only lazy code imports this module.
 *
 * @packageDocumentation
 */

import type { ProjectLoader } from '@msm/core';
import type { TargetFacts } from '@msm/plugin-api';

/** What the user chooses: one loader, or both. */
export type LoaderChoice = 'fabric' | 'neoforge' | 'both';

/** What the loader choice reads of a version. */
export type LoaderFacts = Pick<TargetFacts, 'mcVersion' | 'neoforge'>;

/** The question. */
export const LOADER_QUESTION = 'Which mod loader is it for?';

/** The choices in the order they are offered, each with its name and one line. */
export const LOADER_CHOICES: readonly {
  readonly choice: LoaderChoice;
  readonly label: string;
  readonly line: string;
}[] = Object.freeze([
  { choice: 'fabric', label: 'Fabric', line: 'Fabric: lighter, most mods for new versions' },
  { choice: 'neoforge', label: 'NeoForge', line: 'NeoForge: the big modpacks' },
  { choice: 'both', label: 'Both', line: 'Both: one jar for Fabric and one for NeoForge' },
]);

/** Why a version offers no NeoForge choice. */
export const noNeoForgeLine = (mcVersion: string): string =>
  `NeoForge has no build for Minecraft ${mcVersion} yet`;

/** What the picker says of a version whose NeoForge build is a test (`beta`) build (ADR 0159 D-f). */
export const NEOFORGE_TEST_BUILD_LINE = "NeoForge mods: made with NeoForge's test build";

/**
 * The version picker's NeoForge line for `facts`: that NeoForge has no build for it, that its
 * build is NeoForge's test build, or `null` for a stable build (nothing to say).
 */
export function neoforgeLine(facts: LoaderFacts): string | null {
  if (facts.neoforge === undefined) return noNeoForgeLine(facts.mcVersion);
  return facts.neoforge === 'beta' ? NEOFORGE_TEST_BUILD_LINE : null;
}

/** Whether `choice` can be made for the version (`undefined`: not known yet, Fabric only). */
export function loaderChoiceOffered(choice: LoaderChoice, facts: LoaderFacts | undefined): boolean {
  return choice === 'fabric' || facts?.neoforge !== undefined;
}

/** Why `choice` is greyed for the version, or `null` when it is offered. */
export function loaderChoiceReason(
  choice: LoaderChoice,
  facts: LoaderFacts | undefined,
): string | null {
  if (loaderChoiceOffered(choice, facts) || facts === undefined) return null;
  return noNeoForgeLine(facts.mcVersion);
}

/** `choice` when the version offers it, else Fabric (a version change can take NeoForge away). */
export function offeredChoice(choice: LoaderChoice, facts: LoaderFacts | undefined): LoaderChoice {
  return loaderChoiceOffered(choice, facts) ? choice : 'fabric';
}

/** The loaders of a choice, in the offered order. */
export function loadersOfChoice(choice: LoaderChoice): ProjectLoader[] {
  if (choice === 'both') return ['fabric', 'neoforge'];
  return [choice];
}

/** The choice that names `loaders` (as `projectLoaders` reads them). */
export function choiceOfLoaders(loaders: readonly ProjectLoader[]): LoaderChoice {
  const fabric = loaders.includes('fabric');
  const neoforge = loaders.includes('neoforge');
  if (fabric && neoforge) return 'both';
  return neoforge ? 'neoforge' : 'fabric';
}

/**
 * The loaders a new mod is made with, or `undefined` for Fabric (the default, written nowhere:
 * a new Fabric mod's files are what they were before the choice existed, ADR 0159 D12).
 */
export function newModLoaders(
  choice: LoaderChoice,
  facts: LoaderFacts | undefined,
): ProjectLoader[] | undefined {
  const offered = offeredChoice(choice, facts);
  return offered === 'fabric' ? undefined : loadersOfChoice(offered);
}
