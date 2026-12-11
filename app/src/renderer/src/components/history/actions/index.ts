/**
 * The actions a point offers in the timeline (ADR 0153 D5; B1278), found by `import.meta.glob`,
 * so later briefs add theirs as new `*.action.tsx` files in this folder and edit no shared file:
 * B1279's **Go back to this point** and **Bring back one thing**, B1280's **Compare with now**
 * and **Compare with…**, B1281's Git rows' actions. **Name it** and **Delete this point** are
 * the timeline's own (`PointRow.tsx`).
 *
 * An action module exports `action`: one {@link HistoryAction} or a list. A point's row shows
 * the actions whose `shows` is true, in `order`, as buttons; pressing one opens its `Panel`
 * under the row (a confirmation, a picker, a view), and the panel calls `onDone` to close.
 * The orders in use (a new action takes a free number between them):
 *
 * | order | action |
 * |---|---|
 * | 10 to 19 | (B1280: **Compare with now**, **Compare with…**) |
 * | 20 to 29 | (B1279: **Go back to this point**, **Bring back one thing**) |
 *
 * @packageDocumentation
 */

import type { ComponentType } from 'react';
import type { HistoryPlatform, HistoryPointView } from '../../../../../shared/history';
import type { ProjectSession } from '../../../session/project-session';

/** What the timeline gives every action. */
export interface HistoryActionHost {
  /** The window's session (the open mod, its registry, undo). */
  readonly session: ProjectSession;
  /** Main's history services. */
  readonly history: HistoryPlatform;
  /** Every point the timeline lists, newest first. */
  readonly points: readonly HistoryPointView[];
  /** Closes the timeline (an action that leaves it, such as going back). */
  close(): void;
}

/** What an action's panel is given. */
export interface HistoryActionProps {
  /** The point the action was pressed on. */
  readonly point: HistoryPointView;
  readonly host: HistoryActionHost;
  /** Closes the panel. */
  onDone(): void;
}

/** One action of a point. */
export interface HistoryAction {
  /** Its id: the button's test id is `history-action-<id>`, the panel's `history-panel-<id>`. */
  readonly id: string;
  /** Its place among the row's buttons (the table above). */
  readonly order: number;
  /** The button's words. */
  readonly title: string;
  /** Whether the point offers it. */
  shows(point: HistoryPointView, host: HistoryActionHost): boolean;
  /** What pressing it opens under the row. */
  readonly Panel: ComponentType<HistoryActionProps>;
}

function isAction(entry: unknown): entry is HistoryAction {
  if (typeof entry !== 'object' || entry === null) return false;
  const action = entry as Partial<HistoryAction>;
  return (
    typeof action.id === 'string' &&
    typeof action.order === 'number' &&
    typeof action.title === 'string' &&
    typeof action.shows === 'function' &&
    (typeof action.Panel === 'function' ||
      (typeof action.Panel === 'object' && action.Panel !== null))
  );
}

/**
 * The actions of glob-imported action modules, in `order` (then by module path and entry order).
 *
 * @param modules - `import.meta.glob('./*.action.tsx', { eager: true })`: each exports `action`,
 *   one action or a list.
 * @throws Error If a module exports no action, or two actions share an id.
 */
export function collectActions(modules: Readonly<Record<string, unknown>>): HistoryAction[] {
  const out: HistoryAction[] = [];
  const ids = new Set<string>();
  for (const path of Object.keys(modules).sort()) {
    const exported = (modules[path] as { action?: unknown } | null | undefined)?.action;
    const list = Array.isArray(exported) ? exported : [exported];
    for (const entry of list) {
      if (!isAction(entry)) throw new Error(`${path} must export "action", a point's action.`);
      if (ids.has(entry.id)) throw new Error(`${path}: two actions have the id "${entry.id}".`);
      ids.add(entry.id);
      out.push(entry);
    }
  }
  return out.sort((a, b) => a.order - b.order);
}

/** Every action of this folder. */
export const HISTORY_ACTIONS: readonly HistoryAction[] = collectActions(
  import.meta.glob('./*.action.tsx', { eager: true }),
);
