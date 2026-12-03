import type { TabsNode, ViewTab } from '@msm/plugin-api';
import { Tabs as RadixTabs } from 'radix-ui';
import { tabTriggerClass } from '../../../components/ui/Button';
import { type NodeProps, testIdOf, text, useHeld } from './kit';

/**
 * `Tabs`: the host's tabs; which is open is held by the host and sent as `change` with its key.
 * Only the open tab's nodes are drawn.
 */
export function Tabs({ node, kit, path }: NodeProps<TabsNode>) {
  const tabs: readonly ViewTab[] = Array.isArray(node.tabs) ? node.tabs : [];
  const first = text(tabs[0]?.key);
  const [value, set] = useHeld(kit, { id: node.id, value: node.value ?? first });
  const keys = tabs.map((tab) => text(tab?.key));
  const open = typeof value === 'string' && keys.includes(value) ? value : first;
  const id = testIdOf(node, path);
  return (
    <RadixTabs.Root value={open} onValueChange={(next) => set(next)} data-testid={id}>
      <RadixTabs.List className="flex flex-wrap border-border border-b">
        {tabs.map((tab, index) => (
          <RadixTabs.Trigger
            key={`${index}:${keys[index]}`}
            value={keys[index] ?? ''}
            className={tabTriggerClass}
            data-testid={`${id}-tab-${index}`}
          >
            {text(tab?.label)}
          </RadixTabs.Trigger>
        ))}
      </RadixTabs.List>
      {tabs.map((tab, index) =>
        keys[index] === open ? (
          <RadixTabs.Content
            key={`${index}:${keys[index]}`}
            value={keys[index] ?? ''}
            className="flex flex-col gap-2 pt-2"
          >
            {kit.nodes(tab?.children, `${path}.t${index}`)}
          </RadixTabs.Content>
        ) : null,
      )}
    </RadixTabs.Root>
  );
}
