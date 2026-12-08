/**
 * **Size of everything**'s steps (ADR 0143 D11), pure and shared: main's View menu
 * (`main/zoom.ts`) and the command palette's **Bigger**, **Smaller** and **Normal size** (B1062)
 * step the same way. **Automatic** is 100 % for a window under 2,200 device-independent pixels
 * wide, 110 % from 2,200 and 125 % from 3,000.
 *
 * @packageDocumentation
 */

import { LOOKS_SIZE_STEPS, type LooksSize, type LooksSizeStep } from './platform';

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
