/**
 * The entry of Copy a building's worker (ADR 0145 D10, A6 and the amendment of 2026-12-09): an
 * Electron utility process of its own, started by `copy-building.ts` from the path that
 * electron-vite gives for `./copy-building-worker?modulePath` (a bundle of its own beside main's
 * files, in `app.asar` when packaged). It only hands the process's port over: the jobs are in
 * `../copy-building/`, pure code and Node, with no `electron` and no other `platform/` module
 * anywhere in what this file imports (`test/main/copy-building-imports.test.ts` holds that).
 *
 * One job at a time; every answer names its job. `cancel` is main killing this process, and a
 * job that runs this process past its heap cap ends it: main then refuses the job in plain
 * words, and the app lives.
 */
import { getHeapStatistics } from 'node:v8';
import { type ServePort, serveJobs } from '../copy-building/serve';

/** The `--js-flags` flag main sets the cap with (a plain `--max-old-space-size` is ignored). */
const CAP_FLAG = /--max-old-space-size=(\d+)/;

const port: Electron.ParentPort | null | undefined = process.parentPort;
if (port === undefined || port === null) {
  throw new Error('The Copy a building worker runs only as a utility process.');
}

/** The cap this process was started with, in megabytes; 0 without one. */
function heapCapMb(): number {
  for (const arg of process.execArgv) {
    const match = CAP_FLAG.exec(arg);
    if (match !== null) return Number(match[1]);
  }
  return 0;
}

/**
 * Fills the heap until V8 gives up and the process ends: the smoke run's check that a job past
 * the cap is refused while the app lives. Main asks it only from the smoke run.
 */
function runAway(): never {
  const held: number[][] = [];
  for (;;) held.push(new Array<number>(1 << 20).fill(held.length + 0.5));
}

const processPort: ServePort = {
  // A message crosses the process boundary as a copy: Electron's ports transfer only ports, so
  // the typed arrays a job hands over are written out and read in again (measured by B1123b).
  postMessage: (message) => port.postMessage(message),
  on: (_event, listener) => port.on('message', (event) => listener(event.data)),
};

serveJobs(processPort, {
  ping: (request) => {
    if (request.runaway === true) runAway();
    return {
      ok: true,
      heapLimitMb: heapCapMb(),
      heapSizeLimitMb: Math.round(getHeapStatistics().heap_size_limit / (1024 * 1024)),
      entry: process.argv[1] ?? '',
      pid: process.pid,
    };
  },
});
