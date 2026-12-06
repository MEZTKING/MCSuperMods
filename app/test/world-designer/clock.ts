/** A clock for the World designer's throttle that the test moves by hand (B926). */

import type { DesignerClock } from '../../src/renderer/src/studios/world-designer/map-requests';

/** A clock the test moves by hand. */
export function manualClock(): DesignerClock & { advance(ms: number): void; time: number } {
  const timers: { at: number; run: () => void; id: number }[] = [];
  let next = 0;
  const clock = {
    time: 0,
    now: () => clock.time,
    setTimeout(run: () => void, ms: number) {
      next += 1;
      timers.push({ at: clock.time + ms, run, id: next });
      return next;
    },
    clearTimeout(handle: unknown) {
      const index = timers.findIndex((timer) => timer.id === handle);
      if (index >= 0) timers.splice(index, 1);
    },
    advance(ms: number) {
      const until = clock.time + ms;
      for (;;) {
        timers.sort((a, b) => a.at - b.at);
        const due = timers[0];
        if (due === undefined || due.at > until) break;
        timers.shift();
        clock.time = due.at;
        due.run();
      }
      clock.time = until;
    },
  };
  return clock;
}
