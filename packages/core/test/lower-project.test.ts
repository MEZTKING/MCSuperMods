import type { ElementKind, Json, OutputFile, Problem, Target } from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import {
  createElement,
  createEmptyProject,
  ElementKindRegistry,
  inTargetFormats,
  type LoweringTarget,
  lowerProject,
  lowerProjectAsync,
  type Project,
  type ResourceLocation,
  renamedDataPath,
} from '../src/index';
import { fixedNow } from './helpers/kinds';

const target: Target = {
  id: 'mc-test',
  mcVersion: 'test',
  channel: 'release',
  java: 25,
  packFormats: { resource: { major: 1, minor: 0 }, data: { major: 1, minor: 0 } },
  mcdocRef: '0'.repeat(40),
  mcmetaRef: 'test',
  folders: {
    resource: {
      model: 'models',
      block_definition: 'blockstates',
      item_definition: 'items',
      lang: 'lang',
      sounds_file: 'sounds.json',
      textures: 'textures',
      atlases: 'atlases',
      font: 'font',
    },
    data: {
      recipe: 'recipe',
      loot_table: 'loot_table',
      advancement: 'advancement',
      predicate: 'predicate',
      item_modifier: 'item_modifier',
      function: 'function',
      tags: 'tags',
      enchantment: 'enchantment',
      damage_type: 'damage_type',
      dimension_type: 'dimension_type',
      chat_type: 'chat_type',
      jukebox_song: 'jukebox_song',
      banner_pattern: 'banner_pattern',
      painting_variant: 'painting_variant',
      trim_material: 'trim_material',
      trim_pattern: 'trim_pattern',
      dialog: 'dialog',
      structure: 'structure',
      dimension: 'dimension',
      worldgen: 'worldgen',
      villager_trade: 'villager_trade',
      trade_set: 'trade_set',
      wolf_variant: 'wolf_variant',
      cat_variant: 'cat_variant',
      pig_variant: 'pig_variant',
      cow_variant: 'cow_variant',
      chicken_variant: 'chicken_variant',
      frog_variant: 'frog_variant',
      zombie_nautilus_variant: 'zombie_nautilus_variant',
      wolf_sound_variant: 'wolf_sound_variant',
      cat_sound_variant: 'cat_sound_variant',
      pig_sound_variant: 'pig_sound_variant',
      cow_sound_variant: 'cow_sound_variant',
      chicken_sound_variant: 'chicken_sound_variant',
      instrument: 'instrument',
      enchantment_provider: 'enchantment_provider',
      trial_spawner: 'trial_spawner',
      timeline: 'timeline',
      world_clock: 'world_clock',
      decorated_pot_pattern: 'decorated_pot_pattern',
      block_transformer: 'block_transformer',
      test_environment: 'test_environment',
      test_instance: 'test_instance',
      sulfur_cube_archetype: 'sulfur_cube_archetype',
      context_int_provider: 'context_int_provider',
      context_float_provider: 'context_float_provider',
    },
  },
  dataVersion: 1,
  worldgen: { featureSteps: ['raw_generation'] },
};

const modelKind: ElementKind = {
  id: 'test:model',
  schema: '::test::Model',
  folder: 'model',
  lower: (element, t) => {
    const [namespace, path] = element.id.split(':') as [string, string];
    return [
      {
        path: `assets/${namespace}/${t.folders.resource.model}/${path}.json`,
        contents: element.data,
        layer: 'resourcepack',
        schema: 'resource:model',
      },
    ];
  },
};

const fixedPathKind: ElementKind = {
  id: 'test:fixed',
  schema: '::test::Fixed',
  folder: 'fixed',
  lower: (element) => [
    { path: 'pack.mcmeta', contents: { from: element.id }, layer: 'resourcepack' },
    { path: 'data/x.json', contents: {}, layer: 'datapack' },
  ],
};

const throwingKind: ElementKind = {
  id: 'test:throws',
  schema: '::test::Throws',
  folder: 'throws',
  lower: () => {
    throw new Error('boom');
  },
};

function registry(): ElementKindRegistry {
  const result = new ElementKindRegistry();
  for (const kind of [modelKind, fixedPathKind, throwingKind]) result.register(kind);
  return result;
}

