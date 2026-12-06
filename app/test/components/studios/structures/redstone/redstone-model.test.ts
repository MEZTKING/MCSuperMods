/**
 * B906: the model of redstone in a building: its parts and settings in plain words, one block's
 * state written back into the template, the run in its own silent area (placed at once and
 * settled, levers, buttons and plates used by hand, the switched sources kept after an edit) and
 * what powers what.
 */
import type { Json } from '@msm/core';
import { describe, expect, it } from 'vitest';
import {
  hasRedstone,
  linkSentence,
  onlyInMinecraftLines,
  placeSentence,
  RedstoneRun,
  redstonePartsOf,
  settingsOf,
  templateBlocksOf,
  whatPowersWhat,
  withBlockState,
  withProperty,
} from '../../../../../src/renderer/src/studios/structures/redstone-model';
import {
  facts,
  leverAndLamp,
  leverRepeaterLamp,
  noRedstone,
  plateAndLamp,
  template,
} from './builds';

const lit = (run: RedstoneRun, pos: readonly [number, number, number]): boolean =>
  run.stateAt(pos)?.properties.lit === 'true';

/** Ticks until the lamp at `pos` lights, at most `limit`. */
function ticksUntilLit(run: RedstoneRun, pos: readonly [number, number, number], limit = 40) {
  for (let tick = 0; tick <= limit; tick++) {
    if (lit(run, pos)) return tick;
    run.step();
  }
  return -1;
}

