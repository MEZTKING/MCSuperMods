/**
 * The findings of ADR 0154 D3 (B1289): for each, one made-up function that triggers it and one
 * that must not; limits from the target's game rule defaults, or known only in Minecraft.
 */
import type { Target } from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import {
  BLOCK_MODIFICATIONS_RULE,
  MAX_SEQUENCE_RULE,
  PERF_FINDING_IDS,
  type PerfFinding,
  type PerfFindingId,
  perfLimits,
  readPerformance,
} from '../../src/index.js';
import { targetsWith, targetsWithout } from '../targets-with.js';
import { files, loads, NO_DEFAULTS, ticks, WITH_DEFAULTS } from './made-up.js';

// B1375c: the limits come from the game rule defaults, which an older target leaves out.
const gameRuleDefaultsOf = (target: Target): unknown => target.gameRules?.defaults;
const targets = await targetsWith(gameRuleDefaultsOf);

function found(
  entries: Readonly<Record<string, string | object>>,
  id: PerfFindingId,
  target = WITH_DEFAULTS,
): PerfFinding[] {
  return readPerformance(files(entries), target).findings.filter((one) => one.id === id);
}

describe('limits', () => {
  it('come from each built-in target’s game rule defaults', () => {
    for (const target of targets) {
      const limits = perfLimits(target as Target);
      expect(limits.unknown).toEqual([]);
      expect(limits.maxBlockModifications).toBe(
        target.gameRules?.defaults?.[BLOCK_MODIFICATIONS_RULE],
      );
      expect(limits.maxCommandSequenceLength).toBe(target.gameRules?.defaults?.[MAX_SEQUENCE_RULE]);
    }
  });

  it('are known only in Minecraft on a target without defaults, and the checks that need them wait', () => {
    expect(perfLimits(NO_DEFAULTS).unknown).toEqual([BLOCK_MODIFICATIONS_RULE, MAX_SEQUENCE_RULE]);
    const entries = { ...ticks('ns:t'), 'ns:t': 'fill 0 0 0 99 99 99 stone' };
    expect(found(entries, 'perf.big-fill', NO_DEFAULTS)).toEqual([]);
    expect(found(entries, 'perf.big-fill')).toHaveLength(1);
  });

  it('are known only in Minecraft on a built-in target without defaults (B1375c)', async () => {
    const entries = files({ 'ns:t': 'fill 0 0 0 99 99 99 stone' });
    for (const target of await targetsWithout(gameRuleDefaultsOf)) {
      expect(perfLimits(target).unknown, target.id).toEqual([
        BLOCK_MODIFICATIONS_RULE,
        MAX_SEQUENCE_RULE,
      ]);
      expect(readPerformance(entries, target).findings.map((one) => one.id)).toEqual([]);
    }
  });

  it('read a real target the same as the made-up one', () => {
    const entries = files({ 'ns:t': 'fill 0 0 0 99 99 99 stone' });
    for (const target of targets) {
      const reading = readPerformance(entries, target as Target);
      expect(reading.findings.map((one) => one.id)).toEqual(['perf.big-fill']);
    }
  });
});

