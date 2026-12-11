/**
 * The plain words of Will it slow the game?'s warnings in Things to fix (ADR 0154 D9; codes of
 * `perf-checks.ts`, B1292): the findings that can be Heavy, and the two always warned. A chunk of
 * its own, merged into `PLAIN_PROBLEMS` by `plain-problems.ts` once that module loads, so it
 * stays out of the first paint (ADR 0126 D4). The function, line and command are under Show
 * details; no finding id is shown.
 *
 * @packageDocumentation
 */

import { entry, type PlainProblemEntry } from './plain-problems';

/** The entries of the performance warnings, keyed by problem code. */
export const PERF_PLAIN_PROBLEMS: Readonly<Record<string, PlainProblemEntry>> = {
  'perf.entities-squared': entry(
    (t) =>
      `${t} checks every mob and thing against every other one, which gets slow fast when there are many. Check from one side only, or tag the few that matter.`,
  ),
  'perf.big-fill': entry(
    (t) =>
      `${t} changes more blocks in one command than Minecraft allows, so the game refuses it. Split it into smaller parts, or make it smaller.`,
  ),
  'perf.nbt-every-tick': entry(
    (t) =>
      `${t} reads the data of many mobs and things 20 times a second, which is slow. Use a score or a tag instead.`,
  ),
  'perf.long-tick': entry(
    (t) =>
      `${t} runs 20 times a second and can run a great many commands each time. Run its biggest line less often.`,
  ),
  'perf.over-limit': entry(
    (t) =>
      `${t} can run more commands in one go than Minecraft allows, so the game stops it part way. Split it.`,
  ),
  'perf.recursion': entry(
    (t) =>
      `${t} calls itself round in a loop with nothing to stop it. Add a check that stops it, or use schedule.`,
  ),
};
