/**
 * Two elements with one id (ADR 0156 D6, B1242d): the main lobby finds its games and pads within
 * their own kinds whatever else shares their names, the expanders name the kind on a shared id,
 * and the checks over the clash fixture name the kind of every problem on a shared id.
 */
import type { Element, Problem, ValidationInput } from '@msm/plugin-api';
import { builtInTargets } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import gamesPlugin, { mainLobbyValidator } from '../src/index';
import { floorAreaPatches } from '../src/lowering/game/mechanics/floor';
import { B726_PIECES, B726_SAMPLES } from './game/mechanics/samples-b726';
import { sampleElement } from './game/samples';
import { nightOf } from './main-lobby/support';
import { element } from './pieces-support';
import { problemsWithoutTheirKind, sharedIdElements } from './shared-ids';

const [bundle] = builtInTargets;
const input = (elements: readonly Element[]): ValidationInput =>
  ({
    elements,
    target: bundle?.target,
    registry: { has: () => false, ids: () => [] },
  }) as unknown as ValidationInput;

/** A loot table with the name of each game and area of `elements`, after them. */
const withNamesakes = (elements: readonly Element[]): Element[] => [
  ...elements,
  ...elements
    .filter((one) => one.kind === 'msm:game' || one.kind === 'msm:area')
    .map((one) => element('minecraft:loot_table', one.id, { pools: [] })),
];

describe('games on names other things share', () => {
  it('the main lobby finds its games and pads by their kinds', () => {
    const { elements } = nightOf(['spleef', 'tnt-run', 'sky-battles']);
    expect(mainLobbyValidator.validate(input(withNamesakes(elements)))).toEqual([]);
  });

  it('the expanders name the kind only on a shared id', () => {
    const samples = [...B726_SAMPLES, ...B726_PIECES].map(sampleElement);
    const alone = floorAreaPatches(samples);
    const shared = floorAreaPatches(withNamesakes(samples));
    expect(alone.length).toBeGreaterThan(0);
    expect(shared.map((patch) => patch.value)).toEqual(alone.map((patch) => patch.value));
    for (const patch of alone) {
      expect(patch.elementKind).toBeUndefined();
      expect(patch.origin.elementKind).toBeUndefined();
    }
    for (const patch of shared) {
      expect(patch.elementKind).toBe('msm:game');
      expect(patch.origin.elementKind).toBe('msm:game');
    }
  });

  it('every check over the clash fixture names the kind of a problem on a shared id', async () => {
    const elements = withNamesakes([...nightOf(['spleef']).elements, ...sharedIdElements()]);
    const problems: Problem[] = [];
    for (const validator of gamesPlugin.contributes.validators ?? [])
      problems.push(...(await validator.validate(input(elements))));
    expect(problemsWithoutTheirKind(problems, elements)).toEqual([]);
  });
});
