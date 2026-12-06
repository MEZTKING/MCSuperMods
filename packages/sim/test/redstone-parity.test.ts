/**
 * The redstone parity fixture through the signal engine (ADR 0138 D2, plan brief B909): every
 * build of `fixtures/redstone-parity/builds/` (the B900 spike's cases, the three RL9 cases, the
 * four R18 cases of project blocks and the Redstone showroom's 25 contraptions) is played on both
 * targets' facts by B902's harness (`redstone/harness.ts`, `playCase`), and the area is compared
 * with the trace `RedstoneParityTest` recorded on the real game (`expectations.json`) at the end
 * of every tick, blocks only (RL1) and not the order inside a tick (RL5). A case that lists
 * `compareOnly` (the tripwire trap's hooks and dispenser, RL4) is compared at those blocks only.
 *
 * The cases the engine does not play the same are named in {@link NOT_MATCHED} with the cause;
 * any other difference fails, and so does a named case that starts to match (so the list stays
 * true). The counts are printed for the batch's report.
 */

import { readFileSync } from 'node:fs';
import type { RedstoneFacts, Target } from '@msm/plugin-api';
import { beforeAll, describe, expect, it } from 'vitest';
import { builtInTargets, REPO_ROOT } from './lower-fixture.js';
import { type PlayResult, playCase, type SpikeCase, type SpikeStep } from './redstone/harness.js';

type Pos3 = readonly [number, number, number];

interface FixtureCase {
  readonly name: string;
  readonly group: string;
  readonly build: readonly (readonly [Pos3, string])[];
  readonly steps: readonly SpikeStep[];
  readonly lo: Pos3;
  readonly hi: Pos3;
  readonly setup?: readonly string[];
  readonly settle?: number;
  readonly compareOnly?: readonly Pos3[];
}

interface Recorded {
  readonly end: number;
  readonly trace: Readonly<Record<string, Readonly<Record<string, string>>>>;
}

const FIXTURE = `${REPO_ROOT}fixtures/redstone-parity/`;

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(`${FIXTURE}${path}`, 'utf8')) as T;
}

/**
 * The cases the engine does not play the same as the game, with the cause (the RL lines of ADR
 * 0138 and `packages/sim/CLAUDE.md`), the same on both targets unless {@link NOT_MATCHED_ON}
 * says otherwise.
 */
const NOT_MATCHED: Readonly<Record<string, string>> = {
  order_bud: 'a piston powered from the block above its top (quasi-connectivity, B913)',
  piston_qc: 'quasi-connectivity (B913)',
  piston_sticking: 'slime and honey blocks pulling their neighbours (B913)',
  piston_sticking_air: 'slime and honey blocks pulling their neighbours (B913)',
  conductors_lever:
    'a lever on the side of a piston drops when the piston moves; the preview keeps it',
  comparator_reads: 'a sculk sensor hears the comparators switch (vibrations are things, RL1)',
  comparator_item_frame:
    'the game reads no frame here (its frames face away from the comparator); the engine turns a comparator behind a solid block on with nothing to read (B909 follow-up)',
  item_frame_reading:
    'an item frame is a thing (RL1), and the engine turns the comparator behind the stone on before any frame hangs there',
  piston_movers: 'a sculk sensor hears the piston move (RL1)',
  buttons: 'an arrow holding a wooden button down is a thing (RL1)',
  plates_pig: "a killed pig's body and its drop stay on the plate for a while (RL1)",
  plates_item: 'thrown items fall onto the plate (RL1)',
  plates_arrow: 'arrows are things (RL1)',
  sources: 'arrows, lightning and vibrations are things or weather (RL1, RL2)',
  tnt: 'lit TNT and its explosion (RL1)',
  others: 'a minecart on a detector rail (RL1)',
  shelf_reading:
    'the engine does not read a shelf; the game reads it from its back only, one bit a filled slot (1, 3, 7)',
  fluid_tick_phase: 'flowing water is not played (fluids are not in the engine)',
};

/** Cases that differ on one target only, by target id. */
const NOT_MATCHED_ON: Readonly<Record<string, Readonly<Record<string, string>>>> = {};

