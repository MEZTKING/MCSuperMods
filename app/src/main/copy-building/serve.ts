/**
 * The worker's side of the line to main (ADR 0145 A6): takes one job at a time off a port,
 * runs it, posts its answer with its typed arrays in the transfer list, and passes a running
 * job's questions to main and main's replies back. The worker entry gives it the utility
 * process's `parentPort` (where the typed arrays are copied, not transferred); a test gives it
 * a port of its own and so runs the same jobs without a process.
 */
import { createJobRunner } from './jobs';
import type {
  FromWorker,
  ToWorker,
  WorkerNeed,
  WorkerReplies,
  WorkerRequest,
  WorkerResults,
} from './protocol';

/** The part of a port the jobs are served over. */
export interface ServePort {
  postMessage(message: FromWorker, transfer?: readonly ArrayBuffer[]): void;
  on(event: 'message', listener: (message: ToWorker) => void): unknown;
}

/** What the entry answers itself. */
export interface ServeOptions {
  /** Answers `ping` (the process's own cap and place); the jobs' answer without it. */
  ping?(request: Extract<WorkerRequest, { type: 'ping' }>): WorkerResults['ping'];
}

type AnyReply = WorkerReplies[keyof WorkerReplies];

/** Serves jobs over `port` until the process ends. */
export function serveJobs(port: ServePort, options: ServeOptions = {}): void {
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
    if (message.request.type === 'ping' && options.ping !== undefined) {
      port.postMessage({ kind: 'done', job, result: options.ping(message.request) });
      return;
    }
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
