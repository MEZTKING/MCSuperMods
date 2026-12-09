import { describe, expect, it } from 'vitest';
import {
  CHUNKER_CATCH_ALL,
  chunkerMapping,
  chunkerMappingText,
  isEmptyMapping,
  planRuns,
} from '../../src/convert/index';
import { BEDROCK_FORMAT, JAVA_FORMAT } from './helpers';

const CATCH_ALL = { block: 'minecraft:stone', item: 'minecraft:paper' };

describe('chunkerMapping', () => {
  it('writes a block row as one entry that passes no states by default', () => {
    expect(
      chunkerMapping({ blocks: [{ from: 'ruby:ruby_bricks', to: 'minecraft:bricks' }] }),
    ).toEqual({
      identifiers: [{ old_identifier: 'ruby:ruby_bricks', new_identifier: 'minecraft:bricks' }],
      items: [],
    });
  });

  it('passes every state through for a stand-in with the same states', () => {
    const mapping = chunkerMapping({
      blocks: [{ from: 'ruby:ruby_stairs', to: 'minecraft:brick_stairs', pass: 'all' }],
    });
    expect(mapping.identifiers).toEqual([
      {
        old_identifier: 'ruby:ruby_stairs',
        new_identifier: 'minecraft:brick_stairs',
        state_list: '*',
      },
    ]);
  });

  it('writes the states matched and the states set as they are given, by name', () => {
    const mapping = chunkerMapping({
      blocks: [
        {
          from: 'ruby:ruby_lamp',
          to: 'minecraft:redstone_lamp',
          when: { lit: true, level: 3 },
          set: { lit: true },
        },
        { from: 'ruby:ruby_lamp', to: 'minecraft:redstone_lamp', set: { lit: false } },
        { from: 'ruby:ruby_log', to: 'minecraft:oak_log', when: { axis: 'x' }, set: { axis: 'x' } },
      ],
    });
    expect(mapping.identifiers).toEqual([
      {
        old_identifier: 'ruby:ruby_lamp',
        new_identifier: 'minecraft:redstone_lamp',
        old_state_values: { level: 3, lit: true },
        new_state_values: { lit: true },
      },
      {
        old_identifier: 'ruby:ruby_lamp',
        new_identifier: 'minecraft:redstone_lamp',
        new_state_values: { lit: false },
      },
      {
        old_identifier: 'ruby:ruby_log',
        new_identifier: 'minecraft:oak_log',
        old_state_values: { axis: 'x' },
        new_state_values: { axis: 'x' },
      },
    ]);
    // Values keep their kind: the converter reads a switch, a number and text apart.
    expect(JSON.stringify(mapping.identifiers[0]?.old_state_values)).toBe('{"level":3,"lit":true}');
  });

  it('writes item rows into the items list', () => {
    expect(chunkerMapping({ items: [{ from: 'ruby:ruby', to: 'minecraft:emerald' }] })).toEqual({
      identifiers: [],
      items: [{ old_identifier: 'ruby:ruby', new_identifier: 'minecraft:emerald' }],
    });
  });

  it('adds the catch-all to both lists, after every row', () => {
    const mapping = chunkerMapping(
      {
        blocks: [{ from: 'ruby:ruby_bricks', to: 'minecraft:bricks' }],
        items: [{ from: 'ruby:ruby', to: 'minecraft:emerald' }],
      },
      CATCH_ALL,
    );
    expect(mapping.identifiers.at(-1)).toEqual({
      old_identifier: CHUNKER_CATCH_ALL,
      new_identifier: 'minecraft:stone',
    });
    expect(mapping.items.at(-1)).toEqual({
      old_identifier: CHUNKER_CATCH_ALL,
      new_identifier: 'minecraft:paper',
    });
    expect(mapping.identifiers).toHaveLength(2);
    expect(mapping.items).toHaveLength(2);
    expect(CHUNKER_CATCH_ALL).toBe('$custom_block');
  });

  it('with only a catch-all still is a mapping', () => {
    const mapping = chunkerMapping({}, CATCH_ALL);
    expect(isEmptyMapping(mapping)).toBe(false);
    expect(mapping.identifiers).toHaveLength(1);
    expect(mapping.items).toHaveLength(1);
  });

  it('drops a second row for the same block and states, and a row that changes nothing', () => {
    const mapping = chunkerMapping({
      blocks: [
        { from: 'ruby:ruby_bricks', to: 'minecraft:bricks' },
        { from: 'ruby:ruby_bricks', to: 'minecraft:stone' },
        { from: 'ruby:ruby_bricks', to: 'minecraft:stone', when: {} },
        { from: 'ruby:same', to: 'ruby:same', pass: 'all' },
      ],
      items: [
        { from: 'ruby:ruby', to: 'minecraft:emerald' },
        { from: 'ruby:ruby', to: 'minecraft:diamond' },
        { from: 'ruby:same', to: 'ruby:same' },
      ],
    });
    expect(mapping).toEqual({
      identifiers: [{ old_identifier: 'ruby:ruby_bricks', new_identifier: 'minecraft:bricks' }],
      items: [{ old_identifier: 'ruby:ruby', new_identifier: 'minecraft:emerald' }],
    });
  });

  it('keeps a row that maps a block to itself without its states: that changes something', () => {
    expect(
      chunkerMapping({ blocks: [{ from: 'ruby:same', to: 'ruby:same' }] }).identifiers,
    ).toEqual([{ old_identifier: 'ruby:same', new_identifier: 'ruby:same' }]);
  });

  it('refuses ids and states that are not ids and states', () => {
    expect(() =>
      chunkerMapping({ blocks: [{ from: 'Ruby Bricks', to: 'minecraft:bricks' }] }),
    ).toThrow(/not a block id/);
    expect(() => chunkerMapping({ blocks: [{ from: 'ruby:bricks', to: 'bricks' }] })).toThrow(
      /not a block id/,
    );
    expect(() => chunkerMapping({ items: [{ from: 'ruby:ruby', to: '$custom_block' }] })).toThrow(
      /not an item id/,
    );
    expect(() => chunkerMapping({}, { block: 'stone', item: 'minecraft:paper' })).toThrow(
      /not a block id/,
    );
    expect(() =>
      chunkerMapping({
        blocks: [{ from: 'ruby:lamp', to: 'minecraft:redstone_lamp', set: { lit: 1.5 } }],
      }),
    ).toThrow(/not a block state/);
    expect(() =>
      chunkerMapping({
        blocks: [
          {
            from: 'ruby:lamp',
            to: 'minecraft:redstone_lamp',
            when: { 'lit"': true },
          },
        ],
      }),
    ).toThrow(/not a block state/);
  });

  it('is empty without rows, and its file text is two-space JSON with a last line feed', () => {
    const empty = chunkerMapping({});
    expect(empty).toEqual({ identifiers: [], items: [] });
    expect(isEmptyMapping(empty)).toBe(true);
    expect(isEmptyMapping(null)).toBe(true);
    expect(isEmptyMapping(undefined)).toBe(true);
    const text = chunkerMappingText(chunkerMapping({}, CATCH_ALL));
    expect(text.endsWith('}\n')).toBe(true);
    expect(text).toContain('\n  "identifiers": [\n    {\n      "old_identifier": "$custom_block"');
    expect(JSON.parse(text)).toEqual(chunkerMapping({}, CATCH_ALL));
  });
});

