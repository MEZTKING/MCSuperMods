/**
 * **Measure in Minecraft** on Will it slow the game?'s page (ADR 0154 D7, B1294): while Play's
 * game is in the mod's world, one press asks the runtime to measure the server's ticks with the
 * mod's tick functions and without them (`play.measure`, the runtime's `measure` request), waits
 * for the game's answer in Play's status and reads `measure.json` (`play.measureResult`); the
 * numbers in words beside the preview's estimate. Picking a function to count first asks, as
 * counting runs it once more. Without Play, the commands to type and where their files appear
 * (the spike B1288's S1 to S3), each only where the target's command tree has it.
 *
 * The only part of the page that speaks in milliseconds (D5): real times from the game itself.
 * A lazy chunk of its own (`session/perf-doors.tsx`, which gives it Things to fix's `perfOwnerOf`).
 *
 * Test ids: `perf-measure-start`, `perf-measure-trace`, `perf-measure-confirm`,
 * `perf-measure-state`, `perf-measure-result`, `perf-measure-commands`.
 *
 * @packageDocumentation
 */

import type { Project } from '@msm/core';
import { targetFacts } from '@msm/targets';
import { useEffect, useState } from 'react';
import type { PlayMeasureReport, PlayPlatform, PlayStatus } from '../../../../shared/platform';
import { Button } from '../../components/ui/Button';
import { usePlayStore } from '../../store/play-store';
import type { PerfOwnerOf } from './PerfPage';
import { LEVEL_WORDS } from './perf-words';
import { usePerfReading } from './reading';
import { modLevelOf } from './summary';

/** How long each reading lasts. */
export const MEASURE_SECONDS = 10;
/** How often the status is read while the game measures. */
const POLL_MS = 1_000;

/** The game's commands that help, in words (S1 to S3), by the command tree's literal. */
export const MEASURE_COMMANDS: readonly [name: string, line: string, words: string][] = [
  ['tick', '/tick query', 'how long the last 100 ticks took on average, and the slowest.'],
  [
    'debug',
    '/debug function <your function>',
    'runs that function once and writes every command it ran to debug/debug-trace-<date and time>.txt in the game folder.',
  ],
  [
    'perf',
    '/perf start',
    'on a server only, not in single player: profiles ten seconds and writes a report naming each tick function’s share to debug/profiling/ in the server’s folder.',
  ],
];

/** A time in milliseconds as the page says it: "1.8", "0.06", "50". */
export function msWords(ms: number): string {
  return String(ms >= 0.1 ? Math.round(ms * 10) / 10 : Math.round(ms * 100) / 100);
}

/** The numbers of a measure in words: the headline first. */
export function measureWords(report: PlayMeasureReport): string[] {
  const limit = `${msWords(report.targetMs)} ms is the limit before the game slows`;
  const { withFunctions: on, withoutFunctions: off } = report;
  const cost = off === undefined ? null : on.meanMs - off.meanMs;
  return [
    cost === null
      ? `With your mod, a tick takes about ${msWords(on.meanMs)} ms (${limit}).`
      : cost < 0.01
        ? `Your tick functions cost too little to measure (${limit}).`
        : `Your tick functions take about ${msWords(cost)} ms of each tick (${limit}).`,
    `With your mod: ${msWords(on.meanMs)} ms a tick on average, ${msWords(on.p95Ms)} ms for the slowest in twenty, ${msWords(on.slowestMs)} ms at the slowest.`,
    ...(off === undefined
      ? []
      : [`Without your tick functions: ${msWords(off.meanMs)} ms a tick on average.`]),
    ...(on.meanMs > report.targetMs
      ? ['Ticks take longer than the limit: the game slows down.']
      : []),
  ];
}

