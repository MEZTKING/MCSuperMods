/**
 * The `paper-plugin` exporter (B786) on the committed sample projects, loaded and expanded as the
 * app does and exported through `runExport` against a stand-in Paper runtime jar (no Gradle):
 *
 * - each of the nineteen projects of `fixtures/sample-community-games` exports with nothing above
 *   info, and its jar carries its data pack under `msm_pack/` and an index for its namespace;
 * - `fixtures/sample-game-modes` is refused whole, naming its lucky block (a block of its own,
 *   ADR 0134 D4), and nothing is written; without the lucky block's elements it exports with the
 *   Rules warning and nothing else above info;
 * - a game with every Paper setting on (ADR 0134 D10, B785) carries its settings file, in the
 *   format `@msm/plugin-games` writes, and the index lists it.
 */
import { readdirSync } from 'node:fs';
import { readdir, readFile, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createElement,
  createEmptyProject,
  type DirEntry,
  ElementKindRegistry,
  expandProject,
  isPaperOnlyFile,
  loadProject,
  type ProjectFileSystem,
  registerPlugin,
  utf8,
} from '@msm/core';
import type { Element, Json, Plugin, Problem, Project } from '@msm/plugin-api';
import blocksItemsPlugin from '@msm/plugin-blocks-items';
import controlsPlugin from '@msm/plugin-controls';
import dataPackPlugin from '@msm/plugin-datapack';
import entitiesPlugin from '@msm/plugin-entities';
import gamesPlugin, { PAPER_SETTINGS_FORMAT, readPaperSettings } from '@msm/plugin-games';
import libraryPlugin, { libraryStarters } from '@msm/plugin-library';
import modelsAnimPlugin from '@msm/plugin-models-anim';
import resourcePackPlugin from '@msm/plugin-resourcepack';
import rulesPlugin from '@msm/plugin-rules';
import scriptingPlugin from '@msm/plugin-scripting';
import structuresPlugin from '@msm/plugin-structures';
import worldgenPlugin from '@msm/plugin-worldgen';
import type { TargetBundle } from '@msm/targets';
import { builtInTargets } from '@msm/targets';
import { unzipSync } from 'fflate';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import {
  createZipSink,
  ExportProblemCodes,
  type ModOnlyIds,
  modOnlyIdsOf,
  RUNTIME_REGISTRIES,
  runExport,
} from '../src/index';
import {
  createPaperPluginExporter,
  PAPER_INDEX_PATH,
  type PaperPluginOptions,
} from '../src/paper-plugin/index';
import { createZipBytes } from '../src/zip';
import { indexesFor } from './helpers';

vi.setConfig({ testTimeout: 120_000 });

const here = dirname(fileURLToPath(import.meta.url));
const fixtures = join(here, '..', '..', '..', 'fixtures');
const communityRoot = join(fixtures, 'sample-community-games');
const gameModesRoot = join(fixtures, 'sample-game-modes');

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

const bundle = builtInTargets.find((entry) => entry.target.paper !== undefined) as TargetBundle;
const { target } = bundle;
const meta = { msmVersion: '1.5.20', plugins: PLUGINS.map((plugin) => plugin.id) };

/** A stand-in Paper runtime jar: two classes and a manifest. */
const runtimeJar = createZipBytes(
  [
    'META-INF/MANIFEST.MF',
    'dev/mcsupermods/paper/MsmPaperBootstrap.class',
    'dev/mcsupermods/paper/MsmPaperPlugin.class',
  ].map((path) => ({ path, data: utf8.encode(`stand-in ${path}`) })),
);

/** A read-only file system over a fixture folder. */
function folderFs(root: string): ProjectFileSystem {
  const at = (path: string): string => join(root, ...path.split('/'));
  const readOnly = async (): Promise<never> => {
    throw new Error('The sample project is read-only in tests.');
  };
  return {
    readFile: async (path) => new Uint8Array(await readFile(at(path))),
    async readDir(path) {
      const entries = await readdir(at(path), { withFileTypes: true });
      return entries
        .filter((entry) => entry.isFile() || entry.isDirectory())
        .map(
          (entry): DirEntry => ({
            name: entry.name,
            kind: entry.isDirectory() ? 'directory' : 'file',
          }),
        );
    },
    async exists(path) {
      try {
        await stat(at(path));
        return true;
      } catch {
        return false;
      }
    },
    writeFile: readOnly,
    mkdirp: readOnly,
    remove: readOnly,
  };
}

