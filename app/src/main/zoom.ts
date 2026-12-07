/**
 * **Size of everything** (ADR 0143 D11): the window's zoom, set in main with
 * `webContents.setZoomFactor` from the stored `looks.size`. **Automatic** (the default) is 100 %
 * for a window under 2,200 device-independent pixels wide, 110 % from 2,200 and 125 % from 3,000,
 * read from the window's content bounds (not CSS pixels, so the zoom cannot feed back on itself)
 * and read again when the window is resized, moved (to another display) or its page loads.
 * View > Bigger, Smaller and Normal size step through the same sizes and store the result.
 *
 * @packageDocumentation
 */

import { BrowserWindow } from 'electron';
import {
  LOOKS_SIZE_STEPS,
  type LooksSettings,
  type LooksSize,
  type LooksSizeStep,
} from '../shared/platform';
import type { SettingsStore } from './platform/settings';

/** From this content width (device-independent pixels) Automatic is 110 %. */
export const AUTO_BIGGER_FROM = 2200;
/** From this content width Automatic is 125 %. */
export const AUTO_BIGGEST_FROM = 3000;

/** The size Automatic stands for on a window `contentWidth` device-independent pixels wide. */
export function automaticSize(contentWidth: number): LooksSizeStep {
  if (contentWidth >= AUTO_BIGGEST_FROM) return 125;
  if (contentWidth >= AUTO_BIGGER_FROM) return 110;
  return 100;
}

/** The zoom factor of `setting` on a window `contentWidth` device-independent pixels wide. */
export function zoomFor(setting: LooksSize, contentWidth: number): number {
  return (setting === 'auto' ? automaticSize(contentWidth) : setting) / 100;
}

/** What View > Bigger, Smaller and Normal size do. */
export type SizeChange = 'bigger' | 'smaller' | 'normal';

/**
 * The size after a View menu command: Bigger and Smaller move one step from the size shown now
 * (Automatic counts as the size it stands for) and stop at 90 % and 150 %; Normal size is
 * Automatic again.
 */
export function stepSize(setting: LooksSize, change: SizeChange, contentWidth: number): LooksSize {
  if (change === 'normal') return 'auto';
  const shown = setting === 'auto' ? automaticSize(contentWidth) : setting;
  const index = LOOKS_SIZE_STEPS.indexOf(shown);
  const next = change === 'bigger' ? index + 1 : index - 1;
  return LOOKS_SIZE_STEPS[Math.min(LOOKS_SIZE_STEPS.length - 1, Math.max(0, next))] ?? shown;
}

/** The part of the settings store the zoom reads and writes. */
export type ZoomSettings = Pick<SettingsStore, 'looksSettings' | 'set' | 'onLooksChanged'>;

let store: ZoomSettings | null = null;
/** The stored size as last read or written. */
let current: LooksSize = 'auto';

/** Sets `window`'s zoom for the current size and its content width. */
export function applyZoom(window: BrowserWindow): void {
  if (window.isDestroyed() || window.webContents.isDestroyed()) return;
  const factor = zoomFor(current, window.getContentBounds().width);
  if (Math.abs(window.webContents.getZoomFactor() - factor) < 1e-6) return;
  window.webContents.setZoomFactor(factor);
}

function applyEverywhere(): void {
  for (const window of BrowserWindow.getAllWindows()) applyZoom(window);
}

/**
 * Reads the stored size and follows every change to it (from Settings > Looks or the View menu).
 * Call once, after `app.ready`.
 */
export function registerZoom(settings: ZoomSettings): void {
  store = settings;
  settings.onLooksChanged((looks: LooksSettings) => {
    current = looks.size;
    applyEverywhere();
  });
  settings.looksSettings().then(
    (looks) => {
      current = looks.size;
      applyEverywhere();
    },
    () => {
      // Unreadable settings: Automatic.
    },
  );
}

/** Keeps `window`'s zoom right when it is resized, moved to another display or its page loads. */
export function watchZoom(window: BrowserWindow): void {
  const apply = () => applyZoom(window);
  window.on('resize', apply);
  window.on('move', apply);
  window.webContents.on('did-finish-load', apply);
}

/** View > Bigger, Smaller and Normal size: steps the size and stores it. */
export async function changeSize(change: SizeChange): Promise<void> {
  const window = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0];
  const width = window === undefined ? 0 : window.getContentBounds().width;
  const next = stepSize(current, change, width);
  if (next === current) return;
  if (store === null) {
    current = next;
    applyEverywhere();
    return;
  }
  try {
    // The store's change listener applies it (registerZoom).
    await store.set({ looks: { size: next } });
  } catch {
    // An unwritable settings file: the size lasts for this run only.
    current = next;
    applyEverywhere();
  }
}
