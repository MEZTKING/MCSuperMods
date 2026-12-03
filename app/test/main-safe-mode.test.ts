/**
 * Safe mode's marks across starts and the usable watch (ADR 0137 D8, B840's S11, B843).
 */

import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  ANSWER_WITHIN_MS,
  hasSafeModeFlag,
  readMarks,
  SAFE_MODE_FILE,
  SAFE_MODE_FLAG,
  type SafeModeRun,
  startSafeMode,
  USABLE_AFTER_MS,
  type WatchTimers,
  watchUsable,
} from '../src/main/platform/safe-mode';

let home: string;

beforeEach(async () => {
  home = await mkdtemp(join(tmpdir(), 'msm-safe-mode-'));
});
afterEach(async () => {
  await rm(home, { recursive: true, force: true });
});

const start = (argv: string[] = []) => startSafeMode({ msmHome: home, argv, keepMarks: true });
const marks = () => readMarks(join(home, SAFE_MODE_FILE));

describe('safe mode across starts', () => {
  it('starts normally and writes the start mark', () => {
    const run = start();
    expect(run.info()).toEqual({ on: false, reason: null });
    expect(marks()).toMatchObject({ pending: true, failures: 0 });
  });

  it('turns on by the flag', () => {
    expect(hasSafeModeFlag(['electron', '.', SAFE_MODE_FLAG])).toBe(true);
    const run = start(['MCSuperMods.exe', SAFE_MODE_FLAG]);
    expect(run.info()).toEqual({ on: true, reason: 'flag' });
    expect(marks().pending).toBe(false);
  });

  it('turns on after two failed starts in a row (a start that never became usable)', () => {
    start(); // killed before it was usable
    expect(start().info().on).toBe(false); // the second start counts the first
    expect(marks().failures).toBe(1);
    const third = start(); // the second was killed as well
    expect(third.info()).toEqual({ on: true, reason: 'failed-starts' });
    // The count starts again: the next start is normal.
    expect(marks()).toMatchObject({ pending: false, failures: 0 });
    expect(start().info().on).toBe(false);
  });

  it('turns on after two stops of the page before it was usable', () => {
    const first = start();
    first.markFailed('the window stopped (crashed)');
    first.markFailed('counted once a run');
    first.cleanQuit();
    expect(marks()).toMatchObject({ pending: false, failures: 1 });
    const second = start();
    second.markFailed('the window stopped answering');
    // Killed: the next start does not count this run twice.
    expect(start().info()).toEqual({ on: true, reason: 'failed-starts' });
  });

  it('does not count a clean quit before the window was usable', () => {
    start().cleanQuit();
    start().cleanQuit();
    expect(start().info().on).toBe(false);
    expect(marks().failures).toBe(0);
  });

  it('clears the count when a run becomes usable, even after a stop', () => {
    start();
    const run = start();
    expect(marks().failures).toBe(1);
    run.markFailed('the window stopped (crashed)');
    run.markUsable();
    expect(marks()).toMatchObject({ pending: false, failures: 0 });
    expect(start().info().on).toBe(false);
  });

  it('leaves safe mode for this run, and the run counts again', () => {
    const run = start([SAFE_MODE_FLAG]);
    expect(run.leave()).toEqual({ on: false, reason: null });
    expect(marks().pending).toBe(true);
    expect(run.pending()).toBe(true);
  });

  it('keeps no marks in test runs', () => {
    const run = startSafeMode({ msmHome: home, argv: [], keepMarks: false });
    run.markFailed('x');
    expect(existsSync(join(home, SAFE_MODE_FILE))).toBe(false);
  });

  it('treats an unreadable marks file as none', async () => {
    const { writeFile } = await import('node:fs/promises');
    await writeFile(join(home, SAFE_MODE_FILE), '{nope');
    expect(start().info().on).toBe(false);
    expect(JSON.parse(await readFile(join(home, SAFE_MODE_FILE), 'utf8'))).toMatchObject({
      pending: true,
    });
  });
});

/** Timers the test runs by hand. */
function fakeTimers() {
  let clock = 0;
  const pending = new Map<number, { at: number; callback: () => void }>();
  let next = 1;
  const timers: WatchTimers = {
    set(callback, ms) {
      const id = next++;
      pending.set(id, { at: clock + ms, callback });
      return id;
    },
    clear(handle) {
      pending.delete(handle as number);
    },
  };
  const advance = async (ms: number) => {
    const until = clock + ms;
    for (;;) {
      const due = [...pending.entries()]
        .filter(([, timer]) => timer.at <= until)
        .sort((a, b) => a[1].at - b[1].at)[0];
      if (due === undefined) break;
      pending.delete(due[0]);
      clock = due[1].at;
      due[1].callback();
      await Promise.resolve();
      await Promise.resolve();
    }
    clock = until;
  };
  return { timers, advance };
}

function recordingRun(): SafeModeRun & { log: string[] } {
  const log: string[] = [];
  let pending = true;
  return {
    log,
    info: () => ({ on: false, reason: null }),
    leave: () => ({ on: false, reason: null }),
    markFailed: (why) => {
      log.push(`failed: ${why}`);
    },
    markUsable: () => {
      log.push('usable');
      pending = false;
    },
    cleanQuit: () => {
      log.push('quit');
    },
    pending: () => pending,
  };
}

describe('the usable watch', () => {
  it('marks usable when the page answers 3 s after it loaded with its plugins started', async () => {
    const { timers, advance } = fakeTimers();
    const run = recordingRun();
    const watch = watchUsable(run, async () => true, timers);
    watch.loaded();
    await advance(2000);
    watch.pluginsStarted(); // the wait starts again from here
    await advance(USABLE_AFTER_MS - 1);
    expect(run.log).toEqual([]);
    await advance(1);
    expect(run.log).toEqual(['usable']);
  });

  it('counts a page that does not answer, and asks again', async () => {
    const { timers, advance } = fakeTimers();
    const run = recordingRun();
    let answer: (value: boolean) => void = () => {};
    let calls = 0;
    const watch = watchUsable(
      run,
      () => {
        calls += 1;
        return new Promise<boolean>((resolve) => {
          answer = resolve;
        });
      },
      timers,
    );
    watch.loaded();
    await advance(USABLE_AFTER_MS + ANSWER_WITHIN_MS);
    expect(run.log).toEqual(['failed: the window did not answer']);
    await advance(USABLE_AFTER_MS);
    expect(calls).toBe(2);
    answer(true);
    await Promise.resolve();
    await Promise.resolve();
    expect(run.log).toEqual(['failed: the window did not answer', 'usable']);
  });

  it('counts a stop and a page that stops answering', () => {
    const run = recordingRun();
    const watch = watchUsable(run, async () => true, fakeTimers().timers);
    watch.unresponsive();
    watch.gone('crashed');
    expect(run.log).toEqual([
      'failed: the window stopped answering',
      'failed: the window stopped (crashed)',
    ]);
  });

  it('stops waiting when the window closes', async () => {
    const { timers, advance } = fakeTimers();
    const run = recordingRun();
    const watch = watchUsable(run, async () => true, timers);
    watch.loaded();
    watch.closed();
    await advance(USABLE_AFTER_MS * 2);
    expect(run.log).toEqual([]);
  });
});
