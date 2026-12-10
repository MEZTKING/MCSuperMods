/** Reading the lines (B1289, ADR 0154 D3): each line's shape, from MSM's own made-up functions. */
import { describe, expect, it } from 'vitest';
import {
  commandTokens,
  findsMany,
  looksAtAll,
  readPerfFunctions,
  readPerfLine,
  readPerfSelector,
  scheduleDelay,
} from '../../src/index.js';
import { files, NO_DEFAULTS } from './made-up.js';

describe('tokens and selectors', () => {
  it('keeps selectors, NBT and quoted text whole', () => {
    expect(
      commandTokens('execute as @e[type=zombie, distance=..3] run say "a b" {x: 1, y: [2, 3]}'),
    ).toEqual([
      'execute',
      'as',
      '@e[type=zombie, distance=..3]',
      'run',
      'say',
      '"a b"',
      '{x: 1, y: [2, 3]}',
    ]);
  });

  it('reads a selector with its arguments and negations', () => {
    const one = readPerfSelector('@e[type=!player,tag=boss,nbt={OnGround:1b}]');
    expect(one.kind).toBe('e');
    expect(one.arguments).toEqual([
      { key: 'type', value: 'player', not: true },
      { key: 'tag', value: 'boss', not: false },
      { key: 'nbt', value: '{OnGround:1b}', not: false },
    ]);
    expect(readPerfSelector('Steve').kind).toBe('name');
  });

  it('tells an unnarrowed @e from a narrowed one', () => {
    expect(looksAtAll(readPerfSelector('@e'))).toBe(true);
    expect(looksAtAll(readPerfSelector('@e[type=!pig]'))).toBe(true);
    expect(looksAtAll(readPerfSelector('@e[type=pig]'))).toBe(false);
    expect(looksAtAll(readPerfSelector('@e[x=0,dx=5]'))).toBe(false);
    expect(findsMany(readPerfSelector('@e[distance=..3]'))).toBe(true);
    expect(findsMany(readPerfSelector('@e[limit=1]'))).toBe(false);
    expect(findsMany(readPerfSelector('@a'))).toBe(false);
  });

  it('reads schedule times in ticks', () => {
    expect(scheduleDelay('1t')).toBe(1);
    expect(scheduleDelay('5')).toBe(5);
    expect(scheduleDelay('1s')).toBe(20);
    expect(scheduleDelay('0.5s')).toBe(10);
    expect(scheduleDelay('1d')).toBe(24_000);
    expect(scheduleDelay('$(wait)')).toBeUndefined();
  });
});

