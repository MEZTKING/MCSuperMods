/**
 * Two elements with one id (ADR 0156 D6, B1242d): Try it reads the project's lowered files by
 * folder and id, so the recipe and the loot table `demo:ruby_block` of core's clash fixture
 * (`packages/core/test/fixtures/shared-ids/`) are each read as themselves on every target.
 */
import { join } from 'node:path';
import type { Target } from '@msm/plugin-api';
import { beforeAll, describe, expect, it } from 'vitest';
import type { SimFiles } from '../src/index.js';
import {
  buildRecipeBook,
  createTagResolver,
  filesLookup,
  rollLoot,
  SimRandom,
} from '../src/index.js';
import { builtInTargets, lowerProjectAt, REPO_ROOT } from './lower-fixture.js';

const FIXTURE = join(REPO_ROOT, 'packages', 'core', 'test', 'fixtures', 'shared-ids');
const PLUGINS = ['msm.resourcepack', 'msm.datapack', 'msm.worldgen'];

let targets: readonly Target[] = [];
const lowered = new Map<string, SimFiles>();

beforeAll(async () => {
  targets = await builtInTargets();
  for (const target of targets) {
    const { files, problems } = await lowerProjectAt(FIXTURE, target, PLUGINS);
    // The fixture's configured feature is of core's stand-in kind, which no plugin registers.
    expect(
      problems
        .filter((problem) => problem.severity === 'error')
        .map((problem) => [problem.code, problem.elementKind]),
    ).toEqual([['lowering.unknown-kind', 'minecraft:worldgen/configured_feature']]);
    lowered.set(target.id, files);
  }
}, 120_000);

describe('the clash fixture in Try it', () => {
  it('reads the recipe demo:ruby_block as a recipe', () => {
    for (const target of targets) {
      const book = buildRecipeBook(lowered.get(target.id) as SimFiles);
      const own = book.crafting.filter((entry) => entry.id === 'demo:ruby_block');
      expect(own, target.id).toHaveLength(1);
      expect(own[0]?.recipe?.kind, target.id).toBe('shaped');
    }
  });

  it('rolls the loot table demo:ruby_block as a loot table', () => {
    for (const target of targets) {
      const lookup = filesLookup(lowered.get(target.id) as SimFiles);
      const table = lookup(target.folders.data.loot_table, 'demo:ruby_block');
      expect(table, target.id).toBeDefined();
      const roll = rollLoot(
        table as never,
        { context: 'minecraft:block' },
        {
          random: new SimRandom(1),
          lookup,
          resolveTag: createTagResolver(lookup, { tagsFolder: target.folders.data.tags }),
          types: target,
        },
      );
      expect(
        roll.stacks.map((stack) => stack.id),
        target.id,
      ).toEqual(['minecraft:emerald_block']);
    }
  });
});