async function loadFixture(root: string): Promise<{ project: Project; fs: ProjectFileSystem }> {
  const fs = folderFs(root);
  const { project, problems } = await loadProject(fs, registry);
  expect(problems).toEqual([]);
  return { project, fs };
}

/**
 * The mod-only ids as a host derives them: the ids of the elements whose kind registers in a
 * runtime registry, and a block's item.
 */
function modOnlyOf(project: Project): ModOnlyIds {
  const ids: Record<string, string[]> = {};
  for (const namespace of project.namespaces) {
    for (const element of namespace.elements) {
      const name = registry.get(element.kind)?.registry;
      if (name === undefined || !RUNTIME_REGISTRIES.includes(name)) continue;
      ids[name] = [...(ids[name] ?? []), element.id];
      if (name === 'block') ids.item = [...(ids.item ?? []), element.id];
    }
  }
  return modOnlyIdsOf(ids);
}

async function exportPaper(
  project: Project,
  fs: ProjectFileSystem,
  options: PaperPluginOptions = {},
): Promise<{ ok: boolean; problems: Problem[]; jar: Uint8Array; written: string[] }> {
  const expansion = await expandProject(project, PLUGINS, target);
  expect(expansion.problems).toEqual([]);
  const { schemaIndex } = await indexesFor(bundle);
  const sink = createZipSink();
  const report = await runExport({
    project: expansion.project,
    registry,
    target,
    schemaIndex,
    readAsset: (namespace, path) => fs.readFile(`assets/${namespace}/${path}`),
    meta,
    exporter: createPaperPluginExporter({
      loadPaperRuntimeJar: async () => runtimeJar,
      modOnly: modOnlyOf(project),
      ...options,
    }),
    sink,
  });
  return { ok: report.ok, problems: report.problems, jar: sink.finish(), written: report.files };
}

const aboveInfo = (problems: readonly Problem[]): Problem[] =>
  problems.filter((problem) => problem.severity !== 'info');

