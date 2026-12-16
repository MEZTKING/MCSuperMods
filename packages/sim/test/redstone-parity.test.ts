/**
 * The redstone parity fixture through the signal engine (ADR 0138 D2, plan brief B909): every
 * build of `fixtures/redstone-parity/builds/` (the B900 spike's cases, the three RL9 cases, the
 * four R18 cases of project blocks, the B1076 spike's 45 kept cases with their random lanes cut
 * (B1086), B1186's nine cases of frames by hand and vibrations (with the target's preview facts,
 * which frames by hand read) and the Redstone showroom's 29 contraptions) is played on both
 * targets' facts by B902's harness (`redstone/harness.ts`, `playCase`), and the area is compared
 * with the trace `RedstoneParityTest` recorded on the real game (`expectations.json`) at the end
 * of every tick, blocks only (RL1) and not the order inside a tick (RL5). A case that lists
 * `compareOnly` (the tripwire trap's hooks and dispenser, RL4) is compared at those blocks only.
 *
 * The cases the engine does not play the same are named with the cause in
 * `redstone/not-matched/`, one file a subject (shared with `spike-traces.test.ts`); any other
 * difference fails, and so does a named case that starts to match (so the list stays
 * true). The counts are printed for the batch's report.
 */

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import type { PreviewFacts, RedstoneFacts, Target } from '@msm/plugin-api';
import { beforeAll, describe, expect, it } from 'vitest';
import { type DispenseHost, readDispenseBook } from '../src/redstone/dispense.js';
import { REPO_ROOT } from './lower-fixture.js';
import { type PlayResult, playCase, type SpikeCase, type SpikeStep } from './redstone/harness.js';
import { NOT_MATCHED, NOT_MATCHED_ON } from './redstone/not-matched/index.js';
import { redstoneOf, targetsWith } from './targets-with.js';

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

/** The game's floor round a case: grass under its box and one block round it (`prepare()`). */
const CLEARED = { floor: 'cleared' } as const;

/**
 * How a case is played on a target: the cleared floor, the target's preview facts (frames) and,
 * on a target with dispense behaviours, the fixture's project items and behaviours (B1214).
 */
function placementOf(preview: PreviewFacts | undefined, dispense: DispenseHost | undefined) {
  return {
    ...CLEARED,
    ...(preview === undefined ? {} : { previewFacts: preview }),
    ...(dispense === undefined ? {} : { dispense }),
  };
}

/** Every file below `dir`, by its path from `dir` (`/` between parts). */
function filesBelow(dir: string, prefix = ''): Map<string, string> {
  const out = new Map<string, string>();
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir).sort()) {
    const path = `${dir}/${name}`;
    if (statSync(path).isDirectory()) {
      for (const [key, value] of filesBelow(path, `${prefix}${name}/`)) out.set(key, value);
    } else out.set(`${prefix}${name}`, readFileSync(path, 'utf8'));
  }
  return out;
}

/**
 * The dispense behaviours of the fixture's project on a target (ADR 0149 D4, B1214): the files of
 * `targets/<target id>/` (the fixture jar's content for that version) read as Try it reads a
 * project's lowered files, over the target's facts; a project item whose block file exists places
 * that block, any other project item none, and a vanilla item is not asked (none of the cases
 * places one). `undefined` on a target without dispense behaviours.
 */
function dispenseOf(target: Target): DispenseHost | undefined {
  const files = filesBelow(`${FIXTURE}targets/${target.id}`);
  const book = readDispenseBook(
    files,
    target.items?.dispenseBehaviours,
    target.folders.dataSince?.dispense_behavior,
  );
  if (book === undefined) return undefined;
  return {
    book,
    blockOf: (item) => {
      const colon = item.indexOf(':');
      if (item.startsWith('minecraft:') || colon < 0) return undefined;
      const block = `msm/${item.slice(0, colon)}/block/${item.slice(colon + 1)}.json`;
      return files.has(block) ? { name: item, properties: {} } : null;
    },
  };
}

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
function play(
  one: FixtureCase,
  key: string,
  recorded: Recorded,
  facts: RedstoneFacts,
  preview: PreviewFacts | undefined,
  dispense: DispenseHost | undefined,
): PlayResult {
  const spike = asSpikeCase(one, key, recorded);
  const placement = placementOf(preview, dispense);
  if (one.compareOnly === undefined) return playCase(spike, key, facts, placement);
  const only = new Set(one.compareOnly.map((pos) => pos.join(',')));
  const own = JSON.parse(playCase(spike, key, facts, placement).trace) as Record<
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
  return playCase(asSpikeCase(one, key, { end: recorded.end, trace }), key, facts, placement);
}

describe('the redstone parity fixture through the signal engine (B909)', () => {
  let targets: readonly Target[] = [];
  const previews = new Map<string, PreviewFacts | undefined>();
  beforeAll(async () => {
    targets = await targetsWith(redstoneOf);
    // Item frames by hand and their check read the lazy preview facts (B1186; R41 to R45).
    for (const target of targets) previews.set(target.id, await target.loadPreviewFacts?.());
  });

  // 344 runs take about 5 s alone, more beside the other test files.
  it('plays every recorded case tick for tick on both targets, but the named ones', {
    timeout: 60_000,
  }, () => {
    const everywhere = [
      ...readJson<{ cases: FixtureCase[] }>('builds/cases.json').cases,
      ...readJson<{ cases: FixtureCase[] }>('builds/contraptions.json').cases,
    ];
    // B1214: played only on a target whose game has dispense behaviours.
    const dispenseCases = readJson<{ cases: FixtureCase[] }>('builds/dispense.json').cases;
    const cases = [...everywhere, ...dispenseCases];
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
      const dispense = dispenseOf(target);
      for (const one of dispense === undefined ? everywhere : cases) {
        const recorded = section[one.name];
        if (recorded === undefined) {
          report.push(`${key} ${one.name}: not recorded on the game`);
          continue;
        }
        played += 1;
        const result = play(one, key, recorded, facts, previews.get(target.id), dispense);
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
      `redstone parity: ${matched} of ${played} recorded runs match tick for tick (${everywhere.length} cases on ${targets.length} targets and ${dispenseCases.length} where the game has dispense behaviours; ${namedOff} named with their cause)`,
    );
    const names = new Set(cases.map((one) => one.name));
    for (const name of [
      ...Object.keys(NOT_MATCHED),
      ...Object.values(NOT_MATCHED_ON).flatMap((one) => Object.keys(one)),
    ]) {
      if (!names.has(name)) report.push(`${name} is named but is no case of the fixture`);
    }
    expect(report).toEqual([]);
    expect(matched).toBe(played - namedOff);
  });
});
