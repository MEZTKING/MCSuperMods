/**
 * A game's Paper settings (ADR 0134 D5, D10; B785) leave everything but the Paper plugin as it
 * was: every game type's library starter, built with its default answers and expanded as the app
 * does, lowers to the same data pack and resource pack files, byte for byte, with every Paper
 * setting on as with them off, plus one `msm/<ns>/paper/<game>.json` (`isPaperOnlyFile`). The
 * Fabric content jar, the Java eject and the vanilla data pack leave that file out without a word.
 */
import {
  createElement,
  createEmptyProject,
  ElementKindRegistry,
  expandProject,
  isPaperOnlyFile,
  type Project,
  registerPlugin,
  stableStringify,
  utf8,
} from '@msm/core';
import type { ContentBundle, Element, Json, OutputFile, Plugin } from '@msm/plugin-api';
import blocksItemsPlugin from '@msm/plugin-blocks-items';
import controlsPlugin from '@msm/plugin-controls';
import dataPackPlugin from '@msm/plugin-datapack';
import entitiesPlugin from '@msm/plugin-entities';
import gamesPlugin from '@msm/plugin-games';
import libraryPlugin, { libraryStarters } from '@msm/plugin-library';
import modelsAnimPlugin from '@msm/plugin-models-anim';
import resourcePackPlugin from '@msm/plugin-resourcepack';
import rulesPlugin from '@msm/plugin-rules';
import scriptingPlugin from '@msm/plugin-scripting';
import structuresPlugin from '@msm/plugin-structures';
import worldgenPlugin from '@msm/plugin-worldgen';
import { builtInTargets, defaultTargetId, type TargetBundle, targetById } from '@msm/targets';
import { unzipSync } from 'fflate';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import {
  createFabricContentJarExporter,
  createJavaProjectExporter,
  createMemorySink,
  createZipSink,
  dataPackExporter,
  ExportProblemCodes,
  runExport,
} from '../src/index';
import { indexesFor } from './helpers';

vi.setConfig({ testTimeout: 120_000 });

const PLUGINS: readonly Plugin[] = [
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
const registry = new ElementKindRegistry();
for (const plugin of PLUGINS) registerPlugin(registry, plugin);

const bundle = targetById(defaultTargetId) as TargetBundle;
const { target } = bundle;
/**
 * A target that ejects Java projects, for the eject's case: the default target does not always
 * have the generator (since the re-pin of B1210 the default has none until reserve B1220).
 */
const javaBundle = builtInTargets.find(
  (candidate) =>
    candidate.target.loadJavaProject !== undefined || candidate.target.javaProject !== undefined,
) as TargetBundle;
const NOW = '2026-12-06T00:00:00.000Z';
const meta = { msmVersion: '1.5.20', plugins: PLUGINS.map((plugin) => plugin.id) };
const runtimeJar = utf8.encode('PK stub msm_runtime jar for the Paper settings test');

type JsonRecord = { [key: string]: Json };
const isRecord = (value: Json | undefined): value is JsonRecord =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** The library's game type starters: every starter whose bundle holds an `msm:game`. */
const GAME_STARTERS = libraryStarters.filter((starter) => starter.game !== undefined);

async function starterBundle(id: string, namespace: string): Promise<ContentBundle> {
  const starter = libraryStarters.find((entry) => entry.id === id);
  if (starter === undefined) throw new Error(`no starter ${id}`);
  const values: Record<string, Json> = {};
  for (const parameter of starter.parameters ?? []) {
    if ('default' in parameter && parameter.default !== undefined) {
      values[parameter.id] = parameter.default as Json;
    }
  }
  return structuredClone(await starter.build({ namespace, projectName: id, target, values }));
}

/** Every Paper setting turned on in each game of `elements` (valid or not: lowering only). */
function withPaper(elements: ContentBundle['elements']): ContentBundle['elements'] {
  return elements.map((entry) => {
    if (entry.kind !== 'msm:game' || !isRecord(entry.data)) return entry;
    const data = structuredClone(entry.data);
    data.on_paper = { protect_blocks: true, no_death_screen: true, fresh_world: true };
    for (const mechanic of Array.isArray(data.mechanics) ? data.mechanics : []) {
      if (!isRecord(mechanic)) continue;
      if (mechanic.type === 'hearts') mechanic.on_paper = { real_time_ban: true };
      if (mechanic.type === 'kit_choice') mechanic.on_paper = { chest_menu: true };
      if (mechanic.type === 'shop' && Array.isArray(mechanic.shops)) {
        for (const shop of mechanic.shops) {
          if (isRecord(shop)) shop.on_paper = { chest_menu: true };
        }
      }
    }
    return { ...entry, data };
  });
}

function projectOf(name: string, elements: ContentBundle['elements']): Project {
  const project = createEmptyProject(name, { targets: [target.id], plugins: meta.plugins });
  const namespaces = new Map<string, Project['namespaces'][number]>();
  for (const entry of elements) {
    const namespace = entry.id.slice(0, entry.id.indexOf(':'));
    let found = namespaces.get(namespace);
    if (found === undefined) {
      found = { name: namespace, elements: [], assets: [] };
      namespaces.set(namespace, found);
    }
    found.elements.push(
      createElement({
        id: entry.id as Element['id'],
        kind: entry.kind,
        data: structuredClone(entry.data),
        now: () => NOW,
      }),
    );
  }
  project.namespaces.push(...namespaces.values());
  return project;
}

async function expanded(project: Project): Promise<Project> {
  return (await expandProject(project, PLUGINS, target)).project;
}

/** Every file the expanded project lowers to, by `<layer> <path>`: JSON as text, bytes as base64. */
async function loweredFiles(project: Project): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (const namespace of (await expanded(project)).namespaces) {
    for (const element of namespace.elements) {
      const kind = registry.get(element.kind);
      if (kind === undefined) throw new Error(`no kind ${element.kind}`);
      for (const file of (await kind.lower(element, target)) as OutputFile[]) {
        const text =
          file.contents instanceof Uint8Array
            ? Buffer.from(file.contents).toString('base64')
            : stableStringify(file.contents);
        const key = `${file.layer} ${file.path}`;
        out.set(key, file.merge === undefined ? text : `${out.get(key) ?? ''}${text}`);
      }
    }
  }
  return out;
}

