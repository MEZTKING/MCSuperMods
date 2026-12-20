/**
 * The `neoforge-content-jar` exporter (ADR 0159 D5, B1409): the `lowcodefml` jar's
 * `neoforge.mods.toml` from the facts, the jar-in-jar list and nested jars, the same `assets/`,
 * `data/` and `msm/` bytes as the Fabric jar from one export, the refusals in words (no NeoForge
 * build, no runtime jar, a mod id NeoForge does not take, GeckoLib), scripts, the pack settings'
 * filter and a made-up kind left out with its sentence. The runtime and GeckoLib jars are stand-ins.
 */
import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ElementKindRegistry, utf8 } from '@msm/core';
import type {
  Element,
  ElementKind,
  Exporter,
  ExporterInput,
  Json,
  NeoForgeFacts,
  OutputFile,
  Problem,
  Target,
} from '@msm/plugin-api';
import { unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import {
  createFabricContentJarExporter,
  createZipSink,
  ExportProblemCodes,
  nestedRuntimePath,
  runExport,
} from '../src/index';
import {
  createNeoForgeContentJarExporter,
  type NeoForgeContentJarOptions,
  type NeoForgeLeftOut,
  neoforgeLeftOut,
  neoforgeNotes,
} from '../src/neoforge-content-jar/index';
import {
  GECKOLIB_GROUP,
  JARJAR_METADATA_FILE,
  MSM_RUNTIME_GROUP,
  NEOFORGE_MODS_TOML_FILE,
  neoforgeModsToml,
  tomlString,
} from '../src/neoforge-content-jar/mods-toml';
import {
  NEOFORGE_VILLAGER_TYPES_FILE,
  villagerTypeDataMapEntries,
  villagerTypesDataMap,
} from '../src/neoforge-content-jar/villager-types';
import {
  element,
  fakeAsset,
  indexesFor,
  langKind,
  meta,
  modelKind,
  project,
  raw,
  rawKind,
  testRegistry,
} from './helpers';
import { repoRoot, typescriptTranspile } from './sample-java';
import { targetsWith, targetsWithout } from './targets-with';

const codes = (problems: Problem[]): string[] => problems.map((problem) => problem.code);
const runtimeJar = utf8.encode('PK fake NeoForge msm_runtime jar bytes');
const fabricRuntimeJar = utf8.encode('PK fake Fabric msm_runtime jar bytes');
const geckolibJar = utf8.encode('PK fake GeckoLib NeoForge jar bytes');
const sha256 = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex');

/** The nested runtime's path in a NeoForge jar. */
const nestedNeoForgeRuntimePath = (version: string): string =>
  `META-INF/jarjar/msm_runtime-${version}.jar`;

/** The folders a content jar shares with the other loader's, byte for byte (ADR 0159 D5). */
const SHARED = /^(?:assets|data|msm)\//;

const modelElement = element('test:model', 'ruby:block/ruby_block', {
  parent: 'minecraft:block/cube_all',
  textures: { all: 'ruby:block/ruby_block' },
});
const tag = raw('ruby:tag', {
  path: 'data/ruby/tags/item/gems.json',
  layer: 'datapack',
  json: { values: ['minecraft:diamond'] },
});
const definition = raw('ruby:def', {
  path: 'msm/ruby/block/ruby_block.json',
  layer: 'msm',
  json: { format: 1, type: 'block' },
});
const rendererEntity = (name: string, renderer: 'auto' | 'geckolib' | 'vanilla') =>
  raw(`ruby:entity_${name}`, {
    path: `msm/ruby/entity/${name}.json`,
    layer: 'msm',
    json: {
      format: 1,
      components: {
        'msm:animated_model': { model: 'ruby:entity/x', renderer, texture: 'ruby:entity/x' },
      },
    },
  });
const modJson = (fields: Record<string, Json> = {}) =>
  raw('ruby:mod', {
    path: 'fabric.mod.json',
    layer: 'msm',
    json: {
      authors: ['Ada', 'Grace'],
      depends: { fabricloader: '>=0.20.1' },
      description: 'Rubies, "quoted".',
      environment: '*',
      id: 'ruby_mod',
      license: 'MIT',
      name: 'Ruby Mod',
      schemaVersion: 1,
      version: '2.3.0',
      ...fields,
    },
  });
const filterMcmeta = raw('ruby:pack', {
  path: 'pack.mcmeta',
  layer: 'datapack',
  json: {
    filter: { block: [{ namespace: 'minecraft', path: 'recipe/stick.json' }] },
    pack: { description: 'x', pack_format: 1 },
  },
});

/** A made-up kind NeoForge cannot carry on a `beta` build, with a tag merged with others. */
const glowKind: ElementKind = {
  id: 'test:glow',
  schema: '::test::Glow',
  folder: 'glow',
  neoforgeLeftOut: (glow, facts) =>
    facts.neoforge === 'beta' && (glow.data as { glows?: boolean }).glows === true
      ? "NeoForge's test build for this version cannot make it glow yet."
      : undefined,
  lower(glow) {
    const path = glow.id.split(':')[1] as string;
    return [
      { path: `msm/ruby/glow/${path}.json`, contents: glow.data, layer: 'msm' },
      {
        path: 'data/ruby/tags/block/glowing.json',
        contents: { values: [glow.id] },
        layer: 'datapack',
        merge: 'tag',
      },
    ];
  },
};
/** A made-up kind every NeoForge jar leaves out, by a fixed sentence. */
const neverKind: ElementKind = {
  id: 'test:never',
  schema: '::test::Never',
  folder: 'never',
  neoforgeLeftOut: 'NeoForge cannot carry this made-up thing.',
  lower(never) {
    return [{ path: `msm/ruby/never/${never.id.split(':')[1]}.json`, contents: {}, layer: 'msm' }];
  },
};

/**
 * A made-up liquid kind with a NeoForge note where the target's NeoForge facts say a water-like
 * liquid looks like Minecraft's water (FX14); its element still goes in the jar.
 */
const pondKind: ElementKind = {
  id: 'test:pond',
  schema: '::test::Pond',
  folder: 'pond',
  neoforgeNote: (pond, _facts, neoforge) =>
    neoforge.vanillaFluidLooks === true && (pond.data as { like?: string }).like === 'water'
      ? "On NeoForge for this version this made-up liquid looks like Minecraft's water."
      : undefined,
  lower(pond) {
    return [{ path: `msm/ruby/pond/${pond.id.split(':')[1]}.json`, contents: {}, layer: 'msm' }];
  },
};

function leftOutRegistry(): ElementKindRegistry {
  const registry = new ElementKindRegistry();
  for (const kind of [modelKind, langKind, rawKind, glowKind, neverKind, pondKind]) {
    registry.register(kind);
  }
  return registry;
}

/** Runs the Fabric and NeoForge exporters over the same exported files, as one export. */
function bothLoaders(fabric: Exporter, neoforge: Exporter) {
  const fabricSink = createZipSink();
  const neoforgeSink = createZipSink();
  const exporter: Exporter = {
    id: 'test-both',
    displayName: 'Both content jars',
    layers: ['resourcepack', 'datapack', 'msm'],
    async run(input: ExporterInput) {
      await fabric.run({ ...input, sink: fabricSink, options: { separateRuntime: false } });
      await neoforge.run({ ...input, sink: neoforgeSink });
    },
  };
  return { exporter, fabric: () => fabricSink.finish(), neoforge: () => neoforgeSink.finish() };
}

/** The shared folders' entries of a jar. */
function shared(entries: Record<string, Uint8Array>): Record<string, Uint8Array> {
  return Object.fromEntries(Object.entries(entries).filter(([path]) => SHARED.test(path)));
}

describe.each(targetsWith((target) => target.neoforge).map((b) => [b.target.id, b] as const))(
  'NeoForge content jar (%s)',
  (_id, bundle) => {
    const { target } = bundle;
    let facts: NeoForgeFacts;

    async function exportJar(
      elements: Element[],
      factory: NeoForgeContentJarOptions = { loadRuntimeJar: async () => runtimeJar },
      options: Record<string, Json> = {},
      settings: { name?: string; target?: Target; registry?: ElementKindRegistry } = {},
    ) {
      facts ??= await (target.loadNeoForgeFacts as () => Promise<NeoForgeFacts>)();
      const { schemaIndex, registries } = await indexesFor(bundle);
      const sink = createZipSink();
      const report = await runExport({
        project: project(elements, [], settings.name ?? 'Ruby Pack'),
        registry: settings.registry ?? testRegistry(),
        target: settings.target ?? target,
        schemaIndex,
        registries,
        exporter: createNeoForgeContentJarExporter(factory),
        sink,
        readAsset: fakeAsset,
        meta,
        options,
      });
      const bytes = sink.finish();
      return { report, bytes, entries: report.ok ? unzipSync(bytes) : {} };
    }

    async function exportBoth(elements: Element[], name = 'Ruby Pack') {
      const { schemaIndex, registries } = await indexesFor(bundle);
      const both = bothLoaders(
        createFabricContentJarExporter({
          loadRuntimeJar: async () => fabricRuntimeJar,
          loadGeckolibJar: async () => geckolibJar,
          transpileScript: typescriptTranspile,
        }),
        createNeoForgeContentJarExporter({
          loadRuntimeJar: async () => runtimeJar,
          loadGeckolibJar: async () => geckolibJar,
          transpileScript: typescriptTranspile,
        }),
      );
      const report = await runExport({
        project: project(elements, [], name),
        registry: testRegistry(),
        target,
        schemaIndex,
        registries,
        exporter: both.exporter,
        sink: createZipSink(),
        readAsset: fakeAsset,
        meta,
      });
      expect(report.problems.filter((problem) => problem.severity === 'error')).toEqual([]);
      return { fabric: unzipSync(both.fabric()), neoforge: unzipSync(both.neoforge()) };
    }

    const text = (entries: Record<string, Uint8Array>, path: string): string =>
      utf8.decode(entries[path] as Uint8Array);

    it('declares its layers and the separate runtime option, as the Fabric jar does', () => {
      const exporter = createNeoForgeContentJarExporter();
      expect(exporter).toMatchObject({
        id: 'neoforge-content-jar',
        displayName: 'NeoForge mod jar',
        layers: ['resourcepack', 'datapack', 'msm'],
      });
      expect(exporter.options).toEqual(createFabricContentJarExporter().options);
    });

    it('lays out assets/, data/, msm/, neoforge.mods.toml and the nested runtime', async () => {
      const { report, entries } = await exportJar([modelElement, tag, definition]);
      expect(report.ok).toBe(true);
      const runtimePath = nestedNeoForgeRuntimePath(meta.msmVersion);
      expect(runtimePath).toBe(`META-INF/jarjar/msm_runtime-${meta.msmVersion}.jar`);
      expect(Object.keys(entries).sort()).toEqual(
        [
          `assets/ruby/${target.folders.resource.model}/block/ruby_block.json`,
          'data/ruby/tags/item/gems.json',
          'msm/ruby/block/ruby_block.json',
          NEOFORGE_MODS_TOML_FILE,
          JARJAR_METADATA_FILE,
          runtimePath,
          'msm.export.json',
        ].sort(),
      );
      expect(entries[runtimePath]).toEqual(runtimeJar);
      expect(entries['fabric.mod.json']).toBeUndefined();
      expect(JSON.parse(text(entries, JARJAR_METADATA_FILE))).toEqual({
        jars: [
          {
            identifier: { artifact: 'msm_runtime', group: MSM_RUNTIME_GROUP },
            isObfuscated: false,
            path: runtimePath,
            version: { artifactVersion: meta.msmVersion, range: `[${meta.msmVersion},)` },
          },
        ],
      });
      expect(JSON.parse(text(entries, 'msm.export.json'))).toMatchObject({
        exporter: 'neoforge-content-jar',
        fileCount: 6,
      });
    });

    it('writes a lowcodefml neoforge.mods.toml with the ranges from the facts (no mod element)', async () => {
      const { entries } = await exportJar([definition], undefined, {}, { name: 'Ruby-Pack' });
      expect(text(entries, NEOFORGE_MODS_TOML_FILE)).toBe(
        [
          'modLoader = "lowcodefml"',
          `loaderVersion = ${JSON.stringify(facts.modsToml.loaderVersion)}`,
          'license = "All Rights Reserved"',
          '',
          '[[mods]]',
          // Fabric's id is ruby-pack; NeoForge takes no "-", so a derived id has "_".
          'modId = "ruby_pack"',
          'version = "1.0.0"',
          'displayName = "Ruby-Pack"',
          '',
          '[[dependencies.ruby_pack]]',
          'modId = "neoforge"',
          'type = "required"',
          `versionRange = ${JSON.stringify(facts.modsToml.neoforge)}`,
          'ordering = "NONE"',
          'side = "BOTH"',
          '',
          '[[dependencies.ruby_pack]]',
          'modId = "minecraft"',
          'type = "required"',
          `versionRange = ${JSON.stringify(facts.modsToml.minecraft)}`,
          'ordering = "NONE"',
          'side = "BOTH"',
          '',
          '[[dependencies.ruby_pack]]',
          'modId = "msm_runtime"',
          'type = "required"',
          `versionRange = "[${meta.msmVersion},)"`,
          'ordering = "NONE"',
          'side = "BOTH"',
          '',
        ].join('\n'),
      );
    });

    it("takes the mod element's id, name, version, licence, description and authors", async () => {
      const { report, entries } = await exportJar([modJson(), definition]);
      expect(report.ok).toBe(true);
      const toml = text(entries, NEOFORGE_MODS_TOML_FILE);
      expect(toml).toContain('license = "MIT"\n');
      expect(toml).toContain(
        [
          'modId = "ruby_mod"',
          'version = "2.3.0"',
          'displayName = "Ruby Mod"',
          'authors = "Ada, Grace"',
          'description = "Rubies, \\"quoted\\"."',
        ].join('\n'),
      );
      expect(toml).toContain('[[dependencies.ruby_mod]]');
      expect(toml).not.toContain('fabric');
    });

    it('refuses in words a mod id NeoForge does not take, and writes nothing', async () => {
      const hyphen = await exportJar([modJson({ id: 'ruby-mod' }), definition]);
      expect(hyphen.report.ok).toBe(false);
      expect(hyphen.report.files).toEqual([]);
      expect(hyphen.report.problems).toContainEqual({
        severity: 'error',
        code: ExportProblemCodes.neoforgeBadModId,
        message:
          'NeoForge does not take the mod id "ruby-mod", so no NeoForge mod jar was built. Change the mod id, for example to "ruby_mod".',
      });
      const own = await exportJar([modJson({ id: 'neoforge' }), definition]);
      expect(codes(own.report.problems)).toContain(ExportProblemCodes.neoforgeBadModId);
      expect(own.report.files).toEqual([]);
    });

    it('refuses in words when the NeoForge runtime jar is missing, and writes nothing', async () => {
      for (const factory of [
        {},
        { loadRuntimeJar: async () => undefined },
        { loadRuntimeJar: async () => new Uint8Array() },
        {
          loadRuntimeJar: async (): Promise<Uint8Array> => {
            throw new Error('disk gone');
          },
        },
      ]) {
        const { report } = await exportJar([definition], factory);
        expect(report.ok).toBe(false);
        expect(report.files).toEqual([]);
        const problem = report.problems.find(
          (found) => found.code === ExportProblemCodes.neoforgeRuntimeMissing,
        );
        expect(problem?.message).toMatch(
          /^The NeoForge msm_runtime jar cannot be nested: .+\. Build the runtime, or choose "Separate runtime and GeckoLib \(for modpacks\)"\.$/,
        );
      }
    });

    it('leaves the runtime out with the separate runtime option, still depending on it', async () => {
      const { report, entries } = await exportJar([definition], {}, { separateRuntime: true });
      expect(report.ok).toBe(true);
      expect(Object.keys(entries).some((path) => path.startsWith('META-INF/jarjar/'))).toBe(false);
      expect(text(entries, NEOFORGE_MODS_TOML_FILE)).toContain('modId = "msm_runtime"');
    });

    it('nests GeckoLib from the facts where a mob needs it, and lists it', async () => {
      const { report, entries } = await exportJar([definition, rendererEntity('golem', 'auto')], {
        loadRuntimeJar: async () => runtimeJar,
        loadGeckolibJar: async () => geckolibJar,
      });
      expect(report.ok).toBe(true);
      const geckolib = facts.geckolib;
      if (geckolib === undefined) return;
      const path = `META-INF/jarjar/${geckolib.file.fileName}`;
      expect(entries[path]).toEqual(geckolibJar);
      const metadata = JSON.parse(text(entries, JARJAR_METADATA_FILE)) as {
        jars: { identifier: { group: string; artifact: string }; path: string }[];
      };
      expect(metadata.jars.map((jar) => jar.path)).toEqual([
        nestedNeoForgeRuntimePath(meta.msmVersion),
        path,
      ]);
      expect(metadata.jars[1]?.identifier).toEqual({
        artifact: geckolib.file.fileName.slice(0, -`-${geckolib.version}.jar`.length),
        group: GECKOLIB_GROUP,
      });
      expect(text(entries, NEOFORGE_MODS_TOML_FILE)).toContain(
        `modId = "${geckolib.modId}"\ntype = "required"\nversionRange = ${JSON.stringify(geckolib.dependency)}`,
      );
      const vanillaOnly = await exportJar([definition, rendererEntity('golem', 'vanilla')]);
      expect(text(vanillaOnly.entries, NEOFORGE_MODS_TOML_FILE)).not.toContain('geckolib');
      const missing = await exportJar([definition, rendererEntity('golem', 'geckolib')]);
      expect(codes(missing.report.problems)).toContain(ExportProblemCodes.geckolibMissing);
      expect(missing.report.files).toEqual([]);
    });

    it('says what a version whose GeckoLib has no NeoForge build does with each mob', async () => {
      const { geckolib: _left, ...withoutGeckolib } = facts;
      const noGeckolib: Target = {
        ...target,
        loadNeoForgeFacts: async () => withoutGeckolib,
      };
      const auto = await exportJar(
        [definition, rendererEntity('golem', 'auto')],
        undefined,
        {},
        {
          target: noGeckolib,
        },
      );
      expect(auto.report.ok).toBe(true);
      expect(codes(auto.report.problems)).toContain(ExportProblemCodes.entityVanillaRenderer);
      expect(text(auto.entries, NEOFORGE_MODS_TOML_FILE)).not.toContain('geckolib');
      const blocked = await exportJar(
        [rendererEntity('golem', 'geckolib')],
        undefined,
        {},
        {
          target: noGeckolib,
        },
      );
      expect(codes(blocked.report.problems)).toContain(ExportProblemCodes.noGeckolibTarget);
      expect(blocked.report.files).toEqual([]);
    });

    it('refuses in words when the facts cannot be loaded', async () => {
      const broken: Target = {
        ...target,
        loadNeoForgeFacts: () => Promise.reject(new Error('no file')),
      };
      const { report } = await exportJar([definition], undefined, {}, { target: broken });
      expect(report.files).toEqual([]);
      expect(report.problems).toContainEqual({
        severity: 'error',
        code: ExportProblemCodes.neoforgeNoTarget,
        message: `MCSuperMods could not read the NeoForge facts of Minecraft ${target.mcVersion} (no file), so no NeoForge mod jar can be built for it.`,
      });
    });

    it('transpiles scripts as the Fabric jar does, and needs a transpiler', async () => {
      const script = raw('ruby:script', {
        path: 'msm/ruby/script/hello.ts',
        layer: 'msm',
        text: 'const greeting: string = "hi";\n',
        language: 'typescript',
      });
      const { entries } = await exportJar([definition, script], {
        loadRuntimeJar: async () => runtimeJar,
        transpileScript: typescriptTranspile,
      });
      expect(entries['msm/ruby/script/hello.js']).toBeDefined();
      expect(entries['msm/ruby/script/hello.ts']).toBeUndefined();
      const none = await exportJar([definition, script]);
      expect(codes(none.report.problems)).toContain(ExportProblemCodes.transpilerMissing);
    });

    it('holds the same assets/, data/ and msm/ bytes and pack.mcmeta as the Fabric jar', async () => {
      const elements = [
        modelElement,
        tag,
        definition,
        filterMcmeta,
        rendererEntity('golem', 'auto'),
        raw('ruby:script', {
          path: 'msm/ruby/script/hello.ts',
          layer: 'msm',
          text: 'export const n: number = 1;\n',
          language: 'typescript',
        }),
      ];
      const { fabric, neoforge } = await exportBoth(elements);
      expect(Object.keys(shared(fabric)).length).toBeGreaterThan(3);
      expect(shared(neoforge)).toEqual(shared(fabric));
      expect(neoforge['pack.mcmeta']).toEqual(fabric['pack.mcmeta']);
      // A filter alone: the keeper tag carries the Fabric id in both jars.
      const filterOnly = await exportBoth([filterMcmeta], 'Ruby-Pack');
      expect(Object.keys(shared(filterOnly.neoforge))).toEqual([
        'data/ruby-pack/tags/block/msm_pack_filter.json',
      ]);
      expect(shared(filterOnly.neoforge)).toEqual(shared(filterOnly.fabric));
      expect(filterOnly.fabric[nestedRuntimePath(meta.msmVersion)]).toEqual(fabricRuntimeJar);
    });

    it('is deterministic', async () => {
      const first = await exportJar([modelElement, tag, definition, modJson()]);
      const second = await exportJar([modelElement, tag, definition, modJson()]);
      expect(sha256(first.bytes)).toBe(sha256(second.bytes));
    });

    it('leaves out a kind NeoForge cannot carry with its sentence, keeping merged files', async () => {
      const glow = element('test:glow', 'ruby:lamp', { glows: true });
      const dim = element('test:glow', 'ruby:dim', { glows: false });
      const never = element('test:never', 'ruby:thing', {});
      const elements = [definition, glow, dim, never];
      const found = await neoforgeLeftOut({
        project: project(elements),
        kinds: leftOutRegistry(),
        target,
      });
      const expected: NeoForgeLeftOut[] = [
        ...(target.neoforge === 'beta'
          ? [
              {
                elementId: 'ruby:lamp' as const,
                elementKind: 'test:glow',
                sentence: "NeoForge's test build for this version cannot make it glow yet.",
                files: [{ layer: 'msm' as const, path: 'msm/ruby/glow/lamp.json' }],
              },
            ]
          : []),
        {
          elementId: 'ruby:thing' as const,
          elementKind: 'test:never',
          sentence: 'NeoForge cannot carry this made-up thing.',
          files: [{ layer: 'msm' as const, path: 'msm/ruby/never/thing.json' }],
        },
      ];
      expect(found).toEqual(expected);
      const { report, entries } = await exportJar(
        elements,
        { loadRuntimeJar: async () => runtimeJar, leftOut: found },
        {},
        { registry: leftOutRegistry() },
      );
      expect(report.ok).toBe(true);
      expect(entries['msm/ruby/never/thing.json']).toBeUndefined();
      expect(entries['msm/ruby/glow/dim.json']).toBeDefined();
      expect(entries['msm/ruby/glow/lamp.json'] === undefined).toBe(target.neoforge === 'beta');
      expect(entries['data/ruby/tags/block/glowing.json']).toBeDefined();
      expect(
        report.problems.filter((problem) => problem.code === 'export.neoforge.left-out'),
      ).toEqual(
        expected.map((entry) => ({
          severity: 'warning',
          code: ExportProblemCodes.neoforgeLeftOut,
          elementId: entry.elementId,
          elementKind: entry.elementKind,
          message: entry.sentence,
        })),
      );
    });

    it('gives a kind’s note on an element it still carries, as info, the bytes unchanged (FX14)', async () => {
      facts ??= await (target.loadNeoForgeFacts as () => Promise<NeoForgeFacts>)();
      const pond = element('test:pond', 'ruby:pond', { like: 'water' });
      const still = element('test:pond', 'ruby:still', { like: 'none' });
      const elements = [definition, pond, still];
      const notes = await neoforgeNotes({
        project: project(elements),
        kinds: leftOutRegistry(),
        target,
      });
      const sentence =
        "On NeoForge for this version this made-up liquid looks like Minecraft's water.";
      expect(notes).toEqual(
        facts.vanillaFluidLooks === true
          ? [{ elementId: 'ruby:pond', elementKind: 'test:pond', sentence }]
          : [],
      );
      // Only the older target's NeoForge draws a water-like project liquid with Minecraft's look.
      expect(facts.vanillaFluidLooks === true).toBe(target.support === 'older');
      const settings = { registry: leftOutRegistry() };
      const plain = await exportJar(
        elements,
        { loadRuntimeJar: async () => runtimeJar },
        {},
        settings,
      );
      const noted = await exportJar(
        elements,
        {
          loadRuntimeJar: async () => runtimeJar,
          notes: [{ elementId: 'ruby:pond', elementKind: 'test:pond', sentence }],
        },
        {},
        settings,
      );
      expect(noted.report.ok).toBe(true);
      expect(noted.entries['msm/ruby/pond/pond.json']).toBeDefined();
      expect(sha256(noted.bytes)).toBe(sha256(plain.bytes));
      expect(
        noted.report.problems.filter((problem) => problem.code === 'export.neoforge.note'),
      ).toEqual([
        {
          severity: 'info',
          code: ExportProblemCodes.neoforgeNote,
          elementId: 'ruby:pond',
          elementKind: 'test:pond',
          message: sentence,
        },
      ]);
      expect(
        plain.report.problems.filter((problem) => problem.code === 'export.neoforge.note'),
      ).toEqual([]);
    });

    it("writes NeoForge's villager types data map for the project's types, the NeoForge jar's one own data file", async () => {
      const marsh = raw('ruby:vt_marsh', {
        path: 'msm/ruby/villager_type/marsh.json',
        layer: 'msm',
        json: { biomes: ['#ruby:wet', 'minecraft:mangrove_swamp'], format: 1 },
      });
      const { fabric, neoforge } = await exportBoth([definition, marsh]);
      expect(fabric[NEOFORGE_VILLAGER_TYPES_FILE]).toBeUndefined();
      expect(JSON.parse(text(neoforge, NEOFORGE_VILLAGER_TYPES_FILE))).toEqual({
        values: {
          '#ruby:wet': { villager_type: 'ruby:marsh' },
          'minecraft:mangrove_swamp': { villager_type: 'ruby:marsh' },
        },
      });
      const { [NEOFORGE_VILLAGER_TYPES_FILE]: _own, ...rest } = shared(neoforge);
      expect(rest).toEqual(shared(fabric));
      // Loaded after NeoForge, so its entries replace NeoForge's own for the same biomes.
      const toml = text(neoforge, NEOFORGE_MODS_TOML_FILE);
      expect(toml).toContain(
        [
          'modId = "neoforge"',
          'type = "required"',
          `versionRange = ${JSON.stringify(facts.modsToml.neoforge)}`,
          'ordering = "AFTER"',
        ].join('\n'),
      );
      expect(toml.match(/ordering = "AFTER"/g)).toHaveLength(1);
      // A project without villager types gets no data map.
      const plain = await exportBoth([definition]);
      expect(plain.neoforge[NEOFORGE_VILLAGER_TYPES_FILE]).toBeUndefined();
      expect(text(plain.neoforge, NEOFORGE_MODS_TOML_FILE)).not.toContain('ordering = "AFTER"');
    });

    it('finds nothing to leave out of a project of built-in-like kinds', async () => {
      expect(
        await neoforgeLeftOut({
          project: project([modelElement, tag, definition]),
          kinds: testRegistry(),
          target,
        }),
      ).toEqual([]);
    });
  },
);

describe.each(targetsWithout((target) => target.neoforge).map((b) => [b.target.id, b] as const))(
  'NeoForge content jar on a version without NeoForge (%s)',
  (_id, bundle) => {
    it('refuses in words and writes nothing', async () => {
      const { schemaIndex, registries } = await indexesFor(bundle);
      const report = await runExport({
        project: project([definition]),
        registry: testRegistry(),
        target: bundle.target,
        schemaIndex,
        registries,
        exporter: createNeoForgeContentJarExporter({ loadRuntimeJar: async () => runtimeJar }),
        sink: createZipSink(),
        readAsset: fakeAsset,
        meta,
      });
      expect(report.files).toEqual([]);
      expect(report.problems).toContainEqual({
        severity: 'error',
        code: ExportProblemCodes.neoforgeNoTarget,
        message: `NeoForge has no build for Minecraft ${bundle.target.mcVersion} yet, so no NeoForge mod jar can be built for it.`,
      });
    });
  },
);

describe('neoforge.mods.toml', () => {
  it('writes TOML basic strings for any text', () => {
    expect(tomlString('a "b" \\ c\nd\te')).toBe('"a \\"b\\" \\\\ c\\nd\\te"');
    expect(tomlString('del\u007f')).toBe('"del\\u007F"');
    expect(tomlString('lone \ud800')).toBe('"lone �"');
    expect(tomlString('Grüße')).toBe('"Grüße"');
  });

  it('writes optional fields only when present', () => {
    const toml = neoforgeModsToml({
      loaderVersion: '[1,)',
      licence: 'MIT',
      modId: 'made_up',
      version: '99.0',
      displayName: 'Made up',
      dependencies: [],
    });
    expect(toml).toBe(
      [
        'modLoader = "lowcodefml"',
        'loaderVersion = "[1,)"',
        'license = "MIT"',
        '',
        '[[mods]]',
        'modId = "made_up"',
        'version = "99.0"',
        'displayName = "Made up"',
        '',
      ].join('\n'),
    );
  });

  it('orders only the dependencies named in after', () => {
    const toml = neoforgeModsToml({
      loaderVersion: '[1,)',
      licence: 'MIT',
      modId: 'made_up',
      version: '99.0',
      displayName: 'Made up',
      dependencies: [
        ['neoforge', '[1,)'],
        ['minecraft', '[99.0,)'],
      ],
      after: ['neoforge'],
    });
    expect(toml.match(/ordering = "[A-Z]+"/g)).toEqual(['ordering = "AFTER"', 'ordering = "NONE"']);
  });
});

describe("NeoForge's villager types data map (ADR 0159 F7)", () => {
  const type = (path: string, biomes: unknown): OutputFile => ({
    path,
    contents: { biomes: biomes as Json, format: 1 },
    layer: 'msm',
  });

  it('follows the runtime: tags first with the earlier type last, then ids, the first type keeping an id', () => {
    const files: OutputFile[] = [
      type('msm/a/villager_type/zdupe.json', ['cherry_grove', 'minecraft:bamboo_jungle']),
      type('msm/a/villager_type/blossom.json', ['minecraft:cherry_grove', '#a:shared']),
      type('msm/a/villager_type/marsh.json', ['#a:marsh', '#a:shared']),
      type('msm/a/villager_type/lost.json', ['a:no_such_biome', '#a:no_such_tag']),
    ];
    expect(villagerTypeDataMapEntries(files)).toEqual([
      ['#a:marsh', 'a:marsh'],
      ['#a:no_such_tag', 'a:lost'],
      ['#a:shared', 'a:blossom'],
      ['minecraft:cherry_grove', 'a:blossom'],
      ['a:no_such_biome', 'a:lost'],
      ['minecraft:bamboo_jungle', 'a:zdupe'],
    ]);
  });

  it("leaves out minecraft's types, names that are not ids, other files and a project's own data map", () => {
    const bytes = new TextEncoder().encode('{"biomes":["Bad Name","a:ok",3],"format":1}');
    const files: OutputFile[] = [
      type('msm/minecraft/villager_type/plains.json', ['minecraft:desert']),
      { path: 'msm/a/villager_type/bytes.json', contents: bytes, layer: 'msm' },
      type('msm/a/villager_profession/smith.json', ['minecraft:desert']),
      type('data/a/villager_type/x.json', ['minecraft:desert']),
    ];
    expect(villagerTypeDataMapEntries(files)).toEqual([['a:ok', 'a:bytes']]);
    expect(villagerTypesDataMap([])).toBeUndefined();
    const own: OutputFile = { path: NEOFORGE_VILLAGER_TYPES_FILE, contents: {}, layer: 'datapack' };
    expect(villagerTypesDataMap([...files, own])).toBeUndefined();
  });

  it('writes the entries in their order, as JSON NeoForge reads', () => {
    const file = villagerTypesDataMap([
      type('msm/a/villager_type/marsh.json', ['minecraft:swamp', '#a:marsh']),
    ]) as OutputFile;
    expect(file.layer).toBe('datapack');
    expect(utf8.decode(file.contents as Uint8Array)).toBe(
      [
        '{',
        '  "values": {',
        '    "#a:marsh": {',
        '      "villager_type": "a:marsh"',
        '    },',
        '    "minecraft:swamp": {',
        '      "villager_type": "a:marsh"',
        '    }',
        '  }',
        '}',
        '',
      ].join('\n'),
    );
  });

  it("matches the GameTest mod's committed data map for its villager types", async () => {
    const root = join(repoRoot, 'engine-mod', 'src');
    const folder = join(root, 'gametest', 'resources', 'msm', 'msm_test', 'villager_type');
    const files: OutputFile[] = [];
    for (const name of (await readdir(folder)).sort()) {
      files.push({
        path: `msm/msm_test/villager_type/${name}`,
        contents: new Uint8Array(await readFile(join(folder, name))),
        layer: 'msm',
      });
    }
    const committed = await readFile(
      join(root, 'loader', 'neoforge', 'gametest-resources', NEOFORGE_VILLAGER_TYPES_FILE),
    );
    expect(utf8.decode((villagerTypesDataMap(files) as OutputFile).contents as Uint8Array)).toBe(
      utf8.decode(new Uint8Array(committed)),
    );
  });
});
