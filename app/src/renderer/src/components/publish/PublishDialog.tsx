/**
 * **Publish to Modrinth…** (ADR 0152 D1 to D10; B1265): one dialog of steps, **Where**, **What**,
 * **Page**, **Pictures**, **Version**, **Check**, **What will be sent** and **Done**. Nothing is
 * sent to Modrinth but on the presses the steps name (**Find my project**, **Check the name**,
 * **Choose categories**, **Publish**); the token stays in main.
 *
 * Its live view (ADR 0119 D1) is the description beside its Markdown view, the chosen pictures at
 * their size and the version card, each following the form as it is typed.
 *
 * Loaded on demand (`open.ts`), with the planner of `publish/`.
 *
 * @packageDocumentation
 */

import type { Json, JsonObject, Project } from '@msm/core';
import { Dialog } from 'radix-ui';
import { type ReactNode, useState } from 'react';
import type { PublishPlatform } from '../../../../shared/publish';
import { setVersionForModrinth } from '../../publish/mod-element';
import { PUBLISH_SETTING } from '../../publish/record';
import type { LowerElement } from '../../publish/routes';
import type { ProjectSession } from '../../session/project-session';
import { ownThingStills } from '../../showcase/own-thing-stills';
import { decodePicture, encodePicture } from '../texture-editor/png-canvas';
import { Button } from '../ui/Button';
import { DialogContent, DialogRoot } from '../ui/DialogContent';
import { PUBLISH_STEPS, type PublishStep, STEP_NAMES, PUBLISH_WORDS as W } from './publish-words';
import { CheckStep } from './steps/CheckStep';
import { DoneStep } from './steps/DoneStep';
import { PageStep } from './steps/PageStep';
import { PicturesStep } from './steps/PicturesStep';
import { SendStep } from './steps/SendStep';
import { VersionStep } from './steps/VersionStep';
import { WhatStep } from './steps/WhatStep';
import { WhereStep } from './steps/WhereStep';
import { type PublishSource, type PublishState, usePublish } from './use-publish';

/** Props of {@link PublishDialog}; B1266 and B1267 build into its steps. */
export interface PublishDialogProps {
  readonly source: PublishSource;
  /** The `publish:*` channels. */
  readonly platform: PublishPlatform;
  /** **Open Settings > Modrinth** when no token is saved. */
  onOpenTokenSettings?(): void;
  onClose(): void;
}

const STEP_VIEWS: Readonly<Record<PublishStep, (props: { state: PublishState }) => ReactNode>> = {
  where: WhereStep,
  what: WhatStep,
  page: PageStep,
  pictures: PicturesStep,
  version: VersionStep,
  check: CheckStep,
  send: SendStep,
  done: DoneStep,
};

const stepTabClass = 'rounded-control border-b-2 px-2 py-1 text-sm cursor-pointer ';

