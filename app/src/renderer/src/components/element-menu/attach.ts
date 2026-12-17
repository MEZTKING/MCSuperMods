/**
 * The element list's menu trigger and picking (ADR 0161 D4 as found; B1459), attached after
 * first paint as the list's keys are (`list-keys.ts`), so the list in the first paint stays as
 * it was: one `contextmenu` on the list covers the mouse, the context menu key and Shift+F10
 * (Chromium sends a key's `contextmenu` to the focused row, with no pointer position, B1450
 * KQ12); a click on the open thing's **More** button opens the menu under its row; Ctrl or Cmd
 * and a click on a row's name picks it for **Save as a template…** (`data-picked` and a dashed
 * outline) without opening it. Plain DOM over the rendered list.
 *
 * @packageDocumentation
 */

import type { MenuAt } from './ElementMenu';

/** The outline of a picked row's name. */
export const PICKED_OUTLINE = '2px dashed var(--color-accent)';

/**
 * Listens on `list` and calls `open` with the row and the pointer (0 and 0 for none); returns
 * what takes the listeners away again.
 */
export function attachElementMenu(list: HTMLElement, open: (at: MenuAt) => void): () => void {
  const rowOf = (event: Event) =>
    (event.target as HTMLElement).closest<HTMLElement>('[data-element-kind]');
  const onMenu = (event: MouseEvent): void => {
    const row = rowOf(event);
    if (row === null) return;
    event.preventDefault();
    open({ row, x: event.clientX, y: event.clientY });
  };
  const onClick = (event: MouseEvent): void => {
    const row = rowOf(event);
    const target = event.target as HTMLElement;
    const name = target.closest<HTMLElement>('[data-rk]');
    if (row === null) return;
    if (target.closest('[data-more]') !== null) open({ row, x: 0, y: 0 });
    else if (name !== null && (event.ctrlKey || event.metaKey)) {
      // Picked, not opened: the row's own click never runs.
      event.stopPropagation();
      event.preventDefault();
      name.style.outline = name.toggleAttribute('data-picked') ? PICKED_OUTLINE : '';
    }
  };
  list.addEventListener('contextmenu', onMenu);
  list.addEventListener('click', onClick, true);
  return () => {
    list.removeEventListener('contextmenu', onMenu);
    list.removeEventListener('click', onClick, true);
  };
}
