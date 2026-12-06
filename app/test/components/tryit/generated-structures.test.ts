/**
 * Buildings on My world generation (B642, ADR 0122 D8; live worldgen's reserve B595): the
 * generated ground places a jigsaw structure's pieces where the structure set's markers stand, on
 * the land, through the real terrain engine and the real structures host (both in this thread),
 * over the engine's hand-written hills and MSM's own made-up pool. No Mojang file.
 */

import type { Project } from '@msm/plugin-api';
import { GROUND_AIR } from '@msm/sim';
import * as terrain from '@msm/terrain';
import { describe, expect, it } from 'vitest';
import { hillsFiles } from '../../../../packages/terrain/test/fixture';
import { AssemblyClient } from '../../../src/renderer/src/liveviews/structures/assembly/client';
import { NOT_SET_UP_VANILLA_PIECES } from '../../../src/renderer/src/liveviews/structures/vanilla-pieces';
import { TerrainClient, type WorldgenFileMap } from '../../../src/renderer/src/terrain/client';
import type { TerrainFilesState } from '../../../src/renderer/src/terrain/files';
import { LAND_PIECE_WORDS, structureMarkers } from '../../../src/renderer/src/terrain/markers';
import {
  assembleForGround,
  type GeneratedGround,
  type GroundStructures,
  type GroundTerrainLink,
  TryItArea,
  toSimFiles,
} from '../../../src/renderer/src/tryit/session-source';
import { element, hostWorker, pool, projectOf } from '../liveviews/structures/assembly-fixtures';
import { localWorker } from '../terrain/fake-engine';
import { demoOutputs, TARGET } from './tryit-fixture';

const FACTS = { dataFolders: [], approximate: [] as ('end' | 'biome_layout')[] };

/** A hut of gold: a 3 by 2 by 3 template, gold floor and a gold block on top in the middle. */
function hutProject(): Project {
  const blocks: number[][] = [];
  for (let x = 0; x < 3; x += 1) for (let z = 0; z < 3; z += 1) blocks.push([x, 0, z, 0]);
  blocks.push([1, 1, 1, 0]);
  return projectOf(
    pool('demo:start', 'demo:hut'),
    element('demo:hut', 'minecraft:structure_template', {
      size: [3, 2, 3],
      palette: ['minecraft:gold_block'],
      blocks,
      jigsaws: [],
    }),
  );
}

/** The hills with a structure set placing the hut every 2 chunks (separation 1). */
function hutFiles(): WorldgenFileMap {
  return hillsFiles(undefined, {
    'worldgen/structure_set': {
      'demo:huts': {
        structures: [{ structure: 'demo:hut', weight: 1 }],
        placement: { type: 'minecraft:random_spread', spacing: 2, separation: 1, salt: 7 },
      },
    },
    'worldgen/structure': {
      'demo:hut': {
        type: 'minecraft:jigsaw',
        start_pool: 'demo:start',
        size: 1,
        start_height: { absolute: 0 },
        project_start_to_heightmap: 'WORLD_SURFACE_WG',
        max_distance_from_center: 16,
        biomes: ['msm:meadow'],
        spawn_overrides: {},
        step: 'surface_structures',
      },
    },
  });
}

function link(project: WorldgenFileMap): {
  link: GroundTerrainLink;
  local: ReturnType<typeof localWorker>;
} {
  const local = localWorker(terrain);
  const client = new TerrainClient({ createWorker: () => local.worker });
  const state: TerrainFilesState = {
    target: TARGET,
    facts: FACTS,
    project,
    vanilla: null,
    vanillaKey: null,
    needsSetUp: false,
    standIns: [],
    filesHash: 'h0',
    problems: [],
  };
  return {
    local,
    link: {
      client,
      subscribe: () => () => {},
      getSnapshot: () => ({ state, error: null }),
    },
  };
}

