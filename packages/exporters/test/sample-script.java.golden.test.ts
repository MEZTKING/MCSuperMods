/**
 * Golden over the Java project eject of `fixtures/sample-script` (ADR 0033, ADR 0142 D10 as
 * amended, B1013): the scripts run in the ejected mod on the runtime's script engine, copied.
 *
 * - The export succeeds without errors and with no warning but project ids the vanilla
 *   registries do not know; the project's files and contents hash to the value pinned in
 *   `test/fixtures/<target id>/sample-script-java.sha256` in two time zones (with a stub Gradle
 *   wrapper, so the pin does not follow the engine-mod wrapper).
 * - Every script is in `src/main/resources/msm_scripts/<namespace>/script/` as ES5 JavaScript
 *   (no `.ts`); `msm/scripting/` holds every runtime `scripting/` source with only the package
 *   names changed, `msm/mixin/` the seven script Mixins, named by `<mod id>.mixins.json`, which
 *   `fabric.mod.json` names; the block's and the effect's `run_script` actions call
 *   `ScriptHost.runAction`; Rhino is nested at the runtime's version; the README and
 *   `LICENSE-NOTES.md` say where the code comes from.
 * - Without a transpiler (a host that has none), the scripts and `run_script` actions are left
 *   out with `export.scripts-not-ejected`, as before B1013, and no engine is written.
 * - With `MSM_SAMPLE_SCRIPT_JAVA_OUT` (a folder), the project is written there with the real
 *   wrapper from `engine-mod/` for `./gradlew build` (the ejected build, whose jar
 *   `SampleScriptParityTest` runs on).
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { ElementKindRegistry, registerPlugin, utf8 } from '@msm/core';
import type { Plugin, Problem } from '@msm/plugin-api';
import blocksItemsPlugin from '@msm/plugin-blocks-items';
import dataPackPlugin from '@msm/plugin-datapack';
import resourcePackPlugin from '@msm/plugin-resourcepack';
import scriptingPlugin from '@msm/plugin-scripting';
import { builtInTargets } from '@msm/targets';
import ts from 'typescript';
import { describe, expect, it, vi } from 'vitest';
import { RHINO_VERSION } from '../src/java-project/runtime-facts.generated';
import {
  engineModWrapper,
  exportJavaProject,
  repoRoot,
  STUB_WRAPPER,
  treeHash,
  writeTree,
} from './sample-java';
import { selectedTarget } from './selected-target';

// Transpiling 30 scripts and copying the engine takes a few seconds.
vi.setConfig({ testTimeout: 60_000 });

const update = process.env.UPDATE_GOLDENS === '1';
const sampleRoot = join(repoRoot, 'fixtures', 'sample-script');
const fixturesRoot = join(repoRoot, 'packages', 'exporters', 'test', 'fixtures');
const scriptingRoot = join(
  repoRoot,
  'engine-mod',
  'src',
  'main',
  'java',
  'dev',
  'mcsupermods',
  'runtime',
);
const TIME_ZONES = ['Pacific/Kiritimati', 'America/Los_Angeles'] as const;
const PLUGINS: readonly Plugin[] = [
  resourcePackPlugin,
  dataPackPlugin,
  blocksItemsPlugin,
  scriptingPlugin,
];
const registry = new ElementKindRegistry();
for (const plugin of PLUGINS) registerPlugin(registry, plugin);
const meta = {
  msmVersion: '1.5.23',
  plugins: ['msm.blocks-items', 'msm.datapack', 'msm.scripting'],
};
const NAMESPACE = 'msm_sample_script';
const PKG = `src/main/java/${NAMESPACE}`;
const RESOURCES = 'src/main/resources';
const MIXINS = [
  'AdvancementMixin',
  'AdvancementRewardsMixin',
  'BlockItemPlaceMixin',
  'ConsumeMixin',
  'CraftedMixin',
  'ItemPickupMixin',
  'ServerExplosionMixin',
] as const;
const unexpected = (problem: Problem): boolean =>
  problem.severity === 'error' ||
  (problem.severity === 'warning' && problem.code !== 'schema.unknown-id');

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

describe.each(
  builtInTargets
    .filter((bundle) => bundle.target.loadJavaProject !== undefined)
    .map((bundle) => [bundle.target.id, bundle] as const),
)('sample script Java project (%s)', (_id, bundle) => {
  const run = (wrapper = STUB_WRAPPER, transpile = true) =>
    exportJavaProject({ root: sampleRoot, registry, bundle, meta, wrapper, transpile });

  it('ejects the scripts with the script engine', async () => {
    const { files, problems, ok } = await run();
    expect(problems.filter(unexpected)).toEqual([]);
    expect(ok).toBe(true);
    const paths = [...files.keys()];
    const text = (path: string): string => utf8.decode(files.get(path) as Uint8Array);

    // The scripts, as JavaScript, one per script of the fixture.
    const sources = (await import('node:fs/promises')).readdir(
      join(sampleRoot, 'content', NAMESPACE, 'script'),
    );
    const names = (await sources).map((name) => name.replace(/\.json$/, '')).sort();
    const scripts = paths
      .filter((path) => path.startsWith(`${RESOURCES}/msm_scripts/`))
      .map((path) => path.slice(`${RESOURCES}/msm_scripts/${NAMESPACE}/script/`.length))
      .sort();
    expect(scripts).toEqual(names.map((name) => `${name}.js`));
    for (const path of paths.filter((p) => p.startsWith(`${RESOURCES}/msm_scripts/`))) {
      const js = text(path);
      expect(js, path).not.toMatch(/\b(let|const|class)\s/);
      const parsed = ts.createSourceFile(path, js, ts.ScriptTarget.ES5);
      expect((parsed as unknown as { parseDiagnostics: unknown[] }).parseDiagnostics).toEqual([]);
    }
    expect(paths.some((path) => path.endsWith('.ts'))).toBe(false);
    expect(paths.some((path) => path.startsWith(`${RESOURCES}/msm/`))).toBe(false);

    // The runtime's scripting/ sources, with only the package names changed.
    const { readdir } = await import('node:fs/promises');
    const runtime = (await readdir(join(scriptingRoot, 'scripting')))
      .filter((name) => name.endsWith('.java'))
      .sort();
    expect(runtime.length).toBeGreaterThan(30);
    for (const name of runtime) {
      const original = await readFile(join(scriptingRoot, 'scripting', name), 'utf8');
      const copied = text(`${PKG}/msm/scripting/${name}`);
      expect(copied.split('\n').slice(1).join('\n'), name).toBe(
        original
          .replaceAll('dev.mcsupermods.runtime.scripting', `${NAMESPACE}.msm.scripting`)
          .replaceAll('dev.mcsupermods.runtime.mixin', `${NAMESPACE}.msm.mixin`),
      );
      expect(copied, name).not.toContain('dev.mcsupermods');
    }
    for (const mixin of MIXINS) {
      expect(text(`${PKG}/msm/mixin/${mixin}.java`)).toContain(`package ${NAMESPACE}.msm.mixin;`);
    }
    const mixinConfig = JSON.parse(text(`${RESOURCES}/${NAMESPACE}.mixins.json`)) as {
      package: string;
      mixins: string[];
    };
    expect(mixinConfig.package).toBe(`${NAMESPACE}.msm.mixin`);
    expect(mixinConfig.mixins).toEqual([...MIXINS]);
    const modJson = JSON.parse(text(`${RESOURCES}/fabric.mod.json`)) as {
      depends: Record<string, string>;
      mixins: string[];
    };
    expect(modJson.mixins).toEqual([`${NAMESPACE}.mixins.json`]);
    expect(modJson.depends.msm_runtime).toBeUndefined();

    // The services, the initialiser and the run_script actions.
    const services = text(`${PKG}/msm/ModScriptServices.java`);
    expect(services).toContain('implements ScriptServices');
    expect(services).toContain('"msm_scripts"');
    const mod = text(`${PKG}/MsmSampleScriptMod.java`);
    const install = mod.indexOf('ScriptServices.install(new ModScriptServices());');
    expect(install).toBeGreaterThan(0);
    expect(install).toBeLessThan(mod.indexOf('ModBlocks.register();'));
    expect(mod.indexOf('ModBlocks.register();')).toBeLessThan(mod.indexOf('MoreEvents.init();'));
    expect(mod).toContain('ScriptBridges.register();');
    expect(mod).toContain('ScriptDataAttachment.register();');
    const ore = text(`${PKG}/block/SparkOreBlock.java`);
    expect(ore).toContain('ScriptHost.runAction(Identifier.parse(OWNER)');
    expect(ore).toContain(`"${NAMESPACE}", "spark"`);
    expect(text(`${PKG}/effect/SparkSurgeEffect.java`)).toContain('ScriptHost.runAction(');

    // Rhino, the README and the licence notes.
    expect(text('build.gradle.kts')).toContain('include(rhino)');
    expect(text('gradle.properties')).toContain(`rhino_version=${RHINO_VERSION}`);
    const readme = text('README.md');
    expect(readme).toContain('## Scripts');
    expect(readme).toContain(`- \`${NAMESPACE}:spark_handler\``);
    expect(readme).not.toContain('Scripts are not ejected');
    const notes = text('LICENSE-NOTES.md');
    expect(notes).toContain(`Rhino ${RHINO_VERSION}: Mozilla Public License 2.0`);
    expect(notes).toContain('## The MCSuperMods runtime code');
    expect(notes).toContain('MIT License');
  });

  it('leaves the scripts out without a transpiler', async () => {
    const { files, problems, ok } = await run(STUB_WRAPPER, false);
    expect(ok).toBe(true);
    const notEjected = problems.filter((problem) => problem.code === 'export.scripts-not-ejected');
    // Every script, and the block's and the effect's run_script events.
    expect(notEjected.map((problem) => problem.file)).toContain(
      `msm/${NAMESPACE}/block/spark_ore.json`,
    );
    expect(notEjected.map((problem) => problem.file)).toContain(
      `msm/${NAMESPACE}/effect/spark_surge.json`,
    );
    const paths = [...files.keys()];
    expect(paths.some((path) => path.includes('/msm/') || path.includes('msm_scripts'))).toBe(
      false,
    );
    expect(utf8.decode(files.get('build.gradle.kts') as Uint8Array)).not.toContain('rhino');
    expect(utf8.decode(files.get('README.md') as Uint8Array)).toContain('Scripts are not ejected');
  });

  it('has the recorded tree SHA-256 in two time zones', async () => {
    const hashes: string[] = [];
    for (const zone of TIME_ZONES) {
      await inTimeZone(zone, async () => {
        hashes.push(treeHash((await run()).files));
      });
    }
    expect(new Set(hashes).size).toBe(1);
    const hashFile = join(fixturesRoot, bundle.target.id, 'sample-script-java.sha256');
    const actual = hashes[0] as string;
    if (update) {
      await mkdir(dirname(hashFile), { recursive: true });
      await writeFile(hashFile, `${actual}\n`);
    }
    expect(actual).toBe((await readFile(hashFile, 'utf8')).trim());
  });

  const outDir = process.env.MSM_SAMPLE_SCRIPT_JAVA_OUT;
  it.runIf(outDir !== undefined && bundle === selectedTarget())(
    'writes the project with the real Gradle wrapper for the ejected build',
    async () => {
      const { files, ok } = await run(await engineModWrapper());
      expect(ok).toBe(true);
      await writeTree(files, outDir as string);
    },
  );
});
