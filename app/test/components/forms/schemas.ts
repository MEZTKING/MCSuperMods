/// <reference types="node" />
/**
 * Test helper: the real schema index of the newest built-in target, read from its vendored
 * symbol export with `node:fs` (tests only; the app reads it through main). For an older target
 * the index and registries are those its element data is read with, as the app's
 * `SchemaContext` does: the target it is converted from (`elementFormatsTarget`, ADR 0158 A5,
 * B1377b).
 */
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { elementFormatsTarget } from '@msm/core';
import {
  createRegistryIndex,
  createSchemaIndex,
  parseVanillaMcdocSymbols,
  type RegistryIndex,
  type SchemaIndex,
} from '@msm/schemas';
import { builtInTargets, readVendoredJson, type TargetBundle } from '@msm/targets';

/**
 * Under happy-dom, Vitest serves modules over HTTP, so `import.meta.url` (and the vendored
 * URLs built from it) read `http://localhost:<port>/@fs/<absolute path>`.
 */
function toPath(url: URL): string {
  if (url.protocol === 'file:') return fileURLToPath(url.href);
  const prefix = '/@fs/';
  if (url.pathname.startsWith(prefix))
    return decodeURIComponent(url.pathname.slice(prefix.length - 1));
  throw new Error(`Cannot read ${url.href} from the file system.`);
}

const cache = new Map<TargetBundle, Promise<SchemaIndex>>();

/** The built-in bundle whose formats `bundle`'s element data is in: `bundle` on a current one. */
export function elementsBundleFor(bundle: TargetBundle): TargetBundle {
  const target = elementFormatsTarget(
    bundle.target,
    builtInTargets.map((one) => one.target),
  );
  return builtInTargets.find((one) => one.target === target) ?? bundle;
}

/** The schema index of one built-in target's element data, built once per test file. */
export function schemaIndexFor(given: TargetBundle): Promise<SchemaIndex> {
  return ownSchemaIndexFor(elementsBundleFor(given));
}

/**
 * The schema index of one built-in target's own vanilla-mcdoc export, built once per test file:
 * what its lowered files are read with (an older target's too).
 */
export function ownSchemaIndexFor(bundle: TargetBundle): Promise<SchemaIndex> {
  let index = cache.get(bundle);
  if (index === undefined) {
    index = (async () => {
      const raw = await readVendoredJson(bundle, 'vanillaMcdocSymbols', (url) =>
        readFile(toPath(url)),
      );
      return createSchemaIndex(parseVanillaMcdocSymbols(raw), {
        mcVersion: bundle.target.mcVersion,
      });
    })();
    cache.set(bundle, index);
  }
  return index;
}

/** The schema index of `builtInTargets[0]`, built once per test file. */
export function schemaIndex(): Promise<SchemaIndex> {
  const bundle = builtInTargets[0];
  if (bundle === undefined) return Promise.reject(new Error('No built-in target.'));
  return schemaIndexFor(bundle);
}

const registryCache = new Map<TargetBundle, Promise<RegistryIndex>>();

/**
 * The vanilla registry index (mcmeta) one built-in target's element data is read with, built once
 * per test file.
 */
export function registryIndexFor(given: TargetBundle): Promise<RegistryIndex> {
  const bundle = elementsBundleFor(given);
  let index = registryCache.get(bundle);
  if (index === undefined) {
    index = (async () => {
      const vanilla = (await readVendoredJson(bundle, 'mcmetaRegistries', (url) =>
        readFile(toPath(url)),
      )) as Record<string, string[]>;
      return createRegistryIndex({ vanilla });
    })();
    registryCache.set(bundle, index);
  }
  return index;
}

/** A form completion source over a registry index (no project ids). */
export function completionsFrom(registries: RegistryIndex): {
  suggest(registry: string, prefix: string): string[];
  projectIds(): string[];
} {
  return {
    suggest: (registry, prefix) =>
      registries
        .ids(registry)
        .filter((id) => id.startsWith(prefix) || id.startsWith(`minecraft:${prefix}`)),
    projectIds: () => [],
  };
}
