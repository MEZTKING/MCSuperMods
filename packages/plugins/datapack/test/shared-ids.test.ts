/**
 * Two elements with one id (ADR 0156 D6, B1242d): every check of this plugin over the clash
 * fixture names the kind of a problem on a shared id.
 */
import type { Problem, TargetFacts, ValidationInput } from '@msm/plugin-api';
import { builtInTargets, type TargetBundle } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import plugin from '../src/index';
import { problemsWithoutTheirKind, sharedIdElements } from './shared-ids';

const target = (builtInTargets[0] as TargetBundle).target as TargetFacts;

describe('checks on names two things share', () => {
  it('every problem on a shared id names its kind', async () => {
    // The loot table `demo:ruby_block` (a recipe shares its name) with a time check and no clock.
    const elements = sharedIdElements().map((element) =>
      element.kind === 'minecraft:loot_table'
        ? {
            ...element,
            data: {
              pools: [
                {
                  conditions: [{ condition: 'minecraft:time_check', value: 1 }],
                  entries: [{ name: 'minecraft:emerald_block', type: 'minecraft:item' }],
                  rolls: 1,
                },
              ],
            },
          }
        : element,
    );
    const input = {
      elements,
      target,
      registry: { has: () => false, ids: () => [] },
    } as ValidationInput;
    const problems: Problem[] = [];
    for (const validator of plugin.contributes.validators ?? []) {
      problems.push(...(await validator.validate(input)));
    }
    expect(problemsWithoutTheirKind(problems, elements)).toEqual([]);
    expect(
      problems.map((problem) => [problem.code, problem.elementId, problem.elementKind]),
    ).toEqual([['datapack.time-check-no-clock', 'demo:ruby_block', 'minecraft:loot_table']]);
  });
});
