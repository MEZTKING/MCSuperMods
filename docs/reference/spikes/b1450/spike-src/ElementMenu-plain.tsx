/**
 * B1450 scratch (KQ12, variant 2): the element list's menu body without Radix, a lazy chunk of
 * 1,856 bytes; with `kq12-element-menu-radix.patch`'s ElementSidebar change, the row's More button
 * drawn as a text glyph (no new lucide icon), first paint grew by 1,289 bytes. Not built or shipped.
 */
import type { ResourceLocation } from '@msm/core';
import { useEffect, useRef } from 'react';
import type { ElementMenuActions } from '../ElementSidebar';

const itemClass =
  'flex w-full cursor-pointer select-none items-center gap-2 rounded px-2 py-1 text-left text-sm hover:bg-panel focus:bg-panel';

export interface ElementMenuProps {
  at: { id: ResourceLocation; kind: string; x: number; y: number };
  onClose(): void;
  onOpen(id: ResourceLocation, kind: string): void;
  onRemove(id: ResourceLocation, kind: string): void;
  actions?: ElementMenuActions | undefined;
}

export default function ElementMenu(props: ElementMenuProps) {
  const { at, actions } = props;
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const menu = box.current;
    const opener = document.activeElement as HTMLElement | null;
    menu?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    const onKey = (event: KeyboardEvent) => {
      const items = [...(menu?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];
      const at = items.indexOf(document.activeElement as HTMLElement);
      if (event.key === 'Escape' || event.key === 'Tab') props.onClose();
      else if (event.key === 'ArrowDown') items[(at + 1) % items.length]?.focus();
      else if (event.key === 'ArrowUp') items[(at - 1 + items.length) % items.length]?.focus();
      else return;
      event.preventDefault();
    };
    const onDown = (event: PointerEvent) => {
      if (!menu?.contains(event.target as Node)) props.onClose();
    };
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('pointerdown', onDown, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('pointerdown', onDown, true);
      opener?.focus();
    };
  }, [props.onClose]);
  const plugin = actions?.pluginItems?.(at.kind) ?? [];
  const item = (label: string, testId: string, run: () => void) => (
    <button
      type="button"
      role="menuitem"
      tabIndex={-1}
      className={itemClass}
      data-testid={`element-menu-${testId}`}
      onClick={() => {
        props.onClose();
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
      aria-label="Thing"
      className="fixed z-50 min-w-48 rounded border border-border bg-bg p-1 shadow"
      style={{ left: at.x, top: at.y }}
      data-testid="element-menu"
    >
      {item('Open', 'open', () => props.onOpen(at.id, at.kind))}
      {actions?.onRename !== undefined && item('Rename…', 'rename', () => actions.onRename?.(at.id, at.kind))}
      {actions?.onDuplicate !== undefined && item('Duplicate', 'duplicate', () => actions.onDuplicate?.(at.id, at.kind))}
      {actions?.onSaveAsTemplate !== undefined &&
        item('Save as a template…', 'save-template', () => actions.onSaveAsTemplate?.(at.id, at.kind))}
      {plugin.map((entry) => item(entry.label, `plugin-${entry.id}`, () => entry.onSelect(at.id)))}
      {item('Remove', 'remove', () => props.onRemove(at.id, at.kind))}
    </div>
  );
}
