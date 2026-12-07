/**
 * The World designer's Side cut and the project's own carver files (B1048, B1043's second
 * defect). A land kind of my own with its carvers on names Minecraft's carvers by id; without the
 * Minecraft folder the project brings them itself (as the e2e `world-designer-2-path` does). The
 * designer's map used to draw only the design's lowered files and the stand-ins, so its cut said
 * carved caves were about right and drew none; now `prepareDesign` lays the project's biome,
 * carver and carver tag files the design reaches under its own (`terrain/reach.ts`
 * `projectFilesForDesign`, from the preview panel's files), and the cut's line says why nothing
 * is carved when nothing can be (`carvingCheck`, `carvedNoteFor`).
 */

import type { Project } from '@msm/core';
import { ElementKindRegistry, registerPlugin } from '@msm/core';
import type { ContentBundle, Element, Json, Target } from '@msm/plugin-api';
import worldgenPlugin, { WORLD_DESIGN_BLANK } from '@msm/plugin-worldgen';
import { builtInTargets } from '@msm/targets';
import { createTerrainWorld, type PaletteGrid, sampleSlice, seedFromText } from '@msm/terrain';
import { beforeEach, describe, expect, it } from 'vitest';
import { bundlePreviewProject } from '../../src/renderer/src/preview/bundle-source';
import {
  type DesignerVanilla,
  type DesignKindLike,
  designDimension,
  type PreparedDesign,
  prepareDesign,
} from '../../src/renderer/src/studios/world-designer/design-files';
import {
  CARVED_ABOUT_RIGHT_NOTE,
  CARVED_NONE_MISSING_NOTE,
  CARVED_NONE_NAMED_NOTE,
  carvedNoteFor,
  missingCarverLines,
} from '../../src/renderer/src/terrain/carved-note';
import type { WorldgenFileMap } from '../../src/renderer/src/terrain/client';
import {
  forgetVanillaWorldgen,
  TerrainFiles,
  type TerrainFilesState,
} from '../../src/renderer/src/terrain/files';
import { builtInKinds, MemoryWorldgenSession } from '../../src/renderer/src/terrain/LiveMap';
import { carvingCheck, projectFilesForDesign } from '../../src/renderer/src/terrain/reach';
import { cutRegion } from '../../src/renderer/src/terrain/SideCut';

const DESIGN_ID = 'demo:my_world';
const registry = new ElementKindRegistry();
registerPlugin(registry, worldgenPlugin);
const KIND = registry.get('msm:world_design') as unknown as DesignKindLike;
const NO_VANILLA: DesignerVanilla = { files: null, key: null, needsSetUp: true };

/** A cave carver of the test's own that always carves, low under the land. */
const CAVE = {
  type: 'minecraft:cave',
  probability: 1,
  count: { type: 'minecraft:uniform', min_inclusive: 3, max_inclusive: 5 },
  y: {
    type: 'minecraft:uniform',
    min_inclusive: { absolute: -40 },
    max_inclusive: { absolute: 40 },
  },
  thickness: { type: 'minecraft:trapezoid', min: 0, max: 3, plateau: 1 },
  horizontal_radius_multiplier: 1,
  vertical_radius_multiplier: 1,
  floor_level: -0.7,
  room_vertical_radius_multiplier: 1,
};

/** Blank with one land kind of my own everywhere, its carvers switch `on`. */
function ownLand(on: boolean): Json {
  const data = structuredClone(WORLD_DESIGN_BLANK) as Record<string, Record<string, unknown>>;
  (data as Record<string, unknown>).lands = [
    { id: 'gold', name: 'Gold hills', look: 'plains', carvers: on },
  ];
  (data.biomes as Record<string, unknown>).list = [{ land: 'gold', share: 100 }];
  (data.biomes as Record<string, unknown>).sea_biomes = false;
  return data as Json;
}

