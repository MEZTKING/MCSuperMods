/**
 * A project with a world design (`msm:world_design`, ADR 0139 D1; B922) on every built-in target:
 * saved and loaded back unchanged (sorted keys, 2-space), valid against its format with no
 * problem from the worldgen validators, and exported as a vanilla data pack and as a Fabric
 * content jar with no error or warning. The design lowers through the B922 stub (the Islands
 * flow's default files, B923 replaces it): the data pack holds its worldgen files and the
 * `#minecraft:normal` entry, the jar those and the World Type's English name.
 */
import { readFile } from 'node:fs/promises';
import {
  createElement,
  createEmptyProject,
  createMemoryFileSystem,
  ElementKindRegistry,
  loadProject,
  registerPlugin,
  saveProject,
  utf8,
} from '@msm/core';
import type { Element, Json, OutputFile, Project, TargetFacts } from '@msm/plugin-api';
import dataPackPlugin from '@msm/plugin-datapack';
import resourcePackPlugin from '@msm/plugin-resourcepack';
import worldgenPlugin, {
  WORLD_DESIGN_BLANK,
  WORLD_DESIGN_KIND_ID,
  worldgenValidators,
} from '@msm/plugin-worldgen';
import { createRegistryIndex, validateJson } from '@msm/schemas';
import { builtInTargets, readVendoredJson } from '@msm/targets';
import { unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import {
  createFabricContentJarExporter,
  createZipSink,
  dataPackExporter,
  runExport,
} from '../src/index';
import { indexesFor } from './helpers';

const NOW = '2026-12-06T12:00:00.000Z';
const PLUGINS = [dataPackPlugin, resourcePackPlugin, worldgenPlugin];
const runtimeJar = utf8.encode('PK fake msm_runtime jar bytes');

function kindRegistry(): ElementKindRegistry {
  const registry = new ElementKindRegistry();
  for (const plugin of PLUGINS) registerPlugin(registry, plugin);
  return registry;
}

/** A project holding one design, `islands:sunny_isles`, its name changed from Blank's. */
function designProject(targetId: string): Project {
  const project = createEmptyProject('Sunny Isles', {
    targets: [targetId],
    plugins: PLUGINS.map((plugin) => plugin.id),
  });
  const data = structuredClone(WORLD_DESIGN_BLANK) as Record<string, Json>;
  data.display_name = 'Sunny Isles';
  project.namespaces.push({
    name: 'islands',
    elements: [
      createElement({
        id: 'islands:sunny_isles',
        kind: WORLD_DESIGN_KIND_ID,
        data,
        now: () => NOW,
      }),
    ],
    assets: [],
  });
  return project;
}

/** The ids the design's lowering writes, by registry, as the app's session declares them. */
async function generatedIds(project: Project, target: TargetFacts) {
  const registry = kindRegistry();
  const ids: Record<string, string[]> = {};
  for (const namespace of project.namespaces) {
    for (const element of namespace.elements) {
      const kind = registry.get(element.kind);
      if (kind === undefined) throw new Error(`unknown kind ${element.kind}`);
      for (const file of (await kind.lower(element, target)) as OutputFile[]) {
        const match = new RegExp(
          `^data/([^/]+)/${target.folders.data.worldgen}/([^/]+)/(.+)\\.json$`,
        ).exec(file.path);
        if (match === null) continue;
        const key = `worldgen/${match[2]}`;
        ids[key] = [...(ids[key] ?? []), `${match[1]}:${match[3]}`];
      }
    }
  }
  return ids;
}

describe.each(builtInTargets.map((bundle) => [bundle.target.id, bundle] as const))(
  'a world design project (%s)',
  (_id, bundle) => {
    const { target } = bundle;
    // The World designer is a fact of the target (`worldgen.designer`; ADR 0158 D9).
    const designer = target.worldgen.designer !== undefined;

    async function context(project: Project) {
      const { schemaIndex } = await indexesFor(bundle);
      const vanilla = (await readVendoredJson(
        bundle,
        'mcmetaRegistries',
        async (url) => new Uint8Array(await readFile(url)),
      )) as Record<string, string[]>;
      const registries = createRegistryIndex({
        vanilla,
        project: await generatedIds(project, target),
      });
      return { schemaIndex, registries };
    }

    it('saves and loads back unchanged, with sorted keys and 2-space indents', async () => {
      const registry = kindRegistry();
      const fs = createMemoryFileSystem();
      const project = designProject(target.id);
      await saveProject(fs, project, registry);
      const text = utf8.decode(await fs.readFile('content/islands/world_design/sunny_isles.json'));
      expect(text).toMatch(/^\{\n {2}"/);
      const keys = Object.keys(JSON.parse(text) as object);
      expect(keys).toEqual([...keys].sort());
      const loaded = await loadProject(fs, registry);
      expect(loaded.problems).toEqual([]);
      const element = loaded.project.namespaces[0]?.elements[0] as Element;
      expect(element.kind).toBe(WORLD_DESIGN_KIND_ID);
      expect(element.data).toEqual(project.namespaces[0]?.elements[0]?.data);
    });

    it.runIf(designer)('validates with no problem and passes the worldgen validators', async () => {
      const project = designProject(target.id);
      const { schemaIndex, registries } = await context(project);
      const elements = project.namespaces.flatMap((namespace) => namespace.elements);
      for (const element of elements) {
        const node = schemaIndex.resolveSchemaRef(kindRegistry().get(element.kind)?.schema ?? '');
        expect(validateJson(element.data, node, { registries })).toEqual([]);
      }
      const found = (
        await Promise.all(
          worldgenValidators.map((validator) =>
            validator.validate({ elements, target, registry: registries }),
          ),
        )
      ).flat();
      expect(found.filter((problem) => problem.severity !== 'info')).toEqual([]);
    });

    it.runIf(designer)('exports as a vanilla data pack with no error or warning', async () => {
      const project = designProject(target.id);
      const { schemaIndex, registries } = await context(project);
      const sink = createZipSink();
      const report = await runExport({
        project,
        registry: kindRegistry(),
        target,
        schemaIndex,
        registries,
        exporter: dataPackExporter,
        sink,
        readAsset: async () => new Uint8Array(),
        meta: { msmVersion: '1.5.21', plugins: PLUGINS.map((plugin) => plugin.id) },
      });
      expect(report.problems.filter((problem) => problem.severity !== 'info')).toEqual([]);
      expect(report.ok).toBe(true);
      const entries = unzipSync(sink.finish());
      const worldgen = `data/islands/${target.folders.data.worldgen}`;
      expect(Object.keys(entries)).toEqual(
        expect.arrayContaining([
          `${worldgen}/world_preset/sunny_isles.json`,
          `${worldgen}/noise_settings/sunny_isles/terrain.json`,
          `data/minecraft/${target.folders.data.tags}/worldgen/world_preset/normal.json`,
        ]),
      );
      const tag = JSON.parse(
        utf8.decode(
          entries[
            `data/minecraft/${target.folders.data.tags}/worldgen/world_preset/normal.json`
          ] as Uint8Array,
        ),
      ) as Json;
      expect(tag).toEqual({ values: ['islands:sunny_isles'] });
      expect(Object.keys(entries).some((path) => path.startsWith('assets/'))).toBe(false);
    });

    it.runIf(designer)('exports as a Fabric content jar with no error or warning', async () => {
      const project = designProject(target.id);
      const { schemaIndex, registries } = await context(project);
      const sink = createZipSink();
      const report = await runExport({
        project,
        registry: kindRegistry(),
        target,
        schemaIndex,
        registries,
        exporter: createFabricContentJarExporter({ loadRuntimeJar: async () => runtimeJar }),
        sink,
        readAsset: async () => new Uint8Array(),
        meta: { msmVersion: '1.5.21', plugins: PLUGINS.map((plugin) => plugin.id) },
      });
      expect(report.problems.filter((problem) => problem.severity !== 'info')).toEqual([]);
      expect(report.ok).toBe(true);
      const entries = unzipSync(sink.finish());
      const worldgen = `data/islands/${target.folders.data.worldgen}`;
      expect(Object.keys(entries)).toEqual(
        expect.arrayContaining([
          `${worldgen}/world_preset/sunny_isles.json`,
          `${worldgen}/density_function/sunny_isles/final_density.json`,
          `${worldgen}/noise/sunny_isles/noise/land.json`,
        ]),
      );
      const lang = JSON.parse(
        utf8.decode(
          entries[`assets/islands/${target.folders.resource.lang}/en_us.json`] as Uint8Array,
        ),
      ) as Json;
      expect(lang).toEqual({ 'generator.islands.sunny_isles': 'Sunny Isles' });
    });
  },
);
