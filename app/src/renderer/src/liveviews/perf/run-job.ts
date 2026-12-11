/**
 * **Run it for ten seconds** in the live views worker (ADR 0154 D4; B1291): `@msm/sim`'s
 * `measureRun` (B1290) over the lowered mod and the scenario the page picked. A chunk of its own,
 * loaded by the worker with a dynamic import on the first run, so the run's world, mobs and
 * player stay out of the worker until then.
 *
 * @packageDocumentation
 */

import { measureRun, type PerfRun, type PerfRunTarget, type SimFiles } from '@msm/sim';
import type { PerfRunInput } from './summary';

/** Runs the mod's functions on the input's scenario and answers what the meter counted. */
export function perfRun(input: PerfRunInput, target: PerfRunTarget): PerfRun {
  const files: SimFiles = new Map(Object.entries(input.files));
  return measureRun(
    files,
    target,
    input.scenario,
    input.ticks === undefined ? {} : { ticks: input.ticks },
  );
}