/** The project: the design, and the carvers its land names as the project's own files. */
function projectWith(target: Target, data: Json, carvers: readonly string[]): Project {
  const base = {
    formatVersion: 1,
    name: 'Demo',
    namespaces: [
      { name: 'demo', elements: [], assets: [] },
      { name: 'minecraft', elements: [], assets: [] },
    ],
    plugins: [],
    settings: {},
    targets: [target.id],
  } as unknown as Project;
  const bundle: ContentBundle = {
    elements: [
      { id: DESIGN_ID, kind: 'msm:world_design', data },
      ...carvers.map((id) => ({
        id: id as `${string}:${string}`,
        kind: 'minecraft:worldgen/carver',
        data: CAVE as Json,
      })),
    ],
    assets: [],
  };
  return bundlePreviewProject(base, bundle);
}

/** The project's files as the preview panel reads them (no Minecraft folder). */
async function panelFiles(project: Project, target: Target): Promise<TerrainFilesState> {
  const session = new MemoryWorldgenSession(project, target, builtInKinds());
  const files = new TerrainFiles(session, {
    onFiles: () => undefined,
    readVanilla: async () => null,
    debounceMs: 1,
  });
  const state = await files.refresh();
  files.dispose();
  if (state === null) throw new Error('no files');
  return state;
}

function designElement(project: Project): Element {
  for (const namespace of project.namespaces) {
    for (const element of namespace.elements) {
      if (element.id === DESIGN_ID) return element as Element;
    }
  }
  throw new Error('no design');
}

/** The designer's Side cut of a prepared design, carved or not. */
function cut(prepared: PreparedDesign, carve: boolean): PaletteGrid {
  const world = createTerrainWorld({
    files: prepared.spec.files,
    source: prepared.spec.source,
    seed: seedFromText(prepared.spec.seed),
    facts: prepared.spec.facts,
  });
  return sampleSlice(world, cutRegion({ x: 0, z: 0, zoom: 4 }, 'x', world.height), { carve });
}

function differing(a: PaletteGrid, b: PaletteGrid): number {
  let n = 0;
  for (let i = 0; i < a.cells.length; i += 1) {
    if (a.palette[a.cells[i] as number] !== b.palette[b.cells[i] as number]) n += 1;
  }
  return n;
}

function checkOf(prepared: PreparedDesign) {
  return carvingCheck(designDimension(prepared.files, DESIGN_ID), {
    project: prepared.files,
    vanilla: prepared.spec.files.vanilla,
  });
}

beforeEach(() => forgetVanillaWorldgen());

const target = (builtInTargets[0] as { target: Target }).target;
const carvers = target.worldgen.designer?.carvers ?? [];