/** A fixture case with the game's recorded trace for one target, in the harness's shape. */
function asSpikeCase(one: FixtureCase, key: string, recorded: Recorded): SpikeCase {
  return {
    name: one.name,
    group: one.group,
    build: one.build,
    steps: one.steps,
    lo: one.lo,
    hi: one.hi,
    ...(one.setup === undefined ? {} : { setup: one.setup }),
    ...(one.settle === undefined ? {} : { settle: one.settle }),
    sameOnBothTargets: true,
    targets: { [key]: { trace: recorded.trace, end: recorded.end, runs: 1, sameTrace: 1 } },
  };
}

/**
 * Plays a case; where it lists `compareOnly`, the other blocks of the game's trace are replaced
 * by the engine's own (a first play), so only the listed blocks can differ.
 */
function play(one: FixtureCase, key: string, recorded: Recorded, facts: RedstoneFacts): PlayResult {
  const spike = asSpikeCase(one, key, recorded);
  if (one.compareOnly === undefined) return playCase(spike, key, facts);
  const only = new Set(one.compareOnly.map((pos) => pos.join(',')));
  const own = JSON.parse(playCase(spike, key, facts).trace) as Record<
    string,
    Record<string, string>
  >;
  const trace: Record<string, Record<string, string>> = {};
  const ticks = new Set([...Object.keys(recorded.trace), ...Object.keys(own)]);
  for (const tick of ticks) {
    const merged: Record<string, string> = {};
    for (const [pos, state] of Object.entries(own[tick] ?? {})) {
      if (!only.has(pos)) merged[pos] = state;
    }
    for (const [pos, state] of Object.entries(recorded.trace[tick] ?? {})) {
      if (only.has(pos)) merged[pos] = state;
    }
    // The build tick's blocks are the game's (the harness places the build from them).
    if (Number(tick) === (one.settle === 0 ? 0 : -20)) Object.assign(merged, recorded.trace[tick]);
    trace[tick] = merged;
  }
  return playCase(asSpikeCase(one, key, { end: recorded.end, trace }), key, facts);
}

describe('the redstone parity fixture through the signal engine (B909)', () => {
  let targets: readonly Target[] = [];
  beforeAll(async () => {
    targets = await builtInTargets();
  });

  it('plays every recorded case tick for tick on both targets, but the named ones', () => {
    const cases = [
      ...readJson<{ cases: FixtureCase[] }>('builds/cases.json').cases,
      ...readJson<{ cases: FixtureCase[] }>('builds/contraptions.json').cases,
    ];
    const expectations = readJson<{ targets: Record<string, Record<string, Recorded>> }>(
      'expectations.json',
    );
    const report: string[] = [];
    let played = 0;
    let matched = 0;
    let namedOff = 0;
    for (const target of targets) {
      const facts = target.redstone as RedstoneFacts;
      const key = target.id.slice(3);
      const section = expectations.targets[target.id];
      if (section === undefined) {
        report.push(`expectations.json has no ${target.id}`);
        continue;
      }
      for (const one of cases) {
        const recorded = section[one.name];
        if (recorded === undefined) {
          report.push(`${key} ${one.name}: not recorded on the game`);
          continue;
        }
        played += 1;
        const result = play(one, key, recorded, facts);
        const expectedOff = NOT_MATCHED[one.name] ?? NOT_MATCHED_ON[key]?.[one.name];
        const same = result.mismatches.length === 0;
        if (same) matched += 1;
        if (expectedOff !== undefined) namedOff += 1;
        if (same && expectedOff !== undefined) {
          report.push(`${key} ${one.name}: now matches; take it off the list`);
        }
        if (!same && expectedOff === undefined) {
          const first = result.mismatches[0];
          report.push(
            first === undefined
              ? `${key} ${one.name}: cannot play ${result.unplayable.join(', ')}`
              : `${key} ${one.name}: tick ${first.tick} at ${first.pos}: game ${first.game}, engine ${first.engine}`,
          );
        }
      }
    }
    console.log(
      `redstone parity: ${matched} of ${played} recorded runs match tick for tick (${cases.length} cases on ${targets.length} targets; ${namedOff} named with their cause)`,
    );
    expect(report).toEqual([]);
    expect(matched).toBe(played - namedOff);
  });
});
