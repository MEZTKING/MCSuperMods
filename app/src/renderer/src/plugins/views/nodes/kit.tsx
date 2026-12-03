/**
 * What every node of the view kit shares (ADR 0137 D3; B851): the host it draws for
 * ({@link KitHost}: held values, events, children, the host's own views), the tone classes from
 * the theme's tokens, and the labelled field frame. Nothing from a tree reaches the DOM but text
 * and checked values: no node spreads its props, no HTML is set.
 *
 * @packageDocumentation
 */

import type { Json, ViewNode } from '@msm/plugin-api';
import { type ReactNode, useId, useReducer } from 'react';
import type { PlainThings } from '../../../studios/plain-things';

/** The host a node draws for: one per open view, the same object for the view's life. */
export interface KitHost {
  readonly pluginId: string;
  /** The plugin's name, in the host's own lines. */
  readonly pluginName: string;
  /** The value to paint for a field (held by the host while the user is in it). */
  value(nodeId: string, treeValue: Json): Json;
  /** The user changed a field, chose a row or a tab: held at once, sent to the plugin after. */
  change(nodeId: string, value: Json): void;
  /** The user pressed a button. */
  click(nodeId: string): void;
  /** The user is in a field (`null`: left it). */
  focus(nodeId: string | null): void;
  /** Hands a `Canvas` node's `OffscreenCanvas` to the plugin. */
  handCanvas(nodeId: string, canvas: unknown): void;
  /** Draws child nodes at `path`. */
  nodes(list: unknown, path: string): ReactNode;
  /** Whether the plugin may show this element (the open one, or any with `project:read`). */
  mayShow(elementId: string): boolean;
  /** The host's live view of an element. */
  liveView(elementId: string, height: number | undefined): ReactNode;
  /** A PNG of the plugin's package, or `null`. */
  readFile(path: string): Promise<Uint8Array | null>;
  /** Opens an `https:` page in the system browser (after the user confirmed). */
  openLink(url: string): void;
  /** The project's things, for the pickers; `null` outside a mod. */
  readonly things: () => PlainThings | null;
}

/** What a node's component receives. */
export interface NodeProps<N extends ViewNode = ViewNode> {
  readonly node: N;
  readonly kit: KitHost;
  /** Where the node is in the tree (`0.2.1`), for nodes without an id. */
  readonly path: string;
}

/** Tone classes, from the theme's tokens only. */
export const TONE: Readonly<Record<string, string>> = Object.freeze({
  accent: 'text-accent',
  muted: 'text-muted',
  error: 'text-error',
  warning: 'text-warning',
});

/** The tone class of a node's `tone`, `''` for normal or anything else. */
export function toneClass(tone: unknown): string {
  return typeof tone === 'string' && Object.hasOwn(TONE, tone) ? (TONE[tone] ?? '') : '';
}

/** A string from a tree, `''` for anything else. */
export function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

/** A finite number from a tree, or `undefined`. */
export function finite(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

/** A node's test id: `view-<id>`, or `view-at-<path>` without an id. */
export function testIdOf(node: { id?: unknown }, path: string): string {
  return typeof node.id === 'string' ? `view-${node.id}` : `view-at-${path}`;
}

/** A field's held value, and a setter that paints it at once and tells the plugin. */
export function useHeld(
  kit: KitHost,
  node: { id: string; value?: unknown },
): [Json, (next: Json) => void] {
  const [, repaint] = useReducer((count: number) => count + 1, 0);
  const value = kit.value(node.id, (node.value ?? null) as Json);
  return [
    value,
    (next) => {
      kit.change(node.id, next);
      repaint();
    },
  ];
}

/** The focus handlers that keep a tree from overwriting a field the user is in. */
export function focusProps(kit: KitHost, nodeId: string) {
  return { onFocus: () => kit.focus(nodeId), onBlur: () => kit.focus(null) };
}

/** A label above its control and help under it, tied by ids. */
export function Field(props: {
  label: unknown;
  help: unknown;
  children: (ids: { id: string; describedBy: string | undefined }) => ReactNode;
}) {
  const id = useId();
  const help = text(props.help);
  const describedBy = help === '' ? undefined : `${id}-help`;
  return (
    <div className="flex min-w-0 flex-col gap-0.5 text-xs">
      <label htmlFor={id} className="text-muted">
        {text(props.label)}
      </label>
      {props.children({ id, describedBy })}
      {describedBy !== undefined && (
        <p id={describedBy} className="text-muted text-xs">
          {help}
        </p>
      )}
    </div>
  );
}
