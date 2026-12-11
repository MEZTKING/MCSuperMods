import type { JsonObject } from '@msm/core';
import { SEPARATE_RUNTIME_OPTION } from '@msm/exporters';
import { modrinthProjectOfUrl } from '@msm/interop';
import { describe, expect, it } from 'vitest';
import {
  nestsRuntime,
  publishJarOptions,
  routeDependencies,
  SEPARATE_RUNTIME_REFUSED,
} from '../../src/renderer/src/publish/dependencies';
import { withGeckolib, withoutGeckolib } from './publish-fixture';

/** A `fabric.mod.json` as the content jar writes it, the runtime nested. */
function modJson(geckolib?: { modId: string; nested: string | null }): JsonObject {
  const jars: JsonObject[] = [{ file: 'META-INF/jars/msm_runtime-0.1.0-test.jar' }];
  const depends: JsonObject = { 'fabric-api': '*', msm_runtime: '>=0.1.0-test' };
  if (geckolib !== undefined) {
    depends[geckolib.modId] = '*';
    if (geckolib.nested !== null) jars.push({ file: `META-INF/jars/${geckolib.nested}` });
  }
  return { depends, id: 'ruby', jars, schemaVersion: 1, version: '1.0.0' };
}

describe('routeDependencies (ADR 0152 D3)', () => {
  it('needs Fabric API, named by the target’s own Modrinth address, on both targets', () => {
    for (const target of [withGeckolib(), withoutGeckolib()]) {
      const url = target.fabric?.apiModrinth?.url ?? '';
      const project = modrinthProjectOfUrl(url);
      expect(project).not.toBeNull();
      expect(routeDependencies('fabric-mod', target, modJson())).toEqual({
        dependencies: [{ projectId: project, type: 'required' }],
        missing: [],
      });
    }
  });

  it('carries GeckoLib inside a mob mod where the target has GeckoLib', () => {
    const target = withGeckolib();
    const facts = target.geckolib;
    if (facts === undefined) throw new Error('no GeckoLib facts');
    const read = routeDependencies(
      'fabric-mod',
      target,
      modJson({ modId: facts.modId, nested: facts.fileName }),
    );
    expect(read.dependencies[1]).toEqual({
      projectId: modrinthProjectOfUrl(facts.url),
      ...(facts.modrinthVersionId === undefined ? {} : { versionId: facts.modrinthVersionId }),
      type: 'embedded',
    });
  });

  it('names GeckoLib as required when the jar depends on it without carrying it', () => {
    const target = withGeckolib();
    const facts = target.geckolib;
    if (facts === undefined) throw new Error('no GeckoLib facts');
    const read = routeDependencies(
      'fabric-mod',
      target,
      modJson({ modId: facts.modId, nested: null }),
    );
    expect(read.dependencies[1]).toEqual({
      projectId: modrinthProjectOfUrl(facts.url),
      type: 'required',
    });
  });

  it('names no GeckoLib for the same mob mod where the target has none', () => {
    const read = routeDependencies(
      'fabric-mod',
      withoutGeckolib(),
      modJson({ modId: 'geckolib', nested: null }),
    );
    expect(read.dependencies.map((entry) => entry.type)).toEqual(['required']);
  });

  it('gives the packs and the Paper plugin no dependencies', () => {
    for (const route of ['data-pack', 'resource-pack', 'paper-plugin'] as const) {
      expect(routeDependencies(route, withGeckolib(), null)).toEqual({
        dependencies: [],
        missing: [],
      });
    }
  });

  it('says so when Fabric API’s project is not known', () => {
    const target = withoutGeckolib();
    const { apiModrinth: _dropped, ...fabric } = target.fabric ?? {
      loader: '',
      api: '',
      loom: '',
      minecraftDependency: '',
      gradle: '',
    };
    const bare: typeof target = { ...target, fabric };
    const read = routeDependencies('fabric-mod', bare, modJson());
    expect(read.dependencies).toEqual([]);
    expect(read.missing).toEqual([
      `MCSuperMods does not know Fabric API’s Modrinth project for Minecraft ${target.mcVersion}.`,
    ]);
  });
});

describe('the runtime always goes inside', () => {
  it('turns a separate runtime off and says why', () => {
    expect(publishJarOptions({ [SEPARATE_RUNTIME_OPTION]: true })).toEqual({
      options: { [SEPARATE_RUNTIME_OPTION]: false },
      refused: SEPARATE_RUNTIME_REFUSED,
    });
    expect(publishJarOptions().refused).toBeNull();
    expect(SEPARATE_RUNTIME_REFUSED).toBe(
      'Players could not find MCSuperMods’ runtime on Modrinth, so it goes inside your mod.',
    );
  });

  it('reads whether a built jar carries the runtime', () => {
    expect(nestsRuntime(modJson())).toBe(true);
    expect(nestsRuntime({ id: 'ruby', jars: [] })).toBe(false);
  });
});