function project(elements: { id: ResourceLocation; kind: string }[]): Project {
  const result = createEmptyProject('P');
  const names = [...new Set(elements.map((element) => element.id.split(':')[0] as string))];
  // Deliberately unsorted, to check that lowering orders namespaces and elements itself.
  for (const name of names.reverse()) {
    result.namespaces.push({
      name,
      assets: [],
      elements: elements
        .filter((element) => element.id.startsWith(`${name}:`))
        .reverse()
        .map((element) =>
          createElement({
            id: element.id,
            kind: element.kind,
            data: { v: element.id },
            now: fixedNow,
          }),
        ),
    });
  }
  return result;
}

describe('lowerProject', () => {
  it('lowers every element and sorts files by layer then path, keeping schema', () => {
    const result = lowerProject(
      project([
        { id: 'b:z', kind: 'test:model' },
        { id: 'a:y', kind: 'test:model' },
        { id: 'a:pack', kind: 'test:fixed' },
      ]),
      registry(),
      target,
    );
    expect(result.problems).toEqual([]);
    expect(result.files.map((file) => [file.layer, file.path])).toEqual([
      ['datapack', 'data/x.json'],
      ['resourcepack', 'assets/a/models/y.json'],
      ['resourcepack', 'assets/b/models/z.json'],
      ['resourcepack', 'pack.mcmeta'],
    ]);
    expect(result.files[1]).toEqual({
      path: 'assets/a/models/y.json',
      contents: { v: 'a:y' },
      layer: 'resourcepack',
      schema: 'resource:model',
    });
    expect(result.files[3]?.schema).toBeUndefined();
  });

  it('reports unknown kinds', () => {
    const result = lowerProject(project([{ id: 'a:q', kind: 'other:kind' }]), registry(), target);
    expect(result.files).toEqual([]);
    expect(result.problems).toMatchObject([
      { severity: 'error', code: 'lowering.unknown-kind', elementId: 'a:q' },
    ]);
  });

  it('reports a throwing lower function with its message', () => {
    const result = lowerProject(
      project([
        { id: 'a:bad', kind: 'test:throws' },
        { id: 'a:ok', kind: 'test:model' },
      ]),
      registry(),
      target,
    );
    expect(result.files.map((file) => file.path)).toEqual(['assets/a/models/ok.json']);
    expect(result.problems).toHaveLength(1);
    expect(result.problems[0]).toMatchObject({
      severity: 'error',
      code: 'lowering.failed',
      elementId: 'a:bad',
    });
    expect(result.problems[0]?.message).toContain('boom');
  });

  it('reports same-path conflicts naming both elements and keeps the first', () => {
    const result = lowerProject(
      project([
        { id: 'b:second', kind: 'test:fixed' },
        { id: 'a:first', kind: 'test:fixed' },
      ]),
      registry(),
      target,
    );
    const pack = result.files.find((file) => file.path === 'pack.mcmeta');
    expect(pack?.contents).toEqual({ from: 'a:first' });
    expect(
      result.problems.map((problem) => [problem.code, problem.elementId, problem.file]),
    ).toEqual([
      ['lowering.conflict', 'b:second', 'pack.mcmeta'],
      ['lowering.conflict', 'b:second', 'data/x.json'],
    ]);
    for (const problem of result.problems) {
      expect(problem.message).toContain('a:first');
      expect(problem.message).toContain('b:second');
    }
  });

  it('does not treat the same path in different layers as a conflict', () => {
    const kind: ElementKind = {
      id: 'test:both',
      schema: '::test::Both',
      folder: 'both',
      lower: () => [
        { path: 'same.json', contents: 1, layer: 'resourcepack' },
        { path: 'same.json', contents: 2, layer: 'datapack' },
      ],
    };
    const kinds = new ElementKindRegistry();
    kinds.register(kind);
    const result = lowerProject(project([{ id: 'a:x', kind: 'test:both' }]), kinds, target);
    expect(result.problems).toEqual([]);
    expect(result.files.map((file) => file.layer)).toEqual(['datapack', 'resourcepack']);
  });
});

