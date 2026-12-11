/**
 * **Export for Bedrock…** (ADR 0155 D1, D9, D12, D15; B1312): the card **What Bedrock gets**
 * (counts by part, the add-on's version), **Left out** (each element or part with its sentence and
 * **Show**), **Save as**, and under More options the layout (one `.mcaddon`, two `.mcpack` files
 * or two folders), the version and **New UUIDs**; then **Export…**, which main runs (it asks
 * where to save); after it the files written, **Show in folder**, **Open in Minecraft** where
 * main can open the add-on (Windows), and the report.
 *
 * The card is the add-on's live view (ADR 0119 D1): it reads the same plan main runs for the
 * export and asks again 300 ms after each edit or choice while the dialog is open. The record
 * main returns is written to the mod's settings once, by the host, after each export.
 *
 * Loaded on demand (`open.ts`), with its gatherer and the exporter's identifier rules.
 *
 * @packageDocumentation
 */

import type { BedrockAddonOutput, BedrockElementRef } from '@msm/exporters/bedrock-addon';
import type { Json, Problem, Project } from '@msm/plugin-api';
import { Dialog } from 'radix-ui';
import { type ReactNode, useCallback, useId, useMemo, useState } from 'react';
import {
  BEDROCK_EXPORT_RECORD_SETTING,
  type BedrockExportPlatform,
} from '../../../../shared/bedrock-export';
import type { ProjectSession } from '../../session/project-session';
import { Button, primaryButtonClass } from '../ui/Button';
import { DialogContent, DialogRoot } from '../ui/DialogContent';
import { MoreOptions } from '../ui/MoreOptions';
import {
  BEDROCK_WORDS,
  keptVersion,
  LAYOUTS,
  layoutSentence,
  leftOutRows,
  parseVersion,
  sizeWords,
  versionHigher,
  versionText,
} from './export-bedrock-model';
import type { BedrockExportChoices, BedrockGatherSource } from './gather';
import { LeftOutList } from './LeftOutList';
import { type BedrockExportState, useBedrockExport } from './use-bedrock-export';
import { WhatBedrockGets } from './WhatBedrockGets';

/** Props of {@link ExportBedrockDialog}; B1313 and B1317 build in through these only. */
export interface ExportBedrockDialogProps {
  /** The open mod and how to read its kinds. */
  readonly source: BedrockGatherSource;
  /** The `bedrockExport:*` channels. */
  readonly platform: BedrockExportPlatform;
  /** Writes the add-on record to the mod's settings (one undo step) after an export. */
  onRecord(record: Json): Promise<void> | void;
  /** **Show** on a left-out line: the host closes the dialog and opens the thing. */
  onShowElement(element: BedrockElementRef): void;
  /** A problem of the export in plain words (B1317); its message when absent. */
  problemWords?(problem: Problem): string;
  onClose(): void;
}

function Section(props: { heading: string; testId: string; children: ReactNode }) {
  return (
    <section
      aria-label={props.heading}
      className="flex flex-col gap-1.5 rounded border border-border p-3"
      data-testid={props.testId}
    >
      <h3 className="font-semibold text-sm">{props.heading}</h3>
      {props.children}
    </section>
  );
}

/** The four UUIDs of the record, in words (ADR 0155 D9). */
const UUID_LABELS = [
  ['behaviour', 'Behaviour pack'],
  ['behaviourData', 'Its data module'],
  ['resources', 'Resource pack'],
  ['resourcesModule', 'Its resources module'],
] as const;

/** The three numbers of a version, in words. */
const ORDINALS = ['first', 'second', 'third'] as const;

const inputClass =
  'w-16 rounded-control border border-border-strong bg-bg px-1.5 py-0.5 text-sm text-text';

