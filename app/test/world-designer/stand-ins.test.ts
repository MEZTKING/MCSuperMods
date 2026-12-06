/**
 * The World designer's map without the Minecraft folder (ADR 0139 D3 as amended by B937): a
 * design of its own names seven Minecraft ids (the bedrock floor rule, two ore vein rules, four
 * aquifer noises); without the user's files the designer's map reads MCSuperMods' stand-ins for
 * exactly those ids, so Blank and the example Four Climes draw. The stand-ins are used only when
 * vanilla's files are absent and the design names the ids; with vanilla's files the prepared
 * world is what it was before B937 (the same files, key and hash), and a flow preset never gets
 * them. The design's lowered files are the same either way.
 */

import { createElement, ElementKindRegistry, registerPlugin } from '@msm/core';
import type { ContentBundle, Element, Json, Target } from '@msm/plugin-api';
import { worldExamples } from '@msm/plugin-library';
import worldgenPlugin, { WORLD_DESIGN_BLANK } from '@msm/plugin-worldgen';
import { builtInTargets } from '@msm/targets';
import {
  createTerrainWorld,
  sampleHeights,
  sampleSlice,
  seedFromText,
  type TerrainWorld,
} from '@msm/terrain';
import { describe, expect, it } from 'vitest';
import {
  type DesignerVanilla,
  type DesignKindLike,
  type PreparedDesign,
  prepareDesign,
} from '../../src/renderer/src/studios/world-designer/design-files';
import { presetById } from '../../src/renderer/src/studios/world-designer/presets';
import {
  STAND_IN_NOTE,
  standInFiles,
  standInIds,
  standInsNamed,
} from '../../src/renderer/src/studios/world-designer/stand-ins';
import { hashText, stableKey, type WorldgenFileMap } from '../../src/renderer/src/terrain/client';

const registry = new ElementKindRegistry();
registerPlugin(registry, worldgenPlugin);
const KIND = registry.get('msm:world_design') as unknown as DesignKindLike;

const NO_VANILLA: DesignerVanilla = { files: null, key: null, needsSetUp: true };

function designOf(data: Json, id = 'demo:my_world'): Element {
  return createElement({ id: id as Element['id'], kind: 'msm:world_design', data });
}

function prepare(element: Element, target: Target, vanilla: DesignerVanilla) {
  return prepareDesign({ element, data: element.data, kind: KIND, target, vanilla, seed: '12345' });
}

function worldOf(prepared: PreparedDesign): TerrainWorld {
  return createTerrainWorld({
    files: prepared.spec.files,
    source: prepared.spec.source,
    seed: seedFromText(prepared.spec.seed),
    facts: prepared.spec.facts,
  });
}

/** The notes about files the world could not find. */
function missingFiles(world: TerrainWorld): string[] {
  return world
    .unsupported()
    .filter((entry) => entry.kind === 'file')
    .map((entry) => entry.type);
}

const REGION = { x0: -512, z0: -512, width: 1024, depth: 1024, step: 32 } as const;

