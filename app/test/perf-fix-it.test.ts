/**
 * Will it slow the game?'s **Fix it** (ADR 0154 D6, B1292): the three safe rewrites, each with its
 * result lines, applied as one undo step and taken back by Undo; none for a function the Rules
 * made, a changed line or a line it cannot rewrite safely. MSM's own made-up functions only.
 */
import { createMemoryFileSystem, type Json, type ResourceLocation } from '@msm/core';
import type { PerfFinding } from '@msm/sim';
import { describe, expect, it } from 'vitest';
import {
  applyPerfFix,
  perfFixFor,
  withEntityType,
} from '../src/renderer/src/liveviews/perf/fix-it';
import { newSession } from './session-fixture';

type Session = ReturnType<typeof newSession>['session'];

async function open(elements: { id: string; kind: string; data: Json }[]): Promise<Session> {
  const { session } = newSession(createMemoryFileSystem());
  await session.newProject();
  for (const one of elements) {
    session.addElement({ id: one.id as ResourceLocation, kind: one.kind, data: one.data });
  }
  await session.flushValidation();
  return session;
}

const fn = (id: string, ...lines: string[]) => ({
  id,
  kind: 'minecraft:function',
  data: { lines } as Json,
});
const tag = (id: string, ...values: string[]) => ({
  id,
  kind: 'minecraft:tag/function',
  data: { values } as Json,
});

const finding = (over: Partial<PerfFinding> & Pick<PerfFinding, 'id' | 'text'>): PerfFinding => ({
  function: 'demo:tick',
  line: 1,
  level: 'busy',
  rate: 'every-tick',
  words: `${over.id}.words`,
  suggestion: `${over.id}.suggestion`,
  numbers: {},
  ...over,
});

const dataOf = (session: Session, id: string, kind = 'minecraft:function'): Json | undefined =>
  session.snapshot.project?.namespaces
    .flatMap((namespace) => namespace.elements)
    .find((one) => one.id === id && one.kind === kind)?.data;

describe('withEntityType', () => {
  it('narrows a bare @e and one with arguments, and leaves a longer selector alone', () => {
    expect(withEntityType('kill @e', '@e', 'minecraft:zombie')).toBe(
      'kill @e[type=minecraft:zombie]',
    );
    expect(withEntityType('tp @e[tag=a] ~ ~ ~', '@e[tag=a]', 'minecraft:pig')).toBe(
      'tp @e[tag=a,type=minecraft:pig] ~ ~ ~',
    );
    expect(withEntityType('kill @e[tag=a] @e', '@e', 'minecraft:pig')).toBe(
      'kill @e[tag=a] @e[type=minecraft:pig]',
    );
    expect(withEntityType('say hi', '@e', 'minecraft:pig')).toBeNull();
  });
});

describe('Add type=<kind>', () => {
  it('adds the kind the function names elsewhere, as one undo step', async () => {
    const lines = ['kill @e[type=minecraft:zombie,limit=1]', 'effect give @e minecraft:glowing 1'];
    const session = await open([fn('demo:tick', ...lines), tag('minecraft:tick', 'demo:tick')]);
    const project = session.snapshot.project;
    if (project === null) throw new Error('no project');
    const found = finding({
      id: 'perf.all-entities',
      line: 2,
      text: lines[1] as string,
      names: { selector: '@e', kind: 'minecraft:zombie' },
    });
    const fixed = perfFixFor(project, found);
    expect(fixed?.label).toBe('Add type=minecraft:zombie');
    expect(fixed?.changes).toEqual([
      {
        elementId: 'demo:tick',
        kind: 'minecraft:function',
        before: lines,
        after: [lines[0], 'effect give @e[type=minecraft:zombie] minecraft:glowing 1'],
      },
    ]);
    if (fixed === null) throw new Error('no fix');
    await applyPerfFix(session, fixed);
    expect(dataOf(session, 'demo:tick')).toEqual({
      lines: [lines[0], 'effect give @e[type=minecraft:zombie] minecraft:glowing 1'],
    });
    expect(session.snapshot.undoLabel).toBe('Add type=minecraft:zombie');
    expect(session.undo()).toBe(true);
    expect(dataOf(session, 'demo:tick')).toEqual({ lines });
  });

  it('offers nothing when no kind is named, or the line has changed since', async () => {
    const session = await open([fn('demo:tick', 'kill @e')]);
    const project = session.snapshot.project;
    if (project === null) throw new Error('no project');
    const base = { id: 'perf.all-entities' as const, text: 'kill @e' };
    expect(perfFixFor(project, finding({ ...base, names: { selector: '@e' } }))).toBeNull();
    expect(
      perfFixFor(
        project,
        finding({ ...base, text: 'kill @e[tag=x]', names: { selector: '@e', kind: 'k:k' } }),
      ),
    ).toBeNull();
  });
});

