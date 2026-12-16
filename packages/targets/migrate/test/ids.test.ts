/**
 * The id steps of a removed context key set (B1396): a loot table names its set only as its
 * `type`, so the walk matches the set's id there and nowhere else (a game round's
 * `"start": "command"` is a word, not the set `minecraft:command`).
 */
import { describe, expect, it } from 'vitest';
import { findIds, idLookup, idSteps, TYPE_ONLY_REGISTRIES } from '../src/index';

const tables = {
  removed: { context_key_set: ['command'], item: ['gizmo'] },
  moved: {},
  stillRegistered: {},
  renames: [],
};

describe('idSteps on a registry written only as a type', () => {
  it('marks the members of a context key set type-only, and leaves other registries alone', () => {
    expect(TYPE_ONLY_REGISTRIES.has('context_key_set')).toBe(true);
    const steps = idSteps(tables);
    expect(steps.find((step) => step.registry === 'context_key_set')?.typeOnly).toBe(true);
    expect(steps.find((step) => step.registry === 'item')?.typeOnly).toBeUndefined();
  });

  it('finds a removed set as a loot table type and not as a word under another key', () => {
    const lookup = idLookup(idSteps(tables));
    expect(findIds({ type: 'minecraft:command' }, lookup).map((m) => m.value)).toEqual([
      'minecraft:command',
    ]);
    expect(findIds({ start: 'command', end: 'minecraft:command' }, lookup)).toEqual([]);
    expect(findIds({ give: 'minecraft:gizmo' }, lookup).map((m) => m.value)).toEqual([
      'minecraft:gizmo',
    ]);
  });
});
