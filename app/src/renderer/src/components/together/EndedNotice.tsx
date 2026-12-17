/**
 * A guest's session ended (ADR 0162 D7; brief B1481): "Ann has stopped sharing", "Ann sent you
 * out of the mod.", a dropped link that did not come back, and the guest's own **Leave**, each
 * with **Keep a copy…** once the mod had reached this computer, and **Close**, which deletes the
 * working folder and closes the copy.
 *
 * @packageDocumentation
 */

import { AlertDialog } from 'radix-ui';
import { Button } from '../ui/Button';
import { dialogSizeClass, escapeNotTaken } from '../ui/DialogContent';
import { KeepCopyDialog } from './KeepCopyDialog';
import { TOGETHER_WORDS } from './words';

/** The notice, over everything until it is closed. */
export function EndedNotice(props: {
  words: string;
  host: string;
  keep: boolean;
  busy: boolean;
  error: string | null;
  onKeep(): void;
  onClose(): void;
}) {
  return (
    <AlertDialog.Root
      open
      onOpenChange={(open) => {
        if (!open && !props.busy) props.onClose();
      }}
    >
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-40 bg-black/40" />
        <AlertDialog.Content
          data-testid="together-ended"
          onKeyDown={(event) => {
            if (!escapeNotTaken(event) || props.busy) return;
            event.preventDefault();
            props.onClose();
          }}
          className={`fixed top-1/2 left-1/2 z-50 ${dialogSizeClass('small')} flex -translate-x-1/2 -translate-y-1/2 flex-col gap-3 overflow-auto rounded-md border border-border bg-panel p-4 text-text shadow-lg`}
        >
          <AlertDialog.Title className="m-0 font-semibold text-base">
            {TOGETHER_WORDS.title}
          </AlertDialog.Title>
          <AlertDialog.Description className="m-0" data-testid="together-ended-words">
            {props.words}
          </AlertDialog.Description>
          {props.keep && (
            <KeepCopyDialog
              host={props.host}
              busy={props.busy}
              error={props.error}
              onKeep={props.onKeep}
            />
          )}
          <AlertDialog.Cancel asChild>
            <Button className="self-start" disabled={props.busy} data-testid="together-ended-close">
              {TOGETHER_WORDS.close}
            </Button>
          </AlertDialog.Cancel>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
