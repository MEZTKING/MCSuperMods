/**
 * A plugin's dialog (ADR 0137 D2 `views` with place `dialog`; B852): opened only by the plugin's
 * own command as the answer to the user's action, never over another window
 * (`studios/plugin/view-data.ts` decides; the host refuses a command's `openView` that answers
 * no user action). The dialog is the app's: its frame, its title, "From <plugin>", Close and
 * Escape are the host's, and the plugin draws only the inside through the view kit. An event may
 * close it (`close: true`). Loaded lazily by `PluginDialogHost`.
 *
 * @packageDocumentation
 */

import { Dialog } from 'radix-ui';
import type { PluginViewEntry } from '../../studios/plugin/plugin-studio-host';
import { PluginViewMount } from '../../studios/plugin/view-mount';
import { Button } from '../ui/Button';
import { DialogContent, DialogRoot } from '../ui/DialogContent';

/** Props of {@link PluginDialog}. */
export interface PluginDialogProps {
  view: PluginViewEntry;
  onClose(): void;
}

/** The open plugin dialog. */
export default function PluginDialog(props: PluginDialogProps) {
  const { view, onClose } = props;
  return (
    <DialogRoot
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40" />
        <DialogContent
          data-testid="plugin-dialog"
          data-plugin={view.pluginId}
          data-view={view.id}
          className="fixed top-1/2 left-1/2 z-50 flex max-h-[90vh] w-[min(92vw,560px)] -translate-x-1/2 -translate-y-1/2 flex-col gap-2 overflow-y-auto rounded-md border border-border bg-panel p-4 text-text shadow-lg"
        >
          <Dialog.Title className="text-base font-semibold">{view.title}</Dialog.Title>
          <Dialog.Description className="text-muted text-xs">
            From {view.pluginName}
          </Dialog.Description>
          <PluginViewMount view={view} onClose={onClose} />
          <div className="flex justify-end">
            <Button data-testid="plugin-dialog-close" onClick={onClose}>
              Close
            </Button>
          </div>
        </DialogContent>
      </Dialog.Portal>
    </DialogRoot>
  );
}
