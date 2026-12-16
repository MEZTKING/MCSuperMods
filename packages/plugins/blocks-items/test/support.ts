/**
 * Test helpers: the real schema and registry indexes of every built-in target, with the
 * project ids the samples and templates reference.
 */
import { readFile } from 'node:fs/promises';
import type { Element, Json, ResourceLocation } from '@msm/plugin-api';
import {
  createRegistryIndex,
  createSchemaIndex,
  parseVanillaMcdocSymbols,
  type RegistryIndex,
  type SchemaIndex,
  type SchemaProblem,
  validateJson,
} from '@msm/schemas';
import { readVendoredJson, type TargetBundle } from '@msm/targets';
import { registriesOn } from './on-target';

const nodeReadFile = async (url: URL): Promise<Uint8Array> => readFile(url);

/**
 * Ids the tests treat as project elements, per registry. `demo:sample` is what a template
 * creates when the user keeps the default name; the `example:` ids are the golden samples. A
 * block's item shares the block's id, so block ids are items too, as the app's registry index
 * counts them (`dataRegistryIds`).
 */
export const PROJECT_IDS: Readonly<Record<string, readonly string[]>> = {
  block: [
    'demo:sample',
    'example:ruby_ore',
    'example:chime_block',
    'example:ores/glow_stone',
    'example:ruby_slab',
    'example:ruby_sprout',
  ],
  item: [
    'demo:sample',
    'example:ruby_ore',
    'example:chime_block',
    'example:ores/glow_stone',
    'example:ruby_slab',
    'example:ruby_sprout',
    'example:ruby',
    'example:wand',
    'example:ruby_mace',
    'example:ruby_crossbow',
    'example:ruby_dart',
  ],
  mob_effect: ['demo:sample', 'demo:sample_effect', 'example:frost', 'example:curses/withering'],
  /** Project potions and their `long_` and `strong_` versions (ADR 0063 D3). */
  potion: [
    'demo:sample',
    'demo:long_sample',
    'demo:strong_sample',
    'example:frost_potion',
    'example:long_frost_potion',
    'example:strong_frost_potion',
    'example:brews/haste',
    'example:long_brews/haste',
  ],
  model: ['example:block/ruby_ore', 'example:item/ruby'],
  loot_table: ['example:blocks/ruby_ore_rare'],
  function: ['example:ruby/shimmer'],
  equipment: ['example:ruby'],
  'worldgen/placed_feature': ['demo:sample_placed', 'example:ruby_ore_placed'],
  /** Project particle types (ADR 0080 D1). */
  particle_type: ['demo:sample', 'example:spark', 'example:fx/ember'],
  /** Project particle pictures: the sprite `example:spark_0` is `example:particle/spark_0`. */
  texture: ['example:particle/spark_0', 'example:particle/spark_1'],
};

export interface TargetIndexes {
  schemaIndex: SchemaIndex;
  registries: RegistryIndex;
  vanilla: Readonly<Record<string, readonly string[]>>;
}

const cache = new Map<string, Promise<TargetIndexes>>();

async function build(bundle: TargetBundle): Promise<TargetIndexes> {
  const symbols = parseVanillaMcdocSymbols(
    await readVendoredJson(bundle, 'vanillaMcdocSymbols', nodeReadFile),
  );
  const schemaIndex = createSchemaIndex(symbols, {
    mcVersion: bundle.target.mcVersion,
    ...(bundle.target.folders.dataRenamed !== undefined && {
      dataRenamed: bundle.target.folders.dataRenamed,
    }),
  });
  const vanilla = registriesOn(
    bundle.target,
    (await readVendoredJson(bundle, 'mcmetaRegistries', nodeReadFile)) as Record<string, string[]>,
  );
  return {
    schemaIndex,
    registries: createRegistryIndex({ vanilla, project: registriesOn(bundle.target, PROJECT_IDS) }),
    vanilla,
  };
}

/** The indexes of `bundle`, built once per test file. */
export function indexesFor(bundle: TargetBundle): Promise<TargetIndexes> {
  let entry = cache.get(bundle.target.id);
  if (entry === undefined) {
    entry = build(bundle);
    cache.set(bundle.target.id, entry);
  }
  return entry;
}

/**
 * Validates `value` against `schemaRef` and returns the problems that would stop a clean
 * load: every error and every `schema.unknown-id` warning.
 */
export function blockingProblems(
  indexes: TargetIndexes,
  schemaRef: string,
  value: Json,
): SchemaProblem[] {
  const node = indexes.schemaIndex.resolveSchemaRef(schemaRef);
  return validateJson(value, node, { registries: indexes.registries }).filter(
    (problem) => problem.severity === 'error' || problem.code === 'schema.unknown-id',
  );
}

/** An element of `kind` with `id` and `data`. */
export const element = (kind: string, id: ResourceLocation, data: Json): Element => ({
  formatVersion: 1,
  id,
  kind,
  data,
  meta: { createdAt: '2026-01-01T00:00:00.000Z' },
});

/** JSON text with sorted keys, 2-space indent and a trailing newline (project file style). */
export function sortedJson(value: unknown): string {
  const sort = (input: unknown): unknown => {
    if (Array.isArray(input)) return input.map(sort);
    if (typeof input === 'object' && input !== null) {
      const record = input as Record<string, unknown>;
      return Object.fromEntries(
        Object.keys(record)
          .sort()
          .map((key) => [key, sort(record[key])]),
      );
    }
    return input;
  };
  return `${JSON.stringify(sort(value), null, 2)}\n`;
}
