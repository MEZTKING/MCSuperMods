/**
 * `migrateFrom` of this target (ADR 0136 D3, ADR 0158 A6, B1381): a move up from `mc-1.21.11`
 * over the change set once it is loaded. Projects are made up here; no Mojang file is read.
 */
import { readFile } from 'node:fs/promises';
import type { Json, Project, Target, TargetChangeSet } from '@msm/plugin-api';
import { MigrationProblemCodes } from '@msm/target-migrate';
import { describe, expect, it } from 'vitest';
import { target, vendored } from '../src/index';
import { CHANGES_NOT_LOADED } from '../src/migrate';
import { idsNoProjectHolds, removedIdTables } from '../src/removed-ids';

const OLDER = { id: 'mc-1.21.11', mcVersion: '1.21.11' } as Target;

function project(elements: { id: string; kind: string; data: Json }[]): Project {
  return {
    formatVersion: 1,
    name: 'Made up',
    namespaces: [
      {
        name: 'demo',
        elements: elements.map((element) => ({
          ...element,
          formatVersion: 1,
          meta: { createdAt: '2026-12-16T00:00:00.000Z' },
        })),
        assets: [],
      },
    ],
    targets: ['mc-1.21.11'],
    plugins: [],
    settings: {},
  } as unknown as Project;
}

async function load(): Promise<TargetChangeSet> {
  const set = await target.loadChanges?.(async (file) => {
    const url = file === 'generated' ? vendored.changesGenerated : vendored.changesVanillaFiles;
    return JSON.parse(await readFile(url, 'utf8')) as unknown;
  });
  if (set === undefined) throw new Error('no loadChanges');
  return set;
}

const ADVANCEMENT = {
  id: 'demo:cut_bricks',
  kind: 'minecraft:advancement',
  data: {
    criteria: {
      cut: {
        trigger: 'minecraft:recipe_unlocked',
        conditions: { recipe: 'minecraft:chiseled_stone_bricks_stone_from_stonecutting' },
      },
    },
  },
};

const LOOT = {
  id: 'demo:blocks/ruby_ore',
  kind: 'minecraft:loot_table',
  data: {
    type: 'minecraft:block',
    pools: [
      {
        rolls: { type: 'minecraft:uniform', min: 1, max: 2 },
        entries: [{ type: 'minecraft:item', name: 'demo:ruby' }],
      },
    ],
  },
};

describe('migrateFrom before the change set is loaded', () => {
  it('changes nothing and says so in one error', () => {
    const report = target.migrateFrom?.(OLDER, project([ADVANCEMENT]));
    expect(report?.changes).toEqual([]);
    expect(report?.problems.map((problem) => problem.code)).toEqual([CHANGES_NOT_LOADED]);
    expect(report?.problems[0]?.message).toContain('what changed in Minecraft 26.3');
  });

  it('needs nothing for a project already on this target', () => {
    expect(target.migrateFrom?.(target, project([ADVANCEMENT]))).toEqual({
      changes: [],
      problems: [],
    });
  });
});

describe('migrateFrom once the change set is loaded', () => {
  it('reports a removed recipe a 1.21.11 advancement names, and does not rewrite it', async () => {
    await load();
    const report = target.migrateFrom?.(OLDER, project([ADVANCEMENT]));
    expect(report?.changes).toEqual([]);
    const removed = report?.problems.filter(
      (problem) => problem.code === MigrationProblemCodes.removedId,
    );
    expect(removed).toHaveLength(1);
    expect(removed?.[0]?.elementId).toBe('demo:cut_bricks');
    expect(removed?.[0]?.path).toBe('/criteria/cut/conditions/recipe');
    expect(removed?.[0]?.message).toContain('Minecraft 26.3');
    // A confirmed rename with no shape: named, never rewritten.
    expect(removed?.[0]?.message).toContain(
      'use minecraft:chiseled_stone_bricks_from_stone_stonecutting, its new name',
    );
  });

  it('leaves the ids of type registries alone: their formats are the older target’s to convert', async () => {
    await load();
    const report = target.migrateFrom?.(OLDER, project([LOOT]));
    expect(report).toEqual({ changes: [], problems: [] });
  });

  it('says there is no path from any target but 1.21.11', async () => {
    await load();
    const report = target.migrateFrom?.(
      { id: 'mc-0.1', mcVersion: '0.1' } as Target,
      project([ADVANCEMENT]),
    );
    expect(report?.problems.map((problem) => problem.code)).toEqual([
      MigrationProblemCodes.noMigrationPath,
    ]);
  });
});

describe('the removed-id tables', () => {
  it('leave out the type registries and look past no moved registry', async () => {
    const set = await load();
    const skipped = idsNoProjectHolds(set);
    expect(skipped).toContain('ids:loot_number_provider_type/uniform');
    expect(skipped).toContain('ids:block_type/anvil');
    const tables = removedIdTables(set);
    expect(tables.moved).toEqual({});
    expect(tables.renames.length).toBeGreaterThan(0);
    expect(tables.renames.every((rename) => !rename.sameShape)).toBe(true);
    expect(tables.removed.loot_number_provider_type).toBeUndefined();
    expect(tables.removed.recipe).toContain('chiseled_stone_bricks_stone_from_stonecutting');
  });

  it('look for a removed configured feature, under type only where a placed one remains', async () => {
    const tables = removedIdTables(await load());
    expect(tables.removed['worldgen/configured_feature']).toContain('patch_berry_bush');
    expect(tables.stillRegistered['worldgen/configured_feature']?.patch_berry_bush).toContain(
      'worldgen/placed_feature',
    );
  });
});
