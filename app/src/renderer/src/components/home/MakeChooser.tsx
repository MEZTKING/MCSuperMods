/**
 * The chooser of a Home tile that offers library starters as well as Creator flows (ADR 0086
 * D8): one card per choice. A flow card opens the Creator on that flow; a starter card adds the
 * starter's ready-made things to the mod in one undo step; a designer card makes a new world
 * design and opens the World designer (ADR 0139 D10). Presentational.
 *
 * Test ids: `make-chooser`, `make-choice-<id>`.
 *
 * @packageDocumentation
 */

import { Dialog } from 'radix-ui';
import { Button } from '../ui/Button';
import { DialogContent, DialogRoot } from '../ui/DialogContent';

/** One choice of the chooser. */
export interface MakeChoice {
  /**
   * `flow` opens the Creator; `starter` adds the starter at once; `designer` makes a new world
   * design and opens the World designer (ADR 0139 D10).
   */
  readonly type: 'flow' | 'starter' | 'designer';
  /** The flow or starter id, or the preset a new world design starts from. */
  readonly id: string;
  readonly title: string;
  readonly sentence: string;
}

/** The line under each sort of choice. */
const CHOICE_HINTS: Readonly<Record<MakeChoice['type'], string>> = {
  flow: 'Choose how it looks and works, then make it.',
  starter: 'Adds it to your mod straight away. Undo takes it back.',
  designer: 'Opens the World designer on a new design.',
};

/** Props of {@link MakeChooser}. */
export interface MakeChooserProps {
  /** The tile's words. */
  title: string;
  choices: readonly MakeChoice[];
  onPick(choice: MakeChoice): void;
  onClose(): void;
}

/** The chooser dialog. */
export function MakeChooser(props: MakeChooserProps) {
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
          data-testid="make-chooser"
          className="fixed top-1/2 left-1/2 z-50 flex w-[min(92vw,520px)] -translate-x-1/2 -translate-y-1/2 flex-col gap-3 rounded-md border border-border bg-panel p-4 text-text shadow-lg"
        >
          <Dialog.Title className="font-semibold text-base">{props.title}</Dialog.Title>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {props.choices.map((choice) => (
              <li key={`${choice.type}-${choice.id}`}>
                <button
                  type="button"
                  data-testid={`make-choice-${choice.id}`}
                  className="flex w-full cursor-pointer flex-col items-start gap-0.5 rounded border border-border p-2 text-left hover:border-accent"
                  onClick={() => props.onPick(choice)}
                >
                  <span className="font-medium text-sm">{choice.title}</span>
                  <span className="text-muted text-xs">{choice.sentence}</span>
                  <span className="text-accent text-xs">{CHOICE_HINTS[choice.type]}</span>
                </button>
              </li>
            ))}
          </ul>
          <Dialog.Close asChild>
            <Button className="self-end">Cancel</Button>
          </Dialog.Close>
        </DialogContent>
      </Dialog.Portal>
    </DialogRoot>
  );
}
