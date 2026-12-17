// @vitest-environment happy-dom
/**
 * The game type sentences in one place (B1498, ADR 0163 D11; ADR 0143 F1): on the real library,
 * the catalogue's cards, the Game tab's heading and Home's gallery all show each game type's
 * short sentence from its library entry, and the card keeps the entry's whole description as its
 * longer one. Nothing else keeps a copy.
 */
import type { ProjectStarter } from '@msm/plugin-api';
import { libraryExamples, libraryStarters } from '@msm/plugin-library';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { exampleForStarter } from '../../../src/renderer/src/components/home/gallery/flow-examples';
import { galleryCard } from '../../../src/renderer/src/components/home/gallery/gallery-model';
import { Catalogue } from '../../../src/renderer/src/gamehub/Catalogue';
import {
  buildCatalogue,
  GAME_TYPES,
  gameTypeSentences,
} from '../../../src/renderer/src/gamehub/catalogue-model';
import { HubProvider } from '../../../src/renderer/src/gamehub/tabs/shared/hub-context';
import {
  GAME_TYPE_WORDS,
  gameTypeSentence,
  gameTypeStarterId,
  OWN_GAME_SENTENCE,
} from '../../../src/renderer/src/studios/games/game-sections/game-model';

vi.mock('../../../src/renderer/src/components/home/gallery/card-picture', () => ({
  lookStill: vi.fn(async () => 'data:image/png;base64,AAAA'),
}));

afterEach(cleanup);

const seen = new Set<string>();
const STARTERS: ProjectStarter[] = libraryStarters.filter((entry) => {
  if (seen.has(entry.id)) return false;
  seen.add(entry.id);
  return true;
});

const entryOf = (id: string): ProjectStarter => {
  const found = STARTERS.find((entry) => entry.id === id);
  if (found === undefined) throw new Error(`no library entry ${id}`);
  return found;
};

/** The Game Studio's type ids (`msm:game`'s `type`), less a game of your own. */
const STUDIO_TYPES = Object.keys(GAME_TYPE_WORDS).filter((type) => type !== 'custom');

describe('the game type sentences in one place', () => {
  it('has a library entry for every type the picker and the Game tab know', () => {
    expect(STUDIO_TYPES.map(gameTypeStarterId).sort()).toEqual(
      GAME_TYPES.map((entry) => entry.id).sort(),
    );
    for (const type of GAME_TYPES) expect(entryOf(type.id).game, type.id).toBeDefined();
  });

  it('shows the entry’s sentences on the picker’s cards', () => {
    const model = buildCatalogue({
      starters: STARTERS,
      examples: libraryExamples,
      target: null,
      exampleFor: exampleForStarter,
    });
    for (const card of model.types.slice(0, 18)) {
      const sentences = gameTypeSentences(entryOf(card.id));
      expect(card.sentence, card.id).toBe(sentences.short);
      expect(card.longSentence, card.id).toBe(entryOf(card.id).description);
    }
    render(
      <HubProvider
        value={{
          project: null,
          game: null,
          selectedId: null,
          selectedPointer: null,
          studio: null,
          onOpen: () => {},
          onMakeNew: () => {},
          actions: {},
          library: { starters: STARTERS, examples: libraryExamples, target: null },
        }}
      >
        <Catalogue />
      </HubProvider>,
    );
    for (const type of GAME_TYPES) {
      const shown = screen.getByTestId(`catalogue-card-${type.id}`).querySelector('p');
      const sentences = gameTypeSentences(entryOf(type.id));
      expect(shown?.textContent, type.id).toBe(sentences.short);
      expect(shown?.getAttribute('title'), type.id).toBe(sentences.long);
    }
  });

  it('shows the same short sentence on the Game tab and in Home’s gallery', () => {
    for (const type of STUDIO_TYPES) {
      const entry = entryOf(gameTypeStarterId(type));
      const short = gameTypeSentences(entry).short;
      expect(gameTypeSentence(type, STARTERS), type).toBe(short);
      const card = galleryCard(entry, { examples: libraryExamples, exampleFor: exampleForStarter });
      expect(card.sentence, type).toBe(short);
    }
  });

  it('says a game of your own in its own words, and no copy without the library', () => {
    expect(gameTypeSentence('custom', STARTERS)).toBe(OWN_GAME_SENTENCE);
    expect(gameTypeSentence('relay_race', STARTERS)).toBe(OWN_GAME_SENTENCE);
    expect(gameTypeSentence('lifesteal', undefined)).toBe('');
    expect(gameTypeSentence('bed_wars', STARTERS)).toBe(
      gameTypeSentences(entryOf('bed-wars')).short,
    );
  });
});
