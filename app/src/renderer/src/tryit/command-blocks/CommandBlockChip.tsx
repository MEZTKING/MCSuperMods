/**
 * The chip for the command block you point at in Try it (B744, ADR 0132 GL22): its kind, its
 * command, and whether it ran or was skipped this tick, lit while it runs and dimmed while it is
 * skipped. Drawing only: the words come from `command-blocks.ts`.
 */

import { SquareTerminal } from 'lucide-react';
import type { CommandBlockChipText } from './command-blocks';

/** The chip; see the module comment. */
export function CommandBlockChip({ chip }: { chip: CommandBlockChipText }) {
  const tone =
    chip.now === 'ran'
      ? 'border-accent text-text'
      : chip.now === 'skipped'
        ? 'border-muted text-muted opacity-80'
        : 'border-border text-text';
  return (
    <div
      data-testid="tryit-command-block"
      data-now={chip.now}
      className={`pointer-events-none absolute top-12 left-1/2 z-10 flex max-w-[70%] -translate-x-1/2 flex-col items-center gap-0.5 rounded border bg-panel/90 px-2 py-1 text-xs shadow ${tone}`}
    >
      <span className="flex items-center gap-1 font-medium">
        <SquareTerminal size={12} aria-hidden />
        {chip.title}
      </span>
      <code className="max-w-full truncate">{chip.command}</code>
      <span>{chip.state}</span>
    </div>
  );
}