/** The layout, the version and New UUIDs (More options). */
function Options(props: {
  state: BedrockExportState;
  output: BedrockAddonOutput;
  onOutput(output: BedrockAddonOutput): void;
  versionParts: readonly string[] | null;
  onVersionParts(parts: readonly string[]): void;
  last: readonly [number, number, number] | undefined;
  newUuids: boolean;
  onNewUuids(on: boolean): void;
}) {
  const { state } = props;
  const plan = state.plan.kind === 'ready' ? state.plan.plan : undefined;
  const shown = plan?.record?.version;
  const parts =
    props.versionParts ?? (shown === undefined ? ['', '', ''] : shown.map((part) => String(part)));
  const typed = props.versionParts === null ? undefined : parseVersion(props.versionParts);
  const layoutName = useId();
  const names = ['major', 'minor', 'patch'] as const;
  return (
    <div className="flex flex-col gap-3 text-sm">
      <fieldset className="flex flex-col gap-1" data-testid="bedrock-layouts">
        <legend className="font-medium">{BEDROCK_WORDS.layoutHeading}</legend>
        {LAYOUTS.map((layout) => (
          <label key={layout.output} className="flex items-start gap-1.5">
            <input
              type="radio"
              name={layoutName}
              className="mt-1"
              checked={props.output === layout.output}
              data-testid={`bedrock-layout-${layout.output}`}
              onChange={() => props.onOutput(layout.output)}
            />
            <span>
              {layout.label} <span className="text-muted">{layout.help}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <fieldset className="flex flex-col gap-1" data-testid="bedrock-version-field">
        <legend className="font-medium">{BEDROCK_WORDS.versionHeading}</legend>
        <div className="flex items-center gap-1">
          {names.map((name, index) => (
            <span key={name} className="flex items-center gap-1">
              {index > 0 && <span aria-hidden>.</span>}
              <input
                className={inputClass}
                inputMode="numeric"
                aria-label={`${BEDROCK_WORDS.versionHeading}, ${ORDINALS[index]} number`}
                data-testid={`bedrock-version-${name}`}
                value={parts[index] ?? ''}
                onChange={(event) => {
                  const next = [...parts];
                  next[index] = event.target.value;
                  props.onVersionParts(next);
                }}
              />
            </span>
          ))}
        </div>
        {props.versionParts !== null && typed === undefined && (
          <p className="text-error text-xs" role="alert" data-testid="bedrock-version-bad">
            {BEDROCK_WORDS.versionUnset}
          </p>
        )}
        {typed !== undefined && props.last !== undefined && !versionHigher(typed, props.last) && (
          <p className="text-warning text-xs" data-testid="bedrock-version-not-higher">
            {BEDROCK_WORDS.versionNotHigher(props.last.join('.'))}
          </p>
        )}
      </fieldset>
      <div className="flex flex-col gap-1">
        <label className="flex items-center gap-1.5">
          <input
            type="checkbox"
            checked={props.newUuids}
            data-testid="bedrock-new-uuids"
            onChange={(event) => props.onNewUuids(event.target.checked)}
          />
          <span className="font-medium">{BEDROCK_WORDS.newUuids}</span>
        </label>
        <p className="text-muted text-xs">{BEDROCK_WORDS.newUuidsHelp}</p>
        {plan?.record !== undefined && (
          <dl className="grid grid-cols-[auto_1fr] gap-x-2 text-xs" data-testid="bedrock-uuids">
            {UUID_LABELS.map(([key, label]) => (
              <div key={key} className="contents">
                <dt className="text-muted">{label}</dt>
                <dd className="m-0 font-mono">{plan.record?.uuids[key]}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </div>
  );
}

/** What the dialog shows after an export. */
function Done(props: { state: BedrockExportState; problemWords?(problem: Problem): string }) {
  const { state } = props;
  if (state.build.kind !== 'done') return null;
  const { answer } = state.build;
  return (
    <div className="flex flex-col gap-2" data-testid="bedrock-done">
      <p className="font-medium text-sm" role="status">
        {BEDROCK_WORDS.exported}{' '}
        <span className="font-normal text-muted">
          {`Add-on version ${versionText(answer.record)}. ${BEDROCK_WORDS.reportBeside}`}
        </span>
      </p>
      <ul className="m-0 list-disc pl-5 text-sm" data-testid="bedrock-written">
        {answer.written.map((file) => (
          <li key={file.name}>
            {file.name} <span className="text-muted">({sizeWords(file.bytes)})</span>
          </li>
        ))}
      </ul>
      {answer.problems.length > 0 && (
        <ul className="m-0 list-disc pl-5 text-sm" data-testid="bedrock-problems">
          {answer.problems.map((problem, index) => (
            // Two problems may read the same; their place tells them apart.
            <li key={index}>{props.problemWords?.(problem) ?? problem.message}</li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button data-testid="bedrock-show-in-folder" onClick={() => void state.showInFolder()}>
          {BEDROCK_WORDS.showInFolder}
        </Button>
        {answer.canOpenInMinecraft && (
          <Button
            data-testid="bedrock-open-in-minecraft"
            title={BEDROCK_WORDS.openInMinecraftHelp}
            onClick={() => void state.openInMinecraft()}
          >
            {BEDROCK_WORDS.openInMinecraft}
          </Button>
        )}
      </div>
      {state.openMessage !== null && (
        <p className="text-error text-sm" role="alert" data-testid="bedrock-open-failed">
          {state.openMessage}
        </p>
      )}
      <details className="text-sm" data-testid="bedrock-report">
        <summary className="cursor-pointer">{BEDROCK_WORDS.report}</summary>
        <pre className="mt-1 max-h-60 overflow-auto whitespace-pre-wrap rounded border border-border p-2 text-xs">
          {answer.report}
        </pre>
      </details>
    </div>
  );
}

/** The dialog; see the module comment. */
export function ExportBedrockDialog(props: ExportBedrockDialogProps) {
  const [output, setOutput] = useState<BedrockAddonOutput>('mcaddon');
  const [newUuids, setNewUuids] = useState(false);
  const [versionParts, setVersionParts] = useState<readonly string[] | null>(null);
  const typed = versionParts === null ? undefined : parseVersion(versionParts);
  const versionKey = typed === undefined ? '' : typed.join('.');
  const choices = useMemo<BedrockExportChoices>(() => {
    const version = versionKey === '' ? undefined : parseVersion(versionKey.split('.'));
    return { output, newUuids, ...(version === undefined ? {} : { version }) };
  }, [output, newUuids, versionKey]);
  // The one-off choices go back once an export has written them into the record.
  const onExported = useCallback(() => {
    setNewUuids(false);
    setVersionParts(null);
  }, []);
  const state = useBedrockExport({
    source: props.source,
    platform: props.platform,
    choices,
    onRecord: props.onRecord,
    onExported,
  });
  const last = keptVersion(props.source.project.settings[BEDROCK_EXPORT_RECORD_SETTING]);
  const { plan, build } = state;
  const done = build.kind === 'done';
  const canExport =
    plan.kind === 'ready' &&
    build.kind !== 'exporting' &&
    !(versionParts !== null && typed === undefined);
  return (
    <DialogRoot
      open
      onOpenChange={(open) => {
        if (!open) props.onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/40" />
        <DialogContent
          aria-describedby={undefined}
          data-testid="bedrock-dialog"
          size="large"
          className="fixed top-1/2 left-1/2 z-50 flex -translate-x-1/2 -translate-y-1/2 flex-col gap-2 overflow-auto rounded-md border border-border bg-panel p-4 text-text shadow-lg"
        >
          <Dialog.Title className="font-semibold text-base">{BEDROCK_WORDS.title}</Dialog.Title>
          {done ? (
            <Done
              state={state}
              {...(props.problemWords === undefined ? {} : { problemWords: props.problemWords })}
            />
          ) : (
            <>
              <p className="text-sm" data-testid="bedrock-intro">
                {BEDROCK_WORDS.intro}
              </p>
              <Section heading={BEDROCK_WORDS.card} testId="bedrock-card">
                <div data-state={plan.kind} data-testid="bedrock-card-state" className="contents">
                  {plan.kind === 'checking' && (
                    <p className="text-muted text-sm" role="status">
                      {BEDROCK_WORDS.checking}
                    </p>
                  )}
                  {plan.kind === 'failed' && (
                    <p
                      className="text-error text-sm"
                      role="alert"
                      data-testid="bedrock-card-failed"
                    >
                      {BEDROCK_WORDS.failed} {plan.message}
                    </p>
                  )}
                  {plan.kind === 'ready' && <WhatBedrockGets plan={plan.plan} />}
                </div>
              </Section>
              {plan.kind === 'ready' && (
                <Section heading={BEDROCK_WORDS.leftOutHeading} testId="bedrock-left-out">
                  <LeftOutList rows={leftOutRows(plan.plan)} onShow={props.onShowElement} />
                </Section>
              )}
              <Section heading={BEDROCK_WORDS.saveAsHeading} testId="bedrock-save-as">
                <p className="text-sm" data-testid="bedrock-save-as-words">
                  {layoutSentence(output)}
                </p>
                {newUuids && (
                  <p className="text-sm" data-testid="bedrock-new-uuids-on">
                    {BEDROCK_WORDS.newUuidsOn}
                  </p>
                )}
                <MoreOptions storageKey="bedrock-export">
                  <Options
                    state={state}
                    output={output}
                    onOutput={setOutput}
                    versionParts={versionParts}
                    onVersionParts={setVersionParts}
                    last={last}
                    newUuids={newUuids}
                    onNewUuids={setNewUuids}
                  />
                </MoreOptions>
              </Section>
              <p className="text-muted text-xs" data-testid="bedrock-limits">
                {BEDROCK_WORDS.limits}
              </p>
              {build.kind === 'failed' && (
                <p className="text-error text-sm" role="alert" data-testid="bedrock-build-failed">
                  {build.message}
                </p>
              )}
            </>
          )}
          <div className="mt-1 flex gap-2">
            {done ? (
              <Button data-testid="bedrock-export-again" onClick={state.again}>
                {BEDROCK_WORDS.exportAgain}
              </Button>
            ) : (
              <button
                type="button"
                className={primaryButtonClass}
                data-testid="bedrock-export"
                disabled={!canExport}
                onClick={() => void state.exportNow()}
              >
                {build.kind === 'exporting' ? BEDROCK_WORDS.exporting : BEDROCK_WORDS.export}
              </button>
            )}
            <Dialog.Close asChild>
              <Button data-testid="bedrock-close">
                {done ? BEDROCK_WORDS.close : BEDROCK_WORDS.cancel}
              </Button>
            </Dialog.Close>
          </div>
        </DialogContent>
      </Dialog.Portal>
    </DialogRoot>
  );
}

/** What the host reads and writes of the session. */
export type BedrockExportSession = Pick<
  ProjectSession,
  | 'target'
  | 'availableTargets'
  | 'registry'
  | 'kindPlugins'
  | 'externalPlugins'
  | 'snapshot'
  | 'applyChangeset'
  | 'save'
>;

/** Props of {@link ExportBedrockHost}. */
export interface ExportBedrockHostProps
  extends Pick<
    ExportBedrockDialogProps,
    'platform' | 'onShowElement' | 'problemWords' | 'onClose'
  > {
  /** The open mod: the card follows it. */
  readonly project: Project;
  readonly session: BedrockExportSession;
}

/**
 * The dialog over the window's session, as `App.tsx` opens it (kept here, in the lazy chunk, so
 * the window's first paint holds only the door): the gatherer reads the session's kinds and
 * target, and the record main returns is written to the mod's settings as one undo step, then
 * saved when nothing else was waiting to be saved (a save that fails leaves the record unsaved,
 * kept with the mod's next save).
 */
export default function ExportBedrockHost(props: ExportBedrockHostProps) {
  const { session } = props;
  const source: BedrockGatherSource = {
    project: props.project,
    target:
      session.availableTargets.find((facts) => facts.id === session.target.id) ?? session.target,
    kindOf: (kind) => session.registry.get(kind),
    isPluginKind: (kind) => {
      const plugin = session.kindPlugins.get(kind);
      return session.externalPlugins.some((state) => state.id === plugin);
    },
  };
  const onRecord = async (record: Json): Promise<void> => {
    const clean = !session.snapshot.dirty;
    await session.applyChangeset([], BEDROCK_WORDS.recordLabel, {
      settings: { [BEDROCK_EXPORT_RECORD_SETTING]: record },
    });
    if (clean) await session.save().catch(() => {});
  };
  return (
    <ExportBedrockDialog
      source={source}
      platform={props.platform}
      onRecord={onRecord}
      onShowElement={props.onShowElement}
      {...(props.problemWords === undefined ? {} : { problemWords: props.problemWords })}
      onClose={props.onClose}
    />
  );
}
