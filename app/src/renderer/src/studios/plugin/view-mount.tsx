/**
 * One plugin view mounted in a place of the app (B852): a coded Studio, a coded section, a
 * right-dock panel or a dialog, drawn by the view kit (`plugins/views/lazy`, ADR 0137 D3) over
 * the view's channel from `plugin-views.ts`. Used only from lazy chunks.
 *
 * - The view gets the element it is open on (a Studio's or a section's) and renders again when it
 *   changes; a panel or a dialog of a plugin that may read the whole mod renders again when the
 *   mod changes.
 * - What an event gives back was gated by the host (B847's rules, B851). An edit of the open
 *   element alone is an **ordinary edit**: it goes through the Studio's own edit, so it is
 *   coalesced and undone like typing in a built-in Studio. Anything else goes to the app's
 *   changes by ADR 0137 D5 (the review sheet, or the Undo toast).
 *
 * @packageDocumentation
 */

import type { Element, Json } from '@msm/core';
import type { CallContextData, Changeset } from '@msm/plugin-api';
import { useCallback, useRef, useSyncExternalStore } from 'react';
import type { PluginChangeRequest } from '../../changeset/plugin-changeset';
import { LazyViewHost } from '../../plugins/views/lazy';
import type { PluginViewEntry } from './plugin-studio-host';
import { usePluginViews } from './use-plugin-views';
import { pluginViewApp } from './view-app';

/** One ordinary edit: a value of the open element's data or of the plugin's own bag. */
export interface OrdinaryEdit {
  where: 'data' | 'meta';
  /** RFC 6901 pointer into the data or the bag (`''`: the whole). */
  pointer: string;
  /** The new value; `undefined` removes it. */
  value: Json | undefined;
}

/** A path of a change as an RFC 6901 pointer, or `null` when a part is not a key or an index. */
export function pointerOf(path: unknown): string | null {
  if (!Array.isArray(path)) return null;
  let pointer = '';
  for (const part of path) {
    if (typeof part === 'number') {
      if (!Number.isInteger(part) || part < 0) return null;
      pointer += `/${part}`;
    } else if (typeof part === 'string') {
      pointer += `/${part.replaceAll('~', '~0').replaceAll('/', '~1')}`;
    } else {
      return null;
    }
  }
  return pointer;
}

/**
 * The changes of `changeset` as ordinary edits of the open element, or `null` when it is
 * anything else: another element, a new or removed thing, a file, or a path that is not one.
 */
export function ordinaryEdits(
  changeset: Changeset,
  openElementId: string | undefined,
  openElementKind?: string,
): OrdinaryEdit[] | null {
  if (openElementId === undefined || changeset.changes.length === 0) return null;
  const edits: OrdinaryEdit[] = [];
  for (const change of changeset.changes) {
    if ((change.op !== 'set' && change.op !== 'unset') || change.elementId !== openElementId) {
      return null;
    }
    // A change naming another kind is to the other thing with this id (ADR 0156 D6).
    if (
      openElementKind !== undefined &&
      change.elementKind !== undefined &&
      change.elementKind !== openElementKind
    ) {
      return null;
    }
    const pointer = pointerOf(change.path);
    if (pointer === null || (change.op === 'unset' && pointer === '')) return null;
    const where = change.where === 'meta' ? 'meta' : 'data';
    edits.push({
      where,
      pointer,
      value: change.op === 'set' ? (change.value as Json) : undefined,
    });
  }
  return edits;
}

/** How a Studio or section edits its element. */
export interface ViewMountEdit {
  /** The element's data (the Studio's `onChange`). */
  data(pointer: string, value: Json | undefined, options: { coalesce: string }): void;
  /** The plugin's own bag; absent where the host cannot write it. */
  meta?:
    | ((pointer: string, value: Json | undefined, options: { coalesce: string }) => void)
    | undefined;
}

/** Props of {@link PluginViewMount}. */
export interface PluginViewMountProps {
  view: PluginViewEntry;
  /** The element the view is open on (a Studio's or a section's). */
  element?: Element | undefined;
  /** Ordinary edits of {@link element}; without it every change goes to the app's changes. */
  edit?: ViewMountEdit | undefined;
  /** The view asked to close (a dialog). */
  onClose?: (() => void) | undefined;
}

const NO_SUBSCRIBE = () => () => undefined;
const NOTHING = () => null;

/** Draws one plugin view in its place. */
export function PluginViewMount(props: PluginViewMountProps) {
  const { services } = usePluginViews();
  const latest = useRef(props);
  latest.current = props;
  const { view } = props;
  const lastContext = useRef<CallContextData | null>(null);
  const context = useCallback((): CallContextData => {
    const now = services?.context(latest.current.element?.id, latest.current.element?.kind) ?? null;
    if (now !== null) lastContext.current = now;
    return (lastContext.current ?? now) as CallContextData;
  }, [services]);
  const mayRead = services?.mayReadProject(view.pluginId) === true;
  // A panel or a dialog of a plugin that may read the mod follows the mod.
  const follows = mayRead && props.element === undefined;
  const revision = useSyncExternalStore(
    follows && services !== null ? services.subscribe : NO_SUBSCRIBE,
    follows && services !== null ? services.projectRevision : NOTHING,
  );
  const onChangeset = useCallback((request: PluginChangeRequest) => {
    const { edit, element } = latest.current;
    const edits =
      edit === undefined ? null : ordinaryEdits(request.changeset, element?.id, element?.kind);
    const writable =
      edits !== null &&
      edit !== undefined &&
      edits.every((item) => item.where === 'data' || edit.meta !== undefined);
    if (edits === null || edit === undefined || !writable) {
      pluginViewApp?.applyChange(request);
      return;
    }
    const coalesce = `plugin-view:${request.pluginId}:${latest.current.view.id}:${request.changeset.title}`;
    try {
      for (const item of edits) {
        if (item.where === 'data') edit.data(item.pointer, item.value, { coalesce });
        else edit.meta?.(item.pointer, item.value, { coalesce });
      }
    } catch (error) {
      pluginViewApp?.say({
        kind: 'error',
        text: `${request.pluginName} could not change ${element?.id ?? 'this'}. ${error instanceof Error ? error.message : String(error)}`,
      });
    }
  }, []);
  if (services === null) {
    return (
      <p className="text-muted text-sm" data-testid="plugin-view-loading">
        Loading {view.title}…
      </p>
    );
  }
  if (lastContext.current === null && services.context(props.element?.id) === null) {
    return (
      <p className="text-muted text-sm" data-testid="plugin-view-no-mod">
        Open a mod to see {view.title}.
      </p>
    );
  }
  return (
    <LazyViewHost
      pluginId={view.pluginId}
      pluginName={view.pluginName}
      view={{
        id: view.id,
        place: view.place,
        title: view.title,
        initialState: view.initialState,
      }}
      channel={services.channel(view.pluginId, view.id)}
      element={props.element}
      context={context}
      mayReadProject={mayRead}
      refresh={revision}
      onChangeset={onChangeset}
      onClose={props.onClose}
    />
  );
}