const paperKeys = (files: Map<string, string>): string[] =>
  [...files.keys()].filter((key) => {
    const [layer, path] = key.split(' ') as [string, string];
    return isPaperOnlyFile({ layer, path });
  });

describe('Paper settings leave the other exports as they were (ADR 0134 D10, B785)', () => {
  it('covers every game type starter', () => {
    expect(GAME_STARTERS.length).toBeGreaterThanOrEqual(18);
  });

  it.each(GAME_STARTERS.map((starter) => [starter.id] as const))(
    '%s: the same pack files with every Paper setting on, plus its Paper file',
    async (id) => {
      const namespace = `paper_${id.replaceAll('-', '_')}`;
      const elements = (await starterBundle(id, namespace)).elements;
      const off = await loweredFiles(projectOf(id, elements));
      const on = await loweredFiles(projectOf(id, withPaper(elements)));
      expect(paperKeys(off)).toEqual([]);
      const games = elements.filter((entry) => entry.kind === 'msm:game');
      expect(paperKeys(on)).toEqual(
        games.map((game) => {
          const [ns, path] = game.id.split(':') as [string, string];
          return `msm msm/${ns}/paper/${path}.json`;
        }),
      );
      for (const key of paperKeys(on)) on.delete(key);
      expect(on).toEqual(off);
    },
  );

  describe('the exporters leave the Paper file out', () => {
    let plain: ContentBundle['elements'] = [];
    let elements: ContentBundle['elements'] = [];
    beforeAll(async () => {
      plain = (await starterBundle('lifesteal', 'paper_lifesteal')).elements;
      elements = withPaper(plain);
    });
    const input = async (list: ContentBundle['elements'], on: TargetBundle = bundle) => {
      const { schemaIndex, registries } = await indexesFor(on);
      return {
        project: await expanded(projectOf('lifesteal', list)),
        registry,
        target: on.target,
        schemaIndex,
        registries,
        readAsset: async (): Promise<Uint8Array> => new Uint8Array(),
        meta,
      };
    };

    it('the Fabric content jar', async () => {
      const sink = createZipSink();
      const report = await runExport({
        ...(await input(elements)),
        exporter: createFabricContentJarExporter({ loadRuntimeJar: async () => runtimeJar }),
        sink,
      });
      expect(report.ok).toBe(true);
      const entries = Object.keys(unzipSync(sink.finish()));
      expect(entries.some((path) => path.startsWith('data/paper_lifesteal/'))).toBe(true);
      expect(entries.filter((path) => path.includes('/paper/'))).toEqual([]);
    });

    it('the Java eject', async () => {
      const sink = createMemorySink();
      const report = await runExport({
        ...(await input(elements, javaBundle)),
        exporter: createJavaProjectExporter(),
        sink,
      });
      expect(report.ok).toBe(true);
      expect([...sink.files().keys()].filter((path) => path.includes('/paper/'))).toEqual([]);
    });

    it('the vanilla data pack, byte for byte and with no word about the file', async () => {
      const exportPack = async (list: ContentBundle['elements']) => {
        const sink = createMemorySink();
        const report = await runExport({
          ...(await input(list)),
          exporter: dataPackExporter,
          sink,
        });
        return { report, files: sink.files() };
      };
      const on = await exportPack(elements);
      const off = await exportPack(plain);
      expect(on.report.ok).toBe(true);
      expect(on.files).toEqual(off.files);
      expect(on.report.problems).toEqual(off.report.problems);
      expect(
        on.report.problems.filter(
          (problem) =>
            problem.code === ExportProblemCodes.layerSkipped && problem.message.includes(' msm '),
        ),
      ).toEqual([]);
    });
  });
});
