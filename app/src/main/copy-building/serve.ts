/**
 * The worker's side of the line to main (ADR 0145 A6): takes one job at a time off a port,
 * runs it, posts its answer with its typed arrays in the transfer list, and passes a running
 * job's questions to main and main's replies back. The worker entry gives it the thread's
 * `parentPort`; a test gives it a port of its own and so runs the same jobs without a thread.
 */
import { createJobRunner } from './jobs';
import type { FromWorker, ToWorker, WorkerNeed, WorkerReplies } from './protocol';

/** The part of a `MessagePort` the jobs are served over. */
export interface WorkerPort {
  postMessage(message: FromWorker, transfer?: readonly ArrayBuffer[]): void;
  on(event: 'message', listener: (message: ToWorker) => void): unknown;
}

type AnyReply = WorkerReplies[keyof WorkerReplies];

/** Serves jobs over `port` until the thread ends. */
export function serveJobs(port: WorkerPort): void {
  const runner = createJobRunner();
  /** The question the running job waits on, if any. */
  let waiting:
    | { job: number; resolve: (reply: AnyReply) => void; reject: (error: Error) => void }
    | undefined;

  port.on('message', (message) => {
    if (message.kind === 'reply' || message.kind === 'replyFailed') {
      const asked = waiting;
      if (asked === undefined || asked.job !== message.job) return;
      waiting = undefined;
      if (message.kind === 'reply') asked.resolve(message.reply);
      else asked.reject(new Error(message.message));
      return;
    }
    const { job } = message;
    runner
      .run(message, {
        ask: <K extends WorkerNeed['need']>(
          need: Extract<WorkerNeed, { need: K }>,
          transfer: ArrayBuffer[] = [],
        ) =>
          new Promise<WorkerReplies[K]>((resolve, reject) => {
            waiting = { job, resolve: resolve as (reply: AnyReply) => void, reject };
            port.postMessage({ kind: 'need', job, need }, transfer);
          }),
      })
      .then(
        (outcome) =>
          port.postMessage({ kind: 'done', job, result: outcome.result }, outcome.transfer),
        (error: unknown) =>
          port.postMessage({
            kind: 'failed',
            job,
            message: error instanceof Error ? error.message : String(error),
          }),
      );
  });
}