describe('Run it every tick instead', () => {
  it('puts the scheduled function in #minecraft:tick and takes the schedule line out', async () => {
    const lines = ['say again', 'schedule function demo:loop 1t'];
    const session = await open([fn('demo:loop', ...lines), tag('minecraft:load', 'demo:loop')]);
    const project = session.snapshot.project;
    if (project === null) throw new Error('no project');
    const fixed = perfFixFor(
      project,
      finding({
        id: 'perf.schedule-every-tick',
        function: 'demo:loop',
        line: 2,
        text: lines[1] as string,
        rate: 'often',
        numbers: { delay: 1 },
        names: { scheduled: 'demo:loop' },
      }),
    );
    expect(fixed?.label).toBe('Run it every tick instead');
    expect(fixed?.changes).toEqual([
      { elementId: 'demo:loop', kind: 'minecraft:function', before: lines, after: ['say again'] },
      {
        elementId: 'minecraft:tick',
        kind: 'minecraft:tag/function',
        before: null,
        after: ['demo:loop'],
      },
    ]);
    if (fixed === null) throw new Error('no fix');
    await applyPerfFix(session, fixed);
    expect(dataOf(session, 'demo:loop')).toEqual({ lines: ['say again'] });
    expect(dataOf(session, 'minecraft:tick', 'minecraft:tag/function')).toEqual({
      values: ['demo:loop'],
    });
    expect(session.undo()).toBe(true);
    expect(dataOf(session, 'demo:loop')).toEqual({ lines });
    expect(dataOf(session, 'minecraft:tick', 'minecraft:tag/function')).toBeUndefined();
  });

  it('offers nothing for a schedule under a condition or after a return', async () => {
    const session = await open([
      fn('demo:a', 'execute if score #n demo.n matches 1 run schedule function demo:a 1t'),
      fn(
        'demo:b',
        'execute unless score #n demo.n matches 1 run return 0',
        'schedule function demo:b 1t',
      ),
      tag('minecraft:load', 'demo:a', 'demo:b'),
    ]);
    const project = session.snapshot.project;
    if (project === null) throw new Error('no project');
    const base = { id: 'perf.schedule-every-tick' as const, rate: 'often' as const };
    expect(
      perfFixFor(
        project,
        finding({
          ...base,
          function: 'demo:a',
          text: 'execute if score #n demo.n matches 1 run schedule function demo:a 1t',
          names: { scheduled: 'demo:a' },
        }),
      ),
    ).toBeNull();
    expect(
      perfFixFor(
        project,
        finding({
          ...base,
          function: 'demo:b',
          line: 2,
          text: 'schedule function demo:b 1t',
          names: { scheduled: 'demo:b' },
        }),
      ),
    ).toBeNull();
  });
});

