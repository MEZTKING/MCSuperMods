import { readdir, readFile } from 'node:fs/promises';
import type {
  ElementKind,
  ElementTemplate,
  Json,
  ResourceLocation,
  TargetFacts,
  TemplateContext,
} from '@msm/plugin-api';
import { builtInTargets, type TargetBundle } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import plugin, { lowerJsonData, worldgenKinds, worldgenTemplates } from '../src/index';
import { lowerOn } from './on-target';
import { vanillaFeatureOrder, vanillaOrderProblems } from './reference-pack';
import { blockingProblems, indexesFor, NOISE_SETTINGS_SCHEMA, schemaHasField } from './support';

/** The first target's facts without its hooks: a template context is plain data. */
const {
  javaProject: _javaProject,
  loadJavaProject: _loadJavaProject,
  migrateFrom: _migrateFrom,
  ...FIRST_TARGET
} = (builtInTargets[0] as TargetBundle).target;

/** The template ids, in picker order (ADR 0022 D9). */
const IDS = [
  'biome_temperate_forest',
  'biome_desert',
  'feature_ore_vein',
  'feature_tree',
  'feature_sapling_tree',
  'feature_flower_patch',
  'feature_single_block',
  'placed_feature_ore',
  'placed_feature_tree',
  'placed_feature_patch',
  'dimension_multi_noise',
  'dimension_single_biome',
  'world_preset',
  'dimension_type_moon',
  'dimension_type_nether_like',
  'noise_settings',
  'density_function',
  'noise',
  'carver',
  'flat_level_generator_preset',
  'multi_noise_biome_source_parameter_list',
  'block_state_provider',
  'material_condition',
  'material_rule',
  'noise_settings_islands',
  'noise_settings_mountains',
  'noise_settings_caves',
  'noise_settings_empty',
];

const CATEGORIES = new Set(['Biomes', 'Features', 'Dimensions', 'Worldgen (advanced)']);

/**
 * The dimension type kind is the data pack plugin's generic kind (`resource:dimension_type`,
 * lowered to `data/<ns>/dimension_type/<path>.json`); the worldgen plugin contributes its
 * templates only (ADR 0100).
 */
const DIMENSION_TYPE = 'minecraft:dimension_type';
const dimensionTypeKind: ElementKind = {
  id: DIMENSION_TYPE,
  schema: 'resource:dimension_type',
  folder: 'dimension_type',
  defaultData: {},
  lower: (element, target) =>
    lowerJsonData(element, target, 'dimension_type', 'resource:dimension_type'),
};

const kindOf = (template: ElementTemplate): ElementKind => {
  if (template.kind === DIMENSION_TYPE) return dimensionTypeKind;
  const kind = worldgenKinds.find((entry) => entry.id === template.kind);
  if (kind === undefined) throw new Error(`no kind ${template.kind}`);
  return kind;
};

/** The id the host gives a new element: default namespace and name, then the prefix. */
function elementId(template: ElementTemplate): ResourceLocation {
  const namespace = template.defaultNamespace ?? 'demo';
  const name = template.defaultName ?? 'sample';
  const prefix = template.prefix ?? '';
  return `${namespace}:${name.startsWith(prefix) ? name : `${prefix}${name}`}`;
}

/**
 * The context the host builds (`app/src/renderer/src/studios/templates.ts`); `kindDefault` is
 * the kind's `defaultDataFor(target)` when it has one (ADR 0036 D8; built-ins return it
 * synchronously).
 */
function contextFor(
  template: ElementTemplate,
  target: TargetFacts = FIRST_TARGET,
): TemplateContext {
  const id = elementId(template);
  const colon = id.indexOf(':');
  const kind = kindOf(template);
  const kindDefault = kind.defaultDataFor
    ? (kind.defaultDataFor(target) as Json)
    : kind.defaultData;
  return {
    id,
    namespace: id.slice(0, colon),
    path: id.slice(colon + 1),
    projectNamespace: 'demo',
    namespaces: ['demo'],
    kindDefault: kindDefault === undefined ? undefined : structuredClone(kindDefault),
    target,
  };
}

const firstBundle = builtInTargets[0] as TargetBundle;

