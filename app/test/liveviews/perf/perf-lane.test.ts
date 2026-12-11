/**
 * Will it slow the game?'s lane in the live views worker (B1291, ADR 0154 D3, D4, D8): the reading
 * of a made-up mod's functions cut down to a summary, the ten-second run in its own chunk loaded
 * before the first run, and the lowered files split for the two. MSM's own made-up functions only.
 */

import type { OutputFile } from '@msm/plugin-api';
import { describe, expect, it, vi } from 'vitest';
import type { LiveViewAnswer, LiveViewRequest } from '../../../src/renderer/src/liveviews/client';
import { perfFilesOf } from '../../../src/renderer/src/liveviews/perf/reading';
import {
  findingsOf,
  modLevelOf,
  type PerfRun,
  type PerfSummary,
} from '../../../src/renderer/src/liveviews/perf/summary';
import {
  answerRequest,
  createLiveViewHost,
  createStore,
  loadPerfRun,
  SIM_ENGINE,
} from '../../../src/renderer/src/liveviews/worker';
import { facts, MadeUpPack } from '../../components/liveviews/functions/made-up-functions';

/** A made-up mod: one tick function checking every mob against every other, one light. */
function heavyPack(): MadeUpPack {
  return new MadeUpPack()
    .functionTag('minecraft:load', ['demo:setup'])
    .functionTag('minecraft:tick', ['demo:tick'])
    .fn('demo:setup', 'scoreboard objectives add points dummy')
    .fn(
      'demo:tick',
      'execute as @e at @s if entity @e[distance=..3] run function demo:near',
      'scoreboard players add #t points 1',
    )
    .fn('demo:near', 'tag @s add near')
    .fn('demo:unused', 'say nothing starts me');
}

function withData(): ReturnType<typeof createStore> {
  const store = createStore();
  answerRequest(
    {
      token: 0,
      lane: '',
      kind: 'data',
      hash: 'h',
      project: {},
      vanillaKey: null,
      facts: facts(),
      registries: null,
    },
    store,
  );
  return store;
}

describe('the perf lane (B1291)', () => {
  it('reads the functions into a summary that crosses the worker boundary', () => {
    const answer = answerRequest(
      { token: 1, lane: 'perf', data: 'h', kind: 'perf_read', files: heavyPack().files },
      withData(),
    );
    expect(answer?.kind).toBe('result');
    const summary = (answer as { result: PerfSummary }).result;
    expect(structuredClone(summary)).toEqual(summary);
    expect(summary.functions.map((fn) => [fn.id, fn.rate])).toEqual([
      ['demo:near', 'every-tick'],
      ['demo:setup', 'once'],
      ['demo:tick', 'every-tick'],
      ['demo:unused', 'nothing'],
    ]);
    const tick = findingsOf(summary, 'demo:tick');
    expect(tick.map((finding) => finding.id)).toContain('perf.entities-squared');
    expect(tick[0]?.level).toBe('heavy');
    expect(summary.functions.find((fn) => fn.id === 'demo:tick')?.level).toBe('heavy');
    expect(summary.functions.find((fn) => fn.id === 'demo:setup')?.level).toBe('light');
    expect(modLevelOf(summary)).toBe('heavy');
  });

  it('loads the run’s chunk before a queued run, and a cancel meanwhile drops it', async () => {
    const posted: LiveViewAnswer[] = [];
    const tasks: (() => void)[] = [];
    const host = createLiveViewHost(
      SIM_ENGINE,
      (answer) => posted.push(answer),
      (run) => tasks.push(run),
    );
    // Runs the scheduled steps until an answer comes (the chunk loads in between).
    const flush = (): Promise<void> =>
      vi.waitFor(
        () => {
          while (tasks.length > 0) (tasks.shift() as () => void)();
          if (posted.length === 0) throw new Error('No answer yet.');
        },
        { timeout: 10_000, interval: 10 },
      );
    host.receive({
      token: 0,
      lane: '',
      kind: 'data',
      hash: 'h',
      project: {},
      vanillaKey: null,
      facts: facts(),
      registries: null,
    } as LiveViewRequest);
    const run = (token: number): LiveViewRequest => ({
      token,
      lane: 'perf:run',
      data: 'h',
      kind: 'perf_run',
      files: heavyPack().files,
      scenario: { kind: 'empty' },
      ticks: 5,
      run: token,
    });
    host.receive(run(3));
    host.receive({ token: 3, lane: 'perf:run', kind: 'cancel' });
    host.receive(run(4));
    await flush();
    expect(posted.map((answer) => [answer.token, answer.kind])).toEqual([[4, 'result']]);
  });

  it('runs the mod for ten seconds once its chunk is loaded', async () => {
    await loadPerfRun();
    const answer = answerRequest(
      {
        token: 2,
        lane: 'perf:run',
        data: 'h',
        kind: 'perf_run',
        files: heavyPack().files,
        scenario: { kind: 'busy' },
        ticks: 20,
        run: 1,
      },
      withData(),
    );
    expect(answer?.kind).toBe('result');
    const run = (answer as { result: PerfRun }).result;
    expect(run.ticksRun).toBe(20);
    expect(run.meter.ticks).toHaveLength(20);
    expect(run.mobs.project + run.mobs.minecraft).toBe(40);
    expect(run.meter.functions.some((fn) => fn.id === 'demo:tick')).toBe(true);
    expect(structuredClone(run)).toEqual(run);
  });

  it('splits the lowered files: the reading’s folders as text, the run’s without pictures', () => {
    const pack = heavyPack();
    const encoder = new TextEncoder();
    const files: OutputFile[] = [
      ...Object.entries(pack.files).map(([path, text]) => ({
        path,
        contents: encoder.encode(text),
        layer: 'datapack' as const,
      })),
      { path: 'data/demo/recipe/r.json', contents: { type: 'x' }, layer: 'datapack' },
      {
        path: 'assets/demo/textures/item/a.png',
        contents: new Uint8Array([1]),
        layer: 'resourcepack',
      },
    ] as OutputFile[];
    const split = perfFilesOf(files, facts());
    expect(Object.keys(split.read).sort()).toEqual(Object.keys(pack.files).sort());
    expect(split.all['data/demo/recipe/r.json']).toBe('{"type":"x"}');
    expect(split.all['assets/demo/textures/item/a.png']).toBeUndefined();
    expect(typeof Object.values(split.read)[0]).toBe('string');
  });
});
