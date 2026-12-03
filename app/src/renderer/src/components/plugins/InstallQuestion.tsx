/**
 * The question before install (ADR 0137 D4, D9): what a plugin adds and what it may do, in the
 * sentences of `permission-words.ts`, before any of its code runs. Main has only checked the
 * package (B843's `stagePackage`); **Add it** installs and starts it, **Not now** forgets the
 * checked package. A package from a file or a link says "Not checked by MCSuperMods" at the top.
 * An update lists only what it asks for that the version before was not given.
 *
 * Ids, versions, the package's fingerprint, sizes and permission codes are under More options.
 *
 * @packageDocumentation
 */

import { Dialog } from 'radix-ui';
import { useState } from 'react';
import type { PluginChangeResult, StagedPluginPackage } from '../../../../shared/platform';
import { Button } from '../ui/Button';
import { DialogContent, DialogRoot } from '../ui/DialogContent';
import { MoreOptions } from '../ui/MoreOptions';
import {
  capabilityLines,
  NOTHING_MORE,
  permissionDetail,
  permissionLines,
  sendLine,
} from './permission-words';

/** Props of {@link InstallQuestion}. */
export interface InstallQuestionProps {
  staged: StagedPluginPackage;
  /**
   * Whether the plugin comes from MCSuperMods' reviewed catalogue (B858); a file or a link is
   * not checked (the default).
   */
  checked?: boolean;
  /** Installs and starts it; resolves with main's answer. */
  onAdd(): Promise<PluginChangeResult>;
  /** Forgets the checked package; the dialog closes. */
  onNotNow(): void;
  /** Called once it is added (the dialog closes). */
  onAdded(result: Extract<PluginChangeResult, { ok: true }>): void;
}

const bytes = (count: number): string =>
  count < 1024 * 1024
    ? `${Math.max(1, Math.round(count / 1024))} KB`
    : `${(count / 1048576).toFixed(1)} MB`;

