/**
 * What happened's plain lines for stored data and scores (B1498, ADR 0163 D11; ADR 0143 F8): a
 * change to storage reads "Changed this mod's stored data." and a changed score "Changed a
 * score.", each with the game's own answer and the id it names kept on the line for More
 * options; the chat box's answer stays the game's own words, and other answers are unchanged.
 */
import { describe, expect, it } from 'vitest';
import {
  type CatalogueTarget,
  LocalWorldSource,
  SCORE_CHANGED_LINE,
  type SimLogLine,
  STORAGE_CHANGED_LINE,
} from '../../src/index.js';
import { FAKE_TARGET, testFiles } from '../blocks/helpers.js';

const TARGET = {
  ...FAKE_TARGET,
  folders: {
    ...FAKE_TARGET.folders,
    data: { tags: 'tags', function: 'function', predicate: 'predicate' },
  },
  commands: { vanillaNames: ['say'], argumentTypes: {} },
} as unknown as CatalogueTarget;

function area(): { source: LocalWorldSource; said: () => SimLogLine[] } {
  const source = new LocalWorldSource({
    files: new Map(testFiles()),
    target: TARGET,
    seed: 3,
    logLimit: 100_000,
  });
  return { source, said: () => source.lines.filter((line) => !line.onlyInMinecraft) };
}

describe('plain lines for stored data and scores', () => {
  it('says a storage change plainly and keeps the game words and the storage id', () => {
    const { source, said } = area();
    const answer = source.chat('/data merge storage fx:state {round:1}').answer;
    expect(answer).toEqual(['Modified storage fx:state']);
    const line = said().at(-1);
    expect(line?.text).toBe(STORAGE_CHANGED_LINE);
    expect(line?.text).toBe("Changed this mod's stored data.");
    expect(line?.game).toEqual({ text: 'Modified storage fx:state', id: 'fx:state' });
  });

  it('says data modify and data remove on storage the same way', () => {
    const { source, said } = area();
    source.chat('/data modify storage fx:state round set value 2');
    expect(said().at(-1)?.text).toBe(STORAGE_CHANGED_LINE);
    expect(said().at(-1)?.game?.id).toBe('fx:state');
    source.chat('/data remove storage fx:state round');
    expect(said().at(-1)?.text).toBe(STORAGE_CHANGED_LINE);
    expect(said().at(-1)?.game?.text).toBe('Modified storage fx:state');
  });

  it('says a set, added or removed score plainly and keeps the objective id', () => {
    const { source, said } = area();
    source.chat('/scoreboard objectives add hearts dummy "Hearts"');
    expect(source.chat('/scoreboard players set Ann hearts 10').answer).toEqual([
      'Set [Hearts] for Ann to 10.',
    ]);
    const set = said().at(-1);
    expect(set?.text).toBe(SCORE_CHANGED_LINE);
    expect(set?.text).toBe('Changed a score.');
    expect(set?.game).toEqual({ text: 'Set [Hearts] for Ann to 10.', id: 'hearts' });
    source.chat('/scoreboard players add Ann hearts 2');
    expect(said().at(-1)?.game?.text).toBe('Set [Hearts] for Ann to 12.');
    source.chat('/scoreboard players remove Ann hearts 1');
    expect(said().at(-1)?.text).toBe(SCORE_CHANGED_LINE);
  });

  it('says a score operation plainly with the changed objective id', () => {
    const { source, said } = area();
    source.chat('/scoreboard objectives add hearts dummy');
    source.chat('/scoreboard objectives add bonus dummy');
    source.chat('/scoreboard players set Ann bonus 3');
    source.chat('/scoreboard players operation Ann hearts += Ann bonus');
    const line = said().at(-1);
    expect(line?.text).toBe(SCORE_CHANGED_LINE);
    expect(line?.game?.id).toBe('hearts');
    expect(line?.game?.text).toBe('Set [hearts] for 1 holder.');
  });

  it('leaves other answers in the game words with nothing kept', () => {
    const { source, said } = area();
    source.chat('/scoreboard objectives add hearts dummy "Hearts"');
    const line = said().at(-1);
    expect(line?.text).toBe('Created new objective [Hearts].');
    expect(line?.game).toBeUndefined();
  });
});
