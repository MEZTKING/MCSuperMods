/**
 * B880's game lines in Try it (B882, ADR 0132 GL27 to GL44): the function engine runs at least
 * 95 % of the spike's game-logic lines (`b880-lines.ts`, 908 lines in 113 functions) and names
 * the rest; playing every spike function says only the limits named here.
 */
import { describe, expect, it } from 'vitest';
import { LocalWorldSource, lineSupport } from '../../src/index.js';
import { builtInTargets } from '../lower-fixture.js';
import { B880_DATA, B880_LINES } from './b880-lines.js';

const targets = await builtInTargets();

/** The forms of the spike's lines Try it does not run, by the reason `lineSupport` gives. */
const NOT_RUN: readonly string[] = [];

/**
 * What playing the spike's functions says is only in Minecraft, by a part of each line: the
 * area's limits (the spike's world positions lie outside the 48 by 32 by 48 test area), what is
 * kept but not drawn, and what needs the game's own screens.
 */
const SAID: readonly string[] = [
  'blocks outside the test area',
  'how Item Display looks and acts',
  'how Villager looks and acts',
  "an interaction's own response to a click",
  // The spike's `trader_used` is played as you, not as its interaction.
  'the target of an entity',
  'what Glowing does',
  'hidden effect particles',
  "the scoreboard's sidebar on the screen",
  "the scoreboard's below_name on the screen",
  'dialog screens',
  ' is a vanilla block; here it is a prop',
  // GL29 and GL38: ore veins and jigsaws are only in Minecraft.
  'the shape of ore veins',
  'a jigsaw’s random turn',
];

/** Macro values for the spike's macro functions (any value of the right shape). */
const MACRO_ARGS = {
  choice: 1,
  item: 'minecraft:stone',
  ore: 'coal_ore',
  price: 2,
  seed: 7,
  sx: 3,
  sz: 3,
  x: 1,
  y: 1,
  z: 1,
};

describe('the B880 spike lines in Try it', () => {
  it('runs at least 95 % of them and names the rest', () => {
    let all = 0;
    let runs = 0;
    const why = new Set<string>();
    for (const lines of Object.values(B880_LINES)) {
      for (const line of lines) {
        const support = lineSupport(line);
        if (support.blank === true) continue;
        all += 1;
        if (support.runs) runs += 1;
        else why.add(`${support.command}: ${support.why}`);
      }
    }
    expect(all).toBe(908);
    expect(runs / all).toBeGreaterThanOrEqual(0.95);
    expect([...why].sort()).toEqual(NOT_RUN);
  });

  describe.each(targets.map((target) => [target.id, target] as const))('on %s', (_id, target) => {
    it('plays every spike function, saying only the named limits', () => {
      const files = new Map<string, string>();
      for (const [id, lines] of Object.entries(B880_LINES)) {
        files.set(`data/b880/function/${id.slice('b880:'.length)}.mcfunction`, lines.join('\n'));
      }
      for (const [path, json] of Object.entries(B880_DATA)) files.set(path, JSON.stringify(json));
      const source = new LocalWorldSource({ files, target, seed: 1, logLimit: 100_000 });
      source.tick();
      for (const id of Object.keys(B880_LINES)) {
        source.functions.runFunction(id, { args: MACRO_ARGS });
        source.tick();
      }
      const said = new Set<string>();
      for (const line of source.lines) {
        if (line.onlyInMinecraft) said.add(line.text);
        // A line the game reads that the preview cannot, or a missing function, is an engine bug.
        else expect(line.text).not.toMatch(/^Unknown function|, line \d+: /);
      }
      const unnamed = [...said].filter((text) => !SAID.some((part) => text.includes(part)));
      expect(unnamed).toEqual([]);
    });
  });
});
