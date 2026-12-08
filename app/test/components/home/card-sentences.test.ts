/**
 * Home's card sentences fit their two lines (ADR 0143 D5, D23; B1055): a card's sentence is
 * `text-sm` (13 pixels) in the 216 pixels inside a 242-pixel card, which holds about 65
 * characters in two lines (measured in the built app at B1055: no gallery sentence of 65
 * characters or fewer was cut, and some of 66 were). Every card sentence is held to
 * {@link SENTENCE_FITS}: the app's own, the Make tiles' and the library's (flow blurbs and game
 * types; B1062 shortened the last 41 and checked the search's golden queries).
 */

import { libraryExamples, libraryStarters } from '@msm/plugin-library';
import { builtInTargets } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import { exampleForStarter } from '../../../src/renderer/src/components/home/gallery/flow-examples';
import {
  GAME_HUB_LEAD_SENTENCE,
  galleryGroups,
  PLAIN_STARTER_FALLBACK,
  PLAIN_STARTER_SENTENCES,
} from '../../../src/renderer/src/components/home/gallery/gallery-model';
import { MAKE_TILES } from '../../../src/renderer/src/components/home/tiles';
import {
  SHOWCASE_GROUPS,
  showcaseKicker,
} from '../../../src/renderer/src/showcase/ShowcaseGallery';
import { SHOWCASES } from '../../../src/renderer/src/showcase/showcases';

/** The most characters a card sentence may have and still fit its two lines. */
const SENTENCE_FITS = 65;

const tooLong = (text: string): boolean => text.length > SENTENCE_FITS;

describe('card sentences fit two lines (ADR 0143 D23)', () => {
  it('holds every app-owned sentence to the length that fits', () => {
    const own = [
      ...SHOWCASES.map((clip) => clip.sentence),
      ...Object.values(PLAIN_STARTER_SENTENCES),
      PLAIN_STARTER_FALLBACK,
      GAME_HUB_LEAD_SENTENCE,
    ];
    expect(own.filter(tooLong)).toEqual([]);
  });

  it('holds every Make tile’s sentence to the length that fits', () => {
    const long = MAKE_TILES.filter((tile) => tooLong(tile.sentence)).map((tile) => tile.id);
    expect(long).toEqual([]);
  });

  it('holds every library card sentence to the length that fits, on every target', () => {
    for (const { target } of builtInTargets) {
      const cards = galleryGroups({
        starters: libraryStarters,
        examples: libraryExamples,
        target,
        exampleFor: exampleForStarter,
      }).flatMap((group) => group.cards);
      const long = cards
        .filter((card) => tooLong(card.sentence))
        .map((card) => `${card.id}: ${card.sentence}`);
      expect(long, target.id).toEqual([]);
    }
  });
});

describe('Featured’s kicker is the card’s own group (ADR 0143 D5)', () => {
  it('names a group for every showcase card, the group of its flow', () => {
    const starters = new Map(libraryStarters.map((starter) => [starter.id, starter]));
    for (const clip of SHOWCASES) {
      expect(showcaseKicker(clip.id), clip.id).toBeDefined();
      expect(showcaseKicker(clip.id), clip.id).not.toBe('Featured');
      if (clip.make.type !== 'flows') continue;
      const flow = clip.make.flowIds[0] ?? '';
      expect(SHOWCASE_GROUPS[clip.id], clip.id).toBe(starters.get(flow)?.creator?.group);
    }
  });
});
