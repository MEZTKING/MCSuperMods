/**
 * The Java project eject of `fixtures/sample-client` (ADR 0033, ADR 0142 D10 as amended): every client-batch feature
 * of the fixture as a Java project (the targets that have one), whose jar `SampleClientParityTest` runs on in CI.
 *
 * - The export has no error and no warning but project ids the vanilla registries do not know, apart from those of
 *   {@link WAITING_FOR_B1014}: the client features B1014 and B1014b bring to the eject. The test passes while any of them is still reported; the close (B1017) removes the
 *   list, so from then on nothing of the fixture may be left out.
 * - The scripts are ejected (B1013): `msm_scripts/<namespace>/script/workshop.js`, no `msm/` definitions.
 * - With `MSM_SAMPLE_CLIENT_JAVA_OUT` (a folder), the project is written there with the real wrapper from
 *   `engine-mod/` for `./gradlew build` (CI's ejected build).
 *
 * No tree hash is pinned yet: the eject of the client features (B1014, B1014b) still changes the tree; the close pins
 * it.
 * CI's ejected build of this fixture waits for the same work (`SAMPLE_CLIENT_EJECT` in `.github/workflows/ci.yml`).
 */
import { join } from 'node:path';
import { ElementKindRegistry, registerPlugin } from '@msm/core';
import type { Plugin, Problem } from '@msm/plugin-api';
import blocksItemsPlugin from '@msm/plugin-blocks-items';
import controlsPlugin from '@msm/plugin-controls';
import dataPackPlugin from '@msm/plugin-datapack';
import entitiesPlugin from '@msm/plugin-entities';
import modelsAnimPlugin from '@msm/plugin-models-anim';
import resourcePackPlugin from '@msm/plugin-resourcepack';
import scriptingPlugin from '@msm/plugin-scripting';
import { builtInTargets } from '@msm/targets';
import { describe, expect, it, vi } from 'vitest';
import {
  engineModWrapper,
  exportJavaProject,
  repoRoot,
  STUB_WRAPPER,
  writeTree,
} from './sample-java';
import { selectedTarget } from './selected-target';

// Transpiling the script and copying the engine takes a few seconds.
vi.setConfig({ testTimeout: 60_000 });

const sampleRoot = join(repoRoot, 'fixtures', 'sample-client');
const PLUGINS: readonly Plugin[] = [
  resourcePackPlugin,
  dataPackPlugin,
  blocksItemsPlugin,
  entitiesPlugin,
  modelsAnimPlugin,
  scriptingPlugin,
  controlsPlugin,
];
const registry = new ElementKindRegistry();
for (const plugin of PLUGINS) registerPlugin(registry, plugin);
const meta = {
  msmVersion: '1.5.23',
  plugins: [
    'msm.blocks-items',
    'msm.controls',
    'msm.datapack',
    'msm.entities',
    'msm.models-anim',
    'msm.resourcepack',
    'msm.scripting',
  ],
};
const NAMESPACE = 'msm_sample_client';
const RESOURCES = 'src/main/resources';
const unexpected = (problem: Problem): boolean =>
  problem.severity === 'error' ||
  (problem.severity === 'warning' && problem.code !== 'schema.unknown-id');

/**
 * The definitions whose client features are not all in the eject yet (B1014 and B1014b bring them): the screens, the
 * machines' slots, the held items, aim and variants, the emitters, the fluid's fog, the HUD element and the key bind. A
 * problem waits when it is one of the eject's refusals and its file or message names one of these files.
 */
const WAITING_CODES = new Set(['export.not-in-eject', 'export.java-generation-failed']);
const WAITING_FOR_B1014: readonly string[] = [
  'block/alloy_furnace.json',
  'block/display_pedestal.json',
  'block/lid_chest.json',
  'block/sea_portal.json',
  'block/stone_crusher.json',
  'block/tool_crate.json',
  'entity/camp_archer.json',
  'entity/crossbow_archer.json',
  'fluid/bog_water.json',
  'hud/captain_line.json',
  'item/smoke_bomb.json',
  'item/sparkling_wand.json',
  'key_bind/call_captain.json',
  'screen/alloy_furnace_screen.json',
  'screen/stone_crusher_screen.json',
  'screen/tool_crate_screen.json',
].map((file) => `msm/${NAMESPACE}/${file}`);
const waiting = (problem: Problem): boolean =>
  WAITING_CODES.has(problem.code) &&
  WAITING_FOR_B1014.some((file) => problem.file === file || problem.message.includes(file));

describe.each(
  builtInTargets
    .filter((bundle) => bundle.target.loadJavaProject !== undefined)
    .map((bundle) => [bundle.target.id, bundle] as const),
)('sample client Java project (%s)', (_id, bundle) => {
  const run = (wrapper = STUB_WRAPPER) =>
    exportJavaProject({ root: sampleRoot, registry, bundle, meta, wrapper });

  it('ejects every feature of the fixture, the script included', async () => {
    const { files, problems, ok } = await run();
    const left = problems.filter(unexpected);
    expect(left.filter((problem) => !waiting(problem))).toEqual([]);
    if (left.length > 0) return; // the eject waits for B1014; see WAITING_FOR_B1014
    expect(ok).toBe(true);
    const paths = [...files.keys()];
    expect(paths).toContain(`${RESOURCES}/fabric.mod.json`);
    expect(paths).toContain(`${RESOURCES}/msm_scripts/${NAMESPACE}/script/workshop.js`);
    expect(
      paths.some((path) => path.startsWith('msm/') || path.startsWith(`${RESOURCES}/msm/`)),
    ).toBe(false);
  });

  const outDir = process.env.MSM_SAMPLE_CLIENT_JAVA_OUT;
  it.runIf(outDir !== undefined && bundle === selectedTarget())(
    'writes the project with the real Gradle wrapper for the ejected build',
    async () => {
      const { files, ok } = await run(await engineModWrapper());
      expect(ok).toBe(true);
      await writeTree(files, outDir as string);
    },
  );
});
