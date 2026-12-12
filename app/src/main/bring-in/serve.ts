/**
 * The bring-in process's side of the protocol (B1240): one job at a time, progress at most ten
 * times a second. The port is Electron's `process.parentPort` in the utility process, or any
 * object with the same two calls in a test, which so runs the same jobs without a process.
 *
 * @packageDocumentation
 */

import { changedJarJob } from './changed-jar';
import { type BringInJobs, type BringInJobsOptions, createBringInJobs } from './jobs';
import type { FromBringIn, ToBringIn } from './protocol';

/** The part of a message port the loop uses. */
export interface BringInPort {
  on(event: 'message', listener: (event: { data: ToBringIn }) => void): unknown;
  postMessage(message: FromBringIn): void;
}

/** The shortest time between two progress messages, in milliseconds. */
const PROGRESS_EVERY_MS = 100;

/** Serves jobs from `port` until the process ends; answers the jobs it made. */
export function serveBringIn(port: BringInPort, options: BringInJobsOptions = {}): BringInJobs {
  const jobs = createBringInJobs(options);
  let queue: Promise<void> = Promise.resolve();
  port.on('message', ({ data }) => {
    if (data.kind !== 'job') return;
    const { job, request } = data;
    queue = queue.then(async () => {
      let last = 0;
      try {
        // The changed copy of a mod's jar (B1258) is this file's job; the rest are `jobs.ts`'s.
        const result =
          request.type === 'changedJar'
            ? await changedJarJob(request)
            : await jobs.run(request, (progress) => {
                const now = Date.now();
                if (now - last < PROGRESS_EVERY_MS && progress.done < progress.total) return;
                last = now;
                port.postMessage({ kind: 'progress', job, progress });
              });
        port.postMessage({ kind: 'done', job, result });
      } catch (error) {
        port.postMessage({
          kind: 'failed',
          job,
          message: error instanceof Error ? error.message : String(error),
        });
      }
    });
  });
  return jobs;
}
