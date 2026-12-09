/**
 * The jobs process's side of the protocol (B1145): one job at a time, progress at most ten
 * times a second, and a `cancel` that sets the running job's signal. The port is Electron's
 * `process.parentPort` in the utility process, or any object with the same two calls in a test.
 *
 * @packageDocumentation
 */

import { ConvertJobCancelled, type ConvertJobContext, runConvertJob } from './jobs';
import type { FromJobs, ToJobs } from './protocol';

/** The part of a message port the loop uses. */
export interface JobsPort {
  on(event: 'message', listener: (event: { data: ToJobs }) => void): unknown;
  postMessage(message: FromJobs): void;
}

/** The shortest time between two progress messages, in milliseconds. */
const PROGRESS_EVERY_MS = 100;

/** What a test may give the jobs instead of the built-in ones. */
export type JobsOptions = Pick<ConvertJobContext, 'counters'>;

/** Serves jobs from `port` until the process ends. */
export function serveJobs(port: JobsPort, options: JobsOptions = {}): void {
  let running: { job: number; signal: { aborted: boolean } } | null = null;
  let queue: Promise<void> = Promise.resolve();
  port.on('message', ({ data }) => {
    if (data.kind === 'cancel') {
      if (running !== null && running.job === data.job) running.signal.aborted = true;
      return;
    }
    const { job, request } = data;
    queue = queue.then(async () => {
      const signal = { aborted: false };
      running = { job, signal };
      let last = 0;
      try {
        const result = await runConvertJob(request, {
          ...options,
          signal,
          onProgress: (progress) => {
            const now = Date.now();
            if (now - last < PROGRESS_EVERY_MS) return;
            last = now;
            port.postMessage({ kind: 'progress', job, progress });
          },
        });
        port.postMessage({ kind: 'done', job, result });
      } catch (error) {
        port.postMessage({
          kind: 'failed',
          job,
          message: error instanceof Error ? error.message : String(error),
          cancelled: error instanceof ConvertJobCancelled || signal.aborted,
        });
      } finally {
        running = null;
      }
    });
  });
}