/** A trace's counts by line of the project's own function (`null` for a line not found). */
export function traceLines(
  report: PlayMeasureReport,
  project: Project | null,
  ownerOf: PerfOwnerOf,
): { id: string; calls: number; rows: { line: number | null; text: string; count: number }[] }[] {
  return (report.trace?.functions ?? []).map((fn) => {
    const owner = project === null ? null : ownerOf(project, fn.id);
    const data = owner?.kind === 'function' ? (owner.element.data as { lines?: unknown }) : null;
    const lines = Array.isArray(data?.lines) ? (data.lines as unknown[]) : [];
    return {
      id: fn.id,
      calls: fn.calls,
      rows: fn.commands.map((ran) => {
        const at = lines.findIndex(
          (line) => typeof line === 'string' && line.trim() === ran.command,
        );
        return { line: at < 0 ? null : at + 1, text: ran.command, count: ran.count };
      }),
    };
  });
}

/** How a measure ended. */
export type MeasureEnd = { report: PlayMeasureReport } | { message: string };

/** The page's line when the game did not answer in time, or another request answered first. */
export const NO_ANSWER =
  'Minecraft did not answer in time. Keep the game running and not paused, then try again.';

/**
 * Asks Play to measure and waits for the game's answer (the status's `handled` of its `seq`),
 * then reads the numbers. Never throws: a refusal is the game's or main's plain line.
 */
export async function measureInGame(
  play: Required<Pick<PlayPlatform, 'status' | 'onStatus' | 'measure' | 'measureResult'>>,
  targetId: string,
  trace: string | null,
  waitMs = (2 * MEASURE_SECONDS + 125) * 1_000,
): Promise<MeasureEnd> {
  let seq: number;
  try {
    ({ seq } = await play.measure({
      targetId,
      seconds: MEASURE_SECONDS,
      compareWithout: true,
      trace,
    }));
  } catch (error) {
    return { message: error instanceof Error ? error.message : String(error) };
  }
  const handled = await new Promise<PlayStatus['handled']>((resolve) => {
    let done = false;
    const finish = (value: PlayStatus['handled']) => {
      if (done) return;
      done = true;
      off();
      clearInterval(poll);
      clearTimeout(limit);
      resolve(value);
    };
    const seen = (status: PlayStatus) => {
      if ((status.handled?.seq ?? 0) >= seq) finish(status.handled);
    };
    const poll = setInterval(() => play.status(targetId).then(seen, () => {}), POLL_MS);
    const limit = setTimeout(() => finish(null), waitMs);
    const off = play.onStatus(seen);
  });
  if (handled === null || handled.seq !== seq) return { message: NO_ANSWER };
  if (!handled.ok) return { message: handled.message ?? 'The measure stopped; see the game log.' };
  const report = await play.measureResult(targetId, seq).catch(() => null);
  return report === null
    ? { message: 'Minecraft measured, but its numbers could not be read. Try again.' }
    : { report };
}

