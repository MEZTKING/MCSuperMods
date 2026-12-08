/**
 * The element list's keyboard (ADR 0143 D23, D24), loaded after first paint: the list is one Tab
 * stop with a roving focus over its rows, group toggles and picture rows (`data-rk`; Up and Down,
 * Home and End move, Tab leaves), a row's own buttons (`data-rk-row`) are Tab stops only while
 * that row is the current one, a cut name shows whole while its row has keyboard focus, and a
 * project screen starts with **Skip to the editor**, its first Tab stop, shown on focus.
 *
 * Plain DOM over the rendered list, so the list's components stay as they are drawn.
 *
 * @packageDocumentation
 */

/** The marker of a roving item; its `data-testid` is its key. */
const ITEM = '[data-rk]';

/** What can take the focus when a page is walked with Tab. */
const FOCUSABLE =
  'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

/** The words of the skip link. */
export const SKIP_TO_EDITOR = 'Skip to the editor';

/** The skip link's look while it has focus (inline: nothing of it is in the first paint's CSS). */
const SHOWN =
  'position:fixed;left:8px;top:8px;z-index:1000;padding:6px 12px;border-radius:6px;' +
  'background:var(--color-accent);color:var(--color-on-accent);font-weight:600;';
const HIDDEN = 'position:fixed;left:-9999px;top:0;';

/**
 * The first control of the editor: the first focusable thing in the main area after the list
 * (`list`'s own box), or `null`.
 */
export function editorStart(list: HTMLElement): HTMLElement | null {
  const main = list.closest('[data-testid="main-area"]');
  if (main === null) return null;
  for (const candidate of main.querySelectorAll<HTMLElement>(FOCUSABLE)) {
    if (list.contains(candidate)) continue;
    if (list.compareDocumentPosition(candidate) & Node.DOCUMENT_POSITION_FOLLOWING) {
      return candidate;
    }
  }
  return null;
}

/**
 * Makes `list` one Tab stop with a roving focus and adds the skip link before everything on the
 * page; returns what takes both away again.
 */
export function attachListKeys(list: HTMLElement): () => void {
  const doc = list.ownerDocument;
  let current: string | null = null;

  const items = (): HTMLElement[] => [...list.querySelectorAll<HTMLElement>(ITEM)];
  const keyOf = (item: Element): string | null => item.getAttribute('data-testid');

  const refresh = (): void => {
    const all = items();
    const chosen =
      all.find((item) => current !== null && keyOf(item) === current) ??
      all.find((item) => item.getAttribute('aria-current') === 'true') ??
      all[0];
    for (const item of all) item.tabIndex = item === chosen ? 0 : -1;
    for (const row of list.querySelectorAll<HTMLElement>('[data-rk-row]')) {
      const on = chosen !== undefined && row.contains(chosen);
      for (const control of row.querySelectorAll<HTMLElement>('button')) {
        if (control.hasAttribute('data-rk')) continue;
        if (on) control.removeAttribute('tabindex');
        else control.tabIndex = -1;
      }
    }
  };

  /** A cut name shows whole while its row has the keyboard's focus. */
  const unfold = (item: HTMLElement, open: boolean): void => {
    const texts = item.classList.contains('truncate')
      ? [item]
      : [...item.querySelectorAll<HTMLElement>('.truncate')];
    for (const text of texts) text.style.whiteSpace = open ? 'normal' : '';
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    const item = event.target instanceof Element ? event.target.closest<HTMLElement>(ITEM) : null;
    if (item === null || item !== event.target) return;
    const all = items();
    const at = all.indexOf(item);
    const next =
      event.key === 'ArrowDown'
        ? all[Math.min(at + 1, all.length - 1)]
        : event.key === 'ArrowUp'
          ? all[Math.max(at - 1, 0)]
          : event.key === 'Home'
            ? all[0]
            : event.key === 'End'
              ? all[all.length - 1]
              : undefined;
    if (next === undefined) return;
    event.preventDefault();
    next.focus();
  };

  const onFocusIn = (event: FocusEvent): void => {
    const item = event.target instanceof Element ? event.target.closest<HTMLElement>(ITEM) : null;
    if (item === null) return;
    const key = keyOf(item);
    if (key !== current) {
      current = key;
      refresh();
    }
    if (item === event.target && item.matches(':focus-visible')) unfold(item, true);
  };
  const onFocusOut = (event: FocusEvent): void => {
    if (event.target instanceof HTMLElement && event.target.hasAttribute('data-rk')) {
      unfold(event.target, false);
    }
  };

  list.addEventListener('keydown', onKeyDown);
  list.addEventListener('focusin', onFocusIn);
  list.addEventListener('focusout', onFocusOut);
  // Rows come and go (a search, a group folded, a thing added): keep one Tab stop.
  const observer = new MutationObserver(refresh);
  observer.observe(list, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['aria-current'],
  });
  refresh();

  const skip = doc.createElement('a');
  skip.href = '#';
  skip.textContent = SKIP_TO_EDITOR;
  skip.setAttribute('data-testid', 'skip-to-editor');
  skip.style.cssText = HIDDEN;
  skip.addEventListener('focus', () => {
    skip.style.cssText = SHOWN;
  });
  skip.addEventListener('blur', () => {
    skip.style.cssText = HIDDEN;
  });
  skip.addEventListener('click', (event) => {
    event.preventDefault();
    editorStart(list)?.focus();
  });
  doc.body.prepend(skip);

  return () => {
    observer.disconnect();
    list.removeEventListener('keydown', onKeyDown);
    list.removeEventListener('focusin', onFocusIn);
    list.removeEventListener('focusout', onFocusOut);
    skip.remove();
  };
}
