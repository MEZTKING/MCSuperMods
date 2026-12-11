/**
 * Light, Busy and Heavy (ADR 0154 D5, B1290): the units of each counted piece of work and the
 * thresholds from B1288's measurements, and the levels a run gives a function and the mod.
 */
import { describe, expect, it } from 'vitest';
import {
  higherLevel,
  measureRun,
  PERF_BUSY_MAX_UNITS,
  PERF_LIGHT_MAX_UNITS,
  PERF_UNITS,
  type PerfUnitCounts,
  perfLevel,
  perfUnits,
} from '../../src/index.js';
import { loads, ticks } from './made-up.js';
import { modFiles, runTarget } from './meter-helpers.js';

const NONE: PerfUnitCounts = {
  commands: 0,
  notRun: 0,
  looks: 0,
  selected: 0,
  nbtReads: 0,
  playerNbtReads: 0,
  blocks: 0,
  blocksCounted: 0,
  macroNew: 0,
  macroRepeat: 0,
};

describe('units and levels', () => {
  it('weighs each piece of work by the spike’s measurements', () => {
    expect(PERF_UNITS).toEqual({
      command: 1,
      look: 0.05,
      selected: 0.5,
      nbtRead: 5,
      playerNbtRead: 25,
      block: 10,
      macroNew: 10,
      macroRepeat: 0.5,
    });
    expect(
      perfUnits({
        commands: 100,
        notRun: 2,
        looks: 200,
        selected: 40,
        nbtReads: 3,
        playerNbtReads: 1,
        blocks: 5,
        blocksCounted: 1,
        macroNew: 2,
        macroRepeat: 4,
      }),
    ).toBe(102 + 10 + 20 + 15 + 25 + 60 + 20 + 2);
  });

  it('has Light up to 1,500 units a tick, Busy up to 15,000, Heavy above or at the limit', () => {
    expect(PERF_LIGHT_MAX_UNITS).toBe(1_500);
    expect(PERF_BUSY_MAX_UNITS).toBe(15_000);
    expect(perfLevel(0)).toBe('light');
    expect(perfLevel(1_500)).toBe('light');
    expect(perfLevel(1_501)).toBe('busy');
    expect(perfLevel(15_000)).toBe('busy');
    expect(perfLevel(15_001)).toBe('heavy');
    expect(perfLevel(10, true)).toBe('heavy');
    expect(perfUnits(NONE)).toBe(0);
    expect(higherLevel('light', 'busy')).toBe('busy');
    expect(higherLevel('heavy', 'busy')).toBe('heavy');
  });

  it('gives each function and the mod the level of its worst tick, and the load its own', () => {
    // ns:steady: 10 commands a tick (Light). ns:spike: a fill of 8 by 8 by 4 = 256 blocks every
    // 5 ticks (2,560 units and its line: Busy). The load fills 16 by 16 by 16 = 4,096 blocks
    // twice (81,920 units and two lines: Heavy).
    const result = measureRun(
      modFiles({
        'ns:load': [
          'scoreboard objectives add x dummy',
          'fill 0 0 0 15 15 15 test:cube',
          'fill 0 0 0 15 15 15 air',
        ].join('\n'),
        'ns:steady': Array.from({ length: 10 }, () => 'scoreboard players add #s x 1').join('\n'),
        'ns:tick': [
          'scoreboard players add #t x 1',
          'execute if score #t x matches 5 run function ns:spike',
          'execute if score #t x matches 5.. run scoreboard players set #t x 0',
        ].join('\n'),
        'ns:spike': 'fill 20 0 20 27 3 27 test:cube\nfill 20 0 20 27 3 27 air',
        ...loads('ns:load'),
        ...ticks('ns:steady', 'ns:tick'),
      }),
      runTarget(),
      { kind: 'empty' },
      { ticks: 20 },
    );
    const level = (id: string) => result.meter.functions.find((one) => one.id === id)?.level;
    expect(level('ns:steady')).toBe('light');
    expect(level('ns:tick')).toBe('light');
    expect(level('ns:spike')).toBe('busy');
    const spike = result.meter.functions.find((one) => one.id === 'ns:spike');
    expect(spike?.worstUnits).toBe(2 + 2 * 256 * 10);
    expect(spike?.ticksRan).toBe(4);
    expect(result.meter.load.units).toBe(3 + 2 * 4_096 * 10);
    expect(result.meter.load.level).toBe('heavy');
    // The mod's worst tick: the spike with the two tick functions' lines.
    expect(result.meter.mod.worstUnits).toBe(2 + 2 * 256 * 10 + 10 + 3);
    expect(result.meter.mod.level).toBe('busy');
    expect(result.meter.functions[0]?.id).toBe('ns:spike');
  });
});
