import { readFile } from 'node:fs/promises';
import type { Json } from '@msm/plugin-api';
import {
  createRegistryIndex,
  createSchemaIndex,
  parseVanillaMcdocSymbols,
  type SchemaProblem,
  validateJson,
} from '@msm/schemas';
import { describe, expect, it } from 'vitest';
import { builtInTargets, type TargetBundle } from '../src/index';

async function readJson(url: URL): Promise<unknown> {
  return JSON.parse(await readFile(url, 'utf8')) as unknown;
}

/** The checker of a target's real export: errors of a value, as `[path, code]`. */
async function checkerOf({
  target,
  vendored,
}: TargetBundle): Promise<(value: Json) => [string, string][]> {
  const symbols = parseVanillaMcdocSymbols(await readJson(vendored.vanillaMcdocSymbols));
  const index = createSchemaIndex(symbols, { mcVersion: target.mcVersion });
  const registries = createRegistryIndex({
    vanilla: (await readJson(vendored.mcmetaRegistries)) as Record<string, string[]>,
  });
  const lootTable = index.dispatch('minecraft:resource', 'loot_table');
  return (value: Json): [string, string][] => {
    if (lootTable === undefined) throw new Error('no loot_table resource schema');
    return validateJson(value, lootTable, { registries })
      .filter((problem: SchemaProblem) => problem.severity === 'error')
      .map((problem) => [problem.path, problem.code]);
  };
}

/** Every built-in target's checker, by id (B756: one file for every target). */
const checkers = new Map(
  await Promise.all(
    builtInTargets.map(async (bundle) => [bundle.target.id, await checkerOf(bundle)] as const),
  ),
);

/** A block loot table in the shape vanilla data files use. */
const table = (type: string, condition: Json): Json => ({
  type,
  pools: [
    {
      rolls: 1,
      entries: [{ type: 'minecraft:item', name: 'minecraft:stone' }],
      condition,
    },
  ],
});

describe.each(builtInTargets)('$target.id loot table validation (real export)', ({ target }) => {
  const errors = checkers.get(target.id) as (value: Json) => [string, string][];

  it('accepts namespaced #[id] enum values and fieldless registered conditions', () => {
    expect(errors(table('minecraft:block', { type: 'minecraft:survives_explosion' }))).toEqual([]);
    expect(errors(table('block', { type: 'minecraft:survives_explosion' }))).toEqual([]);
    expect(
      errors(table('minecraft:block', { type: 'minecraft:random_chance', chance: 0.5 })),
    ).toEqual([]);
  });

  it('still reports unknown param sets and unknown condition types', () => {
    expect(errors(table('minecraft:nope', { type: 'minecraft:survives_explosion' }))).toEqual([
      ['/type', 'schema.invalid-enum'],
    ]);
    const unknown = errors(table('minecraft:block', { type: 'minecraft:made_up' }));
    expect(unknown).toContainEqual(['/pools/0/condition/type', 'schema.unknown-dispatch-key']);
  });
});
