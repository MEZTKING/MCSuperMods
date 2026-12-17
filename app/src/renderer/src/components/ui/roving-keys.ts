/**
 * The keys and focus of a {@link RovingList} (ADR 0143 D24, F6; B1501), on the list's own
 * elements, loaded when a list is first shown:
 *
 * - the current row is the list's one Tab stop (`tabindex` 0, every other row -1);
 * - **Up** and **Down** (and Left and Right) move to the row before or after, **Home** and **End**
 *   to the first and last;
 * - **Enter** or **F2** opens the row: its fields and buttons join the Tab order and the first one
 *   takes the focus; **Escape** inside it goes back to the row (only the innermost open row, and
 *   only when nothing in the row used the key);
 * - a click into a row's field opens that row, and the focus leaving the list closes it;
 * - Tab from the row, or from its last field, leaves the list;
 * - a list inside a row is out of the Tab order while that row is closed, and one stop while open;
 * - a row taken away while it held the focus hands it to the row now in its place (or the last).
 *
 * The list watches its rows (a `MutationObserver`), so rows and fields added later follow at once.
 *
 * @packageDocumentation
 */

/** The controls a row may put in the Tab order (and ones a list took out of it). */
const CONTROLS =
  'a[href],button:not([disabled]),input:not([type="hidden"]),select,textarea,[contenteditable="true"],[tabindex]:not([tabindex="-1"]),[data-roving-tab]';

/** Where a list keeps a control's own `tabindex` while its row is closed. */
const KEPT = 'data-roving-tab';

/** The sentence a screen reader reads after each row's name. */
export const ROVING_HINT =
  'Enter to change it, Escape to come back, the arrow keys for the others.';

/** Each attached list's way to put its Tab order right again (for the lists around it). */
const roves = new WeakMap<HTMLElement, () => void>();
/** Each attached list's undo (a list attached twice, as React's strict mode does, is one list). */
const attached = new WeakMap<HTMLElement, () => void>();

/** The list's rows (its `li` children). */
const rowsOf = (list: HTMLElement): HTMLElement[] =>
  Array.from(list.querySelectorAll<HTMLElement>(':scope > li'));

/** Whether `element` is a row: an `li` straight in a roving list. */
const isRow = (element: Element): boolean =>
  element.tagName === 'LI' && element.parentElement?.hasAttribute('data-roving-list') === true;

/** The nearest roving list around `element` (not `element` itself). */
const listAround = (element: Element): HTMLElement | null =>
  element.parentElement?.closest<HTMLElement>('[data-roving-list]') ?? null;

/** The controls of `row` its list decides on: not a nested list's rows or what they hold. */
function controlsOf(row: HTMLElement, list: HTMLElement): HTMLElement[] {
  return Array.from(row.querySelectorAll<HTMLElement>(CONTROLS)).filter(
    (control) => listAround(control) === list && !isRow(control),
  );
}

/** The row of `list` holding `target` (undefined outside every row of it). */
function rowHolding(list: HTMLElement, target: EventTarget | null): HTMLElement | undefined {
  let row = target instanceof Element ? target.closest<HTMLElement>('li') : null;
  while (row !== null && row.parentElement !== list) {
    row = row.parentElement?.closest<HTMLElement>('li') ?? null;
  }
  return row ?? undefined;
}

/** A row's name when it has none of its own: its first section's, label's or heading's words. */
function nameOf(row: HTMLElement): string {
  const section = row.querySelector('section[aria-label]')?.getAttribute('aria-label');
  const words = section ?? row.querySelector('label,h2,h3,h4,legend')?.textContent ?? '';
  return words.trim();
}

/** Takes `control` out of the Tab order, keeping its own `tabindex`. */
function takeOut(control: HTMLElement): void {
  if (control.hasAttribute(KEPT)) return;
  control.setAttribute(KEPT, control.getAttribute('tabindex') ?? '');
  control.setAttribute('tabindex', '-1');
}

/** Puts `control` back in the Tab order with its own `tabindex`. */
function putBack(control: HTMLElement): void {
  const kept = control.getAttribute(KEPT);
  if (kept === null) return;
  if (kept === '') control.removeAttribute('tabindex');
  else control.setAttribute('tabindex', kept);
  control.removeAttribute(KEPT);
}

/** Whether nothing holds the focus (it went with an element taken away). */
const focusLost = (document: Document): boolean =>
  document.activeElement === null ||
  document.activeElement === document.body ||
  document.activeElement === document.documentElement;

/**
 * Makes `list` (a {@link RovingList}'s `ol`) one Tab stop. Returns the way to undo it (the
 * controls back in the Tab order).
 */
