/**
 * The words of Will it slow the game? (ADR 0154 D3, D5, D10; B1291): the levels, how often a
 * function runs, each finding and its suggestion, and the run's sentences. Plain British English;
 * commands are shown as the user wrote them; no finding id (ids are under More options) and never
 * a time in milliseconds outside Measure in Minecraft (D5).
 *
 * @packageDocumentation
 */

import type { PerfFinding, PerfFindingId, PerfLevel, PerfRate } from '@msm/sim';
import { functionWords } from '../functions/starters';

/** A level's word. */
export const LEVEL_WORDS: Readonly<Record<PerfLevel, string>> = {
  light: 'Light',
  busy: 'Busy',
  heavy: 'Heavy',
};

/** How often a function can run (D2). */
export const RATE_WORDS: Readonly<Record<PerfRate, string>> = {
  'every-tick': 'Every tick (20 times a second)',
  often: 'Often',
  once: 'Once',
  nothing: 'Nothing starts this',
};

/** MSM's rule of thumb, said wherever a level is (D5). */
export const RULE_OF_THUMB =
  'MSM’s estimate from running your functions in the preview. Measure in Minecraft for real times.';

/** The honest limits (D10). */
export const NOT_CHECKED =
  'Command blocks, redstone clocks and Paper servers are not part of this check.';

const count = (value: number | undefined): string => (value ?? 0).toLocaleString('en-GB');

const name = (finding: PerfFinding, key: string, fallback: string): string =>
  finding.names?.[key] ?? fallback;

/** What each finding says, from its numbers and names. */
const FINDING_WORDS: Readonly<Record<PerfFindingId, (finding: PerfFinding) => string>> = {
  'perf.all-entities': (f) =>
    `${name(f, 'selector', '@e')} looks at every mob and thing in the world, and this function runs often.`,
  'perf.entities-squared': (f) =>
    `${name(f, 'inner', '@e')} is checked for each of ${name(f, 'outer', 'many mobs and things')}: every one against every one, which gets slow fast when there are many.`,
  'perf.execute-as-all': (f) =>
    `${name(f, 'selector', '@e')} runs the rest of the line for every mob and thing, 20 times a second.`,
  'perf.big-fill': (f) =>
    (f.numbers.blocks ?? 0) > (f.numbers.limit ?? Number.POSITIVE_INFINITY)
      ? `Changes ${count(f.numbers.blocks)} blocks in one command, over Minecraft’s limit of ${count(f.numbers.limit)}: the game refuses it.`
      : `Changes ${count(f.numbers.blocks)} blocks in one command (Minecraft allows ${count(f.numbers.limit)}).`,
  'perf.recursion': (f) =>
    `Runs itself again round a loop of ${count(f.numbers.functions)} function${f.numbers.functions === 1 ? '' : 's'} with nothing to stop it.`,
  'perf.schedule-every-tick': (f) =>
    `Schedules ${functionWords(name(f, 'scheduled', f.function))} a tick later, again and again.`,
  'perf.nbt-every-tick': (f) =>
    `Reads the data of ${name(f, 'selector', 'mobs and things')} 20 times a second, which is slow.`,
  'perf.macro-every-tick': (f) =>
    `Calls ${functionWords(name(f, 'called', f.function))} with values 20 times a second; each new set of values costs more.`,
  'perf.long-tick': (f) =>
    `Can run ${count(f.numbers.commands)} commands each time, 20 times a second${f.numbers.loop === 1 ? ' (a loop counted once)' : ''}.`,
  'perf.over-limit': (f) =>
    `Can run ${count(f.numbers.commands)} commands in one go, over Minecraft’s limit of ${count(f.numbers.limit)}: the game stops it part way.`,
  'perf.load-heavy': (f) =>
    f.numbers.chunks !== undefined
      ? `Keeps ${count(f.numbers.chunks)} chunks loaded from when the world loads.`
      : `Changes ${count(f.numbers.blocks)} blocks when the world loads.`,
};

/** What to do about each finding (D3's suggestions). */
const SUGGESTION_WORDS: Readonly<Record<PerfFindingId, (finding: PerfFinding) => string>> = {
  'perf.all-entities': (f) =>
    f.names?.kind !== undefined
      ? `Name the kind (type=${f.names.kind}), a distance or a tag.`
      : 'Name the kind (type=), a distance or a tag.',
  'perf.entities-squared': () => 'Check from one side only, or tag the few that matter.',
  'perf.execute-as-all': () => 'Run it less often, or narrow it.',
  'perf.big-fill': () => 'Split it over several ticks, or make it smaller.',
  'perf.recursion': () => 'Add a check that stops it, or use schedule.',
  'perf.schedule-every-tick': () =>
    'Put the function in the list that runs every tick, or wait longer.',
  'perf.nbt-every-tick': () => 'Use a score or a tag instead.',
  'perf.macro-every-tick': () => 'Pass the values once, or use scores.',
  'perf.long-tick': () => 'Look at its biggest lines, or run them less often.',
  'perf.over-limit': () => 'Split it into smaller parts.',
  'perf.load-heavy': () => 'Do it once, when a player asks for it.',
};

/** A finding in words. */
export const findingWords = (finding: PerfFinding): string => FINDING_WORDS[finding.id](finding);

/** A finding's suggestion in words. */
export const suggestionWords = (finding: PerfFinding): string =>
  SUGGESTION_WORDS[finding.id](finding);

/** A count of commands in words. */
export const commandsWords = (commands: number): string =>
  `${count(commands)} command${commands === 1 ? '' : 's'}`;

/** Where the run's limit came from (B1290's `limit.from`). */
export function limitWords(limit: { commands: number; from: 'game' | 'preview' }): string {
  return limit.from === 'game'
    ? `Each run could take up to ${count(limit.commands)} commands, Minecraft’s own limit.`
    : `Minecraft’s limit is not known for this version, so the preview’s own ${count(limit.commands)} commands a tick stood in.`;
}

/** The run stopped by its time limit (B1290's `stoppedByTime`). */
export const stoppedWords = (ran: number, asked: number): string =>
  `The run stopped after ${count(ran)} of ${count(asked)} ticks: the preview took too long.`;

/** Lines the preview counted but does not run (B1290's `notRunCommands`). */
export const NOT_RUN_WORDS = 'Counted, not run (only Minecraft runs these):';