/** The question before install. */
export function InstallQuestion(props: InstallQuestionProps) {
  const { staged } = props;
  const manifest = staged.manifest;
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const adds = capabilityLines(manifest.capabilities);
  const update = staged.replaces !== null;
  // An update asks only about what is new (ADR 0137 D4); a new plugin about all it asks for.
  const send = sendLine(staged.permissions);
  const shown = update
    ? [
        ...permissionLines(staged.newPermissions).filter((line) => line.code !== 'send'),
        ...(send !== null && sendLine(staged.replaces?.granted ?? []) !== send
          ? [{ code: 'send' as const, text: send }]
          : []),
      ]
    : permissionLines(staged.permissions);

  const add = async (): Promise<void> => {
    setAdding(true);
    setError(null);
    try {
      const result = await props.onAdd();
      if (result.ok) {
        props.onAdded(result);
        return;
      }
      setError(`It could not be added. ${result.message}`);
    } catch (problem) {
      setError(
        `It could not be added. ${problem instanceof Error ? problem.message : String(problem)}`,
      );
    }
    setAdding(false);
  };

  return (
    <DialogRoot
      open
      onOpenChange={(open) => {
        if (!open && !adding) props.onNotNow();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40" />
        <DialogContent
          data-testid="plugin-install-question"
          className="fixed top-1/2 left-1/2 z-50 flex max-h-[90vh] w-[min(92vw,480px)] -translate-x-1/2 -translate-y-1/2 flex-col gap-2 overflow-y-auto rounded-md border border-border bg-panel p-4 text-text shadow-lg"
        >
          {props.checked !== true && (
            <p
              className="rounded border border-warning px-2 py-1 text-sm font-semibold text-warning"
              data-testid="plugin-install-unchecked"
            >
              Not checked by MCSuperMods
            </p>
          )}
          <Dialog.Title className="text-base font-semibold">
            {update ? `Update ${manifest.name}?` : `Add ${manifest.name}?`}
          </Dialog.Title>
          <Dialog.Description asChild>
            <div className="flex flex-col gap-1 text-sm">
              {manifest.description !== undefined && manifest.description !== '' && (
                <p>{manifest.description}</p>
              )}
              {manifest.author !== undefined && (
                <p className="text-muted">Made by {manifest.author}.</p>
              )}
              <p className="text-muted">
                Nothing of this plugin has run yet. Plugins are made by other people: add one only
                if you trust who made it.
              </p>
            </div>
          </Dialog.Description>
          {adds.length > 0 && (
            <section className="flex flex-col gap-0.5" aria-label="What it adds">
              <h3 className="text-sm font-semibold">What it adds</h3>
              <ul className="m-0 flex list-disc flex-col gap-0.5 pl-5 text-sm">
                {adds.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </section>
          )}
          <section
            className="flex flex-col gap-0.5"
            aria-label="What it may do"
            data-testid="plugin-install-may"
          >
            <h3 className="text-sm font-semibold">
              {update ? 'What it may do now that it could not before' : 'What it may do'}
            </h3>
            {shown.length === 0 ? (
              <p className="text-sm" data-testid="plugin-install-nothing">
                {update
                  ? 'Nothing new. It asks for no more than the version you have.'
                  : NOTHING_MORE}
              </p>
            ) : (
              <ul className="m-0 flex list-disc flex-col gap-0.5 pl-5 text-sm">
                {shown.map((line) => (
                  <li
                    key={line.text}
                    data-permission={line.code}
                    className={line.code === 'send' ? 'font-semibold' : undefined}
                  >
                    {line.code === 'send' ? line.text : `${line.text}.`}
                  </li>
                ))}
              </ul>
            )}
          </section>
          {update && (
            <p className="text-xs text-muted">
              It replaces the version you have. That version is kept, so you can go back to it.
            </p>
          )}
          <MoreOptions storageKey="plugin-install-question" autoOpen={false}>
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 gap-y-0.5 text-xs">
              <dt className="text-muted">Id</dt>
              <dd className="m-0 font-mono">{manifest.id}</dd>
              <dt className="text-muted">Version</dt>
              <dd className="m-0 font-mono">
                {manifest.version}
                {staged.replaces === null ? '' : ` (replaces ${staged.replaces.version})`}
              </dd>
              <dt className="text-muted">Plugin API</dt>
              <dd className="m-0 font-mono">{manifest.apiVersion}</dd>
              <dt className="text-muted">File</dt>
              <dd className="m-0 break-all font-mono">{staged.fileName}</dd>
              <dt className="text-muted">SHA-256</dt>
              <dd className="m-0 break-all font-mono" data-testid="plugin-install-sha256">
                {staged.packageSha256}
              </dd>
              <dt className="text-muted">Size</dt>
              <dd className="m-0">
                {bytes(staged.packedBytes)} packed, {bytes(staged.unpackedBytes)} unpacked,{' '}
                {staged.files} {staged.files === 1 ? 'file' : 'files'}
              </dd>
              <dt className="text-muted">Asks for</dt>
              <dd className="m-0 font-mono" data-testid="plugin-install-codes">
                {staged.permissions.length === 0
                  ? 'nothing'
                  : staged.permissions.map(permissionDetail).join('; ')}
              </dd>
              <dt className="text-muted">Points</dt>
              <dd className="m-0 font-mono">{manifest.capabilities.join(', ')}</dd>
            </dl>
          </MoreOptions>
          {error !== null && (
            <p role="alert" className="text-sm text-error" data-testid="plugin-install-error">
              {error}
            </p>
          )}
          <div className="mt-1 flex justify-end gap-1.5">
            <Button data-testid="plugin-install-not-now" disabled={adding} onClick={props.onNotNow}>
              Not now
            </Button>
            <Button
              data-testid="plugin-install-add"
              disabled={adding}
              className="border-accent"
              onClick={() => void add()}
            >
              {adding ? 'Adding…' : 'Add it'}
            </Button>
          </div>
        </DialogContent>
      </Dialog.Portal>
    </DialogRoot>
  );
}

export default InstallQuestion;
