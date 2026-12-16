/**
 * The stand-ins beyond the designer's map (ADR 0139 D3 as amended by B938): the preview panel's
 * world map and Try it's **My world generation** read the project's files through
 * `terrain/files.ts` `TerrainFiles`. Without the user's Minecraft files, a project whose lowered
 * files name any of the seven Minecraft ids a design of its own uses gets MCSuperMods' stand-ins
 * for those ids in vanilla's place (listed in `standIns`, key `stand-ins:<target>`), so Blank's
 * World Type is drawn with nothing missing. A flow preset gets none, and with vanilla's files the
 * state is what it was before B938 (the same files, key and hash).
 */

import type { Project } from '@msm/core';
import type { ContentBundle, Json, Target } from '@msm/plugin-api';
import { worldExamples } from '@msm/plugin-library';
import { WORLD_DESIGN_BLANK } from '@msm/plugin-worldgen';
import { builtInTargets } from '@msm/targets';
import { createTerrainWorld, sampleHeights, seedFromText } from '@msm/terrain';
import { beforeEach, describe, expect, it } from 'vitest';
import { bundlePreviewProject } from '../../src/renderer/src/preview/bundle-source';
import { presetById } from '../../src/renderer/src/studios/world-designer/presets';
import { hashText, stableKey } from '../../src/renderer/src/terrain/client';
import {
  forgetVanillaWorldgen,
  hasVanillaFiles,
  TerrainFiles,
  type TerrainFilesState,
} from '../../src/renderer/src/terrain/files';
import { builtInKinds, MemoryWorldgenSession } from '../../src/renderer/src/terrain/LiveMap';
import { standInFiles, standInIds } from '../../src/renderer/src/terrain/stand-ins';
import type { VanillaWorldgenFiles } from '../../src/shared/platform';

const DESIGN_ID = 'demo:my_world';

function projectWith(target: Target, data: Json | ContentBundle): Project {
  const base = {
    formatVersion: 1,
    name: 'Demo',
    namespaces: [{ name: 'demo', elements: [], assets: [] }],
    plugins: [],
    settings: {},
    targets: [target.id],
  } as unknown as Project;
  const bundle: ContentBundle = isBundle(data)
    ? data
    : { elements: [{ id: DESIGN_ID, kind: 'msm:world_design', data }], assets: [] };
  return bundlePreviewProject(base, bundle);
}

function isBundle(data: Json | ContentBundle): data is ContentBundle {
  return typeof data === 'object' && data !== null && !Array.isArray(data) && 'assets' in data;
}

async function filesFor(
  target: Target,
  data: Json | ContentBundle,
  vanilla: VanillaWorldgenFiles | null,
): Promise<TerrainFilesState> {
  const session = new MemoryWorldgenSession(projectWith(target, data), target, builtInKinds());
  const files = new TerrainFiles(session, {
    onFiles: () => undefined,
    readVanilla: async () => vanilla,
    debounceMs: 1,
  });
  const state = await files.refresh();
  files.dispose();
  if (state === null) throw new Error('no files');
  return state;
}

beforeEach(() => forgetVanillaWorldgen());

describe.each(builtInTargets.map((bundle) => [bundle.target.id, bundle.target] as const))(
  'The preview and Try it without the Minecraft folder (%s, B938)',
  (_id, target) => {
    // The World designer is a fact of the target (`worldgen.designer`; ADR 0158 D9).
    const designer = target.worldgen.designer !== undefined;
    it.runIf(designer)(
      "hands on the stand-ins for Blank's ids and its World Type draws with nothing missing",
      async () => {
        const state = await filesFor(target, WORLD_DESIGN_BLANK as Json, null);
        expect(state.problems).toEqual([]);
        expect(state.standIns.length).toBeGreaterThan(0);
        expect(state.standIns.every((id) => standInIds(target).includes(id))).toBe(true);
        expect(state.vanilla).toEqual(standInFiles(target));
        expect(state.vanillaKey).toBe(`stand-ins:${target.id}`);
        // Anything else of Minecraft's still asks for the folder, and the views keep looking.
        expect(state.needsSetUp).toBe(true);
        expect(hasVanillaFiles(state)).toBe(false);
        const world = createTerrainWorld({
          files: { vanilla: state.vanilla, project: state.project },
          source: { preset: DESIGN_ID, dimension: 'minecraft:overworld' },
          seed: seedFromText('12345'),
          facts: state.facts,
        });
        expect(world.unsupported().filter((entry) => entry.kind === 'file')).toEqual([]);
        const heights = sampleHeights(
          world,
          { x0: -512, z0: -512, width: 1024, depth: 1024, step: 32 },
          'surface',
        );
        const above = [...heights].filter((y) => y > world.seaLevel).length;
        expect(above).toBeGreaterThan(0);
        expect(above).toBeLessThan(heights.length);
      },
      60_000,
    );

    it.runIf(designer)(
      'draws the example Four Climes with no Minecraft files',
      async () => {
        const example = worldExamples.find((entry) => entry.id === 'example_world_four_climes');
        if (example === undefined) throw new Error('no Four Climes');
        const bundle = (await example.build({
          namespace: 'demo',
          projectName: 'Worlds',
          target,
          values: {},
        })) as ContentBundle;
        const design = bundle.elements.find((one) => one.kind === 'msm:world_design');
        if (design === undefined) throw new Error('no design');
        const state = await filesFor(target, bundle, null);
        expect(state.standIns.length).toBeGreaterThan(0);
        const world = createTerrainWorld({
          files: { vanilla: state.vanilla, project: state.project },
          source: { preset: design.id, dimension: 'minecraft:overworld' },
          seed: seedFromText('12345'),
          facts: state.facts,
        });
        expect(world.unsupported().filter((entry) => entry.kind === 'file')).toEqual([]);
      },
      60_000,
    );

    it('gives a flow preset no stand-ins', async () => {
      const preset = presetById('islands');
      if (preset === undefined) throw new Error('no preset');
      const state = await filesFor(target, preset.data as Json, null);
      expect(state.standIns).toEqual([]);
      expect(state.vanilla).toBeNull();
      expect(state.vanillaKey).toBeNull();
      expect(state.filesHash).toBe(
        hashText(`none:0|${stableKey(state.facts)}|${stableKey(state.project)}`),
      );
    });

    it("uses vanilla's files, not the stand-ins, when they are there: the state as before B938", async () => {
      const vanilla: VanillaWorldgenFiles = {
        version: target.mcVersion,
        files: { 'worldgen/noise': { 'minecraft:surface': { base_octave: -6, octave_count: 1 } } },
        fileCount: 1,
        resolvedBiomeLists: null,
      } as unknown as VanillaWorldgenFiles;
      const state = await filesFor(target, WORLD_DESIGN_BLANK as Json, vanilla);
      expect(state.standIns).toEqual([]);
      expect(state.vanilla).toBe(vanilla.files);
      const key = `${target.id}:${target.mcVersion}:no-lists`;
      expect(state.vanillaKey).toBe(key);
      expect(state.needsSetUp).toBe(false);
      expect(hasVanillaFiles(state)).toBe(true);
      expect(state.filesHash).toBe(
        hashText(`${key}:1|${stableKey(state.facts)}|${stableKey(state.project)}`),
      );
    });
  },
);
