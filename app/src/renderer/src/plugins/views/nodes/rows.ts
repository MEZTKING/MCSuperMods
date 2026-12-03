/**
 * Only the visible rows of a `List` or `Table` are drawn (spike B840 S1): rows of a fixed
 * height in a scrolled box of {@link VISIBLE_ROWS} rows, with a few more either side, and the
 * keys that move the chosen row.
 *
 * @packageDocumentation
 */

import { type UIEvent, useState } from 'react';

/** A row's height in pixels. */
export const ROW_HEIGHT = 28;
/** Rows the box shows at once. */
export const VISIBLE_ROWS = 12;
/** Rows drawn beyond the box either side. */
const OVERSCAN = 4;

/** The rows to draw, `start` to `end` (not included), for the box scrolled to `top`. */
export function visibleRange(top: number, count: number): { start: number; end: number } {
  const start = Math.max(0, Math.floor(top / ROW_HEIGHT) - OVERSCAN);
  return { start, end: Math.min(count, start + VISIBLE_ROWS + 2 * OVERSCAN) };
}

/** The visible range of a box of `count` rows and its scroll handler. */
export function useVisibleRows(count: number) {
  const [top, setTop] = useState(0);
  return {
    ...visibleRange(top, count),
    onScroll: (event: UIEvent<HTMLElement>) => setTop(event.currentTarget.scrollTop),
    /** Scrolls the box so row `index` shows. */
    reveal(box: HTMLElement | null, index: number) {
      if (box === null) return;
      const rowTop = index * ROW_HEIGHT;
      const height = VISIBLE_ROWS * ROW_HEIGHT;
      let next = box.scrollTop;
      if (rowTop < next) next = rowTop;
      else if (rowTop + ROW_HEIGHT > next + height) next = rowTop + ROW_HEIGHT - height;
      box.scrollTop = next;
      setTop(next);
    },
  };
}

/** Focuses the row button `id` once it is drawn (after the scroll that brings it in). */
export function focusLater(id: string): void {
  requestAnimationFrame(() => document.getElementById(id)?.focus());
}

/** The row a key moves the choice to, or `null` for a key that does not. */
export function steppedRow(key: string, index: number, count: number): number | null {
  if (count === 0) return null;
  const at = index < 0 ? -1 : index;
  switch (key) {
    case 'ArrowDown':
      return Math.min(count - 1, at + 1);
    case 'ArrowUp':
      return Math.max(0, at - 1);
    case 'PageDown':
      return Math.min(count - 1, at + VISIBLE_ROWS);
    case 'PageUp':
      return Math.max(0, at - VISIBLE_ROWS);
    case 'Home':
      return 0;
    case 'End':
      return count - 1;
    default:
      return null;
  }
}
