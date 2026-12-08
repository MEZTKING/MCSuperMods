/**
 * The command palette's **Bigger**, **Smaller** and **Normal size** (ADR 0143 D11; B1062): the
 * same steps as View > Bigger, Smaller and Normal size (`shared/looks-size.ts`), stored through
 * `settings:set` as Settings > Looks > **Size of everything** stores them; main zooms the window
 * as the stored size changes (`main/zoom.ts`), so no channel of its own is needed.
 *
 * @packageDocumentation
 */

import { type SizeChange, stepSize } from '../../../shared/looks-size';
import type { AppSettingsPatch, AppSettingsView } from '../../../shared/platform';

/** The settings the size commands read and write (`window.msm.settings`). */
export interface SizeCommandSettings {
  get(): Promise<Pick<AppSettingsView, 'looks'>>;
  set(settings: AppSettingsPatch): Promise<void>;
}

/**
 * The window's content width in device-independent pixels, which Automatic is worked out from:
 * Chromium's `outerWidth` is not scaled by the page's zoom (the window frame adds a few pixels).
 */
function windowWidth(): number {
  const width = (globalThis as { outerWidth?: number }).outerWidth;
  return typeof width === 'number' && Number.isFinite(width) ? width : 0;
}

/** Steps the stored size as the View menu does; nothing when it would not change. */
export async function changeSize(
  settings: SizeCommandSettings,
  change: SizeChange,
  contentWidth: number = windowWidth(),
): Promise<void> {
  const current = (await settings.get()).looks?.size ?? 'auto';
  const next = stepSize(current, change, contentWidth);
  if (next !== current) await settings.set({ looks: { size: next } });
}
