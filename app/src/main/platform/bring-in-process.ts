/**
 * The entry of Bring in a pack or mod's process (ADR 0151 D2, B1240): an Electron
 * `utilityProcess` that electron-vite bundles as main's fourth entry (`electron.vite.config.ts`),
 * started by `bring-in.ts`. It only hands the parent's port over: the jobs are in `../bring-in/`,
 * pure code and Node, with no `electron` import. Brought-in files are read only here, never in
 * main itself; a pack that runs this process past its heap cap ends it, and main refuses the job
 * in one sentence while the app lives.
 */
import { getHeapStatistics } from 'node:v8';
import type { BringInPort } from '../bring-in/serve';
import { serveBringIn } from '../bring-in/serve';

const port = (process as unknown as { parentPort?: BringInPort }).parentPort;
if (port === undefined || port === null) {
  throw new Error('Bring in a pack or mod’s reader runs only as a utility process.');
}
serveBringIn(port, {
  heapLimitMb: () => Math.round(getHeapStatistics().heap_size_limit / (1024 * 1024)),
});
