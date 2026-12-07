/**
 * Carved caves through the real engine (B1037, ADR 0139 D20 as amended): the words the app shows
 * are the engine's own label, and a land kind of my own's **Carved caves** switch (its carvers,
 * ADR 0139 D6) now changes the Side cut. The design is lowered as the preview panel lowers it
 * (`TerrainFiles` over a memory session), drawn without the Minecraft folder (the stand-ins), and
 * the carver files its land names are written here for the test (no vanilla file is read).
 */

import type { Project } from '@msm/core';
import type { ContentBundle, Json, Target } from '@msm/plugin-api';
import { WORLD_DESIGN_BLANK } from '@msm/plugin-worldgen';
import { builtInTargets } from '@msm/targets';
import {
  CARVED_ABOUT_RIGHT,
  createTerrainWorld,
  type PaletteGrid,
  sampleSlice,
  seedFromText,
  type WorldgenFileMap,
} from '@msm/terrain';
import { beforeEach, describe, expect, it } from 'vitest';
import { bundlePreviewProject } from '../../../src/renderer/src/preview/bundle-source';
import { CARVED_ABOUT_RIGHT_NOTE } from '../../../src/renderer/src/terrain/carved-note';
import {
  forgetVanillaWorldgen,
  TerrainFiles,
  type TerrainFilesState,
} from '../../../src/renderer/src/terrain/files';
import { builtInKinds, MemoryWorldgenSession } from '../../../src/renderer/src/terrain/LiveMap';
import { cutRegion } from '../../../src/renderer/src/terrain/SideCut';

const DESIGN_ID = 'demo:my_world';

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

function projectWith(target: Target, data: Json): Project {
  const base = {
    formatVersion: 1,
    name: 'Demo',
    namespaces: [{ name: 'demo', elements: [], assets: [] }],
    plugins: [],
    settings: {},
    targets: [target.id],
  } as unknown as Project;
  const bundle: ContentBundle = {
    elements: [{ id: DESIGN_ID, kind: 'msm:world_design', data }],
    assets: [],
  };
  return bundlePreviewProject(base, bundle);
}

async function filesFor(target: Target, data: Json): Promise<TerrainFilesState> {
  const session = new MemoryWorldgenSession(projectWith(target, data), target, builtInKinds());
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

/** Blank with one land kind of my own everywhere, its carvers switch `on`. */
function ownLand(on: boolean): Json {
  const data = structuredClone(WORLD_DESIGN_BLANK) as Record<string, Record<string, unknown>>;
  (data as Record<string, unknown>).lands = [
    { id: 'gold', name: 'Gold hills', look: 'plains', carvers: on },
  ];
  (data.biomes as Record<string, unknown>).list = [{ land: 'gold', share: 100 }];
  return data as Json;
}

/** The Side cut at the view's default zoom, carved or not. */
function cut(target: Target, state: TerrainFilesState, carve: boolean): PaletteGrid {
  const carvers = target.worldgen.designer?.carvers ?? [];
  const vanilla: WorldgenFileMap = {
    ...(state.vanilla ?? {}),
    'worldgen/carver': Object.fromEntries(carvers.map((id) => [id, CAVE])),
  };
  const world = createTerrainWorld({
    files: { vanilla, project: state.project },
    source: { preset: DESIGN_ID, dimension: 'minecraft:overworld' },
    seed: seedFromText('12345'),
    facts: state.facts,
  });
  return sampleSlice(world, cutRegion({ x: 0, z: 0, zoom: 4 }, 'x', world.height), { carve });
}

/** Cells that differ between two cuts of the same region. */
function differing(a: PaletteGrid, b: PaletteGrid): number {
  let n = 0;
  for (let i = 0; i < a.cells.length; i += 1) {
    if (a.palette[a.cells[i] as number] !== b.palette[b.cells[i] as number]) n += 1;
  }
  return n;
}

beforeEach(() => forgetVanillaWorldgen());

describe('carved caves through the engine (B1037)', () => {
  it("the app's label is the engine's own words", () => {
    expect(CARVED_ABOUT_RIGHT_NOTE).toBe(CARVED_ABOUT_RIGHT.drawnInstead);
    expect(CARVED_ABOUT_RIGHT.aboutRight).toBe(true);
  });

  const target = builtInTargets[0]?.target as Target;
  it(`a land kind of my own's carvers switch changes the Side cut (${target.id})`, async () => {
    expect(target.worldgen.designer?.carvers.length).toBeGreaterThan(0);
    const on = await filesFor(target, ownLand(true));
    expect(on.problems).toEqual([]);
    const carvedOn = cut(target, on, true);
    expect(differing(carvedOn, cut(target, on, false))).toBeGreaterThan(50);

    const off = await filesFor(target, ownLand(false));
    expect(off.problems).toEqual([]);
    // Its biome lists no carver: carving the cut changes nothing.
    expect(differing(cut(target, off, true), cut(target, off, false))).toBe(0);
  }, 60_000);
});
