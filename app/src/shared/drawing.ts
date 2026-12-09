/**
 * Software drawing (ADR 0147 D15 as amended by A14, B1159): the setting **Draw without the
 * graphics card** and what main learned of WebGL, shared by main, the preload and the renderer.
 * Kept free of runtime dependencies, as `ipc-channels.ts` is, so the sandboxed preload can
 * import it.
 *
 * @packageDocumentation
 */

/**
 * How the app draws in this run, from `app.getGPUFeatureStatus().webgl` read after the first
 * `gpu-info-update` (never at `ready`, where it reads `disabled_off` in every case):
 * `graphics-card` (enabled, setting off), `software` (enabled, setting on), `software-blocked`
 * (the software fallback because the graphics card is blocked), `blocked` (no WebGL) and
 * `unknown` (no `gpu-info-update` yet).
 */
export const DRAWING_KINDS = [
  'graphics-card',
  'software',
  'software-blocked',
  'blocked',
  'unknown',
] as const;

/** One of {@link DRAWING_KINDS}. */
export type DrawingKind = (typeof DRAWING_KINDS)[number];

/** The setting in effect for this run and how the app draws. */
export interface DrawingStatus {
  /** Whether **Draw without the graphics card** was on when this run started. */
  softwareDrawing: boolean;
  drawing: DrawingKind;
}

/** The preload's `window.msm.drawing`. */
export interface DrawingBridge {
  /** The setting in effect and how the app draws (waits briefly for the first GPU report). */
  status(): Promise<DrawingStatus>;
  /**
   * Saves **Draw without the graphics card** and restarts MCSuperMods with it (the window's
   * unsaved-changes prompt first). Resolves once the windows are asked to close.
   */
  setSoftwareDrawing(on: boolean): Promise<void>;
}

/** The words Settings > Looks shows for each kind; `null` says nothing. */
export const DRAWING_WORDS: Readonly<Record<DrawingKind, string | null>> = {
  'graphics-card': 'the graphics card',
  software: 'software drawing',
  'software-blocked': 'software drawing (the graphics card is blocked)',
  blocked: 'WebGL is blocked',
  unknown: null,
};
