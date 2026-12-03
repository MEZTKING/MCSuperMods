/**
 * A plugin kind drawn by its plugin on a canvas (ADR 0137 D12 `canvas`; B853): the host's
 * `<canvas>` is handed to the plugin's worker (spike B840 S2) and `canvas-driver.ts` asks for
 * frames: on every edit, while shown at most 30 a second, never while hidden (the window in the
 * background or the canvas out of sight, by `IntersectionObserver`). The last good picture stays
 * on the canvas with "Catching up". A plugin started again gets a new canvas (the old one went to
 * the worker that stopped).
 *
 * @packageDocumentation
 */

import { APP_PLUGIN_LIMITS } from '@msm/plugin-api';
import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import { handOverCanvas } from '../../plugins/views/canvas';
import { LiveViewFrame } from '../frame/LiveViewFrame';
import { usePluginLiveViews } from '../plugin-views';
import type { LiveViewProps } from '../registry';
import { CanvasDriver, type CanvasDriverState } from './canvas-driver';

/** A canvas's side when the plugin names none. */
export const DEFAULT_CANVAS_SIDE = 256;

const side = (value: number | undefined, most: number): number =>
  typeof value === 'number' && Number.isFinite(value)
    ? Math.min(most, Math.max(1, Math.floor(value)))
    : DEFAULT_CANVAS_SIDE;

const IDLE: CanvasDriverState = Object.freeze({
  drawn: null,
  catchingUp: false,
  slow: false,
  error: null,
});

/** Whether the page is in front (`document.visibilityState`). */
function pageShown(): boolean {
  return typeof document === 'undefined' || document.visibilityState !== 'hidden';
}

/** The view; see the module comment. */
export default function CanvasLiveView({ element }: LiveViewProps) {
  const { entries, host } = usePluginLiveViews();
  const entry = entries.get(element.kind);
  const pluginId = entry?.pluginId ?? '';
  const instance = `live-${useId()}`;
  const width = side(entry?.width, APP_PLUGIN_LIMITS.canvasWidth);
  const height = side(entry?.height, APP_PLUGIN_LIMITS.canvasHeight);
  // Starting the plugin again makes a new worker: a new canvas for it.
  const running = useSyncExternalStore(
    (listener) => host?.subscribe(listener) ?? (() => undefined),
    () => (host === null ? false : host.running(pluginId)),
  );
  // Counted while rendering, so the render that sees the plugin back already has a new canvas.
  const starts = useRef({ running, generation: 0 });
  if (running !== starts.current.running) {
    starts.current = {
      running,
      generation: starts.current.generation + (running ? 1 : 0),
    };
  }
  const generation = starts.current.generation;
  // The canvas handed over last: StrictMode's second mount and a new driver keep using it.
  const handed = useRef<{ canvas: HTMLCanvasElement; copy: string } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const latest = useRef(element);
  latest.current = element;
  const [driver, setDriver] = useState<CanvasDriver | null>(null);
  const [failed, setFailed] = useState(false);
  const kind = entry?.kind;
  const pluginName = entry?.pluginName ?? 'The plugin';
  useEffect(() => {
    const canvas = canvasRef.current;
    if (host === null || kind === undefined || canvas === null || !running) return;
    const nodeId = kind;
    let copy = `${instance}-${generation}`;
    if (handed.current?.canvas === canvas) {
      copy = handed.current.copy;
    } else {
      const given = handOverCanvas(canvas, (offscreen) =>
        host.handCanvas(pluginId, copy, nodeId, offscreen),
      );
      if (!given) {
        setFailed(true);
        return;
      }
      handed.current = { canvas, copy };
    }
    setFailed(false);
    const made = new CanvasDriver({
      draw: (current, time) => host.draw(pluginId, [nodeId, copy, { element: current, time }]),
      lateWords: `${pluginName} did not draw in time.`,
    });
    made.setElement(latest.current);
    let inView = true;
    const follow = (): void => made.setShown(inView && pageShown());
    follow();
    document.addEventListener('visibilitychange', follow);
    const Observer = (globalThis as { IntersectionObserver?: typeof IntersectionObserver })
      .IntersectionObserver;
    const observer =
      Observer === undefined
        ? null
        : new Observer((seen) => {
            const last = seen[seen.length - 1];
            if (last !== undefined) inView = last.isIntersecting;
            follow();
          });
    observer?.observe(canvas);
    setDriver(made);
    return () => {
      document.removeEventListener('visibilitychange', follow);
      observer?.disconnect();
      made.dispose();
      setDriver(null);
    };
    // A new canvas (generation, size) or plugin is a new hand-over.
  }, [host, kind, pluginId, pluginName, instance, generation, running]);

  useEffect(() => {
    driver?.setElement(element);
  }, [driver, element]);

  const state = useSyncExternalStore(
    (listener) => driver?.subscribe(listener) ?? (() => undefined),
    () => driver?.state ?? IDLE,
  );

  if (entry === undefined) {
    return (
      <p role="status" data-testid="live-view-none" className="text-sm text-muted">
        This kind has no live view yet.
      </p>
    );
  }
  return (
    <LiveViewFrame
      title={`Drawn by ${pluginName}`}
      fidelity="about_right"
      notes={[`${pluginName} draws this picture; MSM shows it as it is.`]}
    >
      {failed ? (
        <p className="text-sm text-muted" data-testid="live-canvas-failed">
          {`${pluginName}’s drawing cannot be shown here.`}
        </p>
      ) : (
        <canvas
          key={`${generation} ${width}x${height}`}
          ref={canvasRef}
          width={width}
          height={height}
          role="img"
          aria-label={`${pluginName}’s drawing of ${element.id}`}
          data-testid="live-canvas"
          data-drawn={state.drawn === null ? 'no' : state.drawn === element ? 'newest' : 'older'}
          className="max-w-full rounded border border-border [image-rendering:pixelated]"
        />
      )}
      {!running && (
        <p role="status" className="text-xs text-warning" data-testid="live-canvas-off">
          {`${pluginName} is not running, so its drawing does not follow your edits.`}
        </p>
      )}
      {(state.catchingUp || state.slow || state.error !== null) && (
        <p role="status" className="text-xs text-muted" data-testid="live-catching-up">
          {[
            state.catchingUp || state.error !== null ? 'Catching up…' : '',
            state.error === null
              ? ''
              : `${pluginName} could not draw the newest one. ${state.error}`,
            state.slow ? `This is slow: ${pluginName} takes a while to draw.` : '',
          ]
            .filter((line) => line !== '')
            .join(' ')}
        </p>
      )}
    </LiveViewFrame>
  );
}
