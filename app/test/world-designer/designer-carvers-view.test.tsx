// @vitest-environment happy-dom
/**
 * The World designer's Side cut and the project's own carver files, on the screen (B1048): the
 * map reads the project's lowered files (the preview panel's, here a link of the test's own), lays
 * the carvers the design's biome names under the design's files when it makes its world, draws
 * again when they arrive, and the line under **Carved caves** says why nothing is carved while
 * the carver file is missing.
 */

import type { Element, Json, OutputFile, Project, Target } from '@msm/plugin-api';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StudioProps } from '../../src/renderer/src/studios/types';
import type { ProjectFilesLink } from '../../src/renderer/src/studios/world-designer/DesignerMap';
import { presetById } from '../../src/renderer/src/studios/world-designer/presets';
import WorldDesigner from '../../src/renderer/src/studios/world-designer/WorldDesigner';
import {
  CARVED_ABOUT_RIGHT_NOTE,
  CARVED_NONE_MISSING_NOTE,
} from '../../src/renderer/src/terrain/carved-note';
import {
  TerrainClient,
  type WorkerInbound,
  type WorldgenFileMap,
} from '../../src/renderer/src/terrain/client';
import {
  forgetVanillaWorldgen,
  type TerrainFilesState,
} from '../../src/renderer/src/terrain/files';
import { useTerrainView } from '../../src/renderer/src/terrain/view-store';
import { fakeEngine, type LocalWorker, localWorker } from '../components/terrain/fake-engine';
import { manualClock } from './clock';

const FOLDERS = [
  'dimension_type',
  'worldgen/biome',
  'worldgen/carver',
  'worldgen/noise_settings',
  'worldgen/world_preset',
];

const TARGET = {
  id: 'mc-26.3',
  mcVersion: '26.3',
  worldgen: {
    terrainPreview: { dataFolders: FOLDERS, approximate: [] },
    designer: {
      biomes: [{ id: 'minecraft:plains', kind: 'land', climate: 'temperate', dry: false }],
      structures: [],
      ores: {},
    },
  },
} as unknown as Target;

/** The design's kind: a World Type whose one biome of its own names Minecraft's cave carver. */
const KIND = {
  id: 'msm:world_design',
  folder: 'world_design',
  lower(element: Element): OutputFile[] {
    const [ns, path] = element.id.split(':') as [string, string];
    return [
      {
        path: `data/${ns}/worldgen/world_preset/${path}.json`,
        layer: 'datapack',
        contents: {
          dimensions: {
            'minecraft:overworld': {
              type: 'minecraft:overworld',
              generator: {
                type: 'minecraft:noise',
                settings: `${ns}:${path}`,
                biome_source: { type: 'minecraft:fixed', biome: `${ns}:${path}/gold` },
              },
            },
          },
        },
      },
      {
        path: `data/${ns}/worldgen/biome/${path}/gold.json`,
        layer: 'datapack',
        contents: { carvers: ['minecraft:cave'] },
      },
      {
        path: `data/${ns}/worldgen/noise_settings/${path}.json`,
        layer: 'datapack',
        contents: { design: element.data },
      },
    ];
  },
};

function design(data: Json): Element {
  return {
    id: 'demo:my_world',
    kind: 'msm:world_design',
    data,
    formatVersion: 1,
    meta: { createdAt: '' },
  } as Element;
}

function project(element: Element): Project {
  return {
    formatVersion: 1,
    name: 'Demo',
    namespaces: [{ namespace: 'demo', elements: [element] }],
    plugins: [],
    settings: {},
    targets: ['mc-26.3'],
  } as unknown as Project;
}

/** The project's files as the preview panel would hand them on. */
function filesLink() {
  const listeners = new Set<() => void>();
  let snapshot: { state: TerrainFilesState | null } = { state: null };
  const link: ProjectFilesLink = {
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot: () => snapshot,
  };
  return {
    link,
    set(project: WorldgenFileMap) {
      snapshot = {
        state: {
          target: TARGET,
          facts: { dataFolders: FOLDERS, approximate: [] },
          project,
          vanilla: null,
          vanillaKey: null,
          needsSetUp: true,
          standIns: [],
          filesHash: JSON.stringify(project),
          problems: [],
        },
      };
      for (const listener of listeners) listener();
    },
  };
}

async function settle(local: LocalWorker, rounds = 8): Promise<void> {
  for (let i = 0; i < rounds; i += 1) {
    await act(async () => {
      await local.flush();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
}

beforeEach(() => {
  forgetVanillaWorldgen();
  useTerrainView.getState().reset();
  useTerrainView
    .getState()
    .setView('unsaved:Demo', { seed: '42', x: 0, z: 0, zoom: 4, mode: 'side_cut' });
});

afterEach(() => {
  cleanup();
});

describe("the designer's Side cut and the project's carver files (B1048)", () => {
  it('says why nothing is carved, then carves once the project brings the carver file', async () => {
    const { engine } = fakeEngine();
    const local = localWorker(engine);
    const worlds: WorldgenFileMap[] = [];
    const post = local.worker.postMessage.bind(local.worker);
    local.worker.postMessage = (message: WorkerInbound) => {
      if (message.type === 'world') worlds.push(message.spec.project);
      post(message);
    };
    const client = new TerrainClient({ createWorker: () => local.worker });
    const files = filesLink();
    const element = design(presetById('islands')?.data as Json);
    const props = {
      project: project(element),
      element,
      kind: KIND,
      target: TARGET,
      onChange: vi.fn(),
      mapHooks: {
        client,
        clock: manualClock(),
        readVanilla: async () => null,
        projectFiles: files.link,
      },
    } as unknown as StudioProps;
    render(<WorldDesigner {...props} />);
    await settle(local);

    // No carver file anywhere: the line says nothing is carved and names the missing file.
    const note = await screen.findByTestId('terrain-carved-note');
    expect(note.textContent).toBe(CARVED_NONE_MISSING_NOTE);
    expect(note.dataset.nothingCarved).toBe('yes');
    expect(screen.getByTestId('terrain-carved-missing').textContent).toContain(
      'worldgen/carver/minecraft:cave is missing (named in demo:my_world/gold).',
    );
    expect(worlds.at(-1)?.['worldgen/carver']).toBeUndefined();

    // The project brings the carver (and another it never names): the map draws again with it.
    const cave = { type: 'minecraft:cave', probability: 1 };
    files.set({
      'worldgen/carver': { 'minecraft:cave': cave, 'demo:unused': cave },
      'worldgen/biome': { 'demo:my_world/gold': { carvers: [] } },
    });
    await settle(local);
    expect(worlds.at(-1)?.['worldgen/carver']).toEqual({ 'minecraft:cave': cave });
    // The design's own biome is the design's, not the project's last saved copy.
    expect(worlds.at(-1)?.['worldgen/biome']).toEqual({
      'demo:my_world/gold': { carvers: ['minecraft:cave'] },
    });
    const after = screen.getByTestId('terrain-carved-note');
    expect(after.textContent).toBe(CARVED_ABOUT_RIGHT_NOTE);
    expect(after.dataset.nothingCarved).toBe('no');
    expect(screen.queryByTestId('terrain-carved-missing')).toBeNull();
  });
});
