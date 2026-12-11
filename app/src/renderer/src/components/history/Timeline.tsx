/**
 * The timeline's rows (ADR 0153 D5; B1278): points newest first under a heading for each day,
 * one row opened at a time. The rows are one stop for Tab; the arrow keys, Home and End move
 * between them, Enter and Space open one.
 *
 * Test ids: `history-timeline`, `history-day` (each day's heading).
 *
 * @packageDocumentation
 */

import type { ElementKindRegistry } from '@msm/core';
import { type KeyboardEvent, useRef, useState } from 'react';
import type { HistoryPointView } from '../../../../shared/history';
import type { HistoryAction, HistoryActionHost } from './actions';
import { groupByDay } from './history-store';
import { dayWords } from './history-words';
import { PointRow } from './PointRow';

/** Props of {@link Timeline}. */
export interface TimelineProps {
  /** The points shown, newest first. */
  readonly points: readonly HistoryPointView[];
  readonly host: HistoryActionHost;
  readonly registry: ElementKindRegistry;
  readonly actions: readonly HistoryAction[];
  /** Today, for the days' headings. */
  readonly now?: Date;
}

/** The point made just before `point` among `all` (newest first), if any. */
function pointBefore(
  all: readonly HistoryPointView[],
  point: HistoryPointView,
): HistoryPointView | undefined {
  let best: HistoryPointView | undefined;
  for (const other of all) {
    if (other.sequence < point.sequence && (best === undefined || other.sequence > best.sequence)) {
      best = other;
    }
  }
  return best;
}

/** The days and their rows. */
export function Timeline(props: TimelineProps) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const [focused, setFocused] = useState(0);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const now = props.now ?? new Date();
  const days = groupByDay(props.points);
  const count = props.points.length;
  const current = Math.min(focused, Math.max(0, count - 1));

  const move = (event: KeyboardEvent<HTMLButtonElement>, index: number): void => {
    const to =
      event.key === 'ArrowDown'
        ? Math.min(count - 1, index + 1)
        : event.key === 'ArrowUp'
          ? Math.max(0, index - 1)
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? count - 1
              : null;
    if (to === null) return;
    event.preventDefault();
    setFocused(to);
    buttons.current[to]?.focus();
  };

  let index = 0;
  return (
    <div className="flex flex-col gap-3" data-testid="history-timeline">
      {days.map((day) => (
        <section
          key={day.day}
          className="flex flex-col gap-1.5"
          aria-label={dayWords(day.date, now)}
        >
          <h3 className="font-semibold text-muted text-sm" data-testid="history-day">
            {dayWords(day.date, now)}
          </h3>
          <ul className="flex flex-col gap-1.5">
            {day.points.map((point) => {
              const mine = index++;
              return (
                <PointRow
                  key={point.id}
                  point={point}
                  before={pointBefore(props.host.points, point)}
                  host={props.host}
                  registry={props.registry}
                  actions={props.actions}
                  expanded={expanded === point.id}
                  onToggle={() => setExpanded(expanded === point.id ? null : point.id)}
                  tabIndex={mine === current ? 0 : -1}
                  buttonRef={(element) => {
                    buttons.current[mine] = element;
                  }}
                  onKeyDown={(event) => move(event, mine)}
                  onFocus={() => setFocused(mine)}
                />
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
