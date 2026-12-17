/**
 * Pack settings (ADR 0148 D1, B1194): what players see of the mod in the pack list, in words.
 * Its common sections are **About the pack** (the mod's name, the description to edit when it is
 * plain text, the pack picture) and **Made for** ("Made for Minecraft" and the version); their More options
 * hold the target's id, the pack formats export writes, and the generated `pack.mcmeta` form
 * (its pack formats hidden, since export writes them) with the filters and overlays. A problem
 * to show opens the form's More options and focuses the field there. A mod brought in from a pack
 * or mod shows **Credit** (ADR 0151 D13, B1253): each source record with its licence in words,
 * **Read the licence**, where it came from and **Remove this credit** behind a confirm. Made for
 * also asks **Which mod loader is it for?** (ADR 0159 D6, B1407), written to `msm.loaders` as one
 * undo step through the registered session, and **Which Minecraft is it for?** (ADR 0160 D2, B1427):
 * a change from Java to Bedrock or Both lists what Bedrock will leave out before it applies; a
 * Bedrock or Both mod names its Bedrock version first and a Bedrock mod has no loader question.
 *
 * @packageDocumentation
 */

import type { Element, Json, Project } from '@msm/core';
import { projectEdition } from '@msm/core/edition';
import { LOADERS_SETTING, loadersSetting, projectLoaders } from '@msm/core/loaders';
import type { PackFormat, Target } from '@msm/plugin-api';
import { type ReactNode, type RefObject, useEffect, useId, useState } from 'react';
import { creditSession, removeCredit } from '../bring-in/credit';
import { sourceRecordsIn } from '../bring-in/licences';
import type { SourceRecord } from '../bring-in/source-record';
import { pngDataUrl } from '../components/AssetList';
import { LicenceLine } from '../components/bring-in/LicenceLine';
import { Button } from '../components/ui/Button';
import { MoreOptions } from '../components/ui/MoreOptions';
import { BedrockVersionLine, PackEdition } from '../components/wizard/EditionChoice';
import { editionHasLoaders, noBedrockOnVersionLine } from '../components/wizard/edition-choice';
import { LoaderChoiceField } from '../components/wizard/LoaderChoice';
import {
  choiceOfLoaders,
  type LoaderChoice,
  loadersOfChoice,
} from '../components/wizard/loader-choice';
import {
  type ChangeOptions,
  type FormProblem,
  inputClass,
  isWithin,
  ProblemList,
  type SchemaFormHandle,
} from '../forms';
import { useBlocksItemsStudioHost } from './blocks-items/host';
import { Section } from './worldgen/parts';

/** The format a target writes, for example `97.1` or `46`. */
export function formatLabel({ major, minor }: PackFormat): string {
  return minor === 0 ? String(major) : `${major}.${minor}`;
}

/** The project's pack picture (`pack.png` at the root of a namespace's assets), if it has one. */
export function packPicturePath(project: Project): string | null {
  for (const namespace of project.namespaces) {
    if (namespace.assets.some((asset) => asset.path === 'pack.png')) {
      return `assets/${namespace.name}/pack.png`;
    }
  }
  return null;
}

/** Props of {@link PackSettings}. */
export interface PackSettingsProps {
  target: Target;
  /** The generated `pack.mcmeta` form, shown in a More options. */
  children: ReactNode;
  project?: Project | undefined;
  element?: Element | undefined;
  onChange?:
    | ((pointer: string, value: Json | undefined, options?: ChangeOptions) => void)
    | undefined;
  problems?: readonly FormProblem[] | undefined;
  /** The form's handle, for focusing a field. */
  formRef?: RefObject<SchemaFormHandle | null> | undefined;
  /** A field the UI asked to focus, or `null`: it holds the form's More options open. */
  focusPointer?: string | null | undefined;
  onFocused?: (() => void) | undefined;
}

function asObject(value: Json | undefined): { [key: string]: Json } {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? value : {};
}

