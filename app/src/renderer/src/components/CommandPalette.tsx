/**
 * The command palette: a Radix dialog with a fuzzy-filtered command list. Arrow keys move
 * the selection, Enter runs the selected command and closes, Escape closes.
 *
 * The palette door of the search (ADR 0124 D10): with `rank`, typed words are also asked of the
 * search engine with the commands scope, and its order leads (then the fuzzy matches it did not
 * name), so "texture pack" finds Export resource pack; an empty query keeps the given order, and
 * only the given commands are ever shown (an unavailable one stays out). The same component
 * serves the quick picks without `rank`. A plugin's command shows the plugin's name beside its
 * title (ADR 0137 D14; B846).
 *
 * @packageDocumentation
 */

import { Dialog } from 'radix-ui';
import { useEffect, useId, useMemo, useState } from 'react';
import { DialogContent, DialogRoot } from './ui/DialogContent';

/** One command the palette offers. */
export interface PaletteCommand {
  id: string;
  title: string;
  /** Display text such as `Ctrl+S`. */
  shortcut?: string;
  /** The plugin it comes from, shown beside it (ADR 0137 D14; B846); absent for the app's own. */
  source?: string;
  run(): void;
}

/**
 * Fuzzy match score of `query` against `text`, or `null` when the characters of `query` do
 * not all appear in order. Higher is better: consecutive characters and matches at word
 * starts score more, and an exact prefix scores most.
 */
export function fuzzyScore(query: string, text: string): number | null {
  const needle = query.trim().toLowerCase();
  if (needle === '') return 0;
  const haystack = text.toLowerCase();
  let score = 0;
  let position = 0;
  let previous = -2;
  for (const char of needle) {
    if (char === ' ') continue;
    const found = haystack.indexOf(char, position);
    if (found === -1) return null;
    score += 1;
    if (found === previous + 1) score += 3;
    if (found === 0 || /[\s\-_/:.]/.test(haystack.charAt(found - 1))) score += 2;
    previous = found;
    position = found + 1;
  }
  if (haystack.startsWith(needle)) score += 10;
  return score - haystack.length / 100;
}

/**
 * The palette's list for an engine answer: the engine's command ids that are offered, in its
 * order, then the fuzzy matches it did not name.
 */
export function rankedCommands<T extends { id: string }>(
  commands: readonly T[],
  fuzzy: readonly T[],
  ranked: readonly string[],
): T[] {
  const byId = new Map(commands.map((command) => [command.id, command]));
  const out: T[] = [];
  const seen = new Set<string>();
  for (const id of ranked) {
    const command = byId.get(id);
    if (command === undefined || seen.has(id)) continue;
    seen.add(id);
    out.push(command);
  }
  for (const command of fuzzy) {
    if (!seen.has(command.id)) out.push(command);
  }
  return out;
}

/** Commands matching `query`, best first (ties keep their order). */
export function filterCommands<T extends { title: string; id: string }>(
  commands: readonly T[],
  query: string,
): T[] {
  return commands
    .map((command, index) => ({
      command,
      index,
      score: fuzzyScore(query, command.title) ?? fuzzyScore(query, command.id),
    }))
    .filter((entry): entry is { command: T; index: number; score: number } => entry.score !== null)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((entry) => entry.command);
}

export interface CommandPaletteProps {
  open: boolean;
  commands: readonly PaletteCommand[];
  onClose(): void;
  /** The dialog's accessible title (default "Command palette"); reused for quick picks. */
  title?: string;
  /** The input's placeholder (default "Type a command"). */
  placeholder?: string;
  /** The dialog's `data-testid` (default `command-palette`). */
  testId?: string;
  /** Shown when nothing matches (default "No matching commands."). */
  emptyText?: string;
  /**
   * The search engine's command ids for typed words, best first (`null` when replaced): the
   * palette door (ADR 0124 D10). Absent: fuzzy matching only (the quick picks).
   */
  rank?: (query: string) => Promise<readonly string[] | null>;
}

