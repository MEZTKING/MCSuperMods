/**
 * The page column's maths and the dialog widths (ADR 0143 D1, D2, D17): pure, no DOM, so the
 * same numbers serve {@link PageColumn}, {@link CardGrid}, the dialogs and the tests.
 *
 * The column is as wide as a whole number of Home's cards: `n` cards of
 * {@link STORE_CARD_WIDTH} with {@link STORE_CARD_GAP} between them, `n` held between
 * {@link MIN_PAGE_CARDS} and {@link MAX_PAGE_CARDS}. "Width" is always the CSS width of the box
 * the column sits in (the window on Home, the editor panel in a Studio; after the zoom of D11).
 *
 * @packageDocumentation
 */

import { STORE_CARD_GAP, STORE_CARD_WIDTH } from '../home/gallery/card-style';

/** The gutter each side of the column, in CSS pixels. */
export const PAGE_GUTTER = 24;
/** The gutter each side below {@link PAGE_NARROW_BELOW} pixels of box. */
export const PAGE_GUTTER_NARROW = 16;
/** A box narrower than this takes the narrow gutter. */
export const PAGE_NARROW_BELOW = 1000;
/** The fewest cards a page column holds. */
export const MIN_PAGE_CARDS = 2;
/** The most cards a page column holds; past it the column stops growing and centres. */
export const MAX_PAGE_CARDS = 10;

/** One page column: its gutter, its whole-card count and its width, all in CSS pixels. */
export interface PageColumnLayout {
  /** The gutter each side. */
  readonly gutter: number;
  /** The number of whole cards a row holds. */
  readonly cards: number;
  /** The column's width: `cards * 242 + (cards - 1) * 12`. */
  readonly column: number;
}

/** The width of `cards` cards side by side with their gaps. */
export function cardsWidth(cards: number): number {
  return cards * STORE_CARD_WIDTH + Math.max(0, cards - 1) * STORE_CARD_GAP;
}

/** How many whole cards fit in `width` pixels (no clamp; 0 when none fits). */
function fitting(width: number): number {
  if (!Number.isFinite(width) || width <= 0) return 0;
  return Math.floor((width + STORE_CARD_GAP) / (STORE_CARD_WIDTH + STORE_CARD_GAP));
}

/** The page column for a box `width` CSS pixels wide (ADR 0143 D1). */
export function columnFor(width: number): PageColumnLayout {
  const gutter = width < PAGE_NARROW_BELOW ? PAGE_GUTTER_NARROW : PAGE_GUTTER;
  const cards = Math.min(MAX_PAGE_CARDS, Math.max(MIN_PAGE_CARDS, fitting(width - 2 * gutter)));
  return { gutter, cards, column: cardsWidth(cards) };
}

/**
 * How many whole cards a grid inside a dialog holds: the cards that fit in the dialog's `width`
 * (its inner width, the dialog's own padding already taken off), at least 1 and at most
 * {@link MAX_PAGE_CARDS}. A large dialog of 1,200 pixels holds 4 (ADR 0143 D17).
 */
export function cardsIn(width: number): number {
  return Math.min(MAX_PAGE_CARDS, Math.max(1, fitting(width)));
}

/** A small dialog: questions and confirmations (ADR 0143 D17). */
export const dialogSmallClass = 'w-[min(90vw,440px)]';
/** A medium dialog: forms (ADR 0143 D17). */
export const dialogMediumClass = 'w-[min(94vw,640px)]';
/**
 * A large dialog: anything that shows cards, a list with a detail pane, or pages (ADR 0143 D17).
 * Its cards go on a {@link CardGrid} with `cards={cardsIn(...)}`.
 */
export const dialogLargeClass = 'w-[min(94vw,1200px)]';
/** No dialog is taller than 90 % of the window (ADR 0143 D17). */
export const dialogMaxHeightClass = 'max-h-[90vh]';
