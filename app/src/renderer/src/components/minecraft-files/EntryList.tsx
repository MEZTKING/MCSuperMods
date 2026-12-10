/**
 * The list of **Change something in Minecraft** (ADR 0150 D1): Minecraft's files by name, a
 * picture's small picture drawn pixel-sharp once it comes near the view. A listbox: the arrow
 * keys, Home, End and Page keys move the selection, typing letters jumps to the next name that
 * starts with them (type-ahead), Enter does the dialog's first action. Ids show only while More
 * options is open.
 *
 * Test ids: `mc-files-list`, `mc-files-entry-<path as letters and dashes>`, `mc-files-more`.
 *
 * @packageDocumentation
 */

import { FileText } from 'lucide-react';
import { type KeyboardEvent, useEffect, useRef, useState } from 'react';
import type { MinecraftEntry } from '../../minecraft-files/catalogue';
import { pngDataUrl } from '../AssetList';
import { Button } from '../ui/Button';

/** How many entries show before **Show more**. */
export const LIST_PAGE = 200;

/** How long typed letters make one word of the type-ahead. */
const TYPE_AHEAD_MS = 700;

/** The test id part of an entry: its path, letters and digits joined by dashes. */
export function entryTestId(entry: Pick<MinecraftEntry, 'path' | 'key'>): string {
  const of = entry.key === undefined ? entry.path : `${entry.path}-${entry.key}`;
  return of.replace(/[^a-z0-9]+/gi, '-').toLowerCase();
}

/** An entry's key in the list (a sound event shares its file with the others). */
export function entryKey(entry: Pick<MinecraftEntry, 'path' | 'key'>): string {
  return entry.key === undefined ? entry.path : `${entry.path}#${entry.key}`;
}

/** The index of the first entry from `from` (wrapping) whose name starts with `typed`. */
export function typeAheadIndex(
  entries: readonly Pick<MinecraftEntry, 'name'>[],
  typed: string,
  from: number,
): number {
  const lower = typed.toLowerCase();
  for (let step = 0; step < entries.length; step += 1) {
    const index = (from + step) % entries.length;
    if (entries[index]?.name.toLowerCase().startsWith(lower)) return index;
  }
  return -1;
}

