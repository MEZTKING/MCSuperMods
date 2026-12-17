/**
 * **Which Minecraft is it for?** (ADR 0160 D1, D2; B1427): three radios, **Java**, **Bedrock** and
 * **Both**, each with its line; Bedrock and Both are greyed with the reason when no version can
 * make Bedrock add-ons. Used by New project (a lazy dialog) and Pack settings (a lazy Studio), so
 * the first paint holds none of it.
 *
 * - {@link BedrockVersionLine}: what the version picker says first in a Bedrock or Both mod, "For
 *   Bedrock <version>, made with Minecraft Java <version>", the Bedrock version asked of main
 *   (`bedrockExport:facts`).
 * - {@link PackEdition}: Pack settings' question. A change from Java to Bedrock or Both first
 *   lists what Bedrock will leave out (the export's own `bedrockExport:plan`, through the export
 *   dialog's lazy gatherer) and applies on the user's word; a change to Java, or between Bedrock
 *   and Both, applies at once. Each change is one undo step on `msm.edition`; no element changes.
 *   Whether the mod's version can make Bedrock add-ons is found by its add-on facts' hook once
 *   Bedrock or Both is asked for (ADR 0163 D7); a mod whose namespace Bedrock keeps for itself
 *   (`minecraft`) is named in the list and cannot change.
 *
 * Test ids: `edition-choice` (the fieldset), `edition-choice-<java|bedrock|both>` (the radios),
 * `edition-choice-reason`, `edition-made-for` (the version line), `pack-edition`,
 * `pack-edition-left-out` (the list before a change), `pack-edition-left-out-row`,
 * `pack-edition-confirm`, `pack-edition-cancel`, `pack-edition-reserved`.
 *
 * @packageDocumentation
 */

import type { Json, Project, ProjectEdition } from '@msm/core';
import { EDITION_SETTING, editionSetting, projectEdition } from '@msm/core/edition';
import type { TargetFacts } from '@msm/plugin-api';
import { targetById } from '@msm/targets';
import { useEffect, useId, useState } from 'react';
import type { BedrockExportPlatform } from '../../../../shared/bedrock-export';
import { creditSession } from '../../bring-in/credit';
import { bedrockVersionName, madeForBedrockWords } from '../../session/version-words';
import type { LeftOutRow } from '../bedrock-export/export-bedrock-model';
import type { OnBedrockSession } from '../bedrock-export/OnBedrockTab';
import { Button, primaryButtonClass } from '../ui/Button';
import {
  bedrockFactsByHook,
  CHOOSE_EDITION_LABEL,
  EDITION_CHANGE_WORDS,
  EDITION_CHOICES,
  EDITION_QUESTION,
  type LoadBedrockFacts,
  NO_BEDROCK_VERSION_LINE,
  reservedNamespaceLine,
  reservedOf,
  useBedrockVersions,
} from './edition-choice';

/** The mod's version's Bedrock add-on facts by its `loadBedrockAddonFacts` hook alone. */
const bedrockFactsOf = bedrockFactsByHook((id) => targetById(id)?.target);

/** Props of {@link EditionChoiceField}. */
export interface EditionChoiceFieldProps {
  value: ProjectEdition;
  onChange(edition: ProjectEdition): void;
  /** Whether Bedrock and Both can be chosen (a version that makes Bedrock add-ons exists). */
  bedrockOffered: boolean;
  /** Why Bedrock and Both are greyed; {@link NO_BEDROCK_VERSION_LINE} when absent. */
  reason?: string;
  /** While `true`, every radio is greyed (a change is being applied). */
  disabled?: boolean;
}

/** The edition question as a group of radios. */
export function EditionChoiceField(props: EditionChoiceFieldProps) {
  const name = useId();
  const chosen = props.bedrockOffered ? props.value : 'java';
  return (
    <fieldset className="m-0 flex flex-col gap-1 border-0 p-0 text-sm" data-testid="edition-choice">
      <legend className="mb-1 p-0">{EDITION_QUESTION}</legend>
      {EDITION_CHOICES.map((entry) => {
        const offered = entry.choice === 'java' || props.bedrockOffered;
        return (
          <label
            key={entry.choice}
            className={`flex min-h-6 items-start gap-2 ${offered ? 'cursor-pointer' : 'text-muted'}`}
          >
            <input
              type="radio"
              name={name}
              className="mt-1"
              data-testid={`edition-choice-${entry.choice}`}
              checked={chosen === entry.choice}
              disabled={!offered || props.disabled === true}
              onChange={() => props.onChange(entry.choice)}
            />
            <span>{entry.line}</span>
          </label>
        );
      })}
      {!props.bedrockOffered && (
        <p className="m-0 text-muted text-xs" data-testid="edition-choice-reason">
          {props.reason ?? NO_BEDROCK_VERSION_LINE}
        </p>
      )}
    </fieldset>
  );
}

