/**
 * The lane `perf`'s reading (ADR 0154 D3, D8; B1291), in the live views worker: the mod's
 * lowered functions read by `@msm/sim`'s `readPerformance` (B1289: the engine's own command
 * reader, never run) and cut down to a {@link PerfSummary}. **Run it for ten seconds** is
 * `run-job.ts`, loaded by the worker only when a run is asked for.
 *
 * Imported only by `worker.ts` (and tests).
 *
 * @packageDocumentation
 */

import { type PerfTarget, readPerformance, type SimFiles } from '@msm/sim';
import { type PerfReadInput, type PerfSummary, summarisePerfReading } from './summary';

/** The reading of the files in `input` for a target's folders and game rules. */
export function perfReading(input: PerfReadInput, target: PerfTarget): PerfSummary {
  const files: SimFiles = new Map(Object.entries(input.files));
  return summarisePerfReading(readPerformance(files, target));
}
