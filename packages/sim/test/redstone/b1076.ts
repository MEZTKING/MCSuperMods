/**
 * The shared reader of the B1076 spike's cases and traces (plan brief B1080;
 * `docs/reference/spikes/b1076/results/<target>/cases-<subject>.json` and
 * `traces-<subject>.json`): each case in the harness's shape with its target's trace, by subject,
 * and a way to play one through {@link playCase}. B1092, B1082 and B1084 use it read-only.
 *
 * The spike's traces were recorded by the B900 tracer in its flat world (B1076's README, "What was
 * run"), so its cases stand on the flat floor (the harness's default). Where the redstone parity
 * fixture holds a case too (B1086: `fixtures/redstone-parity/builds/cases.json`, the subject as
 * its group), the fixture's case and the trace `RedstoneParityTest` recorded on the game
 * (`expectations.json`) are read in its place: its random lanes cut, played on the game's cleared
 * floor and at the blocks its `compareOnly` lists. What the spike measured stays the spike's.
 */

import { readdirSync, readFileSync } from 'node:fs';
import type { RedstoneFacts } from '@msm/plugin-api';
import { REPO_ROOT } from '../lower-fixture.js';
import { type Placement, type PlayResult, playCase, type SpikeCase } from './harness.js';

/** The ten subjects of B1076's results, in the README's order. */
export const B1076_SUBJECTS = [
  'qc',
  'sticking',
  'attached',
  'frames',
  'fluids',
  'things',
  'vibrations',
  'contraptions',
  'timing',
  'commands',
] as const;

export type B1076Subject = (typeof B1076_SUBJECTS)[number];

/** What B1076 measured of a case on one target (`measured` in its case file). */
export interface B1076Measured {
  readonly runs: number;
  readonly sameTrace: number;
  readonly sameBlockTrace: number;
  readonly placeSensitive: boolean;
}

/** A B1076 case: the harness's case, with the subject and what the tracer measured. */
export interface B1076Case extends SpikeCase {
  readonly subject: B1076Subject;
  readonly measured: B1076Measured;
  /** The [place, turn] runs the tracer made, when it did not make all eight. */
  readonly variants?: readonly (readonly [number, number])[];
  /** The case's own notes (its lanes), kept as the tracer wrote them. */
  readonly meta?: unknown;
  /**
   * Set when the case is the parity fixture's (B1086): the floor `RedstoneParityTest` lays (grass
   * under the box and one block round it) and the blocks it is compared at, if not all.
   */
  readonly fixture?: { readonly floor: 'cleared'; readonly compareOnly?: readonly string[] };
}

interface RawCase {
  readonly name: string;
  readonly group: string;
  readonly subject: B1076Subject;
  readonly build: SpikeCase['build'];
  readonly steps: SpikeCase['steps'];
  readonly lo: SpikeCase['lo'];
  readonly hi: SpikeCase['hi'];
  readonly setup?: readonly string[];
  readonly settle?: number;
  readonly measured: B1076Measured;
  readonly variants?: readonly (readonly [number, number])[];
  readonly meta?: unknown;
}

interface RawTraces {
  readonly targets: Readonly<
    Record<
      string,
      Readonly<
        Record<
          string,
          { readonly end: number; readonly trace: SpikeCase['targets'][string]['trace'] }
        >
      >
    >
  >;
}

const RESULTS = `${REPO_ROOT}docs/reference/spikes/b1076/results/`;
const FIXTURE = `${REPO_ROOT}fixtures/redstone-parity/`;

/** A case of the parity fixture (`builds/cases.json`). */
interface FixtureCase {
  readonly name: string;
  readonly group: string;
  readonly build: SpikeCase['build'];
  readonly steps: SpikeCase['steps'];
  readonly lo: SpikeCase['lo'];
  readonly hi: SpikeCase['hi'];
  readonly setup?: readonly string[];
  readonly settle?: number;
  readonly compareOnly?: readonly (readonly [number, number, number])[];
}

let fixture:
  | {
      readonly cases: ReadonlyMap<string, FixtureCase>;
      readonly traces: RawTraces['targets'];
    }
  | undefined;

