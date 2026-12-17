/**
 * The NeoForge content jar over the committed sample projects (ADR 0159 D5, B1409), on every
 * target with NeoForge facts:
 *
 * - NeoForge goldens: the sample mod's and the sample mob's jars, built with stand-in runtime and
 *   GeckoLib jars, have the SHA-256 recorded in `test/fixtures/<target id>/sample-mod-neoforge-
 *   jar.sha256` and `sample-mob-neoforge-jar.sha256`, the same in two time zones
 *   (`UPDATE_GOLDENS=1` rewrites them).
 * - The same bytes: for every `fixtures/sample-*` project, the NeoForge jar's `assets/`, `data/`
 *   and `msm/` files equal the Fabric jar's byte for byte, from one export, and each jar's other
 *   files are its loader's own.
 */
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { ElementKindRegistry, expandProject, loadProject, registerPlugin, utf8 } from '@msm/core';
import type { Exporter, ExporterInput, Plugin } from '@msm/plugin-api';
import bedrockPlugin from '@msm/plugin-bedrock';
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
import { describe, expect, it, vi } from 'vitest';
import { createFabricContentJarExporter, createZipSink, runExport } from '../src/index';
import { createNeoForgeContentJarExporter } from '../src/neoforge-content-jar/index';
import { indexesFor } from './helpers';
import { fixtureFs, repoRoot, typescriptTranspile } from './sample-java';
import { targetsWith } from './targets-with';

vi.setConfig({ testTimeout: 240_000 });

const update = process.env.UPDATE_GOLDENS === '1';
const fixturesRoot = join(repoRoot, 'packages', 'exporters', 'test', 'fixtures');
const samplesRoot = join(repoRoot, 'fixtures');
/** Two zones on opposite sides of the date line, so a local-time leak changes the bytes. */
const TIME_ZONES = ['Pacific/Kiritimati', 'America/Los_Angeles'] as const;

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
// The Bedrock kinds are read (the Bedrock sample holds them, B1433) but write nothing for Java,
// so the export's plugin list below stays as the goldens recorded it.
for (const plugin of [...PLUGINS, bedrockPlugin]) registerPlugin(registry, plugin);
const meta = { msmVersion: '1.5.40', plugins: PLUGINS.map((plugin) => plugin.id) };

const stubRuntimeJar = utf8.encode('PK stub NeoForge msm_runtime jar for the NeoForge goldens');
const stubFabricRuntimeJar = utf8.encode('PK stub Fabric msm_runtime jar for the same-bytes test');
const stubGeckolibJar = utf8.encode('PK stub GeckoLib jar for the NeoForge goldens');
const sha256 = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex');

/**
 * The folders both loaders' jars share byte for byte (ADR 0159 D5), less NeoForge's villager types
 * data map, the one data file only the NeoForge jar holds (ADR 0159 F7; B1493).
 */
const SHARED =
  /^(?!data\/neoforge\/data_maps\/worldgen\/biome\/villager_types\.json$)(?:assets|data|msm)\//;
/** Each loader's own files: its metadata, its nested jars and the export manifest. */
const FABRIC_OWN =
  /^(?:fabric\.mod\.json|META-INF\/jars\/[^/]+\.jar|msm\.export\.json|pack\.mcmeta)$/;
const NEOFORGE_OWN =
  /^(?:data\/neoforge\/data_maps\/worldgen\/biome\/villager_types\.json|META-INF\/neoforge\.mods\.toml|META-INF\/jarjar\/(?:metadata\.json|[^/]+\.jar)|msm\.export\.json|pack\.mcmeta)$/;

/** Every committed sample project: `fixtures/sample-*` folders with a project file, one level in. */
async function sampleProjects(): Promise<string[]> {
  const found: string[] = [];
  const has = async (folder: string): Promise<boolean> =>
    stat(join(folder, 'msm.project.json')).then(
      () => true,
      () => false,
    );
  for (const name of (await readdir(samplesRoot)).sort()) {
    if (!name.startsWith('sample-')) continue;
    const folder = join(samplesRoot, name);
    if (!(await stat(folder)).isDirectory()) continue;
    if (await has(folder)) {
      found.push(name);
      continue;
    }
    for (const inner of (await readdir(folder)).sort()) {
      if (await has(join(folder, inner))) found.push(`${name}/${inner}`);
    }
  }
  return found;
}

const SAMPLES = await sampleProjects();

/** Exports a sample with `exporter`; the project is expanded as the app expands it. */
async function exportSample(sample: string, bundle: TargetBundle, exporter: Exporter) {
  const fs = fixtureFs(join(samplesRoot, ...sample.split('/')));
  const loaded = await loadProject(fs, registry);
  expect(loaded.problems).toEqual([]);
  const { project } = await expandProject(loaded.project, PLUGINS, bundle.target);
  const { schemaIndex, registries } = await indexesFor(bundle);
  return runExport({
    project,
    registry,
    target: bundle.target,
    schemaIndex,
    registries,
    exporter,
    sink: createZipSink(),
    readAsset: (namespace, path) => fs.readFile(`assets/${namespace}/${path}`),
    meta,
  });
}

/** Runs `body` with `process.env.TZ` set to `zone`, restoring the previous value after. */
async function inTimeZone<T>(zone: string, body: () => Promise<T>): Promise<T> {
  const previous = process.env.TZ;
  process.env.TZ = zone;
  try {
    return await body();
  } finally {
    if (previous === undefined) delete process.env.TZ;
    else process.env.TZ = previous;
  }
}

