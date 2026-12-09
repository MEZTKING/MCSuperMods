/**
 * The smoke run's check of Copy a building (B1123, B1123b): the bundled worker starts as a
 * utility process and answers, from the built app and from `app.asar`; a job that runs the
 * worker past its heap cap is refused in plain words while the app lives, and the next job
 * answers from a fresh process. When `MSM_SMOKE_COPY_BUILDING` names a building file, that file
 * also goes through `readFile`, `mesh` and `makePieces` while the delay of main's event loop is
 * measured: the figures B1123's exit criteria ask for.
 */
import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { monitorEventLoopDelay, performance } from 'node:perf_hooks';
import { defaultTargetId } from '@msm/targets';
import type { CopyBuildingPlatform } from '../../shared/copy-building';
import {
  COPY_BUILDING_TOO_LARGE,
  COPY_BUILDING_WORKER_HEAP_MB,
  type CopyBuildingPing,
} from '../platform/copy-building';

/** What the smoke run needs of the service. */
export interface SmokeCopyBuilding extends CopyBuildingPlatform {
  ping(options?: { session?: string; runaway?: boolean }): Promise<CopyBuildingPing>;
}

/** V8's limit may pass the cap by the young generation's share, not by more. */
const YOUNG_GENERATION_MAX_MB = 256;

const whole = (value: number): string => Math.round(value).toLocaleString('en-GB');

/**
 * Runs the check.
 *
 * @param service - The Copy a building service.
 * @param file - A building file to measure with, or `undefined` for the worker's answer only.
 * @param started - Settles when the window has loaded: the file is measured after it, so the
 *   delays are this work's and not the app's start.
 * @returns The lines to print. Rejects when the worker does not answer or the file is refused.
 */
export async function smokeCopyBuilding(
  service: SmokeCopyBuilding,
  file: string | undefined,
  started: Promise<void>,
): Promise<string[]> {
  const ping = await service.ping();
  if (ping.heapLimitMb !== COPY_BUILDING_WORKER_HEAP_MB) {
    throw new Error(
      `the worker's heap cap is ${ping.heapLimitMb} MB, not ${COPY_BUILDING_WORKER_HEAP_MB} MB.`,
    );
  }
  const v8Limit = ping.heapSizeLimitMb ?? 0;
  if (
    v8Limit < COPY_BUILDING_WORKER_HEAP_MB ||
    v8Limit > COPY_BUILDING_WORKER_HEAP_MB + YOUNG_GENERATION_MAX_MB
  ) {
    throw new Error(`the worker's process did not take its heap cap (V8's limit ${v8Limit} MB).`);
  }
  if (ping.pid === undefined || ping.pid === process.pid) {
    throw new Error('the worker did not answer from a process of its own.');
  }
  const lines = [
    `copy building worker answered in ${ping.startMs} ms from its own process ` +
      `(heap cap ${ping.heapLimitMb} MB, V8's limit ${v8Limit} MB; ${ping.entry ?? 'no entry named'}).`,
  ];
  lines.push(await runaway(service));
  if (file === undefined || file === '') return lines;
  const session = 'smoke';
  const targetId = defaultTargetId;
  const data = new Uint8Array(await readFile(file));
  // The bytes go to the worker with the request, so their count is taken first.
  const fileBytes = data.byteLength;
  await started;
  await new Promise((resolve) => setTimeout(resolve, 1000));
  const delay = monitorEventLoopDelay({ resolution: 5 });
  // The longest main's loop was held during one step, in milliseconds.
  const held = (): string => {
    const most = whole(delay.max / 1e6);
    delay.reset();
    return most;
  };
  delay.enable();
  try {
    // What the loop does with nothing asked of it, for comparison.
    await new Promise((resolve) => setTimeout(resolve, 500));
    const idleHeld = held();
    let began = performance.now();
    const read = await service.readFile({
      session,
      targetId,
      file: { name: basename(file), data },
    });
    if (!read.ok) throw new Error(read.problems.map((entry) => entry.message).join(' '));
    const readMs = performance.now() - began;
    const readHeld = held();

    began = performance.now();
    let meshBytes = 0;
    let meshParts = 0;
    let largestPart = 0;
    for (let from: number | null = 0; from !== null; ) {
      const part = await service.mesh({
        session,
        targetId,
        what: { type: 'copy', copy: read.copy.id },
        from,
      });
      if (!part.ok) throw new Error(part.problems.map((entry) => entry.message).join(' '));
      let bytes = 0;
      for (const piece of part.pieces)
        bytes += piece.positions.byteLength + piece.colours.byteLength;
      meshBytes += bytes;
      largestPart = Math.max(largestPart, bytes);
      meshParts += 1;
      from = part.next;
    }
    const meshMs = performance.now() - began;
    const meshHeld = held();

    began = performance.now();
    let pieces = 0;
    let pieceBytes = 0;
    let parts = 0;
    for (let from: number | null = 0; from !== null; ) {
      const part = await service.makePieces({
        session,
        targetId,
        copy: read.copy.id,
        id: 'smoke:building',
        from,
      });
      if (!part.ok) throw new Error(part.problems.map((entry) => entry.message).join(' '));
      for (const piece of part.pieces) pieceBytes += piece.byteLength;
      pieces += part.pieces.length;
      parts += 1;
      from = part.next;
    }
    const makeMs = performance.now() - began;
    const makeHeld = held();
    delay.disable();
    lines.push(
      `copy building measured ${basename(file)} (${whole(fileBytes)} bytes, ${whole(read.copy.stats.blocks)} blocks): ` +
        `readFile ${whole(readMs)} ms (main's loop held at most ${readHeld} ms); ` +
        `mesh ${whole(meshMs)} ms, ${whole(meshBytes)} bytes in ${meshParts} parts, largest ${whole(largestPart)} (held at most ${meshHeld} ms); ` +
        `makePieces ${whole(makeMs)} ms, ${pieces} pieces, ${whole(pieceBytes)} bytes in ${parts} parts (held at most ${makeHeld} ms); ` +
        `with nothing asked the loop was held at most ${idleHeld} ms.`,
    );
  } finally {
    delay.disable();
    await service.cancel({ session, forget: true });
  }
  return lines;
}

/**
 * A job past the worker's heap cap: refused in plain words, the app lives (this code runs on
 * after it), and the session's next job answers from a fresh process.
 */
async function runaway(service: SmokeCopyBuilding): Promise<string> {
  const session = 'smoke-runaway';
  try {
    const first = await service.ping({ session });
    const delay = monitorEventLoopDelay({ resolution: 5 });
    delay.enable();
    const began = performance.now();
    let refusal = '';
    try {
      await service.ping({ session, runaway: true });
      refusal = 'it answered';
    } catch (error) {
      refusal = error instanceof Error ? error.message : String(error);
    }
    const refusedMs = performance.now() - began;
    delay.disable();
    if (refusal !== COPY_BUILDING_TOO_LARGE) {
      throw new Error(
        `a job past the worker's heap cap was not refused as it should be: ${refusal}`,
      );
    }
    const next = await service.ping({ session });
    if (next.pid === first.pid) throw new Error('the next job did not start a fresh process.');
    return (
      `copy building job past the heap cap refused after ${whole(refusedMs)} ms ("${refusal}"); ` +
      `the app lives (main's loop held at most ${whole(delay.max / 1e6)} ms meanwhile) and the next job ` +
      `answered from a fresh process in ${next.startMs} ms.`
    );
  } finally {
    await service.cancel({ session, forget: true });
  }
}
