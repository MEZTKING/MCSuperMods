/**
 * Copy a building's worker without a thread, for main's tests (B1123): the same jobs
 * (`serveJobs`), with every message cloned and its transfer list honoured as a real
 * `worker_threads` port does, so a buffer that was handed over is gone on the sender's side
 * and nothing is shared by accident. `terminate()` cuts the line: nothing is delivered after.
 */

import type { FromWorker, ToWorker } from '../../src/main/copy-building/protocol';
import { serveJobs } from '../../src/main/copy-building/serve';
import type { CopyBuildingWorker } from '../../src/main/platform/copy-building';

/** A worker in this thread, and what a test may ask about it. */
export interface InProcessWorker extends CopyBuildingWorker {
  /** Whether `terminate()` was called. */
  readonly terminated: boolean;
  /** Every message main sent, in order. */
  readonly sent: ToWorker[];
}

/** Starts one. */
export function inProcessWorker(): InProcessWorker {
  let terminated = false;
  const toMain: ((message: FromWorker) => void)[] = [];
  const toWorker: ((message: ToWorker) => void)[] = [];
  const sent: ToWorker[] = [];
  serveJobs({
    postMessage(message, transfer = []) {
      const clone = structuredClone(message, { transfer: [...transfer] });
      setImmediate(() => {
        if (!terminated) for (const listener of toMain) listener(clone);
      });
    },
    on(_event, listener) {
      toWorker.push(listener);
    },
  });
  return {
    get terminated() {
      return terminated;
    },
    sent,
    postMessage(message, transfer = []) {
      const clone = structuredClone(message, { transfer: [...transfer] });
      sent.push(clone);
      setImmediate(() => {
        if (!terminated) for (const listener of toWorker) listener(clone);
      });
    },
    on(event: string, listener: unknown) {
      if (event === 'message') toMain.push(listener as (message: FromWorker) => void);
    },
    terminate() {
      terminated = true;
      return Promise.resolve(0);
    },
  };
}
