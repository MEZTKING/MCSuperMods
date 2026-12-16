/**
 * The library's world example with its own Nether (B1042, ADR 0139 D16): Crimson Isles' Nether is
 * an MCSuperMods Nether, which names no Minecraft data file but blocks, biomes and its dimension
 * type (B1030 S22), so the live map draws it without the player's Minecraft files, as it draws the
 * example's overworld (`world-flows-preview.test.ts`). Its End stays Minecraft's.
 */

import { createElement, ElementKindRegistry, registerPlugin } from '@msm/core';
import type { ContentBundle, Target } from '@msm/plugin-api';
import datapackPlugin from '@msm/plugin-datapack';
import { worldExamples } from '@msm/plugin-library';
import resourcePackPlugin from '@msm/plugin-resourcepack';
import worldgenPlugin from '@msm/plugin-worldgen';
import { builtInTargets } from '@msm/targets';
import {
  createTerrainWorld,
  sampleBiomes,
  sampleSlice,
  type TerrainWorld,
  type WorldgenFileMap,
} from '@msm/terrain';
import { describe, expect, it } from 'vitest';

const registry = new ElementKindRegistry();
for (const plugin of [resourcePackPlugin, datapackPlugin, worldgenPlugin]) {
  registerPlugin(registry, plugin);
}

const EXAMPLE_ID = 'example_world_crimson_isles';
const NETHER_BIOMES = [
  'minecraft:crimson_forest',
  'minecraft:soul_sand_valley',
  'minecraft:basalt_deltas',
];

/** The bundle's data files as the engine's project file map (as the app's `terrain/files.ts`). */
async function filesOf(bundle: ContentBundle, target: Target): Promise<WorldgenFileMap> {
  const folders = [...(target.worldgen.terrainPreview?.dataFolders ?? []), 'dimension'].sort(
    (a, b) => b.length - a.length,
  );
  const out: Record<string, Record<string, unknown>> = {};
  for (const entry of bundle.elements) {
    const kind = registry.get(entry.kind);
    if (kind === undefined) continue;
    const element = createElement({ id: entry.id, kind: entry.kind, data: entry.data });
    for (const file of await kind.lower(element, target)) {
      const match = /^data\/([^/]+)\/(.+)\.json$/.exec(file.path);
      if (match === null) continue;
      const [, namespace, rest] = match as unknown as [string, string, string];
      const folder = folders.find((candidate) => rest.startsWith(`${candidate}/`));
      if (folder === undefined) continue;
      const contents =
        typeof file.contents === 'string' ? JSON.parse(file.contents) : file.contents;
      const files = out[folder] ?? {};
      files[`${namespace}:${rest.slice(folder.length + 1)}`] = contents;
      out[folder] = files;
    }
  }
  return out;
}

async function exampleBundle(target: Target): Promise<ContentBundle> {
  const example = worldExamples.find((entry) => entry.id === EXAMPLE_ID);
  if (example === undefined) throw new Error('no Crimson Isles');
  return (await example.build({
    namespace: 'demo',
    projectName: 'Worlds',
    target,
    values: {},
  })) as ContentBundle;
}

/** The World Type's `dimension` as the live map reads it, with no Minecraft files. */
async function worldOf(target: Target, dimension: string): Promise<TerrainWorld> {
  const bundle = await exampleBundle(target);
  const design = bundle.elements.find((entry) => entry.kind === 'msm:world_design');
  if (design === undefined) throw new Error('no design');
  const fact = target.worldgen.terrainPreview;
  return createTerrainWorld({
    files: { vanilla: null, project: await filesOf(bundle, target) },
    source: { preset: design.id, dimension },
    seed: 12345n,
    facts: { dataFolders: fact?.dataFolders ?? [], approximate: fact?.approximate ?? [] },
  });
}

describe.each(builtInTargets.map((bundle) => [bundle.target.id, bundle.target] as const))(
  'Crimson Isles (%s)',
  (_id, target) => {
    // The World designer is a fact of the target (`worldgen.designer`; ADR 0158 D9).
    const designer = target.worldgen.designer !== undefined;
    it("has an MCSuperMods Nether and Minecraft's End", async () => {
      const bundle = await exampleBundle(target);
      const design = bundle.elements.find((entry) => entry.kind === 'msm:world_design');
      const data = design?.data as { nether?: { kind: string }; end?: unknown } | undefined;
      expect(data?.nether?.kind).toBe('msm');
      expect(data?.end).toBeUndefined();
      expect(design?.notes).toContain('MCSuperMods Nether');
      expect(design?.notes).not.toContain('The Nether and the End are the vanilla ones.');
    });

    it.runIf(designer)(
      'draws its Nether without the Minecraft folder (B1030 S22)',
      async () => {
        const world = await worldOf(target, 'minecraft:the_nether');
        expect(world.unsupported()).toEqual([]);
        expect(world.biomesKnown).toBe(true);
        expect(world.generator).toBe('noise');
        const biomes = sampleBiomes(world, {
          x0: -1024,
          z0: -1024,
          width: 2048,
          depth: 2048,
          step: 32,
          y: 64,
        });
        const seen = new Set<string>();
        for (const cell of biomes.cells) seen.add(biomes.palette[cell] as string);
        expect([...seen].sort()).toEqual([...NETHER_BIOMES].sort());
        const slice = sampleSlice(world, {
          axis: 'x',
          at: 0,
          from: -128,
          to: 128,
          step: 4,
          yStep: 4,
        });
        expect(slice.palette).toEqual(
          expect.arrayContaining(['minecraft:netherrack', 'minecraft:lava']),
        );
      },
      60_000,
    );

    it.runIf(designer)(
      'draws its overworld without the Minecraft folder',
      async () => {
        const world = await worldOf(target, 'minecraft:overworld');
        expect(world.unsupported()).toEqual([]);
      },
      60_000,
    );
  },
);
