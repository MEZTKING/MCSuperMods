/**
 * `Canvas` by spike B840 S2's route (ADR 0137 D3): the host's `<canvas>` is turned into an
 * `OffscreenCanvas` with `transferControlToOffscreen` and handed to the plugin's worker by the
 * bootstrap's `canvas` message; the worker draws on it and the compositor shows each frame, with
 * no message a frame (512 by 512 at 30 frames a second drew in about 1 ms). The plugin gets it
 * through `input.canvas(nodeId)`. A canvas can be handed over once: a new size is a new canvas.
 *
 * @packageDocumentation
 */

import { VIEW_LIMITS } from './limits';

/** A side of a canvas: a whole number of pixels from 1 to `most`. */
function side(value: unknown, most: number): number {
  const number = typeof value === 'number' && Number.isFinite(value) ? Math.floor(value) : 1;
  return Math.min(most, Math.max(1, number));
}

/** A `Canvas` node's size, at most 1024 by 1024. */
export function canvasSize(node: { width?: unknown; height?: unknown }): {
  width: number;
  height: number;
} {
  return {
    width: side(node.width, VIEW_LIMITS.canvasWidth),
    height: side(node.height, VIEW_LIMITS.canvasHeight),
  };
}

/** The part of `HTMLCanvasElement` the hand-over uses. */
export interface TransferableCanvas {
  transferControlToOffscreen?(): unknown;
}

/**
 * Hands `element`'s drawing to the plugin through `hand` (the registry's `handCanvas`, which
 * transfers it). `false` when this browser cannot (the view then shows the canvas's words).
 */
export function handOverCanvas(
  element: TransferableCanvas,
  hand: (canvas: unknown) => void,
): boolean {
  if (typeof element.transferControlToOffscreen !== 'function') return false;
  try {
    hand(element.transferControlToOffscreen());
    return true;
  } catch {
    return false;
  }
}
