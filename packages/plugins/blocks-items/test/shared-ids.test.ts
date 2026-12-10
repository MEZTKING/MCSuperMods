/**
 * Two elements with one id (ADR 0156 D6, B1242d): the potted plant expander names the pot's kind
 * when another element shares its name, and every check over the clash fixture names the kind of
 * a problem on a shared id.
 */
import type { Element, Problem, TargetFacts, ValidationInput } from '@msm/plugin-api';
import { builtInTargets, type TargetBundle } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import blocksItemsPlugin, { expandPottedPlants } from '../src/index';
import { problemsWithoutTheirKind, sharedIdElements } from './shared-ids';
import { element } from './support';

const target = (builtInTargets[0] as TargetBundle).target as TargetFacts;

const BUSH = element('msm:block', 'example:blue_berry_bush', {
  format: 1,
  type: 'berry_bush',
  berry: 'example:blue_berries',
  item: { id: 'example:blue_berries' },
});
const POT = element('msm:block', 'example:clay_pot', {
  format: 1,
  type: 'flower_pot',
  plants: ['minecraft:fern', 'example:blue_berry_bush'],
  loot: 'self',
});
/** A loot table with the pot's name. */
const NAMESAKE = element('minecraft:loot_table', 'example:clay_pot', { pools: [] });

describe('blocks and items on names other things share', () => {
  it('the potted plant expander names the pot kind only on a shared id', () => {
    const [alone] = expandPottedPlants({ elements: [BUSH, POT], target }).patches;
    expect(alone?.elementKind).toBeUndefined();
    for (const elements of [
      [BUSH, POT, NAMESAKE],
      [NAMESAKE, BUSH, POT],
    ]) {
      const { patches } = expandPottedPlants({ elements, target });
      expect(patches).toEqual([
        {
          ...alone,
          elementKind: 'msm:block',
          origin: { ...alone?.origin, elementKind: 'msm:block' },
        },
      ]);
    }
  });

  it('every check over the clash fixture names the kind of a problem on a shared id', async () => {
    const elements: Element[] = [...sharedIdElements(), BUSH, POT, NAMESAKE];
    const input = {
      elements,
      target,
      registry: { has: () => false, ids: () => [] },
    } as ValidationInput;
    const problems: Problem[] = [];
    for (const validator of blocksItemsPlugin.contributes.validators ?? []) {
      problems.push(...(await validator.validate(input)));
    }
    expect(problems.length).toBeGreaterThan(0);
    expect(problemsWithoutTheirKind(problems, elements)).toEqual([]);
  });
});
