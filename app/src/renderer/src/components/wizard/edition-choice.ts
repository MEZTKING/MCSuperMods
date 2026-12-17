/**
 * **Which Minecraft is it for?** (ADR 0160 D1, D2; B1427): the words and rules of the edition
 * choice in New project and Pack settings, and the refusals around a mod made for Bedrock (ADR
 * 0163 D7; B1496). A Bedrock project is a setting over a Java target, so a Bedrock or Both mod
 * starts on the version the picker would preselect among those that can make Bedrock add-ons,
 * found by the version's `loadBedrockAddonFacts` hook alone ({@link findBedrockVersions}), never
 * by a target id or another fact. The window's bundle of the targets leaves that hook out (it
 * runs in main), so in the window main answers from the same hook (`bedrockExport:facts`). The
 * facts also name the namespaces Bedrock keeps for itself (`identifiers.reserved`), which a mod
 * for Bedrock cannot take. Kept apart from `wizard-model.ts`, which the window's first paint
 * holds: only lazy code imports this module.
 *
 * @packageDocumentation
 */

import type { ProjectEdition } from '@msm/core';
import type { BedrockAddonFacts, Target, TargetFacts } from '@msm/plugin-api';
import { useEffect, useRef, useState } from 'react';
import type { BedrockExportPlatform } from '../../../../shared/bedrock-export';
import { pickTargetId } from './wizard-model';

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

/** Why a mod for Bedrock cannot take `namespace`: Bedrock keeps it for itself. */
export const reservedNamespaceLine = (namespace: string): string =>
  `“${namespace}” is Minecraft's own; pick another short name.`;

/** Why a mod for Bedrock or Both cannot move to a version that cannot make Bedrock add-ons. */
export const NO_BEDROCK_MOVE_LINE =
  'This version cannot make Bedrock add-ons, so a mod for Bedrock cannot move to it.';

/** The way out of {@link NO_BEDROCK_MOVE_LINE}. */
export const MAKE_IT_JAVA_FIRST = 'Make it a Java mod first.';

/** A version's facts, with its hooks when known (facts leave the hooks out). */
type FullTarget = (id: string) => Partial<Target> | undefined;

/** A version's Bedrock add-on facts (what the refusals read of them), or `null` without any. */
export type LoadBedrockFacts = (
  targetId: string,
) => Promise<Pick<BedrockAddonFacts, 'identifiers'> | null>;

/**
 * The versions that can make Bedrock add-ons, in the order asked, each with the namespaces
 * Bedrock keeps for itself (`identifiers.reserved`).
 */
export type BedrockVersions = ReadonlyMap<string, readonly string[]>;

/** The window's `bedrockExport` channels, when the preload has them. */
function windowPlatform(): BedrockExportPlatform | undefined {
  return (globalThis as { msm?: { bedrockExport?: BedrockExportPlatform } }).msm?.bedrockExport;
}

/**
 * {@link LoadBedrockFacts} by the version's `loadBedrockAddonFacts` hook alone: the full target's
 * own hook where the bundle has it (Node, main, the tests), else main's answer from the same hook
 * (`bedrockExport:facts`; the window's bundle leaves the hook out), else none.
 */
export function bedrockFactsByHook(
  fullTarget: FullTarget,
  platform: () => BedrockExportPlatform | undefined = windowPlatform,
): LoadBedrockFacts {
  return async (targetId) => {
    const hook = fullTarget(targetId)?.loadBedrockAddonFacts;
    if (hook !== undefined) return hook();
    const channels = platform();
    if (channels === undefined) return null;
    const answer = await channels.facts({ targetId });
    return answer.ok ? answer.facts : null;
  };
}

/**
 * The versions of `targetIds` that can make Bedrock add-ons, by {@link LoadBedrockFacts}: one
 * whose facts load. A version whose facts fail to load cannot.
 */
export async function findBedrockVersions(
  targetIds: readonly string[],
  load: LoadBedrockFacts,
): Promise<BedrockVersions> {
  const found = await Promise.all(
    targetIds.map(async (id) => {
      const facts = await load(id).catch(() => null);
      return facts === null ? null : ([id, [...facts.identifiers.reserved]] as const);
    }),
  );
  return new Map(found.filter((entry) => entry !== null));
}

/**
 * {@link findBedrockVersions} for React: `null` until answered (and again while new ids are
 * asked), then the versions; `null` and nothing asked while `ask` is `false` (a mod for Java asks
 * main nothing). `load` is read when the ids change, so a new function each render asks nothing
 * again.
 */
export function useBedrockVersions(
  targetIds: readonly string[],
  load: LoadBedrockFacts,
  ask = true,
): BedrockVersions | null {
  const key = ask ? targetIds.join('\n') : null;
  const latest = useRef(load);
  latest.current = load;
  const [found, setFound] = useState<{ key: string; versions: BedrockVersions } | null>(null);
  useEffect(() => {
    if (key === null) return;
    let live = true;
    void findBedrockVersions(key === '' ? [] : key.split('\n'), latest.current).then((versions) => {
      if (live) setFound({ key, versions });
    });
    return () => {
      live = false;
    };
  }, [key]);
  return key !== null && found?.key === key ? found.versions : null;
}

/** The namespaces of `namespaces` Bedrock keeps for itself on version `targetId`. */
export function reservedOf(
  versions: BedrockVersions | null,
  targetId: string,
  namespaces: readonly string[],
): string[] {
  const reserved = versions?.get(targetId) ?? [];
  return namespaces.filter((namespace) => reserved.includes(namespace));
}

/** Whether the version can make Bedrock add-ons (`false` while not known). */
export function makesBedrock(
  facts: Pick<TargetFacts, 'id'>,
  versions: BedrockVersions | null,
): boolean {
  return versions?.has(facts.id) ?? false;
}

/**
 * The versions a mod of `edition` can be made for: every one for Java, else those with Bedrock
 * (none while not known).
 */
export function editionTargets(
  edition: ProjectEdition,
  offered: readonly TargetFacts[],
  versions: BedrockVersions | null,
): TargetFacts[] {
  if (edition === 'java') return [...offered];
  return offered.filter((target) => makesBedrock(target, versions));
}

/**
 * The version a new mod of `edition` starts on: the picker's choice (`pickTargetId`) among
 * {@link editionTargets}; for Java, or when no version can make Bedrock add-ons, among all.
 */
export function editionTargetId(
  edition: ProjectEdition,
  offered: readonly TargetFacts[],
  preferred: string,
  versions: BedrockVersions | null,
): string {
  const fitting = editionTargets(edition, offered, versions);
  return pickTargetId(fitting.length === 0 ? offered : fitting, preferred);
}

/**
 * Whether `choice` can be made with the versions offered (Java always; Bedrock and Both while the
 * versions are not known yet, so a choice made meanwhile is kept).
 */
export function editionOffered(
  choice: ProjectEdition,
  offered: readonly TargetFacts[],
  versions: BedrockVersions | null,
): boolean {
  return (
    choice === 'java' || versions === null || editionTargets(choice, offered, versions).length > 0
  );
}

/** `choice` when it can be made, else Java. */
export function offeredEdition(
  choice: ProjectEdition,
  offered: readonly TargetFacts[],
  versions: BedrockVersions | null,
): ProjectEdition {
  return editionOffered(choice, offered, versions) ? choice : 'java';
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
