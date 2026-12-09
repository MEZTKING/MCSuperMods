/**
 * The entry of main's Copy a building worker (ADR 0145 D10, A6): a `worker_threads` Worker that
 * electron-vite bundles as a chunk of its own (`import('./copy-building-worker?nodeWorker')` in
 * `copy-building.ts`). It only hands the thread's port over: the jobs are in
 * `../copy-building/`, pure code and Node, with no `electron` and no other `platform/` module
 * anywhere in what this file imports (`test/main/copy-building-imports.test.ts` holds that).
 *
 * One job at a time; every answer names its job. `cancel` is main terminating this thread.
 */
import { parentPort } from 'node:worker_threads';
import { serveJobs } from '../copy-building/serve';

if (parentPort === null) {
  throw new Error('The Copy a building worker runs only as a worker thread.');
}
serveJobs(parentPort);
