/**
 * A clock moved by hand for the project plan's throttle and store (B1432): timers fire as it
 * passes them, and promises settle between steps.
 */
import type { ThrottleClock } from '../../../src/renderer/src/bedrock-project/throttle';

/** A clock moved by hand; timers fire as it passes them. */
export function fakeClock(): ThrottleClock & { advance(ms: number): Promise<void> } {
  let time = 0;
  let next = 1;
  const timers = new Map<number, { at: number; run: () => void }>();
  const flush = async (): Promise<void> => {
    for (let i = 0; i < 25; i++) await Promise.resolve();
  };
  return {
    now: () => time,
    setTimeout(run, ms) {
      const id = next++;
      timers.set(id, { at: time + ms, run });
      return id;
    },
    clearTimeout(handle) {
      timers.delete(handle as number);
    },
    async advance(ms) {
      const end = time + ms;
      for (;;) {
        await flush();
        const due = [...timers.entries()]
          .filter(([, timer]) => timer.at <= end)
          .sort((a, b) => a[1].at - b[1].at)[0];
        if (due === undefined) break;
        timers.delete(due[0]);
        time = due[1].at;
        due[1].run();
      }
      time = end;
      await flush();
    },
  };
}
