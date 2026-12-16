/**
 * The NeoForge content jars of the parity fixtures with the real runtime (ADR 0159 D4, B1413),
 * for `engine-mod/parity/neoforge`'s parity runs, the NeoForge counterpart of the sample golden
 * tests' `MSM_<SAMPLE>_OUT` jars that CI's Fabric parity steps load.
 *
 * With `MSM_NEOFORGE_RUNTIME_JAR` (a built NeoForge `msm_runtime` jar, `engine-mod/neoforge/build/libs/`)
 * and `MSM_NEOFORGE_PARITY_OUT` (a folder), for the selected target (`MSM_TARGET_ID`, which must
 * have NeoForge facts), every sample fixture with content-jar parity GameTests is exported by
 * `@msm/exporters/neoforge-content-jar` as the app exports it (the project loaded and expanded,
 * the runtime nested, GeckoLib's NeoForge jar nested from `MSM_NEOFORGE_GECKOLIB_JAR` where a mob
 * needs it) into `<out>/<jar>`, with the same file names as the Fabric jars of CI's parity steps.
 * The community games go in as one jar a game (`<namespace>.jar`), with the game night once more
 * with its main lobby chosen by the menu (`<namespace>_menu.jar`), and `community-games.txt`
 * (one line a run: the jar's name and the parity tests' prefix). Without the variables the test
 * is skipped.
 */
import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ElementKindRegistry, expandProject, loadProject, registerPlugin, utf8 } from '@msm/core';
import type { Exporter, Json, Plugin, Project } from '@msm/plugin-api';
import blocksItemsPlugin from '@msm/plugin-blocks-items';
import controlsPlugin from '@msm/plugin-controls';
import dataPackPlugin from '@msm/plugin-datapack';
import entitiesPlugin from '@msm/plugin-entities';
import gamesPlugin from '@msm/plugin-games';
import modelsAnimPlugin from '@msm/plugin-models-anim';
import resourcePackPlugin from '@msm/plugin-resourcepack';
import rulesPlugin from '@msm/plugin-rules';
import scriptingPlugin from '@msm/plugin-scripting';
import structuresPlugin from '@msm/plugin-structures';
import worldgenPlugin from '@msm/plugin-worldgen';
import type { TargetBundle } from '@msm/targets';
import { unzipSync } from 'fflate';
import { expect, it } from 'vitest';
import { createZipSink, runExport } from '../src/index';
import {
  createNeoForgeContentJarExporter,
  neoforgeLeftOut,
} from '../src/neoforge-content-jar/index';
import { indexesFor } from './helpers';
import { fixtureFs, repoRoot, typescriptTranspile } from './sample-java';
import { selectedTarget } from './selected-target';

const PLUGINS: Plugin[] = [
  resourcePackPlugin,
  dataPackPlugin,
  worldgenPlugin,
  structuresPlugin,
  blocksItemsPlugin,
  modelsAnimPlugin,
  entitiesPlugin,
  scriptingPlugin,
  rulesPlugin,
  controlsPlugin,
  gamesPlugin,
];
const registry = new ElementKindRegistry();
for (const plugin of PLUGINS) registerPlugin(registry, plugin);

const samplesRoot = join(repoRoot, 'fixtures');

type JsonRecord = { [key: string]: Json };

/**
 * The fixtures whose parity GameTests run on a content jar, and each jar's file name: the names
 * CI's Fabric parity steps give the same fixtures' Fabric jars.
 */
const PARITY_SAMPLES: readonly (readonly [folder: string, jar: string])[] = [
  ['sample-mod', 'msm_sample_mod.jar'],
  ['sample-mob', 'msm_sample_mob.jar'],
  ['sample-creatures', 'msm_sample_creatures.jar'],
  ['sample-machines', 'msm_sample_machines.jar'],
  ['sample-portals', 'msm_sample_portals.jar'],
  ['sample-particles', 'msm_sample_particles.jar'],
  ['sample-rules', 'msm_sample_rules.jar'],
  ['sample-vehicles', 'msm_sample_vehicles.jar'],
  ['sample-vanilla-blocks', 'msm_sample_vanilla_blocks.jar'],
  ['sample-villagers-and-fluids', 'msm_sample_villagers.jar'],
  ['sample-plants-and-storage', 'msm_sample_plants.jar'],
  ['sample-mobs-and-commands', 'msm_sample_mobs.jar'],
  ['sample-game-modes', 'msm_sample_game_modes.jar'],
  ['sample-script', 'msm_sample_script.jar'],
  ['sample-client', 'msm_sample_client.jar'],
  ['sample-rules-paper', 'msm_sample_rules_paper.jar'],
];

/** The `version` of `META-INF/neoforge.mods.toml`'s first mod inside a NeoForge mod jar. */
function neoforgeModVersion(jar: Uint8Array): string {
  const files = unzipSync(jar, { filter: (file) => file.name === 'META-INF/neoforge.mods.toml' });
  const toml = files['META-INF/neoforge.mods.toml'];
  if (toml === undefined)
    throw new Error('The NeoForge runtime jar has no META-INF/neoforge.mods.toml');
  const version = /^version\s*=\s*"([^"]+)"/m.exec(utf8.decode(toml))?.[1];
  if (version === undefined)
    throw new Error('The NeoForge runtime neoforge.mods.toml has no version');
  return version;
}

