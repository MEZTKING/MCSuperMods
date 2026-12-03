/**
 * The question before an update from the catalogue (ADR 0137 D4, D9; B858): what changed in each
 * version since the one you have, and what the new version may do that the one you have could
 * not. An update is never installed without a click: with new permission lines the button is
 * **Agree and update**, else **Update**; **Not now** forgets the downloaded package. The version
 * you have is kept, so **Go back to the version before** can put it back.
 *
 * A lazy chunk of its own, loaded when an update is opened.
 *
 * @packageDocumentation
 */

import { Dialog } from 'radix-ui';
import { useState } from 'react';
import type { PluginChangeResult, StagedPluginPackage } from '../../../../shared/platform';
import { Button } from '../ui/Button';
import { DialogContent, DialogRoot } from '../ui/DialogContent';
import { MoreOptions } from '../ui/MoreOptions';
import type { UpdateReady } from './catalogue-model';
import {
  type PermissionLine,
  permissionDetail,
  permissionLines,
  sendLine,
} from './permission-words';

/** Props of {@link UpdateQuestion}. */
export interface UpdateQuestionProps {
  update: UpdateReady;
  /** The new version, downloaded and checked against the catalogue. */
  staged: StagedPluginPackage;
  /** Installs it; resolves with main's answer. */
  onUpdate(): Promise<PluginChangeResult>;
  /** Forgets the downloaded package; the dialog closes. */
  onNotNow(): void;
  /** Called once it is updated (the dialog closes). */
  onUpdated(result: Extract<PluginChangeResult, { ok: true }>): void;
}

/** What an update may do that the version before could not (ADR 0137 D4). */
export function newPermissionLines(staged: StagedPluginPackage): PermissionLine[] {
  const send = sendLine(staged.permissions);
  return [
    ...permissionLines(staged.newPermissions).filter((line) => line.code !== 'send'),
    ...(send !== null && sendLine(staged.replaces?.granted ?? []) !== send
      ? [{ code: 'send' as const, text: send }]
      : []),
  ];
}

/** The question before an update. */
export function UpdateQuestion(props: UpdateQuestionProps) {
  const { update, staged } = props;
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lines = newPermissionLines(staged);

  const go = async (): Promise<void> => {
    setUpdating(true);
    setError(null);
    try {
      const result = await props.onUpdate();
      if (result.ok) {
        props.onUpdated(result);
        return;
      }
      setError(`It could not be updated. ${result.message}`);
    } catch (problem) {
      setError(
        `It could not be updated. ${problem instanceof Error ? problem.message : String(problem)}`,
      );
    }
    setUpdating(false);
  };

  return (
    <DialogRoot
      open
      onOpenChange={(open) => {
        if (!open && !updating) props.onNotNow();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40" />
        <DialogContent
          data-testid="plugin-update-question"
          className="fixed top-1/2 left-1/2 z-50 flex max-h-[90vh] w-[min(92vw,480px)] -translate-x-1/2 -translate-y-1/2 flex-col gap-2 overflow-y-auto rounded-md border border-border bg-panel p-4 text-text shadow-lg"
        >
          <Dialog.Title className="text-base font-semibold">Update {update.name}?</Dialog.Title>
          <Dialog.Description className="text-sm text-muted">
            From version {update.from} to {update.to.version}. Nothing of the new version has run
            yet. The version you have is kept, so you can go back to it.
          </Dialog.Description>
          <section
            className="flex flex-col gap-1"
            aria-label="What changed"
            data-testid="plugin-update-changes"
          >
            <h3 className="text-sm font-semibold">What changed</h3>
            {update.changes.map((version) => (
              <div key={version.version} className="flex flex-col gap-0.5">
                <span className="text-xs font-medium">
                  {version.version} <span className="text-muted">{version.date}</span>
                </span>
                <p className="m-0 whitespace-pre-line text-sm">{version.changelog}</p>
              </div>
            ))}
          </section>
          <section
            className="flex flex-col gap-0.5"
            aria-label="What it may do now that it could not before"
            data-testid="plugin-update-may"
          >
            <h3 className="text-sm font-semibold">What it may do now that it could not before</h3>
            {lines.length === 0 ? (
              <p className="text-sm" data-testid="plugin-update-nothing-new">
                Nothing new. It asks for no more than the version you have.
              </p>
            ) : (
              <>
                <ul className="m-0 flex list-disc flex-col gap-0.5 pl-5 text-sm">
                  {lines.map((line) => (
                    <li
                      key={line.text}
                      data-permission={line.code}
                      className={line.code === 'send' ? 'font-semibold' : undefined}
                    >
                      {line.code === 'send' ? line.text : `${line.text}.`}
                    </li>
                  ))}
                </ul>
                <p className="text-xs text-muted">
                  It is not updated unless you agree. Not now keeps the version you have, as it is.
                </p>
              </>
            )}
          </section>
          <MoreOptions storageKey="plugin-update-question" autoOpen={false}>
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 gap-y-0.5 text-xs">
              <dt className="text-muted">Id</dt>
              <dd className="m-0 font-mono">{update.id}</dd>
              <dt className="text-muted">SHA-256</dt>
              <dd className="m-0 break-all font-mono">{staged.packageSha256}</dd>
              <dt className="text-muted">Asks for</dt>
              <dd className="m-0 font-mono">
                {staged.permissions.length === 0
                  ? 'nothing'
                  : staged.permissions.map(permissionDetail).join('; ')}
              </dd>
            </dl>
          </MoreOptions>
          {error !== null && (
            <p role="alert" className="text-sm text-error" data-testid="plugin-update-error">
              {error}
            </p>
          )}
          <div className="mt-1 flex justify-end gap-1.5">
            <Button
              data-testid="plugin-update-not-now"
              disabled={updating}
              onClick={props.onNotNow}
            >
              Not now
            </Button>
            <Button
              data-testid="plugin-update-yes"
              disabled={updating}
              className="border-accent"
              onClick={() => void go()}
            >
              {updating ? 'Updating…' : lines.length > 0 ? 'Agree and update' : 'Update'}
            </Button>
          </div>
        </DialogContent>
      </Dialog.Portal>
    </DialogRoot>
  );
}

export default UpdateQuestion;
