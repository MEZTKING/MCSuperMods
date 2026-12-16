import { API_VERSION, type Element, type ElementKind, type Json } from '@msm/plugin-api';
import { builtInTargets, type TargetBundle } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import plugin, {
  dataPath,
  lowerJsonData,
  splitResourceLocation,
  TIER_A_REGISTRIES,
  TIER_B_REGISTRIES,
  WorldgenLoweringError,
  worldgenKind,
  worldgenKinds,
  worldgenTemplates,
  worldgenValidators,
} from '../src/index';
import { folderMissing, refusedDefault } from './older-outcome';
import { lowerOn, onTarget } from './on-target';
import { blockingProblems, indexesFor } from './support';

/** The fourteen kinds of ADR 0022 D4, in order: tier A, then tier B. */
const KIND_IDS = [
  'minecraft:worldgen/biome',
  'minecraft:worldgen/feature',
  'minecraft:worldgen/placed_feature',
  'minecraft:dimension',
  'minecraft:worldgen/world_preset',
  'minecraft:worldgen/noise_settings',
  'minecraft:worldgen/density_function',
  'minecraft:worldgen/noise',
  'minecraft:worldgen/carver',
  'minecraft:worldgen/flat_level_generator_preset',
  'minecraft:worldgen/multi_noise_biome_source_parameter_list',
  'minecraft:worldgen/block_state_provider',
  'minecraft:worldgen/material_condition',
  'minecraft:worldgen/material_rule',
];

const kinds = (): ElementKind[] => plugin.contributes.elementKinds ?? [];

/** The registry kinds: every kind but the world design (ADR 0139 D1, B922). */
const registryKinds = (): ElementKind[] => kinds().filter((kind) => kind.id !== 'msm:world_design');

const element = (kind: string, id: `${string}:${string}`, data: Json): Element => ({
  formatVersion: 1,
  id,
  kind,
  data,
  meta: { createdAt: '2026-01-01T00:00:00.000Z' },
});

const firstTarget = (builtInTargets[0] as TargetBundle).target;

/**
 * What `registerPlugin` in `@msm/core` checks (the package is not a dependency of this one):
 * the API range admits the host version, and kind ids and kind-folders are unique.
 */
function registrationProblems(): string[] {
  const problems: string[] = [];
  const [major] = API_VERSION.split('.');
  if (plugin.apiVersion !== `^${major}.0.0`) problems.push(`range ${plugin.apiVersion}`);
  const ids = new Set<string>();
  const folders = new Set<string>();
  for (const kind of kinds()) {
    if (ids.has(kind.id)) problems.push(`duplicate id ${kind.id}`);
    if (folders.has(kind.folder)) problems.push(`duplicate folder ${kind.folder}`);
    ids.add(kind.id);
    folders.add(kind.folder);
  }
  return problems;
}

