/**
 * Test helpers: the real schema and registry indexes of every built-in target.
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

/**
 * Project ids the registries know besides the vanilla ones: what the templates derive from a
 * new element `demo:<prefix>sample` (models and textures next to it).
 */
export const PROJECT_IDS: Readonly<Record<string, readonly string[]>> = {
  model: [
    'demo:block/sample',
    'demo:block/sample_double',
    'demo:block/sample_top',
    'demo:item/sample',
    'demo:item/sample_gui',
    'demo:item/sample_using',
  ],
  texture: [
    'demo:block/sample',
    'demo:block/sample_top',
    'demo:item/sample',
    'demo:entity/equipment/humanoid/sample',
    'demo:entity/equipment/humanoid_leggings/sample',
    'demo:font/sample.png',
    'example:font/icons.png',
    'example:block/ruby_ore',
    'demo:particle/flame',
    'example:particle/ember_0',
    'example:particle/ember_1',
  ],
};

const nodeReadFile = async (url: URL): Promise<Uint8Array> => readFile(url);

export interface TargetIndexes {
  schemaIndex: SchemaIndex;
  registries: RegistryIndex;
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

/** Validates `value` against `schemaRef` and returns only error-severity problems. */
export function schemaErrors(
  indexes: TargetIndexes,
  schemaRef: string,
  value: Json,
): SchemaProblem[] {
  const node = indexes.schemaIndex.resolveSchemaRef(schemaRef);
  return validateJson(value, node, { registries: indexes.registries }).filter(
    (problem) => problem.severity === 'error',
  );
}

/**
 * Validates `value` against `schemaRef` and returns the problems that would stop a clean
 * load: every error and every `schema.unknown-id` warning.
 */
export function loadProblems(
  indexes: TargetIndexes,
  schemaRef: string,
  value: Json,
): SchemaProblem[] {
  const node = indexes.schemaIndex.resolveSchemaRef(schemaRef);
  return validateJson(value, node, { registries: indexes.registries }).filter(
    (problem) => problem.severity === 'error' || problem.code === 'schema.unknown-id',
  );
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