describe('lines', () => {
  it('reads execute scopes in order and the condition after them', () => {
    const line = readPerfLine(
      'execute as @e at @s if entity @e[distance=..3] run kill @s',
      1,
      false,
    );
    expect(line.reads).toBe('runs');
    expect(line.command).toBe('kill');
    expect(line.scopes.map((one) => `${one.role} ${one.selector.text}`)).toEqual([
      'as @e',
      'at @s',
    ]);
    expect(line.selectors.map((one) => `${one.role} ${one.selector.text}`)).toEqual([
      'as @e',
      'at @s',
      'condition @e[distance=..3]',
      'target @s',
    ]);
    expect(line.conditions).toBe(1);
    expect(line.guarded).toBe(true);
  });

  it('reads calls: plain, through execute, a tag, with arguments and as a condition', () => {
    expect(readPerfLine('function ns:a', 1, false).calls).toEqual([
      { id: 'ns:a', tag: false, withArguments: false, asCondition: false },
    ]);
    expect(readPerfLine('execute as @a run function #ns:all', 1, false).calls[0]).toMatchObject({
      id: '#ns:all',
      tag: true,
    });
    expect(readPerfLine('function ns:m {a: 1}', 1, false).calls[0]?.withArguments).toBe(true);
    expect(readPerfLine('function ns:m with storage ns:s', 1, false).calls[0]?.withArguments).toBe(
      true,
    );
    expect(
      readPerfLine('execute if function ns:test run say yes', 1, false).calls[0],
    ).toMatchObject({ id: 'ns:test', asCondition: true });
  });

  it('reads schedules with their delay, and clears', () => {
    expect(readPerfLine('schedule function ns:later 2s replace', 1, false).schedules).toEqual([
      { id: 'ns:later', tag: false, delay: 40, clear: false },
    ]);
    expect(readPerfLine('schedule clear ns:later', 1, false).schedules[0]?.clear).toBe(true);
  });

  it('measures fills and clones whose corners are both fixed or both relative', () => {
    expect(readPerfLine('fill 0 0 0 9 9 9 stone', 1, false).blocks).toEqual([
      { command: 'fill', volume: 1000 },
    ]);
    expect(readPerfLine('fill ~-2 ~ ~-2 ~2 ~1 ~2 air', 1, false).blocks[0]?.volume).toBe(50);
    expect(readPerfLine('fill ~ 0 ~ 5 5 5 air', 1, false).blocks[0]?.volume).toBeUndefined();
    expect(readPerfLine('clone 0 0 0 3 3 3 10 0 0', 1, false).blocks[0]?.volume).toBe(64);
    expect(readPerfLine('setblock 0 0 0 stone', 1, false).blocks[0]?.volume).toBe(1);
  });

  it('reads entity NBT reads in data, in execute and in a selector', () => {
    expect(readPerfLine('data get entity @e[type=pig,limit=1] Health', 1, false).nbt).toMatchObject(
      [{ form: 'data', selector: { kind: 'e' } }],
    );
    expect(
      readPerfLine('execute if data entity @a[limit=1] SelectedItem run say x', 1, false).nbt[0]
        ?.form,
    ).toBe('execute');
    expect(readPerfLine('kill @e[nbt={OnGround:1b}]', 1, false).nbt[0]?.form).toBe('selector');
    expect(readPerfLine('data get storage ns:s value', 1, false).nbt).toEqual([]);
  });

  it('counts the chunks a forceload asks for', () => {
    expect(readPerfLine('forceload add 0 0 31 31', 1, false).forceload).toEqual({ chunks: 4 });
    expect(readPerfLine('forceload add 0 0', 1, false).forceload).toEqual({ chunks: 1 });
  });

  it('reads return: always, under a condition, and return run', () => {
    expect(readPerfLine('return 1', 1, false).returns).toBe('always');
    expect(readPerfLine('execute if score @s x matches 1.. run return 0', 1, false).returns).toBe(
      'conditional',
    );
    const run = readPerfLine('return run function ns:a', 1, false);
    expect(run.returns).toBe('always');
    expect(run.calls[0]?.id).toBe('ns:a');
  });

  it('keeps the engine reading: a line the game would not read has no shape', () => {
    const bad = readPerfLine('kill @e[limit=0]', 1, false);
    expect(bad.reads).toBe('error');
    expect(bad.selectors).toEqual([]);
    expect(readPerfLine('perf start', 1, false).reads).toBe('game');
  });

  it('reads a macro line, its call named at the time left open', () => {
    const line = readPerfLine('function $(next)', 1, true);
    expect(line.macro).toBe(true);
    expect(line.calls[0]?.id).toBeUndefined();
  });
});

describe('functions', () => {
  it('reads every function, guards calls below a conditional return, and stops at a return', () => {
    const read = readPerfFunctions(
      files({
        'ns:a': [
          'function ns:b',
          'execute if score @s x matches 1.. run return 0',
          'function ns:c',
          'return 1',
          'function ns:d',
          'kill @e[type=zombie]',
          'kill @e[type=minecraft:skeleton]',
        ].join('\n'),
        'ns:b': '$say $(x)',
      }),
      NO_DEFAULTS,
    );
    const a = read.get('ns:a');
    expect(a?.lines.map((one) => [one.line, one.guarded, one.reachable])).toEqual([
      [1, false, true],
      [2, true, true],
      [3, true, true],
      [4, true, true],
      [5, true, false],
      [6, true, false],
      [7, true, false],
    ]);
    // Kinds named on unreachable lines do not count.
    expect(a?.kinds).toEqual([]);
    expect(read.get('ns:b')?.macro).toBe(true);
  });

  it('lists the kinds a function names', () => {
    const read = readPerfFunctions(
      files({ 'ns:a': 'kill @e[type=zombie]\ntp @e[type=!player] 0 0 0\nkill @e[type=#ns:x]' }),
      NO_DEFAULTS,
    );
    expect(read.get('ns:a')?.kinds).toEqual(['minecraft:zombie']);
  });
});