/** The part of the page. */
export default function MeasureInGame(props: {
  /** Where a function points (`session/perf-checks.ts` `perfOwnerOf`). */
  readonly ownerOf: PerfOwnerOf;
  readonly session: {
    readonly snapshot: { readonly project: Project | null };
    subscribe(listener: (snapshot: { readonly project: Project | null }) => void): () => void;
  };
}) {
  const { session } = props;
  const [project, setProject] = useState(session.snapshot.project);
  useEffect(() => session.subscribe((next) => setProject(next.project)), [session]);
  const status = usePlayStore((state) => state.status);
  const play = usePlayStore((state) => state.host?.play);
  const summary = usePerfReading((state) => state.summary);
  const [trace, setTrace] = useState('');
  const [asking, setAsking] = useState(false);
  const [measuring, setMeasuring] = useState(false);
  const [end, setEnd] = useState<MeasureEnd | null>(null);

  const inWorld = status?.state === 'test-world' || status?.state === 'game-world';
  if (
    status === null ||
    !inWorld ||
    play?.measure === undefined ||
    play.measureResult === undefined
  ) {
    const names = targetFacts(status?.targetId ?? project?.targets[0] ?? '')?.commands
      ?.vanillaNames;
    return (
      <div data-testid="perf-measure-commands" className="flex flex-col gap-1 text-sm">
        <p className="m-0">
          Press Play and open your test world, then measure here. Or type these in a world with
          cheats on:
        </p>
        <ul className="m-0 flex flex-col gap-0.5 pl-4">
          {MEASURE_COMMANDS.filter(([name]) => names?.includes(name) ?? true).map(
            ([name, line, words]) => (
              <li key={name}>
                <code className="font-mono text-xs">{line}</code>: {words}
              </li>
            ),
          )}
        </ul>
      </div>
    );
  }

  const start = async (): Promise<void> => {
    setAsking(false);
    setMeasuring(true);
    setEnd(null);
    const api = play as Required<
      Pick<PlayPlatform, 'status' | 'onStatus' | 'measure' | 'measureResult'>
    >;
    setEnd(await measureInGame(api, status.targetId, trace === '' ? null : trace));
    setMeasuring(false);
  };
  const ids = (summary?.functions ?? []).map((fn) => fn.id);
  const words = end !== null && 'report' in end ? measureWords(end.report) : null;

  return (
    <div className="flex flex-col gap-1 text-sm">
      <label className="flex flex-wrap items-center gap-2">
        Also count the commands of
        <select
          data-testid="perf-measure-trace"
          value={trace}
          disabled={measuring}
          onChange={(event) => setTrace(event.target.value)}
        >
          <option value="">no function</option>
          {ids.map((id) => (
            <option key={id} value={id}>
              {id}
            </option>
          ))}
        </select>
      </label>
      {asking ? (
        <span className="flex flex-wrap items-center gap-2">
          Counting runs {trace} once more, so whatever it does happens again in your world.
          <Button data-testid="perf-measure-confirm" onClick={() => void start()}>
            Measure and run it once more
          </Button>
          <Button onClick={() => setAsking(false)}>Cancel</Button>
        </span>
      ) : (
        <Button
          data-testid="perf-measure-start"
          disabled={measuring}
          onClick={() => (trace === '' ? void start() : setAsking(true))}
        >
          Measure in Minecraft
        </Button>
      )}
      {measuring && (
        <p data-testid="perf-measure-state" className="m-0">
          Measuring in Minecraft for about {2 * MEASURE_SECONDS + 5} seconds. Keep the game running
          and not paused until it says it is done.
        </p>
      )}
      {end !== null && 'message' in end && (
        <p data-testid="perf-measure-state" className="m-0 text-warning">
          {end.message}
        </p>
      )}
      {words !== null && end !== null && 'report' in end && (
        <div data-testid="perf-measure-result" className="flex flex-col gap-1">
          <p className="m-0 font-semibold">{words[0]}</p>
          {summary !== null && (
            <p className="m-0">
              MCSuperMods’ estimate from the preview: {LEVEL_WORDS[modLevelOf(summary)]}.
            </p>
          )}
          {words.slice(1).map((line) => (
            <p key={line} className="m-0">
              {line}
            </p>
          ))}
          {traceLines(end.report, project, props.ownerOf).map((fn) => (
            <div key={fn.id} className="flex flex-col">
              <span className="font-medium">
                {fn.id}, called {fn.calls} {fn.calls === 1 ? 'time' : 'times'}:
              </span>
              {fn.rows.map((row) => (
                <span key={`${row.line} ${row.text}`}>
                  {row.line === null ? '' : `line ${row.line}: `}
                  <code className="font-mono text-xs">{row.text}</code> ran {row.count}{' '}
                  {row.count === 1 ? 'time' : 'times'}
                </span>
              ))}
            </div>
          ))}
          {end.report.notes.map((note) => (
            <p key={note.id} className="m-0 text-muted">
              {note.text}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
