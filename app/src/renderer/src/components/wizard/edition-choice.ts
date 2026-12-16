/**
 * **Which Minecraft is it for?** (ADR 0160 D1, D2; B1427): the words and rules of the edition
 * choice in New project and Pack settings. A Bedrock project is a setting over a Java target, so
 * a Bedrock or Both mod starts on the version the picker would preselect among those that can
 * make Bedrock add-ons, found by the facts' presence (the version picker's own line, "Export for
 * Bedrock"), never by a target id. Kept apart from `wizard-model.ts`, which the window's first
 * paint holds: only lazy code imports this module.
 *
 * @packageDocumentation
 */

import type { ProjectEdition } from '@msm/core';
import type { Target, TargetFacts } from '@msm/plugin-api';
import { NOT_YET_THINGS, pickTargetId } from './wizard-model';

/** The question. */
export const EDITION_QUESTION = 'Which Minecraft is it for?';

/** The choices in the order they are offered, each with its name and one line. */
export const EDITION_CHOICES: readonly {
  readonly choice: ProjectEdition;
  readonly label: string;
  readonly line: string;
}[] = Object.freeze([
  { choice: 'java', label: 'Java', line: 'Java: Windows, Mac and Linux computers, with mods' },
  { choice: 'bedrock', label: 'Bedrock', line: 'Bedrock: phones, tablets, consoles and Windows' },
  { choice: 'both', label: 'Both', line: 'Both: a mod for Java and an add-on for Bedrock' },
]);

/** Why Bedrock and Both are greyed: no version offered can make Bedrock add-ons. */
export const NO_BEDROCK_VERSION_LINE =
  'None of the Minecraft versions here can make Bedrock add-ons yet';

/** Why Pack settings greys Bedrock and Both: the mod's version cannot make Bedrock add-ons. */
export const noBedrockOnVersionLine = (mcVersion: string): string =>
  `Minecraft ${mcVersion} cannot make Bedrock add-ons yet`;

/** The version picker's line for a version that can make Bedrock add-ons (`wizard-model.ts`). */
export const BEDROCK_THING = 'Export for Bedrock';

/** A version's facts, with its hooks when known (facts leave the hooks out). */
type FullTarget = (id: string) => Partial<Target> | undefined;

const noHooks: FullTarget = () => undefined;

/**
 * Whether the version can make Bedrock add-ons: it has Bedrock add-on facts, read by presence as
 * the version picker reads them.
 */
export function makesBedrock(facts: TargetFacts, fullTarget: FullTarget = noHooks): boolean {
  const entry = NOT_YET_THINGS.find((thing) => thing.thing === BEDROCK_THING);
  return entry?.has(facts, fullTarget(facts.id)) ?? false;
}

/** The versions a mod of `edition` can be made for: every one for Java, else those with Bedrock. */
export function editionTargets(
  edition: ProjectEdition,
  offered: readonly TargetFacts[],
  fullTarget: FullTarget = noHooks,
): TargetFacts[] {
  if (edition === 'java') return [...offered];
  return offered.filter((target) => makesBedrock(target, fullTarget));
}

/**
 * The version a new mod of `edition` starts on: the picker's choice (`pickTargetId`) among
 * {@link editionTargets}; for Java, or when no version can make Bedrock add-ons, among all.
 */
export function editionTargetId(
  edition: ProjectEdition,
  offered: readonly TargetFacts[],
  preferred: string,
  fullTarget: FullTarget = noHooks,
): string {
  const fitting = editionTargets(edition, offered, fullTarget);
  return pickTargetId(fitting.length === 0 ? offered : fitting, preferred);
}

/** Whether `choice` can be made with the versions offered (Java always). */
export function editionOffered(
  choice: ProjectEdition,
  offered: readonly TargetFacts[],
  fullTarget: FullTarget = noHooks,
): boolean {
  return choice === 'java' || editionTargets(choice, offered, fullTarget).length > 0;
}

/** `choice` when it can be made, else Java. */
export function offeredEdition(
  choice: ProjectEdition,
  offered: readonly TargetFacts[],
  fullTarget: FullTarget = noHooks,
): ProjectEdition {
  return editionOffered(choice, offered, fullTarget) ? choice : 'java';
}

/** Whether a mod of `edition` asks **Which mod loader is it for?**: a Java side has loaders. */
export function editionHasLoaders(edition: ProjectEdition): boolean {
  return edition !== 'bedrock';
}

/** The undo label of choosing the edition in Pack settings. */
export const CHOOSE_EDITION_LABEL = 'Choose which Minecraft';

/** Pack settings' words around a change to Bedrock or Both. */
export const EDITION_CHANGE_WORDS = {
  /** Over the list of what Bedrock leaves out, before the change applies. */
  heading: 'Before your mod is made for Bedrock, this is what Bedrock will leave out:',
  /** While the list is worked out. */
  counting: 'Working out what Bedrock will leave out…',
  /** The list when Bedrock leaves nothing out. */
  none: 'Nothing is left out.',
  /** Under the list: the mod itself stays as it is. */
  nothingChanges: 'Nothing in your mod changes; this only says which Minecraft it is for.',
  confirm: 'Make it for Bedrock',
  confirmBoth: 'Make it for both',
  cancel: 'Keep it for Java',
} as const;