describe("the designer's Side cut and the project's own carver files (B1048)", () => {
  it("carves with the project's carver files, as the preview panel does", async () => {
    expect(carvers.length).toBeGreaterThan(0);
    const project = projectWith(target, ownLand(true), carvers);
    const panel = await panelFiles(project, target);
    expect(Object.keys(panel.project['worldgen/carver'] ?? {})).toEqual(
      expect.arrayContaining([...carvers]),
    );
    const element = designElement(project);
    const prepared = await prepareDesign({
      element,
      data: element.data,
      kind: KIND,
      target,
      vanilla: NO_VANILLA,
      seed: '12345',
      projectFiles: panel.project,
    });
    // The project's carvers are laid under the design's files; the design's own stay its own.
    expect(Object.keys(prepared.files['worldgen/carver'] ?? {}).sort()).toEqual(
      [...carvers].sort(),
    );
    expect(differing(cut(prepared, true), cut(prepared, false))).toBeGreaterThan(50);
    const check = checkOf(prepared);
    // Only Minecraft's river (the design's rivers) is missing without the folder: no carver file.
    expect(check.missing.map((part) => part.type)).toEqual(['worldgen/biome/minecraft:river']);
    expect(check.carvers.slice().sort()).toEqual([...carvers].sort());
    expect(carvedNoteFor(true, check)).toBe(CARVED_ABOUT_RIGHT_NOTE);
  }, 60_000);

  it('says why nothing is carved when the carver files are missing', async () => {
    const project = projectWith(target, ownLand(true), []);
    const element = designElement(project);
    const prepared = await prepareDesign({
      element,
      data: element.data,
      kind: KIND,
      target,
      vanilla: NO_VANILLA,
      seed: '12345',
      projectFiles: (await panelFiles(project, target)).project,
    });
    expect(differing(cut(prepared, true), cut(prepared, false))).toBe(0);
    const check = checkOf(prepared);
    expect(check.known).toBe(true);
    expect(check.carvers).toEqual([]);
    expect(carvedNoteFor(true, check)).toBe(CARVED_NONE_MISSING_NOTE);
    const lines = missingCarverLines(check);
    for (const id of carvers) {
      expect(lines).toContain(
        `worldgen/carver/${id} is missing (named in demo:my_world/gold). No carved caves from it: the file is missing.`,
      );
    }
    // Off: the switch's own line.
    expect(carvedNoteFor(false, check)).not.toBe(CARVED_NONE_MISSING_NOTE);
  }, 60_000);

  it('lays in no carver when no biome names one', async () => {
    const project = projectWith(target, ownLand(false), carvers);
    const element = designElement(project);
    const prepared = await prepareDesign({
      element,
      data: element.data,
      kind: KIND,
      target,
      vanilla: NO_VANILLA,
      seed: '12345',
      projectFiles: (await panelFiles(project, target)).project,
    });
    // No biome names them, so the project's carvers are not laid in.
    expect(prepared.files['worldgen/carver']).toBeUndefined();
    expect(differing(cut(prepared, true), cut(prepared, false))).toBe(0);
    // Minecraft's river is missing without the folder, so the line says so rather than none.
    const check = checkOf(prepared);
    expect(check.carvers).toEqual([]);
    expect(carvedNoteFor(true, check)).not.toBe(CARVED_ABOUT_RIGHT_NOTE);
  }, 60_000);

  it('says no biome names a carver when every biome file is there and names none', () => {
    const dimension = {
      generator: {
        type: 'minecraft:noise',
        biome_source: { type: 'minecraft:fixed', biome: 'demo:plain' },
      },
    };
    const files = {
      project: { 'worldgen/biome': { 'demo:plain': { carvers: [] } } },
      vanilla: null,
    };
    const check = carvingCheck(dimension, files);
    expect(check).toEqual({ known: true, carvers: [], missing: [] });
    expect(carvedNoteFor(true, check)).toBe(CARVED_NONE_NAMED_NOTE);
    // A preset's list of biomes cannot be read from the files: the usual line.
    const preset = carvingCheck(
      {
        generator: {
          type: 'minecraft:noise',
          biome_source: { type: 'minecraft:multi_noise', preset: 'minecraft:overworld' },
        },
      },
      files,
    );
    expect(preset.known).toBe(false);
    expect(carvedNoteFor(true, preset)).toBe(CARVED_ABOUT_RIGHT_NOTE);
  });
});

describe("the project's files a design reaches (B1048)", () => {
  const design: WorldgenFileMap = {
    'worldgen/world_preset': { 'demo:w': { biome: 'minecraft:plains', own: 'demo:w/gold' } },
    'worldgen/biome': { 'demo:w/gold': { carvers: '#demo:caves' } },
  };
  const project: WorldgenFileMap = {
    'worldgen/biome': {
      // A Minecraft biome the project replaces, which the design names.
      'minecraft:plains': { carvers: ['demo:ravine'] },
      // The design's own biome as last saved: never taken from the project.
      'demo:w/gold': { carvers: ['demo:stale'] },
      'minecraft:desert': { carvers: ['demo:never'] },
    },
    'worldgen/carver': {
      'demo:ravine': { type: 'minecraft:canyon' },
      'demo:cave': { type: 'minecraft:cave' },
      'demo:stale': { type: 'minecraft:cave' },
      'demo:never': { type: 'minecraft:cave' },
    },
    'tags/worldgen/carver': { 'demo:caves': { values: ['demo:cave'] } },
    'worldgen/noise': { 'minecraft:plains': { amplitudes: [1] } },
  };

  it('takes the biomes it names, their carvers and carver tags, never its own ids', () => {
    expect(projectFilesForDesign(design, project, 'demo:w')).toEqual({
      'worldgen/biome': { 'minecraft:plains': { carvers: ['demo:ravine'] } },
      'worldgen/carver': {
        'demo:ravine': { type: 'minecraft:canyon' },
        'demo:cave': { type: 'minecraft:cave' },
      },
      'tags/worldgen/carver': { 'demo:caves': { values: ['demo:cave'] } },
    });
  });
});