export function attachRovingList(list: HTMLElement): () => void {
  const already = attached.get(list);
  if (already !== undefined) return already;
  const document = list.ownerDocument;
  /** The current row, and its place (for when it is taken away). */
  let current: HTMLElement | undefined;
  let currentAt = 0;
  let open: HTMLElement | undefined;
  /** What last held the focus in this list. */
  let focused: HTMLElement | undefined;

  /** Whether this list's rows may be in the Tab order (its own row, if any, is open). */
  const active = (): boolean => {
    const around = listAround(list);
    const row = around === null ? undefined : rowHolding(around, list);
    return row === undefined || row.hasAttribute('data-open');
  };

  const nested = (row: HTMLElement): void => {
    for (const inner of row.querySelectorAll<HTMLElement>('[data-roving-list]')) {
      if (listAround(inner) === list) roves.get(inner)?.();
    }
  };

  const setOpen = (row: HTMLElement | undefined): void => {
    if (open === row) return;
    const was = open;
    open = row;
    was?.removeAttribute('data-open');
    row?.setAttribute('data-open', '');
    rove();
    if (was !== undefined) nested(was);
    if (row !== undefined) nested(row);
  };

  /** Puts the Tab order right: one row, and the open row's controls. */
  function rove(): void {
    const rows = rowsOf(list);
    if (open !== undefined && !open.isConnected) open = undefined;
    if (current === undefined || !rows.includes(current)) {
      current = rows[Math.max(0, Math.min(currentAt, rows.length - 1))];
    }
    currentAt = current === undefined ? 0 : rows.indexOf(current);
    const on = active();
    for (const row of rows) {
      row.setAttribute('tabindex', on && row === current ? '0' : '-1');
      if (!row.hasAttribute('aria-description')) row.setAttribute('aria-description', ROVING_HINT);
      if (!row.hasAttribute('aria-label')) {
        const name = nameOf(row);
        if (name !== '') row.setAttribute('aria-label', name);
      }
      for (const control of controlsOf(row, list)) {
        if (on && row === open) putBack(control);
        else takeOut(control);
      }
    }
    // The element holding the focus was taken away: its row's place takes it.
    if (focused !== undefined && !focused.isConnected) {
      focused = undefined;
      if (focusLost(document) && current !== undefined) {
        open?.removeAttribute('data-open');
        open = undefined;
        rove();
        current.focus();
      }
    }
  }

  const moveTo = (row: HTMLElement | undefined): void => {
    if (row === undefined) return;
    current = row;
    setOpen(undefined);
    rove();
    row.focus();
    row.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  };

  /** Whether `list` is the innermost list with an open row around `target`. */
  const innermostOpen = (target: Element): boolean => {
    for (let at = listAround(target); at !== null; at = listAround(at)) {
      const row = rowHolding(at, target);
      if (row?.hasAttribute('data-open') && row !== target) return at === list;
    }
    return false;
  };

  // On the document, so a field's own use of a key (React's handlers, at the root) comes first.
  const onKeyDown = (event: KeyboardEvent): void => {
    const target = event.target;
    if (event.defaultPrevented || !(target instanceof HTMLElement) || !list.contains(target)) {
      return;
    }
    if (target.parentElement === list && isRow(target)) {
      const rows = rowsOf(list);
      const from = rows.indexOf(target);
      const to =
        event.key === 'ArrowDown' || event.key === 'ArrowRight'
          ? Math.min(from + 1, rows.length - 1)
          : event.key === 'ArrowUp' || event.key === 'ArrowLeft'
            ? Math.max(from - 1, 0)
            : event.key === 'Home'
              ? 0
              : event.key === 'End'
                ? rows.length - 1
                : undefined;
      if (to !== undefined) {
        event.preventDefault();
        moveTo(rows[to]);
      } else if (event.key === 'Enter' || event.key === 'F2') {
        event.preventDefault();
        current = target;
        setOpen(target);
        // The row's first field or button, else the first row of a list inside it.
        (
          controlsOf(target, list)[0] ??
          target.querySelector<HTMLElement>('[data-roving-list] > li[tabindex="0"]')
        )?.focus();
      }
      return;
    }
    if (event.key === 'Escape' && open !== undefined && innermostOpen(target)) {
      event.preventDefault();
      const row = open;
      setOpen(undefined);
      row.focus();
    }
  };

  const onFocusIn = (event: FocusEvent): void => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    const row = rowHolding(list, target);
    if (row === undefined) return;
    focused = target;
    if (row !== current) {
      current = row;
      rove();
    }
    // A field of a row took the focus (a click, Enter, Shift+Tab back in): that row is open.
    if (target !== row) setOpen(row);
  };

  const onFocusOut = (event: FocusEvent): void => {
    const next = event.relatedTarget;
    // The focus leaving the list closes the open row.
    if (next instanceof Node && !list.contains(next)) {
      focused = undefined;
      setOpen(undefined);
    }
  };

  const watcher = new MutationObserver(() => rove());
  watcher.observe(list, { childList: true, subtree: true });
  document.addEventListener('keydown', onKeyDown);
  list.addEventListener('focusin', onFocusIn);
  list.addEventListener('focusout', onFocusOut);
  roves.set(list, rove);
  list.setAttribute('data-roving-ready', '');
  rove();
  const undo = (): void => {
    attached.delete(list);
    watcher.disconnect();
    document.removeEventListener('keydown', onKeyDown);
    list.removeEventListener('focusin', onFocusIn);
    list.removeEventListener('focusout', onFocusOut);
    roves.delete(list);
    list.removeAttribute('data-roving-ready');
    for (const row of rowsOf(list)) {
      row.removeAttribute('tabindex');
      row.removeAttribute('data-open');
      for (const control of row.querySelectorAll<HTMLElement>(`[${KEPT}]`)) putBack(control);
    }
  };
  attached.set(list, undo);
  return undo;
}