/** Loads and expands a fixture project as the app does before an export. */
async function expandedProject(folder: string, bundle: TargetBundle): Promise<Project> {
  const loaded = await loadProject(fixtureFs(join(samplesRoot, ...folder.split('/'))), registry);
  expect(loaded.problems).toEqual([]);
  const { project, problems } = await expandProject(loaded.project, PLUGINS, bundle.target);
  expect(problems).toEqual([]);
  return project;
}

/** The community games' project folders, `sample-community-games/<game>`, sorted. */
async function communityGames(): Promise<string[]> {
  const root = join(samplesRoot, 'sample-community-games');
  const found: string[] = [];
  for (const name of (await readdir(root)).sort()) {
    const has = await stat(join(root, name, 'msm.project.json')).then(
      () => true,
      () => false,
    );
    if (has) found.push(`sample-community-games/${name}`);
  }
  return found;
}

const runtimeJarPath = process.env.MSM_NEOFORGE_RUNTIME_JAR;
const outDir = process.env.MSM_NEOFORGE_PARITY_OUT;

it.runIf(runtimeJarPath !== undefined && outDir !== undefined)(
  'writes the NeoForge content jars of the parity fixtures with the real runtime',
  async () => {
    const bundle = selectedTarget();
    const target = bundle.target;
    if (target.neoforge === undefined) throw new Error(`${target.id} has no NeoForge facts`);
    const out = outDir as string;
    await mkdir(out, { recursive: true });
    const runtimeJar = new Uint8Array(await readFile(runtimeJarPath as string));
    const runtimeVersion = neoforgeModVersion(runtimeJar);
    const geckolibPath = process.env.MSM_NEOFORGE_GECKOLIB_JAR;
    const geckolibJar =
      geckolibPath === undefined ? undefined : new Uint8Array(await readFile(geckolibPath));
    const { schemaIndex, registries } = await indexesFor(bundle);

    const exportTo = async (project: Project, fs: ReturnType<typeof fixtureFs>, jar: string) => {
      const sink = createZipSink();
      const leftOut = await neoforgeLeftOut({ project, kinds: registry, target });
      const exporter: Exporter = createNeoForgeContentJarExporter({
        loadRuntimeJar: async () => runtimeJar,
        loadGeckolibJar: async () => geckolibJar,
        transpileScript: typescriptTranspile,
        runtimeVersion,
        leftOut,
      });
      const report = await runExport({
        project,
        registry,
        target,
        schemaIndex,
        registries,
        exporter,
        sink,
        readAsset: (namespace, path) => fs.readFile(`assets/${namespace}/${path}`),
        meta: { msmVersion: runtimeVersion, plugins: PLUGINS.map((plugin) => plugin.id) },
      });
      expect(
        report.problems.filter((problem) => problem.severity === 'error'),
        jar,
      ).toEqual([]);
      const bytes = sink.finish();
      expect(unzipSync(bytes)[`META-INF/jarjar/msm_runtime-${runtimeVersion}.jar`], jar).toEqual(
        runtimeJar,
      );
      await writeFile(join(out, jar), bytes);
    };

    for (const [folder, jar] of PARITY_SAMPLES) {
      await exportTo(
        await expandedProject(folder, bundle),
        fixtureFs(join(samplesRoot, folder)),
        jar,
      );
    }

    const lines: string[] = [];
    for (const folder of await communityGames()) {
      const project = await expandedProject(folder, bundle);
      const namespace = project.namespaces.find((ns) => ns.name !== 'minecraft')?.name;
      if (namespace === undefined) throw new Error(`${folder} has no namespace`);
      const tests = (folder.split('/')[1] as string).replaceAll('-', '_');
      const fs = fixtureFs(join(samplesRoot, folder));
      await exportTo(project, fs, `${namespace}.jar`);
      lines.push(`${namespace} ${tests}`);
      if (project.namespaces.some((ns) => ns.elements.some((e) => e.kind === 'msm:main_lobby'))) {
        // The game night once more with its main lobby chosen by the menu (B891), as the Fabric
        // golden test writes it for the menu's parity test.
        const loaded = await loadProject(fs, registry);
        for (const element of loaded.project.namespaces.flatMap((ns) => ns.elements)) {
          if (element.kind === 'msm:main_lobby') (element.data as JsonRecord).choose = 'menu';
        }
        const menu = await expandProject(loaded.project, PLUGINS, target);
        expect(menu.problems).toEqual([]);
        await exportTo(menu.project, fs, `${namespace}_menu.jar`);
        lines.push(`${namespace}_menu menu_night`);
      }
    }
    expect(lines.length).toBeGreaterThan(19);
    await writeFile(join(out, 'community-games.txt'), `${lines.join('\n')}\n`);
  },
  600_000,
);