/** The window's `bedrockExport` channels, when the preload has them. */
export function windowBedrockPlatform(): BedrockExportPlatform | undefined {
  return (globalThis as { msm?: { bedrockExport?: BedrockExportPlatform } }).msm?.bedrockExport;
}

/** Asks main for the paired Bedrock version of a target, in words; `null` when it has none. */
export type BedrockVersionOf = (targetId: string) => Promise<string | null>;

/** {@link BedrockVersionOf} over the window's channels (`null` without them). */
export const windowBedrockVersion: BedrockVersionOf = async (targetId) => {
  const platform = windowBedrockPlatform();
  if (platform === undefined) return null;
  const answer = await platform.facts({ targetId });
  return answer.ok ? bedrockVersionName(answer.facts.version) : null;
};

/** "For Bedrock <version>, made with Minecraft Java <version>" for the chosen version. */
export function BedrockVersionLine(props: {
  target: Pick<TargetFacts, 'id' | 'mcVersion'>;
  versionOf?: BedrockVersionOf;
}) {
  const { id, mcVersion } = props.target;
  const versionOf = props.versionOf ?? windowBedrockVersion;
  const [bedrock, setBedrock] = useState<{ id: string; name: string | null } | null>(null);
  useEffect(() => {
    let live = true;
    versionOf(id).then(
      (name) => {
        if (live) setBedrock({ id, name });
      },
      () => {
        if (live) setBedrock({ id, name: null });
      },
    );
    return () => {
      live = false;
    };
  }, [id, versionOf]);
  const name = bedrock?.id === id ? bedrock.name : null;
  return (
    <p className="m-0 text-sm" data-testid="edition-made-for">
      {madeForBedrockWords(name, mcVersion)}
    </p>
  );
}

/** Works out what Bedrock will leave out of the open mod (the rows of the export's Left out). */
export type LeftOutOf = (project: Project, target: TargetFacts) => Promise<readonly LeftOutRow[]>;

/**
 * {@link LeftOutOf} through the export's own plan: the dialog's gatherer over the registered
 * session and the window's channels, both loaded on first use.
 *
 * @throws Error When there is no session or no channel, or main cannot plan the add-on.
 */
export const windowLeftOut: LeftOutOf = async (project, target) => {
  const platform = windowBedrockPlatform();
  const [{ gatherRequest }, { leftOutRows }] = await Promise.all([
    import('../bedrock-export/gather'),
    import('../bedrock-export/export-bedrock-model'),
  ]);
  // The registered session is the window's project session (`OnBedrockSession`, structurally).
  const session = creditSession() as unknown as Partial<OnBedrockSession> | null;
  if (
    platform === undefined ||
    session?.registry === undefined ||
    session.availableTargets === undefined ||
    session.kindPlugins === undefined ||
    session.externalPlugins === undefined
  ) {
    throw new Error('MCSuperMods cannot ask what Bedrock gets here.');
  }
  const { registry, kindPlugins, externalPlugins } = session;
  const source = {
    project,
    target: session.availableTargets.find((facts) => facts.id === target.id) ?? target,
    kindOf: (kind: string) => registry.get(kind),
    isPluginKind: (kind: string) => {
      const plugin = kindPlugins.get(kind);
      return externalPlugins.some((state) => state.id === plugin);
    },
  };
  const answer = await platform.plan(await gatherRequest(source, platform));
  if (!answer.ok) throw new Error(answer.message);
  return leftOutRows(answer.plan);
};

/**
 * Writes the edition into the mod's settings as one undo step (ADR 0160 D2), or nothing when it
 * is what the mod has (a mod without the setting left on Java stays as it is on disk). Resolves
 * once applied.
 *
 * @throws Error When no session is registered.
 */
export async function chooseEdition(
  settings: Readonly<Record<string, Json>>,
  edition: ProjectEdition,
  to = creditSession(),
): Promise<void> {
  const value = editionSetting(edition, settings);
  if (value === undefined) return;
  if (to === null) throw new Error('No mod is open.');
  await to.applyChangeset([], CHOOSE_EDITION_LABEL, { settings: { [EDITION_SETTING]: value } });
}

/** A change to Bedrock or Both waiting for the user's word, with what Bedrock leaves out. */
interface PendingEdition {
  readonly to: ProjectEdition;
  /** The list, once worked out. */
  readonly rows?: readonly LeftOutRow[];
}

