/**
 * Moving a mod between 1.21.11 and the current versions (ADR 0158 A6, B1381): `migrateFrom` for
 * a move down lists what cannot come and changes nothing; `migrateTo` for a move up writes
 * 1.21.11's formats in the current ones, and its details let a move back put them back. Every
 * project is made up here; no Mojang file is read.
 */
import { applyMigration, invert } from '@msm/core';
import type { Element, Json, Project, ResourceLocation, Target } from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import { FORMAT_PROBLEM_CODES } from '../src/formats/index';
import { target } from '../src/index';
import { formatChangeId, loweredFileOf, migrateFrom, migrateTo } from '../src/migrate';

/** A current target as a move sees it: its id, version and the folders older ones lack. */
const NEWER = {
  id: 'mc-90.1',
  mcVersion: '90.1',
  folders: { resource: {}, data: {}, dataSince: { villager_trade: 'villager_trade' } },
} as unknown as Target;

function element(id: string, kind: string, data: Json): Element {
  return {
    id: id as ResourceLocation,
    kind,
    data,
    formatVersion: 1,
    meta: { createdAt: '2026-12-16T00:00:00.000Z' },
  };
}

function project(elements: Element[], on = 'mc-90.1'): Project {
  return {
    formatVersion: 1,
    name: 'Made up',
    namespaces: [{ name: 'demo', elements, assets: [] }],
    targets: [on],
    plugins: [],
    settings: {},
  };
}

/** A loot table as the current versions write it. */
const CURRENT_LOOT: Json = {
  type: 'minecraft:block',
  pools: [
    {
      rolls: 1,
      entries: [
        {
          type: 'minecraft:item',
          name: 'demo:ruby',
          modifier: { type: 'minecraft:set_count', count: 2 },
        },
      ],
    },
  ],
};

/** The same loot table as 1.21.11 writes it. */
const OLDER_LOOT: Json = {
  type: 'minecraft:block',
  pools: [
    {
      rolls: 1,
      entries: [
        {
          type: 'minecraft:item',
          name: 'demo:ruby',
          functions: [{ function: 'minecraft:set_count', count: 2 }],
        },
      ],
    },
  ],
};

describe('the lowered file of an element', () => {
  it('is at the folder 1.21.11 names, renamed folders included', () => {
    expect(loweredFileOf(element('demo:ruby_ore', 'minecraft:worldgen/feature', {}))?.path).toBe(
      'data/demo/worldgen/configured_feature/ruby_ore.json',
    );
    expect(loweredFileOf(element('demo:blocks/ore', 'minecraft:loot_table', {}))).toMatchObject({
      path: 'data/demo/loot_table/blocks/ore.json',
      layer: 'datapack',
    });
    expect(loweredFileOf(element('demo:ruby', 'minecraft:item_definition', {}))).toMatchObject({
      path: 'assets/demo/items/ruby.json',
      layer: 'resourcepack',
    });
  });

  it('is none for a kind of MCSuperMods, a tag, a function or a model', () => {
    for (const kind of [
      'msm:block',
      'minecraft:tag/item',
      'minecraft:function',
      'minecraft:model',
    ]) {
      expect(loweredFileOf(element('demo:x', kind, {})), kind).toBeUndefined();
    }
  });

  it('names the format a move up wrote anew by its kind', () => {
    expect(formatChangeId(element('demo:blocks/a', 'minecraft:loot_table', {}))).toBe(
      'older-target:formats/loot_table',
    );
    expect(formatChangeId(element('demo:a', 'minecraft:worldgen/feature', {}))).toBe(
      'older-target:formats/worldgen/feature',
    );
  });
});

describe('migrateFrom: a move down', () => {
  it('changes nothing and lists everything that cannot come, on its element', () => {
    const report = migrateFrom(
      NEWER,
      project([
        element('demo:sugar_cane', 'minecraft:villager_trade', {
          gives: { id: 'minecraft:stone' },
        }),
        element('demo:brew', 'minecraft:recipe', {
          type: 'minecraft:brewing',
          input: 'minecraft:awkward',
          reagent: 'demo:ruby',
          output: 'minecraft:strength',
        }),
        element('demo:ruby', 'minecraft:wolf_variant', {
          assets: { wild: 'demo:w', tame: 'demo:t', angry: 'demo:a' },
          baby_assets: { wild: 'demo:p', tame: 'demo:p', angry: 'demo:p' },
          spawn_conditions: [{ priority: 0 }],
        }),
        element('demo:blocks/ore', 'minecraft:loot_table', CURRENT_LOOT),
        element('demo:ruby_block', 'msm:block', {}),
      ]),
    );
    expect(report.changes).toEqual([]);
    expect(
      report.problems.map((problem) => [problem.elementId, problem.severity, problem.code]),
    ).toEqual([
      ['demo:sugar_cane', 'error', FORMAT_PROBLEM_CODES.refused],
      ['demo:brew', 'error', FORMAT_PROBLEM_CODES.refused],
      ['demo:ruby', 'warning', FORMAT_PROBLEM_CODES.dropped],
    ]);
    expect(report.problems[0]?.message).toBe(
      'A villager trade made as data is not on this older version of Minecraft (1.21.11), so this part cannot come and is left out of the mod.',
    );
    for (const problem of report.problems) {
      expect(problem.message).toContain('not on this older version of Minecraft (1.21.11)');
      expect(problem.file).toBeUndefined();
    }
  });

  it('leaves out a dispenser behaviour, which only the newest version reads', () => {
    const report = migrateFrom(
      NEWER,
      project([element('demo:sprinkle', 'minecraft:dispense_behavior', {})]),
    );
    expect(report.problems[0]?.message).toMatch(/^A dispenser behaviour is not on this older/);
  });

  it('needs nothing for a project already on 1.21.11', () => {
    expect(
      migrateFrom(target, project([element('demo:x', 'minecraft:villager_trade', {})])),
    ).toEqual({ changes: [], problems: [] });
  });
});

describe('migrateTo: a move up', () => {
  it("writes 1.21.11's formats in the current ones, as one change per element", () => {
    const before = project(
      [element('demo:blocks/ore', 'minecraft:loot_table', OLDER_LOOT)],
      'mc-1.21.11',
    );
    const report = migrateTo(NEWER, before);
    expect(report.problems).toEqual([]);
    expect(report.changes).toHaveLength(1);
    const [change] = report.changes;
    expect(change?.elementId).toBe('demo:blocks/ore');
    expect(change?.data).toEqual(CURRENT_LOOT);
    expect(change?.description).toContain('Minecraft 90.1');
    expect(change?.details?.map((detail) => [detail.op, detail.path])).toEqual([['set', '/pools']]);
  });

  it('leaves an element already in the current formats as it is', () => {
    const report = migrateTo(
      NEWER,
      project([element('demo:blocks/ore', 'minecraft:loot_table', CURRENT_LOOT)], 'mc-1.21.11'),
    );
    expect(report).toEqual({ changes: [], problems: [] });
  });

  it('can be undone by a move back: the inverse puts 1.21.11’s formats back', () => {
    const before = project(
      [element('demo:blocks/ore', 'minecraft:loot_table', OLDER_LOOT)],
      'mc-1.21.11',
    );
    const report = migrateTo(NEWER, before);
    const moved = applyMigration(before, report, NEWER.id);
    const back = invert({ changes: [], problems: [] }, report, moved);
    expect(back.notRestored).toEqual([]);
    const restored = applyMigration(moved, back.report, target.id);
    expect(restored.namespaces[0]?.elements[0]?.data).toEqual(OLDER_LOOT);
  });
});
