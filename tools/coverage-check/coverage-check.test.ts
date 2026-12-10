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
  loadTargetInput,
  type Reason,
  reasonCounts,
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
