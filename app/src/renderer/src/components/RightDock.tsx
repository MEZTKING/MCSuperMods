import { Box, ListChecks, Sparkles, X } from 'lucide-react';
import { ScrollArea, Tabs } from 'radix-ui';
import { lazy, type ReactNode, Suspense, useRef, useState } from 'react';
import { hasPanels as anyPanels } from '../studios/plugin/plugin-studio-host';
import { usePluginStudioData } from '../studios/plugin/use-plugin-studio-data';
import { fixCounts } from './fix-count';
import { ProblemsPanel, type ProblemsPanelProps } from './ProblemsPanel';
import { iconButtonClass, tabTriggerClass } from './ui/Button';

/** The Plugins tab's trigger and content (B852), from a chunk of their own. */
const PluginDock = lazy(() => import('./plugins/PluginDock'));

/** The right dock's tabs (`plugins`: the plugins' panels, shown when a plugin has one; B852). */
export type DockTab = 'preview' | 'problems' | 'assistant' | 'plugins';

/** Props of {@link RightDock}. */
export interface RightDockProps extends ProblemsPanelProps {
  /** The Preview tab's content; a placeholder without it. */
  preview?: ReactNode;
  /** The AI helper tab's content (ADR 0041 D8); the tab is left out without it. */
  assistant?: ReactNode;
  /** The selected tab when controlled. */
  tab?: DockTab;
  onTabChange?(tab: DockTab): void;
  /** Leaves the Problems tab out (Very easy shows "Things to fix" instead, ADR 0083 D5). */
  hideProblems?: boolean;
  /**
   * Leaves the Preview tab out while the live preview is shown beside the form (ADR 0143 D21:
   * one control for one thing).
   */
  hidePreview?: boolean;
  /**
   * Shows a Close button that hides the dock (beside Home with no mod open, B970); a mod's dock
   * has none.
   */
  onClose?(): void;
}

function Scrolling({ children }: { children: ReactNode }) {
  return (
    <ScrollArea.Root className="size-full overflow-hidden">
      <ScrollArea.Viewport className="size-full">{children}</ScrollArea.Viewport>
      <ScrollArea.Scrollbar
        orientation="vertical"
        className="flex w-2 touch-none p-0.5 select-none"
      >
        <ScrollArea.Thumb className="relative flex-1 rounded-full bg-border" />
      </ScrollArea.Scrollbar>
    </ScrollArea.Root>
  );
}

function dockTab(
  value: string,
  hasAssistant: boolean,
  hideProblems = false,
  hasPanels = false,
  hidePreview = false,
): DockTab {
  if (value === 'preview' && !hidePreview) return 'preview';
  if (value === 'plugins' && hasPanels) return 'plugins';
  if (value === 'assistant' && hasAssistant) return 'assistant';
  return hideProblems ? (hasAssistant ? 'assistant' : 'preview') : 'problems';
}

/**
 * The right dock: Preview, Problems, (when given) the AI helper and (when a running plugin has a
 * panel) Plugins, the slot for the plugins' panels (ADR 0137 D2 `views`, B852).
 */
export function RightDock(props: RightDockProps) {
  const {
    preview,
    assistant,
    onTabChange,
    tab: controlled,
    hideProblems,
    hidePreview = false,
    onClose,
    ...problems
  } = props;
  const [ownTab, setOwnTab] = useState<DockTab>('problems');
  const hasAssistant = assistant !== undefined;
  const hasPanels = anyPanels(usePluginStudioData());
  const tab = dockTab(
    controlled ?? ownTab,
    hasAssistant,
    hideProblems === true,
    hasPanels,
    hidePreview,
  );
  // Once shown, the panels stay mounted (hidden) so a panel keeps what was typed into it.
  const panelsShown = useRef(false);
  if (tab === 'plugins') panelsShown.current = true;
  const counts = fixCounts(props.problems, props.exportProblems);
  return (
    <Tabs.Root
      value={tab}
      onValueChange={(value) => {
        const next = dockTab(value, hasAssistant, hideProblems === true, hasPanels, hidePreview);
        setOwnTab(next);
        onTabChange?.(next);
      }}
      className="flex min-h-0 min-w-0 flex-col border-l border-border"
    >
      <Tabs.List aria-label="Dock" className="flex flex-wrap border-b border-border px-2">
        {!hidePreview && (
          <Tabs.Trigger value="preview" className={tabTriggerClass} data-testid="dock-tab-preview">
            <Box size={14} aria-hidden />
            Preview
          </Tabs.Trigger>
        )}
        {hideProblems !== true && (
          <Tabs.Trigger
            value="problems"
            className={tabTriggerClass}
            data-testid="dock-tab-problems"
          >
            <ListChecks size={14} aria-hidden />
            Problems ({counts.toFix})
            {counts.tips > 0 && <span className="text-muted">Tips ({counts.tips})</span>}
          </Tabs.Trigger>
        )}
        {hasAssistant && (
          <Tabs.Trigger
            value="assistant"
            className={tabTriggerClass}
            data-testid="dock-tab-assistant"
          >
            <Sparkles size={14} aria-hidden />
            AI helper
          </Tabs.Trigger>
        )}
        {hasPanels && (
          <Suspense fallback={null}>
            <PluginDock part="tab" />
          </Suspense>
        )}
        {onClose !== undefined && (
          <button
            type="button"
            className={`${iconButtonClass} ml-auto self-center`}
            aria-label="Close the side panel"
            title="Close the side panel"
            data-testid="dock-close"
            onClick={onClose}
          >
            <X size={14} aria-hidden />
          </button>
        )}
      </Tabs.List>
      {!hidePreview && (
        <Tabs.Content value="preview" className="min-h-0 flex-1" data-testid="preview-panel">
          <Scrolling>
            <div className="p-3">
              {preview ?? <p className="text-muted">Open a project to preview its models.</p>}
            </div>
          </Scrolling>
        </Tabs.Content>
      )}
      {hideProblems !== true && (
        <Tabs.Content value="problems" className="min-h-0 flex-1">
          <Scrolling>
            <ProblemsPanel {...problems} />
          </Scrolling>
        </Tabs.Content>
      )}
      {hasAssistant && (
        <Tabs.Content
          value="assistant"
          className="flex min-h-0 flex-1 flex-col overflow-auto data-[state=inactive]:hidden"
        >
          {assistant}
        </Tabs.Content>
      )}
      {hasPanels && (
        <Suspense fallback={null}>
          <PluginDock part="content" keepMounted={panelsShown.current} />
        </Suspense>
      )}
    </Tabs.Root>
  );
}
