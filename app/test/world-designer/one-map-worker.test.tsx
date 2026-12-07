// @vitest-environment happy-dom
/**
 * One map worker while a design is open (B1039, ADR 0139 D24's F8): the preview panel's map of a
 * design asks on the World designer's worker while the designer shows it, the panel's own worker
 * is parked meanwhile, and starts again once the designer closes.
 */
import type { Element, Json, OutputFile, Project, Target } from '@msm/plugin-api';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StudioProps } from '../../src/renderer/src/studios/types';
import { presetById } from '../../src/renderer/src/studios/world-designer/presets';
import WorldDesigner from '../../src/renderer/src/studios/world-designer/WorldDesigner';
import {
  mapClientFor,
  TerrainClient,
  type WorkerInbound,
  type WorkerLike,
} from '../../src/renderer/src/terrain/client';
import {
  forgetVanillaWorldgen,
  type WorldgenKindLike,
  type WorldgenSession,
} from '../../src/renderer/src/terrain/files';
import { useTerrainView } from '../../src/renderer/src/terrain/view-store';
import WorldMap, { createTerrainSession } from '../../src/renderer/src/terrain/WorldMap';
import { fakeEngine, type LocalWorker, localWorker } from '../components/terrain/fake-engine';
import { manualClock } from './clock';

const FOLDERS = [
  'dimension_type',
  'worldgen/biome',
  'worldgen/noise_settings',
  'worldgen/world_preset',
];

const TARGET = {
  id: 'mc-26.3',
  mcVersion: '26.3',
  worldgen: {
    terrainPreview: { dataFolders: FOLDERS, approximate: [] },
    designer: {
      biomes: [
        { id: 'minecraft:plains', kind: 'land', climate: 'temperate', dry: false },
        { id: 'minecraft:ocean', kind: 'ocean', climate: 'temperate', dry: false },
      ],
      structures: [],
      ores: {},
    },
  },
} as unknown as Target;

/** The design's kind: a World Type over noise settings that hold the design. */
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
                biome_source: { type: 'minecraft:fixed', biome: 'minecraft:plains' },
              },
            },
          },
        },
      },
      {
        path: `data/${ns}/worldgen/noise_settings/${path}.json`,
        layer: 'datapack',
        contents: { design: element.data },
      },
    ];
  },
};

const DESIGN = {
  id: 'demo:my_world',
  kind: 'msm:world_design',
  data: presetById('islands')?.data as Json,
  formatVersion: 1,
  meta: { createdAt: '' },
} as Element;

const PROJECT = {
  formatVersion: 1,
  name: 'Demo',
  namespaces: [{ namespace: 'demo', elements: [DESIGN] }],
  plugins: [],
  settings: {},
  targets: ['mc-26.3'],
} as unknown as Project;

/** Every terrain worker made, each a worker over the fake engine. */
function workerFactory() {
  const made: LocalWorker[] = [];
  const create = (): WorkerLike => {
    const local = localWorker(fakeEngine().engine);
    made.push(local);
    return local.worker;
  };
  return {
    made,
    create,
    running: () => made.filter((local) => !local.terminated),
  };
}

