// @vitest-environment happy-dom
/**
 * Measure in Minecraft on Will it slow the game?'s page (ADR 0154 D7, B1294): the words for each
 * answer, the trace counted by line, the wait for the game's answer, the question before a trace
 * and the commands to type without Play. MSM's own made-up functions and numbers only.
 */

import type { Element, Project } from '@msm/core';
import { defaultTargetId } from '@msm/targets';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import MeasureInGame, {
  MEASURE_COMMANDS,
  measureInGame,
  measureWords,
  msWords,
  NO_ANSWER,
  traceLines,
} from '../../../src/renderer/src/liveviews/perf/MeasureInGame';
import { clearPerfReading, usePerfReading } from '../../../src/renderer/src/liveviews/perf/reading';
import type { PerfSummary } from '../../../src/renderer/src/liveviews/perf/summary';
import { perfOwnerOf } from '../../../src/renderer/src/session/perf-checks';
import { type PlayHost, usePlayStore } from '../../../src/renderer/src/store/play-store';
import type { PlayMeasureReport, PlayPlatform, PlayStatus } from '../../../src/shared/platform';
import { statusFor } from '../../components/play-fixtures';

const fn = (id: string, ...lines: string[]): Element =>
  ({
    formatVersion: 1,
    id,
    kind: 'minecraft:function',
    data: { lines },
    meta: {},
  }) as unknown as Element;

const project: Project = {
  name: 'Demo',
  targets: [defaultTargetId],
  namespaces: [
    {
      name: 'demo',
      assets: [],
      elements: [fn('demo:heavy', 'say hi', 'scoreboard players add #c demo 1', 'say hi')],
    },
  ],
} as unknown as Project;

const session = { snapshot: { project }, subscribe: () => () => {} };

function report(overrides: Partial<PlayMeasureReport> = {}): PlayMeasureReport {
  return {
    seq: 7,
    mcVersion: '9.9-msm-test',
    seconds: 10,
    tickRate: 20,
    targetMs: 50,
    withFunctions: { ticks: 200, meanMs: 2.481, p95Ms: 3.902, slowestMs: 7.115 },
    withoutFunctions: { ticks: 200, meanMs: 0.674, p95Ms: 1.02, slowestMs: 2.5 },
    tickFunctions: ['demo:tick'],
    notes: [{ id: 'per-function', text: 'Only the whole tick was measured.' }],
    ...overrides,
  };
}

