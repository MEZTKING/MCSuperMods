/**
 * Where this person is in the Studio (ADR 0162 D4, brief B1480), read from the page: the section
 * around the focused control (its title, `section[aria-label]`) and the field (the deepest
 * `data-pointer` around it, the schema forms' and the Studios' JSON pointer inside the element's
 * data). And the other way: the control on the page that shows someone else's field.
 *
 * @packageDocumentation
 */

/** A JSON pointer (`/a/b~1c`) as a path inside the element: `['data', 'a', 'b/c']`. */
export function fieldOfPointer(pointer: string): string[] {
  if (pointer === '') return ['data'];
  return [
    'data',
    ...pointer
      .slice(1)
      .split('/')
      .map((part) => part.replace(/~1/g, '/').replace(/~0/g, '~')),
  ];
}

/** A path inside the element as the JSON pointer of its data, or `null` outside the data. */
export function pointerOfField(field: readonly string[]): string | null {
  if (field[0] !== 'data') return null;
  return field
    .slice(1)
    .map((part) => `/${part.replace(/~/g, '~0').replace(/\//g, '~1')}`)
    .join('');
}

/** The section and field around `target`, inside `root` (the Studio). */
export function whereIn(
  root: HTMLElement,
  target: EventTarget | null,
): { section?: string; field?: string[] } {
  if (!(target instanceof HTMLElement) || !root.contains(target)) return {};
  const section = target.closest<HTMLElement>('section[aria-label]');
  const field = target.closest<HTMLElement>('[data-pointer]');
  const title =
    section !== null && root.contains(section) ? section.getAttribute('aria-label') : null;
  const pointer = field !== null && root.contains(field) ? field.dataset.pointer : undefined;
  return {
    ...(title === null || title === '' ? {} : { section: title }),
    ...(pointer === undefined ? {} : { field: fieldOfPointer(pointer) }),
  };
}

/** Whether `pointer` is `at` or inside it. */
function within(pointer: string, at: string): boolean {
  return at !== '' && (pointer === at || pointer.startsWith(`${at}/`));
}

/** The deepest control in `root` that shows `field` (at it or around it, never the whole form). */
export function fieldControl(root: HTMLElement, field: readonly string[]): HTMLElement | undefined {
  const pointer = pointerOfField(field);
  if (pointer === null) return undefined;
  let best: HTMLElement | undefined;
  let length = -1;
  for (const element of root.querySelectorAll<HTMLElement>('[data-pointer]')) {
    const at = element.dataset.pointer ?? '';
    if (within(pointer, at) && at.length > length) {
      best = element;
      length = at.length;
    }
  }
  return best;
}
