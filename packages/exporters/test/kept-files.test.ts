/**
 * Kept files (ADR 0151 D4 and D7): a project asset at `kept/<layer>/<path>` is written at
 * `<path>` of that layer, byte for byte, with no schema, in the vanilla packs (each run of a
 * combined export) and in the Fabric mod jar. Every file here is MSM's own made-up bytes.
 */
import type { Exporter, Problem, Project } from '@msm/plugin-api';
import { builtInTargets } from '@msm/targets';
import { unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { isKeptPath, KEPT_LAYERS, keptAssetPath, keptPlace } from '../src/assets';
import {
  assetOutputFiles,
  createFabricContentJarExporter,
  createMemorySink,
  createZipSink,
  dataPackExporter,
  resourcePackExporter,
  runExport,
} from '../src/index';
import { indexesFor, meta, project, raw, testRegistry } from './helpers';

const encoder = new TextEncoder();

/** MSM's own made-up bytes for each kept file: JSON with a comment, text, and raw bytes. */
const BYTES: Record<string, Uint8Array> = {
  'kept/datapack/data/made_up_mod/profiles/default.json': encoder.encode(
    '// made up by MSM\n{ "height": 4, }\n',
  ),
  'kept/datapack/LICENSE': encoder.encode('Made-up licence words for a test pack.\n'),
  'kept/datapack/old_overlay/data/ruby/functions/start.mcfunction': encoder.encode('say made up\n'),
  'kept/resourcepack/README.txt': encoder.encode('A made-up resource pack.\n'),
  'kept/resourcepack/assets/ruby/optifine/sky/world0/sky1.properties':
    encoder.encode('fade=made-up\n'),
  'kept/resourcepack/old_overlay/assets/ruby/models/item/gem.json': new Uint8Array([
    0xef, 0xbb, 0xbf, 0x7b, 0x7d, 0x00, 0xff,
  ]),
};

const readKept = async (_namespace: string, path: string): Promise<Uint8Array> => {
  const bytes = BYTES[path];
  if (bytes === undefined) throw new Error(`no made-up bytes for ${path}`);
  return bytes;
};

function keptProject(paths: string[] = Object.keys(BYTES)): Project {
  return project(
    [],
    paths.map((path) => ({ path, mediaType: 'application/octet-stream' })),
  );
}

const errors = (problems: Problem[]): Problem[] =>
  problems.filter((problem) => problem.severity === 'error');

describe('keptPlace', () => {
  it('names the layer and the path at its root', () => {
    expect(keptPlace('kept/datapack/data/made_up_mod/a.json')).toEqual({
      layer: 'datapack',
      path: 'data/made_up_mod/a.json',
    });
    expect(keptPlace('kept/resourcepack/LICENSE')).toEqual({
      layer: 'resourcepack',
      path: 'LICENSE',
    });
  });

  it('refuses another layer, an empty rest and an unsafe path', () => {
    expect(keptPlace('kept/msm/ruby/block/a.json')).toBeUndefined();
    expect(keptPlace('kept/otherpack/a.json')).toBeUndefined();
    expect(keptPlace('kept/datapack')).toBeUndefined();
    expect(keptPlace('kept/datapack/')).toBeUndefined();
    expect(keptPlace('kept/datapack/../escape.json')).toBeUndefined();
    expect(keptPlace('textures/block/a.png')).toBeUndefined();
  });

  it('is the inverse of keptAssetPath for both layers', () => {
    for (const layer of KEPT_LAYERS) {
      const path = keptAssetPath(layer, 'data/x/y.json');
      expect(isKeptPath(path)).toBe(true);
      expect(keptPlace(path)).toEqual({ layer, path: 'data/x/y.json' });
    }
  });
});

describe('assetOutputFiles with kept files', () => {
  it('writes each kept file at its own path in its own layer, byte for byte, with no schema', async () => {
    const { files, problems } = await assetOutputFiles(keptProject(), readKept);
    expect(problems).toEqual([]);
    expect(files.map((file) => [file.layer, file.path, file.schema, file.language]).sort()).toEqual(
      [
        ['datapack', 'LICENSE', undefined, undefined],
        ['datapack', 'data/made_up_mod/profiles/default.json', undefined, undefined],
        ['datapack', 'old_overlay/data/ruby/functions/start.mcfunction', undefined, undefined],
        ['resourcepack', 'README.txt', undefined, undefined],
        ['resourcepack', 'assets/ruby/optifine/sky/world0/sky1.properties', undefined, undefined],
        ['resourcepack', 'old_overlay/assets/ruby/models/item/gem.json', undefined, undefined],
      ].sort(),
    );
    for (const file of files) {
      const layer = file.layer === 'datapack' ? 'datapack' : 'resourcepack';
      expect(file.contents, file.path).toBe(BYTES[`kept/${layer}/${file.path}`]);
    }
  });

  it('leaves out a kept file that names no kept layer with an info', async () => {
    const { files, problems } = await assetOutputFiles(
      keptProject(['kept/msm/ruby/block/a.json', 'kept/LICENSE']),
      async () => new Uint8Array([1]),
    );
    expect(files).toEqual([]);
    expect(problems.map((problem) => [problem.severity, problem.code, problem.file])).toEqual([
      ['info', 'export.asset-skipped', 'kept/LICENSE'],
      ['info', 'export.asset-skipped', 'kept/msm/ruby/block/a.json'],
    ]);
  });

  it('refuses an unsafe kept path with an error', async () => {
    const { files, problems } = await assetOutputFiles(
      keptProject(['kept/datapack/../../escape.json']),
      async () => new Uint8Array([1]),
    );
    expect(files).toEqual([]);
    expect(problems.map((problem) => [problem.severity, problem.code])).toEqual([
      ['error', 'export.unsafe-path'],
    ]);
  });

  it('reports a kept file that cannot be read', async () => {
    const { files, problems } = await assetOutputFiles(
      keptProject(['kept/datapack/LICENSE']),
      async () => {
        throw new Error('gone');
      },
    );
    expect(files).toEqual([]);
    expect(problems.map((problem) => [problem.severity, problem.code])).toEqual([
      ['error', 'export.asset-read-failed'],
    ]);
  });
});

describe.each(builtInTargets.map((bundle) => [bundle.target.id, bundle] as const))(
  'kept files in runExport (%s)',
  (_id, bundle) => {
    async function exportWith(exporter: Exporter, p: Project = keptProject()) {
      const { schemaIndex, registries } = await indexesFor(bundle);
      const sink = createMemorySink();
      const report = await runExport({
        project: p,
        registry: testRegistry(),
        target: bundle.target,
        schemaIndex,
        registries,
        exporter,
        readAsset: readKept,
        meta,
        sink,
      });
      return { report, files: sink.files() };
    }

    it('writes the kept data files, root file and overlay folder into the data pack', async () => {
      const { report, files } = await exportWith(dataPackExporter);
      expect(errors(report.problems)).toEqual([]);
      expect(report.ok).toBe(true);
      for (const path of [
        'LICENSE',
        'data/made_up_mod/profiles/default.json',
        'old_overlay/data/ruby/functions/start.mcfunction',
      ])
        expect(files.get(path), path).toEqual(BYTES[`kept/datapack/${path}`]);
      expect(files.has('README.txt')).toBe(false);
      expect(files.has('pack.mcmeta')).toBe(true);
    });

    it('writes the kept resource files, root file and overlay folder into the resource pack', async () => {
      const { report, files } = await exportWith(resourcePackExporter);
      expect(errors(report.problems)).toEqual([]);
      expect(report.ok).toBe(true);
      for (const path of [
        'README.txt',
        'assets/ruby/optifine/sky/world0/sky1.properties',
        'old_overlay/assets/ruby/models/item/gem.json',
      ])
        expect(files.get(path), path).toEqual(BYTES[`kept/resourcepack/${path}`]);
      expect(files.has('LICENSE')).toBe(false);
    });

    it('carries the kept files below assets/ and data/ inside the Fabric mod jar', async () => {
      const { schemaIndex, registries } = await indexesFor(bundle);
      const sink = createZipSink();
      const report = await runExport({
        project: keptProject(),
        registry: testRegistry(),
        target: bundle.target,
        schemaIndex,
        registries,
        exporter: createFabricContentJarExporter({}),
        readAsset: readKept,
        meta,
        sink,
        options: { separateRuntime: true },
      });
      expect(errors(report.problems)).toEqual([]);
      expect(report.ok).toBe(true);
      const entries = unzipSync(sink.finish());
      expect(entries['data/made_up_mod/profiles/default.json']).toEqual(
        BYTES['kept/datapack/data/made_up_mod/profiles/default.json'],
      );
      expect(entries['assets/ruby/optifine/sky/world0/sky1.properties']).toEqual(
        BYTES['kept/resourcepack/assets/ruby/optifine/sky/world0/sky1.properties'],
      );
      // Root files and overlay folders are left out of a jar as pack.mcmeta is.
      for (const path of [
        'LICENSE',
        'README.txt',
        'old_overlay/data/ruby/functions/start.mcfunction',
      ])
        expect(entries[path], path).toBeUndefined();
      expect(report.problems.some((problem) => problem.code === 'export.outside-jar-folders')).toBe(
        true,
      );
    });

    it('stops at a kept file that meets a lowered file at the same layer and path', async () => {
      const p = keptProject(['kept/datapack/data/ruby/recipe/gem.json']);
      p.namespaces[0]?.elements.push(
        raw('ruby:gem', { path: 'data/ruby/recipe/gem.json', layer: 'datapack', json: {} }),
      );
      const { schemaIndex, registries } = await indexesFor(bundle);
      const sink = createMemorySink();
      const report = await runExport({
        project: p,
        registry: testRegistry(),
        target: bundle.target,
        schemaIndex,
        registries,
        exporter: dataPackExporter,
        readAsset: async () => encoder.encode('{}'),
        meta,
        sink,
      });
      expect(report.ok).toBe(false);
      expect(errors(report.problems).map((problem) => [problem.code, problem.file])).toEqual([
        ['export.conflict', 'data/ruby/recipe/gem.json'],
      ]);
      expect(sink.files().size).toBe(0);
    });

    it('stops at two namespaces keeping a file at the same layer and path', async () => {
      const p = keptProject(['kept/datapack/LICENSE']);
      p.namespaces.push({
        name: 'opal',
        elements: [],
        assets: [{ path: 'kept/datapack/LICENSE', mediaType: 'application/octet-stream' }],
      });
      const { report } = await exportWith(dataPackExporter, p);
      expect(report.ok).toBe(false);
      expect(errors(report.problems).map((problem) => [problem.code, problem.file])).toEqual([
        ['export.conflict', 'LICENSE'],
      ]);
    });
  },
);
