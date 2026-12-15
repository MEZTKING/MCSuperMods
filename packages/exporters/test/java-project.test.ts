/**
 * The `java-project` exporter (ADR 0033): layout, `fabric.mod.json`, determinism across runs
 * and time zones, the problems (no generator, no Fabric facts, missing wrapper, scripts not
 * ejected, generator failures, entities without GeckoLib) and a blank project. Uses the
 * test-local `test:raw` kind and the real generator of each built-in target.
 */
import { utf8 } from '@msm/core';
import type { Element, JavaProjectInput, Json, Problem, Target } from '@msm/plugin-api';
import { builtInTargets } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import {
  createJavaProjectExporter,
  createMemorySink,
  ExportProblemCodes,
  type GradleWrapper,
  JAVA_PROJECT_MOD_JSON,
  javaPackageFor,
  modClassNameFor,
  runExport,
  type ScriptTranspileResult,
} from '../src/index';
import { element, fakeAsset, indexesFor, meta, project, raw, testRegistry } from './helpers';

const codes = (problems: Problem[]): string[] => problems.map((problem) => problem.code);
const wrapper: GradleWrapper = {
  jar: utf8.encode('PK wrapper'),
  gradlew: '#!/bin/sh\n',
  gradlewBat: '@echo off\r\n',
};

const modelElement = element('test:model', 'ruby:block/ruby_block', {
  parent: 'minecraft:block/cube_all',
  textures: { all: 'ruby:block/ruby_block' },
});
const tag = raw('ruby:tag', {
  path: 'data/ruby/tags/item/gems.json',
  layer: 'datapack',
  json: { values: ['minecraft:diamond'] },
});
const packMcmeta = raw('ruby:pack', {
  path: 'pack.mcmeta',
  layer: 'datapack',
  json: { pack: { description: 'x', pack_format: 1 } },
});
const block = raw('ruby:block', {
  path: 'msm/ruby/block/ruby_block.json',
  layer: 'msm',
  json: {
    format: 1,
    components: { 'msm:on_interact': { event: 'ruby:shine' } },
    events: {
      'ruby:shine': {
        actions: [
          { type: 'play_sound', sound: 'minecraft:block.amethyst_block.chime' },
          { type: 'run_script', handler: 'ruby:glow' },
        ],
      },
    },
  },
});
const plainItem = raw('ruby:item', {
  path: 'msm/ruby/item/ruby.json',
  layer: 'msm',
  json: { format: 1, rarity: 'rare' },
});
const script = raw('ruby:script', {
  path: 'msm/ruby/script/glow.ts',
  layer: 'msm',
  language: 'typescript',
  text: 'import { msm } from "msm:runtime";\nmsm.actions.define("ruby:glow", () => {});\n',
});
const entity = raw('ruby:entity', {
  path: 'msm/ruby/entity/golem.json',
  layer: 'msm',
  json: {
    format: 1,
    category: 'creature',
    size: { width: 1, height: 2 },
    components: {
      'msm:animated_model': { model: 'ruby:entity/golem', texture: 'ruby:entity/golem' },
    },
  },
});
const modJson = raw('ruby:mod', {
  path: 'fabric.mod.json',
  layer: 'msm',
  json: {
    depends: { fabricloader: '>=0.20.1', msm_runtime: '>=0.4.0' },
    description: 'Costs $5.',
    environment: '*',
    id: 'ruby-mod',
    name: 'Ruby Mod',
    schemaVersion: 1,
    version: '2.3.0',
  },
});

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

describe('Java identifiers of the mod', () => {
  it('derives the package and the mod class', () => {
    expect(javaPackageFor('msm_sample_mod')).toBe('msm_sample_mod');
    expect(javaPackageFor('ruby-mod')).toBe('ruby_mod');
    expect(javaPackageFor('class')).toBe('mod_class');
    expect(javaPackageFor('9lives')).toBe('mod_9lives');
    expect(modClassNameFor('msm_sample_mod')).toBe('MsmSampleMod');
    expect(modClassNameFor('ruby')).toBe('RubyMod');
    expect(modClassNameFor('ruby-mod')).toBe('RubyMod');
    expect(modClassNameFor('9lives')).toBe('Mod9livesMod');
  });
});