export function CommandPalette({
  open,
  commands,
  onClose,
  title = 'Command palette',
  placeholder = 'Type a command',
  testId = 'command-palette',
  emptyText = 'No matching commands.',
  rank,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [ranked, setRanked] = useState<{ query: string; ids: readonly string[] } | null>(null);
  const listId = useId();
  const fuzzy = useMemo(() => filterCommands(commands, query), [commands, query]);
  const matches =
    ranked !== null && ranked.query === query && query.trim() !== ''
      ? rankedCommands(commands, fuzzy, ranked.ids)
      : fuzzy;
  const selected = matches[Math.min(active, matches.length - 1)];

  useEffect(() => {
    if (!open) {
      setQuery('');
      setActive(0);
      setRanked(null);
    }
  }, [open]);

  // The engine's order for the words; an answer for older words is dropped.
  useEffect(() => {
    if (!open || rank === undefined || query.trim() === '') return undefined;
    let live = true;
    rank(query).then(
      (ids) => {
        if (live && ids !== null) setRanked({ query, ids });
      },
      () => {
        // The fuzzy matches stay.
      },
    );
    return () => {
      live = false;
    };
  }, [open, rank, query]);

  const run = (command: PaletteCommand | undefined) => {
    if (command === undefined) return;
    onClose();
    command.run();
  };

  return (
    <DialogRoot
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/30" />
        <DialogContent
          aria-describedby={undefined}
          data-testid={testId}
          className="fixed top-[15vh] left-1/2 z-50 flex w-[min(94vw,520px)] -translate-x-1/2 flex-col gap-1 rounded-md border border-border bg-panel p-2 text-text shadow-lg"
        >
          <Dialog.Title className="sr-only">{title}</Dialog.Title>
          <input
            type="text"
            role="combobox"
            aria-label="Command"
            aria-expanded
            aria-controls={listId}
            aria-activedescendant={selected === undefined ? undefined : `${listId}-${selected.id}`}
            data-testid="command-palette-input"
            placeholder={placeholder}
            className="min-h-[32px] rounded border border-border bg-bg px-2 py-1 text-base"
            spellCheck={false}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(0);
            }}
            onKeyDown={(event) => {
              if (event.key === 'ArrowDown') {
                event.preventDefault();
                if (matches.length > 0) setActive((active + 1) % matches.length);
              } else if (event.key === 'ArrowUp') {
                event.preventDefault();
                if (matches.length > 0) setActive((active - 1 + matches.length) % matches.length);
              } else if (event.key === 'Enter') {
                event.preventDefault();
                run(selected);
              }
            }}
          />
          <div
            id={listId}
            role="listbox"
            aria-label="Commands"
            className="flex max-h-80 flex-col overflow-auto"
          >
            {matches.map((command) => (
              <div
                key={command.id}
                id={`${listId}-${command.id}`}
                role="option"
                tabIndex={-1}
                aria-selected={command === selected}
                data-testid={`command-${command.id}`}
                className={`flex min-h-[28px] cursor-pointer items-center justify-between gap-2 rounded px-2 py-1 text-sm ${command === selected ? 'bg-bg text-accent' : ''}`}
                onMouseDown={(event) => {
                  // Keep focus in the input; a pointer press runs the command.
                  event.preventDefault();
                  run(command);
                }}
              >
                <span className="flex min-w-0 items-baseline gap-2">
                  <span>{command.title}</span>
                  {command.source !== undefined && (
                    <span className="truncate text-muted text-xs" data-testid="command-source">
                      {command.source}
                    </span>
                  )}
                </span>
                {command.shortcut !== undefined && (
                  <kbd className="text-muted text-xs">{command.shortcut}</kbd>
                )}
              </div>
            ))}
          </div>
          {matches.length === 0 && <p className="px-2 py-1 text-muted text-sm">{emptyText}</p>}
        </DialogContent>
      </Dialog.Portal>
    </DialogRoot>
  );
}