describe('planRuns', () => {
  const mapping = chunkerMapping(
    { blocks: [{ from: 'ruby:ruby_bricks', to: 'minecraft:bricks' }] },
    CATCH_ALL,
  );
  const toBedrock = { edition: 'bedrock', format: BEDROCK_FORMAT } as const;
  const toJava = { edition: 'java', format: JAVA_FORMAT } as const;

  it('plans two runs for a Bedrock result with a mapping: the mapping first, in Java', () => {
    expect(
      planRuns({ source: { edition: 'java' }, to: toBedrock, mapping, javaFormat: JAVA_FORMAT }),
    ).toEqual([
      { input: 'copy', edition: 'java', format: JAVA_FORMAT, mapping, last: false },
      { input: 'previous', edition: 'bedrock', format: BEDROCK_FORMAT, mapping: null, last: true },
    ]);
  });

  it('plans one run for a Bedrock result without a mapping', () => {
    for (const none of [null, chunkerMapping({})]) {
      expect(
        planRuns({
          source: { edition: 'java' },
          to: toBedrock,
          mapping: none,
          javaFormat: JAVA_FORMAT,
        }),
      ).toEqual([
        { input: 'copy', edition: 'bedrock', format: BEDROCK_FORMAT, mapping: null, last: true },
      ]);
    }
  });

  it('plans one run for a Java result, with its mapping in that run', () => {
    for (const edition of ['java', 'bedrock'] as const) {
      expect(
        planRuns({ source: { edition }, to: toJava, mapping, javaFormat: JAVA_FORMAT }),
      ).toEqual([{ input: 'copy', edition: 'java', format: JAVA_FORMAT, mapping, last: true }]);
      expect(
        planRuns({ source: { edition }, to: toJava, mapping: null, javaFormat: JAVA_FORMAT }),
      ).toEqual([
        { input: 'copy', edition: 'java', format: JAVA_FORMAT, mapping: null, last: true },
      ]);
    }
  });

  it('plans two runs for a Bedrock world of an older version going to Bedrock with a mapping', () => {
    const runs = planRuns({
      source: { edition: 'bedrock' },
      to: toBedrock,
      mapping,
      javaFormat: JAVA_FORMAT,
    });
    expect(runs.map((run) => [run.edition, run.mapping !== null, run.last])).toEqual([
      ['java', true, false],
      ['bedrock', false, true],
    ]);
  });
});
