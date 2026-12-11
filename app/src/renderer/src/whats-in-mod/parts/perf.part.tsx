/**
 * **Will it slow the game?** as a part of **What this mod does** (ADR 0154 D1; B1291), beside
 * **What runs when**: the mod's level from reading its functions, how many run 20 times a second,
 * how many findings, and a button to the page. It reads the lane `perf`'s last reading
 * (`liveviews/perf/reading.ts`), which follows each edit; left out of a mod that can hold no
 * function, as What runs when is. The page opens over this one; closing it comes back here.
 *
 * Test ids: `whats-in-mod-perf` (with `data-level`), `whats-in-mod-perf-open`.
 *
 * @packageDocumentation
 */

import { Button } from '../../components/ui/Button';
import { PERF_PAGE, showPerfPage } from '../../liveviews/perf/open';
import { LEVEL_WORDS, RULE_OF_THUMB } from '../../liveviews/perf/perf-words';
import { usePerfReading } from '../../liveviews/perf/reading';
import { modLevelOf } from '../../liveviews/perf/summary';
import type { WhatsInModPart } from '.';
import { mayRunFunctions } from './runs.part';

function Perf() {
  const summary = usePerfReading((state) => state.summary);
  const level = summary === null ? null : modLevelOf(summary);
  const everyTick = summary?.functions.filter((fn) => fn.rate === 'every-tick').length ?? 0;
  const findings = summary?.findings.length ?? 0;
  return (
    <div
      data-testid="whats-in-mod-perf"
      data-level={level ?? ''}
      className="flex flex-wrap items-center gap-2"
    >
      <p className="m-0 min-w-0 flex-1 text-sm">
        {summary === null
          ? 'Not read yet.'
          : `${LEVEL_WORDS[level ?? 'light']}: ${everyTick} function${everyTick === 1 ? ' runs' : 's run'} 20 times a second, and ${findings} thing${findings === 1 ? '' : 's'} could be lighter. ${RULE_OF_THUMB}`}
      </p>
      <Button
        data-testid="whats-in-mod-perf-open"
        // The page covers this one; closing it comes back here (the window draws it first).
        onClick={() => showPerfPage()}
      >
        {PERF_PAGE}
      </Button>
    </div>
  );
}

export const part: WhatsInModPart = {
  id: 'perf',
  order: 35,
  title: PERF_PAGE,
  shows: (_model, host) => mayRunFunctions(host.project),
  Part: Perf,
};
