/**
 * The Paper run of `fixtures/sample-rules-paper` (B1106): the scenario file read by column, the
 * reads asked and judged as the GameTest judges them, the cost line, and a run of a small file
 * against a console that answers from a table (no server, no network).
 */
import { describe, expect, it } from 'vitest';
import { CHECKS } from '../index.ts';
import { Commands, type LineMatcher, matchesLine, type ServerConsole } from '../server.ts';
import type { CheckContext, Row } from './sample-game-modes.ts';
import {
  answerHolds,
  answerNumber,
  COST_LIMIT_MS,
  costOf,
  costRows,
  describeRead,
  inColumn,
  LEVEL_TYPE,
  loadScenarios,
  PROPERTIES,
  playerHolds,
  question,
  readScenarios,
  type ScenarioFile,
  sampleRulesPaper,
  scenariosOf,
} from './sample-rules-paper.ts';

describe('the scenario file', () => {
  const file = loadScenarios({});

  it('is format 1 for the fixture, and every column has its scenarios', () => {
    expect(file.format).toBe(1);
    expect(scenariosOf(file, 'fabric')).toHaveLength(41);
    expect(scenariosOf(file, 'paper')).toHaveLength(40);
    expect(scenariosOf(file, 'datapack')).toHaveLength(13);
    // The data pack's scenarios are the paper column's too.
    const paper = new Set(scenariosOf(file, 'paper').map((s) => s.id));
    for (const s of scenariosOf(file, 'datapack')) expect(paper.has(s.id), s.id).toBe(true);
  });

  it("keeps each column's actions and reads only", () => {
    const state = scenariosOf(file, 'paper').find((s) => s.id === 'pad-state');
    const reads = state?.actions.flatMap((a) => a.expect ?? []) ?? [];
    expect(reads.some((r) => r.test?.endsWith('matches 26'))).toBe(true);
    expect(reads.some((r) => r.test?.endsWith('matches 22'))).toBe(false);
    const leave = scenariosOf(file, 'datapack').find((s) => s.id === 'players-die-and-leave');
    expect(leave?.actions.some((a) => a.does === 'respawn')).toBe(false);
    expect(
      scenariosOf(file, 'paper')
        .find((s) => s.id === 'players-die-and-leave')
        ?.actions.some((a) => a.does === 'respawn'),
    ).toBe(true);
    expect(inColumn({}, 'paper')).toBe(true);
    expect(inColumn({ columns: ['fabric'] }, 'paper')).toBe(false);
  });

  it('refuses another format, another namespace and an action of two kinds', () => {
    expect(() => readScenarios('{"format":2}')).toThrow(/format 2/);
    expect(() =>
      readScenarios('{"format":1,"namespace":"x","world":{"setup":[],"ready":[]},"scenarios":[]}'),
    ).toThrow(/for x/);
    const two = {
      format: 1,
      namespace: 'msm_sample_rules_paper',
      world: { setup: [], ready: [] },
      scenarios: [{ id: 'a', actions: [{ console: 'say', wait: 1 }] }],
    };
    expect(() => readScenarios(JSON.stringify(two))).toThrow(/a, action 1: exactly one/);
  });
});

