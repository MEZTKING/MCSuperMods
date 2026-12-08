/**
 * Home's card sentences fit their two lines (ADR 0143 D5, D23; B1055): a card's sentence is
 * `text-sm` (13 pixels) in the 216 pixels inside a 242-pixel card, which holds about 65
 * characters in two lines (measured in the built app at B1055: no gallery sentence of 65
 * characters or fewer was cut, and some of 66 were). App-owned sentences are held
 * to {@link SENTENCE_FITS}; the library's (flow blurbs and game types) and the Make tiles' (search
 * reads their words, so B1062 rewrites them with the search words) that do not fit are listed
 * here by name, so the list only shrinks.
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

/** Make tiles whose sentences do not fit yet: B1062 rewrites them with the search words. */
const TILES_TOO_LONG: readonly string[] = [
  'armour',
  'block',
  'commands',
  'drops',
  'game',
  'item',
  'looks',
  'machine',
  'minecraft-texture',
  'painting',
  'trader',
  'wand',
  'world',
];

/** Library cards (flow blurbs, game types) whose sentences do not fit: for B1062. */
const LIBRARY_TOO_LONG: readonly string[] = [
  'flow-cave-plants',
  'flow-crop',
  'flow-custom_mob',
  'flow-custom_ore',
  'flow-dimension',
  'flow-extra-drop',
  'flow-gear-set',
  'flow-goat-horn',
  'flow-machine',
  'flow-mob-skin',
  'flow-potion',
  'flow-simple-block',
  'flow-status-effect',
  'flow-stone-set',
  'flow-storage-crate',
  'flow-throwable',
  'flow-tree',
  'flow-villager-trade',
  'flow-weapon',
  'flow-wood-set',
  'flow-world_designer',
  'starter-bed-wars',
  'starter-hide-and-seek',
  'starter-lifesteal',
  'starter-manhunt',
  'starter-murder-mystery',
  'starter-sky-battles',
  'starter-spleef',
];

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

  it('lists the Make tiles whose sentences do not fit yet, and no others', () => {
    const long = MAKE_TILES.filter((tile) => tooLong(tile.sentence)).map((tile) => tile.id);
    expect([...long].sort()).toEqual([...TILES_TOO_LONG].sort());
  });

  it('lists the library’s card sentences that do not fit, and no others', () => {
    const target = builtInTargets[0]?.target;
    if (target === undefined) throw new Error('no target');
    const cards = galleryGroups({
      starters: libraryStarters,
      examples: libraryExamples,
      target,
      exampleFor: exampleForStarter,
    }).flatMap((group) => group.cards);
    const long = cards
      .filter((card) => card.lead === undefined && tooLong(card.sentence))
      .map((card) => card.id);
    expect([...long].sort()).toEqual([...LIBRARY_TOO_LONG].sort());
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
