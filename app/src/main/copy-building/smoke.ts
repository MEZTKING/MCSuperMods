/**
 * The smoke run's check of Copy a building (B1123): the bundled worker starts and answers, from
 * the built app and from `app.asar`. When `MSM_SMOKE_COPY_BUILDING` names a building file, that
 * file also goes through `readFile`, `mesh` and `makePieces` while the delay of main's event
 * loop is measured: the figures B1123's exit criteria ask for.
 */
import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { monitorEventLoopDelay, performance } from 'node:perf_hooks';
import { defaultTargetId } from '@msm/targets';
import type { CopyBuildingPlatform } from '../../shared/copy-building';
import { COPY_BUILDING_WORKER_HEAP_MB } from '../platform/copy-building';

/** What the smoke run needs of the service. */
export interface SmokeCopyBuilding extends CopyBuildingPlatform {
  ping(): Promise<{ startMs: number; heapLimitMb: number }>;
}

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
  const lines = [
    `copy building worker answered in ${ping.startMs} ms (heap cap ${ping.heapLimitMb} MB).`,
  ];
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
