/**
 * The project plan's throttle (ADR 0160 D7 as found; B1432): a run at once on the first edit, at
 * most one every 250 ms while typing with a trailing run, at once after a save, never two at
 * once. A made-up clock.
 */
import { describe, expect, it } from 'vitest';
import {
  BEDROCK_PLAN_THROTTLE_MS,
  createThrottle,
  type ThrottleClock,
} from '../../../src/renderer/src/bedrock-project/throttle';
import { fakeClock } from './fake-clock';

/** A run that records its start times and ends when told. */
function runs(clock: ThrottleClock) {
  const starts: number[] = [];
  const ends: (() => void)[] = [];
  return {
    starts,
    run: () =>
      new Promise<void>((resolve) => {
        starts.push(clock.now());
        ends.push(resolve);
      }),
    endAll() {
      for (const end of ends.splice(0)) end();
    },
  };
}

describe('the plan throttle', () => {
  it('runs at once on the first edit', async () => {
    const clock = fakeClock();
    const record = runs(clock);
    const throttle = createThrottle(record.run, BEDROCK_PLAN_THROTTLE_MS, clock);
    throttle.poke();
    expect(record.starts).toEqual([0]);
  });

  it('runs at most once every 250 ms while typing, with a trailing run', async () => {
    const clock = fakeClock();
    const starts: number[] = [];
    const throttle = createThrottle(
      async () => {
        starts.push(clock.now());
      },
      250,
      clock,
    );
    // An edit every 40 ms for one second.
    for (let t = 0; t <= 1000; t += 40) {
      throttle.poke();
      await clock.advance(40);
    }
    await clock.advance(500);
    expect(starts[0]).toBe(0);
    for (let i = 1; i < starts.length; i++) {
      expect((starts[i] as number) - (starts[i - 1] as number)).toBeGreaterThanOrEqual(250);
    }
    // The last edit (at 1000 ms) is answered by a trailing run no later than 250 ms after it.
    const last = starts[starts.length - 1] as number;
    expect(last).toBeGreaterThanOrEqual(1000);
    expect(last).toBeLessThanOrEqual(1250);
    expect(starts.length).toBeLessThanOrEqual(6);
    expect(throttle.busy).toBe(false);
  });

  it('runs again at once after a pause longer than the interval', async () => {
    const clock = fakeClock();
    const starts: number[] = [];
    const throttle = createThrottle(async () => void starts.push(clock.now()), 250, clock);
    throttle.poke();
    await clock.advance(400);
    throttle.poke();
    expect(starts).toEqual([0, 400]);
  });

  it('runs at once after a save, without waiting for the interval', async () => {
    const clock = fakeClock();
    const starts: number[] = [];
    const throttle = createThrottle(async () => void starts.push(clock.now()), 250, clock);
    throttle.poke();
    await clock.advance(10);
    throttle.poke();
    await clock.advance(10);
    throttle.now();
    await clock.advance(0);
    expect(starts).toEqual([0, 20]);
    await clock.advance(1000);
    expect(starts).toEqual([0, 20]);
  });

  it('never starts a run while one is going, and runs once more when it ends', async () => {
    const clock = fakeClock();
    const record = runs(clock);
    const throttle = createThrottle(record.run, 250, clock);
    throttle.poke();
    await clock.advance(300);
    throttle.poke();
    throttle.poke();
    throttle.now();
    await clock.advance(300);
    expect(record.starts).toEqual([0]);
    record.endAll();
    await clock.advance(0);
    expect(record.starts).toEqual([0, 600]);
    record.endAll();
    await clock.advance(1000);
    expect(record.starts).toEqual([0, 600]);
  });

  it('forgets a run asked for when cancelled, and goes on after a failed run', async () => {
    const clock = fakeClock();
    const starts: number[] = [];
    let fail = true;
    const throttle = createThrottle(
      async () => {
        starts.push(clock.now());
        if (fail) throw new Error('main went away');
      },
      250,
      clock,
    );
    throttle.poke();
    await clock.advance(10);
    throttle.poke();
    throttle.cancel();
    await clock.advance(1000);
    expect(starts).toEqual([0]);
    fail = false;
    throttle.poke();
    expect(starts).toEqual([0, 1010]);
  });
});
