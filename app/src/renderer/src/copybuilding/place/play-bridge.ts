/**
 * **In the game** through Play (ADR 0145 D11, A3; B1122, B1129): asking the running game to run
 * a building's function at a spot and waiting for its answer in Play's status. Pure over the
 * bridge it is given, so it runs in Node tests.
 *
 * Main writes the runtime's `request.json`; the window cannot. The bridge's `runFunction` is the
 * Play service's call that writes `nextRunFunctionRequest(...)` (`@msm/interop`
 * `fabric/dev-session.ts`) and answers its `seq`; until main offers it, {@link playBridge}
 * leaves it out and the dialog gives the line to type instead. A runtime of 1.5.28 or older
 * never answers the request: {@link runInGame} then ends with `no_answer` after its time limit,
 * and the dialog gives the line too.
 *
 * @packageDocumentation
 */

import type { CopyBuildingVec3 } from '../../../../shared/copy-building';
import type { PlayPlatform } from '../../../../shared/platform';
import type { PlaySeen } from './place-model';

/** A building's function and where to run it. */
export interface RunFunctionInput {
  targetId: string;
  /** `<namespace>:build/...`. */
  function: string;
  dimension: string;
  position: CopyBuildingVec3;
}

/** What the dialog needs of Play. */
export interface PlayBridge {
  status(targetId: string): Promise<PlaySeen>;
  onStatus(listener: (status: PlaySeen) => void): () => void;
  /**
   * Writes a `run_function` request for the running game and answers its `seq`; rejects when no
   * game of `targetId` runs. Absent while main does not offer it.
   */
  runFunction?(input: RunFunctionInput): Promise<{ seq: number }>;
}

/** Play's service as the dialog's bridge, with `runFunction` when main offers it. */
export function playBridge(play: PlayPlatform | undefined): PlayBridge | null {
  if (play === undefined) return null;
  const run = (play as PlayPlatform & Partial<Pick<PlayBridge, 'runFunction'>>).runFunction;
  return {
    status: (targetId) => play.status(targetId) as Promise<PlaySeen>,
    onStatus: (listener) => play.onStatus((status) => listener(status as PlaySeen)),
    ...(typeof run === 'function' ? { runFunction: (input) => run.call(play, input) } : {}),
  };
}

/** How a run in the game ended. */
export type GameRun =
  | { type: 'started' }
  | { type: 'refused'; message: string }
  /** No answer in time (an older runtime) or another request answered first. */
  | { type: 'no_answer' };

/** How long the game has to answer: a part of a building takes well under a second (A3). */
export const RUN_ANSWER_MS = 20_000;
const POLL_MS = 1_000;

/** The runtime's line when the function returned but said nothing more (B1122). */
const NOT_PLACED = 'The building could not be placed; see the game log.';

/**
 * Asks Play to run `input` and waits for its answer: `started` when the function's first part
 * has run (`handled.result`), `refused` with the runtime's sentence, `no_answer` after
 * `timeoutMs`.
 *
 * @throws Error When the bridge has no `runFunction`, or writing the request failed.
 */
export async function runInGame(
  bridge: PlayBridge,
  input: RunFunctionInput,
  timeoutMs = RUN_ANSWER_MS,
  pollMs = POLL_MS,
): Promise<GameRun> {
  if (bridge.runFunction === undefined) throw new Error('Play cannot run a function here.');
  const { seq } = await bridge.runFunction(input);
  return new Promise<GameRun>((resolve) => {
    let done = false;
    const finish = (run: GameRun) => {
      if (done) return;
      done = true;
      off();
      clearInterval(poll);
      clearTimeout(limit);
      resolve(run);
    };
    const seen = (status: PlaySeen) => {
      const handled = status.handled;
      if (handled === null || handled.seq < seq) return;
      if (handled.seq > seq) return finish({ type: 'no_answer' });
      if (handled.ok && handled.result === 'started') return finish({ type: 'started' });
      finish({ type: 'refused', message: handled.message ?? NOT_PLACED });
    };
    const off = bridge.onStatus(seen);
    const poll = setInterval(() => {
      bridge.status(input.targetId).then(seen, () => {});
    }, pollMs);
    const limit = setTimeout(() => finish({ type: 'no_answer' }), timeoutMs);
  });
}
