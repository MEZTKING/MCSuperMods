/**
 * The timeline's data (ADR 0153 D5; B1278): main's list of points read again whenever history
 * changes (`history:changed`: a save's point adds a row without reopening), the points grouped
 * by day, the named filter, and what changed since the point before, read from the two
 * manifests and kept while the timeline is open.
 *
 * @packageDocumentation
 */

import { diffPoints, type ElementKindRegistry, type HistoryDiff } from '@msm/core';
import { useEffect, useState } from 'react';
import type {
  HistoryDamagedPoint,
  HistoryPlatform,
  HistoryPointView,
} from '../../../../shared/history';
import { dayKey } from './history-words';

/** The timeline as last read. */
export type TimelineState =
  | { readonly status: 'loading' }
  | { readonly status: 'failed'; readonly message: string }
  | {
      readonly status: 'ready';
      readonly enabled: boolean;
      readonly writable: boolean;
      readonly notice: string | null;
      /** Newest first. */
      readonly points: readonly HistoryPointView[];
      readonly damaged: readonly HistoryDamagedPoint[];
    };

/** Reads the list now and again on every change main pushes; `revision` forces a read. */
export function useTimeline(history: HistoryPlatform, revision = 0): TimelineState {
  const [state, setState] = useState<TimelineState>({ status: 'loading' });
  useEffect(() => {
    let live = true;
    let reading = 0;
    const read = (): void => {
      const mine = ++reading;
      void history
        .list()
        .then((answer) => {
          if (!live || mine !== reading) return;
          setState(
            answer.ok
              ? {
                  status: 'ready',
                  enabled: answer.enabled,
                  writable: answer.writable,
                  notice: answer.notice,
                  points: [...answer.points].sort((a, b) => b.sequence - a.sequence),
                  damaged: answer.damaged,
                }
              : { status: 'failed', message: answer.message },
          );
        })
        .catch(() => {
          if (live && mine === reading) {
            setState({ status: 'failed', message: 'History could not be read.' });
          }
        });
    };
    read();
    const stop = history.onChanged(read);
    return () => {
      live = false;
      stop();
    };
  }, [history, revision]);
  return state;
}

/** Whether a point carries a name the user gave it, or is a publish's (both kept, D9). */
export function isNamedPoint(point: Pick<HistoryPointView, 'kind' | 'name'>): boolean {
  return point.name !== undefined || point.kind === 'named' || point.kind === 'published';
}

/** One day of the timeline. */
export interface TimelineDay {
  readonly day: number;
  /** A time in that day, for its heading. */
  readonly date: Date;
  readonly points: readonly HistoryPointView[];
}

/** `points` (newest first) grouped by the local day they were made, newest day first. */
export function groupByDay(points: readonly HistoryPointView[]): TimelineDay[] {
  const days: { day: number; date: Date; points: HistoryPointView[] }[] = [];
  for (const point of points) {
    const date = new Date(point.createdAt);
    const day = dayKey(date);
    const last = days[days.length - 1];
    if (last !== undefined && last.day === day) last.points.push(point);
    else days.push({ day, date, points: [point] });
  }
  return days;
}

/** What changed at a point, or why it could not be read. */
export type PointChange =
  | { readonly ok: true; readonly diff: HistoryDiff; readonly first: boolean }
  | { readonly ok: false; readonly message: string };

/**
 * What changed from the point before `point` (in sequence) to `point`, from the two manifests;
 * the first point is compared with an empty mod.
 */
export async function readChange(
  history: Pick<HistoryPlatform, 'read'>,
  registry: ElementKindRegistry,
  point: Pick<HistoryPointView, 'id'>,
  before: Pick<HistoryPointView, 'id'> | undefined,
): Promise<PointChange> {
  const [to, from] = await Promise.all([
    history.read({ id: point.id, paths: [] }),
    before === undefined ? Promise.resolve(null) : history.read({ id: before.id, paths: [] }),
  ]);
  if (!to.ok) return { ok: false, message: to.message };
  if (from !== null && !from.ok) return { ok: false, message: from.message };
  const older = from?.point ?? {
    files: {},
    project: { ...to.point.project, namespaces: [], plugins: [], settings: {} },
  };
  return { ok: true, diff: diffPoints(older, to.point, registry), first: from === null };
}