/** The dialog; see the module comment. */
export function PublishDialog(props: PublishDialogProps) {
  const state = usePublish(props.source, props.platform);
  const [step, setStep] = useState<PublishStep>('where');
  const shown: PublishStep = state.sending.kind === 'done' ? 'done' : step;
  const busy = state.sending.kind === 'sending';
  const index = PUBLISH_STEPS.indexOf(shown as (typeof PUBLISH_STEPS)[number]);
  const View = STEP_VIEWS[shown];
  return (
    <DialogRoot
      open
      onOpenChange={(open) => {
        // A send is not left half seen: the dialog stays open until it ends.
        if (!open && !busy) props.onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/40" />
        <DialogContent
          aria-describedby={undefined}
          data-testid="publish-dialog"
          size="large"
          className="fixed top-1/2 left-1/2 z-50 flex -translate-x-1/2 -translate-y-1/2 flex-col gap-3 overflow-auto rounded-md border border-border bg-panel p-4 text-text shadow-lg"
        >
          <Dialog.Title className="font-semibold text-base">{W.title}</Dialog.Title>
          <p className="text-sm" data-testid="publish-intro">
            {W.intro}
          </p>
          {state.token !== null && (
            <div className="flex flex-wrap items-center gap-2 text-sm" data-testid="publish-token">
              {state.token.set ? (
                <span>{W.tokenSet(state.token.tail)}</span>
              ) : (
                <>
                  <span role="alert" className="text-error">
                    {W.noToken}
                  </span>
                  {props.onOpenTokenSettings !== undefined && (
                    <Button
                      data-testid="publish-open-token-settings"
                      onClick={props.onOpenTokenSettings}
                    >
                      {W.tokenSettings}
                    </Button>
                  )}
                </>
              )}
            </div>
          )}
          {shown !== 'done' && (
            <nav aria-label={W.title} className="flex flex-wrap gap-1 border-border border-b">
              {PUBLISH_STEPS.map((entry) => (
                <button
                  key={entry}
                  type="button"
                  aria-current={entry === shown ? 'step' : undefined}
                  className={
                    stepTabClass +
                    (entry === shown
                      ? 'border-accent font-semibold text-text'
                      : 'border-transparent text-muted hover:enabled:text-text')
                  }
                  data-testid={`publish-tab-${entry}`}
                  disabled={busy}
                  onClick={() => setStep(entry)}
                >
                  {STEP_NAMES[entry]}
                </button>
              ))}
            </nav>
          )}
          <View key={shown} state={state} />
          <div className="mt-1 flex gap-2">
            {shown !== 'done' && index > 0 && (
              <Button
                data-testid="publish-back"
                disabled={busy}
                onClick={() => setStep(PUBLISH_STEPS[index - 1] ?? 'where')}
              >
                {W.back}
              </Button>
            )}
            {shown !== 'done' && index < PUBLISH_STEPS.length - 1 && (
              <Button
                data-testid="publish-next"
                onClick={() => setStep(PUBLISH_STEPS[index + 1] ?? 'send')}
              >
                {W.next}
              </Button>
            )}
            <Dialog.Close asChild>
              <Button data-testid="publish-close" disabled={busy}>
                {shown === 'done' ? W.close : W.cancel}
              </Button>
            </Dialog.Close>
          </div>
        </DialogContent>
      </Dialog.Portal>
    </DialogRoot>
  );
}

/** What the host reads and writes of the session. */
export type PublishSession = Pick<
  ProjectSession,
  | 'target'
  | 'snapshot'
  | 'buildPublishFiles'
  | 'applyChangeset'
  | 'save'
  | 'markPublished'
  | 'readAsset'
  | 'registry'
  | 'expandedProject'
>;

/** Props of {@link PublishHost}. */
export interface PublishHostProps {
  readonly project: Project;
  readonly session: PublishSession;
  readonly platform: PublishPlatform;
  readonly lower: LowerElement;
  /** The project's files for Try it's pictures (the preload's `fs`), else none. */
  readonly files?: PublishSource['pictures']['files'];
  readonly dialogs?: PublishSource['dialogs'];
  readonly jarOptions?: Readonly<Record<string, Json>>;
  onOpenTokenSettings?(): void;
  onClose(): void;
}

/** No files: no Try it pictures. */
const NO_FILES: PublishSource['pictures']['files'] = {
  exists: async () => false,
  readDir: async () => [],
  readFile: async () => new Uint8Array(),
};

/**
 * The dialog over the window's session, as `App.tsx` opens it: the version written as one undo
 * step before the build, the record written after a send as a second, "Record the publish", then
 * saved when nothing else was waiting to be saved, and the history's published point.
 */
export default function PublishHost(props: PublishHostProps) {
  const { session } = props;
  const current = (): Project => session.snapshot.project ?? props.project;
  const source: PublishSource = {
    project: props.project,
    target: session.target,
    lower: props.lower,
    current,
    buildPublishFiles: (routes) => session.buildPublishFiles(routes),
    setVersion: async (input) => {
      await setVersionForModrinth(session, current(), input);
    },
    writeRecord: async (record: JsonObject) => {
      const clean = !session.snapshot.dirty;
      await session.applyChangeset([], W.recordLabel, { settings: { [PUBLISH_SETTING]: record } });
      if (clean) await session.save().catch(() => {});
    },
    drafts: {
      changelog: async (record) =>
        (await import('./fill-drafts')).fillChangelog(current(), session.registry, record),
      description: async (routes) =>
        (await import('./fill-drafts')).fillDescription(session, current(), routes),
    },
    markPublished: async (version) => {
      await session.markPublished(version, 'Modrinth');
    },
    pictures: {
      project: props.project,
      readAsset: (namespace, path) => session.readAsset(namespace, path),
      files: props.files ?? NO_FILES,
      screenshots: props.platform,
      thingStills: () =>
        ownThingStills(current(), session.target, (namespace, path) =>
          session.readAsset(namespace, path),
        ),
    },
    codec: { decode: (bytes) => decodePicture(bytes), encode: encodePicture },
    ...(props.dialogs === undefined ? {} : { dialogs: props.dialogs }),
    ...(props.jarOptions === undefined ? {} : { jarOptions: props.jarOptions }),
  };
  return (
    <PublishDialog
      source={source}
      platform={props.platform}
      {...(props.onOpenTokenSettings === undefined
        ? {}
        : { onOpenTokenSettings: props.onOpenTokenSettings })}
      onClose={props.onClose}
    />
  );
}
