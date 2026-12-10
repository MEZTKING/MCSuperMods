/**
 * The safety net of ADR 0156 D2: two kinds whose id spaces do not meet never write a file at the
 * same output path for the same id. One element of every built-in kind is lowered at one id
 * (`demo:x`) on every built-in target, from the kind's default data, or from its first template's
 * data where the default lowers to nothing or fails; for every pair of kinds whose spaces do not
 * meet, no output path is in common. Kinds holding `*` (the whole project, which clashes with
 * every kind anyway) are skipped and listed; Minecraft's own file kinds hold their registry.
 */
import {
  createElement,
  defaultKindRegistry,
  ElementKindRegistry,
  idSpacesOf,
  spacesMeet,
  WHOLE_PROJECT_SPACE,
} from '@msm/core';
import type { ElementKind, Json, OutputFile, Plugin, TargetFacts } from '@msm/plugin-api';
import blocksItemsPlugin from '@msm/plugin-blocks-items';
import controlsPlugin from '@msm/plugin-controls';
import dataPackPlugin from '@msm/plugin-datapack';
import entitiesPlugin from '@msm/plugin-entities';
import gamesPlugin from '@msm/plugin-games';
import libraryPlugin from '@msm/plugin-library';
import modelsAnimPlugin from '@msm/plugin-models-anim';
import resourcePackPlugin from '@msm/plugin-resourcepack';
import rulesPlugin from '@msm/plugin-rules';
import scriptingPlugin from '@msm/plugin-scripting';
import structuresPlugin from '@msm/plugin-structures';
import worldgenPlugin from '@msm/plugin-worldgen';
import { builtInTargets } from '@msm/targets';
import { describe, expect, it } from 'vitest';

const plugins: readonly Plugin[] = [
  resourcePackPlugin,
  dataPackPlugin,
  structuresPlugin,
  worldgenPlugin,
  blocksItemsPlugin,
  entitiesPlugin,
  modelsAnimPlugin,
  scriptingPlugin,
  rulesPlugin,
  controlsPlugin,
  gamesPlugin,
  libraryPlugin,
];

/** The plugins whose `minecraft:*` kinds hold their registry (ADR 0156 D2). */
const MINECRAFT_FILE_PLUGINS = new Set([
  resourcePackPlugin.id,
  dataPackPlugin.id,
  structuresPlugin.id,
  worldgenPlugin.id,
]);

const ID = 'demo:x';

const registry = new ElementKindRegistry();
const kinds: { kind: ElementKind; plugin: Plugin }[] = [];
for (const plugin of plugins) {
  for (const kind of plugin.contributes.elementKinds ?? []) {
    registry.register(kind);
    kinds.push({ kind, plugin });
  }
}
const spacesOf = (kindId: string) => idSpacesOf(registry, kindId);

/** The element's files, or none when lowering fails. */
async function lowered(kind: ElementKind, data: Json, target: TargetFacts): Promise<OutputFile[]> {
  try {
    return await kind.lower(createElement({ id: ID, kind: kind.id, data }), target);
  } catch {
    return [];
  }
}

/** The output paths of one element of `kind` at {@link ID}, by layer. */
async function pathsOf(kind: ElementKind, target: TargetFacts): Promise<string[]> {
  const fallback = kind.defaultDataFor === undefined ? kind.defaultData : undefined;
  const data = structuredClone(
    (kind.defaultDataFor !== undefined ? await kind.defaultDataFor(target) : fallback) ?? {},
  ) as Json;
  let files = await lowered(kind, data, target);
  if (files.length === 0) {
    const template = plugins
      .flatMap((plugin) => plugin.contributes.elementTemplates ?? [])
      .find((entry) => entry.kind === kind.id && (entry.supports?.(target) ?? true));
    if (template !== undefined) {
      const [namespace, path] = ID.split(':') as [string, string];
      const templateData = await template.data({
        id: ID,
        namespace,
        path,
        projectNamespace: namespace,
        namespaces: [namespace],
        kindDefault: data,
        target,
      });
      files = await lowered(kind, templateData, target);
    }
  }
  return files.map((file) => `${file.layer} ${file.path}`);
}

describe('Minecraft’s own file kinds hold their registry (ADR 0156 D2)', () => {
  it('declares one space, the registry, on every minecraft: kind of the four plugins', () => {
    const minecraft = kinds.filter(
      ({ kind, plugin }) =>
        kind.id.startsWith('minecraft:') && MINECRAFT_FILE_PLUGINS.has(plugin.id),
    );
    expect(minecraft.length).toBeGreaterThan(80);
    for (const { kind } of minecraft) {
      expect(kind.idSpaces, kind.id).toEqual([kind.registry ?? defaultKindRegistry(kind.id)]);
    }
  });

  it('leaves MSM’s own kinds holding the whole project until B1242g', () => {
    const declared = kinds
      .filter(({ kind }) => !kind.id.startsWith('minecraft:') && kind.idSpaces !== undefined)
      .map(({ kind }) => kind.id);
    expect(declared).toEqual([]);
  });
});

describe.each(builtInTargets.map((bundle) => [bundle.target.id, bundle.target] as const))(
  'one element of every kind at one id on %s',
  (_id, target) => {
    it('writes no output path of two kinds whose spaces do not meet', async () => {
      const skipped: string[] = [];
      const paths = new Map<string, string[]>();
      for (const { kind } of kinds) {
        if (spacesOf(kind.id).includes(WHOLE_PROJECT_SPACE)) {
          skipped.push(kind.id);
          continue;
        }
        paths.set(kind.id, await pathsOf(kind, target));
      }
      // Kinds holding `*` clash with every kind, so they never share an id: skipped and listed.
      expect(skipped.every((id) => !id.startsWith('minecraft:'))).toBe(true);
      console.info(`Kinds holding * (skipped, ${skipped.length}): ${skipped.join(', ')}`);

      const shared: string[] = [];
      const entries = [...paths];
      for (let i = 0; i < entries.length; i++) {
        const [a, aPaths] = entries[i] as [string, string[]];
        for (let j = i + 1; j < entries.length; j++) {
          const [b, bPaths] = entries[j] as [string, string[]];
          if (spacesMeet(spacesOf(a), spacesOf(b))) continue;
          for (const path of aPaths)
            if (bPaths.includes(path)) shared.push(`${a} and ${b}: ${path}`);
        }
      }
      expect(shared).toEqual([]);
      // Nearly every kind writes something, so the check above is not empty.
      const silent = [...paths].filter(([, list]) => list.length === 0).map(([id]) => id);
      expect(silent.length).toBeLessThan(paths.size / 10);
    });
  },
);
