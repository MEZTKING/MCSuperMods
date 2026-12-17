/**
 * The element list's menu (ADR 0161 D4 as found, ADR 0137 F2; B1459), a lazy chunk written
 * without Radix (B1450 KQ12): **Open**, **Rename…**, **Duplicate**, **Save as a template…**,
 * the plugins' `element-menu` commands and **Remove**. It opens from the list's one
 * `contextmenu` (the mouse, the context menu key and Shift+F10: a key's event has no pointer
 * position, so the menu opens under the row) or the open thing's row's **More** button, takes the focus to its
 * first item, moves with Up and Down (Home and End too), closes on Escape, Tab or a press outside
 * it and gives the focus back to what had it. Everything but the trigger lives here, so the list
 * in the first paint stays small: the row's thing, its name, and the rows picked with Ctrl or Cmd
 * and a click (`data-picked` on their name buttons) are read when the menu opens.
 *
 * @packageDocumentation
 */

import type { Element, ElementRef, Project, ResourceLocation } from '@msm/core';
import { useEffect, useRef } from 'react';
import type { PluginCommand } from '../../commands/plugin-commands';

/** What the row menu can do besides open and remove. */
export interface ElementMenuActions {
  onRename?(element: Element): void;
  onDuplicate?(element: Element): void;
  /** One thing, or the rows picked with Ctrl or Cmd and a click. */
  onSaveAsTemplate?(things: readonly ElementRef[]): void;
  /** The plugins' commands; those naming the row's kind are shown (`element-menu`). */
  plugins?: readonly PluginCommand[];
  onPlugin?(command: PluginCommand, id: ResourceLocation, kind: string): void;
}

/** Where the menu opens: the row (`data-element-id` and `-kind`) and the pointer, 0 for none. */
export interface MenuAt {
  readonly row: HTMLElement;
  readonly x: number;
  readonly y: number;
}

/** Props of {@link ElementMenu}. */
export interface ElementMenuProps {
  readonly at: MenuAt;
  readonly project: Project | null;
  onClose(): void;
  onOpen(id: ResourceLocation, kind: string): void;
  onRemove(id: ResourceLocation, kind: string): void;
  readonly actions?: ElementMenuActions | undefined;
}

/** The menu's words (search's words, B1463). */
export const ELEMENT_MENU_WORDS = Object.freeze({
  open: 'Open',
  rename: 'Rename…',
  duplicate: 'Duplicate',
  saveAsTemplate: 'Save as a template…',
  remove: 'Remove',
});

const itemClass =
  'flex w-full cursor-pointer select-none items-center gap-2 rounded px-2 py-1 text-left text-sm hover:bg-bg focus:bg-bg';

/** The row's thing by its `data-element-*`. */
const refOf = (row: HTMLElement): ElementRef => {
  const data = row.dataset;
  return { id: (data.elementId ?? '') as ResourceLocation, kind: data.elementKind ?? '' };
};

/**
 * The things **Save as a template…** takes: every picked row when this row is one of them and
 * more than one is picked, else this row.
 */
export function thingsOf(row: HTMLElement): ElementRef[] {
  const list = row.closest('nav') ?? row.ownerDocument;
  const picked = [...list.querySelectorAll('[data-picked]')].flatMap((name) => {
    const owner = name.closest<HTMLElement>('[data-element-kind]');
    return owner === null ? [] : [owner];
  });
  // The row the menu was opened on comes first: a template is named after its first thing (B1462).
  return picked.includes(row) && picked.length > 1
    ? [row, ...picked.filter((one) => one !== row)].map(refOf)
    : [refOf(row)];
}

/** The element list's menu. */
export default function ElementMenu(props: ElementMenuProps) {
  const { at, actions, onClose } = props;
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const menu = box.current;
    const opener = document.activeElement as HTMLElement | null;
    menu?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    const onKey = (event: KeyboardEvent) => {
      const items = [...(menu?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];
      const now = items.indexOf(document.activeElement as HTMLElement);
      if (event.key === 'Escape' || event.key === 'Tab') onClose();
      else if (event.key === 'ArrowDown') items[(now + 1) % items.length]?.focus();
      else if (event.key === 'ArrowUp') items[(now - 1 + items.length) % items.length]?.focus();
      else if (event.key === 'Home') items[0]?.focus();
      else if (event.key === 'End') items[items.length - 1]?.focus();
      else return;
      event.preventDefault();
      event.stopPropagation();
    };
    const onDown = (event: PointerEvent) => {
      if (!menu?.contains(event.target as Node)) onClose();
    };
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('pointerdown', onDown, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('pointerdown', onDown, true);
      if (opener?.isConnected === true) opener.focus();
    };
  }, [onClose]);

  const { kind } = refOf(at.row);
  const id = refOf(at.row).id as ResourceLocation;
  const element = props.project?.namespaces
    .flatMap((namespace) => namespace.elements)
    .find((each) => each.id === id && each.kind === kind);
  const things = thingsOf(at.row);
  const rowBox = at.row.getBoundingClientRect();
  // A key's `contextmenu` and the More button have no pointer: under the row.
  const pointer = at.x !== 0 || at.y !== 0;
  const item = (label: string, testId: string, run: () => void, title?: string) => (
    <button
      key={testId}
      type="button"
      role="menuitem"
      tabIndex={-1}
      className={itemClass}
      title={title}
      data-testid={`element-menu-${testId}`}
      onClick={() => {
        onClose();
        run();
      }}
    >
      {label}
    </button>
  );
  return (
    <div
      ref={box}
      role="menu"
      aria-label={at.row.querySelector('[data-rk]')?.getAttribute('aria-label') ?? id}
      className="fixed z-50 min-w-48 rounded border border-border bg-panel p-1 text-text shadow"
      style={{
        left: Math.max(0, pointer ? at.x : rowBox.left),
        top: Math.max(0, pointer ? at.y : rowBox.bottom),
      }}
      data-testid="element-menu"
    >
      {item(ELEMENT_MENU_WORDS.open, 'open', () => props.onOpen(id, kind))}
      {element !== undefined &&
        actions?.onRename !== undefined &&
        item(ELEMENT_MENU_WORDS.rename, 'rename', () => actions.onRename?.(element))}
      {element !== undefined &&
        actions?.onDuplicate !== undefined &&
        item(ELEMENT_MENU_WORDS.duplicate, 'duplicate', () => actions.onDuplicate?.(element))}
      {actions?.onSaveAsTemplate !== undefined &&
        item(
          ELEMENT_MENU_WORDS.saveAsTemplate,
          'save-template',
          () => {
            for (const name of at.row.ownerDocument.querySelectorAll<HTMLElement>(
              '[data-picked]',
            )) {
              name.removeAttribute('data-picked');
              name.style.outline = '';
            }
            actions.onSaveAsTemplate?.(things);
          },
          things.length > 1
            ? `Keep the ${things.length} picked things, with what they use, to add to any mod`
            : 'Keep this thing, with what it uses, to add to any mod',
        )}
      {(actions?.plugins ?? [])
        .filter((command) => command.elementKinds.includes(kind))
        .map((command) =>
          item(command.title, `plugin-${command.id}`, () => actions?.onPlugin?.(command, id, kind)),
        )}
      {item(ELEMENT_MENU_WORDS.remove, 'remove', () => props.onRemove(id, kind))}
    </div>
  );
}
