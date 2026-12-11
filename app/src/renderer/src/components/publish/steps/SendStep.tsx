/**
 * The Publish dialog's **What will be sent** step (ADR 0152 D8, D9): main's dry run of exactly
 * what **Publish** sends, **Save this list**, then **Publish** (on only while the list is of the
 * form and the mod as they are now, nothing blocks and a token is saved), the progress in words
 * and **Stop** between requests.
 *
 * @packageDocumentation
 */

import { MODRINTH_ROUTE_FACTS } from '@msm/interop';
import { useEffect, useState } from 'react';
import { Button, primaryButtonClass } from '../../ui/Button';
import { sizeWords, PUBLISH_WORDS as W } from '../publish-words';
import type { PublishState } from '../use-publish';
import { StepHeading } from './parts';

/** The progress line: which request of how many, in words, with its size. */
function Progress(props: { state: PublishState }) {
  const { sending, dryRun } = props.state;
  if (sending.kind !== 'sending' || sending.progress === null) return null;
  const { progress } = sending;
  const plan = dryRun.kind === 'ready' ? dryRun.plan : null;
  const version = plan?.versions.find((entry) => entry.route === progress.route);
  const words =
    progress.kind === 'create-project'
      ? W.progressProject
      : progress.kind === 'create-version' && progress.route !== null
        ? W.progressVersion(
            MODRINTH_ROUTE_FACTS[progress.route].words,
            version?.data.versionNumber ?? '',
          )
        : W.progressPicture;
  return (
    <p role="status" data-testid="publish-progress">
      {W.progress(
        progress.index,
        progress.total,
        words,
        sizeWords(progress.bodyLength),
        progress.state === 'waiting' ? progress.waitSeconds : undefined,
      )}
    </p>
  );
}

export function SendStep(props: { state: PublishState }) {
  const { state } = props;
  const { dryRun, dryRunFresh, sending } = state;
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    if (!dryRunFresh && dryRun.kind !== 'making') void state.makeDryRun();
  }, []);
  const making = dryRun.kind === 'making';
  const sendingNow = sending.kind === 'sending';
  return (
    <div className="flex flex-col gap-2 text-sm" data-testid="publish-step-send">
      <StepHeading>{W.sendHeading}</StepHeading>
      <p className="text-muted">{W.sendHelp}</p>
      {making && (
        <p role="status" data-testid="publish-making">
          {W.making}
        </p>
      )}
      {dryRun.kind === 'blocked' && (
        <p role="alert" className="text-error" data-testid="publish-blocked">
          {W.blocked}
        </p>
      )}
      {dryRun.kind === 'failed' && (
        <p role="alert" className="text-error" data-testid="publish-dry-run-failed">
          {dryRun.message}
        </p>
      )}
      {dryRun.kind === 'ready' && (
        <>
          {!dryRunFresh && (
            <p role="alert" className="text-error" data-testid="publish-stale">
              {W.stale}
            </p>
          )}
          <p data-testid="publish-totals">
            {W.totals(dryRun.answer.requests.length, sizeWords(dryRun.answer.totalBytes))}
          </p>
          <pre
            className="max-h-72 overflow-auto whitespace-pre-wrap rounded border border-border p-2 text-xs"
            data-testid="publish-dry-run"
          >
            {dryRun.answer.lines.join('\n')}
          </pre>
          {state.source.dialogs !== undefined && (
            <div className="flex items-center gap-2">
              <Button
                data-testid="publish-save-list"
                onClick={() =>
                  void state.saveList().then((path) => {
                    if (path !== null) setSaved(true);
                  })
                }
              >
                {W.saveList}
              </Button>
              {saved && <span role="status">{W.savedList}</span>}
            </div>
          )}
        </>
      )}
      {state.token?.set !== true && (
        <p role="alert" className="text-error" data-testid="publish-send-no-token">
          {W.noToken}
        </p>
      )}
      <Progress state={state} />
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={primaryButtonClass}
          data-testid="publish-publish"
          disabled={!state.canPublish}
          onClick={() => void state.publish()}
        >
          {sendingNow ? W.publishing : W.publish}
        </button>
        {sendingNow && (
          <Button
            data-testid="publish-stop"
            disabled={sending.stopping}
            onClick={() => void state.stop()}
          >
            {sending.stopping ? W.stopping : W.stop}
          </Button>
        )}
        {!sendingNow && (
          <Button
            data-testid="publish-make-again"
            disabled={making}
            onClick={() => void state.makeDryRun()}
          >
            {W.makeAgain}
          </Button>
        )}
      </div>
    </div>
  );
}
