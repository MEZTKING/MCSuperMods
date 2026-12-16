/**
 * A published version's dependencies (ADR 0152 D3): the Fabric mod needs Fabric API and carries
 * GeckoLib inside when its mobs need it; the NeoForge mod (ADR 0159 D6) needs only NeoForge,
 * which Modrinth's loader names, and carries GeckoLib's NeoForge build inside the same way; read from the built jar's `fabric.mod.json` and the
 * target's Modrinth addresses (no new target fact); the packs and the Paper plugin need nothing.
 * MCSuperMods' runtime always goes inside the mod: players could not find it on Modrinth.
 *
 * @packageDocumentation
 */

import type { Json, JsonObject } from '@msm/core';
import { MSM_RUNTIME_MOD_ID, SEPARATE_RUNTIME_OPTION } from '@msm/exporters';
import { modrinthProjectOfUrl, type PublishDependency, type PublishRoute } from '@msm/interop';
import type { Target } from '@msm/plugin-api';
import type { NeoForgeJarFacts } from './build-files';

/** Why **Separate runtime and GeckoLib (for modpacks)** is not offered for publishing (D3). */
export const SEPARATE_RUNTIME_REFUSED =
  'Players could not find MCSuperMods’ runtime on Modrinth, so it goes inside your mod.';

/**
 * The content jar's options for a publish: the given ones with the runtime (and GeckoLib) nested,
 * whatever they asked; `refused` says so when they asked for a separate runtime.
 */
export function publishJarOptions(options: Readonly<Record<string, Json>> = {}): {
  options: Record<string, Json>;
  refused: string | null;
} {
  return {
    options: { ...options, [SEPARATE_RUNTIME_OPTION]: false },
    refused: options[SEPARATE_RUNTIME_OPTION] === true ? SEPARATE_RUNTIME_REFUSED : null,
  };
}

/** Where the content jar nests other jars (`nestedRuntimePath`, `nestedGeckolibPath`). */
const NESTED = 'META-INF/jars/';
/** Where the NeoForge content jar nests them (jar-in-jar, B1409). */
const NESTED_NEOFORGE = 'META-INF/jarjar/';

const isObject = (value: Json | undefined): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** The nested jars' paths a `fabric.mod.json` lists. */
function nestedJars(modJson: JsonObject): string[] {
  return (Array.isArray(modJson.jars) ? modJson.jars : []).flatMap((entry) =>
    isObject(entry) && typeof entry.file === 'string' ? [entry.file] : [],
  );
}

/** Whether the built jar carries MCSuperMods' runtime inside (`META-INF/jars/msm_runtime-…`). */
export function nestsRuntime(modJson: JsonObject): boolean {
  return nestedJars(modJson).some((file) => file.startsWith(`${NESTED}${MSM_RUNTIME_MOD_ID}-`));
}

/** Whether the built NeoForge jar carries MCSuperMods' runtime inside (`META-INF/jarjar/msm_runtime-…`). */
export function neoforgeNestsRuntime(facts: NeoForgeJarFacts): boolean {
  return facts.nested.some((file) => file.startsWith(`${NESTED_NEOFORGE}${MSM_RUNTIME_MOD_ID}-`));
}

/**
 * The NeoForge mod's dependencies: GeckoLib, when its `neoforge.mods.toml` depends on it,
 * `embedded` when the jar nests it and `required` when not; NeoForge itself is Modrinth's loader,
 * not a project.
 */
function neoforgeDependencies(target: Target, facts: NeoForgeJarFacts | null): RouteDependencies {
  const geckolib = target.geckolib;
  if (facts === null || geckolib === undefined || !facts.dependsOn.includes(geckolib.modId)) {
    return { dependencies: [], missing: [] };
  }
  // GeckoLib's NeoForge builds are versions of the same Modrinth project as its Fabric ones.
  const project = modrinthProjectOfUrl(geckolib.url);
  if (project === null) {
    return {
      dependencies: [],
      missing: ['MCSuperMods does not know GeckoLib’s Modrinth project.'],
    };
  }
  const nested = facts.nested.some((file) =>
    file.slice(NESTED_NEOFORGE.length).startsWith(`${geckolib.modId}-`),
  );
  return {
    dependencies: [{ projectId: project, type: nested ? 'embedded' : 'required' }],
    missing: [],
  };
}

/** A route's dependencies and what could not be named. */
export interface RouteDependencies {
  readonly dependencies: PublishDependency[];
  /** One sentence for each dependency Modrinth cannot be told about (a check blocks on it). */
  readonly missing: string[];
}

/**
 * The dependencies of `route` built for `target` (D3). For the Fabric mod, `modJson` is the built
 * jar's `fabric.mod.json`: Fabric API is `required`; GeckoLib, when the jar depends on it, is
 * `embedded` when the jar nests it and `required` when not. The NeoForge mod reads `neoforge`, its
 * jar's facts, the same way for GeckoLib. Packs and the Paper plugin have none.
 */
export function routeDependencies(
  route: PublishRoute,
  target: Target,
  modJson: JsonObject | null,
  neoforge: NeoForgeJarFacts | null = null,
): RouteDependencies {
  if (route === 'neoforge-mod') return neoforgeDependencies(target, neoforge);
  if (route !== 'fabric-mod') return { dependencies: [], missing: [] };
  const dependencies: PublishDependency[] = [];
  const missing: string[] = [];
  const fabricApi =
    target.fabric?.apiModrinth === undefined
      ? null
      : modrinthProjectOfUrl(target.fabric.apiModrinth.url);
  if (fabricApi === null) {
    missing.push(
      `MCSuperMods does not know Fabric API’s Modrinth project for Minecraft ${target.mcVersion}.`,
    );
  } else {
    dependencies.push({ projectId: fabricApi, type: 'required' });
  }
  const depends = isObject(modJson?.depends) ? modJson.depends : {};
  const geckolib = target.geckolib;
  if (geckolib !== undefined && Object.hasOwn(depends, geckolib.modId)) {
    const project = modrinthProjectOfUrl(geckolib.url);
    const nested =
      modJson !== null && nestedJars(modJson).includes(`${NESTED}${geckolib.fileName}`);
    if (project === null) {
      missing.push('MCSuperMods does not know GeckoLib’s Modrinth project.');
    } else {
      dependencies.push({
        projectId: project,
        ...(nested && geckolib.modrinthVersionId !== undefined
          ? { versionId: geckolib.modrinthVersionId }
          : {}),
        type: nested ? 'embedded' : 'required',
      });
    }
  }
  return { dependencies, missing };
}
