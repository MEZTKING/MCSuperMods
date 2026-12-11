/**
 * The view kit's host (ADR 0137 D3; B851): draws what a plugin's view describes with the app's
 * own parts, and runs its loop (`events.ts`). Mounted by the places that show views (B852: coded
 * Studios, sections, panels, dialogs; B853: live views), always lazily (`lazy.tsx`).
 *
 * - The plugin's tree is drawn node by node (`nodes/`); field values are held here and painted
 *   at once, the plugin told after.
 * - A tree past the kit's limits is not drawn: a plain line says why (`limits.ts`).
 * - "This is slow" when three updates in a row took more than 100 ms to paint.
 * - A plugin that stops answers shows "This plugin stopped" with **Turn it back on**.
 * - A node that fails to draw shows the refusal line instead of taking the screen down.
 *
 * @packageDocumentation
 */

import type { CallContextData, Element, Json, ViewNode, ViewPlace } from '@msm/plugin-api';
import {
  Component,
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import type { PluginChangeRequest } from '../../changeset/plugin-changeset';
import { Button } from '../../components/ui/Button';
import { MoreOptions } from '../../components/ui/MoreOptions';
import { CommonSectionsContext } from '../../studios/plain';
import { type PlainThings, PlainThingsContext } from '../../studios/plain-things';
import type { ViewChannel } from './channel';
import { ViewLoop, type ViewSnapshot } from './events';
import { refusedLine } from './limits';
import type { KitHost } from './nodes/kit';
import { NodeView, nodeList } from './nodes/Node';

/** Props of {@link ViewHost}. */
export interface ViewHostProps {
  /** The plugin's id. */
  pluginId: string;
  /** The plugin's name, shown in the host's lines (ADR 0137 D14). */
  pluginName: string;
  /** The view: its contribution's id, place, title and starting state. */
  view: { id: string; place: ViewPlace; title: string; initialState?: Json | undefined };
  /** How the view reaches the plugin (`registryViewChannel`); a new channel starts a new copy. */
  channel: ViewChannel;
  /** The element the view is about (a Studio's, a section's, a live view's); a change renders. */
  element?: Element | undefined;
  /**
   * Anything else whose change renders the view again (B852: the mod, for a panel or dialog of a
   * plugin that may read it).
   */
  refresh?: unknown;
  /** The request context (target facts, settings, language, selection), read at each request. */
  context(): CallContextData;
  /** Whether the plugin may read the whole project (`project:read`), for `LiveView`. */
  mayReadProject?: boolean | undefined;
  /** The project and its registries for the pickers; the surrounding Studio's when absent. */
  things?: PlainThings | null | undefined;
  /** Draws the host's live view of an element (B852 and B853 give the preview panel's). */
  renderLiveView?: ((elementId: string, height: number | undefined) => ReactNode) | undefined;
  /** Reads a PNG of the plugin's package (`Picture` with `file`); none when absent. */
  readPluginFile?: ((path: string) => Promise<Uint8Array | null>) | undefined;
  /** Applies a changeset an event gave back (already gated by the host), by ADR 0137 D5. */
  onChangeset?: ((request: PluginChangeRequest) => void) | undefined;
  /** An event closed the dialog (place `dialog`). */
  onClose?: (() => void) | undefined;
  /** Opens an `https:` page in the system browser (default: `window.open`, which main sends out). */
  openLink?: ((url: string) => void) | undefined;
}

const LOADING: ViewSnapshot = Object.freeze({
  status: { kind: 'loading' } as const,
  tree: null,
  slow: false,
  notice: null,
  revision: 0,
});

/** Shows the refusal line instead of a tree that failed to draw; tries again on a new tree. */
class DrawBoundary extends Component<
  { tree: ViewNode; pluginName: string; children: ReactNode },
  { failed: boolean; tree: ViewNode | null }
> {
  override state = { failed: false, tree: null as ViewNode | null };

  static getDerivedStateFromProps(
    props: { tree: ViewNode },
    state: { failed: boolean; tree: ViewNode | null },
  ) {
    return props.tree === state.tree ? null : { failed: false, tree: props.tree };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override render(): ReactNode {
    if (this.state.failed) {
      return (
        <p className="text-error text-sm" data-testid="plugin-view-refused">
          {refusedLine(this.props.pluginName, 'A part of it could not be drawn.')}
        </p>
      );
    }
    return this.props.children;
  }
}

/** Draws a plugin's view and runs its loop. */
export default function ViewHost(props: ViewHostProps) {
  const latest = useRef(props);
  latest.current = props;
  const { channel, pluginId, pluginName } = props;
  const { id: viewId, place, title } = props.view;
  const [loop, setLoop] = useState<ViewLoop | null>(null);
  useEffect(() => {
    const created = new ViewLoop({
      channel,
      place,
      initialState: latest.current.view.initialState,
      element: () => latest.current.element,
      context: () => latest.current.context(),
      onChangeset: (changeset) =>
        latest.current.onChangeset?.({
          pluginId,
          pluginName: latest.current.pluginName,
          changeset,
          openElementId: latest.current.element?.id,
          openElementKind: latest.current.element?.kind,
        }),
      onClose: () => latest.current.onClose?.(),
    });
    setLoop(created);
    created.start();
    return () => created.dispose();
    // A new view, place or channel is a new copy of the view.
  }, [channel, place, pluginId, viewId]);

  const subscribe = useCallback(
    (listener: () => void) => loop?.subscribe(listener) ?? (() => undefined),
    [loop],
  );
  const snapshot = useSyncExternalStore(subscribe, () => loop?.snapshot ?? LOADING);

  // The element changed: render again (not on the first, which `start` renders).
  const shownElement = useRef(props.element);
  useEffect(() => {
    if (shownElement.current === props.element) return;
    shownElement.current = props.element;
    loop?.rerender();
  }, [loop, props.element]);

  // Something else the view follows changed (B852): render again (not on the first).
  const shownRefresh = useRef(props.refresh);
  useEffect(() => {
    if (Object.is(shownRefresh.current, props.refresh)) return;
    shownRefresh.current = props.refresh;
    loop?.rerender();
  }, [loop, props.refresh]);

  // "This is slow": the paint of each new tree is measured after the frame that shows it.
  useLayoutEffect(() => {
    if (loop === null || snapshot.revision === 0) return undefined;
    const revision = snapshot.revision;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const frame = requestAnimationFrame(() => {
      timer = setTimeout(() => loop.painted(revision), 0);
    });
    return () => {
      cancelAnimationFrame(frame);
      if (timer !== undefined) clearTimeout(timer);
    };
  }, [loop, snapshot.revision]);

  const kit = useMemo<KitHost | null>(() => {
    if (loop === null) return null;
    const host: KitHost = {
      pluginId,
      get pluginName() {
        return latest.current.pluginName;
      },
      value: (nodeId, treeValue) => loop.value(nodeId, treeValue),
      change: (nodeId, value) => loop.change(nodeId, value),
      click: (nodeId) => loop.click(nodeId),
      focus: (nodeId) => loop.focus(nodeId),
      handCanvas: (nodeId, canvas) => loop.handCanvas(nodeId, canvas),
      nodes: (list, path) => nodeList(list, path, host),
      mayShow: (elementId) =>
        elementId === latest.current.element?.id || latest.current.mayReadProject === true,
      liveView: (elementId, height) =>
        latest.current.renderLiveView?.(elementId, height) ?? (
          <p className="text-muted text-sm">No live preview here.</p>
        ),
      readFile: (path) => latest.current.readPluginFile?.(path) ?? Promise.resolve(null),
      openLink: (url) => {
        const open = latest.current.openLink;
        if (open !== undefined) open(url);
        else window.open(url, '_blank', 'noopener,noreferrer');
      },
      things: () => latest.current.things ?? null,
    };
    return host;
  }, [loop, pluginId]);

  const { status, tree } = snapshot;
  let body: ReactNode;
  if (status.kind === 'stopped') {
    body = (
      <div
        role="status"
        className="flex flex-col items-start gap-2 rounded border border-border bg-panel p-2 text-sm"
        data-testid="plugin-view-stopped"
      >
        <p>This plugin stopped. {pluginName} is off until it is turned back on.</p>
        <Button data-testid="plugin-view-turn-on" onClick={() => void loop?.turnBackOn()}>
          Turn it back on
        </Button>
      </div>
    );
  } else if (status.kind === 'refused') {
    body = (
      <div role="status" className="flex flex-col gap-1 text-sm" data-testid="plugin-view-refused">
        <p className="text-error">{refusedLine(pluginName, status.reason)}</p>
        {status.code !== '' && (
          <MoreOptions storageKey="plugin-view-refused">
            <p className="font-mono text-xs">{status.code}</p>
          </MoreOptions>
        )}
      </div>
    );
  } else if (tree === null || kit === null) {
    body = (
      <p className="text-muted text-sm" data-testid="plugin-view-loading">
        Loading {title}…
      </p>
    );
  } else {
    const drawn = (
      <CommonSectionsContext.Provider value={null}>
        <DrawBoundary tree={tree} pluginName={pluginName}>
          <NodeView node={tree} kit={kit} path="" />
        </DrawBoundary>
      </CommonSectionsContext.Provider>
    );
    body =
      props.things === undefined ? (
        drawn
      ) : (
        <PlainThingsContext.Provider value={props.things}>{drawn}</PlainThingsContext.Provider>
      );
  }
  return (
    <section
      aria-label={title}
      className="flex min-w-0 flex-col gap-2"
      data-testid="plugin-view"
      data-plugin={pluginId}
      data-view={viewId}
    >
      {snapshot.slow && status.kind === 'shown' && (
        <p role="status" className="text-warning text-xs" data-testid="plugin-view-slow">
          This is slow: {pluginName} takes a while to answer. What you type is kept.
        </p>
      )}
      {snapshot.notice !== null && status.kind === 'shown' && (
        <p role="status" className="text-error text-xs" data-testid="plugin-view-notice">
          {pluginName} could not do that. {snapshot.notice}
        </p>
      )}
      {body}
    </section>
  );
}
