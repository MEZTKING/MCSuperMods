/**
 * `minecraft:type_specific/player` with `advancements` in an entity predicate (B742, K30: the
 * story's guard): read from the sample's `advancements`; unknown without them; the rest of the
 * player's sub-predicate is the game's.
 */
import type { Json } from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import { type EvalContext, testPredicate } from '../../src/index.js';

const CTX = {
  random: { next: () => 0.5 },
  lookup: () => undefined,
  resolveTag: () => ({ members: [], dropped: false }),
  types: {},
} as unknown as EvalContext;

const guard = (advancements: Json): Json => ({
  condition: 'minecraft:entity_properties',
  entity: 'this',
  predicate: { 'minecraft:type_specific/player': { advancements } },
});

const answer = (predicate: Json, entity: Record<string, unknown>) =>
  testPredicate(
    predicate,
    { context: 'minecraft:entity', thisEntity: { type: 'minecraft:player', ...entity } },
    CTX,
  );

describe('type_specific/player advancements', () => {
  const held = {
    'x:a': { done: true, criteria: ['one'] },
    'x:b': { done: false, criteria: ['two'] },
  };
  it('reads done and criteria from the sample', () => {
    expect(answer(guard({ 'x:a': true }), { advancements: held }).answer).toBe('yes');
    expect(answer(guard({ 'x:b': true }), { advancements: held }).answer).toBe('no');
    expect(answer(guard({ 'x:c': false }), { advancements: held }).answer).toBe('yes');
    expect(answer(guard({ 'x:b': { two: true } }), { advancements: held }).answer).toBe('yes');
    expect(answer(guard({ 'x:b': { three: true } }), { advancements: held }).answer).toBe('no');
  });
  it('is unknown without the sample, no for a mob; other parts are the game’s', () => {
    const unknown = answer(guard({ 'x:a': true }), {});
    expect(unknown.answer).toBe('unknown');
    expect(unknown.unsupported.map((one) => one.type)).toEqual(['player advancements']);
    expect(
      testPredicate(
        guard({ 'x:a': true }),
        { context: 'minecraft:entity', thisEntity: { type: 'minecraft:zombie' } },
        CTX,
      ).answer,
    ).toBe('no');
    const other = answer(
      {
        condition: 'minecraft:entity_properties',
        entity: 'this',
        predicate: { 'minecraft:type_specific/player': { gamemode: ['survival'] } },
      },
      { advancements: held },
    );
    expect(other.answer).toBe('unknown');
  });
});
