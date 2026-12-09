/**
 * Main's side of Convert a world's jobs process (B1145): started on the first job, stopped
 * after a quiet spell and when the app quits; every job has a number, its progress and its
 * cancel. A process that ends while jobs wait rejects them in plain words (a world too large
 * for the process's heap ends the process, never the app).
 *
 * @packageDocumentation
 */

import type { ConvertAbortSignal } from '@msm/interop';
import type {
  ConvertJobProgress,
  ConvertJobRequest,
  ConvertJobResult,
  FromJobs,
  ToJobs,
} from './protocol';

/** The process as the client uses it (Electron's `UtilityProcess`, or a test's double). */
export interface JobsChild {
  postMessage(message: ToJobs): void;
  onMessage(listener: (message: FromJobs) => void): void;
  onExit(listener: (code: number | null) => void): void;
  kill(): void;
}

/** The start of a rejected job's message when it was cancelled. */
export const JOB_CANCELLED = 'convertWorld.cancelled';

/** What a job rejects with when it was cancelled. */
export class JobCancelledError extends Error {
  constructor() {
    super(`${JOB_CANCELLED}: The work was stopped.`);
    this.name = 'JobCancelledError';
  }
}

/** The client. */
export interface JobsClient {
  run<T extends ConvertJobRequest>(
    request: T,
    options?: { onProgress?(progress: ConvertJobProgress): void; signal?: ConvertAbortSignal },
  ): Promise<ConvertJobResult<T['type']>>;
  /** Stops the process; waiting jobs reject. */
  dispose(): void;
}

/** How long the process may sit without a job before it is stopped. */
export const JOBS_IDLE_MS = 2 * 60 * 1000;

interface Pending {
  resolve(result: unknown): void;
  reject(error: Error): void;
  onProgress?(progress: ConvertJobProgress): void;
}

/** Creates the client; `start` starts a process. */
export function createJobsClient(
  start: () => Promise<JobsChild>,
  idleMs: number = JOBS_IDLE_MS,
): JobsClient {
  let child: Promise<JobsChild> | null = null;
  let nextJob = 1;
  const pending = new Map<number, Pending>();
  let idle: ReturnType<typeof setTimeout> | null = null;

  const stop = (reason: string): void => {
    const current = child;
    child = null;
    if (idle !== null) clearTimeout(idle);
    idle = null;
    for (const [job, waiting] of pending) {
      pending.delete(job);
      waiting.reject(new Error(reason));
    }
    void current?.then(
      (process) => process.kill(),
      () => undefined,
    );
  };

  const armIdle = (): void => {
    if (idle !== null) clearTimeout(idle);
    idle = null;
    if (pending.size > 0) return;
    idle = setTimeout(() => {
      if (pending.size === 0) stop('The world converter’s helper was stopped.');
    }, idleMs);
    (idle as { unref?: () => void }).unref?.();
  };

  const ensure = (): Promise<JobsChild> => {
    if (child !== null) return child;
    const started = start().then((process) => {
      process.onMessage((message) => {
        const waiting = pending.get(message.job);
        if (waiting === undefined) return;
        if (message.kind === 'progress') {
          waiting.onProgress?.(message.progress);
          return;
        }
        pending.delete(message.job);
        if (message.kind === 'done') waiting.resolve(message.result);
        else
          waiting.reject(message.cancelled ? new JobCancelledError() : new Error(message.message));
        armIdle();
      });
      process.onExit((code) => {
        if (child !== started) return;
        child = null;
        for (const [job, waiting] of pending) {
          pending.delete(job);
          waiting.reject(
            new Error(
              `The world converter’s helper stopped${code === null ? '' : ` (code ${code})`}: the world may be too large for this computer’s memory.`,
            ),
          );
        }
      });
      return process;
    });
    child = started;
    started.catch(() => {
      if (child === started) child = null;
    });
    return started;
  };

  return {
    async run(request, options = {}) {
      if (idle !== null) clearTimeout(idle);
      idle = null;
      const signal = options.signal;
      if (signal?.aborted === true) throw new JobCancelledError();
      const process = await ensure();
      const job = nextJob++;
      return new Promise((resolve, reject) => {
        const onAbort = (): void => process.postMessage({ kind: 'cancel', job });
        signal?.addEventListener('abort', onAbort, { once: true });
        const done = (): void => signal?.removeEventListener('abort', onAbort);
        pending.set(job, {
          resolve: (result) => {
            done();
            resolve(result as never);
          },
          reject: (error) => {
            done();
            reject(error);
          },
          ...(options.onProgress === undefined ? {} : { onProgress: options.onProgress }),
        });
        process.postMessage({ kind: 'job', job, request });
      });
    },
    dispose() {
      stop('The app is closing.');
    },
  };
}
