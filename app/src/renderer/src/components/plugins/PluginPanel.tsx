/**
 * The right dock's Plugins tab (ADR 0137 D2 `views` with place `panel`; B852): the running
 * plugins' panels, one at a time, chosen in a list when there are several or opened by the
 * plugin's own command. Each is drawn by the view kit under "From <plugin>". A panel follows its
 * plugin through a stop and a reload (its channel is kept for the run): it says "This plugin
 * stopped" with **Turn it back on** meanwhile, and draws afresh once the plugin runs again.
 * Loaded lazily with the Plugins tab (`PluginDock.tsx`).
 *
 * Live view: a panel is the plugin's own screen; an element's live view inside it is the kit's
 * `LiveView` node (B853 gives the preview panel's).
 *
 * @packageDocumentation
 */

import { useId } from 'react';
import { setPluginViewsState } from '../../studios/plugin/plugin-views';
import { usePluginStudioData } from '../../studios/plugin/use-plugin-studio-data';
import { usePluginViews } from '../../studios/plugin/use-plugin-views';
import { PluginViewMount } from '../../studios/plugin/view-mount';

/** A choice box (as the app's other forms draw one). */
const fieldClass = 'rounded border border-border bg-bg px-2 py-1';

const keyOf = (pluginId: string, viewId: string): string => `${pluginId}\u0000${viewId}`;

/** The Plugins tab's content. */
export default function PluginPanel() {
  const panels = (usePluginStudioData().views ?? []).filter((view) => view.place === 'panel');
  const { panel } = usePluginViews();
  const choiceId = useId();
  const chosen =
    (panel === null
      ? undefined
      : panels.find((item) => item.pluginId === panel.pluginId && item.id === panel.viewId)) ??
    panels[0];
  if (chosen === undefined) {
    return (
      <p className="text-muted text-sm" data-testid="plugin-panel-none">
        No plugin has a panel to show.
      </p>
    );
  }
  const chosenKey = keyOf(chosen.pluginId, chosen.id);
  return (
    <div className="flex min-w-0 flex-col gap-2" data-testid="plugin-panel">
      {panels.length > 1 && (
        <div className="flex flex-col gap-1">
          <label htmlFor={choiceId} className="text-sm">
            Panel
          </label>
          <select
            id={choiceId}
            className={fieldClass}
            data-testid="plugin-panel-choice"
            value={chosenKey}
            onChange={(event) => {
              const next = panels.find(
                (item) => keyOf(item.pluginId, item.id) === event.target.value,
              );
              if (next !== undefined)
                setPluginViewsState({ panel: { pluginId: next.pluginId, viewId: next.id } });
            }}
          >
            {panels.map((item) => (
              <option key={keyOf(item.pluginId, item.id)} value={keyOf(item.pluginId, item.id)}>
                {item.title} ({item.pluginName})
              </option>
            ))}
          </select>
        </div>
      )}
      <p className="text-muted text-xs" data-testid="plugin-panel-from">
        From {chosen.pluginName}
      </p>
      <PluginViewMount key={chosenKey} view={chosen} />
    </div>
  );
}