describe('each finding', () => {
  it('perf.all-entities: an unnarrowed @e every tick, not a named kind, not a once-run function', () => {
    const hits = found(
      { ...ticks('ns:t'), 'ns:t': 'kill @e[type=!player]\ntp @e[type=pig] 0 0 0' },
      'perf.all-entities',
    );
    expect(hits.map((one) => [one.line, one.level, one.rate])).toEqual([[1, 'busy', 'every-tick']]);
    expect(hits[0]?.names).toEqual({ selector: '@e[type=!player]', kind: 'minecraft:pig' });
    expect(found({ ...loads('ns:l'), 'ns:l': 'kill @e' }, 'perf.all-entities')).toEqual([]);
    expect(
      found({ ...ticks('ns:t'), 'ns:t': 'kill @e[distance=..5]' }, 'perf.all-entities'),
    ).toEqual([]);
  });

  it('perf.entities-squared: every one against every one, on the line or through a call', () => {
    const line = found(
      { ...ticks('ns:t'), 'ns:t': 'execute as @e at @s if entity @e[distance=..3] run say near' },
      'perf.entities-squared',
    );
    expect(line.map((one) => [one.line, one.level])).toEqual([[1, 'heavy']]);
    expect(line[0]?.names).toEqual({ outer: '@e', inner: '@e[distance=..3]' });
    const call = found(
      {
        ...loads('ns:l'),
        'ns:l': 'execute as @e[type=zombie] run function ns:each',
        'ns:each': 'execute at @s if entity @e[distance=..2] run say crowded',
      },
      'perf.entities-squared',
    );
    expect(call.map((one) => [one.function, one.level])).toEqual([['ns:each', 'busy']]);
    expect(
      found(
        {
          ...ticks('ns:t'),
          'ns:t': 'execute as @e[tag=few] at @s if entity @e[distance=..3] run say x',
        },
        'perf.entities-squared',
      ),
    ).toEqual([]);
    expect(
      found(
        { ...ticks('ns:t'), 'ns:t': 'execute if entity @e[distance=..3] as @e run say x' },
        'perf.entities-squared',
      ),
    ).toEqual([]);
  });

  it('perf.execute-as-all: execute as @e with no limit every tick, not with a limit', () => {
    expect(
      found(
        {
          ...ticks('ns:t'),
          'ns:t': 'execute as @e[type=pig] at @s run particle minecraft:heart ~ ~1 ~',
        },
        'perf.execute-as-all',
      ),
    ).toHaveLength(1);
    expect(
      found(
        { ...ticks('ns:t'), 'ns:t': 'execute as @e[type=pig,limit=5] run say oink' },
        'perf.execute-as-all',
      ),
    ).toEqual([]);
  });

  it('perf.big-fill: over a tenth of the limit is busy, over the limit heavy, a small one nothing', () => {
    const hits = found(
      {
        'ns:a': [
          'fill 0 0 0 19 19 19 stone',
          'fill 0 0 0 99 99 99 stone',
          'fill ~-10 ~ ~-10 ~10 ~10 ~10 air',
        ].join('\n'),
      },
      'perf.big-fill',
    );
    expect(hits.map((one) => [one.line, one.level, one.numbers.blocks])).toEqual([
      [1, 'busy', 8000],
      [2, 'heavy', 1_000_000],
      [3, 'busy', 4851],
    ]);
    expect(hits[1]?.numbers.limit).toBe(32_768);
    expect(
      found({ 'ns:a': 'fill 0 0 0 9 9 9 stone\nclone 0 0 0 9 9 9 20 0 0' }, 'perf.big-fill'),
    ).toEqual([]);
  });

  it('perf.recursion: a cycle without a condition, not one with', () => {
    const hits = found({ 'ns:a': 'function ns:b', 'ns:b': 'function ns:a' }, 'perf.recursion');
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatchObject({
      function: 'ns:a',
      line: 1,
      level: 'heavy',
      functions: ['ns:a', 'ns:b'],
    });
    expect(
      found({ 'ns:a': 'execute if score #n x matches ..9 run function ns:a' }, 'perf.recursion'),
    ).toEqual([]);
    expect(found({ 'ns:a': 'return 0\nfunction ns:a' }, 'perf.recursion')).toEqual([]);
  });

  it('perf.schedule-every-tick: a one-tick wait that starts itself again, not a longer one', () => {
    const hits = found(
      {
        ...loads('ns:l'),
        'ns:l': 'function ns:loop',
        'ns:loop': 'say x\nschedule function ns:loop 1t',
      },
      'perf.schedule-every-tick',
    );
    expect(hits.map((one) => [one.function, one.line, one.numbers.delay])).toEqual([
      ['ns:loop', 2, 1],
    ]);
    expect(
      found(
        { ...ticks('ns:t'), 'ns:t': 'schedule function ns:later 1t', 'ns:later': 'say x' },
        'perf.schedule-every-tick',
      ),
    ).toHaveLength(1);
    expect(
      found(
        {
          ...loads('ns:l'),
          'ns:l': 'function ns:loop',
          'ns:loop': 'schedule function ns:loop 20t',
        },
        'perf.schedule-every-tick',
      ),
    ).toEqual([]);
  });

  it('perf.nbt-every-tick: entity NBT every tick, not a score', () => {
    const hits = found(
      {
        ...ticks('ns:t'),
        'ns:t': [
          'execute as @a if data entity @s SelectedItem run say holding',
          'data get entity @e[type=pig,limit=1] Health',
          'kill @e[type=item,nbt={Age:100s}]',
          'execute as @e[type=pig] run data get entity @s Health',
          'data get entity @e[type=pig] Health',
        ].join('\n'),
      },
      'perf.nbt-every-tick',
    );
    // Line 5 is one the game would not read (`data get entity` takes one entity).
    expect(hits.map((one) => [one.line, one.level])).toEqual([
      [1, 'busy'],
      [2, 'busy'],
      [3, 'heavy'],
      [4, 'heavy'],
    ]);
    expect(
      found(
        { ...ticks('ns:t'), 'ns:t': 'execute if score @s x matches 1 run say x' },
        'perf.nbt-every-tick',
      ),
    ).toEqual([]);
  });

  it('perf.macro-every-tick: a macro function called every tick, not from load', () => {
    const macro = { 'ns:m': '$say $(a)' };
    expect(
      found(
        { ...ticks('ns:t'), ...macro, 'ns:t': 'function ns:m {a: 1}' },
        'perf.macro-every-tick',
      )[0],
    ).toMatchObject({ function: 'ns:t', line: 1, names: { called: 'ns:m' } });
    expect(
      found(
        { ...loads('ns:l'), ...macro, 'ns:l': 'function ns:m {a: 1}' },
        'perf.macro-every-tick',
      ),
    ).toEqual([]);
  });

  it('perf.long-tick: a tick function past 1,000 commands, with its biggest line, not a short one', () => {
    const many = (n: number): string => Array.from({ length: n }, (_, i) => `say ${i}`).join('\n');
    const hits = found(
      { ...ticks('ns:t'), 'ns:t': 'say start\nfunction ns:big', 'ns:big': many(1200) },
      'perf.long-tick',
    );
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatchObject({
      line: 2,
      level: 'busy',
      numbers: { commands: 1202, lineCommands: 1201 },
    });
    expect(
      found({ ...ticks('ns:t'), 'ns:t': 'function ns:big', 'ns:big': many(500) }, 'perf.long-tick'),
    ).toEqual([]);
  });

  it('perf.over-limit: a run past the game’s sequence length, not one under it', () => {
    const fan = (depth: number): Record<string, string> => {
      const out: Record<string, string> = {};
      for (let level = 0; level < depth; level += 1) {
        out[`ns:f${level}`] = Array.from({ length: 10 }, () => `function ns:f${level + 1}`).join(
          '\n',
        );
      }
      out[`ns:f${depth}`] = Array.from({ length: 10 }, (_, i) => `say ${i}`).join('\n');
      return out;
    };
    const hits = found({ ...loads('ns:f0'), ...fan(4) }, 'perf.over-limit');
    expect(hits.map((one) => [one.function, one.numbers.commands, one.numbers.limit])).toEqual([
      ['ns:f0', 111_110, 65_536],
    ]);
    expect(found({ ...loads('ns:f0'), ...fan(3) }, 'perf.over-limit')).toEqual([]);
    expect(found({ ...loads('ns:f0'), ...fan(4) }, 'perf.over-limit', NO_DEFAULTS)).toEqual([]);
  });

  it('perf.load-heavy: a big fill or many forceloaded chunks at load, not a small forceload', () => {
    const hits = found(
      {
        ...loads('ns:l'),
        'ns:l': 'fill 0 0 0 19 19 19 stone\nforceload add 0 0 2000 2000\nforceload add 0 0',
      },
      'perf.load-heavy',
    );
    expect(hits.map((one) => [one.line, one.numbers])).toEqual([
      [1, { blocks: 8000, limit: 32_768 }],
      [2, { chunks: 126 * 126 }],
    ]);
    // At load a big fill is load-heavy rather than big-fill, unless the game refuses it.
    expect(
      found({ ...loads('ns:l'), 'ns:l': 'fill 0 0 0 19 19 19 stone' }, 'perf.big-fill'),
    ).toEqual([]);
    expect(
      found({ ...ticks('ns:t'), 'ns:t': 'forceload add 0 0 2000 2000' }, 'perf.load-heavy'),
    ).toEqual([]);
    // Run at load and every tick: judged as every tick.
    expect(
      found(
        { ...loads('ns:both'), ...ticks('ns:both'), 'ns:both': 'fill 0 0 0 19 19 19 stone' },
        'perf.big-fill',
      ),
    ).toHaveLength(1);
  });
});

describe('the list', () => {
  it('keeps keys from ids, sorts by function, line and id, and finds nothing in a light function', () => {
    const { findings } = readPerformance(
      files({ ...ticks('ns:t'), 'ns:t': 'execute as @e at @s if entity @e run kill @e' }),
      WITH_DEFAULTS,
    );
    expect(findings.map((one) => one.id)).toEqual([
      'perf.all-entities',
      'perf.entities-squared',
      'perf.execute-as-all',
    ]);
    for (const one of findings) {
      expect(one.words).toBe(`${one.id}.words`);
      expect(one.suggestion).toBe(`${one.id}.suggestion`);
      expect(PERF_FINDING_IDS).toContain(one.id);
    }
    expect(
      readPerformance(
        files({ ...ticks('ns:t'), 'ns:t': 'scoreboard players add @a x 1' }),
        WITH_DEFAULTS,
      ).findings,
    ).toEqual([]);
  });
});
