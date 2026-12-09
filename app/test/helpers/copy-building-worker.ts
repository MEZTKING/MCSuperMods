/**
 * Copy a building's worker without a process, for main's tests (B1123, B1123b): the same jobs
 * (`serveJobs`), with every message cloned. Its transfer list is honoured as a port in one
 * process honours it, so a buffer that was handed over is gone on the sender's side: stricter
 * than the utility process (which copies every message), so nothing that is still used after it
 * was handed over passes here. `terminate()` cuts the line: nothing is delivered after.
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