describe('the reads', () => {
  it('asks the console for tests, counts and items, and the client for the rest', () => {
    expect(question({ test: 'if block 0 100 40 minecraft:stone' })).toBe(
      'execute if block 0 100 40 minecraft:stone',
    );
    expect(question({ count: '@e[type=minecraft:pig]', is: 2 })).toBe(
      'execute if entity @e[type=minecraft:pig]',
    );
    expect(question({ items: 'minecraft:bread', of: 'RpLife', is: 2 })).toBe(
      'clear RpLife minecraft:bread 0',
    );
    expect(question({ heard: 'Hi', by: 'RpLife' })).toBeUndefined();
  });

  it("reads the console's answers as the GameTest reads a command's result", () => {
    expect(answerNumber('Test passed')).toBe(1);
    expect(answerNumber('Test passed. Count: 2')).toBe(2);
    expect(answerNumber('Test passed, count: 3')).toBe(3);
    expect(answerNumber('Test failed')).toBe(0);
    expect(answerNumber('Found 2 matching item(s) on player RpLife')).toBe(2);
    expect(answerNumber('No items were found on player RpLife')).toBe(0);
    expect(answerNumber('No player was found')).toBe(-1);
    expect(answerNumber(undefined)).toBe(-1);
    expect(answerHolds({ test: 'if entity @a' }, 'Test passed. Count: 4')).toBe(true);
    expect(answerHolds({ test: 'if entity @a' }, 'Unknown scoreboard objective')).toBe(false);
    expect(answerHolds({ count: '@e', is: 0 }, 'Test failed')).toBe(true);
    expect(
      answerHolds({ items: 'x', of: 'p', is: 1 }, 'Found 2 matching item(s) on player p'),
    ).toBe(false);
  });

  it("judges a player's chat, titles and dialogs", () => {
    const heard = {
      chat: ['Welcome to the sample.', 'Points: 4, seconds left: .'],
      titles: ['Sample'],
      dialogs: 1,
    };
    expect(playerHolds({ heard: 'Points: 4', by: 'p' }, heard)).toBe(true);
    expect(playerHolds({ not_heard: 'Points: 0', by: 'p' }, heard)).toBe(true);
    expect(playerHolds({ title: 'Sample', by: 'p' }, heard)).toBe(true);
    expect(playerHolds({ dialogs: 2, by: 'p' }, heard)).toBe(false);
    expect(() => playerHolds({ by: 'p' }, heard)).toThrow(/none of test/);
    expect(
      describeRead({ count: '@e', is: 2, columns: ['paper'] }, 'Test passed. Count: 1', undefined),
    ).toBe('{"count":"@e","is":2} (was 1)');
    expect(describeRead({ heard: 'Hi', by: 'p' }, undefined, heard)).toContain('titles ["Sample"]');
  });
});

describe('the cost (ADR 0144 D13)', () => {
  const line =
    '[07:03:44 INFO]: [msm_sample_rules_paper] [msm_paper] msm_sample_rules_paper: rule scripts took 0.444 ms a tick on average and 21.143 ms at most, over 1339 ticks with work';

  it('reads the last cost line the host wrote', () => {
    expect(costOf(['x', line.replace('0.444', '9.000'), line])).toEqual({
      mean: 0.444,
      max: 21.143,
      ticks: 1339,
    });
    expect(costOf(['x'])).toBeUndefined();
  });

  it(`passes at most ${COST_LIMIT_MS} ms a tick, fails without the line, and has no row without the plugin`, () => {
    expect(costRows([line], true)[0]?.pass).toBe(true);
    expect(costRows([line.replace('0.444', '1.250')], true)[0]?.pass).toBe(false);
    expect(costRows([], true)[0]?.pass).toBe(false);
    expect(costRows([line], false)).toEqual([]);
  });

  it('is registered with its flat world and reads the cost after the stop', () => {
    const suite = CHECKS['sample-rules-paper'];
    expect(suite?.levelType).toBe(LEVEL_TYPE);
    expect(suite?.properties).toBe(PROPERTIES);
    expect(PROPERTIES.some((p) => p.startsWith('generator-settings={"layers"'))).toBe(true);
    expect(suite?.afterStop?.([line], true)).toHaveLength(1);
  });
});

/**
 * A console that answers each command from `answer` on the next game tick: every command sent
 * together is answered on one tick, and `time query gametime` says which.
 */
