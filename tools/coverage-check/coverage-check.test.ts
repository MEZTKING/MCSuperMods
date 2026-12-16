import { builtInTargets } from '@msm/targets';
import { beforeAll, describe, expect, it } from 'vitest';
import { builtInPlugins } from '../../app/src/renderer/src/plugins/built-in.ts';
import {
  allKinds,
  type CoverageResult,
  checkCoverage,
  checkedRegistries,
  folderOf,
  formatTable,
  kindRegistryOn,
  loadTargetInput,
  type Reason,
  reasonCounts,
  renamedPath,
  type TargetInput,
  vanillaFolders,
} from './check.ts';
import { problemLines, readReasons, runCoverage } from './cli.ts';

const facts = (builtInTargets[builtInTargets.length - 1] as (typeof builtInTargets)[number]).target;

function input(paths: string[], registries: string[] = []): TargetInput {
  return { facts, paths, registries };
}

function reason(entry: string, extra: Partial<Reason> = {}): Reason {
  return { entry, reason: 'code-only', why: 'A test line.', ...extra };
}

describe('the coverage check over the built-in targets', () => {
  let result: CoverageResult;
  beforeAll(async () => {
    result = await runCoverage();
  }, 120_000);

  it('finds a kind or a reason for every folder and registry on every target', () => {
    expect(result.unexplained).toEqual([]);
  });

  it('has no reason for an entry that is gone or now matched', () => {
    expect(result.stale).toEqual([]);
  });

  it('keeps reasons.json to its rules', () => {
    expect(result.invalid).toEqual([]);
    expect(problemLines(result)).toEqual([]);
  });

  it('checks every built-in target', () => {
    const targets = new Set(result.rows.map((row) => row.target));
    expect([...targets].sort()).toEqual(builtInTargets.map((bundle) => bundle.target.id).sort());
  });

  it('matches the folders vanilla fills to the kinds that write them', () => {
    const kindsOf = (entry: string) =>
      result.rows.find((row) => row.entry === entry && row.target === facts.id)?.kinds;
    expect(kindsOf('data/recipe')).toEqual(['minecraft:recipe']);
    expect(kindsOf('data/tags/worldgen/biome')).toEqual(['minecraft:tag/worldgen/biome']);
    expect(kindsOf('data/worldgen/template_pool')).toEqual(['minecraft:worldgen/template_pool']);
    expect(kindsOf('data/structure')).toEqual(['minecraft:structure_template']);
    expect(kindsOf('assets/blockstates')).toEqual(['minecraft:block_definition']);
    expect(kindsOf('registry/block')).toEqual(['msm:block']);
  });

  it('prints a table with one line per row and counts the reasons per target', async () => {
    const table = formatTable(result).split('\n');
    expect(table).toHaveLength(result.rows.length + 2);
    const counts = reasonCounts(result.rows);
    const used = result.rows.filter((row) => row.reason !== undefined).length;
    const counted = Object.values(counts).reduce(
      (sum, byReason) => sum + Object.values(byReason).reduce((a, b) => a + b, 0),
      0,
    );
    expect(counted).toBe(used);
    expect((await readReasons()).length).toBeGreaterThan(0);
  });

  it('reads files.json beside each target registries.json', async () => {
    for (const bundle of builtInTargets) {
      const loaded = await loadTargetInput(bundle);
      expect(loaded.paths.length).toBeGreaterThan(1000);
      expect(loaded.registries.length).toBeGreaterThan(100);
    }
  });
});

describe('folderOf', () => {
  it('goes one level deeper for tags and world generation and two for world generation tags', () => {
    expect(folderOf('data/minecraft/recipe/a/b.json', facts)).toBe('data/recipe');
    expect(folderOf('data/minecraft/tags/item/x.json', facts)).toBe('data/tags/item');
    expect(folderOf('data/minecraft/worldgen/biome/x.json', facts)).toBe('data/worldgen/biome');
    expect(folderOf('data/minecraft/tags/worldgen/biome/x.json', facts)).toBe(
      'data/tags/worldgen/biome',
    );
    expect(folderOf('assets/minecraft/textures/block/x.png', facts)).toBe('assets/textures');
  });

  it('leaves out files directly under the namespace and paths outside data and assets', () => {
    expect(folderOf('assets/minecraft/sounds.json', facts)).toBeUndefined();
    expect(folderOf('pack.mcmeta', facts)).toBeUndefined();
  });

  it('reads the left-out structure pattern as the structure folder', () => {
    expect(vanillaFolders(input(['data/<namespace>/structure/<path>.nbt']))).toEqual([
      'data/structure',
    ]);
  });
});

describe('checkedRegistries', () => {
  it('takes registries with a folder, the registries tags name and those kinds name', () => {
    const kinds = allKinds(builtInPlugins);
    const registries = checkedRegistries(
      input(
        ['data/minecraft/recipe/a.json', 'data/minecraft/tags/game_event/a.json'],
        ['recipe', 'tag/game_event', 'game_event', 'activity', 'block'],
      ),
      kinds,
    );
    expect(registries).toEqual(['block', 'game_event', 'recipe', 'tag/game_event']);
  });
});

