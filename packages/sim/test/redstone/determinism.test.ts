/**
 * The engine is deterministic (plan brief B902): the same build and steps give the same trace
 * twice, at another place in the area, and turned a quarter (the spike's own runs moved and
 * turned each case, R22).
 */

import type { RedstoneFacts, Target } from '@msm/plugin-api';
import { beforeAll, describe, expect, it } from 'vitest';
import { builtInTargets } from '../lower-fixture.js';
import { loadSpikeCases, playCase, turnCase } from './harness.js';
import { NOT_MATCHED } from './not-matched/index.js';

describe('redstone engine determinism', () => {
  let target: Target;
  beforeAll(async () => {
    target = (await builtInTargets())[0] as Target;
  });

  it('gives the same trace twice and at another place', () => {
    const facts = target.redstone as RedstoneFacts;
    const key = target.id.slice(3);
    for (const one of loadSpikeCases()) {
      if (one.targets[key] === undefined) continue;
      const first = playCase(one, key, facts);
      const again = playCase(one, key, facts);
      expect(again.trace, one.name).toBe(first.trace);
      const moved = playCase(one, key, facts, { shift: { x: 3, y: 2, z: 5 } });
      expect(moved.trace, one.name).toBe(first.trace);
      expect(moved.mismatches.length === 0, one.name).toBe(first.mismatches.length === 0);
    }
  });

  it('plays the matched cases turned a quarter the same', () => {
    const facts = target.redstone as RedstoneFacts;
    const key = target.id.slice(3);
    const failed: string[] = [];
    let turned = 0;
    for (const one of loadSpikeCases()) {
      if (NOT_MATCHED[one.name] !== undefined || one.targets[key] === undefined) continue;
      const turn = turnCase(one);
      if (turn === undefined) continue;
      turned += 1;
      const result = playCase(turn, key, facts);
      const first = result.mismatches[0];
      if (first !== undefined)
        failed.push(
          `${one.name}: tick ${first.tick} ${first.pos} game ${first.game} engine ${first.engine}`,
        );
    }
    expect(failed).toEqual([]);
    expect(turned).toBeGreaterThan(40);
  });
});
