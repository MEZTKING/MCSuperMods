/**
 * B1113 spike (throwaway): the main-process side, copied to `app/src/main/spike-b1113/` for the
 * measuring build only, and started from `index.ts` when `MSM_SPIKE_B1113_DATA` is set
 * (`runHarness`, then the app exits) or in smoke mode (`smokePing`, logged only).
 *
 * CQ12: the worker's start-up, a 500,000-block Sponge file read by the typed-array reader and by
 * the plugin's tree reader (time, the worker's heap, the process's memory, main's event-loop
 * delay while the worker works), `terminate()` on a busy worker, a worker under a heap limit.
 * CQ13: `nativeImage` decoding the PNG and JPEG files of `<data>/images/` (time, size, pixels).
 */

import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { monitorEventLoopDelay } from 'node:perf_hooks';
import type { Worker } from 'node:worker_threads';
import { app, nativeImage } from 'electron';
import createWorker from './worker?nodeWorker';

function processMb(): { rssMb: number; heapUsedMb: number } {
  const usage = process.memoryUsage();
  return {
    rssMb: Math.round(usage.rss / 1048576),
    heapUsedMb: Math.round(usage.heapUsed / 1048576),
  };
}

function ask(worker: Worker, message: unknown, transfer: ArrayBuffer[] = []): Promise<any> {
  return new Promise((resolve, reject) => {
    const onMessage = (answer: unknown) => {
      worker.off('error', onError);
      worker.off('exit', onExit);
      resolve(answer);
    };
    const onError = (error: Error) => {
      worker.off('message', onMessage);
      worker.off('exit', onExit);
      reject(error);
    };
    const onExit = (code: number) => {
      worker.off('message', onMessage);
      worker.off('error', onError);
      reject(new Error(`worker exited with ${code}`));
    };
    worker.once('message', onMessage);
    worker.once('error', onError);
    worker.once('exit', onExit);
    worker.postMessage(message, transfer);
  });
}

/** Runs `work` while sampling main's event-loop delay and the process's resident memory. */
async function watched<T>(work: () => Promise<T>) {
  const delay = monitorEventLoopDelay({ resolution: 10 });
  delay.enable();
  let peakRss = 0;
  const timer = setInterval(() => {
    peakRss = Math.max(peakRss, process.memoryUsage().rss);
  }, 20);
  const t0 = performance.now();
  let result: T | undefined;
  let error: string | undefined;
  try {
    result = await work();
  } catch (caught) {
    error = caught instanceof Error ? caught.message : String(caught);
  }
  const ms = Math.round(performance.now() - t0);
  clearInterval(timer);
  delay.disable();
  return {
    ms,
    result,
    error,
    mainLoopDelayMaxMs: Math.round(delay.max / 1e6),
    mainLoopDelayP99Ms: Math.round(delay.percentile(99) / 1e6),
    peakRssMb: Math.round(peakRss / 1048576),
  };
}

export async function smokePing(): Promise<void> {
  const t0 = performance.now();
  const worker = createWorker({});
  try {
    const answer = await ask(worker, { job: 'ping' });
    console.log(
      `B1113 worker ping in ${Math.round(performance.now() - t0)} ms (heap limit ${answer.heap.limitMb} MB, packaged ${app.isPackaged})`,
    );
  } catch (error) {
    console.error(`B1113 worker failed: ${error instanceof Error ? error.message : error}`);
  } finally {
    await worker.terminate();
  }
}