describe.each(
  builtInTargets
    .filter((bundle) => bundle.target.loadJavaProject !== undefined)
    .map((bundle) => [bundle.target.id, bundle] as const),
)('java project (%s)', (_id, bundle) => {
  const { target } = bundle;

  async function eject(
    elements: Element[],
    options: {
      wrapper?: GradleWrapper | undefined;
      target?: Target;
      name?: string;
      transpileScript?: (source: string, name: string) => Promise<ScriptTranspileResult>;
    } = {
      wrapper,
    },
  ) {
    const { schemaIndex, registries } = await indexesFor(bundle);
    const sink = createMemorySink();
    const report = await runExport({
      project: project(elements, [], options.name ?? 'Ruby Pack'),
      registry: testRegistry(),
      target: options.target ?? target,
      schemaIndex,
      registries,
      exporter: createJavaProjectExporter({
        loadGradleWrapper: async () => options.wrapper,
        ...(options.transpileScript === undefined
          ? {}
          : { transpileScript: options.transpileScript }),
      }),
      sink,
      readAsset: fakeAsset,
      meta,
    });
    return { report, files: sink.files() };
  }
  const text = (files: Map<string, Uint8Array>, path: string): string =>
    utf8.decode(files.get(path) as Uint8Array);

  it('declares its id, name and layers and no options', () => {
    const exporter = createJavaProjectExporter();
    expect(exporter).toMatchObject({
      id: 'java-project',
      displayName: 'Fabric Java project (eject)',
      layers: ['resourcepack', 'datapack', 'msm'],
    });
    expect(exporter.options).toBeUndefined();
  });

  it('lays out the Gradle project, resources and generated sources', async () => {
    const { report, files } = await eject([modelElement, tag, packMcmeta, plainItem, modJson]);
    expect(report.ok).toBe(true);
    expect(codes(report.problems)).toEqual([ExportProblemCodes.outsideJarFolders]);
    expect([...files.keys()].sort()).toEqual(
      [
        '.gitignore',
        'LICENSE-NOTES.md',
        'README.md',
        'build.gradle.kts',
        'gradle.properties',
        'gradle/wrapper/gradle-wrapper.jar',
        'gradle/wrapper/gradle-wrapper.properties',
        'gradlew',
        'gradlew.bat',
        'msm.export.json',
        'settings.gradle.kts',
        `src/main/resources/assets/ruby/${target.folders.resource.model}/block/ruby_block.json`,
        'src/main/resources/data/ruby/tags/item/gems.json',
        JAVA_PROJECT_MOD_JSON,
        'src/main/java/ruby_mod/ModItems.java',
        'src/main/java/ruby_mod/RubyMod.java',
      ].sort(),
    );
    expect([...files.keys()]).toEqual([...files.keys()].sort());
    const fabric = target.fabric;
    if (fabric === undefined) throw new Error('no Fabric facts');
    expect(text(files, 'gradle/wrapper/gradle-wrapper.properties')).toContain(
      `gradle-${fabric.gradle}-bin.zip`,
    );
    const properties = text(files, 'gradle.properties');
    expect(properties).toContain(`minecraft_version=${target.mcVersion}`);
    expect(properties).toContain(`loader_version=${fabric.loader}`);
    expect(properties).toContain(`loom_version=${fabric.loom}`);
    expect(properties).toContain(`fabric_api_version=${fabric.api}`);
    expect(properties).toContain('mod_version=2.3.0');
    expect(properties).not.toContain('geckolib');
    expect(text(files, 'build.gradle.kts')).toContain(`options.release = ${target.java}`);
    expect(text(files, 'build.gradle.kts')).not.toContain('geckolib');
    expect(text(files, 'README.md')).toContain(`generated by MCSuperMods ${meta.msmVersion}`);
    expect(text(files, 'README.md')).toContain('edits do not flow back');
    expect(text(files, 'LICENSE-NOTES.md')).toContain('Gradle wrapper');
    const manifest = JSON.parse(text(files, 'msm.export.json')) as Record<string, Json>;
    expect(manifest).toMatchObject({
      exporter: 'java-project',
      target: target.id,
      fileCount: files.size - 1,
    });
  });

  it('writes fabric.mod.json without msm_runtime, with entrypoints and the version placeholder', async () => {
    const { files } = await eject([plainItem, modJson]);
    const raw = text(files, JAVA_PROJECT_MOD_JSON);
    // biome-ignore lint/suspicious/noTemplateCurlyInString: Gradle's placeholder
    expect(raw).toContain('"version": "${version}"');
    expect(raw).toContain('Costs \\u00245.'); // every other "$" escaped from Gradle's expand()
    const json = JSON.parse(raw) as Record<string, Json>;
    expect(json.depends).toEqual({ fabricloader: '>=0.20.1' });
    expect(json.entrypoints).toEqual({ main: ['ruby_mod.RubyMod'] });
    expect(json.description).toBe('Costs $5.');
  });

  it('is deterministic across runs and time zones', async () => {
    const elements = [modelElement, tag, block, plainItem, modJson];
    const runs: Map<string, Uint8Array>[] = [];
    for (const zone of ['Pacific/Kiritimati', 'America/Los_Angeles']) {
      runs.push((await inTimeZone(zone, () => eject(elements))).files);
    }
    runs.push((await eject(elements)).files);
    const [first, ...others] = runs as [Map<string, Uint8Array>, ...Map<string, Uint8Array>[]];
    for (const other of others) expect(other).toEqual(first);
  });

  it('reports a missing generator or missing Fabric facts and writes nothing', async () => {
    const { javaProject: _ignored, loadJavaProject: _ignoredLoad, ...withoutGenerator } = target;
    const missing = await eject([plainItem], { wrapper, target: withoutGenerator });
    expect(missing.report.ok).toBe(false);
    expect(codes(missing.report.problems)).toEqual([ExportProblemCodes.noJavaProjectTarget]);
    expect(missing.files.size).toBe(0);
    const { fabric: _fabric, ...withoutFabric } = target;
    const noFabric = await eject([plainItem], { wrapper, target: withoutFabric });
    expect(codes(noFabric.report.problems)).toEqual([ExportProblemCodes.noFabricTarget]);
    expect(noFabric.files.size).toBe(0);
  });

  it('loads the generator on first use and reports a loader that fails (ADR 0126)', async () => {
    const { javaProject: _ignored, loadJavaProject: _ignoredLoad, ...withoutGenerator } = target;
    let loads = 0;
    const lazy: Target = {
      ...withoutGenerator,
      loadJavaProject: async () => {
        loads++;
        return { generate: () => [{ path: 'src/main/java/Lazy.java', contents: 'class Lazy {}' }] };
      },
    };
    const loaded = await eject([plainItem], { wrapper, target: lazy });
    expect(loads).toBe(1);
    expect(loaded.files.has('src/main/java/Lazy.java')).toBe(true);
    const failing: Target = {
      ...withoutGenerator,
      loadJavaProject: () => Promise.reject(new Error('chunk not found')),
    };
    const failed = await eject([plainItem], { wrapper, target: failing });
    expect(failed.report.ok).toBe(false);
    expect(codes(failed.report.problems)).toEqual([ExportProblemCodes.javaGenerationFailed]);
    expect(failed.report.problems[0]?.message).toContain('chunk not found');
    expect(failed.files.size).toBe(0);
  });

  it('writes the project without the wrapper and says how to add it', async () => {
    const { report, files } = await eject([plainItem], { wrapper: undefined });
    expect(report.ok).toBe(true);
    expect(codes(report.problems)).toEqual([ExportProblemCodes.gradleWrapperMissing]);
    expect(files.has('gradlew')).toBe(false);
    expect(files.has('gradle/wrapper/gradle-wrapper.jar')).toBe(false);
    expect(files.has('gradle/wrapper/gradle-wrapper.properties')).toBe(true);
    expect(text(files, 'README.md')).toContain(
      `gradle wrapper --gradle-version ${target.fabric?.gradle}`,
    );
  });

  it('ejects scripts and run_script actions with the script engine (B1013)', async () => {
    const { report, files } = await eject([block, script], {
      wrapper,
      transpileScript: async (source) => ({ js: `/* es5 */ ${source}` }),
    });
    expect(report.ok).toBe(true);
    expect(report.problems.filter((problem) => problem.severity !== 'info')).toEqual([]);
    expect(text(files, 'src/main/resources/msm_scripts/ruby/script/glow.js')).toContain(
      '/* es5 */ import',
    );
    expect([...files.keys()].some((path) => path.endsWith('.ts'))).toBe(false);
    const blockClass = text(files, 'src/main/java/ruby_pack/block/RubyBlock.java');
    expect(blockClass).toContain('Actions.playSound(');
    expect(blockClass).toContain('ScriptHost.runAction(Identifier.parse(OWNER)');
    expect(blockClass).toContain('Identifier.fromNamespaceAndPath("ruby", "glow")');
    expect(files.has('src/main/java/ruby_pack/msm/scripting/ScriptHost.java')).toBe(true);
    expect(files.has('src/main/java/ruby_pack/msm/ModScriptServices.java')).toBe(true);
    const modJson = JSON.parse(text(files, JAVA_PROJECT_MOD_JSON)) as { mixins: string[] };
    expect(modJson.mixins).toEqual(['ruby_pack.mixins.json']);
    expect(files.has('src/main/resources/ruby_pack.mixins.json')).toBe(true);
    expect(text(files, 'build.gradle.kts')).toContain('include(rhino)');
    expect(text(files, 'README.md')).toContain('`ruby:glow`');
    expect(text(files, 'README.md')).not.toContain('Scripts are not ejected');
    expect(text(files, 'LICENSE-NOTES.md')).toContain('Mozilla Public License 2.0');
  });

  it('stops on a script that does not transpile and writes nothing', async () => {
    const failing = await eject([block, script], {
      wrapper,
      transpileScript: async (_source, name) => ({
        problems: [{ severity: 'error', code: 'scripting.syntax', message: 'bad', file: name }],
      }),
    });
    expect(failing.report.ok).toBe(false);
    const errors = (problems: Problem[]) =>
      codes(problems.filter((problem) => problem.severity === 'error'));
    expect(errors(failing.report.problems)).toEqual(['scripting.syntax']);
    expect(failing.files.size).toBe(0);
    const throwing = await eject([block, script], {
      wrapper,
      transpileScript: async () => {
        throw new Error('no TypeScript');
      },
    });
    expect(errors(throwing.report.problems)).toEqual([ExportProblemCodes.scriptTranspileFailed]);
    expect(throwing.files.size).toBe(0);
  });

  it('leaves scripts and run_script actions out with warnings without a transpiler', async () => {
    const { report, files } = await eject([block, script]);
    expect(report.ok).toBe(true);
    const warnings = report.problems.filter((problem) => problem.severity === 'warning');
    expect(warnings.map((problem) => [problem.code, problem.file])).toEqual([
      [ExportProblemCodes.scriptsNotEjected, 'msm/ruby/block/ruby_block.json'],
      [ExportProblemCodes.scriptsNotEjected, 'msm/ruby/script/glow.ts'],
    ]);
    expect(warnings[0]?.message).toContain('ruby:shine');
    expect(warnings[0]?.message).toContain('ruby:glow');
    expect([...files.keys()].some((path) => path.endsWith('.ts') || path.endsWith('.js'))).toBe(
      false,
    );
    expect(text(files, 'README.md')).toContain('## Scripts');
    expect(text(files, 'README.md')).toContain('`ruby:glow`');
    const blockClass = text(files, 'src/main/java/ruby_pack/block/RubyBlock.java');
    expect(blockClass).toContain('Actions.playSound(');
    expect(blockClass).not.toContain('run_script');
  });

  it('exports a blank project as a buildable skeleton', async () => {
    const { report, files } = await eject([], { wrapper, name: 'Empty Mod' });
    expect(report.ok).toBe(true);
    expect(report.problems).toEqual([]);
    const javaFiles = [...files.keys()].filter((path) => path.startsWith('src/'));
    expect(javaFiles).toEqual(
      [JAVA_PROJECT_MOD_JSON, 'src/main/java/empty_mod/EmptyMod.java'].sort(),
    );
    expect(JSON.parse(text(files, JAVA_PROJECT_MOD_JSON))).toMatchObject({ id: 'empty_mod' });
  });

  it('reports generator failures and writes nothing', async () => {
    const broken = raw('ruby:broken', {
      path: 'msm/ruby/block/broken.json',
      layer: 'msm',
      json: { format: 1, components: { 'msm:sparkle': {} } },
    });
    const { report, files } = await eject([broken]);
    expect(report.ok).toBe(false);
    expect(codes(report.problems)).toEqual([ExportProblemCodes.javaGenerationFailed]);
    expect(report.problems[0]?.message).toContain('msm/ruby/block/broken.json');
    expect(files.size).toBe(0);
  });

  it('routes effect definitions to effects and unknown folders to a warning, not entities', async () => {
    let captured: JavaProjectInput | undefined;
    const spy: Target = {
      ...target,
      javaProject: {
        generate(input) {
          captured = input;
          return [];
        },
      },
    };
    const effect = raw('ruby:effect', {
      path: 'msm/ruby/effect/ruby_rush.json',
      layer: 'msm',
      json: { format: 1, category: 'beneficial' },
    });
    const unknown = raw('ruby:mystery', {
      path: 'msm/ruby/mystery/thing.json',
      layer: 'msm',
      json: { format: 1 },
    });
    const { report } = await eject([effect, unknown, plainItem], { wrapper, target: spy });
    expect(report.ok).toBe(true);
    expect(captured?.effects?.map((entry) => entry.id)).toEqual(['ruby:ruby_rush']);
    expect(captured?.effects?.[0]?.path).toBe('msm/ruby/effect/ruby_rush.json');
    expect(captured?.entities).toEqual([]);
    expect(captured?.items.map((entry) => entry.id)).toEqual(['ruby:ruby']);
    expect(captured?.geckolib).toBe(false);
    const unknownProblems = report.problems.filter(
      (problem) => problem.code === ExportProblemCodes.javaGenerationFailed,
    );
    expect(unknownProblems).toHaveLength(1);
    expect(unknownProblems[0]?.severity).toBe('warning');
    expect(unknownProblems[0]?.file).toBe('msm/ruby/mystery/thing.json');
  });

  it('routes potion definitions into potions, never entities, and omits the field when absent', async () => {
    let captured: JavaProjectInput | undefined;
    const spy: Target = {
      ...target,
      javaProject: {
        generate(input) {
          captured = input;
          return [];
        },
      },
    };
    const potion = raw('ruby:swift', {
      path: 'msm/ruby/potion/swift.json',
      layer: 'msm',
      json: { format: 1, effects: [{ id: 'minecraft:speed', duration_ticks: 3600 }] },
    });
    const unknown = raw('ruby:mystery', {
      path: 'msm/ruby/mystery/thing.json',
      layer: 'msm',
      json: { format: 1 },
    });
    const withPotion = await eject([potion, unknown, plainItem], { wrapper, target: spy });
    expect(withPotion.report.ok).toBe(true);
    expect(captured?.potions?.map((entry) => entry.id)).toEqual(['ruby:swift']);
    expect(captured?.potions?.[0]?.path).toBe('msm/ruby/potion/swift.json');
    expect(captured?.entities).toEqual([]);
    expect(
      withPotion.report.problems.filter(
        (problem) => problem.code === ExportProblemCodes.javaGenerationFailed,
      ),
    ).toHaveLength(1);

    captured = undefined;
    await eject([plainItem], { wrapper, target: spy });
    expect(captured).toBeDefined();
    expect(Object.hasOwn(captured as unknown as JavaProjectInput, 'potions')).toBe(false);
  });

  it('routes command and creative tab definitions into their declared inputs (plugin API 1.18.0)', async () => {
    let captured: JavaProjectInput | undefined;
    const spy: Target = {
      ...target,
      javaProject: {
        generate(input) {
          captured = input;
          return [];
        },
      },
    };
    const command = raw('ruby:hello', {
      path: 'msm/ruby/command/hello.json',
      layer: 'msm',
      json: { format: 1 },
    });
    const tab = raw('ruby:gems', {
      path: 'msm/ruby/creative_tab/gems.json',
      layer: 'msm',
      json: { format: 1, icon: 'ruby:ruby' },
    });
    const both = await eject([command, tab, plainItem], { wrapper, target: spy });
    expect(both.report.ok).toBe(true);
    expect(captured?.commands?.map((entry) => entry.id)).toEqual(['ruby:hello']);
    expect(captured?.commands?.[0]?.path).toBe('msm/ruby/command/hello.json');
    expect(captured?.creativeTabs?.map((entry) => entry.id)).toEqual(['ruby:gems']);
    expect(captured?.creativeTabs?.[0]?.definition).toEqual({ format: 1, icon: 'ruby:ruby' });
    expect(captured?.entities).toEqual([]);

    captured = undefined;
    await eject([plainItem], { wrapper, target: spy });
    expect(captured).toBeDefined();
    expect(Object.hasOwn(captured as unknown as JavaProjectInput, 'commands')).toBe(false);
    expect(Object.hasOwn(captured as unknown as JavaProjectInput, 'creativeTabs')).toBe(false);
  });

  it('routes screen definitions into screens (ADR 0142 D2; B1014b)', async () => {
    let captured: JavaProjectInput | undefined;
    const spy: Target = {
      ...target,
      javaProject: {
        generate(input) {
          captured = input;
          return [];
        },
      },
    };
    const screen = raw('ruby:kiln', {
      path: 'msm/ruby/screen/kiln.json',
      layer: 'msm',
      json: { format: 1, background: 'ruby:gui/kiln', slots: [] },
    });
    const { report } = await eject([screen, plainItem], { wrapper, target: spy });
    expect(report.ok).toBe(true);
    expect(captured?.screens?.map((entry) => entry.id)).toEqual(['ruby:kiln']);
    expect(report.problems.map((problem) => problem.code)).not.toContain(
      ExportProblemCodes.javaGenerationFailed,
    );
    await eject([plainItem], { wrapper, target: spy });
    expect(Object.hasOwn(captured as unknown as JavaProjectInput, 'screens')).toBe(false);
  });

  it('routes biome and loot additions into their inputs, never entities, and omits them when absent', async () => {
    let captured: JavaProjectInput | undefined;
    const spy: Target = {
      ...target,
      javaProject: {
        generate(input) {
          captured = input;
          return [];
        },
      },
    };
    const biome = raw('ruby:ore', {
      path: 'msm/ruby/biome_addition/ruby_ore.json',
      layer: 'msm',
      json: { format: 1 },
    });
    const loot = raw('ruby:drop', {
      path: 'msm/ruby/loot_addition/zombie_ruby.json',
      layer: 'msm',
      json: { format: 1 },
    });
    const unknown = raw('ruby:mystery', {
      path: 'msm/ruby/mystery_addition/thing.json',
      layer: 'msm',
      json: { format: 1 },
    });
    const { report } = await eject([biome, loot, unknown, plainItem], { wrapper, target: spy });
    expect(report.ok).toBe(true);
    expect(captured?.biomeAdditions?.map((entry) => entry.id)).toEqual(['ruby:ruby_ore']);
    expect(captured?.biomeAdditions?.[0]?.path).toBe('msm/ruby/biome_addition/ruby_ore.json');
    expect(captured?.lootAdditions?.map((entry) => entry.id)).toEqual(['ruby:zombie_ruby']);
    expect(captured?.entities).toEqual([]);
    expect(captured?.geckolib).toBe(false);
    const warnings = report.problems.filter(
      (problem) => problem.code === ExportProblemCodes.javaGenerationFailed,
    );
    expect(warnings).toHaveLength(1);
    expect(warnings[0]?.file).toBe('msm/ruby/mystery_addition/thing.json');

    await eject([plainItem], { wrapper, target: spy });
    expect(captured?.biomeAdditions).toBeUndefined();
    expect(captured?.lootAdditions).toBeUndefined();
  });

  it('collects sorted, namespaced sound events from every sounds.json, without minecraft', async () => {
    let captured: JavaProjectInput | undefined;
    const spy: Target = {
      ...target,
      javaProject: {
        generate(input) {
          captured = input;
          return [];
        },
      },
    };
    const sounds = (ns: string, json: Json) =>
      raw(`${ns}:sounds`, { path: `assets/${ns}/sounds.json`, layer: 'resourcepack', json });
    const { report } = await eject(
      [
        sounds('ruby', { 'chime.ring': { sounds: ['ruby:chime'] }, alpha: { sounds: [] } }),
        sounds('amber', { zap: { sounds: [] } }),
        sounds('minecraft', { 'block.stone.break': { sounds: [] } }),
      ],
      { wrapper, target: spy },
    );
    expect(report.ok).toBe(true);
    expect(captured?.soundEvents).toEqual(['amber:zap', 'ruby:alpha', 'ruby:chime.ring']);
    expect(report.problems.filter((p) => p.severity === 'warning')).toEqual([]);
  });

  it('passes an empty soundEvents list for a silent project', async () => {
    let captured: JavaProjectInput | undefined;
    const spy: Target = {
      ...target,
      javaProject: {
        generate(input) {
          captured = input;
          return [];
        },
      },
    };
    await eject([plainItem], { wrapper, target: spy });
    expect(captured?.soundEvents).toEqual([]);
  });

  it('warns about a malformed sounds.json or key and keeps the rest', async () => {
    let captured: JavaProjectInput | undefined;
    const spy: Target = {
      ...target,
      javaProject: {
        generate(input) {
          captured = input;
          return [];
        },
      },
    };
    const bad = raw('amber:sounds', {
      path: 'assets/amber/sounds.json',
      layer: 'resourcepack',
      json: [1, 2],
    });
    const badKey = raw('ruby:sounds', {
      path: 'assets/ruby/sounds.json',
      layer: 'resourcepack',
      json: { Bad_Key: { sounds: [] }, good: { sounds: [] } },
    });
    const { report } = await eject([bad, badKey], { wrapper, target: spy });
    expect(report.ok).toBe(true);
    expect(captured?.soundEvents).toEqual(['ruby:good']);
    const warnings = report.problems.filter(
      (p) => p.code === ExportProblemCodes.javaGenerationFailed,
    );
    expect(warnings.map((p) => [p.severity, p.file])).toEqual([
      ['warning', 'assets/amber/sounds.json'],
      ['warning', 'assets/ruby/sounds.json'],
    ]);
  });

  const withRenderer = (name: string, renderer: string) =>
    raw(`ruby:${name}`, {
      path: `msm/ruby/entity/${name}.json`,
      layer: 'msm',
      json: {
        format: 1,
        category: 'creature',
        size: { width: 1, height: 2 },
        components: {
          'msm:animated_model': {
            model: 'ruby:entity/golem',
            renderer,
            texture: 'ruby:entity/golem',
          },
        },
      },
    });

  it('refuses a geckolib entity without GeckoLib facts, and adds GeckoLib to the build where there are', async () => {
    const { geckolib: _geckolib, ...withoutGeckolib } = target;
    const missing = await eject([withRenderer('gecko_golem', 'geckolib')], {
      wrapper,
      target: withoutGeckolib,
    });
    expect(missing.report.problems).toEqual([
      {
        severity: 'error',
        code: ExportProblemCodes.noGeckolibTarget,
        file: 'msm/ruby/entity/gecko_golem.json',
        message: `Target ${target.id} has no GeckoLib version, so a Java project with entity ruby:gecko_golem (renderer "geckolib") cannot be generated for it. Choose the renderer "auto" or "vanilla", or target a version with GeckoLib.`,
      },
    ]);
    expect(missing.files.size).toBe(0);
    const geckolib = target.geckolib;
    if (geckolib === undefined) return; // drawn by the runtime's renderer: the next test
    // A project with a geckolib mob is drawn with GeckoLib on every version that has it (B1219).
    const { report, files } = await eject([withRenderer('gecko_golem', 'geckolib')]);
    expect(report.ok).toBe(true);
    const json = JSON.parse(text(files, JAVA_PROJECT_MOD_JSON)) as {
      depends: Record<string, string>;
      entrypoints: Record<string, string[]>;
    };
    expect(json.depends[geckolib.modId]).toBe(geckolib.dependency);
    expect(json.entrypoints.client).toEqual(['ruby_pack.client.RubyPackModClient']);
    expect(text(files, 'build.gradle.kts')).toContain('include(geckolib)');
    expect(text(files, 'LICENSE-NOTES.md')).toContain('GeckoLib');
  });

  it("draws auto and vanilla entities with the runtime's renderer where GeckoLib does not draw them, with or without GeckoLib facts (ADR 0157 D5, B1219)", async () => {
    const elements = [entity, withRenderer('plain_golem', 'vanilla')];
    const pkg = 'src/main/java/ruby_pack';
    const renderer = `${pkg}/msm/client/vanilla/MsmVanillaRenderer.java`;
    const given = await eject(elements);
    expect(given.report.ok).toBe(true);
    if (!given.files.has(renderer)) {
      // A version whose seam draws every project's mobs with GeckoLib (ADR 0072 D8).
      expect(target.geckolib).toBeDefined();
      expect(codes(given.report.problems)).toContain(ExportProblemCodes.ejectUsesGeckolib);
      return;
    }
    // A made-up target without GeckoLib facts writes the same project.
    const { geckolib: _geckolib, ...withoutGeckolib } = target;
    const without = await eject(elements, { wrapper, target: withoutGeckolib });
    expect(without.report.ok).toBe(true);
    for (const { report, files } of [given, without]) {
      expect(codes(report.problems)).not.toContain(ExportProblemCodes.ejectUsesGeckolib);
      const json = JSON.parse(text(files, JAVA_PROJECT_MOD_JSON)) as {
        depends: Record<string, string>;
      };
      expect(Object.keys(json.depends)).not.toContain('geckolib');
      for (const path of ['build.gradle.kts', 'gradle.properties', 'LICENSE-NOTES.md']) {
        expect(text(files, path).toLowerCase(), path).not.toContain('geckolib');
      }
      expect([...files.keys()]).toContain(renderer);
      expect([...files.keys()]).toContain(`${pkg}/msm/client/vanilla/MobLook.java`);
      expect([...files.keys()]).toContain(`${pkg}/msm/mob/DrawnMob.java`);
      expect(text(files, 'README.md')).toContain('the renderer that draws its entities');
      expect(text(files, 'LICENSE-NOTES.md')).toContain('copied from the MCSuperMods runtime');
    }
    expect([...without.files.keys()]).toEqual([...given.files.keys()]);
  });

  it.runIf(target.geckolib !== undefined)(
    'reports export.eject-uses-geckolib for vanilla entities (ADR 0072 D8)',
    async () => {
      // A spy generator: the target's own generator learns the renderer field in B301.
      let captured: JavaProjectInput | undefined;
      const spy: Target = {
        ...target,
        javaProject: {
          generate(input) {
            captured = input;
            return [];
          },
        },
      };
      const { report } = await eject(
        [
          entity,
          withRenderer('auto_golem', 'auto'),
          withRenderer('gecko_golem', 'geckolib'),
          withRenderer('plain_golem', 'vanilla'),
        ],
        { wrapper, target: spy },
      );
      expect(report.ok).toBe(true);
      expect(captured?.geckolib).toBe(true);
      expect(captured?.entities.map((entry) => entry.id)).toEqual([
        'ruby:auto_golem',
        'ruby:gecko_golem',
        'ruby:golem',
        'ruby:plain_golem',
      ]);
      const infos = report.problems.filter(
        (problem) => problem.code === ExportProblemCodes.ejectUsesGeckolib,
      );
      expect(infos).toEqual([
        {
          severity: 'info',
          code: 'export.eject-uses-geckolib',
          file: 'msm/ruby/entity/plain_golem.json',
          message:
            'Entity ruby:plain_golem asks for the vanilla renderer, but the Java project draws every entity with GeckoLib (same model, more animation features).',
        },
      ]);
      const plain = await eject([entity]);
      expect(codes(plain.report.problems)).not.toContain(ExportProblemCodes.ejectUsesGeckolib);
    },
  );
});

