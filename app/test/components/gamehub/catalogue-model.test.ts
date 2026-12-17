/**
 * The catalogue's model (B731): the eighteen types in the mock-up's order with its words, the
 * chips, the pills read from the library (never typed), Coming soon for a type the library lacks,
 * a new game starter with a card by itself, and More to start from on the real library.
 */
import type { ExampleProject, ProjectStarter, Target } from '@msm/plugin-api';
import { libraryExamples, libraryStarters } from '@msm/plugin-library';
import { builtInTargets } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import { forbiddenIn } from '../../../src/renderer/src/components/ai/ai-words';
import { exampleForStarter } from '../../../src/renderer/src/components/home/gallery/flow-examples';
import {
  buildCatalogue,
  CATALOGUE_CHIPS,
  type CatalogueInput,
  filterCards,
  GAME_TYPES,
  gameTypeSentences,
  MARK_LABELS,
  markOf,
  NOT_MADE_SENTENCE,
  playersLabel,
} from '../../../src/renderer/src/gamehub/catalogue-model';

/** The mock-up's table (plan section 12): name, kind, players (its sentences are the library's). */
const MOCK_UP: readonly (readonly [string, string, string])[] = [
  ['Lifesteal', 'survival', '2-100 players'],
  ['Manhunt', 'chase', '2-10 players'],
  ['Bed Wars-style', 'team', '4-16 players'],
  ['Sky battles', 'battle', '2-12 players'],
  ['Spleef', 'minigame', '2-16 players'],
  ['TNT run', 'minigame', '2-16 players'],
  ['Hide and seek', 'party', '3-20 players'],
  ['Murder mystery', 'party', '4-16 players'],
  ['Build battle', 'creative', '2-16 players'],
  ['Parkour', 'course', '1-50 players'],
  ['Survival games', 'battle', '4-24 players'],
  ['UHC', 'survival', '2-50 players'],
  ['Capture the flag', 'team', '4-20 players'],
  ['King of the hill', 'team', '2-20 players'],
  ['Duels', 'battle', '2 players'],
  ['Skyblock', 'survival', '1-8 players'],
  ['One block', 'survival', '1-8 players'],
  ['Prison', 'economy', '1-50 players'],
];

const starter = (id: string, extra: Partial<ProjectStarter> = {}): ProjectStarter => ({
  id,
  title: id,
  description: `The ${id} starter.`,
  category: 'content',
  layers: ['datapack'],
  requiresKinds: [],
  build: () => ({ elements: [], assets: [] }),
  ...extra,
});

const example = (id: string): ExampleProject =>
  ({
    id,
    title: id,
    description: '',
    kind: 'msm:game',
    category: 'Games',
    requiresKinds: [],
    build: () => ({ elements: [], assets: [] }),
  }) as unknown as ExampleProject;

const input = (overrides: Partial<CatalogueInput> = {}): CatalogueInput => ({
  starters: [],
  examples: [],
  target: null,
  exampleFor: (id, examples) => examples.find((entry) => entry.id === `example_${id}`)?.id,
  ...overrides,
});

