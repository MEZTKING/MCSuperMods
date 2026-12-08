/**
 * What is left of Home's sideways rows (ADR 0129 D5): Home's rows are now one row of whole cards
 * (`components/ui/CardGrid.tsx`, ADR 0143 D2, B1055), which moves between cards with a roving
 * focus of its own. {@link onCardArrows} stays only for the Game and map Studio's catalogue
 * (`gamehub/Catalogue.tsx`) until that grid moves to `CardGrid` (B1056); then this file goes.
 *
 * @packageDocumentation
 */

import type { KeyboardEvent } from 'react';

/** Moves focus to the next or previous card's first button on the arrow keys. */
export function onCardArrows(event: KeyboardEvent<HTMLElement>): void {
  const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
  if (step === 0) return;
  const item = (event.target as HTMLElement).closest('li');
  const sibling = step === 1 ? item?.nextElementSibling : item?.previousElementSibling;
  const button = sibling?.querySelector<HTMLButtonElement>('button');
  if (button === null || button === undefined) return;
  event.preventDefault();
  button.focus();
  sibling?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
}
