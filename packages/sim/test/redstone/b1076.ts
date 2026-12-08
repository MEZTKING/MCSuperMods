/**
 * The shared reader of the B1076 spike's cases and traces (plan brief B1080;
 * `docs/reference/spikes/b1076/results/<target>/cases-<subject>.json` and
 * `traces-<subject>.json`): each case in the harness's shape with its target's trace, by subject,
 * and a way to play one through {@link playCase}. B1092, B1082 and B1084 use it read-only; B1086
 * extends it to the parity fixture's grown cases.
 *
 * The traces were recorded by the B900 tracer in its flat world (B1076's README, "What was run"),
 * so the cases stand on the flat floor (the harness's default).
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
  return cases.map((one) => {
    const recorded = traces?.[one.name];
    if (recorded === undefined) {
      throw new Error(`B1076 ${target} ${subject}: no trace for ${one.name}`);
    }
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
  });
}

/** Every subject's cases on one target. */
export function loadAllB1076Cases(target: string): readonly B1076Case[] {
  return B1076_SUBJECTS.flatMap((subject) => loadB1076Cases(target, subject));
}

/** Plays a B1076 case on its target's facts (`target` is the target's id). */
export function playB1076Case(
  one: B1076Case,
  target: string,
  facts: RedstoneFacts,
  placement: Placement = {},
): PlayResult {
  return playCase(one, target.replace(/^mc-/, ''), facts, placement);
}