function fakeServer(answer: (command: string, tick: number) => string | undefined): {
  server: ServerConsole;
  sent: string[];
} {
  const lines: string[] = [];
  const sent: string[] = [];
  let tick = 100;
  const waiters: {
    pattern: LineMatcher;
    from: number;
    resolve: (l: string | undefined) => void;
  }[] = [];
  const push = (line: string) => {
    lines.push(line);
    for (const w of [...waiters]) {
      if (lines.length - 1 >= w.from && matchesLine(w.pattern, line)) {
        waiters.splice(waiters.indexOf(w), 1);
        w.resolve(line);
      }
    }
  };
  const server: ServerConsole = {
    lines,
    exited: new Promise(() => {}),
    kill: () => {},
    send(text) {
      tick++;
      for (const command of text.split('\n')) {
        sent.push(command);
        const a =
          command === 'time query gametime'
            ? `The game time is ${tick} tick(s)`
            : answer(command, tick);
        if (a !== undefined) push(`[00:00:00 INFO]: System chat: ${a}`);
      }
    },
    waitFor(pattern, from, seconds) {
      const earlier = lines.slice(from).find((l) => matchesLine(pattern, l));
      if (earlier !== undefined) return Promise.resolve(earlier);
      return new Promise((resolve) => {
        const w = { pattern, from, resolve };
        waiters.push(w);
        setTimeout(() => {
          if (waiters.includes(w)) {
            waiters.splice(waiters.indexOf(w), 1);
            resolve(undefined);
          }
        }, seconds * 1000);
      });
    },
  };
  return { server, sent };
}

function context(server: ServerConsole, rows: Row[]): CheckContext {
  return {
    commands: new Commands(server, 0.2),
    lines: () => server.lines,
    join: () => Promise.reject(new Error('no players here')),
    sleep: () => Promise.resolve(),
    bridge: false,
    report: (row) => rows.push(row),
  };
}

const small: ScenarioFile = {
  format: 1,
  namespace: 'msm_sample_rules_paper',
  world: { setup: ['forceload add 0 0'], ready: [{ test: 'if loaded 0 100 0' }] },
  scenarios: [
    {
      id: 'block-set',
      name: 'A block is set',
      columns: ['fabric', 'paper', 'datapack'],
      rules: ['x/y'],
      players: [],
      actions: [
        { console: 'setblock 0 100 0 minecraft:stone' },
        { console: 'say one tick with the line before' },
        { wait: 2 },
        {
          expect: [
            { test: 'if block 0 100 0 minecraft:stone' },
            { test: 'if block 0 100 0 minecraft:dirt', columns: ['fabric'] },
          ],
        },
      ],
      cleanup: ['setblock 0 100 0 minecraft:air'],
    },
    {
      id: 'never',
      name: 'A read that never holds',
      columns: ['datapack'],
      rules: ['x/z'],
      players: [],
      actions: [{ expect: [{ count: '@e[type=minecraft:pig]', is: 2 }], within: 3 }],
    },
    {
      id: 'fabric-only',
      name: 'Not this column',
      columns: ['fabric'],
      rules: ['x/w'],
      players: [],
      actions: [{ console: 'kill @a' }],
    },
  ],
  not_played: [],
};

describe('a run against a console', () => {
  it("plays the column's scenarios: one tick for console actions in a row, a row a scenario", async () => {
    const { server, sent } = fakeServer((command) => {
      if (command.startsWith('execute if entity @e[type=minecraft:pig]'))
        return 'Test passed. Count: 1';
      if (command.startsWith('execute ')) return 'Test passed';
      return 'Done';
    });
    const rows: Row[] = [];
    const out = await sampleRulesPaper(context(server, rows), small);
    expect(out).toEqual(rows);
    expect(out.map((r) => [r.name, r.pass])).toEqual([
      ['the world is ready', true],
      ['block-set', true],
      ['never', false],
      ['1 of 2 scenarios green in the datapack column', null],
    ]);
    expect(out[2]?.detail).toMatch(
      /^action 1: not within 3 ticks: \{"count":"@e\[type=minecraft:pig\]","is":2\} \(was 1\)$/,
    );
    // The two console actions went in one write, before the time query.
    const i = sent.indexOf('setblock 0 100 0 minecraft:stone');
    expect(sent.slice(i, i + 3)).toEqual([
      'setblock 0 100 0 minecraft:stone',
      'say one tick with the line before',
      'time query gametime',
    ]);
    // The read of another column was not asked; the cleanup ran; the fabric scenario did not.
    expect(sent).not.toContain('execute if block 0 100 0 minecraft:dirt');
    expect(sent).toContain('setblock 0 100 0 minecraft:air');
    expect(sent).not.toContain('kill @a');
  });
});
