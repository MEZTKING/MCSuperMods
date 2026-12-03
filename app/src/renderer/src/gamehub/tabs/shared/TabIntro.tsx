/**
 * The top of every hub tab (B730; ADR 0130 D2): the tab's why in one line, **New here?** once
 * per tab until dismissed with **Got it** (remembered on this computer), and for a tab not built
 * in this batch what is coming, in one sentence.
 *
 * @packageDocumentation
 */

import { X } from 'lucide-react';
import { useState } from 'react';
import { HUB_COMING, type HubTabId, hubTab } from '../../hub-model';

/** The local storage key of the tabs whose New here? was dismissed. */
export const HUB_NEW_HERE_KEY = 'msm.game-hub-new-here.v1';

function dismissedTabs(): Set<string> {
  try {
    const text = globalThis.localStorage?.getItem(HUB_NEW_HERE_KEY);
    const parsed = text === null || text === undefined ? [] : (JSON.parse(text) as unknown);
    return new Set(
      Array.isArray(parsed) ? parsed.filter((entry) => typeof entry === 'string') : [],
    );
  } catch {
    return new Set();
  }
}

/** The tab's **New here?** tip. */
export function HubNewHere({ tab }: { tab: HubTabId }) {
  const [dismissed, setDismissed] = useState(() => dismissedTabs().has(tab));
  if (dismissed) return null;
  const dismiss = (): void => {
    setDismissed(true);
    try {
      const tabs = dismissedTabs();
      tabs.add(tab);
      globalThis.localStorage?.setItem(HUB_NEW_HERE_KEY, JSON.stringify([...tabs].sort()));
    } catch {
      // Storage is unavailable: the tip comes back next time.
    }
  };
  return (
    <aside
      aria-label="New here?"
      data-testid={`game-hub-new-here-${tab}`}
      className="flex items-start gap-2 rounded border border-accent/40 bg-accent/10 px-2 py-1.5 text-sm"
    >
      <b className="shrink-0">New here?</b>
      <span className="flex-1">{hubTab(tab).newHere}</span>
      <button
        type="button"
        className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 text-xs text-muted hover:bg-bg hover:text-text"
        data-testid={`game-hub-new-here-${tab}-dismiss`}
        onClick={dismiss}
      >
        <X size={12} aria-hidden />
        Got it
      </button>
    </aside>
  );
}

/** The tab's why, New here? and, for a tab still to come, what is coming. */
export function TabIntro({ tab }: { tab: HubTabId }) {
  const coming = HUB_COMING[tab];
  return (
    <div className="flex flex-col gap-2">
      <p className="text-muted text-sm" data-testid={`game-hub-why-${tab}`}>
        {hubTab(tab).why}
      </p>
      <HubNewHere tab={tab} />
      {coming !== undefined && (
        <p
          className="rounded border border-border bg-panel px-2 py-1.5 text-sm"
          data-testid={`game-hub-tab-${tab}-coming`}
        >
          {coming}
        </p>
      )}
    </div>
  );
}