const COMMUNITY_GAMES = readdirSync(communityRoot, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort();

describe('the Paper plugin of the sample community games (B786)', () => {
  it('covers all nineteen projects', () => {
    expect(COMMUNITY_GAMES).toHaveLength(19);
  });

  it.each(COMMUNITY_GAMES.map((name) => [name] as const))(
    '%s exports with nothing above info',
    async (name) => {
      const { project, fs } = await loadFixture(join(communityRoot, name));
      const result = await exportPaper(project, fs);
      expect(aboveInfo(result.problems)).toEqual([]);
      expect(result.ok).toBe(true);
      const entries = unzipSync(result.jar);
      const paths = Object.keys(entries);
      const namespace = project.namespaces.find((entry) => entry.name !== 'minecraft')?.name;
      expect(paths.some((path) => path.startsWith(`msm_pack/data/${namespace}/function/`))).toBe(
        true,
      );
      expect(paths).toContain('msm_pack/pack.mcmeta');
      expect(paths).toContain('paper-plugin.yml');
      expect(paths.some((path) => path.endsWith('/'))).toBe(false);
      const index = JSON.parse(utf8.decode(entries[PAPER_INDEX_PATH] as Uint8Array));
      expect(index.namespaces).toContain(namespace);
      expect(index.pack).toBe('msm_pack');
      expect(index.minBuild).toBe(target.paper?.minBuild);
    },
  );
});

describe('the Paper plugin of sample-game-modes (B786)', () => {
  let project: Project;
  let fs: ProjectFileSystem;
  beforeAll(async () => {
    ({ project, fs } = await loadFixture(gameModesRoot));
  });

  it('is refused whole for its lucky block, named, and nothing is written', async () => {
    const result = await exportPaper(project, fs);
    expect(result.ok).toBe(false);
    expect(result.written).toEqual([]);
    const refusals = result.problems.filter(
      (problem) => problem.code === ExportProblemCodes.paperFabricOnly,
    );
    expect(refusals.length).toBeGreaterThan(0);
    expect(refusals.map((problem) => problem.message).join('\n')).toContain(
      'The block msm_sample_game_modes:lucky_block',
    );
    // Its rule book's events on the block are refused with it, never trimmed quietly.
    expect(
      aboveInfo(result.problems).every(
        (problem) =>
          problem.code === ExportProblemCodes.paperFabricOnly ||
          problem.code === ExportProblemCodes.paperRulesNotRun ||
          problem.code === ExportProblemCodes.paperResourcePackApart,
      ),
    ).toBe(true);
  });

  it('without the lucky block, exports with the Rules warning and nothing else above info', async () => {
    const lucky = (id: string): boolean => id.includes('lucky_block');
    const trimmed: Project = {
      ...project,
      namespaces: project.namespaces.map((namespace) => ({
        ...namespace,
        elements: namespace.elements.filter((element) => !lucky(element.id)),
        assets: namespace.assets.filter((asset) => !lucky(asset.path)),
      })),
    };
    const result = await exportPaper(trimmed, fs);
    expect(aboveInfo(result.problems).map((problem) => problem.code)).toEqual([
      ExportProblemCodes.paperRulesNotRun,
    ]);
    expect(result.ok).toBe(true);
    const entries = unzipSync(result.jar);
    const index = JSON.parse(utf8.decode(entries[PAPER_INDEX_PATH] as Uint8Array));
    // The function bridge's command stays: the runtime registers it at bootstrap.
    expect(index.commands).toEqual([
      expect.objectContaining({
        label: 'msm_signal_msm_sample_game_modes',
        runs: { signal: 'msm_sample_game_modes:msm_signal' },
      }),
    ]);
    expect(Object.keys(entries).some((path) => path.includes('/script/'))).toBe(false);
  });
});

describe('a game with Paper settings (ADR 0134 D10)', () => {
  it('carries its settings file, in the games plugin format, and lists it in the index', async () => {
    const starter = libraryStarters.find((entry) => entry.id === 'lifesteal');
    if (starter === undefined) throw new Error('no lifesteal starter');
    const values: Record<string, Json> = {};
    for (const parameter of starter.parameters ?? []) {
      if ('default' in parameter && parameter.default !== undefined) {
        values[parameter.id] = parameter.default as Json;
      }
    }
    const built = await starter.build({
      namespace: 'paper_lifesteal',
      projectName: 'lifesteal',
      target,
      values,
    });
    const project = createEmptyProject('Paper lifesteal', {
      targets: [target.id],
      plugins: meta.plugins,
    });
    const elements: Element[] = built.elements.map((entry) => {
      let data = structuredClone(entry.data) as Json;
      if (
        entry.kind === 'msm:game' &&
        typeof data === 'object' &&
        data !== null &&
        !Array.isArray(data)
      ) {
        data = { ...data, on_paper: { no_death_screen: true, protect_blocks: true } };
      }
      return createElement({
        id: entry.id as Element['id'],
        kind: entry.kind,
        data,
        now: () => '2026-12-06T00:00:00.000Z',
      });
    });
    project.namespaces.push({ name: 'paper_lifesteal', elements, assets: [] });
    const game = elements.find((element) => element.kind === 'msm:game') as Element;
    expect(
      readPaperSettings(game.data as Parameters<typeof readPaperSettings>[0]).noDeathScreen,
    ).toBe(true);

    const result = await exportPaper(project, folderFs(here));
    expect(aboveInfo(result.problems)).toEqual([]);
    const entries = unzipSync(result.jar);
    const index = JSON.parse(utf8.decode(entries[PAPER_INDEX_PATH] as Uint8Array));
    expect(index.games).toEqual([`msm/${game.id.replace(':', '/paper/')}.json`]);
    for (const path of index.games as string[]) {
      expect(isPaperOnlyFile({ layer: 'msm', path })).toBe(true);
      const settings = JSON.parse(utf8.decode(entries[path] as Uint8Array));
      expect(settings.format).toBe(PAPER_SETTINGS_FORMAT);
      expect(settings.no_death_screen).toBe(true);
    }
  });
});