const NEOFORGE_TARGETS = targetsWith((target) => target.neoforge);

it('finds the committed sample projects and the targets with NeoForge', () => {
  expect(SAMPLES).toContain('sample-mod');
  expect(SAMPLES).toContain('sample-mob');
  expect(SAMPLES.length).toBeGreaterThan(30);
  expect(NEOFORGE_TARGETS.length).toBeGreaterThan(0);
});

describe.each(NEOFORGE_TARGETS.map((bundle) => [bundle.target.id, bundle] as const))(
  'NeoForge content jar over the samples (%s)',
  (_id, bundle) => {
    describe.each(['sample-mod', 'sample-mob'])('%s golden', (sample) => {
      it('has the recorded SHA-256 in two time zones', async () => {
        const hashes: string[] = [];
        const offsets: number[] = [];
        for (const zone of TIME_ZONES) {
          await inTimeZone(zone, async () => {
            offsets.push(new Date(2000, 0, 1).getTimezoneOffset());
            const sink = createZipSink();
            const exporter = createNeoForgeContentJarExporter({
              loadRuntimeJar: async () => stubRuntimeJar,
              loadGeckolibJar: async () => stubGeckolibJar,
              transpileScript: typescriptTranspile,
            });
            const report = await exportSample(sample, bundle, {
              ...exporter,
              run: (input) => exporter.run({ ...input, sink }),
            });
            expect(report.problems.filter((problem) => problem.severity === 'error')).toEqual([]);
            hashes.push(sha256(sink.finish()));
          });
        }
        expect(new Set(offsets).size).toBe(TIME_ZONES.length);
        expect(new Set(hashes).size).toBe(1);
        const hashFile = join(fixturesRoot, bundle.target.id, `${sample}-neoforge-jar.sha256`);
        if (update) {
          await mkdir(dirname(hashFile), { recursive: true });
          await writeFile(hashFile, `${hashes[0]}\n`);
        }
        expect(hashes[0]).toBe((await readFile(hashFile, 'utf8')).trim());
      });
    });

    describe.each(SAMPLES)('%s', (sample) => {
      it("holds the Fabric jar's assets/, data/ and msm/ byte for byte", async () => {
        const fabricSink = createZipSink();
        const neoforgeSink = createZipSink();
        const options = {
          loadGeckolibJar: async () => stubGeckolibJar,
          transpileScript: typescriptTranspile,
        };
        const fabric = createFabricContentJarExporter({
          ...options,
          loadRuntimeJar: async () => stubFabricRuntimeJar,
        });
        const neoforge = createNeoForgeContentJarExporter({
          ...options,
          loadRuntimeJar: async () => stubRuntimeJar,
        });
        const both: Exporter = {
          id: 'test-both',
          displayName: 'Both content jars',
          layers: ['resourcepack', 'datapack', 'msm'],
          async run(input: ExporterInput) {
            await fabric.run({ ...input, sink: fabricSink, options: { separateRuntime: false } });
            await neoforge.run({
              ...input,
              sink: neoforgeSink,
              options: { separateRuntime: false },
            });
          },
        };
        const report = await exportSample(sample, bundle, both);
        // An older target refuses some samples' parts before either jar is built (the lowering's
        // `older-target.refused` and `lowering.failed`, the same for both loaders; ADR 0158 D9):
        // only the jars' own errors count here (B1417).
        const errors = report.problems.filter((problem) => problem.severity === 'error');
        if (bundle.target.support === 'older') {
          expect(errors.filter((problem) => problem.code.startsWith('export.'))).toEqual([]);
        } else {
          expect(errors).toEqual([]);
        }
        const fabricJar = unzipSync(fabricSink.finish());
        const neoforgeJar = unzipSync(neoforgeSink.finish());
        const shared = (jar: Record<string, Uint8Array>) =>
          Object.fromEntries(Object.entries(jar).filter(([path]) => SHARED.test(path)));
        const fabricShared = shared(fabricJar);
        // A sample the older target refused builds neither jar; the two stay alike (both empty).
        if (errors.length === 0) expect(Object.keys(fabricShared).length).toBeGreaterThan(0);
        expect(Object.keys(shared(neoforgeJar))).toEqual(Object.keys(fabricShared));
        for (const [path, bytes] of Object.entries(fabricShared)) {
          expect(sha256(neoforgeJar[path] as Uint8Array), path).toBe(sha256(bytes));
        }
        expect(neoforgeJar['pack.mcmeta']).toEqual(fabricJar['pack.mcmeta']);
        const own = (jar: Record<string, Uint8Array>) =>
          Object.keys(jar).filter((path) => !SHARED.test(path));
        expect(own(fabricJar).every((path) => FABRIC_OWN.test(path))).toBe(true);
        expect(own(neoforgeJar).every((path) => NEOFORGE_OWN.test(path))).toBe(true);
        // A sample with villager types (sample mobs and commands' fen) carries NeoForge's data map.
        const hasTypes = Object.keys(fabricShared).some((path) =>
          /^msm\/[^/]+\/villager_type\//.test(path),
        );
        expect('data/neoforge/data_maps/worldgen/biome/villager_types.json' in neoforgeJar).toBe(
          hasTypes,
        );
      });
    });
  },
);