/** A kind lowering to a feature, its tag and a model: three layers and a renamed folder. */
const featureKind: ElementKind = {
  id: 'test:feature',
  schema: '::test::Feature',
  folder: 'feature',
  lower: (element) => {
    const [namespace, path] = element.id.split(':') as [string, string];
    return [
      {
        path: `data/${namespace}/worldgen/feature/${path}.json`,
        contents: element.data,
        layer: 'datapack',
      },
      {
        path: `data/${namespace}/tags/worldgen/feature/${path}.json`,
        contents: { values: [element.id] },
        layer: 'datapack',
      },
      {
        path: `assets/${namespace}/models/${path}.json`,
        contents: element.data,
        layer: 'resourcepack',
      },
    ];
  },
};

/**
 * A made-up older target (ADR 0158 A4, A5): its features in `worldgen/configured_feature`, and a
 * conversion that wraps every JSON file, drops nothing on models, and refuses a feature named
 * `refused`.
 */
const olderTarget: LoweringTarget = {
  ...target,
  id: 'mc-older',
  folders: {
    ...target.folders,
    dataRenamed: {
      'worldgen/feature': 'worldgen/configured_feature',
      'tags/worldgen/feature': 'tags/worldgen/configured_feature',
    },
  },
  convertLowered: (files) => {
    const out: OutputFile[] = [];
    const problems: Problem[] = [];
    for (const file of files) {
      if (file.path === 'data/a/worldgen/configured_feature/refused.json') {
        problems.push({ severity: 'error', code: 'test.refused', file: file.path, message: 'No.' });
      } else if (file.layer === 'resourcepack') {
        out.push(file);
        problems.push({
          severity: 'warning',
          code: 'test.dropped',
          file: file.path,
          message: 'Less.',
        });
      } else out.push({ ...file, contents: { older: file.contents as Json } });
    }
    return { files: out, problems };
  },
};

function featureRegistry(): ElementKindRegistry {
  const result = new ElementKindRegistry();
  result.register(featureKind);
  return result;
}

describe('lowering on an older target (ADR 0158 A4, A5)', () => {
  const elements = [
    { id: 'a:ore' as ResourceLocation, kind: 'test:feature' },
    { id: 'a:refused' as ResourceLocation, kind: 'test:feature' },
  ];

  it('renames the data paths, then converts, with the problems in the element', async () => {
    for (const result of [
      lowerProject(project(elements), featureRegistry(), olderTarget),
      await lowerProjectAsync(project(elements), featureRegistry(), olderTarget),
    ]) {
      expect(result.files.map((file) => file.path)).toEqual([
        'data/a/tags/worldgen/configured_feature/ore.json',
        'data/a/tags/worldgen/configured_feature/refused.json',
        'data/a/worldgen/configured_feature/ore.json',
        'assets/a/models/ore.json',
        'assets/a/models/refused.json',
      ]);
      const ore = result.files.find(
        (file) => file.path === 'data/a/worldgen/configured_feature/ore.json',
      );
      expect(ore?.contents).toEqual({ older: { v: 'a:ore' } });
      expect(
        result.problems.map((problem) => [problem.code, problem.elementId, problem.elementKind]),
      ).toEqual([
        ['test.dropped', 'a:ore', 'test:feature'],
        ['test.refused', 'a:refused', 'test:feature'],
        ['test.dropped', 'a:refused', 'test:feature'],
      ]);
    }
  });

  it('changes nothing on a target with neither hook', () => {
    const files = lowerProject(project(elements), featureRegistry(), target).files;
    expect(files.map((file) => file.path)).toContain('data/a/worldgen/feature/ore.json');
    expect(
      files.find((file) => file.path === 'data/a/worldgen/feature/ore.json')?.contents,
    ).toEqual({ v: 'a:ore' });
    expect(inTargetFormats(files, target)).toEqual({ files, problems: [] });
  });

  it('renames whole folders under data/<ns>/ only, the longest first', () => {
    const renamed = { 'worldgen/feature': 'worldgen/configured_feature', worldgen: 'old' };
    expect(renamedDataPath('data/a/worldgen/feature/x/y.json', renamed)).toBe(
      'data/a/worldgen/configured_feature/x/y.json',
    );
    expect(renamedDataPath('data/a/worldgen/features/y.json', renamed)).toBe(
      'data/a/old/features/y.json',
    );
    expect(renamedDataPath('data/a/worldgenx/y.json', renamed)).toBe('data/a/worldgenx/y.json');
    expect(renamedDataPath('assets/a/worldgen/feature/y.json', renamed)).toBe(
      'assets/a/worldgen/feature/y.json',
    );
  });
});
