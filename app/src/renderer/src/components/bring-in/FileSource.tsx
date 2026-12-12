/**
 * **From a file or folder** (ADR 0151 D1): the source card's words and its two pickers, a `.zip`,
 * `.jar`, `.mcpack` or `.mcaddon` file and a pack's folder (main shows the system's pickers; nothing is read before
 * the user chooses). A file dropped on the window comes in the same way (`open.ts`'s
 * `isBringInFile`, `App.tsx`'s drop handler).
 *
 * Test ids: `bring-in-choose-file`, `bring-in-choose-folder`.
 *
 * @packageDocumentation
 */

import { FileArchive, FolderOpen } from 'lucide-react';
import type { BringInSource } from '../../../../shared/bring-in';
import { Button } from '../ui/Button';

/** The card's words. */
export const FROM_A_FILE = {
  title: 'From a file or folder',
  sentence:
    'A .zip, a .jar or a Bedrock pack on your computer, or a pack’s folder. You can drop a file on this window too.',
} as const;

/** The card's pickers. */
export function FileSource(props: { onOpen(source: BringInSource): void; disabled?: boolean }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      <Button
        disabled={props.disabled}
        data-testid="bring-in-choose-file"
        onClick={() => props.onOpen({ type: 'pick', what: 'file' })}
      >
        <FileArchive size={14} aria-hidden />
        Choose a file…
      </Button>
      <Button
        disabled={props.disabled}
        data-testid="bring-in-choose-folder"
        onClick={() => props.onOpen({ type: 'pick', what: 'folder' })}
      >
        <FolderOpen size={14} aria-hidden />
        Choose a folder…
      </Button>
    </div>
  );
}