async function cq12(data: string) {
  const out: Record<string, unknown> = { packaged: app.isPackaged, appPath: app.getAppPath() };
  const bytes = new Uint8Array(readFileSync(join(data, 'building-500k.schem')));
  const dense = new Uint8Array(readFileSync(join(data, 'dense-48.schem')));

  // Start-up: create to first answer, five times.
  const starts: number[] = [];
  for (let i = 0; i < 5; i += 1) {
    const t0 = performance.now();
    const worker = createWorker({});
    const answer = await ask(worker, { job: 'ping' });
    starts.push(Math.round(performance.now() - t0));
    out.workerHeapLimitMb = answer.heap.limitMb;
    await worker.terminate();
  }
  out.startMs = starts;
  {
    const worker = createWorker({});
    out.electronInWorker = await ask(worker, { job: 'electron' }).catch((error: Error) => ({
      ok: false,
      error: error.message,
    }));
    await worker.terminate();
  }

  // The typed-array reader: the blocks come back transferred.
  {
    const worker = createWorker({});
    await ask(worker, { job: 'ping' });
    const before = processMb();
    out.fast500k = {
      before,
      ...(await watched(async () => {
        const copy = bytes.slice();
        const answer = await ask(worker, { job: 'fast', bytes: copy }, [copy.buffer]);
        return {
          blocks: answer.blocks,
          workerMs: answer.ms,
          timings: answer.timings,
          workerHeap: answer.heap,
          receivedBytes: answer.data.byteLength,
        };
      })),
    };
    out.fastDense48 = await watched(async () => {
      const copy = dense.slice();
      const answer = await ask(worker, { job: 'fast', bytes: copy }, [copy.buffer]);
      return { blocks: answer.blocks, workerMs: answer.ms };
    });
    await worker.terminate();
  }

  // The plugin's tree reader in a worker with the default heap limit.
  {
    const worker = createWorker({});
    await ask(worker, { job: 'ping' });
    out.tree500k = await watched(async () => {
      const answer = await ask(worker, { job: 'tree', bytes });
      return {
        blocks: answer.blocks,
        readNbtMs: answer.readNbtMs,
        toTemplateMs: answer.toTemplateMs,
        workerHeap: answer.heap,
        jsonBytes: answer.jsonBytes,
      };
    });
    out.treeDense48 = await watched(async () => {
      const answer = await ask(worker, { job: 'tree', bytes: dense });
      return { blocks: answer.blocks, readNbtMs: answer.readNbtMs, toTemplateMs: answer.toTemplateMs };
    });
    await worker.terminate();
  }

  // The same with a heap limit of 1 GB: what a capped worker does when it runs out.
  {
    const worker = createWorker({ resourceLimits: { maxOldGenerationSizeMb: 1024 } });
    await ask(worker, { job: 'ping' });
    out.tree500kCapped1GB = await watched(() => ask(worker, { job: 'tree', bytes }));
    if (typeof (out.tree500kCapped1GB as { result?: unknown }).result === 'object') {
      (out.tree500kCapped1GB as { result: unknown }).result = 'answered';
    }
    await worker.terminate().catch(() => 0);
  }

  // Cancel: terminate a worker that is busy in synchronous code, and one in the tree reader.
  for (const job of ['spin', 'tree'] as const) {
    const worker = createWorker({});
    await ask(worker, { job: 'ping' });
    worker.postMessage(job === 'spin' ? { job } : { job, bytes });
    await new Promise((settle) => setTimeout(settle, 1000));
    const t0 = performance.now();
    const code = await worker.terminate();
    out[`terminate_${job}`] = { exitCode: code, terminateMs: Math.round(performance.now() - t0) };
  }
  out.afterAllMb = processMb();
  return out;
}

function cq13(data: string) {
  const dir = join(data, 'images');
  const results: Record<string, unknown> = {};
  for (const name of readdirSync(dir).sort()) {
    const bytes = readFileSync(join(dir, name));
    const t0 = performance.now();
    const image = nativeImage.createFromBuffer(bytes);
    const t1 = performance.now();
    const size = image.getSize();
    const bitmap = image.toBitmap();
    const t2 = performance.now();
    const pixel = (x: number, y: number) => {
      const i = (y * size.width + x) * 4;
      // toBitmap is BGRA on little-endian machines.
      return [bitmap[i + 2], bitmap[i + 1], bitmap[i], bitmap[i + 3]];
    };
    const probes: Record<string, unknown> = {};
    if (size.width > 0) {
      for (const [x, y] of [
        [0, 0],
        [1, 0],
        [2, 0],
        [3, 0],
        [Math.floor(size.width / 2), Math.floor(size.height / 3)],
        [size.width - 1, size.height - 1],
      ] as const) {
        if (x < size.width && y < size.height) probes[`${x},${y}`] = pixel(x, y);
      }
    }
    results[name] = {
      fileBytes: bytes.length,
      empty: image.isEmpty(),
      size,
      createMs: Math.round((t1 - t0) * 10) / 10,
      toBitmapMs: Math.round((t2 - t1) * 10) / 10,
      bitmapBytes: bitmap.length,
      probes,
    };
  }
  // The full 4096 pictures: compare every pixel with the source's raw RGBA beside it.
  for (const [image, raw] of [
    ['rgba8-4096.png', 'rgba8-4096.rgba'],
    ['rgb-4096-q90.jpg', 'rgba8-4096.rgba'],
    ['rgb-4096-q90-progressive.jpg', 'rgba8-4096.rgba'],
  ] as const) {
    const source = readFileSync(join(data, raw));
    const decoded = nativeImage.createFromBuffer(readFileSync(join(dir, image))).toBitmap();
    let sum = 0;
    let max = 0;
    let n = 0;
    for (let i = 0; i < source.length; i += 4) {
      if (image.endsWith('.png') && source[i + 3] !== 255) continue;
      for (let c = 0; c < 3; c += 1) {
        const diff = Math.abs((source[i + c] as number) - (decoded[i + 2 - c] as number));
        sum += diff;
        if (diff > max) max = diff;
        n += 1;
      }
    }
    results[`${image} vs source`] = { meanAbsError: Math.round((sum / n) * 1000) / 1000, maxAbsError: max };
  }
  return results;
}

export async function runHarness(): Promise<void> {
  const data = process.env.MSM_SPIKE_B1113_DATA as string;
  const output = process.env.MSM_SPIKE_B1113_OUT as string;
  const result: Record<string, unknown> = {
    electron: process.versions.electron,
    node: process.versions.node,
    v8: process.versions.v8,
  };
  try {
    result.cq13 = cq13(data);
  } catch (error) {
    result.cq13Error = String(error);
  }
  try {
    result.cq12 = await cq12(data);
  } catch (error) {
    result.cq12Error = error instanceof Error ? `${error.message}\n${error.stack}` : String(error);
  }
  writeFileSync(output, `${JSON.stringify(result, null, 2)}\n`);
}
