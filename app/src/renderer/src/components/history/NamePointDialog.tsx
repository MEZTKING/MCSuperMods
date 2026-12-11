/**
 * **Save a point…** and **Name it** (ADR 0153 D4; B1278): one name for a point, kept until the
 * user deletes the point. `onSave` answers `null` when it worked, else one sentence to show.
 *
 * Test ids: `history-name-dialog`, `history-name-input`, `history-name-save`,
 * `history-name-error`.
 *
 * @packageDocumentation
 */

import { Dialog } from 'radix-ui';
import { type FormEvent, useId, useState } from 'react';
import { HISTORY_NAME_MAX } from '../../../../shared/history';
import { Button, primaryButtonClass } from '../ui/Button';
import { DialogContent, DialogRoot } from '../ui/DialogContent';

/** Props of {@link NamePointDialog}. */
export interface NamePointDialogProps {
  /** "Save a point" or "Name this point". */
  readonly title: string;
  /** The name it starts with. */
  readonly initial?: string;
  /** The save button's words. */
  readonly action: string;
  onSave(name: string): Promise<string | null>;
  onClose(): void;
}

/** The dialog asking for a point's name. */
export function NamePointDialog(props: NamePointDialogProps) {
  const [name, setName] = useState(props.initial ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hintId = useId();
  const trimmed = name.trim();
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    if (trimmed === '' || busy) return;
    setBusy(true);
    setError(null);
    void props
      .onSave(trimmed)
      .catch(() => 'History could not save that.')
      .then((sentence) => {
        setBusy(false);
        if (sentence === null) props.onClose();
        else setError(sentence);
      });
  };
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
          data-testid="history-name-dialog"
          size="small"
          className="fixed top-1/2 left-1/2 z-50 -translate-x-1/2 -translate-y-1/2 overflow-auto rounded-md border border-border bg-panel p-4 text-text shadow-lg"
        >
          <Dialog.Title className="mb-1.5 font-semibold text-base">{props.title}</Dialog.Title>
          <form className="flex flex-col gap-2" onSubmit={submit}>
            <label className="flex flex-col gap-1 text-sm">
              Name
              <input
                className="rounded border border-border bg-bg px-2 py-1"
                data-testid="history-name-input"
                aria-describedby={hintId}
                maxLength={HISTORY_NAME_MAX}
                placeholder="Before the new mob"
                value={name}
                // biome-ignore lint/a11y/noAutofocus: the dialog asks for this one thing.
                autoFocus
                onChange={(event) => setName(event.target.value)}
              />
            </label>
            <Dialog.Description id={hintId} className="text-muted text-xs">
              A named point is kept until you delete it. Your mod is not saved by this.
            </Dialog.Description>
            {error !== null && (
              <p role="alert" className="text-sm text-warning" data-testid="history-name-error">
                {error}
              </p>
            )}
            <div className="mt-1 flex gap-1.5">
              <button
                type="submit"
                className={primaryButtonClass}
                data-testid="history-name-save"
                disabled={trimmed === '' || busy}
              >
                {props.action}
              </button>
              <Button type="button" onClick={props.onClose}>
                Cancel
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog.Portal>
    </DialogRoot>
  );
}
