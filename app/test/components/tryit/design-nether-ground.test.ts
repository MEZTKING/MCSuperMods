/**
 * Try it's **My world generation** on a design's own MCSuperMods Nether without the Minecraft
 * folder (B1048, B1043's first defect): the real path, the project's files through
 * `terrain/files.ts` `TerrainFiles` (which hands on MCSuperMods' stand-ins, since the design's
 * overworld names their ids) and the ground made by the real engine in a worker run in the
 * test's thread. The Nether names no Minecraft data id (ADR 0139 D18 as amended), so its ground
 * carries no stand-in note; the same design's overworld still does.
 */

import type { Project } from '@msm/core';
import type { ContentBundle, Json, Target } from '@msm/plugin-api';
import { WORLD_DESIGN_BLANK, WORLD_DESIGN_MSM_NETHER } from '@msm/plugin-worldgen';
import { builtInTargets } from '@msm/targets';
import * as terrain from '@msm/terrain';
import { beforeEach, describe, expect, it } from 'vitest';
import { bundlePreviewProject } from '../../../src/renderer/src/preview/bundle-source';
import { TerrainClient } from '../../../src/renderer/src/terrain/client';
import {
  forgetVanillaWorldgen,
  TerrainFiles,
  type TerrainFilesState,
} from '../../../src/renderer/src/terrain/files';
import { builtInKinds, MemoryWorldgenSession } from '../../../src/renderer/src/terrain/LiveMap';
import { STAND_IN_NOTE } from '../../../src/renderer/src/terrain/stand-in-note';
import {
  type GeneratedGround,
  type GroundTerrainLink,
  TryItArea,
  toSimFiles,
} from '../../../src/renderer/src/tryit/session-source';
import { localWorker } from '../terrain/fake-engine';
import { demoOutputs, TARGET } from './tryit-fixture';

const DESIGN_ID = 'demo:my_world';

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

/** The project's files as the preview and Try it read them, with no Minecraft folder. */
async function filesWithoutFolder(target: Target, data: Json): Promise<TerrainFilesState> {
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

function linkOver(state: TerrainFilesState) {
  const local = localWorker(terrain);
  const client = new TerrainClient({ createWorker: () => local.worker });
  const link: GroundTerrainLink = {
    client,
    subscribe: () => () => undefined,
    getSnapshot: () => ({ state, error: null }),
    changedAt: () => null,
  };
  return { link, local };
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

async function groundNotes(
  state: TerrainFilesState,
  dimension: string,
): Promise<{ status: string | undefined; notes: readonly string[] }> {
  const { link, local } = linkOver(state);
  const area = new TryItArea({ files: toSimFiles(demoOutputs()), target: TARGET, seed: 2 });
  void area.useGenerated(
    link,
    {
      source: { preset: DESIGN_ID, dimension },
      seed: '12345',
      centre: { x: 8, z: 8 },
      label: 'My world',
      elementId: DESIGN_ID,
      carve: false,
    },
    { retryMs: 0 },
  );
  await settle(local, () => area.generated);
  const out = { status: area.generated?.state.status, notes: area.generated?.state.notes ?? [] };
  area.dispose();
  return out;
}

beforeEach(() => forgetVanillaWorldgen());

const target = (builtInTargets[0] as { target: Target }).target;

describe('Try it on a design with its own MCSuperMods Nether, without the Minecraft folder (B1048)', () => {
  it('shows the stand-in note on the overworld only, never on the Nether that names no Minecraft id', async () => {
    const data = {
      ...(WORLD_DESIGN_BLANK as Record<string, unknown>),
      nether: structuredClone(WORLD_DESIGN_MSM_NETHER),
    } as unknown as Json;
    const state = await filesWithoutFolder(target, data);
    // The design's overworld names the stand-in ids, so the project's files carry them.
    expect(state.standIns.length).toBeGreaterThan(0);

    const nether = await groundNotes(state, 'minecraft:the_nether');
    expect(nether.status).toBe('ready');
    expect(nether.notes).not.toContain(STAND_IN_NOTE);

    const overworld = await groundNotes(state, 'minecraft:overworld');
    expect(overworld.status).toBe('ready');
    expect(overworld.notes).toContain(STAND_IN_NOTE);
  }, 120_000);
});
