/**
 * Software drawing (ADR 0147 D15 as amended by A14, B1159). With **Draw without the graphics
 * card** on, main appends Chromium's switches before `ready` so ANGLE draws with SwiftShader
 * even where a graphics card works, which is what the setting says and why it is never turned on
 * by itself. What main learns of WebGL comes from `app.getGPUFeatureStatus().webgl`, read only
 * after the first `gpu-info-update`: at `ready` it reads `disabled_off` in every case (B1157
 * TQ14). The renderer keeps learning of a blocked GPU from `getContext('webgl')` returning
 * `null`. Electron is passed in, so the module runs in tests without it.
 *
 * @packageDocumentation
 */

import type { DrawingBridge, DrawingKind, DrawingStatus } from '../shared/drawing';

/** Chromium's switches for software drawing, as name and value (A14). */
export const SOFTWARE_DRAWING_SWITCHES: readonly (readonly [string, string?])[] = [
  ['use-angle', 'swiftshader'],
  ['enable-unsafe-swiftshader'],
];

/** The part of `app.commandLine` the switches need. */
export interface CommandLineLike {
  appendSwitch(name: string, value?: string): void;
}

/**
 * Appends the software drawing switches when the setting is on; nothing otherwise. Call before
 * `ready` (Chromium reads them when the GPU process starts).
 */
export function applySoftwareDrawing(on: boolean, commandLine: CommandLineLike): void {
  if (!on) return;
  for (const [name, value] of SOFTWARE_DRAWING_SWITCHES) {
    if (value === undefined) commandLine.appendSwitch(name);
    else commandLine.appendSwitch(name, value);
  }
}

/**
 * How the app draws, from the `webgl` feature status read after a `gpu-info-update` (`null`
 * before the first one) and the setting in effect.
 */
export function drawingKind(softwareDrawing: boolean, webgl: string | null): DrawingKind {
  if (webgl === null) return 'unknown';
  if (webgl.startsWith('enabled')) return softwareDrawing ? 'software' : 'graphics-card';
  if (webgl.endsWith('_software')) return 'software-blocked';
  return 'blocked';
}

/** The parts of Electron's `app` the service uses. */
export interface DrawingApp {
  on(event: 'gpu-info-update', listener: () => void): unknown;
  getGPUFeatureStatus(): { webgl: string };
}

/** What the service needs besides Electron's `app`. */
export interface DrawingDeps {
  app: DrawingApp;
  /** Whether the setting was on when this run started (the switches are then in place). */
  softwareDrawing: boolean;
  /** Stores the setting. */
  save(on: boolean): Promise<void>;
  /** Restarts the app once its windows have closed (see {@link createRestart}). */
  restart(): void;
  /** How long `status` waits for the first `gpu-info-update` (default 3 s). */
  waitMs?: number;
}

/** Main's side of `window.msm.drawing`. */
export type DrawingService = DrawingBridge;

/**
 * Creates the service. It listens for `gpu-info-update` at once, so create it before `ready`:
 * the first report comes 30 to 150 ms after it.
 */
export function createDrawingService(deps: DrawingDeps): DrawingService {
  let webgl: string | null = null;
  const waiting = new Set<() => void>();
  deps.app.on('gpu-info-update', () => {
    webgl = deps.app.getGPUFeatureStatus().webgl;
    for (const done of waiting) done();
    waiting.clear();
  });
  const firstReport = (): Promise<void> =>
    webgl !== null
      ? Promise.resolve()
      : new Promise((resolve) => {
          const done = () => {
            clearTimeout(timer);
            waiting.delete(done);
            resolve();
          };
          const timer = setTimeout(done, deps.waitMs ?? 3000);
          waiting.add(done);
        });
  return {
    async status(): Promise<DrawingStatus> {
      await firstReport();
      return {
        softwareDrawing: deps.softwareDrawing,
        drawing: drawingKind(deps.softwareDrawing, webgl),
      };
    },
    async setSoftwareDrawing(on) {
      await deps.save(on);
      deps.restart();
    },
  };
}

/** The parts of Electron the restart uses. */
export interface RestartDeps {
  relaunch(): void;
  exit(code: number): void;
  /** Asks every window to close; each window's unsaved-changes prompt runs first. */
  closeWindows(): void;
  /** Whether any window is open. */
  hasWindows(): boolean;
}

/** The restart: `request` asks it; `windowsClosed` finishes it from `window-all-closed`. */
export interface Restart {
  request(): void;
  /** Call from `window-all-closed`; `true` when it restarted the app (the caller stops). */
  windowsClosed(): boolean;
}

/**
 * Restarts the app the way **Restart to update** closes it: the windows close through their
 * unsaved-changes prompt, then `app.relaunch()` and `app.exit(0)`. A close the prompt cancels
 * leaves the app open with the setting stored; the restart then happens when the windows next
 * close, as a downloaded update installs then.
 */
export function createRestart(deps: RestartDeps): Restart {
  let requested = false;
  const finish = (): void => {
    deps.relaunch();
    deps.exit(0);
  };
  return {
    request() {
      requested = true;
      if (deps.hasWindows()) deps.closeWindows();
      else finish();
    },
    windowsClosed() {
      if (!requested) return false;
      finish();
      return true;
    },
  };
}

/**
 * The smoke run's lines (`smoke:packaged`): the two channels and how this run draws, once the
 * first GPU report is in.
 */
export async function smokeDrawing(
  service: DrawingService,
  channels: readonly string[],
): Promise<string[]> {
  const status = await service.status();
  return [
    `software drawing channels ${channels.join(', ')}; setting ${status.softwareDrawing ? 'on' : 'off'}, drawing ${status.drawing}.`,
  ];
}