describe('redstone in a building', () => {
  it('lists the parts with their settings in plain words', () => {
    const parts = redstonePartsOf(leverRepeaterLamp(2), facts);
    expect(parts.map((part) => part.family)).toEqual(['lever', 'dust', 'repeater', 'dust', 'lamp']);
    const repeater = parts[2];
    if (repeater === undefined) throw new Error('No repeater');
    const settings = settingsOf(repeater, facts);
    const delay = settings.find((setting) => setting.property === 'delay');
    expect(delay?.value).toBe('2');
    expect(delay?.choices.map((choice) => choice.words)).toEqual([
      'Waits 2 ticks',
      'Waits 4 ticks',
      'Waits 6 ticks',
      'Waits 8 ticks',
    ]);
    expect(settings.find((setting) => setting.property === 'facing')?.choices[0]?.words).toBe(
      'To the south',
    );
    expect(hasRedstone(leverAndLamp(), facts)).toBe(true);
    expect(hasRedstone(noRedstone(), facts)).toBe(false);
    expect(hasRedstone(leverAndLamp(), undefined)).toBe(false);
  });

  it('says what happens only in Minecraft and when a build works by place', () => {
    const data = template(
      [2, 1, 1],
      [
        [0, 0, 0, 'minecraft:daylight_detector[inverted=false,power=0]'],
        [1, 0, 0, 'minecraft:note_block[instrument=harp,note=0,powered=false]'],
      ],
    );
    const parts = redstonePartsOf(data, facts);
    expect(placeSentence(parts)).toMatch(/^Works differently by place in Minecraft/);
    const lines = onlyInMinecraftLines(parts);
    expect(lines).toHaveLength(2);
    for (const line of lines) {
      expect(line).toMatch(/^Only in Minecraft: /);
      expect(line).not.toMatch(/\(|RL\d|B9\d\d/);
    }
    expect(placeSentence(redstonePartsOf(leverAndLamp(), facts))).toBeUndefined();
  });

  it('writes one block state back, reusing or adding a palette entry', () => {
    const data = leverRepeaterLamp(1);
    const repeater = redstonePartsOf(data, facts).find((part) => part.family === 'repeater');
    if (repeater === undefined) throw new Error('No repeater');
    const next = withBlockState(data, repeater.index, withProperty(repeater, 'delay', '3'));
    const parts = redstonePartsOf(next, facts);
    expect(parts.find((part) => part.family === 'repeater')?.state.properties.delay).toBe('3');
    // The old entry went (no other block used it); the blocks keep their places.
    const palette = (next as { palette: string[] }).palette;
    expect(palette.some((entry) => entry.includes('delay=1'))).toBe(false);
    expect(templateBlocksOf(next).blocks.map((block) => block.pos)).toEqual(
      templateBlocksOf(data).blocks.map((block) => block.pos),
    );
    expect(parts.map((part) => part.family)).toEqual(
      redstonePartsOf(data, facts).map((part) => part.family),
    );
  });

  it('runs a lever, dust and a lamp: the lamp lights when the lever is switched on', () => {
    const run = new RedstoneRun({ facts, data: leverAndLamp() });
    for (let i = 0; i < 5; i++) run.step();
    expect(lit(run, [3, 1, 0])).toBe(false);
    expect(run.use([0, 1, 0])).toBe(true);
    run.step();
    expect(lit(run, [3, 1, 0])).toBe(true);
    expect(run.strengthAt([1, 1, 0])).toBe(15);
    expect(run.strengthAt([2, 1, 0])).toBe(14);
    expect(run.lines.join(' ')).toMatch(/lever is switched on/);
    // Switched off, the lamp goes out after its off delay (from the facts).
    run.use([0, 1, 0]);
    for (let i = 0; i <= facts.timing.lampOff; i++) run.step();
    expect(lit(run, [3, 1, 0])).toBe(false);
  });

  it('presses a button and stands on a plate', () => {
    const plate = new RedstoneRun({ facts, data: plateAndLamp() });
    expect(plate.useOf([0, 1, 0])).toBe('stand');
    plate.use([0, 1, 0]);
    expect(plate.standsOn([0, 1, 0])).toBe(true);
    for (let i = 0; i < 3; i++) plate.step();
    expect(lit(plate, [2, 1, 0])).toBe(true);
  });

  it('keeps a switched lever where the same lever still stands after an edit', () => {
    const before = new RedstoneRun({ facts, data: leverAndLamp() });
    before.use([0, 1, 0]);
    const after = new RedstoneRun({ facts, data: leverAndLamp(), keep: before.kept() });
    after.step();
    expect(after.stateAt([0, 1, 0])?.properties.powered).toBe('true');
    expect(lit(after, [3, 1, 0])).toBe(true);
    // The lever taken away: nothing is kept there.
    const gone = template([4, 2, 1], [[3, 1, 0, 'minecraft:redstone_lamp[lit=false]']]);
    const without = new RedstoneRun({ facts, data: gone, keep: before.kept() });
    expect(without.kept().size).toBe(0);
  });

  it('hears an edit of a repeater’s delay in the next run', () => {
    const fast = new RedstoneRun({ facts, data: leverRepeaterLamp(1) });
    fast.use([0, 1, 0]);
    const slow = new RedstoneRun({ facts, data: leverRepeaterLamp(4) });
    slow.use([0, 1, 0]);
    const a = ticksUntilLit(fast, [4, 1, 0]);
    const b = ticksUntilLit(slow, [4, 1, 0]);
    expect(a).toBeGreaterThan(0);
    expect(b - a).toBe(facts.timing.repeater[4] - facts.timing.repeater[1]);
  });

  it('settles a build placed at once: an observer in it fires once (RL13)', () => {
    const data = template(
      [3, 2, 1],
      [
        [0, 0, 0, 'minecraft:stone'],
        [1, 0, 0, 'minecraft:stone'],
        [2, 0, 0, 'minecraft:stone'],
        // Watches the stone to its west, gives its pulse to the lamp at its back (east).
        [1, 1, 0, 'minecraft:observer[facing=west,powered=false]'],
        [2, 1, 0, 'minecraft:redstone_lamp[lit=false]'],
        [0, 1, 0, 'minecraft:stone'],
      ],
    );
    const run = new RedstoneRun({ facts, data });
    let pulses = 0;
    let was = false;
    for (let i = 0; i < 30; i++) {
      run.step();
      const now = run.stateAt([1, 1, 0])?.properties.powered === 'true';
      if (now && !was) pulses += 1;
      was = now;
    }
    expect(pulses).toBe(1);
  });

  it('works out what powers what', () => {
    const links = whatPowersWhat(leverAndLamp(), facts);
    expect(links).toHaveLength(1);
    expect(links[0]?.reaches.map((part) => part.pos)).toEqual([[3, 1, 0]]);
    expect(linkSentence(links[0] as (typeof links)[number])).toBe(
      'The lever at 0, 1, 0 reaches the redstone lamp at 3, 1, 0.',
    );
    // Cut the dust: the lever reaches nothing.
    const cut = template(
      [5, 2, 1],
      [
        [0, 1, 0, 'minecraft:lever[face=floor,facing=east,powered=false]'],
        [4, 1, 0, 'minecraft:redstone_lamp[lit=false]'],
      ],
    );
    expect(whatPowersWhat(cut, facts)[0]?.reaches).toEqual([]);
  });

  it('does not run a building bigger than Try it’s area', () => {
    const big = { size: [60, 2, 2], palette: ['minecraft:lever'], blocks: [[0, 0, 0, 0]] } as Json;
    expect(whatPowersWhat(big, facts)).toEqual([]);
  });
});