/** The parity fixture's cases by name and its recorded traces, read once. */
function readFixture(): NonNullable<typeof fixture> {
  if (fixture === undefined) {
    const cases = readJson<{ cases: FixtureCase[] }>(`${FIXTURE}builds/cases.json`).cases;
    fixture = {
      cases: new Map(cases.map((one) => [one.name, one])),
      traces: readJson<RawTraces>(`${FIXTURE}expectations.json`).targets,
    };
  }
  return fixture;
}

/** The targets B1076 measured, by id (the folders of its results). */
export const B1076_TARGETS: readonly string[] = readdirSync(RESULTS, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort();

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, 'utf8')) as T;
}

/**
 * One subject's cases on one target (its id, as a folder of `results/` names it), each with that
 * target's trace under its key without `mc-`, as {@link playCase} reads it.
 */
export function loadB1076Cases(target: string, subject: B1076Subject): readonly B1076Case[] {
  const key = target.replace(/^mc-/, '');
  const cases = readJson<{ cases: RawCase[] }>(`${RESULTS}${target}/cases-${subject}.json`).cases;
  const traces = readJson<RawTraces>(`${RESULTS}${target}/traces-${subject}.json`).targets[target];
  const grown = readFixture();
  return cases.map((spike): B1076Case => {
    const held = grown.cases.get(spike.name);
    const heldTrace = grown.traces[target]?.[spike.name];
    if (held !== undefined && held.group === subject && heldTrace !== undefined) {
      const one: RawCase = {
        name: spike.name,
        group: spike.group,
        subject: spike.subject,
        build: held.build,
        steps: held.steps,
        lo: held.lo,
        hi: held.hi,
        ...(held.setup === undefined ? {} : { setup: held.setup }),
        ...(held.settle === undefined ? {} : { settle: held.settle }),
        measured: spike.measured,
        ...(spike.variants === undefined ? {} : { variants: spike.variants }),
        ...(spike.meta === undefined ? {} : { meta: spike.meta }),
      };
      return {
        ...caseOf(one, key, heldTrace),
        fixture: {
          floor: 'cleared',
          ...(held.compareOnly === undefined
            ? {}
            : { compareOnly: held.compareOnly.map((pos) => pos.join(',')) }),
        },
      };
    }
    const recorded = traces?.[spike.name];
    if (recorded === undefined) {
      throw new Error(`B1076 ${target} ${subject}: no trace for ${spike.name}`);
    }
    return caseOf(spike, key, recorded);
  });
}

/** A case in the harness's shape with one target's trace, under its key without `mc-`. */
function caseOf(
  one: RawCase,
  key: string,
  recorded: { readonly end: number; readonly trace: SpikeCase['targets'][string]['trace'] },
): B1076Case {
  return {
    name: one.name,
    group: one.group,
    subject: one.subject,
    build: one.build,
    steps: one.steps,
    lo: one.lo,
    hi: one.hi,
    ...(one.setup === undefined ? {} : { setup: one.setup }),
    ...(one.settle === undefined ? {} : { settle: one.settle }),
    measured: one.measured,
    ...(one.variants === undefined ? {} : { variants: one.variants }),
    ...(one.meta === undefined ? {} : { meta: one.meta }),
    sameOnBothTargets: false,
    targets: {
      [key]: {
        trace: recorded.trace,
        end: recorded.end,
        runs: one.measured.runs,
        sameTrace: one.measured.sameTrace,
      },
    },
  };
}

/** Every subject's cases on one target. */
export function loadAllB1076Cases(target: string): readonly B1076Case[] {
  return B1076_SUBJECTS.flatMap((subject) => loadB1076Cases(target, subject));
}

/**
 * Plays a B1076 case on its target's facts (`target` is the target's id); a fixture case on the
 * game's cleared floor, at its `compareOnly` blocks, unless the placement says otherwise.
 */
export function playB1076Case(
  one: B1076Case,
  target: string,
  facts: RedstoneFacts,
  placement: Placement = {},
): PlayResult {
  const own: Placement =
    one.fixture === undefined
      ? {}
      : {
          floor: one.fixture.floor,
          ...(one.fixture.compareOnly === undefined
            ? {}
            : { compareOnly: one.fixture.compareOnly }),
        };
  return playCase(one, target.replace(/^mc-/, ''), facts, { ...own, ...placement });
}
