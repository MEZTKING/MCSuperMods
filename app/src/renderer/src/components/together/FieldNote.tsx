/**
 * At a field whose change was not kept (ADR 0162 D5, brief B1482): "Ann changed this at the same
 * moment; your change was not kept" with **Put mine back**, which sends the change again on the
 * newest version; and undo's words where undo was asked (D6). Its own chunk, loaded only while
 * the mod is shared and a note is shown.
 *
 * @packageDocumentation
 */

import type { FieldNoteState } from '../../session/together/holds/store';
import { compactButtonClass } from '../ui/Button';

/** The note at one field. */
export default function FieldNote({ note }: { note: FieldNoteState }) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-1 text-warning text-xs">
      <span data-testid="field-note">{note.words}</span>
      {note.putBack !== null && (
        <button type="button" className={compactButtonClass} onClick={note.putBack}>
          Put mine back
        </button>
      )}
      <button type="button" className={compactButtonClass} onClick={note.close}>
        Close
      </button>
    </div>
  );
}
