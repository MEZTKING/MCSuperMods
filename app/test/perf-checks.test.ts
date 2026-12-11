/**
 * Will it slow the game? in Things to fix (ADR 0154 D9, B1292): Heavy findings, and every
 * over-limit and loop, as warnings with words; none for light functions; a Rules function points
 * to its rule book; the session publishes them from a registered source and never as errors.
 * MSM's own made-up functions only.
 */
import {
  createMemoryFileSystem,
  type Element,
  type Project,
  type ResourceLocation,
} from '@msm/core';
import type { OutputFile } from '@msm/plugin-api';
import { type PerfFinding, readPerformance } from '@msm/sim';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  isPerfWarning,
  type PerfFindingsInput,
  perfOwnerOf,
  perfProblems,
  setPerfFindingsSource,
} from '../src/renderer/src/session/perf-checks';
import {
  PLAIN_PROBLEMS,
  perfPlainProblemsLoaded,
  plainProblem,
  problemThingName,
} from '../src/renderer/src/session/plain-problems';
import { defaultTarget, newSession } from './session-fixture';

/** Lowered files as the reading takes them (Try it's `toSimFiles`, kept out of the node project). */
const toSimFiles = (files: readonly OutputFile[]): Map<string, string | Uint8Array> =>
  new Map(
    files.map((file) => [
      file.path,
      file.contents instanceof Uint8Array ? file.contents : JSON.stringify(file.contents),
    ]),
  );

const element = (id: string, kind: string, data: Element['data']): Element =>
  ({ id: id as ResourceLocation, kind, data, meta: {} }) as unknown as Element;

const projectOf = (...elements: Element[]): Project =>
  ({
    namespaces: [...new Set(elements.map((one) => one.id.slice(0, one.id.indexOf(':'))))].map(
      (name) => ({
        name,
        elements: elements.filter((one) => one.id.startsWith(`${name}:`)),
        assets: [],
      }),
    ),
  }) as unknown as Project;

const finding = (over: Partial<PerfFinding> & Pick<PerfFinding, 'id'>): PerfFinding => ({
  function: 'demo:tick',
  line: 2,
  text: 'execute as @e at @s if entity @e[distance=..3] run say hi',
  level: 'heavy',
  rate: 'every-tick',
  words: `${over.id}.words`,
  suggestion: `${over.id}.suggestion`,
  numbers: {},
  ...over,
});

const tick = element('demo:tick', 'minecraft:function', {
  lines: ['# every tick', 'execute as @e at @s if entity @e[distance=..3] run say hi'],
});

afterEach(() => setPerfFindingsSource(null));

describe('perfProblems', () => {
  it('turns a Heavy finding into a warning on the function and its line, with the line in the details', () => {
    const [problem, ...rest] = perfProblems(
      [finding({ id: 'perf.entities-squared' })],
      projectOf(tick),
    );
    expect(rest).toEqual([]);
    expect(problem).toEqual({
      severity: 'warning',
      code: 'perf.entities-squared',
      message: 'In demo:tick, line 2: execute as @e at @s if entity @e[distance=..3] run say hi',
      elementId: 'demo:tick',
      elementKind: 'minecraft:function',
      path: '/lines/1',
    });
  });

  it('leaves out Busy findings, but always warns of going over the limit and of a loop', () => {
    const project = projectOf(tick);
    expect(perfProblems([finding({ id: 'perf.all-entities', level: 'busy' })], project)).toEqual(
      [],
    );
    expect(isPerfWarning(finding({ id: 'perf.over-limit', level: 'busy' }))).toBe(true);
    expect(isPerfWarning(finding({ id: 'perf.recursion', level: 'busy' }))).toBe(true);
    expect(
      perfProblems(
        [
          finding({ id: 'perf.recursion', level: 'busy' }),
          finding({ id: 'perf.recursion', level: 'busy' }),
        ],
        project,
      ).map((one) => one.code),
    ).toEqual(['perf.recursion']);
  });

  it('gives no warning for a light function, read from its lines', () => {
    const files = toSimFiles([
      {
        path: 'data/minecraft/tags/function/tick.json',
        contents: { values: ['demo:tick'] },
        layer: 'datapack',
      },
      {
        path: 'data/demo/function/tick.mcfunction',
        contents: new TextEncoder().encode('scoreboard players add #t demo.timer 1\n'),
        layer: 'datapack',
      },
    ]);
    const reading = readPerformance(files, defaultTarget);
    expect(perfProblems(reading.findings, projectOf(tick))).toEqual([]);
  });

  it('points a Rules function to its rule book, and one MSM made otherwise to nothing', () => {
    const book = element('demo:mobs/rules', 'msm:rules', { rules: [] });
    const project = projectOf(tick, book);
    const ruleFn = 'demo:msm_rules/run/mobs/rules/entity/zombie/tick/rule_1';
    expect(perfOwnerOf(project, ruleFn)).toEqual({ kind: 'rule', element: book });
    expect(perfOwnerOf(project, 'demo:msm_games/game/one/tick')).toEqual({ kind: 'made' });
    const [onRule, onMade] = perfProblems(
      [
        finding({ id: 'perf.long-tick', function: ruleFn }),
        finding({ id: 'perf.long-tick', function: 'demo:msm_games/game/one/tick' }),
      ],
      project,
    );
    expect(onRule).toMatchObject({ elementId: 'demo:mobs/rules', elementKind: 'msm:rules' });
    expect(onRule?.path).toBeUndefined();
    expect(onMade?.elementId).toBeUndefined();
  });
});

