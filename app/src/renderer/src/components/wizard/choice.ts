/**
 * The parts New project, Examples, Add element and the Creator share (ADR 0143 D5, D7, D12,
 * D17): a choice (a starter card, an example or template row) is a `label` whose radio covers
 * it, unseen, so the whole box is the target and the box shows the choice and the focus ring;
 * and the number of whole cards a large dialog's grid holds.
 *
 * @packageDocumentation
 */

import { useEffect, useState } from 'react';
import { cardsIn } from '../ui/layout';

/**
 * A radio or checkbox laid over its whole card or row, unseen: the box is the target (at least
 * 24 pixels, ADR 0143 D7), the input keeps its test id, its keys and its label.
 */
export const coverInputClass =
  'absolute inset-0 z-10 m-0 size-full cursor-pointer appearance-none opacity-0';

/**
 * A card holding a {@link coverInputClass} input: its edge marked when chosen, ringed on
 * keyboard focus (the card's own edge and corners come from the card's class).
 */
export const choiceClass =
  'relative cursor-pointer has-checked:border-accent has-checked:bg-bg has-focus-visible:outline-2 has-focus-visible:outline-focus has-focus-visible:outline-offset-2';

/** A row holding a {@link coverInputClass} input (an example, a template). */
export const choiceRowClass = `${choiceClass} flex min-w-0 items-start gap-2 rounded-control border border-border-strong px-3 py-2`;

/** A large dialog's padding each side plus room for its scroll bar, in CSS pixels. */
const DIALOG_EDGES = 2 * 16 + 16;

/** The window's CSS width, followed as the window is resized. */
export function useWindowWidth(): number {
  const read = (): number => (typeof window === 'undefined' ? 1280 : window.innerWidth);
  const [width, setWidth] = useState(read);
  useEffect(() => {
    const resized = (): void => setWidth(read());
    window.addEventListener('resize', resized);
    return () => window.removeEventListener('resize', resized);
  }, []);
  return width;
}

/** The whole cards a grid in a large dialog holds in a window `width` wide (4 at 1,200 px). */
export function dialogCards(width: number): number {
  return cardsIn(Math.min(width * 0.94, 1200) - DIALOG_EDGES);
}
