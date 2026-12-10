// ADR 0148 D8 (B1202): search finds the page, not a deep list, over made-up entries with no game
// word. Guide entries carry their heading depth and the shallower of two that match about as well
// comes first, among the places guide entries hold; an intent word the title says too counts for
// the title bonuses; a vocabulary phrase is never read as one of its words; a word the index
// knows only as another word's meaning gives the exact title bonus to a title that is that meaning.
import type { SearchVocabulary } from '@msm/plugin-api';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  createSearchIndex,
  type SearchAnswer,
  type SearchEngine,
  type SearchEntry,
  type SearchHit,
} from '../src';
import { shallowFirst } from '../src/rank/signals';
import { DEPTH_STEP } from '../src/rank/weights';
import { entry, filler } from './engine-fixtures';

const VOCABULARY: SearchVocabulary = {
  words: [
    { idea: 'kettle', same: ['kettles', 'boil to'], slang: ['kt'] },
    { idea: 'chore', same: ['chores', 'task'] },
  ],
};

let index: SearchEngine;

const hits = (answer: SearchAnswer): SearchHit[] => [
  ...answer.best,
  ...answer.sections.flatMap((section) => section.hits),
];
const ids = (text: string): string[] =>
  hits(index.query({ text, mode: 'easy' })).map((hit) => hit.entry.id);
const hitOf = (text: string, id: string): SearchHit | undefined =>
  hits(index.query({ text, mode: 'easy' })).find((hit) => hit.entry.id === id);

const guide = (id: string, title: string, depth: number, sentence: string): SearchEntry =>
  entry(id, 'guide', title, { depth, sentence, words: ['guide', 'how to'] });

beforeAll(() => {
  index = createSearchIndex({ vocabulary: [VOCABULARY] });
  index.setLayer('static', [
    // A page and a deep list heading with the page's word as its whole title.
    guide('guide:rota#page', 'Rota: who does what', 1, 'The rota says who does what.'),
    guide('guide:lists#rota', 'Rota', 4, 'A rota (see Rota) for the chores.'),
    // A section that says the question and a deeper exact title.
    guide('guide:sheds#make-a-shed', 'Make a shed in the garden', 2, 'Choose Shed.'),
    guide('guide:sheds#shed', 'Shed', 3, 'A shed holds tools; a shed has a door.'),
    guide('guide:sheds#page', 'Sheds and huts', 1, 'Sheds and huts hold tools.'),
    // A phrase of the vocabulary with a stop word in it ("boil to").
    entry('example:boils', 'example', 'Pan of soup', { sentence: 'It boils and boils.' }),
    // The slang `kt`: a title that is wholly its meaning, and one that says more.
    entry('rule:kettle', 'rule', 'Kettle', { sentence: 'kettle who to' }),
    entry('example:kettle-stand', 'example', 'Kettle stand', {
      sentence: 'A stand that holds kettles, and a kettle on it.',
      words: ['kettle stand', 'kettles'],
    }),
    entry('example:garden-gnome', 'example', 'Garden gnomes', {
      sentence: 'Gnomes for the garden.',
      words: ['garden', 'gnome'],
    }),
    ...filler(300),
  ]);
});

describe('the shallower guide entry first', () => {
  it('puts the page before a deep heading that scores less than its share per level more', () => {
    const order = ids('how does the rota work');
    expect(order.indexOf('guide:rota#page')).toBeGreaterThanOrEqual(0);
    expect(order.indexOf('guide:rota#page')).toBeLessThan(order.indexOf('guide:lists#rota'));
  });

  it('orders only the entries with a depth, among the places they already hold', () => {
    const at = (id: string, score: number, depth?: number): SearchHit => ({
      entry: entry(id, depth === undefined ? 'flow' : 'guide', id, {
        ...(depth === undefined ? {} : { depth }),
      }),
      score,
      why: [],
    });
    const deep = at('deep', 10, 4);
    const other = at('other', 9.5);
    const page = at('page', 9, 1);
    const out = shallowFirst([deep, other, page]);
    // 10 × step³ is below 9 × step⁰: the page takes the first guide place, the flow stays second.
    expect(10 * DEPTH_STEP ** 3).toBeLessThan(9);
    expect(out.map((hit) => hit.entry.id)).toEqual(['page', 'other', 'deep']);
    // A deeper heading that scores far more keeps its place.
    const far = at('far', 20, 2);
    expect(shallowFirst([far, page]).map((hit) => hit.entry.id)).toEqual(['far', 'page']);
  });

  it('leaves entries without a depth, and a depth that is not 1 to 4, as they are', () => {
    const plain: SearchHit[] = [
      { entry: entry('a', 'flow', 'A'), score: 3, why: [] },
      { entry: entry('b', 'guide', 'B', { depth: 7 }), score: 2, why: [] },
      { entry: entry('c', 'guide', 'C', { depth: 1.5 }), score: 1, why: [] },
    ];
    expect(shallowFirst(plain).map((hit) => hit.entry.id)).toEqual(['a', 'b', 'c']);
  });
});

describe('an intent word the title says too', () => {
  it('finds the section that says the question before a deeper exact title', () => {
    expect(ids('how do I make a shed')[0]).toBe('guide:sheds#make-a-shed');
    const why = hitOf('how do I make a shed', 'guide:sheds#make-a-shed')?.why ?? [];
    expect(why).toContain('in order and close');
  });

  it('counts it only where the title has it', () => {
    const why = hitOf('how do I make a shed', 'guide:sheds#shed')?.why ?? [];
    expect(why).toContain('exact title');
  });
});

describe('a vocabulary phrase is read whole', () => {
  it('never reaches an entry through one word of a phrase whose other word is a stop word', () => {
    const why = hitOf('kettle', 'example:boils')?.why;
    expect(why).toBeUndefined();
  });
});

describe('a word the index knows only as another word', () => {
  it('gives the exact title bonus to a title that is wholly its meaning', () => {
    const answer = ids('kt garden');
    expect(answer[0]).toBe('rule:kettle');
    expect(hitOf('kt garden', 'rule:kettle')?.why).toContain('exact title of a word');
    expect(hitOf('kt garden', 'example:kettle-stand')?.why ?? []).not.toContain(
      'exact title of a word',
    );
  });

  it('gives no such bonus to a word the entries have themselves', () => {
    expect(hitOf('kettle garden', 'rule:kettle')?.why ?? []).not.toContain('exact title of a word');
  });
});
