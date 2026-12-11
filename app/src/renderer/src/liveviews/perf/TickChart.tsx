/**
 * The small chart of **Run it for ten seconds** (ADR 0154 D5; B1291): commands run in each tick
 * of the run, one bar a tick, the ticks that reached Minecraft's limit drawn in the warning
 * colour. Test id `perf-chart` (with `data-ticks` and `data-most`).
 *
 * @packageDocumentation
 */

import type { PerfTickMeter } from '@msm/sim';

const WIDTH = 400;
const HEIGHT = 80;

/** Props of {@link TickChart}. */
export interface TickChartProps {
  readonly ticks: readonly PerfTickMeter[];
}

export function TickChart({ ticks }: TickChartProps) {
  const most = ticks.reduce((top, tick) => Math.max(top, tick.commands), 0);
  const width = ticks.length === 0 ? WIDTH : WIDTH / ticks.length;
  return (
    <figure className="m-0 flex flex-col gap-1">
      <svg
        role="img"
        aria-label={`Commands in each tick: at most ${most.toLocaleString('en-GB')}`}
        data-testid="perf-chart"
        data-ticks={ticks.length}
        data-most={most}
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        preserveAspectRatio="none"
        className="h-20 w-full rounded border border-border bg-panel"
      >
        {ticks.map((tick, index) => {
          const height = most === 0 ? 0 : Math.max(1, (tick.commands / most) * (HEIGHT - 4));
          return (
            <rect
              key={tick.tick}
              x={index * width}
              y={HEIGHT - height}
              width={Math.max(0.5, width - 0.5)}
              height={height}
              className={tick.reachedLimit ? 'fill-warning' : 'fill-accent'}
            />
          );
        })}
      </svg>
      <figcaption className="text-muted text-xs">
        Commands in each tick of the ten seconds; the highest bar is {most.toLocaleString('en-GB')}.
      </figcaption>
    </figure>
  );
}