async function settle(
  local: ReturnType<typeof localWorker>,
  ground: () => GeneratedGround | null,
): Promise<void> {
  for (let i = 0; i < 400; i += 1) {
    await local.flush();
    await new Promise((done) => setTimeout(done, 0));
    const status = ground()?.state.status;
    if (status === 'ready' || status === 'error' || status === 'needsSetUp') {
      await local.flush();
      return;
    }
  }
  throw new Error(`The ground did not settle: ${ground()?.state.status}`);
}

const SPEC = {
  source: { dimension: 'msm:test' },
  seed: '0',
  centre: { x: 5, z: -20 },
  label: 'Test',
  elementId: 'msm:test',
};

describe('buildings where the markers stand (B642)', () => {
  it('places the hut at each marker that reaches the window, on the land', async () => {
    const files = hutFiles();
    const { link: terrainLink, local } = link(files);
    const project = hutProject();
    const assemblies = new AssemblyClient({ createWorker: () => hostWorker() });
    const asked: (readonly [number, number, number])[] = [];
    const structures: GroundStructures = {
      assemble: (request) => {
        asked.push(request.origin);
        return assembleForGround({
          project,
          ...request,
          vanilla: null,
          pieces: NOT_SET_UP_VANILLA_PIECES,
          client: assemblies,
        });
      },
    };
    const area = new TryItArea({ files: toSimFiles(demoOutputs()), target: TARGET, seed: 2 });
    const started = area.useGenerated(terrainLink, SPEC, { retryMs: 0, structures });
    await settle(local, () => area.generated);
    await started;
    expect(area.generated?.state.status).toBe('ready');
    const window = area.generatedWindow;
    if (window === null) throw new Error('no window');

    // The markers the map draws over the same region: the starts come from them.
    const markers = structureMarkers({
      project: files,
      vanilla: null,
      seed: 0n,
      region: { x0: window.x0 - 128, z0: window.z0 - 128, width: 304, depth: 304 },
    }).markers;
    expect(asked.length).toBeGreaterThan(0);
    for (const origin of asked) {
      expect(markers.some((m) => m.chunkX * 16 === origin[0] && m.chunkZ * 16 === origin[2])).toBe(
        true,
      );
    }

    // Each hut stands on the land at its start chunk's corner: like the game, its floor takes the
    // place of the top block there (one below the first free block), with the land under it.
    let gold = 0;
    let onLand = 0;
    for (const [x0, y0, z0] of asked) {
      const ax = x0 - window.x0;
      const ay = y0 - 1 - window.y0;
      const az = z0 - window.z0;
      if (ax < 0 || az < 0 || ay < 1 || ax >= window.sizeX || az >= window.sizeZ) continue;
      if (ay >= window.sizeY) continue;
      if (area.source.world.get({ x: ax, y: ay, z: az })?.name !== 'minecraft:gold_block') continue;
      gold += 1;
      const under = area.source.world.get({ x: ax, y: ay - 1, z: az })?.name ?? GROUND_AIR;
      if (under !== GROUND_AIR && under !== 'minecraft:gold_block') onLand += 1;
    }
    expect(gold).toBeGreaterThan(0);
    expect(onLand).toBe(gold);
    expect(area.generated?.state.notes).toContain(LAND_PIECE_WORDS.aboutRight);
    expect(area.generated?.state.notes).toContain(LAND_PIECE_WORDS.level);
  }, 60_000);

  it('without an assembler the land has no buildings, as before', async () => {
    const { link: terrainLink, local } = link(hutFiles());
    const area = new TryItArea({ files: toSimFiles(demoOutputs()), target: TARGET, seed: 2 });
    const started = area.useGenerated(terrainLink, SPEC, { retryMs: 0 });
    await settle(local, () => area.generated);
    await started;
    expect(area.generated?.state.notes).not.toContain(LAND_PIECE_WORDS.aboutRight);
    let gold = 0;
    for (let x = 0; x < 48; x += 1)
      for (let y = 0; y < 32; y += 1)
        for (let z = 0; z < 48; z += 1)
          if (area.source.world.get({ x, y, z })?.name === 'minecraft:gold_block') gold += 1;
    expect(gold).toBe(0);
  }, 60_000);
});
