/**
 * A plugin kind shown by one of its plugin's views (ADR 0137 D12 `view`, place `liveView`;
 * B853): the view kit's host (`plugins/views/lazy`, a lazy chunk) with the element as it is now.
 * The kit's loop follows edits by itself (one request out, the last tree kept, "This is slow"
 * after three slow updates, "This plugin stopped" with **Turn it back on**). A `LiveView` node in
 * it shows the host's own view of the element, or of a kind with a built-in view.
 *
 * @packageDocumentation
 */

import type { CallContextData, Json } from '@msm/plugin-api';
import { Suspense, useMemo, useRef } from 'react';
import { LazyViewHost } from '../../plugins/views/lazy';
import { LiveViewFrame } from '../frame/LiveViewFrame';
import { usePluginLiveViews } from '../plugin-views';
import { type LiveViewProps, liveViewComponent } from '../registry';

/** The context when no mod is open (a view in a bundle's preview without a project). */
const NO_CONTEXT = { settings: {}, language: 'en-GB' } as unknown as CallContextData;

/** The view; see the module comment. */
export default function ViewLiveView(props: LiveViewProps) {
  const { element, project } = props;
  const { entries, host } = usePluginLiveViews();
  const entry = entries.get(element.kind);
  const pluginId = entry?.pluginId ?? '';
  const viewId = entry?.view?.id ?? '';
  const channel = useMemo(
    () => (host === null || viewId === '' ? null : host.viewChannel(pluginId, viewId)),
    [host, pluginId, viewId],
  );
  const latest = useRef(props);
  latest.current = props;
  if (entry === undefined || entry.view === undefined || channel === null || host === null) {
    return (
      <p role="status" data-testid="live-view-none" className="text-sm text-muted">
        This kind has no live view yet.
      </p>
    );
  }
  const view = entry.view;
  return (
    <LiveViewFrame
      title={view.title}
      fidelity="about_right"
      notes={[`${entry.pluginName} draws this view; MSM shows it with its own parts.`]}
    >
      <div data-testid="live-plugin-view" data-kind={entry.kind}>
        <LazyViewHost
          pluginId={entry.pluginId}
          pluginName={entry.pluginName}
          view={{
            id: view.id,
            place: 'liveView',
            title: view.title,
            initialState: view.initialState as Json | undefined,
          }}
          channel={channel}
          element={element}
          context={() => host.context() ?? NO_CONTEXT}
          mayReadProject={host.mayReadProject?.(entry.pluginId) ?? false}
          renderLiveView={(elementId) => {
            // The host's own view of the element, or of another one of the project with a
            // built-in view (a plugin view inside a plugin view is not drawn).
            const shown =
              elementId === element.id
                ? element
                : project.namespaces
                    .flatMap((namespace) => namespace.elements)
                    .find((candidate) => candidate.id === elementId);
            if (shown === undefined) return null;
            const View = shown === element ? null : liveViewComponent(shown.kind);
            if (View === null || entries.has(shown.kind)) {
              return (
                <p className="text-sm text-muted">This thing has no view of MSM’s own here.</p>
              );
            }
            return (
              <Suspense fallback={<p className="text-sm text-muted">Loading view…</p>}>
                <View {...latest.current} element={shown} />
              </Suspense>
            );
          }}
        />
      </div>
    </LiveViewFrame>
  );
}
