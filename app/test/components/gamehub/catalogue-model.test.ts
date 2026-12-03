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
  MARK_LABELS,
  markOf,
  playersLabel,
} from '../../../src/renderer/src/gamehub/catalogue-model';

/** The mock-up's table (plan section 12): name, kind, players, sentence, mark. */
const MOCK_UP: readonly (readonly [string, string, string, string])[] = [
  [
    'Lifesteal',
    'survival',
    '2-100 players',
    'Kill a player to take a heart; lose them all and you are out (or banned for a while).',
  ],
  [
    'Manhunt',
    'chase',
    '2-10 players',
    'One runner beats the game while hunters track them with a compass.',
  ],
  [
    'Bed Wars-style',
    'team',
    '4-16 players',
    'Protect your team’s bed, buy gear with resources from generators, break the others’ beds.',
  ],
  [
    'Sky battles',
    'battle',
    '2-12 players',
    'Start on your own sky island with loot chests; last one standing wins.',
  ],
  [
    'Spleef',
    'minigame',
    '2-16 players',
    'Break the floor under the others with your shovel; last one up wins.',
  ],
  [
    'TNT run',
    'minigame',
    '2-16 players',
    'The floor disappears behind you as you run; do not stop.',
  ],
  [
    'Hide and seek',
    'party',
    '3-20 players',
    'Hiders blend in as blocks or mobs; seekers have a timer to find them.',
  ],
  [
    'Murder mystery',
    'party',
    '4-16 players',
    'One murderer, one detective with a bow, everyone else survives the round.',
  ],
  [
    'Build battle',
    'creative',
    '2-16 players',
    'Build to a theme against the clock, then everyone votes.',
  ],
  [
    'Parkour',
    'course',
    '1-50 players',
    'Checkpoints, a timer and a leaderboard on your own course.',
  ],
  [
    'Survival games',
    'battle',
    '4-24 players',
    'Loot chests in an arena, a shrinking border, last one standing.',
  ],
  [
    'UHC',
    'survival',
    '2-50 players',
    'No natural healing, a shrinking border, golden apples only.',
  ],
  ['Capture the flag', 'team', '4-20 players', 'Take the other team’s banner to your base.'],
  ['King of the hill', 'team', '2-20 players', 'Hold the hill to score; first to the target wins.'],
  ['Duels', 'battle', '2 players', 'One on one with a kit you choose, best of three.'],
  ['Skyblock', 'survival', '1-8 players', 'Start on a tiny island in the void and grow it.'],
  ['One block', 'survival', '1-8 players', 'One block that refills with something new each time.'],
  ['Prison', 'economy', '1-50 players', 'Mine ranks, sell blocks, rank up to get out.'],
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
    expect(
      types.map((card) => [card.title, card.category, card.playersLabel, card.sentence]),
    ).toEqual(MOCK_UP);
    expect(GAME_TYPES).toHaveLength(18);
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
      for (const text of [entry.title, entry.sentence, ...entry.words]) {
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