describe('worldgen templates', () => {
  it('has the ids in picker order, unique, and contributed by the plugin', () => {
    expect(worldgenTemplates.map((template) => template.id)).toEqual(IDS);
    expect(new Set(IDS).size).toBe(IDS.length);
    expect(plugin.contributes.elementTemplates?.map((template) => template.id)).toEqual(IDS);
  });

  it('creates only kinds this plugin registers (and dimension types), and covers every kind', () => {
    const kinds = new Set(worldgenKinds.map((kind) => kind.id));
    for (const template of worldgenTemplates)
      expect(kinds.has(template.kind) || template.kind === DIMENSION_TYPE, template.id).toBe(true);
    expect(new Set(worldgenTemplates.map((template) => template.kind))).toEqual(
      new Set([...kinds, DIMENSION_TYPE]),
    );
  });

  it('leaves out environment attributes the target does not list (ADR 0100 D5)', async () => {
    for (const bundle of builtInTargets) {
      const known = new Set(bundle.target.worldgen.environmentAttributes ?? []);
      expect(known.size, bundle.target.id).toBeGreaterThan(0);
      for (const template of worldgenTemplates.filter((entry) => entry.kind === DIMENSION_TYPE)) {
        const data = (await template.data(contextFor(template, bundle.target))) as {
          attributes: Record<string, Json>;
        };
        expect(Object.keys(data.attributes).length, template.id).toBeGreaterThan(0);
        for (const id of Object.keys(data.attributes)) expect(known.has(id), id).toBe(true);
      }
    }
    const template = worldgenTemplates.find((entry) => entry.id === 'dimension_type_moon');
    if (template === undefined) throw new Error('no dimension_type_moon');
    const only = {
      ...FIRST_TARGET,
      worldgen: { ...FIRST_TARGET.worldgen, environmentAttributes: ['minecraft:visual/sky_color'] },
    };
    const data = (await template.data(contextFor(template, only))) as { attributes: Json };
    expect(data.attributes).toEqual({ 'minecraft:visual/sky_color': '#000000' });
  });

  it('has a title, description and one of the four categories for every template', () => {
    for (const template of worldgenTemplates) {
      expect(template.title, template.id).not.toBe('');
      expect(template.description, template.id).not.toBe('');
      expect(CATEGORIES.has(template.category), template.id).toBe(true);
    }
  });

  it('returns fresh data on every call and never mutates the context', async () => {
    for (const template of worldgenTemplates) {
      const context = contextFor(template);
      const before = structuredClone(context);
      const first = await template.data(context);
      const second = await template.data(context);
      expect(second, template.id).toEqual(first);
      if (typeof first === 'object' && first !== null) expect(second).not.toBe(first);
      expect(context, template.id).toEqual(before);
    }
  });

  it('uses only vanilla ids or the new element id', () => {
    for (const template of worldgenTemplates) {
      const context = { ...contextFor(template), id: 'zz:own' as const, projectNamespace: 'zz' };
      const text = JSON.stringify(template.data(context))
        .replaceAll('"zz:own"', '')
        // "Tree for a sapling" names the project's own log and leaves (ADR 0068 D5).
        .replaceAll(/"zz:[a-z0-9_]+_(log|leaves)"/g, '');
      expect(text, template.id).not.toMatch(/"(?!minecraft:)[a-z0-9_.-]+:[a-z0-9_./-]+"/);
    }
  });

  it('derives references from the new element id where it says so', () => {
    const context = {
      ...contextFor(worldgenTemplates[0] as ElementTemplate),
      id: 'zz:ruby' as const,
    };
    for (const id of ['placed_feature_ore', 'placed_feature_tree', 'placed_feature_patch']) {
      const template = worldgenTemplates.find((entry) => entry.id === id) as ElementTemplate;
      expect((template.data(context) as { feature: string }).feature, id).toBe('zz:ruby');
    }
    const single = worldgenTemplates.find((entry) => entry.id === 'dimension_single_biome');
    expect(JSON.stringify(single?.data(context))).toContain('"biome":"zz:ruby"');
  });

  it('grows the sapling tree from project blocks named after the tree', () => {
    const template = worldgenTemplates.find((entry) => entry.id === 'feature_sapling_tree');
    if (template === undefined) throw new Error('no feature_sapling_tree');
    const context = {
      ...contextFor(template),
      id: 'other:maple_tree' as const,
      path: 'maple_tree',
      projectNamespace: 'zz',
    };
    const data = template.data(context) as Record<string, Json>;
    expect(data.type).toBe('minecraft:tree');
    expect(data.trunk_provider).toEqual({ id: 'zz:maple_log' });
    expect(data.foliage_provider).toEqual({
      id: 'zz:maple_leaves',
      properties: { distance: '7', persistent: 'false' },
    });
    expect(data.below_trunk_provider).toBe('minecraft:soil_beneath_tree');
    const bare = { ...context, id: 'zz:tree' as const, path: 'tree' };
    expect((template.data(bare) as Record<string, Json>).trunk_provider).toEqual({
      id: 'zz:tree_log',
    });
  });

  it('places biome features at the steps the target names', () => {
    const steps = firstBundle.target.worldgen.featureSteps;
    const at = (name: string): number => steps.indexOf(name);
    for (const id of ['biome_temperate_forest', 'biome_desert']) {
      const template = worldgenTemplates.find((entry) => entry.id === id) as ElementTemplate;
      const { features } = template.data(contextFor(template)) as { features: string[][] };
      expect(features.length, id).toBeLessThanOrEqual(steps.length);
      const stepOf = (feature: string): string =>
        steps[features.findIndex((list) => list.includes(feature))] ?? 'none';
      expect(stepOf('minecraft:ore_iron_upper'), id).toBe(steps[at('underground_ores')]);
      expect(stepOf('minecraft:lake_lava_surface'), id).toBe(steps[at('lakes')]);
      expect(stepOf('minecraft:monster_room'), id).toBe(steps[at('underground_structures')]);
      expect(stepOf('minecraft:spring_water'), id).toBe(steps[at('fluid_springs')]);
      expect(stepOf('minecraft:flower_default'), id).toBe(steps[at('vegetal_decoration')]);
      expect(stepOf('minecraft:freeze_top_layer'), id).toBe(steps[at('top_layer_modification')]);
    }
  });

  it('lists vanilla features in the vanilla order of the reference pack', () => {
    const order = vanillaFeatureOrder();
    expect(order.size).toBe(171);
    // The checker itself: sugar cane before pumpkins is the forest template's old order.
    expect(
      vanillaOrderProblems(
        [[], [], [], [], [], [], [], [], [], ['patch_sugar_cane', 'minecraft:patch_pumpkin']],
        order,
      ),
    ).toEqual([
      'minecraft:patch_pumpkin comes after minecraft:patch_sugar_cane in step 9; vanilla runs it first',
    ]);
    const biomes = worldgenTemplates.filter((entry) => entry.kind === 'minecraft:worldgen/biome');
    expect(biomes.length).toBeGreaterThan(0);
    for (const template of biomes) {
      const { features } = template.data(contextFor(template)) as { features: Json };
      expect(vanillaOrderProblems(features, order), template.id).toEqual([]);
    }
  });

  it('shapes the ore vein like vanilla iron ore, on the replaceable tags', () => {
    const template = worldgenTemplates.find((entry) => entry.id === 'feature_ore_vein');
    if (template === undefined) throw new Error('no feature_ore_vein');
    expect(template.data(contextFor(template))).toEqual({
      type: 'minecraft:ore',
      size: 9,
      discard_chance_on_air_exposure: 0,
      targets: [
        {
          target: {
            predicate_type: 'minecraft:tag_match',
            tag: 'minecraft:stone_ore_replaceables',
          },
          state: 'minecraft:iron_ore',
        },
        {
          target: {
            predicate_type: 'minecraft:tag_match',
            tag: 'minecraft:deepslate_ore_replaceables',
          },
          state: 'minecraft:deepslate_iron_ore',
        },
      ],
    });
  });

  it('turns the soil under the oak-like tree to dirt with the vanilla rule-based provider', () => {
    const template = worldgenTemplates.find((entry) => entry.id === 'feature_tree');
    if (template === undefined) throw new Error('no feature_tree');
    const data = template.data(contextFor(template)) as Record<string, Json>;
    expect(data.below_trunk_provider).toBe('minecraft:soil_beneath_tree');
  });

  it('places trees as vanilla does: OCEAN_FLOOR, dry land, where the sapling survives', () => {
    const template = worldgenTemplates.find((entry) => entry.id === 'placed_feature_tree');
    if (template === undefined) throw new Error('no placed_feature_tree');
    const { placement } = template.data(contextFor(template)) as {
      placement: { type: string }[];
    };
    expect(placement.map((modifier) => modifier.type)).toEqual([
      'minecraft:count',
      'minecraft:in_square',
      'minecraft:surface_water_depth_filter',
      'minecraft:heightmap',
      'minecraft:block_predicate_filter',
      'minecraft:biome',
    ]);
    expect(placement[3]).toEqual({ type: 'minecraft:heightmap', heightmap: 'OCEAN_FLOOR' });
  });

  it('filters a patch by biome once at its centre, before the 32 tries spread out', () => {
    const template = worldgenTemplates.find((entry) => entry.id === 'placed_feature_patch');
    if (template === undefined) throw new Error('no placed_feature_patch');
    const { placement } = template.data(contextFor(template)) as {
      placement: Record<string, Json>[];
    };
    expect(placement.map((modifier) => modifier.type)).toEqual([
      'minecraft:rarity_filter',
      'minecraft:in_square',
      'minecraft:heightmap',
      'minecraft:biome',
      'minecraft:count',
      'minecraft:offset',
      'minecraft:block_predicate_filter',
    ]);
    // Flowers stand on crowns too (the reference pack's §3): MOTION_BLOCKING.
    expect(placement[2]?.heightmap).toBe('MOTION_BLOCKING');
    expect(placement[5]?.x).toEqual({ type: 'minecraft:trapezoid', min: -7, max: 7, plateau: 0 });
  });

  it('keeps src free of @msm/targets and @msm/core imports and of version literals', async () => {
    const root = new URL('../src/', import.meta.url);
    const files = (await readdir(root, { recursive: true })).filter((file) => file.endsWith('.ts'));
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const text = await readFile(new URL(file, root), 'utf8');
      expect(text, file).not.toMatch(/from '@msm\/(targets|target-|core)/);
      expect(text, file).not.toMatch(/\b26\.\d/);
      expect(text, file).not.toMatch(/configured_(feature|carver)/);
    }
  });
});

