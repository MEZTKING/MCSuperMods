/**
 * Two elements with one id (ADR 0156 D6, B1242d): a rule's subject is the element of the kinds
 * its trigger names, never another thing that shares its name, whatever order the elements come
 * in; the patches on a shared id name the subject's kind; the clash fixture compiles cleanly.
 */
import type { Element, JsonObject } from '@msm/plugin-api';
import { builtInTargets } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import { expandRules, ruleRoutes } from '../src/node';
import { sharedIdElements } from './shared-ids';
import { book, element } from './support';

const [first] = builtInTargets;
if (first === undefined) throw new Error('no built-in target');
const target = first.target;

/** The user's own block with the name of the fixture's loot table and recipe. */
const BLOCK = element('msm:block', 'demo:ruby_block', { display_name: 'Ruby Block', format: 1 });
const RULES = book([
  {
    do: [{ sound: 'minecraft:block.note_block.chime', step: 'play_sound' }],
    key: 'a',
    when: { subject: 'demo:ruby_block', trigger: 'block_used' },
  },
]);

/** The fixture with the block first and the recipe last, and the other way round. */
const ORDERS: readonly (readonly Element[])[] = [
  [BLOCK, ...sharedIdElements(), RULES],
  [RULES, ...sharedIdElements().reverse(), BLOCK],
];

describe('a rule on a name two things share', () => {
  it('patches the block, never the loot table or the recipe of its name', () => {
    for (const elements of ORDERS) {
      const result = expandRules({ elements, target });
      expect(result.problems).toEqual([]);
      const onBlock = result.patches.filter((patch) => patch.elementId === 'demo:ruby_block');
      expect(onBlock.length).toBeGreaterThan(0);
      for (const patch of onBlock) expect(patch.elementKind).toBe('msm:block');
      const events = onBlock.find((patch) => patch.path[0] === 'events');
      expect(Object.keys((events?.value ?? {}) as JsonObject)).toEqual([
        'demo:ruby_block_rules_block_used',
      ]);
    }
  });

  it('reads the subject by its kind for the Paper route', () => {
    for (const elements of ORDERS) {
      const [route] = ruleRoutes([RULES], elements, target, 'paper').rules;
      expect(route?.needs).toBe("A rule about your own blocks needs MSM's Fabric mod.");
    }
  });

  it('names no kind on a project whose ids are unique', () => {
    const result = expandRules({
      elements: [element('msm:block', 'demo:ruby_block', BLOCK.data), RULES],
      target,
    });
    for (const patch of result.patches) {
      expect(patch.elementKind).toBeUndefined();
      expect(patch.origin.elementKind).toBeUndefined();
    }
  });

  it('compiles the clash fixture with no rule book to nothing', () => {
    expect(expandRules({ elements: sharedIdElements(), target })).toEqual({
      patches: [],
      problems: [],
    });
  });
});
