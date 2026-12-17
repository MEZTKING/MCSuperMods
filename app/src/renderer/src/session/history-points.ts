/**
 * Points made by themselves (ADR 0153 D3, D11; B1277): after every save, before a big change,
 * when the mod was changed outside MCSuperMods, a named point and the published mark. This
 * part is in first paint (ADR 0153 D13: about 1,000 bytes) and only queues; the work (the mod
 * serialised by core's own writer, the label in words, the outside check, the failure
 * sentences) is in `history-run.ts`, loaded on the first point. A job never rejects and never
 * holds a save: a failure is one status line.
 *
 * @packageDocumentation
 */

import type { ElementKindRegistry, ProjectFileSystem } from '@msm/core';
import type {
  HistoryPlatform,
  HistoryRecordAnswer,
  HistoryRecordRequest,
} from '../../../shared/history';
import type { HistoryRunState } from './history-run';

/** The project setting that turns new points off: `{ "enabled": false }` (ADR 0153 D9). */
export const HISTORY_SETTING = 'msm.history';

type Jobs = Pick<
  typeof import('./history-run'),
  'opened' | 'afterSave' | 'before' | 'named' | 'published' | 'settle'
>;
type Rest<F> = F extends (state: HistoryRunState, ...rest: infer A) => unknown ? A : never;

/** The open mod's points, made by themselves; one per session, none for a scratch session. */
export class HistoryPoints {
  readonly #state: HistoryRunState | null;
  #queue: Promise<unknown> = Promise.resolve();
  #mod = 0;
  /**
   * Who changed the mod since the last point while working together (ADR 0162 D6): a save's or
   * a named point's label ends "by Ben" ("Ruby block changed by Ben"). Empty otherwise.
   */
  readonly authors = new Set<string>();
  /** Sees every file written through {@link watch} (working together's bytes, ADR 0162 D-n). */
  onWrite: ((path: string, data: Uint8Array) => void) | null = null;
  /** No points while set: a guest's copy, whose history is the host's (ADR 0162 D-e). */
  off = false;

  /**
   * @param history - Main's history services; without them no point is ever made.
   * @param registry - The session's kinds, for the files' folders and the labels.
   */
  constructor(history: HistoryPlatform | undefined, registry: ElementKindRegistry) {
    this.#state =
      history === undefined
        ? null
        : {
            history: { ...history, record: (request) => this.#record(history, request) },
            registry,
            touched: new Set(),
          };
  }

  /** `fs`, noting the files written or removed through it (the pictures and sounds, for labels). */
  watch(fs: ProjectFileSystem): ProjectFileSystem {
    const touched = this.#state?.touched;
    return {
      ...fs,
      writeFile: (path, data) => {
        touched?.add(path);
        this.onWrite?.(path, data);
        return fs.writeFile(path, data);
      },
      remove: (path) => {
        touched?.add(path);
        return fs.remove(path);
      },
    };
  }

  async #record(
    history: HistoryPlatform,
    request: HistoryRecordRequest,
  ): Promise<HistoryRecordAnswer> {
    const names = [...this.authors];
    if (names.length === 0 || (request.kind !== 'save' && request.kind !== 'named')) {
      return history.record(request);
    }
    const by = new Intl.ListFormat('en-GB').format(names);
    const answer = await history.record({ ...request, label: `${request.label} by ${by}` });
    if (answer.ok) for (const name of names) this.authors.delete(name);
    return answer;
  }

  /**
   * Runs one of `history-run.ts`'s jobs after the ones before it, while the same mod is open
   * (`opened` starts a new mod; `settle` only waits for the others). Never rejects; resolves
   * with `null` when no history is kept.
   */
  run<K extends keyof Jobs>(
    job: K,
    ...args: Rest<Jobs[K]>
  ): Promise<Awaited<ReturnType<Jobs[K]>> | null> {
    type Result = Awaited<ReturnType<Jobs[K]>> | null;
    const state = this.#state;
    if (state === null || this.off) return Promise.resolve(null);
    if (job === 'opened') {
      this.#mod += 1;
      this.authors.clear();
    }
    const mod = this.#mod;
    const next = this.#queue
      .then(async (): Promise<Result> => {
        if (mod !== this.#mod) return null;
        const run = (await import('./history-run'))[job] as (
          state: HistoryRunState,
          ...rest: unknown[]
        ) => Promise<Result>;
        return run(state, ...args);
      })
      .catch((): Result => null);
    this.#queue = next;
    return next;
  }
}