/** A `window.msm.play` whose game answers `handled` after the measure is written. */
function fakePlay(handled: PlayStatus['handled'], answer: PlayMeasureReport | null = report()) {
  const listeners = new Set<(status: PlayStatus) => void>();
  const play = {
    status: vi.fn(async () => statusFor('test-world', { handled })),
    onStatus: (listener: (status: PlayStatus) => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    measure: vi.fn(async () => {
      queueMicrotask(() => {
        for (const listener of listeners) listener(statusFor('test-world', { handled }));
      });
      return { seq: 7 };
    }),
    measureResult: vi.fn(async () => answer),
  };
  return play;
}

/** The preview's reading: one Heavy function that runs every tick. */
const SUMMARY = {
  functions: [
    {
      id: 'demo:heavy',
      rate: 'every-tick',
      commands: 3,
      loop: false,
      perEntity: false,
      macro: false,
      level: 'heavy',
    },
  ],
  findings: [],
  limits: {},
} as unknown as PerfSummary;

afterEach(() => {
  cleanup();
  usePlayStore.setState({ status: null, host: null });
  clearPerfReading();
});

describe('Measure in Minecraft: the words (B1294)', () => {
  it('says what the tick functions cost against the limit', () => {
    const words = measureWords(report());
    expect(words[0]).toBe(
      'Your tick functions take about 1.8 ms of each tick (50 ms is the limit before the game slows).',
    );
    expect(words[1]).toBe(
      'With your mod: 2.5 ms a tick on average, 3.9 ms for the slowest in twenty, 7.1 ms at the slowest.',
    );
    expect(words[2]).toBe('Without your tick functions: 0.7 ms a tick on average.');
    expect(words).toHaveLength(3);
  });

  it('says too little to measure, the whole tick without a second reading, and a slow game', () => {
    const light = report({
      withFunctions: { ticks: 200, meanMs: 0.6, p95Ms: 1, slowestMs: 2 },
    });
    expect(measureWords(light)[0]).toBe(
      'Your tick functions cost too little to measure (50 ms is the limit before the game slows).',
    );
    const { withoutFunctions: _, ...alone } = report({
      withFunctions: { ticks: 200, meanMs: 61.25, p95Ms: 70, slowestMs: 90 },
    });
    const words = measureWords(alone);
    expect(words[0]).toBe(
      'With your mod, a tick takes about 61.3 ms (50 ms is the limit before the game slows).',
    );
    expect(words.at(-1)).toBe('Ticks take longer than the limit: the game slows down.');
    expect(msWords(0.06)).toBe('0.06');
  });

  it('counts a trace by the lines of the project’s own function', () => {
    const traced = report({
      trace: {
        function: 'demo:heavy',
        file: 'debug/debug-trace-2026-12-11_10.15.42.txt',
        commands: 3,
        functions: [
          {
            id: 'demo:heavy',
            calls: 1,
            commands: [
              { command: 'say hi', count: 2 },
              { command: 'scoreboard players add #c demo 1', count: 1 },
            ],
          },
          { id: 'demo:made', calls: 2, commands: [{ command: 'say there', count: 2 }] },
        ],
      },
    });
    expect(traceLines(traced, project, perfOwnerOf)).toEqual([
      {
        id: 'demo:heavy',
        calls: 1,
        rows: [
          { line: 1, text: 'say hi', count: 2 },
          { line: 2, text: 'scoreboard players add #c demo 1', count: 1 },
        ],
      },
      { id: 'demo:made', calls: 2, rows: [{ line: null, text: 'say there', count: 2 }] },
    ]);
  });
});

describe('Measure in Minecraft: asking the game', () => {
  it('answers the numbers once the game handled the measure', async () => {
    const play = fakePlay({ seq: 7, ok: true });
    expect(await measureInGame(play, 'mc-26.3', 'demo:heavy')).toEqual({ report: report() });
    expect(play.measure).toHaveBeenCalledWith({
      targetId: 'mc-26.3',
      seconds: 10,
      compareWithout: true,
      trace: 'demo:heavy',
    });
    expect(play.measureResult).toHaveBeenCalledWith('mc-26.3', 7);
  });

  it('passes the game’s and main’s refusals on, and says when nothing answered', async () => {
    const refused = fakePlay({ seq: 7, ok: false, message: 'A measure lasts 5 to 30 seconds.' });
    expect(await measureInGame(refused, 'mc-26.3', null)).toEqual({
      message: 'A measure lasts 5 to 30 seconds.',
    });
    const busy = fakePlay(null);
    busy.measure.mockRejectedValueOnce(new Error('Play or Reload is running.'));
    expect(await measureInGame(busy, 'mc-26.3', null)).toEqual({
      message: 'Play or Reload is running.',
    });
    expect(await measureInGame(fakePlay(null), 'mc-26.3', null, 30)).toEqual({
      message: NO_ANSWER,
    });
    expect(await measureInGame(fakePlay({ seq: 8, ok: true }), 'mc-26.3', null)).toEqual({
      message: NO_ANSWER,
    });
    expect(await measureInGame(fakePlay({ seq: 7, ok: true }, null), 'mc-26.3', null)).toEqual({
      message: 'Minecraft measured, but its numbers could not be read. Try again.',
    });
  });
});

describe('Measure in Minecraft: the part of the page', () => {
  it('gives the commands to type, and where their files appear, without Play', () => {
    usePlayStore.setState({ status: statusFor('not-running'), host: null });
    render(<MeasureInGame session={session} ownerOf={perfOwnerOf} />);
    const part = screen.getByTestId('perf-measure-commands');
    for (const [, line] of MEASURE_COMMANDS) expect(part.textContent).toContain(line);
    expect(part.textContent).toContain('debug/debug-trace-');
    expect(screen.queryByTestId('perf-measure-start')).toBeNull();
  });

  it('asks before a trace, measures and shows the numbers in words', async () => {
    const play = fakePlay({ seq: 7, ok: true });
    usePlayStore.setState({
      status: statusFor('test-world'),
      host: { play: play as unknown as PlayPlatform } as PlayHost,
    });
    act(() => usePerfReading.setState({ summary: SUMMARY }));
    render(<MeasureInGame session={session} ownerOf={perfOwnerOf} />);
    const user = userEvent.setup();
    await user.click(screen.getByTestId('perf-measure-start'));
    await waitFor(() => expect(screen.getByTestId('perf-measure-result')).toBeTruthy(), {
      timeout: 5_000,
    });
    expect(play.measure).toHaveBeenLastCalledWith(expect.objectContaining({ trace: null }));
    expect(screen.getByTestId('perf-measure-result').textContent).toContain(
      'Your tick functions take about 1.8 ms of each tick',
    );
    expect(screen.getByText('Only the whole tick was measured.')).toBeTruthy();

    expect(screen.getByText(/estimate from the preview: Heavy/)).toBeTruthy();

    // A function to count: the page asks first, as counting runs it once more.
    await user.selectOptions(screen.getByTestId('perf-measure-trace'), 'demo:heavy');
    await user.click(screen.getByTestId('perf-measure-start'));
    expect(play.measure).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/Counting runs demo:heavy once more/)).toBeTruthy();
    await user.click(screen.getByTestId('perf-measure-confirm'));
    await waitFor(() => expect(play.measure).toHaveBeenCalledTimes(2), { timeout: 5_000 });
    expect(play.measure).toHaveBeenLastCalledWith(expect.objectContaining({ trace: 'demo:heavy' }));
  });
});
