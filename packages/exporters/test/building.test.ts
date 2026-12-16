/**
 * A project with a copied building (`msm:building`, ADR 0145 D2, A3; B1121) on every built-in
 * target, through the real pipeline: saved and loaded back unchanged, expanded by the plugin's
 * expander (the pieces' entry counts on the lowered copy, never in the saved project), exported as
 * a vanilla data pack with no error or warning (its functions through the offline function
 * checker), and exported whole by the plugin's building exporters.
 */
import { readFile } from 'node:fs/promises';
import {
  createElement,
  createEmptyProject,
  createMemoryFileSystem,
  ElementKindRegistry,
  expandProject,
  loadProject,
  registerPlugin,
  saveProject,
  utf8,
} from '@msm/core';
import type { Element, Exporter, Json, Problem, Project } from '@msm/plugin-api';
import dataPackPlugin from '@msm/plugin-datapack';
import structuresPlugin, {
  BUILDING_KIND,
  loadBuilding,
  STRUCTURE_TEMPLATE_KIND,
} from '@msm/plugin-structures';
import { readSchem } from '@msm/plugin-structures/formats';
import { createRegistryIndex, validateJson } from '@msm/schemas';
import { createMcfunctionService } from '@msm/schemas/mcfunction';
import { builtInTargets, readVendoredJson } from '@msm/targets';
import { unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { createMemorySink, createZipSink, dataPackExporter, runExport } from '../src/index';
import { indexesFor } from './helpers';

const NOW = '2026-12-09T12:00:00.000Z';
const PLUGINS = [dataPackPlugin, structuresPlugin];
const nodeReadFile = async (url: URL): Promise<Uint8Array> => new Uint8Array(await readFile(url));

function kindRegistry(): ElementKindRegistry {
  const registry = new ElementKindRegistry();
  for (const plugin of PLUGINS) registerPlugin(registry, plugin);
  return registry;
}

/** A dense piece: every block of a box of stone bricks, so the entry counts are real. */
function piece(size: [number, number, number]): Json {
  const blocks: Json[] = [];
  for (let y = 0; y < size[1]; y += 1) {
    for (let z = 0; z < size[2]; z += 1) {
      for (let x = 0; x < size[0]; x += 1) blocks.push([x, y, z, 0]);
    }
  }
  return { size, palette: ['minecraft:stone_bricks'], blocks };
}

/** Three pieces: 32,768 and 30,720 entries (a part each) and 64 (with the second). */
const PIECES: { path: string; offset: [number, number, number]; size: [number, number, number] }[] =
  [
    { path: 'keep/piece_0_0_0', offset: [0, 0, 0], size: [32, 32, 32] },
    { path: 'keep/piece_0_0_1', offset: [0, 0, 32], size: [32, 30, 32] },
    { path: 'keep/piece_1_0_0', offset: [32, 0, 0], size: [4, 4, 4] },
  ];

function buildingProject(targetId: string): Project {
  const project = createEmptyProject('Keep', {
    targets: [targetId],
    plugins: PLUGINS.map((plugin) => plugin.id),
  });
  project.namespaces.push({
    name: 'town',
    elements: [
      createElement({
        id: 'town:keep',
        kind: BUILDING_KIND,
        data: {
          size: [36, 32, 64],
          origin: [16, 0, 32],
          pieces: PIECES.map((entry) => ({
            structure: `town:${entry.path}`,
            offset: entry.offset,
          })),
          source: { type: 'file', file_name: 'keep.litematic', format: 'litematic' },
          replaced: [
            { from: 'create:cogwheel', to: 'minecraft:stone_bricks', count: 5, why: 'other_mod' },
          ],
        },
        now: () => NOW,
      }),
      ...PIECES.map((entry) =>
        createElement({
          id: `town:${entry.path}`,
          kind: STRUCTURE_TEMPLATE_KIND,
          data: piece(entry.size),
          now: () => NOW,
        }),
      ),
    ],
    assets: [],
  });
  return project;
}

const elementsOf = (project: Project): Element[] =>
  project.namespaces.flatMap((namespace) => namespace.elements);

describe.each(builtInTargets.map((bundle) => [bundle.target.id, bundle] as const))(
  'a building project (%s)',
  (_id, bundle) => {
    const { target } = bundle;
    const folder = target.folders.data.function;

    async function registriesFor(project: Project) {
      const vanilla = (await readVendoredJson(bundle, 'mcmetaRegistries', nodeReadFile)) as Record<
        string,
        string[]
      >;
      return createRegistryIndex({
        vanilla,
        project: {
          structure: elementsOf(project)
            .filter((element) => element.kind === STRUCTURE_TEMPLATE_KIND)
            .map((element) => element.id),
        },
      });
    }

    it('saves and loads back unchanged, in the building folder', async () => {
      const registry = kindRegistry();
      const fs = createMemoryFileSystem();
      const project = buildingProject(target.id);
      await saveProject(fs, project, registry);
      const text = utf8.decode(await fs.readFile('content/town/building/keep.json'));
      expect(text).toMatch(/^\{\n {2}"/);
      const loaded = await loadProject(fs, registry);
      expect(loaded.problems).toEqual([]);
      expect(elementsOf(loaded.project).map((element) => element.data)).toEqual(
        elementsOf(project).map((element) => element.data),
      );
    });

    it('is expanded with the pieces’ entry counts, validates, and passes its checks but the info', async () => {
      const project = buildingProject(target.id);
      const expansion = await expandProject(project, PLUGINS, target);
      expect(expansion.problems).toEqual([]);
      const saved = elementsOf(project)[0] as Element;
      const expanded = elementsOf(expansion.project)[0] as Element;
      expect((saved.data as Record<string, Json>).generated_entries).toBeUndefined();
      expect((expanded.data as Record<string, Json>).generated_entries).toEqual([
        32_768, 30_720, 64,
      ]);
      // The lowered copy is as valid as the saved one.
      const { schemaIndex } = await indexesFor(bundle);
      const registries = await registriesFor(project);
      const node = schemaIndex.resolveSchemaRef(kindRegistry().get(BUILDING_KIND)?.schema ?? '');
      expect(validateJson(saved.data as Json, node, { registries })).toEqual([]);
      expect(validateJson(expanded.data as Json, node, { registries })).toEqual([]);
      const found: Problem[] = [];
      for (const validator of structuresPlugin.contributes.validators ?? []) {
        found.push(
          ...(await validator.validate({
            elements: elementsOf(expansion.project),
            target,
            registry: registries,
          })),
        );
      }
      expect(found.map((problem) => [problem.severity, problem.code])).toEqual([
        ['info', 'buildings.blocks-replaced'],
      ]);
    });

    // Placing a building is a fact of the target (`placeTemplate`; ADR 0158 D9).
    const places = target.placeTemplate !== undefined;

    it.runIf(!places)(
      'says by name that the building cannot be lowered for this target',
      async () => {
        const project = buildingProject(target.id);
        const expansion = await expandProject(project, PLUGINS, target);
        const { schemaIndex } = await indexesFor(bundle);
        const report = await runExport({
          project: expansion.project,
          registry: kindRegistry(),
          target,
          schemaIndex,
          registries: await registriesFor(project),
          exporter: dataPackExporter,
          sink: createZipSink(),
          readAsset: async () => new Uint8Array(),
          meta: { msmVersion: '1.5.28', plugins: PLUGINS.map((plugin) => plugin.id) },
          validateText: async () => [],
        });
        expect(report.ok).toBe(false);
        expect(
          report.problems.filter((problem) => problem.severity === 'error').map((p) => p.code),
        ).toContain('lowering.failed');
        expect(report.problems.map((problem) => problem.message).join('\n')).toMatch(
          /has no place template facts \(plugin API 1\.45\.0\), so a building cannot be lowered for it/,
        );
      },
    );

    it.runIf(places)(
      'exports as a vanilla data pack with no error or warning, in two parts',
      async () => {
        const project = buildingProject(target.id);
        const expansion = await expandProject(project, PLUGINS, target);
        const { schemaIndex } = await indexesFor(bundle);
        const lazy = await loadBuilding();
        const ids = lazy.buildingGeneratedIds(elementsOf(expansion.project)[0] as Element, target);
        const [commands, blocks, vanilla] = await Promise.all([
          readVendoredJson(bundle, 'mcmetaCommands', nodeReadFile),
          readVendoredJson(bundle, 'mcmetaBlocks', nodeReadFile),
          readVendoredJson(bundle, 'mcmetaRegistries', nodeReadFile),
        ]);
        const mcfunction = await createMcfunctionService(
          { commands, blocks, registries: vanilla as Record<string, string[]> } as never,
          { mcVersion: target.mcVersion },
        );
        const checked: string[] = [];
        const sink = createZipSink();
        const report = await runExport({
          project: expansion.project,
          registry: kindRegistry(),
          target,
          schemaIndex,
          registries: await registriesFor(project),
          exporter: dataPackExporter,
          sink,
          readAsset: async () => new Uint8Array(),
          meta: { msmVersion: '1.5.28', plugins: PLUGINS.map((plugin) => plugin.id) },
          async validateText(file) {
            if (file.language !== 'mcfunction') return [];
            checked.push(file.path);
            const found = await mcfunction.check(
              utf8.decode(file.contents as Uint8Array).replace(/\n$/, ''),
              {
                uri: `file:///msm/${file.path}`,
                projectIds: {
                  function: ids.function,
                  objective: ids.objective,
                  structure: PIECES.map((entry) => `town:${entry.path}`),
                },
              },
            );
            return found.map(
              (problem): Problem => ({
                severity: problem.severity,
                code: problem.code,
                message: `line ${problem.line + 1}: ${problem.message}`,
                file: file.path,
              }),
            );
          },
        });
        expect(report.problems.filter((problem) => problem.severity !== 'info')).toEqual([]);
        expect(report.ok).toBe(true);
        const entries = unzipSync(sink.finish());
        const functions = Object.keys(entries)
          .filter((path) => path.endsWith('.mcfunction'))
          .sort();
        // The entry, two parts and the last step, plain and three turns.
        expect(functions).toEqual(
          ['', '/turned_180', '/turned_270', '/turned_90']
            .flatMap((turn) => [
              `data/town/${folder}/build/keep${turn}.mcfunction`,
              `data/town/${folder}/build/keep${turn}/part_2.mcfunction`,
              `data/town/${folder}/build/keep${turn}/part_3.mcfunction`,
              `data/town/${folder}/build/keep${turn}/part_4.mcfunction`,
            ])
            .sort(),
        );
        expect(checked.sort()).toEqual(functions);
        expect(
          functions.map((path) => `town:${path.slice(`data/town/${folder}/`.length, -11)}`),
        ).toEqual(ids.function);
        // The entry keeps the spot and places nothing (B1130b); the first part places.
        const entry = utf8.decode(
          entries[`data/town/${folder}/build/keep.mcfunction`] as Uint8Array,
        );
        expect(entry).not.toContain('place template');
        const first = utf8.decode(
          entries[`data/town/${folder}/build/keep/part_2.mcfunction`] as Uint8Array,
        );
        expect(first).toContain('run place template town:keep/piece_0_0_0 ~-16 ~ ~-32\n');
        expect(first).not.toContain('piece_0_0_1');
        const second = utf8.decode(
          entries[`data/town/${folder}/build/keep/part_3.mcfunction`] as Uint8Array,
        );
        expect(second).toContain('run place template town:keep/piece_0_0_1 ~-16 ~ ~\n');
        expect(second).toContain('run place template town:keep/piece_1_0_0 ~16 ~ ~-32\n');
        // The pieces are in the pack as ordinary structure files.
        for (const part of PIECES) {
          expect(
            entries[`data/town/${target.folders.data.structure}/${part.path}.nbt`],
          ).toBeDefined();
        }
      },
      120_000,
    );

    it.runIf(places)(
      'exports the whole building through the plugin’s exporter',
      async () => {
        const project = buildingProject(target.id);
        const expansion = await expandProject(project, PLUGINS, target);
        const { schemaIndex } = await indexesFor(bundle);
        const exporter = (structuresPlugin.contributes.exporters ?? []).find(
          (entry) => entry.id === 'building-sponge-schematic',
        ) as Exporter;
        const sink = createMemorySink();
        const report = await runExport({
          project: expansion.project,
          registry: kindRegistry(),
          target,
          schemaIndex,
          registries: await registriesFor(project),
          exporter,
          sink,
          readAsset: async () => new Uint8Array(),
          meta: { msmVersion: '1.5.28', plugins: PLUGINS.map((plugin) => plugin.id) },
          validateText: async () => [],
        });
        expect(report.problems.filter((problem) => problem.severity !== 'info')).toEqual([]);
        expect(report.ok).toBe(true);
        expect([...sink.files().keys()]).toEqual(['town/keep.schem']);
        const read = readSchem(sink.files().get('town/keep.schem') as Uint8Array);
        expect(read.problems).toEqual([]);
        expect(read.blocks?.size).toEqual([36, 32, 64]);
        expect(read.blocks?.palette).toEqual(['minecraft:stone_bricks']);
        expect((read.blocks?.blocks.length ?? 0) / 4).toBe(32_768 + 30_720 + 64);
      },
      120_000,
    );
  },
);
