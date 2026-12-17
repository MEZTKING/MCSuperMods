/**
 * B1450 scratch: the element list's menu body, a lazy chunk (deleted after measuring).
 */
import type { ResourceLocation } from '@msm/core';
import { DropdownMenu } from 'radix-ui';
import type { ElementMenuActions } from '../ElementSidebar';

const itemClass =
  'flex cursor-pointer select-none items-center gap-2 rounded px-2 py-1 text-sm outline-none data-[highlighted]:bg-panel';

export interface ElementMenuProps {
  at: { id: ResourceLocation; kind: string; x: number; y: number };
  onClose(): void;
  onOpen(id: ResourceLocation, kind: string): void;
  onRemove(id: ResourceLocation, kind: string): void;
  actions?: ElementMenuActions | undefined;
}

export default function ElementMenu(props: ElementMenuProps) {
  const { at, actions } = props;
  const plugin = actions?.pluginItems?.(at.kind) ?? [];
  const item = (label: string, testId: string, run: () => void) => (
    <DropdownMenu.Item className={itemClass} data-testid={`element-menu-${testId}`} onSelect={run}>
      {label}
    </DropdownMenu.Item>
  );
  return (
    <DropdownMenu.Root open modal={false} onOpenChange={(open) => (open ? undefined : props.onClose())}>
      <DropdownMenu.Trigger asChild>
        <span aria-hidden style={{ position: 'fixed', left: at.x, top: at.y, width: 0, height: 0 }} />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="start"
          className="z-50 min-w-48 rounded border border-border bg-bg p-1 shadow"
          data-testid="element-menu"
        >
          {item('Open', 'open', () => props.onOpen(at.id, at.kind))}
          {actions?.onRename !== undefined && item('Rename…', 'rename', () => actions.onRename?.(at.id, at.kind))}
          {actions?.onDuplicate !== undefined && item('Duplicate', 'duplicate', () => actions.onDuplicate?.(at.id, at.kind))}
          {actions?.onSaveAsTemplate !== undefined &&
            item('Save as a template…', 'save-template', () => actions.onSaveAsTemplate?.(at.id, at.kind))}
          {plugin.length > 0 && <DropdownMenu.Separator className="my-1 h-px bg-border" />}
          {plugin.map((entry) => item(entry.label, `plugin-${entry.id}`, () => entry.onSelect(at.id)))}
          <DropdownMenu.Separator className="my-1 h-px bg-border" />
          {item('Remove', 'remove', () => props.onRemove(at.id, at.kind))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
