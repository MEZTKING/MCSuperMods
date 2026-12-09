/**
 * B1113 spike (throwaway): the worker entry, copied to `app/src/main/spike-b1113/worker.ts` for
 * the measuring build only. Bundled by electron-vite through `import createWorker from
 * './worker?nodeWorker'`.
 *
 * Jobs (one message each, answered by one message):
 * - `ping`: answers at once (start-up time).
 * - `fast`: the typed-array Sponge reader (`fast-schem.ts`), its blocks transferred, not copied.
 * - `tree`: the plugin's own reader (deepslate's NBT tree, then `structureTemplateFromSchem`).
 * - `spin`: a synchronous loop that never yields (to time `terminate()` on busy code).
 * - `electron`: whether Electron's module can be imported in a worker thread.
 * Answers carry the worker's own heap (`v8.getHeapStatistics`) at their end; the main side
 * samples the process's memory while the worker works.
 */

import { getHeapStatistics } from 'node:v8';
import { parentPort } from 'node:worker_threads';
import { readSchemFast } from '../../../../docs/reference/spikes/b1113/spike-src/fast-schem';
import {
  readNbt,
  structureTemplateFromSchem,
} from '../../../../docs/reference/spikes/b1113/spike-src/structures-internals';

type Job =
  | { job: 'ping' }
  | { job: 'fast'; bytes: Uint8Array }
  | { job: 'tree'; bytes: Uint8Array }
  | { job: 'spin' }
  | { job: 'electron' };

function heap() {
  const stats = getHeapStatistics();
  return {
    usedMb: Math.round(stats.used_heap_size / 1048576),
    limitMb: Math.round(stats.heap_size_limit / 1048576),
  };
}

const port = parentPort;
if (port === null) throw new Error('Not in a worker.');
port.on('message', (message: Job) => {
  const t0 = performance.now();
  switch (message.job) {
    case 'ping':
      port.postMessage({ job: 'ping', heap: heap() });
      return;
    case 'fast': {
      const result = readSchemFast(message.bytes);
      port.postMessage(
        {
          job: 'fast',
          ms: Math.round(performance.now() - t0),
          blocks: result.blocks.length / 4,
          palette: result.palette.length,
          timings: result.timings,
          heap: heap(),
          data: result.blocks,
        },
        [result.blocks.buffer as ArrayBuffer],
      );
      return;
    }
    case 'tree': {
      const { root } = readNbt(message.bytes);
      const t1 = performance.now();
      const result = structureTemplateFromSchem(root);
      const t2 = performance.now();
      const answer = {
        job: 'tree',
        readNbtMs: Math.round(t1 - t0),
        toTemplateMs: Math.round(t2 - t1),
        blocks: result.data.blocks.length,
        heap: heap(),
      };
      // The element JSON the renderer would get, as one string (structured clone of a string).
      const json = JSON.stringify(result.data);
      port.postMessage({ ...answer, jsonBytes: json.length, json });
      return;
    }
    case 'electron': {
      // Whether Electron's module (nativeImage) can be reached from a worker thread.
      import('electron').then(
        (electron) =>
          port.postMessage({
            job: 'electron',
            imported: true,
            value: typeof electron.default === 'string' ? electron.default : typeof electron.default,
            nativeImage: typeof (electron.default as { nativeImage?: unknown })?.nativeImage,
          }),
        (error: unknown) => port.postMessage({ job: 'electron', ok: false, error: String(error) }),
      );
      return;
    }
    case 'spin': {
      let x = 0;
      for (;;) x = (x + 1) % 1_000_003;
    }
  }
});
