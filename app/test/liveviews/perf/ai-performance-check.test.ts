/**
 * The AI helper's `performance_check` (ADR 0154 D12, B1295): what Will it slow the game? reads in
 * the mod's functions, in the page's words: the mod's level, what runs every tick, the heaviest,
 * each finding with its function, line, command and suggestion; one function by its id; never
 * milliseconds, never a run. The reading is the live views worker's lane over MSM's own made-up
 * functions, registered with Things to fix's sources as the window registers it.
 */

import { createMemoryFileSystem } from '@msm/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  PERFORMANCE_NO_WINDOW,
  performanceCheckOne,
  performanceCheckWhole,
} from '../../../src/renderer/src/ai/performance-tool';
import { createToolExecutor } from '../../../src/renderer/src/ai/tool-executor';
import { PendingChangeset } from '../../../src/renderer/src/changeset/changeset';
import {
  findingWords,
  RULE_OF_THUMB,
  suggestionWords,
} from '../../../src/renderer/src/liveviews/perf/perf-words';
import type { PerfSummary } from '../../../src/renderer/src/liveviews/perf/summary';
import { answerRequest, createStore } from '../../../src/renderer/src/liveviews/worker';
import {
  type PerfSummarySource,
  setPerfSummarySource,
} from '../../../src/renderer/src/session/perf-checks';
import { facts, MadeUpPack } from '../../components/liveviews/functions/made-up-functions';
import { newSession } from '../../session-fixture';

/** A made-up mod: a tick function checking every mob against every other, a loop, a light one. */
function summary(): PerfSummary {
  const pack = new MadeUpPack()
    .functionTag('minecraft:load', ['demo:setup'])
    .functionTag('minecraft:tick', ['demo:tick', 'demo:loop'])
    .fn('demo:setup', 'scoreboard objectives add points dummy')
    .fn(
      'demo:tick',
      'execute as @e at @s if entity @e[distance=..3] run function demo:near',
      'scoreboard players add #t points 1',
    )
    .fn('demo:near', 'tag @s add near')
    .fn('demo:loop', 'scoreboard players add #n points 1', 'function demo:loop');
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
  const answer = answerRequest(
    { token: 1, lane: 'perf', data: 'h', kind: 'perf_read', files: pack.files },
    store,
  );
  return (answer as { result: PerfSummary }).result;
}

afterEach(() => setPerfSummarySource(null));

async function setUp(source: PerfSummarySource | null) {
  setPerfSummarySource(source);
  const { session } = newSession(createMemoryFileSystem(), {}, { validationDelay: 0 });
  await session.newProject();
  const changeset = new PendingChangeset();
  const execute = createToolExecutor(session, changeset, {
    proposePlan: async () => ({ decision: 'revise', items: [], comments: '' }),
    checkpoint: async () => 'continue',
  });
  const call = async (input: unknown) => {
    const result = await execute(
      { requestId: 'r', toolUseId: 't', name: 'performance_check', input },
      new AbortController().signal,
    );
    // biome-ignore lint/suspicious/noExplicitAny: tool results are parsed JSON, read loosely in tests
    return { result, value: JSON.parse(result.content) as any };
  };
  return { session, changeset, call };
}

describe('performance_check from a reading', () => {
  it('says the mod’s level, what runs every tick, the heaviest and the findings in the page’s words', () => {
    const read = summary();
    const whole = performanceCheckWhole({ summary: read });
    expect(whole.level).toBe('Heavy');
    expect(whole.estimate).toBe(RULE_OF_THUMB);
    expect(whole.everyTick.map((fn) => fn.function)).toEqual([
      'demo:loop',
      'demo:near',
      'demo:tick',
    ]);
    expect(whole.everyTick[0]?.runs).toBe('Every tick (20 times a second)');
    expect(whole.heaviest[0]?.function).toBeDefined();
    // Heavy first, each with its line, command, words and suggestion.
    expect(whole.items[0]?.level).toBe('Heavy');
    const squared = read.findings.find((finding) => finding.id === 'perf.entities-squared');
    expect(squared).toBeDefined();
    if (squared === undefined) return;
    expect(whole.items).toContainEqual({
      function: 'demo:tick',
      line: 1,
      command: 'execute as @e at @s if entity @e[distance=..3] run function demo:near',
      level: 'Heavy',
      finding: findingWords(squared),
      suggestion: suggestionWords(squared),
      id: 'perf.entities-squared',
    });
    expect(whole.items.map((item) => item.id)).toContain('perf.recursion');
    // Never milliseconds (D5).
    expect(JSON.stringify(whole)).not.toMatch(/\bms\b|millisecond/);
  });

  it('answers one function, and says when the mod has none by that id', () => {
    const read = { summary: summary() };
    const one = performanceCheckOne(read, 'demo:setup');
    expect(one).toMatchObject({ function: 'demo:setup', level: 'Light', runs: 'Once', items: [] });
    const loop = performanceCheckOne(read, 'demo:loop');
    expect(loop.items.map((item) => item.id)).toEqual(['perf.recursion']);
    expect(() => performanceCheckOne(read, 'demo:nothing')).toThrow(/has no function/);
  });
});

describe('performance_check through the executor (ADR 0154 D12)', () => {
  it('reads the mod through the window’s registered reading and changes nothing', async () => {
    const read = vi.fn<PerfSummarySource>(async () => summary());
    const { call, changeset, session } = await setUp(read);
    const before = session.snapshot.project;
    const { result, value } = await call({});
    expect(result.isError).not.toBe(true);
    expect(read).toHaveBeenCalledTimes(1);
    expect(read.mock.calls[0]?.[0].targetId).toBe(session.target.id);
    expect(value.level).toBe('Heavy');
    expect(value.items.length).toBeGreaterThan(0);
    expect(value.nextCursor).toBeUndefined();
    expect(changeset.items).toHaveLength(0);
    expect(session.snapshot.project).toBe(before);
    const one = await call({ function: 'demo:loop' });
    expect(one.value).toMatchObject({ function: 'demo:loop', level: 'Heavy' });
    const missing = await call({ function: 'demo:nothing' });
    expect(missing.value.error.code).toBe('not_found');
  });

  it('says why when the functions cannot be read, or outside the window', async () => {
    const failing = await setUp(async () => null);
    const answer = await failing.call({});
    expect(answer.result.isError).toBe(true);
    expect(answer.value.error).toMatchObject({
      code: 'performance_unavailable',
      message: 'The mod’s functions could not be read just now. Try again.',
    });
    const none = await setUp(null);
    const noWindow = await none.call({});
    expect(noWindow.value.error).toMatchObject({
      code: 'performance_unavailable',
      message: PERFORMANCE_NO_WINDOW,
    });
  });
});