async function settle(workers: () => readonly LocalWorker[], rounds = 8): Promise<void> {
  for (let i = 0; i < rounds; i += 1) {
    await act(async () => {
      for (const local of workers()) await local.flush();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
}

function panelSession() {
  const session = {
    snapshot: { project: PROJECT as Project | null },
    subscribe: () => () => undefined,
    registry: {
      get: (id: string) => (id === 'msm:world_design' ? (KIND as WorldgenKindLike) : undefined),
    },
    target: TARGET,
  } satisfies WorldgenSession;
  return session;
}

type Sample = Extract<WorkerInbound, { pass: 'coarse' | 'fine' }>;
type WorldMessage = Extract<WorkerInbound, { type: 'world' }>;

const samples = (local: LocalWorker): Sample[] =>
  local.sent.filter((m): m is Sample => m.type === 'biomes' || m.type === 'heights');
const worldsSent = (local: LocalWorker): WorldMessage[] =>
  local.sent.filter((m): m is WorldMessage => m.type === 'world');

beforeEach(() => {
  forgetVanillaWorldgen();
  useTerrainView.getState().reset();
  useTerrainView
    .getState()
    .setView('unsaved:Demo', { seed: '42', x: 0, z: 0, zoom: 4, mode: 'biomes' });
});

afterEach(() => {
  cleanup();
});

describe('One map worker while a design is open (B1039)', () => {
  it('one terrain worker with the design open in the designer and the panel; the panel’s own again after it closes', async () => {
    const workers = workerFactory();
    const panelClient = new TerrainClient({ createWorker: workers.create });
    const terrain = createTerrainSession(panelSession(), {
      client: panelClient,
      readVanilla: async () => null,
      debounceMs: 0,
    });
    const panel = (
      <WorldMap
        session={undefined as unknown as WorldgenSession}
        terrain={terrain}
        root={null}
        project={PROJECT}
        element={DESIGN}
        vanillaReady={false}
        onSetup={() => undefined}
        worlds={null}
      />
    );
    const shown = render(<div data-testid="panel">{panel}</div>);

    // The panel alone: its own worker draws the design.
    await settle(workers.running);
    expect(workers.made).toHaveLength(1);
    const panelWorker = workers.made[0] as LocalWorker;
    expect(samples(panelWorker).length).toBeGreaterThan(0);

    // The designer opens beside it: its worker draws both maps, the panel's own is parked.
    const designerClient = new TerrainClient({ createWorker: workers.create });
    const props = {
      project: PROJECT,
      element: DESIGN,
      kind: KIND,
      target: TARGET,
      onChange: vi.fn(),
      mapHooks: { client: designerClient, clock: manualClock(), readVanilla: async () => null },
    } as unknown as StudioProps;
    shown.rerender(
      <div>
        <div data-testid="panel">{panel}</div>
        <WorldDesigner {...props} />
      </div>,
    );
    await settle(workers.running);
    expect(mapClientFor(DESIGN.id)).not.toBeNull();
    expect(workers.made).toHaveLength(2);
    expect(workers.running()).toHaveLength(1);
    expect(panelWorker.terminated).toBe(true);
    const designerWorker = workers.made[1] as LocalWorker;
    // Two worlds on the one worker, one a client: the designer's and the panel's (B1039).
    const owners = new Set(worldsSent(designerWorker).map((m) => m.owner));
    expect(owners.size).toBe(2);
    const panelWorld = worldsSent(designerWorker).find(
      (m) => m.owner !== worldsSent(designerWorker)[0]?.owner,
    );
    expect(panelWorld).toBeDefined();
    // The panel's map was asked of the designer's worker, in the panel's own world.
    expect(samples(designerWorker).some((m) => m.filesHash === panelWorld?.filesHash)).toBe(true);
    expect(designerClient.link.clients).toBe(2);
    expect(screen.getByTestId('designer-map-state').dataset.drawing).toBe('no');
    expect(screen.queryByTestId('terrain-error')).toBeNull();
    const panelAsked = samples(panelWorker).length;

    // The designer closes: its worker stops; the panel draws from its own client (its cache) and
    // its own worker starts again on its next request (here a pan).
    shown.rerender(<div data-testid="panel">{panel}</div>);
    await settle(workers.running);
    expect(mapClientFor(DESIGN.id)).toBeNull();
    // The loan's client is gone; the designer disposes its own client (here the test's).
    expect(designerClient.link.clients).toBe(1);
    designerClient.dispose();
    await settle(workers.running, 1);
    expect(designerWorker.terminated).toBe(true);
    expect(workers.running().length).toBeLessThanOrEqual(1);
    act(() => useTerrainView.getState().setView('unsaved:Demo', { x: 1024 }));
    await settle(workers.running);
    expect(workers.running()).toHaveLength(1);
    expect(workers.made).toHaveLength(3);
    const again = workers.made[2] as LocalWorker;
    // The parked client sends its world again first, then the map's requests.
    expect(again.sent[0]?.type).toBe('world');
    expect(samples(again).length).toBeGreaterThan(0);
    expect(samples(panelWorker)).toHaveLength(panelAsked);
    shown.unmount();
    panelClient.dispose();
    await settle(workers.running, 1);
    expect(workers.running()).toHaveLength(0);
  });
});