describe.each(builtInTargets.map((bundle) => [bundle.target.id, bundle.target] as const))(
  "The designer's map without the Minecraft folder (%s, B937)",
  (_id, target) => {
    const designer = target.worldgen.designer;
    if (designer === undefined) throw new Error('no designer facts');
    const seven = [
      designer.bedrockFloorRule,
      ...designer.oreVeinRules,
      designer.aquiferNoises.barrier,
      designer.aquiferNoises.floodedness,
      designer.aquiferNoises.spread,
      designer.aquiferNoises.lava,
    ];

    it('has stand-ins for exactly the seven ids of the facts, and none of them a Minecraft file', () => {
      expect(seven).toHaveLength(7);
      expect(standInIds(target)).toEqual(seven);
      const files = standInFiles(target) as WorldgenFileMap;
      const ids = Object.values(files).flatMap((folder) => Object.keys(folder));
      expect(ids.sort()).toEqual([...seven].sort());
      expect(Object.keys(files['worldgen/noise'] ?? {}).sort()).toEqual(
        Object.values(designer.aquiferNoises).sort(),
      );
      expect(Object.keys(files['worldgen/material_rule'] ?? {}).sort()).toEqual(
        [designer.bedrockFloorRule, ...designer.oreVeinRules].sort(),
      );
      expect(STAND_IN_NOTE).toContain('Approximate without your Minecraft folder');
    });

    it('draws Blank with no Minecraft files: nothing missing, land and sea, bedrock at the floor', async () => {
      const element = designOf(WORLD_DESIGN_BLANK);
      // Without the stand-ins the seven ids are what is missing (the gap B937 closes).
      const lowered = await prepare(element, target, NO_VANILLA);
      const bare = createTerrainWorld({
        files: { vanilla: null, project: lowered.files },
        source: lowered.spec.source,
        seed: seedFromText('12345'),
        facts: lowered.spec.facts,
      });
      const gaps = missingFiles(bare);
      expect(gaps.length).toBeGreaterThan(0);
      expect(gaps.every((type) => seven.some((id) => type.endsWith(`/${id}`)))).toBe(true);

      expect(lowered.standIns).toEqual(seven);
      expect(lowered.vanillaKey).toBe(`designer-stand-ins:${target.id}`);
      const world = worldOf(lowered);
      expect(missingFiles(world)).toEqual([]);
      // The stand-ins themselves draw in full: the only note on them is the ore vein rule's own
      // "about right", which the real files get too.
      const onStandIns = world.unsupported().filter((entry) => seven.includes(entry.where));
      expect(onStandIns.map((entry) => entry.type)).toEqual([
        'minecraft:ore_vein',
        'minecraft:ore_vein',
      ]);
      const heights = sampleHeights(world, REGION, 'surface');
      const above = [...heights].filter((y) => y > world.seaLevel).length;
      expect(above).toBeGreaterThan(0);
      expect(above).toBeLessThan(heights.length);
      const cut = sampleSlice(world, {
        axis: 'x',
        at: 0,
        from: -256,
        to: 256,
        step: 1,
        yStep: 1,
      });
      expect(cut.palette).toContain('minecraft:bedrock');
      // Both stand-in veins make ore in their bands of heights.
      expect(cut.palette).toContain('minecraft:copper_ore');
      expect(cut.palette).toContain('minecraft:deepslate_iron_ore');
    }, 60_000);

    it('draws the example Four Climes with no Minecraft files', async () => {
      const example = worldExamples.find((entry) => entry.id === 'example_world_four_climes');
      if (example === undefined) throw new Error('no Four Climes');
      const bundle = (await example.build({
        namespace: 'demo',
        projectName: 'Worlds',
        target,
        values: {},
      })) as ContentBundle;
      const entry = bundle.elements.find((one) => one.kind === 'msm:world_design');
      if (entry === undefined) throw new Error('no design');
      const prepared = await prepare(designOf(entry.data, entry.id), target, NO_VANILLA);
      expect(prepared.standIns.length).toBeGreaterThan(0);
      expect(missingFiles(worldOf(prepared))).toEqual([]);
    }, 60_000);

    it('gives a flow preset no stand-ins: its world is made as before', async () => {
      for (const id of ['islands', 'mountains', 'one_biome', 'caves_only', 'empty_sky']) {
        const preset = presetById(id);
        if (preset === undefined) throw new Error(`no preset ${id}`);
        const prepared = await prepare(designOf(preset.data), target, NO_VANILLA);
        expect(prepared.standIns, id).toEqual([]);
        expect(prepared.spec.files.vanilla, id).toBeNull();
        expect(prepared.vanillaKey, id).toBeNull();
        expect(prepared.filesHash, id).toBe(
          hashText(`none|${stableKey(prepared.facts)}|${stableKey(prepared.files)}`),
        );
      }
    });

    it("uses vanilla's files, not the stand-ins, when they are there: the world as before B937", async () => {
      const vanillaFiles: WorldgenFileMap = {
        'worldgen/noise': {
          [designer.aquiferNoises.barrier]: {
            base_octave: -2,
            octave_count: 1,
            amplitude_modifiers: [1],
          },
        },
      };
      const vanilla: DesignerVanilla = {
        files: vanillaFiles,
        key: 'designer:jar',
        needsSetUp: false,
      };
      const element = designOf(WORLD_DESIGN_BLANK);
      const prepared = await prepare(element, target, vanilla);
      expect(prepared.standIns).toEqual([]);
      expect(prepared.spec.files.vanilla).toBe(vanillaFiles);
      expect(prepared.vanillaKey).toBe('designer:jar');
      expect(prepared.filesHash).toBe(
        hashText(`designer:jar|${stableKey(prepared.facts)}|${stableKey(prepared.files)}`),
      );
      // The design's own files do not depend on where Minecraft's come from.
      const without = await prepare(element, target, NO_VANILLA);
      expect(stableKey(without.files)).toBe(stableKey(prepared.files));
    });

    it('finds the ids by value, never by a random name', () => {
      const files: WorldgenFileMap = {
        'worldgen/noise_settings': {
          'demo:a': {
            surface_rule: {
              type: 'minecraft:vertical_gradient',
              random_name: designer.bedrockFloorRule,
            },
          },
        },
      };
      expect(standInsNamed(files, target)).toEqual([]);
      const named: WorldgenFileMap = {
        'worldgen/noise_settings': {
          'demo:a': { rules: [designer.oreVeinRules[1], designer.bedrockFloorRule] },
        },
      };
      expect(standInsNamed(named, target)).toEqual([
        designer.bedrockFloorRule,
        designer.oreVeinRules[1],
      ]);
    });
  },
);