describe('catalogue model', () => {
  it('lists the eighteen types in the mock-up’s order with its words', () => {
    const { types } = buildCatalogue(input());
    expect(types.map((card) => [card.title, card.category, card.playersLabel])).toEqual(MOCK_UP);
    expect(GAME_TYPES).toHaveLength(18);
    // No copies of the sentences of their own (B1498): with no library entry, the plain stand-in.
    expect(new Set(types.map((card) => card.sentence))).toEqual(new Set([NOT_MADE_SENTENCE]));
    expect(GAME_TYPES.some((entry) => 'sentence' in entry)).toBe(false);
  });

  it('reads a type’s two sentences from its library entry (B1498)', () => {
    const entry = starter('duels', {
      description:
        'One on one with a kit you choose. A small walled arena. It plays as a data pack.',
    });
    expect(gameTypeSentences(entry)).toEqual({
      short: 'One on one with a kit you choose.',
      long: 'One on one with a kit you choose. A small walled arena. It plays as a data pack.',
    });
    const flow = starter('skyblock', {
      description: 'A game in a world of empty sky: a long line. More words.',
      creator: { group: 'games', blurb: 'Start on a small island in an empty sky.' },
    });
    expect(gameTypeSentences(flow).short).toBe('Start on a small island in an empty sky.');
    const { types } = buildCatalogue(input({ starters: [entry, flow] }));
    const duels = types.find((card) => card.id === 'duels');
    expect(duels?.sentence).toBe('One on one with a kit you choose.');
    expect(duels?.longSentence).toBe(entry.description);
    // A type not on this target still reads its own entry's sentences.
    const target = builtInTargets[0]?.target as Target;
    const off = buildCatalogue(
      input({ target, starters: [{ ...entry, supports: () => false }] }),
    ).types.find((card) => card.id === 'duels');
    expect(off?.comingSoon).toBe(true);
    expect(off?.sentence).toBe('One on one with a kit you choose.');
  });

  it('shows Coming soon, with no buttons and no mods pill, for a type the library lacks', () => {
    const { types } = buildCatalogue(input());
    for (const card of types) {
      expect(card.comingSoon).toBe(true);
      expect(card.starterId).toBeNull();
      expect(card.mark).toBeNull();
    }
  });

  it('reads a type’s starter: its kind, players, example and mark', () => {
    const { types } = buildCatalogue(
      input({
        starters: [
          starter('spleef', { game: { category: 'minigame', players: [3, 12] } }),
          starter('prison', { layers: ['datapack', 'msm'] }),
        ],
        examples: [example('example_spleef')],
      }),
    );
    const spleef = types.find((card) => card.id === 'spleef');
    expect(spleef).toMatchObject({
      comingSoon: false,
      starterId: 'spleef',
      playersLabel: '3-12 players',
      mark: 'without-mods',
      exampleId: 'example_spleef',
    });
    const prison = types.find((card) => card.id === 'prison');
    expect(prison).toMatchObject({
      mark: 'needs-mod',
      exampleId: null,
      playersLabel: '1-50 players',
    });
  });

  it('takes the host’s computed marks over the starter’s layers (never typed)', () => {
    const lifesteal = starter('lifesteal', { layers: ['datapack', 'msm'] });
    expect(markOf(lifesteal)).toBe('needs-mod');
    expect(markOf(lifesteal, new Map([['lifesteal', false]]))).toBe('without-mods');
    expect(markOf(starter('manhunt'), new Map([['manhunt', true]]))).toBe('needs-mod');
    const { types } = buildCatalogue(
      input({ starters: [lifesteal], needsMod: new Map([['lifesteal', false]]) }),
    );
    expect(types[0]?.mark).toBe('without-mods');
    expect(MARK_LABELS).toEqual({
      'without-mods': 'Plays without mods',
      'needs-mod': 'Needs MSM’s mod',
    });
  });

  it('gives a new game starter a card after the eighteen, and keeps out other starters', () => {
    const { types, more } = buildCatalogue(
      input({
        starters: [
          starter('relay', {
            title: 'Relay race',
            game: { category: 'course', players: [4, 8] },
            creator: { group: 'games', blurb: 'Pass the baton round the track.' },
          }),
          starter('ruby-sword', { creator: { group: 'gear', blurb: 'A sword.' } }),
        ],
      }),
    );
    expect(types).toHaveLength(19);
    expect(types[18]).toMatchObject({
      title: 'Relay race',
      sentence: 'Pass the baton round the track.',
      category: 'course',
      playersLabel: '4-8 players',
    });
    expect(more).toEqual([]);
  });

  it('skips starters the target does not support, and keeps the first of an id', () => {
    const target = builtInTargets[0]?.target as Target;
    const { types } = buildCatalogue(
      input({
        target,
        starters: [
          starter('spleef', { supports: () => false }),
          starter('manhunt', { title: 'First' }),
          starter('manhunt', { title: 'Second', layers: ['msm'] }),
        ],
      }),
    );
    expect(types.find((card) => card.id === 'spleef')?.comingSoon).toBe(true);
    expect(types.find((card) => card.id === 'manhunt')?.mark).toBe('without-mods');
  });

  it('filters by the chips in the mock-up’s order', () => {
    expect(CATALOGUE_CHIPS.map((chip) => chip.label)).toEqual([
      'All',
      'Survival',
      'Battle',
      'Team',
      'Minigame',
      'Party',
      'Chase',
      'Creative',
      'Course',
      'Economy',
    ]);
    const { types } = buildCatalogue(input());
    expect(filterCards(types, 'all')).toHaveLength(18);
    expect(filterCards(types, 'team').map((card) => card.title)).toEqual([
      'Bed Wars-style',
      'Capture the flag',
      'King of the hill',
    ]);
    expect(filterCards(types, 'survival').map((card) => card.title)).toEqual([
      'Lifesteal',
      'UHC',
      'Skyblock',
      'One block',
    ]);
    for (const chip of CATALOGUE_CHIPS) {
      if (chip.id !== 'all') expect(filterCards(types, chip.id).length).toBeGreaterThan(0);
    }
  });

  it('writes the players pill in words', () => {
    expect(playersLabel([2, 100])).toBe('2-100 players');
    expect(playersLabel([2, 2])).toBe('2 players');
    expect(playersLabel([1, 1])).toBe('1 player');
  });

  it('keeps every word plain and every type findable', () => {
    for (const entry of GAME_TYPES) {
      expect(entry.words.length).toBeGreaterThan(0);
      for (const text of [entry.title, ...entry.words]) {
        expect(forbiddenIn(text), text).toEqual([]);
      }
    }
  });

  describe('on the real library', () => {
    const seen = new Set<string>();
    const starters = libraryStarters.filter((entry) => {
      if (seen.has(entry.id)) return false;
      seen.add(entry.id);
      return true;
    });
    for (const bundle of builtInTargets) {
      it(`builds the catalogue on ${bundle.target.id}`, () => {
        const model = buildCatalogue({
          starters,
          examples: libraryExamples,
          target: bundle.target,
          exampleFor: exampleForStarter,
        });
        const ids = new Set(
          starters
            .filter((entry) => entry.supports?.(bundle.target) !== false)
            .map((entry) => entry.id),
        );
        // Coming soon exactly for the types the library does not have.
        for (const card of model.types.slice(0, 18)) {
          expect(card.comingSoon, card.title).toBe(!ids.has(card.id));
        }
        // Skyblock and One block are built, from their flows, with their examples.
        for (const id of ['skyblock', 'one-block']) {
          const card = model.types.find((entry) => entry.id === id);
          expect(card?.comingSoon).toBe(false);
          expect(card?.mark).toBe('without-mods');
          expect(card?.exampleId).not.toBeNull();
        }
        // More to start from: the six older game flows, in library order.
        expect(model.more.map((card) => card.id)).toEqual([
          'sky-islands',
          'lucky-block',
          'adventure-map',
          'arena-game',
          'race',
          'goals',
        ]);
        for (const card of [...model.types, ...model.more]) {
          expect(forbiddenIn(`${card.title} ${card.sentence}`), card.id).toEqual([]);
        }
      });
    }
  });
});
