/**
 * Test helpers: the real schema and registry indexes of every built-in target, with the
 * project ids the samples and templates reference.
 */
import { readFile } from 'node:fs/promises';
import type { Json } from '@msm/plugin-api';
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
 * creates when the user keeps the default name, so templates that derive a reference from their
 * own id as a placeholder reference (a placed feature's `feature`, a dimension's biome) resolve. The `example:` ids are the golden samples' cross-references.
 */
export const PROJECT_IDS: Readonly<Record<string, readonly string[]>> = {
  // "Tree for a sapling" grows the project's own log and leaves.
  block: ['demo:sample_leaves', 'demo:sample_log'],
  'worldgen/biome': ['demo:sample', 'example:ruby_grove'],
  'worldgen/feature': ['demo:sample', 'example:ruby_ore'],
  'worldgen/placed_feature': ['demo:sample', 'example:ruby_ore'],
  'worldgen/density_function': ['example:ruby_hills'],
  'worldgen/noise': ['example:ruby_noise'],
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

/** The schema reference of noise settings, the kind with per-target default data (ADR 0036 D8). */
export const NOISE_SETTINGS_SCHEMA = 'resource:worldgen/noise_settings';

/** Whether the struct `schemaRef` resolves to on the target has a field `key`. */
export function schemaHasField(indexes: TargetIndexes, schemaRef: string, key: string): boolean {
  const node = indexes.schemaIndex.resolveSchemaRef(schemaRef);
  return node.kind === 'struct' && node.fields.some((field) => field.key === key);
}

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