describe('Run it every second instead', () => {
  it('moves the line into a function run by a counter, its scoreboard made at load', async () => {
    const heavy = 'execute as @e at @s run particle minecraft:flame ~ ~1 ~';
    const session = await open([
      fn('demo:tick', 'say first', heavy),
      fn('demo:setup', 'say loaded'),
      tag('minecraft:tick', 'demo:tick'),
      tag('minecraft:load', 'demo:setup'),
    ]);
    const project = session.snapshot.project;
    if (project === null) throw new Error('no project');
    const fixed = perfFixFor(project, finding({ id: 'perf.execute-as-all', line: 2, text: heavy }));
    expect(fixed?.label).toBe('Run it every second instead');
    if (fixed === null) throw new Error('no fix');
    await applyPerfFix(session, fixed);
    expect(dataOf(session, 'demo:tick')).toEqual({
      lines: [
        'say first',
        'scoreboard players add #tick demo.every_second 1',
        'execute if score #tick demo.every_second matches 20.. run function demo:tick_every_second',
      ],
    });
    expect(dataOf(session, 'demo:tick_every_second')).toEqual({
      lines: [
        "# Run once a second by demo:tick (Will it slow the game?'s fix).",
        'scoreboard players set #tick demo.every_second 0',
        heavy,
      ],
    });
    expect(dataOf(session, 'demo:setup')).toEqual({
      lines: ['say loaded', 'scoreboard objectives add demo.every_second dummy'],
    });
    expect(session.snapshot.undoLabel).toBe('Run it every second instead');

    // A second line joins the same function and counter.
    const after = session.snapshot.project;
    if (after === null) throw new Error('no project');
    expect(
      perfFixFor(after, finding({ id: 'perf.long-tick', line: 1, text: 'say first' }))?.changes,
    ).toEqual([
      {
        elementId: 'demo:tick',
        kind: 'minecraft:function',
        before: (dataOf(session, 'demo:tick') as { lines: string[] }).lines,
        after: (dataOf(session, 'demo:tick') as { lines: string[] }).lines.slice(1),
      },
      {
        elementId: 'demo:tick_every_second',
        kind: 'minecraft:function',
        before: (dataOf(session, 'demo:tick_every_second') as { lines: string[] }).lines,
        after: [
          ...(dataOf(session, 'demo:tick_every_second') as { lines: string[] }).lines,
          'say first',
        ],
      },
    ]);

    expect(session.undo()).toBe(true);
    expect(dataOf(session, 'demo:tick')).toEqual({ lines: ['say first', heavy] });
    expect(dataOf(session, 'demo:tick_every_second')).toBeUndefined();
    expect(dataOf(session, 'demo:setup')).toEqual({ lines: ['say loaded'] });
  });

  it('makes a load function in #minecraft:load when the mod has none', async () => {
    const heavy = 'execute as @e run say hi';
    const session = await open([fn('demo:tick', heavy), tag('minecraft:tick', 'demo:tick')]);
    const project = session.snapshot.project;
    if (project === null) throw new Error('no project');
    const fixed = perfFixFor(project, finding({ id: 'perf.long-tick', text: heavy }));
    expect(fixed?.changes.map((one) => [one.elementId, one.before, one.after])).toEqual([
      [
        'demo:tick',
        [heavy],
        [
          'scoreboard players add #tick demo.every_second 1',
          'execute if score #tick demo.every_second matches 20.. run function demo:tick_every_second',
        ],
      ],
      [
        'demo:tick_every_second',
        null,
        [
          "# Run once a second by demo:tick (Will it slow the game?'s fix).",
          'scoreboard players set #tick demo.every_second 0',
          heavy,
        ],
      ],
      ['demo:load', null, ['scoreboard objectives add demo.every_second dummy']],
      ['minecraft:load', null, ['demo:load']],
    ]);
  });

  it('offers nothing for a function not in #minecraft:tick itself', async () => {
    const heavy = 'execute as @e run say hi';
    const session = await open([fn('demo:called', heavy)]);
    const project = session.snapshot.project;
    if (project === null) throw new Error('no project');
    expect(
      perfFixFor(project, finding({ id: 'perf.long-tick', function: 'demo:called', text: heavy })),
    ).toBeNull();
  });
});

describe('the Rules’ functions', () => {
  it('are never rewritten: a finding in one has no fix', async () => {
    const session = await open([tag('minecraft:tick', 'demo:msm_rules/run/book/tick/rule_1')]);
    const project = session.snapshot.project;
    if (project === null) throw new Error('no project');
    for (const id of ['perf.all-entities', 'perf.long-tick', 'perf.schedule-every-tick'] as const) {
      expect(
        perfFixFor(
          project,
          finding({
            id,
            function: 'demo:msm_rules/run/book/tick/rule_1',
            text: 'kill @e',
            names: { selector: '@e', kind: 'minecraft:pig', scheduled: 'demo:x' },
          }),
        ),
      ).toBeNull();
    }
  });
});