/** Props of {@link PackEdition}. */
export interface PackEditionProps {
  project: Project;
  /** The mod's version. */
  target: TargetFacts;
  /**
   * Whether the mod's version can make Bedrock add-ons; by default found by its add-on facts'
   * hook once Bedrock or Both is asked for ({@link bedrockFacts}).
   */
  bedrockOffered?: boolean;
  /** The mod's namespace (its pack settings'); one Bedrock keeps for itself refuses a change. */
  namespace?: string;
  /** Test hook: a version's Bedrock add-on facts; by its hook (main's answer in the window). */
  bedrockFacts?: LoadBedrockFacts;
  /** Why Bedrock and Both are greyed on this version. */
  reason?: string;
  /** Test hook: what Bedrock leaves out; the export's plan by default. */
  leftOutOf?: LeftOutOf;
  /** Test hook: writes the choice; {@link chooseEdition} by default. */
  choose?(settings: Readonly<Record<string, Json>>, edition: ProjectEdition): Promise<void>;
  /** Whether a choice can be written (a session is registered). */
  canChoose?: boolean;
}

/** The words of a failure. */
const words = (cause: unknown): string => (cause instanceof Error ? cause.message : String(cause));

/** **Which Minecraft is it for?** in Pack settings' Made for. */
export function PackEdition(props: PackEditionProps) {
  const { project } = props;
  const current = projectEdition(project.settings);
  const [asked, setPending] = useState<PendingEdition | null>(null);
  const [error, setError] = useState<string | null>(null);
  // The version's add-on facts, asked for once Bedrock or Both is (a Java mod asks nothing).
  const [askFacts, setAskFacts] = useState(false);
  const versions = useBedrockVersions(
    [props.target.id],
    props.bedrockFacts ?? bedrockFactsOf,
    props.bedrockOffered === undefined && (askFacts || current !== 'java'),
  );
  const offered = props.bedrockOffered ?? (versions === null || versions.has(props.target.id));
  const pending = offered ? asked : null;
  const reserved = reservedOf(
    versions,
    props.target.id,
    props.namespace === undefined ? [] : [props.namespace],
  );
  const apply = (edition: ProjectEdition): void => {
    setPending(null);
    setError(null);
    (props.choose ?? chooseEdition)(project.settings, edition).catch((cause: unknown) =>
      setError(words(cause)),
    );
  };
  const onChange = (to: ProjectEdition): void => {
    // A change to Java, or between Bedrock and Both, leaves out nothing new: it applies at once.
    if (to === current) setPending(null);
    else if (to === 'java' || current !== 'java') apply(to);
    else {
      setError(null);
      setAskFacts(true);
      const asked = { to };
      setPending(asked);
      const answer = (rows: readonly LeftOutRow[]) =>
        setPending((now) => (now === asked ? { to, rows } : now));
      (props.leftOutOf ?? windowLeftOut)(project, props.target).then(answer, (cause: unknown) => {
        answer([]);
        setError(words(cause));
      });
    }
  };
  const rows = pending?.rows;
  return (
    <div className="flex flex-col gap-2" data-testid="pack-edition">
      <EditionChoiceField
        value={pending?.to ?? current}
        onChange={onChange}
        bedrockOffered={offered || current !== 'java'}
        {...(props.reason === undefined ? {} : { reason: props.reason })}
        disabled={props.canChoose === false}
      />
      {pending !== null && (
        <div
          className="flex flex-col gap-2 rounded border border-border p-3 text-sm"
          data-testid="pack-edition-left-out"
        >
          <p role="status" className="m-0">
            {rows === undefined ? EDITION_CHANGE_WORDS.counting : EDITION_CHANGE_WORDS.heading}
          </p>
          {reserved.map((namespace) => (
            <p
              key={namespace}
              role="alert"
              className="m-0 text-error"
              data-testid="pack-edition-reserved"
            >
              {reservedNamespaceLine(namespace)}
            </p>
          ))}
          {rows !== undefined && error === null && (
            <ul className="m-0 max-h-60 list-none overflow-auto p-0">
              {rows.length === 0 && <li>{EDITION_CHANGE_WORDS.none}</li>}
              {rows.map((row) => (
                <li key={row.key} data-testid="pack-edition-left-out-row">
                  <b>{row.name}</b>
                  {row.part === undefined ? '' : `, ${row.part}`}:{' '}
                  <span className="text-muted">{row.words}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="m-0 text-muted text-xs">{EDITION_CHANGE_WORDS.nothingChanges}</p>
          <span className="flex gap-2">
            <button
              type="button"
              className={primaryButtonClass}
              data-testid="pack-edition-confirm"
              disabled={
                rows === undefined ||
                reserved.length > 0 ||
                (props.bedrockOffered === undefined && versions === null)
              }
              onClick={() => apply(pending.to)}
            >
              {pending.to === 'both'
                ? EDITION_CHANGE_WORDS.confirmBoth
                : EDITION_CHANGE_WORDS.confirm}
            </button>
            <Button data-testid="pack-edition-cancel" onClick={() => setPending(null)}>
              {EDITION_CHANGE_WORDS.cancel}
            </Button>
          </span>
        </div>
      )}
      {error !== null && (
        <p className="m-0 text-error text-sm" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
