/**
 * Golden over the Java project eject of a project with a `renderer: geckolib` mob (ADR 0157's
 * amendment G2, B1219): `fixtures/sample-mob` copied at test time with its glow golem's
 * `msm:animated_model` asking for GeckoLib. No committed sample has such a mob.
 *
 * - On every target with GeckoLib facts the eject draws every mob with GeckoLib and nests it; on
 *   a target whose seam draws every project with GeckoLib the tree is the plain sample
 *   mob's, byte for byte. The tree hashes to the value pinned in
 *   `test/fixtures/<target id>/sample-mob-geckolib-java.sha256`.
 * - With `MSM_SAMPLE_MOB_GECKOLIB_JAVA_OUT` (a folder), the project is written there with the
 *   real wrapper from `engine-mod/` for `./gradlew build`.
 */
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { ElementKindRegistry, registerPlugin, utf8 } from '@msm/core';
import type { Plugin, Problem } from '@msm/plugin-api';
import blocksItemsPlugin from '@msm/plugin-blocks-items';
import dataPackPlugin from '@msm/plugin-datapack';
import entitiesPlugin from '@msm/plugin-entities';
import modelsAnimPlugin from '@msm/plugin-models-anim';
import resourcePackPlugin from '@msm/plugin-resourcepack';
import { builtInTargets } from '@msm/targets';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  drawnByRuntime,
  engineModWrapper,
  exportJavaProject,
  repoRoot,
  STUB_WRAPPER,
  treeHash,
  writeTree,
} from './sample-java';
import { selectedTarget } from './selected-target';

const update = process.env.UPDATE_GOLDENS === '1';
const sampleRoot = join(repoRoot, 'fixtures', 'sample-mob');
const fixturesRoot = join(repoRoot, 'packages', 'exporters', 'test', 'fixtures');
const ENTITY = 'content/msm_sample_mob/entity/glow_golem.json';
const PLUGINS: readonly Plugin[] = [
  resourcePackPlugin,
  dataPackPlugin,
  blocksItemsPlugin,
  entitiesPlugin,
  modelsAnimPlugin,
];
const registry = new ElementKindRegistry();
for (const plugin of PLUGINS) registerPlugin(registry, plugin);
const meta = {
  msmVersion: '0.6.0',
  plugins: ['msm.blocks-items', 'msm.datapack', 'msm.entities', 'msm.models-anim'],
};
const PKG = 'src/main/java/msm_sample_mob';
const notIdWarningOrInfo = (problem: Problem): boolean =>
  problem.severity === 'error' ||
  (problem.severity === 'warning' && problem.code !== 'schema.unknown-id');

let root = '';

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'msm-b1219-'));
  await cp(sampleRoot, root, { recursive: true });
  const element = JSON.parse(await readFile(join(root, ENTITY), 'utf8')) as {
    data: { components: Record<string, Record<string, unknown>> };
  };
  const model = element.data.components['msm:animated_model'];
  if (model === undefined) throw new Error('the sample mob has no msm:animated_model');
  model.renderer = 'geckolib';
  await writeFile(join(root, ENTITY), `${JSON.stringify(element, null, 2)}\n`);
});

afterAll(async () => {
  if (root !== '') await rm(root, { recursive: true, force: true });
});

describe.each(
  builtInTargets
    .filter(
      (bundle) =>
        bundle.target.loadJavaProject !== undefined && bundle.target.geckolib !== undefined,
    )
    .map((bundle) => [bundle.target.id, bundle] as const),
)('sample mob with a geckolib mob, Java project (%s)', (_id, bundle) => {
  const run = (wrapper = STUB_WRAPPER) =>
    exportJavaProject({ root, registry, bundle, meta, wrapper });

  it('draws every mob with GeckoLib and nests it', async () => {
    const { files, problems, ok } = await run();
    expect(problems.filter(notIdWarningOrInfo)).toEqual([]);
    expect(ok).toBe(true);
    expect(drawnByRuntime(files)).toBe(false);
    const paths = [...files.keys()];
    expect(paths).toContain(`${PKG}/client/entity/GeoModelBase.java`);
    expect(paths).toContain(`${PKG}/client/entity/GlowGolemModel.java`);
    expect(paths.some((path) => path.includes('/msm/'))).toBe(false);
    const entity = utf8.decode(files.get(`${PKG}/entity/GlowGolemEntity.java`) as Uint8Array);
    expect(entity).toContain('GeoEntity');
    expect(entity).not.toContain('DrawnMob');
    const geckolib = bundle.target.geckolib;
    if (geckolib === undefined) throw new Error('no GeckoLib facts');
    const modJson = JSON.parse(
      utf8.decode(files.get('src/main/resources/fabric.mod.json') as Uint8Array),
    ) as { depends: Record<string, string> };
    expect(modJson.depends[geckolib.modId]).toBe(geckolib.dependency);
    expect(utf8.decode(files.get('build.gradle.kts') as Uint8Array)).toContain('include(geckolib)');
    expect(utf8.decode(files.get('gradle.properties') as Uint8Array)).toContain(
      `geckolib_modrinth_version_id=${geckolib.modrinthVersionId}`,
    );
  });

  it('is the plain sample mob where every project is drawn with GeckoLib', async () => {
    const plain = await exportJavaProject({
      root: sampleRoot,
      registry,
      bundle,
      meta,
      wrapper: STUB_WRAPPER,
    });
    if (drawnByRuntime(plain.files)) return; // GeckoLib only for projects with a geckolib mob
    expect(treeHash((await run()).files)).toBe(treeHash(plain.files));
  });

  it('has the recorded tree SHA-256', async () => {
    const actual = treeHash((await run()).files);
    const hashFile = join(fixturesRoot, bundle.target.id, 'sample-mob-geckolib-java.sha256');
    if (update) {
      await mkdir(dirname(hashFile), { recursive: true });
      await writeFile(hashFile, `${actual}\n`);
    }
    expect(actual).toBe((await readFile(hashFile, 'utf8')).trim());
  });

  const outDir = process.env.MSM_SAMPLE_MOB_GECKOLIB_JAVA_OUT;
  it.runIf(outDir !== undefined && bundle === selectedTarget())(
    'writes the project with the real Gradle wrapper for the ejected build',
    async () => {
      const { files, ok } = await run(await engineModWrapper());
      expect(ok).toBe(true);
      await writeTree(files, outDir as string);
    },
  );
});
