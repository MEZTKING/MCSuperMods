/**
 * The Story Studio's chart (B742): each step a box in its row (the order a player can finish
 * them), moved right by the steps before it, with its title and its sentence; an arrow from the
 * step it comes after; a hidden step's box dashed; the step the play-through is at lit, the steps
 * done marked and a step the play-through could not finish marked. A step in a ring of steps is
 * said under the chart.
 *
 * @packageDocumentation
 */

import type { ChartStep } from './story-words';

/** The chart's measures, in pixels. */
const ROW = 58;
const INDENT = 28;
const BOX_WIDTH = 250;
const BOX_HEIGHT = 46;

/** How a step stands in the play-through. */
export type StepMark = 'lit' | 'done' | 'stuck' | 'waiting';

/** Props of {@link StoryChart}. */
export interface StoryChartProps {
  readonly steps: readonly ChartStep[];
  /** Each step's mark, by id (absent: not reached). */
  readonly marks: ReadonlyMap<string, StepMark>;
  /** Picks a step to light (the play-through's picture of it). */
  onPick?(stepId: string): void;
}

const MARK_WORDS: Readonly<Record<StepMark, string>> = Object.freeze({
  lit: 'Playing now',
  done: 'Done',
  stuck: 'Not finished here',
  waiting: 'Not reached',
});

const MARK_CLASS: Readonly<Record<StepMark, string>> = Object.freeze({
  lit: 'border-accent bg-accent/15',
  done: 'border-border bg-bg',
  stuck: 'border-warning bg-bg',
  waiting: 'border-border bg-bg opacity-70',
});

/** The chart; see the module comment. */
export function StoryChart(props: StoryChartProps) {
  const { steps } = props;
  const byId = new Map(steps.map((step) => [step.id, step]));
  const columns = Math.max(0, ...steps.map((step) => step.column));
  const width = columns * INDENT + BOX_WIDTH + 2;
  const height = Math.max(1, steps.length) * ROW;
  const cycles = steps.filter((step) => step.inCycle);
  return (
    <div className="flex flex-col gap-1" data-testid="story-chart-view">
      {/* Its own width stays inside the scroller (B749): without `contain`, a wide chart widened
          the Studio, and the frame's notes ran out past its edge. */}
      <div className="min-w-0 max-w-full overflow-x-auto [contain:inline-size]">
        <div className="relative" style={{ width, height }}>
          <svg
            className="pointer-events-none absolute inset-0 text-muted"
            width={width}
            height={height}
            aria-hidden
          >
            <defs>
              <marker
                id="story-arrow"
                viewBox="0 0 8 8"
                refX="7"
                refY="4"
                markerWidth="6"
                markerHeight="6"
                orient="auto"
              >
                <path d="M0,0 L8,4 L0,8 z" fill="currentColor" />
              </marker>
            </defs>
            {steps.map((step) => {
              const parent = step.after === undefined ? undefined : byId.get(step.after);
              if (parent === undefined || step.inCycle) return null;
              const fromX = parent.column * INDENT + 12;
              const fromY = parent.row * ROW + BOX_HEIGHT;
              const toX = step.column * INDENT;
              const toY = step.row * ROW + BOX_HEIGHT / 2;
              return (
                <path
                  key={`arrow-${step.id}`}
                  data-testid="story-chart-arrow"
                  data-from={parent.id}
                  data-to={step.id}
                  d={`M${fromX},${fromY} V${toY} H${toX - 1}`}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  markerEnd="url(#story-arrow)"
                />
              );
            })}
          </svg>
          {steps.map((step) => {
            const mark = props.marks.get(step.id) ?? 'waiting';
            return (
              <button
                key={step.id === '' ? `step-${step.index}` : step.id}
                type="button"
                data-testid="story-chart-step"
                data-step={step.id}
                data-mark={mark}
                data-hidden={step.hidden ? 'true' : 'false'}
                aria-current={mark === 'lit' ? 'step' : undefined}
                title={MARK_WORDS[mark]}
                className={`absolute flex cursor-pointer flex-col items-start overflow-hidden rounded border px-2 py-1 text-left text-xs ${MARK_CLASS[mark]} ${step.hidden ? 'border-dashed' : 'border-solid'}`}
                style={{
                  left: step.column * INDENT + 14,
                  top: step.row * ROW,
                  width: BOX_WIDTH - 14,
                  height: BOX_HEIGHT,
                }}
                onClick={() => props.onPick?.(step.id)}
              >
                <span className="w-full truncate font-medium">
                  {step.title}
                  {step.hidden ? ' (hidden until done)' : ''}
                </span>
                <span className="w-full truncate text-muted">{step.sentence}</span>
              </button>
            );
          })}
        </div>
      </div>
      {cycles.length > 0 && (
        <p className="text-warning text-xs" data-testid="story-chart-cycle">
          {cycles.map((step) => `“${step.title}”`).join(', ')}{' '}
          {cycles.length === 1 ? 'comes' : 'come'} after a step that comes after{' '}
          {cycles.length === 1 ? 'it' : 'them'}, so no player can finish{' '}
          {cycles.length === 1 ? 'it' : 'them'}.
        </p>
      )}
    </div>
  );
}