/** A picture's small picture, read once it comes near the view. */
function Thumbnail({
  entry,
  read,
}: {
  entry: MinecraftEntry;
  read: (path: string) => Promise<Uint8Array | null>;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const box = useRef<HTMLSpanElement | null>(null);
  const picture = entry.role === 'texture';
  useEffect(() => {
    const element = box.current;
    if (!picture || element === null) return;
    let live = true;
    const load = (): void => {
      read(entry.path).then(
        (bytes) => {
          if (live && bytes !== null) setUrl(pngDataUrl(bytes));
        },
        () => {},
      );
    };
    if (typeof IntersectionObserver === 'undefined') {
      load();
      return () => {
        live = false;
      };
    }
    const observer = new IntersectionObserver(
      (seen) => {
        if (seen.some((each) => each.isIntersecting)) {
          observer.disconnect();
          load();
        }
      },
      { rootMargin: '200px' },
    );
    observer.observe(element);
    return () => {
      live = false;
      observer.disconnect();
    };
  }, [picture, read, entry.path]);
  return (
    <span
      ref={box}
      className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded bg-bg text-muted"
      aria-hidden
    >
      {!picture && <FileText size={16} />}
      {url !== null && (
        // An animation strip shows its first frame: the square box crops to the top.
        <img
          src={url}
          alt=""
          className="size-8 object-cover object-top [image-rendering:pixelated]"
          draggable={false}
        />
      )}
    </span>
  );
}

/** Props of {@link EntryList}. */
export interface EntryListProps {
  readonly entries: readonly MinecraftEntry[];
  readonly selected: MinecraftEntry | null;
  onSelect(entry: MinecraftEntry): void;
  /** Enter on an entry: the dialog's first action. */
  onActivate(entry: MinecraftEntry): void;
  /** Whether ids show (More options open). */
  readonly showIds: boolean;
  /** Reads a picture of Minecraft's for the small pictures. */
  read(path: string): Promise<Uint8Array | null>;
  /** The list's name for screen readers. */
  readonly label: string;
}

/** The listbox of entries. */
export function EntryList(props: EntryListProps) {
  const { entries, selected, onSelect } = props;
  const [shown, setShown] = useState(LIST_PAGE);
  const typed = useRef({ text: '', at: 0 });
  const list = useRef<HTMLDivElement | null>(null);
  const selectedIndex =
    selected === null ? -1 : entries.findIndex((entry) => entryKey(entry) === entryKey(selected));
  const optionId = (entry: MinecraftEntry): string => `mc-files-option-${entryTestId(entry)}`;

  // A new list (another group or search) starts at its first page.
  useEffect(() => setShown(LIST_PAGE), [entries]);

  useEffect(() => {
    if (selected === null || list.current === null) return;
    const option = list.current.querySelector(`[data-key="${CSS.escape(entryKey(selected))}"]`);
    if (option instanceof HTMLElement && typeof option.scrollIntoView === 'function') {
      option.scrollIntoView({ block: 'nearest' });
    }
  }, [selected]);

  const moveTo = (index: number): void => {
    const entry = entries[Math.max(0, Math.min(entries.length - 1, index))];
    if (entry === undefined) return;
    const at = entries.indexOf(entry);
    if (at >= shown) setShown(Math.ceil((at + 1) / LIST_PAGE) * LIST_PAGE);
    onSelect(entry);
  };

  const keyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    const page = 10;
    const handled = (): void => {
      event.preventDefault();
      event.stopPropagation();
    };
    switch (event.key) {
      case 'ArrowDown':
        handled();
        moveTo(selectedIndex + 1);
        return;
      case 'ArrowUp':
        handled();
        moveTo(selectedIndex < 0 ? 0 : selectedIndex - 1);
        return;
      case 'PageDown':
        handled();
        moveTo(selectedIndex + page);
        return;
      case 'PageUp':
        handled();
        moveTo(selectedIndex - page);
        return;
      case 'Home':
        handled();
        moveTo(0);
        return;
      case 'End':
        handled();
        moveTo(entries.length - 1);
        return;
      case 'Enter':
        if (selected !== null) {
          handled();
          props.onActivate(selected);
        }
        return;
      default:
    }
    if (event.key.length !== 1 || event.ctrlKey || event.metaKey || event.altKey) return;
    handled();
    const now = Date.now();
    const fresh = now - typed.current.at > TYPE_AHEAD_MS;
    const text = fresh ? event.key : typed.current.text + event.key;
    typed.current = { text, at: now };
    // A new word looks after the selection; more letters of the same word may keep it.
    const from = fresh ? selectedIndex + 1 : Math.max(0, selectedIndex);
    const found = typeAheadIndex(entries, text, from);
    if (found >= 0) moveTo(found);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-1">
      <div
        ref={list}
        role="listbox"
        tabIndex={0}
        aria-label={props.label}
        aria-activedescendant={
          selected === null || selectedIndex < 0 ? undefined : optionId(selected)
        }
        data-testid="mc-files-list"
        className="flex min-h-0 flex-1 flex-col overflow-auto rounded border border-border p-1 focus-visible:outline-2 focus-visible:outline-accent"
        onKeyDown={keyDown}
      >
        {entries.slice(0, shown).map((entry) => {
          const isSelected = selected !== null && entryKey(entry) === entryKey(selected);
          return (
            // biome-ignore lint/a11y/useKeyWithClickEvents: the listbox takes the keys.
            <div
              key={entryKey(entry)}
              id={optionId(entry)}
              role="option"
              tabIndex={-1}
              aria-selected={isSelected}
              data-key={entryKey(entry)}
              data-testid={`mc-files-entry-${entryTestId(entry)}`}
              title={props.showIds ? entry.id : entry.name}
              className={`flex cursor-pointer items-center gap-2 rounded px-1 py-0.5 text-sm ${
                isSelected ? 'bg-accent/20 text-text' : 'hover:bg-bg'
              }`}
              onClick={() => onSelect(entry)}
            >
              <Thumbnail entry={entry} read={props.read} />
              <span className="flex min-w-0 flex-col">
                <span className="truncate">{entry.name}</span>
                {props.showIds && (
                  <span className="truncate font-mono text-muted text-xs">{entry.id}</span>
                )}
              </span>
            </div>
          );
        })}
      </div>
      {entries.length > shown && (
        <Button
          data-testid="mc-files-more"
          className="self-start"
          onClick={() => setShown(shown + LIST_PAGE)}
        >
          Show more ({entries.length - shown} left)
        </Button>
      )}
    </div>
  );
}
