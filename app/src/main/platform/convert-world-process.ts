/**
 * The entry of Convert a world's jobs process (B1145): an Electron `utilityProcess` that
 * electron-vite bundles as a chunk of its own (`import('./convert-world-process?modulePath')` in
 * `convert-world.ts`). It only hands the parent's port over: the jobs are in
 * `../convert-world/`, pure code and Node, with no `electron` import.
 *
 * A process, not a worker thread, because a worker's heap cap aborts the whole app in Electron
 * (ADR 0145's amendment of 2026-12-09): a runaway here ends this process and the run says so.
 */
import { serveJobs } from '../convert-world/serve';

const port = (process as unknown as { parentPort?: Parameters<typeof serveJobs>[0] }).parentPort;
if (port === undefined) {
  throw new Error('The world converter’s jobs run only as a utility process.');
}
serveJobs(port);