// A target without a Java generator (its Java would not compile there, ADR 0037 D2) refuses
// the eject with export.no-java-project-target and writes nothing. Every built-in target has one
// since B1342, so a built-in target stripped of it stands in.
describe.each(builtInTargets.map((bundle) => [bundle.target.id, bundle] as const))(
  'java project without a generator (%s stripped of it)',
  (_id, bundle) => {
    it('reports export.no-java-project-target and writes nothing', async () => {
      const { schemaIndex, registries } = await indexesFor(bundle);
      const {
        javaProject: _javaProject,
        loadJavaProject: _loadJavaProject,
        ...stripped
      } = bundle.target;
      const sink = createMemorySink();
      const report = await runExport({
        project: project([plainItem, modJson], [], 'Ruby Pack'),
        registry: testRegistry(),
        target: stripped,
        schemaIndex,
        registries,
        exporter: createJavaProjectExporter({ loadGradleWrapper: async () => wrapper }),
        sink,
        readAsset: fakeAsset,
        meta,
      });
      expect(report.ok).toBe(false);
      expect(codes(report.problems)).toEqual([ExportProblemCodes.noJavaProjectTarget]);
      expect(sink.files().size).toBe(0);
    });
  },
);

it('at least one built-in target can eject a Java project', () => {
  expect(builtInTargets.some((bundle) => bundle.target.loadJavaProject !== undefined)).toBe(true);
});
