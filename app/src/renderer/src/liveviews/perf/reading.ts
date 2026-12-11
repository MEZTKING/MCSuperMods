/**
 * Will it slow the game?'s reading on the main thread (ADR 0154 D1, D8; B1291): the live views
 * worker's lane `perf` asked once for every lowering, and its answer kept where the page, the
 * Function editor's **How heavy it is** line and **What this mod does** read it.
 *
 * - **Every lowering.** The window registers {@link readPerfNow} with Things to fix's
 *   `setPerfFindingsSource` (B1292; `session/perf-doors.tsx`): after each check pass (the
 *   session's lowering debounce) the session hands over the project and its lowering; the lane reads the lowered functions in the
 *   worker, a newer pass cancelling an older one in the lane, and the findings go back to the
 *   session as warnings and into {@link usePerfReading} for the views. The page reads at once when
 *   it opens on a mod not read yet ({@link readPerfNow}).
 * - **The run on request.** {@link runPerfCheck} runs the last lowering for ten seconds in the
 *   lane `perf:run` (`measureRun`, loaded by the worker on the first run).
 *
 * The worker's files: only the function, function tag, advancement, enchantment and dialog
 * folders go to the reading; the run takes the whole lowered mod as text (pictures and sounds
 * left out), which is kept here between runs.
 *
 * @packageDocumentation
 */

import type { Project } from '@msm/core';
import type { OutputFile, TargetFacts } from '@msm/plugin-api';
import type { PerfFinding, PerfScenario } from '@msm/sim';
import { create } from 'zustand';
import { type LiveViewClient, sharedLiveViewClient } from '../client';
import { factsOf } from '../frame/live-data';
import type { PerfRun, PerfSummary } from './summary';

/** What the session hands over after a pass (Things to fix's `PerfFindingsInput`, B1292). */
export interface PerfReadingInput {
  readonly project: Project;
  lower(): Promise<{ readonly files: readonly OutputFile[] }>;
}

/** The lane of the reading (one a window: a newer lowering cancels the older reading). */
export const PERF_LANE = 'perf';
/** The lane of **Run it for ten seconds**. */
export const PERF_RUN_LANE = 'perf:run';

/** What the views read. */
export interface PerfReadingState {
  /** The last reading, or `null` before the first. */
  readonly summary: PerfSummary | null;
  /** How many readings have come in (each edit's makes one more). */
  readonly count: number;
  /** When the last came in (`performance.now()`), and the worker's time for it. */
  readonly at: number;
  readonly ms: number;
  /** A reading is under way. */
  readonly reading: boolean;
}

/** The reading's store. */
export const usePerfReading = create<PerfReadingState>(() => ({
  summary: null,
  count: 0,
  at: 0,
  ms: 0,
  reading: false,
}));

const decoder = new TextDecoder();

/** Files the run never needs: pictures and sounds. */
const SKIPPED = /\.(png|ogg|jpg|jpeg|gif|webp|wav|mp3)$/i;
/** Files read as text. */
const TEXT = /\.(json|mcfunction|mcmeta|txt|lang|properties|snbt)$/i;

/** The folders the reading looks at, of a target's facts. */
export function perfFolders(facts: Pick<TargetFacts, 'folders'>): string[] {
  const data = facts.folders.data as Readonly<Partial<Record<string, string>>>;
  const folders = [data.function, data.advancement, data.enchantment, data.dialog];
  if (data.tags !== undefined && data.function !== undefined) {
    folders.push(`${data.tags}/${data.function}`);
  }
  return folders.filter((folder): folder is string => folder !== undefined);
}

/** A lowered file's contents as the worker takes them. */
function contentsOf(file: OutputFile): string | Uint8Array {
  const contents = file.contents;
  if (!(contents instanceof Uint8Array)) return JSON.stringify(contents);
  return TEXT.test(file.path) ? decoder.decode(contents) : contents;
}