/** The pack picture through the host's thumbnails, or words when there is none. */
function PackPicture({ project }: { project: Project | undefined }) {
  const host = useBlocksItemsStudioHost();
  const path = project === undefined ? null : packPicturePath(project);
  const [url, setUrl] = useState<string | null>(null);
  const revision = host?.revision;
  const thumbnail = host?.thumbnail;
  useEffect(() => {
    if (path === null || thumbnail === undefined) {
      setUrl(null);
      return undefined;
    }
    let live = true;
    void thumbnail(path, 64)
      .then((bytes) => {
        // A `data:` address: the window's content security policy lets pictures load from
        // `data:` and not from `blob:`.
        if (live && bytes.length > 0) setUrl(pngDataUrl(bytes));
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
    // `revision` reloads the picture when the asset changes.
  }, [path, thumbnail, revision]);
  return (
    <div className="flex items-center gap-2 text-sm" data-testid="pack-picture">
      {url !== null && (
        <img src={url} alt="Pack" width={48} height={48} style={{ imageRendering: 'pixelated' }} />
      )}
      <span className="text-muted">
        {path === null
          ? 'No pack picture yet: Home shows your first block or item picture instead.'
          : 'The picture shown beside the pack in the game’s pack list.'}
      </span>
    </div>
  );
}

/** The words of the Credit section (ADR 0151 D13). */
export const CREDIT_WORDS = Object.freeze({
  title: 'Credit',
  why: 'Where the files brought into this mod came from, who made them and their licence.',
  removeConfirm:
    'Remove this credit? The files stay in your mod; only the note of where they came from goes. Undo puts it back.',
  remove: 'Remove this credit',
  removeYes: 'Remove the credit',
  keep: 'Keep it',
  cameFrom: 'Where it came from',
});

/** "Ann", "Ann and Bo", "Ann, Bo and Cy". */
function authorsInWords(authors: readonly string[]): string {
  if (authors.length <= 1) return authors[0] ?? '';
  return `${authors.slice(0, -1).join(', ')} and ${authors[authors.length - 1]}`;
}

/** A record's day in words ("11 December 2026"). */
function broughtInWords(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? iso
    : date.toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
      });
}

/** One source's credit, with Remove this credit behind a confirm. */
function CreditEntry({ project, record }: { project: Project; record: SourceRecord }) {
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canRemove = creditSession() !== null;
  const authors = authorsInWords(record.authors);
  return (
    <li
      className="flex flex-col gap-1 rounded border border-border bg-panel px-2 py-1.5"
      data-testid="pack-credit-source"
    >
      <span className="text-sm">
        <span className="font-medium">{record.name}</span>
        {record.version !== undefined && <span className="text-muted"> {record.version}</span>}
        {authors !== '' && <> by {authors}</>}
      </span>
      <span className="text-muted text-xs">Brought in on {broughtInWords(record.broughtIn)}.</span>
      <LicenceLine
        licenceId={record.licence.id ?? null}
        licenceName={record.licence.name ?? null}
        licenceUrl={record.licence.url ?? null}
        author={record.authors[0] ?? null}
        testId="pack-credit-licence"
      />
      {record.link !== undefined && (
        <a
          href={record.link}
          target="_blank"
          rel="noreferrer"
          className="self-start text-accent text-sm underline-offset-2 hover:underline"
        >
          {CREDIT_WORDS.cameFrom}
        </a>
      )}
      {canRemove && !asking && (
        <Button
          className="self-start"
          data-testid="pack-credit-remove"
          onClick={() => setAsking(true)}
        >
          {CREDIT_WORDS.remove}
        </Button>
      )}
      {canRemove && asking && (
        <div className="flex flex-col gap-1" data-testid="pack-credit-confirm">
          <p className="text-sm">{CREDIT_WORDS.removeConfirm}</p>
          <div className="flex gap-2">
            <Button
              data-testid="pack-credit-remove-yes"
              onClick={() => {
                setAsking(false);
                removeCredit(project.settings, record.sha512).catch((cause: unknown) =>
                  setError(cause instanceof Error ? cause.message : String(cause)),
                );
              }}
            >
              {CREDIT_WORDS.removeYes}
            </Button>
            <Button data-testid="pack-credit-keep" onClick={() => setAsking(false)}>
              {CREDIT_WORDS.keep}
            </Button>
          </div>
        </div>
      )}
      {error !== null && (
        <p className="text-error text-sm" role="alert">
          {error}
        </p>
      )}
    </li>
  );
}

/**
 * **Credit** (ADR 0151 D13): the mod's source records, shown only when it holds brought-in files.
 * Always in view (not under More options): the credit is what the licence asks to keep.
 */
export function PackCredit({ project }: { project: Project | undefined }) {
  const records = project === undefined ? [] : sourceRecordsIn(project.settings);
  if (project === undefined || records.length === 0) return null;
  return (
    <section
      aria-label={CREDIT_WORDS.title}
      data-testid="pack-credit"
      className="flex flex-col gap-2"
    >
      <h3 className="font-medium text-sm">{CREDIT_WORDS.title}</h3>
      <p className="text-muted text-xs">{CREDIT_WORDS.why}</p>
      <ul className="m-0 flex list-none flex-col gap-2 p-0 pl-2">
        {records.map((record) => (
          <CreditEntry
            key={`${record.sha512} ${record.broughtIn}`}
            project={project}
            record={record}
          />
        ))}
      </ul>
    </section>
  );
}

/** The undo label of choosing the mod loader. */
export const CHOOSE_LOADER_LABEL = 'Choose the mod loader';

/**
 * Writes the loaders of `choice` into the mod's settings as one undo step (ADR 0159 D6), or
 * nothing when they are what the mod has (a mod without the setting left on Fabric stays as it is
 * on disk). Resolves once applied.
 *
 * @throws Error When no session is registered.
 */
