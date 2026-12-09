// A stand-in for Copy a building's worker process, for main's tests (B1123b): a Node child
// process that speaks the worker's protocol over its IPC line. It answers `ping` with its cap
// and pid, fills its heap until V8 ends the process when the ping says `runaway`, and never
// answers any other job (a job that is still running when the test cancels it).
import { getHeapStatistics } from 'node:v8';

const cap = () => {
  for (const arg of process.execArgv) {
    const match = /--max-old-space-size=(\d+)/.exec(arg);
    if (match !== null) return Number(match[1]);
  }
  return 0;
};

process.on('message', (message) => {
  if (message.kind !== 'job' || message.request.type !== 'ping') return;
  if (message.request.runaway === true) {
    const held = [];
    for (;;) held.push(new Array(1 << 20).fill(held.length + 0.5));
  }
  process.send({
    kind: 'done',
    job: message.job,
    result: {
      ok: true,
      heapLimitMb: cap(),
      heapSizeLimitMb: Math.round(getHeapStatistics().heap_size_limit / (1024 * 1024)),
      entry: process.argv[1],
      pid: process.pid,
    },
  });
});