describe('the words', () => {
  it('word every finding that can be a warning, naming the function and no finding id', async () => {
    await perfPlainProblemsLoaded;
    const project = projectOf(tick);
    for (const id of [
      'perf.entities-squared',
      'perf.big-fill',
      'perf.nbt-every-tick',
      'perf.long-tick',
      'perf.over-limit',
      'perf.recursion',
    ] as const) {
      expect(PLAIN_PROBLEMS[id], id).toBeDefined();
      const [problem] = perfProblems([finding({ id })], project);
      if (problem === undefined) throw new Error(id);
      const words = plainProblem(problem, problemThingName(project, problem));
      expect(words.known).toBe(true);
      expect(words.text).toContain('Tick');
      expect(words.text).not.toMatch(/perf\./);
      expect(words.text).not.toMatch(/\bms\b/);
    }
  });
});

describe('the session', () => {
  it('publishes the warnings of a registered source after a pass, as warnings only', async () => {
    const fs = createMemoryFileSystem();
    const { session } = newSession(fs);
    await session.newProject();
    const source = vi.fn(async ({ lower }: PerfFindingsInput) => {
      const { files } = await lower();
      return readPerformance(toSimFiles(files), session.target).findings;
    });
    setPerfFindingsSource(source);
    session.addElement({
      id: 'demo:spin' as ResourceLocation,
      kind: 'minecraft:function',
      data: { lines: ['function demo:spin'] },
    });
    session.addElement({
      id: 'minecraft:load' as ResourceLocation,
      kind: 'minecraft:tag/function',
      data: { values: ['demo:spin'] },
    });
    await session.flushValidation();
    await vi.waitFor(() =>
      expect(session.snapshot.problems.map((one) => one.code)).toContain('perf.recursion'),
    );
    const perf = session.snapshot.problems.filter((one) => one.code.startsWith('perf.'));
    expect(perf.every((one) => one.severity === 'warning')).toBe(true);
    expect(perf[0]).toMatchObject({ elementId: 'demo:spin', path: '/lines/0' });

    // The loop stopped by a condition: the warning goes with the next pass.
    session.setElementData('demo:spin' as ResourceLocation, {
      lines: ['execute if score #n demo.n matches 1.. run function demo:spin'],
    });
    await session.flushValidation();
    await vi.waitFor(() =>
      expect(session.snapshot.problems.some((one) => one.code.startsWith('perf.'))).toBe(false),
    );
  });

  it('has no performance warnings while no source is registered', async () => {
    const fs = createMemoryFileSystem();
    const { session } = newSession(fs);
    await session.newProject();
    session.addElement({
      id: 'demo:spin' as ResourceLocation,
      kind: 'minecraft:function',
      data: { lines: ['function demo:spin'] },
    });
    await session.flushValidation();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(session.snapshot.problems.some((one) => one.code.startsWith('perf.'))).toBe(false);
  });
});