export async function chooseLoader(
  settings: Readonly<Record<string, Json>>,
  choice: LoaderChoice,
  to = creditSession(),
): Promise<void> {
  const value = loadersSetting(loadersOfChoice(choice), settings);
  if (value === undefined) return;
  const now = settings[LOADERS_SETTING];
  if (
    Array.isArray(now) &&
    now.length === value.length &&
    now.every((name, index) => name === value[index])
  ) {
    return;
  }
  if (to === null) throw new Error('No mod is open.');
  await to.applyChangeset([], CHOOSE_LOADER_LABEL, { settings: { [LOADERS_SETTING]: value } });
}

/** **Which mod loader is it for?** in Made for, read from and written to the mod's settings. */
function PackLoaders({ project, target }: { project: Project; target: Target }) {
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-1" data-testid="pack-loaders">
      <LoaderChoiceField
        facts={target}
        value={choiceOfLoaders(projectLoaders(project.settings))}
        disabled={creditSession() === null}
        onChange={(choice) => {
          setError(null);
          chooseLoader(project.settings, choice).catch((cause: unknown) =>
            setError(cause instanceof Error ? cause.message : String(cause)),
          );
        }}
      />
      {error !== null && (
        <p className="text-error text-sm" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

/** The pack settings view around the generated `pack.mcmeta` form. */
export function PackSettings({
  target,
  children,
  project,
  element,
  onChange,
  problems,
  formRef,
  focusPointer,
  onFocused,
}: PackSettingsProps) {
  const focusing = focusPointer !== null && focusPointer !== undefined;
  const descriptionId = useId();
  // The form is in a More options, held open while a field is asked for (same commit).
  useEffect(() => {
    if (focusPointer === null || focusPointer === undefined) return;
    const form = formRef?.current ?? null;
    if (form === null) {
      onFocused?.();
      return;
    }
    void form.focusPointer(focusPointer).finally(() => onFocused?.());
  }, [focusPointer, formRef, onFocused]);
  const description = asObject(element?.data).pack;
  const edition = project === undefined ? 'java' : projectEdition(project.settings);
  const text = asObject(description).description;
  const own = (problems ?? []).filter((problem) => isWithin(problem.path, '/pack/description'));
  return (
    <section
      aria-label="Pack settings"
      data-testid="pack-settings"
      className="flex flex-col gap-2 px-2"
    >
      <Section
        title="About the pack"
        testId="pack-about"
        why="What players see of your mod in the game’s pack list."
        more={
          <p className="text-muted text-sm">
            The pack picture is a square picture called pack.png beside your mod’s other pictures.
          </p>
        }
      >
        {project !== undefined && (
          <p className="text-sm" data-testid="pack-name">
            Name: {project.name}
          </p>
        )}
        {element !== undefined && onChange !== undefined && (
          <div className="flex flex-col gap-0.5 text-sm">
            <label htmlFor={descriptionId}>Description</label>
            {typeof text === 'string' || text === undefined ? (
              <textarea
                id={descriptionId}
                className={`${inputClass} max-w-120`}
                data-testid="pack-description"
                rows={2}
                value={typeof text === 'string' ? text : ''}
                onChange={(event) =>
                  onChange('/pack/description', event.target.value, {
                    coalesce: 'typing:/pack/description',
                  })
                }
              />
            ) : (
              <span className="text-muted" data-testid="pack-description-styled">
                Written with colours or styles; change it under More options below.
              </span>
            )}
            <ProblemList problems={own} />
          </div>
        )}
        <PackPicture project={project} />
      </Section>
      <Section
        title="Made for"
        testId="pack-version"
        why="The version of Minecraft this mod is made for, and the mod loader it runs on."
        more={
          <p className="text-sm" data-testid="pack-target">
            Target: Minecraft {target.mcVersion} (<code className="font-mono">{target.id}</code>),
            resource pack format {formatLabel(target.packFormats.resource)}, data pack format{' '}
            {formatLabel(target.packFormats.data)}. Export writes the pack formats for you.
          </p>
        }
      >
        {edition === 'java' ? (
          <p className="text-sm" data-testid="pack-made-for">
            Made for Minecraft {target.mcVersion}.
          </p>
        ) : (
          <BedrockVersionLine target={target} />
        )}
        {project !== undefined && (
          <PackEdition
            project={project}
            target={target}
            {...(element === undefined ? {} : { namespace: element.id.split(':')[0] ?? '' })}
            reason={noBedrockOnVersionLine(target.mcVersion)}
            canChoose={creditSession() !== null}
          />
        )}
        {project !== undefined && editionHasLoaders(edition) && (
          <PackLoaders project={project} target={target} />
        )}
      </Section>
      <PackCredit project={project} />
      <MoreOptions storageKey="pack-filters" {...(focusing ? { open: true } : {})}>
        <p className="text-muted text-xs">
          Every setting of the pack, its filters and overlays too.
        </p>
        <div data-testid="schema-form">{children}</div>
      </MoreOptions>
    </section>
  );
}
