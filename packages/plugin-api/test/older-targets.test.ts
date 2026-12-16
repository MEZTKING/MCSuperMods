import { describe, expect, expectTypeOf, it } from 'vitest';
import {
  API_VERSION,
  type LoweredConversion,
  type MigrationReport,
  type OutputFile,
  type Project,
  type Target,
  type TargetChangeSet,
  type TargetChangeSetFile,
  type TargetFacts,
  type VersionedDataFolderKey,
} from '../src/index';
import { testTarget } from './target-fixture';

/** Plugin API 1.54.0: older Minecraft versions (ADR 0158 D3, D6 and A4 to A8). */
describe('1.54.0 additions (ADR 0158)', () => {
  it('is 1.54.0', () => {
    expect(API_VERSION).toBe('1.54.0');
  });

  it('marks an older target with an optional support fact beside its channel', () => {
    expectTypeOf<TargetFacts['support']>().toEqualTypeOf<'older' | undefined>();
    const older: TargetFacts = { ...testTarget, support: 'older' };
    expect(older.channel).toBe('release');
    expect(older.support).toBe('older');
    // A target that says nothing is a current one, as before 1.54.0.
    expect(testTarget.support).toBeUndefined();
  });

  it('keys the fifteen folders an older version lacks beside dispense behaviours', () => {
    expectTypeOf<VersionedDataFolderKey>().toEqualTypeOf<
      | 'dispense_behavior'
      | 'villager_trade'
      | 'trade_set'
      | 'cat_sound_variant'
      | 'pig_sound_variant'
      | 'cow_sound_variant'
      | 'chicken_sound_variant'
      | 'world_clock'
      | 'decorated_pot_pattern'
      | 'block_transformer'
      | 'sulfur_cube_archetype'
      | 'context_int_provider'
      | 'context_float_provider'
      | 'worldgen/block_state_provider'
      | 'worldgen/material_condition'
      | 'worldgen/material_rule'
    >();
    // The twelve top-level folders stay in DataFolderKey, so `folders.data` still names them.
    expectTypeOf<'villager_trade'>().toExtend<keyof TargetFacts['folders']['data']>();
    expectTypeOf<'context_float_provider'>().toExtend<keyof TargetFacts['folders']['data']>();
    const current: TargetFacts['folders'] = {
      ...testTarget.folders,
      dataSince: {
        villager_trade: 'villager_trade',
        'worldgen/material_rule': 'material_rule',
      },
    };
    // A worldgen key's value is the one folder name below the world generation folder.
    for (const value of Object.values(current.dataSince ?? {})) {
      expect(value).not.toContain('/');
    }
  });

  it('names the data paths an older version reads under another name', () => {
    expectTypeOf<TargetFacts['folders']['dataRenamed']>().toEqualTypeOf<
      Readonly<Record<string, string>> | undefined
    >();
    const folders: TargetFacts['folders'] = {
      ...testTarget.folders,
      dataRenamed: { 'worldgen/thing': 'worldgen/configured_thing' },
    };
    expect(folders.dataRenamed?.['worldgen/thing']).toBe('worldgen/configured_thing');
    expect(testTarget.folders.dataRenamed).toBeUndefined();
  });

  it('converts lowered files on an older target, outside the plugin-facing facts', () => {
    expectTypeOf<Target['convertLowered']>().toEqualTypeOf<
      ((files: readonly OutputFile[]) => LoweredConversion) | undefined
    >();
    expectTypeOf<TargetFacts>().not.toHaveProperty('convertLowered');
    const file: OutputFile = {
      path: 'data/example/thing/one.json',
      layer: 'datapack',
      contents: { newer: true, kept: 1 },
    };
    const older: Target = {
      ...testTarget,
      support: 'older',
      convertLowered: (files) => ({
        files: files.map((one) => ({ ...one, contents: { kept: 1 } })),
        problems: [
          {
            code: 'example.dropped',
            severity: 'warning',
            message: 'Dropped "newer": this older version does not have it.',
          },
        ],
      }),
    };
    const result = older.convertLowered?.([file]);
    expect(result?.files.map((one) => one.contents)).toEqual([{ kept: 1 }]);
    expect(result?.problems).toHaveLength(1);
    // The files it is given are left as they were.
    expect(file.contents).toEqual({ newer: true, kept: 1 });
  });

  it('loads a change set kept as vendored data by file name on first use', async () => {
    expectTypeOf<TargetChangeSetFile>().toEqualTypeOf<'generated' | 'curated' | 'vanillaFiles'>();
    expectTypeOf<Target['loadChanges']>().toEqualTypeOf<
      | ((readJson: (file: TargetChangeSetFile) => Promise<unknown>) => Promise<TargetChangeSet>)
      | undefined
    >();
    expectTypeOf<TargetFacts>().not.toHaveProperty('loadChanges');
    const generated: TargetChangeSet = {
      from: 'mc-older',
      to: 'mc-test',
      refs: { from: { mcdoc: 'a', mcmeta: 'older' }, to: { mcdoc: 'b', mcmeta: 'test' } },
      changes: [],
      additions: {},
    };
    const read: TargetChangeSetFile[] = [];
    const target: Target = {
      ...testTarget,
      previous: 'mc-older',
      loadChanges: async (readJson) => {
        const set = (await readJson('generated')) as TargetChangeSet;
        return { ...set, additions: { 'ids:block': 1 } };
      },
    };
    const set = await target.loadChanges?.(async (name) => {
      read.push(name);
      return generated;
    });
    expect(read).toEqual(['generated']);
    expect(set?.additions).toEqual({ 'ids:block': 1 });
    expect(target.changes).toBeUndefined();
  });

  it('moves a project up from an older target before the newer target moves it', () => {
    expectTypeOf<Target['migrateTo']>().toEqualTypeOf<
      ((next: Target, project: Project) => MigrationReport) | undefined
    >();
    expectTypeOf<TargetFacts>().not.toHaveProperty('migrateTo');
    const next: Target = { ...testTarget, id: 'mc-newer', mcVersion: 'newer' };
    const older: Target = {
      ...testTarget,
      id: 'mc-older',
      mcVersion: 'older',
      support: 'older',
      migrateTo: (to) => ({
        changes: [],
        problems: [
          { code: 'example.up', severity: 'info', message: `Moved up to ${to.mcVersion}.` },
        ],
      }),
      migrateFrom: () => ({ changes: [], problems: [] }),
    };
    const project = {} as Project;
    expect(older.migrateTo?.(next, project).problems[0]?.message).toBe('Moved up to newer.');
    // The move down runs the older target's own migrateFrom with the newer target.
    expect(older.migrateFrom?.(next, project)).toEqual({ changes: [], problems: [] });
  });
});
