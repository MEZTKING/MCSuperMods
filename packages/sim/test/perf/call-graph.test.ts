/** What starts each function, the graph, cycles and the worst case (B1289, ADR 0154 D2, D3). */
import { describe, expect, it } from 'vitest';
import { readPerformance, stronglyConnected } from '../../src/index.js';
import { files, loads, NO_DEFAULTS, tag, ticks } from './made-up.js';

describe('starters and rates', () => {
  it('runs a tag of tick functions, through a tag that names a tag, every tick', () => {
    const { graph } = readPerformance(
      files({
        ...ticks('#ns:ticks'),
        [tag('ns:ticks')]: { values: ['ns:a', 'ns:b'] },
        'ns:a': 'function ns:c',
        'ns:b': 'say b',
        'ns:c': 'say c',
      }),
      NO_DEFAULTS,
    );
    expect(graph.rates.get('ns:a')).toBe('every-tick');
    expect(graph.rates.get('ns:b')).toBe('every-tick');
    expect(graph.rates.get('ns:c')).toBe('every-tick');
    expect(graph.starters.get('ns:a')).toEqual([{ kind: 'tick', tag: '#minecraft:tick' }]);
    expect(graph.starters.get('ns:c')).toEqual([{ kind: 'call', from: 'ns:a', line: 1 }]);
  });

  it('names rewards, enchantment effects and dialog actions, and what nothing starts', () => {
    const { graph } = readPerformance(
      files({
        'data/ns/advancement/won.json': { criteria: {}, rewards: { function: 'ns:reward' } },
        'data/ns/enchantment/glow.json': {
          effects: {
            'minecraft:tick': [{ effect: { type: 'minecraft:run_function', function: 'ns:worn' } }],
            'minecraft:post_attack': [
              {
                effect: { type: 'minecraft:run_function', function: 'ns:hit' },
                enchanted: 'attacker',
              },
            ],
          },
        },
        'data/ns/dialog/menu.json': {
          type: 'minecraft:notice',
          action: {
            label: 'Go',
            action: { type: 'minecraft:run_command', command: '/function ns:go' },
          },
        },
        'ns:reward': 'say well done',
        'ns:worn': 'particle minecraft:glow ~ ~ ~',
        'ns:hit': 'say hit',
        'ns:go': 'say go',
        'ns:alone': 'say nobody runs me',
      }),
      NO_DEFAULTS,
    );
    expect(graph.starters.get('ns:reward')).toEqual([{ kind: 'reward', advancement: 'ns:won' }]);
    expect(graph.rates.get('ns:reward')).toBe('once');
    expect(graph.rates.get('ns:worn')).toBe('every-tick');
    expect(graph.rates.get('ns:hit')).toBe('once');
    expect(graph.starters.get('ns:go')).toEqual([{ kind: 'dialog', dialog: 'ns:menu' }]);
    expect(graph.starters.get('ns:alone')).toEqual([]);
    expect(graph.rates.get('ns:alone')).toBe('nothing');
  });

  it('makes a function that schedules itself run often, and a schedule from a tick function too', () => {
    const { graph } = readPerformance(
      files({
        ...loads('ns:start'),
        ...ticks('ns:tick'),
        'ns:start': 'function ns:loop',
        'ns:loop': 'say again\nschedule function ns:loop 5s',
        'ns:tick': 'schedule function ns:later 1t',
        'ns:later': 'say later',
        'ns:once': 'say once',
        'ns:unused': 'schedule function ns:once 10t',
      }),
      NO_DEFAULTS,
    );
    expect(graph.rates.get('ns:start')).toBe('once');
    expect(graph.rates.get('ns:loop')).toBe('often');
    expect(graph.rates.get('ns:later')).toBe('often');
    // Nothing starts ns:unused, so nothing starts what it schedules.
    expect(graph.rates.get('ns:once')).toBe('nothing');
    expect(graph.starters.get('ns:later')).toEqual([
      { kind: 'schedule', from: 'ns:tick', line: 1, delay: 1 },
    ]);
  });

  it('lists calls to functions the project does not have', () => {
    const { graph } = readPerformance(
      files({ 'ns:a': 'function ns:gone\nfunction #ns:none' }),
      NO_DEFAULTS,
    );
    expect(graph.missing).toEqual([
      { from: 'ns:a', line: 1, id: 'ns:gone' },
      { from: 'ns:a', line: 2, id: '#ns:none' },
    ]);
  });
});

describe('cycles', () => {
  it('marks a cycle with no condition', () => {
    const { graph } = readPerformance(
      files({ 'ns:a': 'say a\nfunction ns:b', 'ns:b': 'function ns:a' }),
      NO_DEFAULTS,
    );
    expect(graph.cycles).toEqual([
      {
        functions: ['ns:a', 'ns:b'],
        conditional: false,
        calls: [
          { function: 'ns:a', line: 2 },
          { function: 'ns:b', line: 1 },
        ],
      },
    ]);
  });

  it('marks a cycle with a condition as one that can stop', () => {
    const { graph } = readPerformance(
      files({
        'ns:count':
          'scoreboard players add #n x 1\nexecute if score #n x matches ..9 run function ns:count',
        'ns:guard': 'execute if score #n x matches 10.. run return 0\nfunction ns:guard',
      }),
      NO_DEFAULTS,
    );
    expect(graph.cycles.map((one) => [one.functions, one.conditional])).toEqual([
      [['ns:count'], true],
      [['ns:guard'], true],
    ]);
  });

  it('finds the components of a long chain without recursion', () => {
    const n = 50_000;
    const next = (node: string): string[] => {
      const i = Number(node);
      return i + 1 < n ? [String(i + 1)] : ['0'];
    };
    const components = stronglyConnected(['0'], next);
    expect(components).toHaveLength(1);
    expect(components[0]).toHaveLength(n);
  });
});

describe('worst case', () => {
  it('adds each call line to the callee, counts a loop once and marks it', () => {
    const { graph } = readPerformance(
      files({
        ...ticks('ns:tick'),
        'ns:tick':
          'say a\nfunction ns:three\nfunction ns:three\nexecute as @e run function ns:loop',
        'ns:three': 'say 1\nsay 2\nsay 3',
        'ns:loop': 'say loop\nexecute if score #n x matches 1.. run function ns:loop',
      }),
      NO_DEFAULTS,
    );
    const tick = graph.costs.get('ns:tick');
    // 1 + (1 + 3) + (1 + 3) + (1 + 2)
    expect(tick).toMatchObject({ commands: 12, loop: true, perEntity: true });
    expect(tick?.biggestLine).toBe(2);
    expect(graph.costs.get('ns:three')).toMatchObject({
      commands: 3,
      loop: false,
      perEntity: false,
    });
    expect(graph.underMany.has('ns:loop')).toBe(true);
  });

  it('sums the blocks of known fills and says when a size is not known', () => {
    const { graph } = readPerformance(
      files({
        'ns:a': 'fill 0 0 0 1 1 1 stone\nfunction ns:b',
        'ns:b': 'place template ns:house ~ ~ ~',
      }),
      NO_DEFAULTS,
    );
    expect(graph.costs.get('ns:a')).toMatchObject({ blocks: 8, blocksUnknown: true });
  });
});
