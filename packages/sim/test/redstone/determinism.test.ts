/**
 * The engine is deterministic (plan brief B902): the same build and steps give the same trace
 * twice, at another place in the area, and turned a quarter (the spike's own runs moved and
 * turned each case, R22). With things and vibrations (B1084): B1076's things cases twice and
 * moved, its vibrations cases also turned.
 */

import type { RedstoneFacts, Target } from '@msm/plugin-api';
import { beforeAll, describe, expect, it } from 'vitest';
import { builtInTargets } from '../lower-fixture.js';
import { loadB1076Cases, playB1076Case } from './b1076.js';
import { loadSpikeCases, playCase, turnCase } from './harness.js';
import { NOT_MATCHED } from './not-matched/index.js';

describe('redstone engine determinism', () => {
  let target: Target;
  beforeAll(async () => {
    target = (await builtInTargets())[0] as Target;
  });

  // One test a case: the whole set played three times in one test outran the time limit on a
  // loaded machine (B1167's merge), though every case alone takes a few milliseconds.
  it.each(loadSpikeCases().map((one) => [one.name, one] as const))(
    'gives the same trace twice and at another place: %s',
    (_name, one) => {
      const facts = target.redstone as RedstoneFacts;
      const key = target.id.slice(3);
      if (one.targets[key] === undefined) return;
      const first = playCase(one, key, facts);
      const again = playCase(one, key, facts);
      expect(again.trace, one.name).toBe(first.trace);
      const moved = playCase(one, key, facts, { shift: { x: 3, y: 2, z: 5 } });
      expect(moved.trace, one.name).toBe(first.trace);
      expect(moved.mismatches.length === 0, one.name).toBe(first.mismatches.length === 0);
    },
  );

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

  it('gives the same trace twice and moved with things and vibrations (B1084)', () => {
    const facts = target.redstone as RedstoneFacts;
    let played = 0;
    for (const subject of ['things', 'vibrations'] as const) {
      for (const one of loadB1076Cases(target.id, subject)) {
        const first = playB1076Case(one, target.id, facts);
        expect(playB1076Case(one, target.id, facts).trace, one.name).toBe(first.trace);
        const moved = playB1076Case(one, target.id, facts, { shift: { x: 3, y: 2, z: 5 } });
        expect(moved.trace, one.name).toBe(first.trace);
        played += 1;
        if (subject !== 'vibrations' || one.name === 'vib_events') continue;
        // A sensor hears the same turned a quarter (distance and wool have no direction).
        const turn = turnCase(one);
        expect(turn, one.name).toBeDefined();
        if (turn === undefined) continue;
        const turned = playB1076Case({ ...one, ...turn }, target.id, facts);
        expect(turned.mismatches, `${one.name} turned`).toEqual([]);
      }
    }
    expect(played).toBe(11);
  });
});
