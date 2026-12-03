/**
 * The right dock's Plugins tab (B852): its trigger and its content, the plugins' panels
 * (`PluginPanel`), from a chunk of their own so the first paint carries only the slot in
 * `RightDock` (whose scrolling area this repeats: importing `RightDock` here would split the first
 * paint's chunks). Shown when a running plugin has a panel.
 *
 * @packageDocumentation
 */

import { Puzzle } from 'lucide-react';
import { ScrollArea, Tabs } from 'radix-ui';
import { tabTriggerClass } from '../ui/Button';
import PluginPanel from './PluginPanel';

/** Props of {@link PluginDock}. */
export interface PluginDockProps {
  /** The tab's trigger, or its content. */
  part: 'tab' | 'content';
  /** Keeps the content mounted while hidden, so a panel keeps what was typed into it. */
  keepMounted?: boolean;
}

/** One part of the Plugins tab. */
export default function PluginDock({ part, keepMounted }: PluginDockProps) {
  if (part === 'tab') {
    return (
      <Tabs.Trigger value="plugins" className={tabTriggerClass} data-testid="dock-tab-plugins">
        <Puzzle size={14} aria-hidden />
        Plugins
      </Tabs.Trigger>
    );
  }
  return (
    <Tabs.Content
      value="plugins"
      className="min-h-0 flex-1 data-[state=inactive]:hidden"
      data-testid="plugin-panels"
      {...(keepMounted === true ? { forceMount: true as const } : {})}
    >
      <ScrollArea.Root className="size-full overflow-hidden">
        <ScrollArea.Viewport className="size-full">
          <div className="p-3">
            <PluginPanel />
          </div>
        </ScrollArea.Viewport>
        <ScrollArea.Scrollbar
          orientation="vertical"
          className="flex w-2 touch-none p-0.5 select-none"
        >
          <ScrollArea.Thumb className="relative flex-1 rounded-full bg-border" />
        </ScrollArea.Scrollbar>
      </ScrollArea.Root>
    </Tabs.Content>
  );
}