/** The lowered files split for the worker: the reading's (text) and the run's. */
export function perfFilesOf(
  files: readonly OutputFile[],
  facts: Pick<TargetFacts, 'folders'>,
): {
  readonly read: Record<string, string>;
  readonly all: Record<string, string | Uint8Array>;
} {
  const folders = perfFolders(facts);
  const pattern = new RegExp(
    `^data/[a-z0-9_.-]+/(?:${folders.map((f) => f.replace(/[.]/g, '\\.')).join('|')})/`,
  );
  const read: Record<string, string> = {};
  const all: Record<string, string | Uint8Array> = {};
  for (const file of files) {
    if (SKIPPED.test(file.path)) continue;
    const contents = contentsOf(file);
    all[file.path] = contents;
    if (pattern.test(file.path)) {
      read[file.path] = typeof contents === 'string' ? contents : decoder.decode(contents);
    }
  }
  return { read, all };
}

/** What the run needs of the last lowering. */
interface Lowered {
  readonly facts: TargetFacts;
  readonly files: Record<string, string | Uint8Array>;
}

let lastLowered: Lowered | null = null;
let clientOverride: LiveViewClient | null = null;

/** The client the lane uses (tests pass a stubbed one; `null`: the app's shared one). */
export function setPerfClient(client: LiveViewClient | null): void {
  clientOverride = client;
}

const clientOf = (): LiveViewClient => clientOverride ?? sharedLiveViewClient();

/** The project's target facts (through the live views' own `factsOf`, in the same chunk). */
const factsFor = (input: Pick<PerfReadingInput, 'project'>): TargetFacts | null =>
  factsOf(input.project);

/**
 * Reads the project's lowered functions in the worker and keeps the answer (the source Things to
 * fix calls after each pass): its findings, or `null` when the reading was replaced by a newer
 * one or cannot be made (no worker, no facts).
 */
export async function readPerfNow(input: PerfReadingInput): Promise<PerfFinding[] | null> {
  const facts = factsFor(input);
  if (facts === null) return null;
  const client = clientOf();
  usePerfReading.setState({ reading: true });
  try {
    const lowered = await input.lower();
    const { read, all } = perfFilesOf(lowered.files, facts);
    lastLowered = { facts, files: all };
    const data = client.setData({ project: {}, vanilla: null, facts });
    const started = performance.now();
    const summary = await client.run(PERF_LANE, data, { kind: 'perf_read', files: read });
    if (summary === null) return null;
    const now = performance.now();
    usePerfReading.setState((state) => ({
      summary,
      count: state.count + 1,
      at: now,
      ms: Math.round(now - started),
      reading: false,
    }));
    return summary.findings as PerfFinding[];
  } catch {
    usePerfReading.setState({ reading: false });
    return null;
  }
}

/**
 * Whether the lane can answer: a worker can be made, or a test gave its client. The window
 * registers {@link readPerfNow} as Things to fix's source only then (`session/perf-doors.tsx`).
 */
export const perfLaneAvailable = (): boolean =>
  clientOverride !== null || typeof Worker !== 'undefined';

/** Forgets the reading (a mod closed, or a test). */
export function clearPerfReading(): void {
  lastLowered = null;
  usePerfReading.setState({
    summary: null,
    count: 0,
    at: 0,
    ms: 0,
    reading: false,
  });
}

/** Whether a run can be made: a lowering is held. */
export const canRunPerfCheck = (): boolean => lastLowered !== null;

let runs = 0;

/**
 * Runs the last lowering for ten seconds on `scenario` (D4) in the lane `perf:run`; `null` when
 * nothing is lowered yet or a newer run replaced it.
 */
export async function runPerfCheck(scenario: PerfScenario): Promise<PerfRun | null> {
  const lowered = lastLowered;
  if (lowered === null) return null;
  const client = clientOf();
  const data = client.setData({ project: {}, vanilla: null, facts: lowered.facts });
  runs += 1;
  return client.run(PERF_RUN_LANE, data, {
    kind: 'perf_run',
    files: lowered.files,
    scenario,
    run: runs,
  });
}