describe('@msm/plugin-worldgen', () => {
  it('declares its id and API range', () => {
    expect(plugin.id).toBe('msm.worldgen');
    expect(plugin.apiVersion).toBe('^1.0.0');
    expect(Object.isFrozen(plugin)).toBe(true);
  });

  it('contributes the fourteen documented kinds in order, then the world design', () => {
    expect(kinds().map((kind) => kind.id)).toEqual([...KIND_IDS, 'msm:world_design']);
    expect(kinds()).toHaveLength(15);
    expect(worldgenKinds.map((kind) => kind.id)).toEqual(KIND_IDS);
    expect([...TIER_A_REGISTRIES, ...TIER_B_REGISTRIES].map((r) => `minecraft:${r}`)).toEqual(
      KIND_IDS,
    );
  });

  it('gives every registry kind its registry schema and folder, and no registry override', () => {
    for (const kind of registryKinds()) {
      const registry = kind.id.slice('minecraft:'.length);
      expect(kind.schema, kind.id).toBe(`resource:${registry}`);
      expect(kind.folder, kind.id).toBe(registry);
      expect(kind.registry, kind.id).toBeUndefined();
      expect(kind.defaultData, kind.id).toBeDefined();
      const map = [
        'dimension',
        'worldgen/world_preset',
        'worldgen/noise_settings',
        'worldgen/biome',
        'worldgen/multi_noise_biome_source_parameter_list',
        'worldgen/flat_level_generator_preset',
        'worldgen/material_rule',
        'worldgen/material_condition',
        // B585: value maps, scatters and the carver's line.
        'worldgen/density_function',
        'worldgen/noise',
        'worldgen/feature',
        'worldgen/placed_feature',
        'worldgen/block_state_provider',
        'worldgen/carver',
      ].includes(registry);
      expect(kind.previewKind, kind.id).toBe(map ? 'worldgen_map' : undefined);
    }
  });

  it('passes the host registration checks', () => {
    expect(registrationProblems()).toEqual([]);
  });

  it('contributes its templates and the five validators', () => {
    expect(plugin.contributes.elementTemplates?.map((t) => t.id)).toEqual(
      worldgenTemplates.map((t) => t.id),
    );
    expect(plugin.contributes.validators?.map((v) => v.id)).toEqual([
      'msm.worldgen.feature-order',
      'msm.worldgen.biome-reachability',
      'msm.worldgen.preset-selectable',
      'msm.worldgen.preset-overworld',
      'msm.worldgen.placed-feature-usage',
      'msm.worldgen.dimension-height',
      'msm.worldgen.dimension-attributes',
      'msm.worldgen.world-design',
    ]);
    expect(worldgenValidators).toHaveLength(8);
  });

  it('returns a fresh copy of the default data for every kind', () => {
    const a = worldgenKind('worldgen/biome');
    const b = worldgenKind('worldgen/biome');
    expect(a.defaultData).toEqual(b.defaultData);
    expect(a.defaultData).not.toBe(b.defaultData);
  });

  it('rejects unsafe ids and subfolders', () => {
    expect(() => splitResourceLocation('Bad:Id')).toThrow(WorldgenLoweringError);
    expect(() => splitResourceLocation('demo:a/../b')).toThrow(WorldgenLoweringError);
    expect(() => dataPath(firstTarget, 'worldgen', 'demo', 'x', '../biome')).toThrow(
      WorldgenLoweringError,
    );
    expect(() =>
      lowerJsonData(
        element('minecraft:worldgen/biome', 'demo:a/./b', {}),
        firstTarget,
        'worldgen',
        'resource:worldgen/biome',
        'biome',
      ),
    ).toThrow(WorldgenLoweringError);
  });
});

describe.each(builtInTargets.map((bundle) => [bundle.target.id, bundle] as const))(
  'default data for %s',
  (_targetId, bundle) => {
    it.each(KIND_IDS.map((id) => [id] as const))(
      '%s lowers to its folder and validates',
      async (kindId) => {
        const kind = kinds().find((entry) => entry.id === kindId) as ElementKind;
        // The host's starting data for this target (ADR 0036 D8).
        const startData = (
          kind.defaultDataFor ? await kind.defaultDataFor(bundle.target) : kind.defaultData
        ) as Json;
        // What an older target does instead (ADR 0158 A4, A5): no file, or a refusal in words.
        if (folderMissing(kind, bundle.target)) {
          expect(
            await kind.lower(element(kind.id, 'demo:nested/sample', startData), bundle.target),
          ).toEqual([]);
          return;
        }
        const refused = refusedDefault(kind, bundle.target);
        if (refused !== undefined) {
          const converted = onTarget(
            bundle.target,
            await kind.lower(element(kind.id, 'demo:nested/sample', startData), bundle.target),
          );
          expect(converted.files).toEqual([]);
          expect(converted.problems.map((problem) => problem.code)).toEqual([
            'older-target.refused',
          ]);
          expect(converted.problems[0]?.message).toContain(refused);
          return;
        }
        const files = await lowerOn(
          bundle.target,
          kind.lower(element(kind.id, 'demo:nested/sample', startData), bundle.target),
        );
        expect(files).toHaveLength(1);
        const [file] = files;
        if (file === undefined) throw new Error('no output');
        const registry = kind.id.slice('minecraft:'.length);
        const { data } = bundle.target.folders;
        const folder = registry.startsWith('worldgen/')
          ? `${data.worldgen}/${registry.slice('worldgen/'.length)}`
          : data.dimension;
        // An older target reads some folders under older names (`folders.dataRenamed`) and
        // converts the lowered files to its formats (ADR 0158 A4, A5).
        const renamed = bundle.target.folders.dataRenamed?.[folder] ?? folder;
        expect(file.path).toBe(`data/demo/${renamed}/nested/sample.json`);
        expect(file.layer).toBe('datapack');
        expect(file.schema).toBe(kind.schema);
        if (bundle.target.convertLowered === undefined) expect(file.contents).toEqual(startData);
        const indexes = await indexesFor(bundle);
        // Element data is written in the current formats: on an older target (one that converts its
        // lowered files, ADR 0158 A5) only the converted files are in the target's shape.
        if (bundle.target.convertLowered === undefined) {
          expect(blockingProblems(indexes, kind.schema, startData)).toEqual([]);
        }
        expect(blockingProblems(indexes, file.schema ?? '', file.contents as Json)).toEqual([]);
      },
    );
  },
);