describe('checkCoverage on made-up targets', () => {
  it('fails on a folder with no kind and no reason', async () => {
    const result = await checkCoverage(
      [input(['data/minecraft/made_up_thing/a.json'])],
      builtInPlugins,
      [],
    );
    expect(result.unexplained).toEqual([`data/made_up_thing on ${facts.id}`]);
  });

  it('accepts the same folder with a reason and shows it in the table', async () => {
    const result = await checkCoverage(
      [input(['data/minecraft/made_up_thing/a.json'])],
      builtInPlugins,
      [reason('data/made_up_thing')],
    );
    expect(result.unexplained).toEqual([]);
    expect(result.stale).toEqual([]);
    expect(formatTable(result)).toContain('| `data/made_up_thing` | ');
  });

  it('fails on a reason for an entry that is gone', async () => {
    const result = await checkCoverage([input([])], builtInPlugins, [reason('data/gone_folder')]);
    expect(result.stale).toEqual(['data/gone_folder']);
  });

  it('fails on a reason for an entry a kind now matches', async () => {
    const result = await checkCoverage([input(['data/minecraft/recipe/a.json'])], builtInPlugins, [
      reason('data/recipe'),
    ]);
    expect(result.unexplained).toEqual([]);
    expect(result.stale).toEqual(['data/recipe']);
  });

  it('fails on a cut without an ADR', async () => {
    const result = await checkCoverage([input(['data/minecraft/x/a.json'])], builtInPlugins, [
      reason('data/x', { reason: 'cut' }),
    ]);
    expect(result.invalid).toEqual(['data/x: a cut names its ADR (four digits)']);
  });

  it('accepts a cut with its ADR', async () => {
    const result = await checkCoverage([input(['data/minecraft/x/a.json'])], builtInPlugins, [
      reason('data/x', { reason: 'cut', adr: '0064' }),
    ]);
    expect(result.invalid).toEqual([]);
  });

  it('fails on a covered-by naming a kind no plugin contributes, or naming nothing', async () => {
    const result = await checkCoverage(
      [input(['data/minecraft/x/a.json', 'data/minecraft/y/a.json'])],
      builtInPlugins,
      [
        reason('data/x', { reason: 'covered-by', on: 'msm:no_such_kind' }),
        reason('data/y', { reason: 'waits' }),
      ],
    );
    expect(result.invalid).toEqual([
      'data/x: covered by msm:no_such_kind, which no built-in plugin contributes',
      'data/y: a waits says on what',
    ]);
  });

  it('fails on a reason listed twice', async () => {
    const result = await checkCoverage([input(['data/minecraft/x/a.json'])], builtInPlugins, [
      reason('data/x'),
      reason('data/x'),
    ]);
    expect(result.invalid).toEqual(['data/x: listed twice']);
  });
});

describe('a target that reads some data paths under other names (folders.dataRenamed, B1378)', () => {
  const renaming = builtInTargets.filter((bundle) => bundle.target.folders.dataRenamed);
  const plain = builtInTargets.filter((bundle) => !bundle.target.folders.dataRenamed);
  const renamed = {
    ...facts,
    folders: {
      ...facts.folders,
      dataRenamed: {
        'worldgen/feature': 'worldgen/configured_feature',
        'tags/worldgen/feature': 'tags/worldgen/configured_feature',
      },
    },
  };

  it('renames a path by its longest whole-segment key and leaves others as they are', () => {
    expect(renamedPath('worldgen/feature/a.json', renamed)).toBe(
      'worldgen/configured_feature/a.json',
    );
    expect(renamedPath('tags/worldgen/feature/a.json', renamed)).toBe(
      'tags/worldgen/configured_feature/a.json',
    );
    expect(renamedPath('worldgen/feature_thing/a.json', renamed)).toBe(
      'worldgen/feature_thing/a.json',
    );
    expect(renamedPath('worldgen/biome/a.json', renamed)).toBe('worldgen/biome/a.json');
    const { dataRenamed: _renamed, ...plainFolders } = facts.folders;
    const unrenamed = { ...facts, folders: plainFolders };
    expect(renamedPath('worldgen/feature/a.json', unrenamed)).toBe('worldgen/feature/a.json');
  });

  it('matches the renamed folder and registry to the kind that writes them', async () => {
    const kind = allKinds(builtInPlugins).find((k) => k.id === 'minecraft:worldgen/feature');
    expect(kind && kindRegistryOn(kind, renamed)).toBe('worldgen/configured_feature');
    const result = await checkCoverage(
      [
        {
          facts: renamed,
          paths: ['data/minecraft/worldgen/configured_feature/a.json'],
          registries: ['worldgen/configured_feature', 'worldgen/feature'],
        },
      ],
      builtInPlugins,
      [],
    );
    expect(result.unexplained).toEqual([]);
    const kindsOf = (entry: string) => result.rows.find((row) => row.entry === entry)?.kinds;
    expect(kindsOf('data/worldgen/configured_feature')).toEqual(['minecraft:worldgen/feature']);
    expect(kindsOf('registry/worldgen/configured_feature')).toEqual(['minecraft:worldgen/feature']);
    expect(kindsOf('registry/worldgen/feature')).toBeUndefined();
  });

  it.each(renaming.map((bundle) => [bundle.target.id, bundle] as const))(
    'matches every renamed folder of %s to a kind',
    async (_id, bundle) => {
      const result = await checkCoverage([await loadTargetInput(bundle)], builtInPlugins, []);
      const folders = new Set(vanillaFolders(await loadTargetInput(bundle)));
      for (const to of Object.values(bundle.target.folders.dataRenamed ?? {})) {
        const entry = `data/${to}`;
        if (!folders.has(entry)) continue;
        expect(result.rows.find((row) => row.entry === entry)?.kinds.length).toBeGreaterThan(0);
      }
    },
    120_000,
  );

  it('changes nothing on a target that renames nothing', () => {
    for (const bundle of plain) {
      expect(renamedPath('worldgen/feature/a.json', bundle.target)).toBe('worldgen/feature/a.json');
    }
  });
});
