import { describe, expect, it } from 'vitest';
import {
  STORE_CARD_GAP,
  STORE_CARD_WIDTH,
  storeActionsClass,
} from '../../../src/renderer/src/components/home/gallery/card-style';
import {
  cardsIn,
  cardsWidth,
  columnFor,
  dialogLargeClass,
  dialogMediumClass,
  dialogSmallClass,
} from '../../../src/renderer/src/components/ui/layout';

describe('columnFor (ADR 0143 D1)', () => {
  it.each([
    [900, 3, 750, 16],
    [1280, 4, 1004, 24],
    [1366, 5, 1258, 24],
    [1920, 7, 1766, 24],
    // A 2,560-pixel window at 110 % (D11).
    [2327, 9, 2274, 24],
    [2560, 9, 2274, 24],
    [2580, 10, 2528, 24],
    [3840, 10, 2528, 24],
  ])('a box %i wide holds %i cards in %i pixels, gutter %i', (width, cards, column, gutter) => {
    expect(columnFor(width)).toEqual({ gutter, cards, column });
  });

  it('holds at least two cards, and its width is whole cards with their gaps', () => {
    expect(columnFor(300).cards).toBe(2);
    for (const width of [400, 1000, 1500, 2000, 3000]) {
      const { cards, column, gutter } = columnFor(width);
      expect(column).toBe(cards * STORE_CARD_WIDTH + (cards - 1) * STORE_CARD_GAP);
      if (cards > 2 && cards < 10) expect(column + 2 * gutter).toBeLessThanOrEqual(width);
    }
    expect(cardsWidth(1)).toBe(STORE_CARD_WIDTH);
  });
});

describe('the dialog widths (ADR 0143 D17)', () => {
  it('fits four cards in a large dialog', () => {
    expect(cardsIn(1200)).toBe(4);
    expect(cardsIn(640)).toBe(2);
    expect(cardsIn(100)).toBe(1);
  });

  it('names the three widths', () => {
    expect(dialogSmallClass).toBe('w-[min(90vw,440px)]');
    expect(dialogMediumClass).toBe('w-[min(94vw,640px)]');
    expect(dialogLargeClass).toBe('w-[min(94vw,1200px)]');
  });
});

describe('the card actions row (ADR 0143 D7)', () => {
  it('never wraps, so a wide font cannot make a card taller than its row', () => {
    // CI's fonts wrapped Make this and See the example onto two lines (release 1.5.27).
    expect(storeActionsClass.split(' ')).not.toContain('flex-wrap');
    expect(storeActionsClass).toContain('[&>*]:min-w-0');
    expect(storeActionsClass).toContain('[&>*:first-child]:shrink-0');
  });
});