describe.each(builtInTargets.map((bundle) => [bundle.target.id, bundle] as const))(
  'worldgen templates for %s',
  (_targetId, bundle: TargetBundle) => {
    it('reports an unknown id (the check is live)', async () => {
      const indexes = await indexesFor(bundle);
      const problems = blockingProblems(indexes, 'resource:worldgen/placed_feature', {
        feature: 'zz:missing',
        placement: [],
      });
      expect(problems.map((problem) => problem.code)).toContain('schema.unknown-id');
    });

    it('the target fact noiseSettingsDefaultBlock matches the vendored schema (ADR 0036 D8)', async () => {
      const indexes = await indexesFor(bundle);
      expect(bundle.target.worldgen.noiseSettingsDefaultBlock !== false).toBe(
        schemaHasField(indexes, NOISE_SETTINGS_SCHEMA, 'default_block'),
      );
    });

    it('noise settings default data and template carry default_block exactly where the schema has it', async () => {
      const indexes = await indexesFor(bundle);
      const hasField = schemaHasField(indexes, NOISE_SETTINGS_SCHEMA, 'default_block');
      const template = worldgenTemplates.find((entry) => entry.id === 'noise_settings');
      if (template === undefined) throw new Error('no noise_settings template');
      const kind = kindOf(template);
      if (kind.defaultDataFor === undefined) throw new Error('no defaultDataFor');
      const fromKind = await kind.defaultDataFor(bundle.target);
      const fromTemplate = await template.data(contextFor(template, bundle.target));
      for (const data of [fromKind, fromTemplate]) {
        expect(Object.hasOwn(data as object, 'default_block')).toBe(hasField);
        // Current formats: an older target (ADR 0158 A5) checks the converted file instead.
        if (bundle.target.convertLowered === undefined) {
          expect(blockingProblems(indexes, kind.schema, data)).toEqual([]);
        }
      }
      // `defaultData` keeps the shape with the field; it is not mutated by defaultDataFor.
      expect(kind.defaultData).toHaveProperty('default_block');
    });

    it('offers a template only where the target can take it (ADR 0158 A4, A5)', () => {
      const notOffered = worldgenTemplates
        .filter((template) => !(template.supports?.(bundle.target) ?? true))
        .map((template) => template.id);
      // The folders the target's game does not read, then the 26.x-only forms an older target
      // refuses (a cave carver in the newer settings; a patch spread with `trapezoid` comes as
      // 1.21.11's `random_patch`, B1377d).
      const missing = ['block_state_provider', 'material_condition', 'material_rule'].filter(
        (registry) =>
          bundle.target.folders.dataSince?.[
            `worldgen/${registry}` as 'worldgen/block_state_provider'
          ] === undefined,
      );
      const currentOnly = bundle.target.support === 'older' ? ['carver'] : [];
      expect(notOffered.sort()).toEqual([...missing, ...currentOnly].sort());
    });

    it.each(
      worldgenTemplates
        .filter((template) => template.supports?.(bundle.target) ?? true)
        .map((template) => [template.id, template] as const),
    )('%s validates and lowers cleanly', async (_id, template) => {
      const indexes = await indexesFor(bundle);
      const kind = kindOf(template);
      const context = contextFor(template, bundle.target);
      const data = await template.data(context);
      // Template data is written in the current formats: on an older target (one that converts
      // its lowered files, ADR 0158 A5) only the converted files are in the target's shape.
      if (bundle.target.convertLowered === undefined) {
        expect(blockingProblems(indexes, kind.schema, data)).toEqual([]);
      }
      const files = await lowerOn(
        bundle.target,
        kind.lower(
          {
            formatVersion: 1,
            id: context.id,
            kind: kind.id,
            data,
            meta: { createdAt: '2026-01-01T00:00:00.000Z' },
          },
          bundle.target,
        ),
      );
      expect(files).toHaveLength(1);
      const [file] = files;
      if (file === undefined) throw new Error('no output');
      expect(file.layer).toBe('datapack');
      expect(blockingProblems(indexes, file.schema ?? '', file.contents as Json)).toEqual([]);
    });
  },
);
