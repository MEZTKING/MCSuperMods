/**
 * Every kept trace of the B900 spike plays tick for tick the same through the redstone engine
 * on both targets' facts (plan brief B902's first exit criterion). The traces the engine does not
 * match are named below with the cause; any other difference fails, and so does a named one that
 * starts to match (so the list stays true).
 *
 * Two cases are played the way B909's parity fixture plays them: the daylight lamp at the world
 * clock's phase its trace shows (the tick its detector first looks, which the fixture fixes at 0),
 * and the tripwire arrow trap at its hooks and dispenser only (where the dispenser's arrow lands
 * is random in the game, RL4; the fixture's `compareOnly`).
 */

import { readFileSync } from 'node:fs';

import type { RedstoneFacts, Target } from '@msm/plugin-api';
import { beforeAll, describe, expect, it } from 'vitest';
import { builtInTargets, REPO_ROOT } from '../lower-fixture.js';
import { loadSpikeCases, type Placement, playCase, type SpikeCase } from './harness.js';
import { NOT_MATCHED, NOT_MATCHED_ON } from './not-matched/index.js';

/** Cases whose world clock phase is read from the tick this block first changes after the build. */
const PHASED: Readonly<Record<string, string>> = { daylight_lamp: '0,0,0' };

/** The fixture's `compareOnly` blocks of each spike case, from its contraption (B909, RL4). */
function compareOnlyByCase(): ReadonlyMap<string, readonly string[]> {
  const path = `${REPO_ROOT}fixtures/redstone-parity/builds/contraptions.json`;
  const { cases } = JSON.parse(readFileSync(path, 'utf8')) as {
    cases: { spikeCase?: string; compareOnly?: (readonly number[])[] }[];
  };
  const out = new Map<string, readonly string[]>();
  for (const one of cases) {
    if (one.spikeCase === undefined || one.compareOnly === undefined) continue;
    out.set(
      one.spikeCase,
      one.compareOnly.map((pos) => pos.join(',')),
    );
  }
  return out;
}

/** How a spike case is played on a target: its clock phase and compared blocks, if any. */
function placementOf(
  one: SpikeCase,
  key: string,
  every: number,
  compareOnly: ReadonlyMap<string, readonly string[]>,
): Placement {
  const only = compareOnly.get(one.name);
  const watched = PHASED[one.name];
  let phase: number | undefined;
  if (watched !== undefined) {
    const trace = one.targets[key]?.trace ?? {};
    const first = Object.keys(trace)
      .map(Number)
      .filter((tick) => tick >= 0 && typeof trace[String(tick)]?.[watched] === 'string')
      .sort((a, b) => a - b)[0];
    if (first !== undefined) phase = (every - (first % every)) % every;
  }
  return {
    ...(phase === undefined ? {} : { phase }),
    ...(only === undefined ? {} : { compareOnly: only }),
  };
}

describe('the B900 spike traces through the redstone engine', () => {
  let targets: readonly Target[] = [];
  beforeAll(async () => {
    targets = await builtInTargets();
  });

  // Some seconds alone, more beside the other test files on a busy machine (5 s timed out).
  it('plays every kept trace tick for tick on both targets, but the named ones', {
    timeout: 30_000,
  }, () => {
    const cases = loadSpikeCases();
    expect(cases.length).toBe(86);
    const compareOnly = compareOnlyByCase();
    expect([...compareOnly.keys()]).toContain('tripwire_arrow_trap');
    const report: string[] = [];
    let matched = 0;
    let played = 0;
    let namedOff = 0;
    for (const target of targets) {
      const facts = target.redstone as RedstoneFacts;
      const key = target.id.slice(3);
      for (const one of cases) {
        if (one.targets[key] === undefined) continue;
        played += 1;
        const placement = placementOf(one, key, facts.timing.daylightDetectorEvery, compareOnly);
        const result = playCase(one, key, facts, placement);
        const expectedOff = NOT_MATCHED[one.name] ?? NOT_MATCHED_ON[key]?.[one.name];
        const same = result.mismatches.length === 0;
        if (same) matched += 1;
        if (expectedOff !== undefined) namedOff += 1;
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
    console.log(
      `redstone spike traces: ${matched} of ${played} runs match tick for tick (${namedOff} named with their cause)`,
    );
    expect(report).toEqual([]);
    expect(played).toBe(172);
    expect(matched).toBe(played - namedOff);
  });
});
