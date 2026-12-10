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
    const elements = sharedIdElements();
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
    // The configured and the placed feature `demo:spring`: only the placed one is unused.
    expect(
      problems
        .filter((problem) => problem.code === 'worldgen.placed-feature-unused')
        .map((problem) => [problem.elementId, problem.elementKind]),
    ).toEqual([['demo:spring', 'minecraft:worldgen/placed_feature']]);
  });
});
