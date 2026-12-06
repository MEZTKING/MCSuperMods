/**
 * Every kept trace of the B900 spike plays tick for tick the same through the redstone engine
 * on both targets' facts (plan brief B902's first exit criterion). The traces the engine does not
 * match are named below with the cause; any other difference fails, and so does a named one that
 * starts to match (so the list stays true).
 */

import type { RedstoneFacts, Target } from '@msm/plugin-api';
import { beforeAll, describe, expect, it } from 'vitest';
import { builtInTargets } from '../lower-fixture.js';
import { loadSpikeCases, playCase } from './harness.js';
import { NOT_MATCHED, NOT_MATCHED_ON } from './not-matched.js';

describe('the B900 spike traces through the redstone engine', () => {
  let targets: readonly Target[] = [];
  beforeAll(async () => {
    targets = await builtInTargets();
  });

  it('plays every kept trace tick for tick on both targets, but the named ones', () => {
    const cases = loadSpikeCases();
    expect(cases.length).toBe(86);
    const report: string[] = [];
    let matched = 0;
    let played = 0;
    for (const target of targets) {
      const facts = target.redstone as RedstoneFacts;
      const key = target.id.slice(3);
      for (const one of cases) {
        if (one.targets[key] === undefined) continue;
        played += 1;
        const result = playCase(one, key, facts);
        const expectedOff = NOT_MATCHED[one.name] ?? NOT_MATCHED_ON[key]?.[one.name];
        const same = result.mismatches.length === 0;
        if (same) matched += 1;
        if (same && expectedOff !== undefined)
          report.push(`${key} ${one.name}: now matches; take it off the list`);
        if (!same && expectedOff === undefined) {
          const first = result.mismatches[0];
          report.push(
            `${key} ${one.name}: tick ${first?.tick} at ${first?.pos}: game ${first?.game}, engine ${first?.engine}`,
          );
        }
      }
    }
    expect(report).toEqual([]);
    expect(played).toBe(172);
    expect(matched).toBe(
      played -
        2 * Object.keys(NOT_MATCHED).length -
        Object.values(NOT_MATCHED_ON).reduce((n, one) => n + Object.keys(one).length, 0),
    );
  });
});
