// @vitest-environment happy-dom
import type { Element, Json, OutputFile, Project, Target } from '@msm/plugin-api';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StudioProps } from '../../src/renderer/src/studios/types';
import { presetById } from '../../src/renderer/src/studios/world-designer/presets';
import { studios } from '../../src/renderer/src/studios/world-designer/studios';
import WorldDesigner from '../../src/renderer/src/studios/world-designer/WorldDesigner';
import {
  type MapRegion,
  TerrainClient,
  type WorkerInbound,
} from '../../src/renderer/src/terrain/client';
import { forgetVanillaWorldgen } from '../../src/renderer/src/terrain/files';
import { useTerrainView } from '../../src/renderer/src/terrain/view-store';
import { fakeEngine, type LocalWorker, localWorker } from '../components/terrain/fake-engine';
import { manualClock } from './clock';

const FOLDERS = [
  'dimension_type',
  'worldgen/biome',
  'worldgen/noise_settings',
  'worldgen/world_preset',
];

function target(designer = true): Target {
  return {
    id: 'mc-26.3',
    mcVersion: '26.3',
    worldgen: {
      terrainPreview: { dataFolders: FOLDERS, approximate: [] },
      ...(designer
        ? {
            designer: {
              biomes: [
                { id: 'minecraft:plains', kind: 'land', climate: 'temperate', dry: false },
                { id: 'minecraft:forest', kind: 'land', climate: 'temperate', dry: false },
                { id: 'minecraft:ocean', kind: 'ocean', climate: 'temperate', dry: false },
              ],
              structures: [],
              ores: {},
            },
          }
        : {}),
    },
  } as unknown as Target;
}

/** The design's kind: a World Type over noise settings that hold the design (so each change is a new world). */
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

interface Posted {
  readonly type: string;
  readonly step: number;
  readonly at: number;
}

function setUp(data: Json, options: { designer?: boolean } = {}) {
  const clock = manualClock();
  const { engine } = fakeEngine();
  const local = localWorker(engine);
  const posted: Posted[] = [];
  const post = local.worker.postMessage.bind(local.worker);
  local.worker.postMessage = (message: WorkerInbound) => {
    if (message.type === 'biomes' || message.type === 'heights') {
      posted.push({ type: message.type, step: (message.region as MapRegion).step, at: clock.time });
    }
    post(message);
  };
  const client = new TerrainClient({ createWorker: () => local.worker });
  const onChange = vi.fn();
  const element = design(data);
  const props = {
    project: project(element),
    element,
    kind: KIND,
    target: target(options.designer ?? true),
    onChange,
    mapHooks: { client, clock, readVanilla: async () => null },
  } as unknown as StudioProps;
  const view = render(<WorldDesigner {...props} />);
  return { clock, local, posted, onChange, view, client };
}

async function settle(local: LocalWorker, rounds = 6): Promise<void> {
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
    .setView('unsaved:Demo', { seed: '42', x: 0, z: 0, zoom: 4, mode: 'biomes' });
});

afterEach(() => {
  cleanup();
});

describe('World designer screen (B926)', () => {
  it('is the Studio of msm:world_design, loaded lazily, with its undo key', () => {
    expect(studios).toHaveLength(1);
    expect(studios[0]).toMatchObject({
      kindId: 'msm:world_design',
      coalesceKeys: ['world-designer'],
    });
  });

  it('draws the design on open: coarse, then the full pass', async () => {
    const { local, posted } = setUp(presetById('islands')?.data as Json);
    await settle(local);
    expect(posted.map((entry) => `${entry.type}:${entry.step}`)).toEqual([
      'biomes:16',
      'heights:16',
      'biomes:4',
      'heights:8',
      'heights:8',
      'heights:8',
      'heights:8',
    ]);
    expect(screen.getByTestId('designer-map-state').dataset.drawing).toBe('no');
  });

  it('a drag of How much land sends coarse rounds at most every 100 ms at Height step 32, then step 16 and the full pass on release', async () => {
    const { local, posted, clock, onChange } = setUp(presetById('islands')?.data as Json);
    await settle(local);
    posted.length = 0;
    const slider = screen.getByTestId('designer-how_much_land');
    fireEvent.pointerDown(slider);
    for (let i = 1; i <= 12; i += 1) {
      fireEvent.change(slider, { target: { value: String(-0.05 + i * 0.02) } });
      await settle(local, 2);
      act(() => clock.advance(25));
      await settle(local, 2);
    }
    expect(onChange).not.toHaveBeenCalled();
    const drag = posted.filter((entry) => entry.type === 'heights');
    expect(drag.length).toBeGreaterThanOrEqual(3);
    expect(drag.every((entry) => entry.step === 32)).toBe(true);
    for (let i = 1; i < drag.length; i += 1) {
      expect((drag[i] as Posted).at - (drag[i - 1] as Posted).at).toBeGreaterThanOrEqual(100);
    }
    expect(
      posted.filter((entry) => entry.type === 'biomes').every((entry) => entry.step === 16),
    ).toBe(true);
    posted.length = 0;
    fireEvent.pointerUp(slider);
    await settle(local);
    const heights = posted.filter((entry) => entry.type === 'heights').map((entry) => entry.step);
    expect(heights[0]).toBe(16);
    expect(heights.slice(1)).toEqual([8, 8, 8, 8]);
    // The coarse biomes of these values were drawn while dragging (the client's cache answers).
    expect(posted.filter((entry) => entry.type === 'biomes').map((entry) => entry.step)).toEqual([
      4,
    ]);
    // One save on release: the changed field, as one undo step.
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0]?.[0]).toBe('/land_and_sea');
    expect(onChange.mock.calls[0]?.[2]).toEqual({ coalesce: 'world-designer' });
    const saved = onChange.mock.calls[0]?.[1] as { continents: { how_much_land: number } };
    expect(saved.continents.how_much_land).toBeCloseTo(0.19, 5);
  });

  it("on Minecraft's land a drag asks for the biomes only", async () => {
    const { local, posted, clock } = setUp(presetById('like_minecraft')?.data as Json);
    await settle(local);
    expect(screen.getByTestId('designer-hidden').textContent).toContain('How much land');
    expect(screen.queryByTestId('designer-how_much_land')).toBeNull();
    posted.length = 0;
    const slider = screen.getByTestId('designer-warmer');
    fireEvent.pointerDown(slider);
    for (let i = 1; i <= 5; i += 1) {
      fireEvent.change(slider, { target: { value: String(i * 0.05) } });
      await settle(local, 2);
      act(() => clock.advance(50));
      await settle(local, 2);
    }
    expect(posted.length).toBeGreaterThan(0);
    expect(posted.every((entry) => entry.type === 'biomes')).toBe(true);
    posted.length = 0;
    fireEvent.pointerUp(slider);
    await settle(local);
    expect(posted.some((entry) => entry.type === 'heights')).toBe(true);
  });

  it('Caves only shows only its own controls', async () => {
    const { local } = setUp(presetById('caves_only')?.data as Json);
    await settle(local);
    const shown = [...document.querySelectorAll('[data-testid^="designer-control-"]')].map((node) =>
      (node as HTMLElement).dataset.testid?.replace('designer-control-', ''),
    );
    expect(shown.sort()).toEqual(
      [
        'biome_one',
        'caves_glow',
        'caves_lakes',
        'caves_roof',
        'legacy_random_source',
        'preview_seed',
        'rock',
      ].sort(),
    );
  });

  it('a preset saves at once and Find a control filters by search words', async () => {
    const { local, onChange } = setUp(presetById('blank')?.data as Json);
    await settle(local);
    fireEvent.click(screen.getByTestId('designer-preset-mountains'));
    expect(onChange).toHaveBeenCalled();
    for (const call of onChange.mock.calls) expect(call[2]).toEqual({ coalesce: 'world-designer' });
    fireEvent.change(screen.getByTestId('designer-find'), { target: { value: 'ocean' } });
    expect(screen.getByTestId('designer-found').textContent).toContain('sea');
  });

  it("a preview seed draws the values' own seed at once", async () => {
    const { local, onChange } = setUp(presetById('islands')?.data as Json);
    await settle(local);
    const state = screen.getByTestId('designer-map-state');
    const before = state.dataset.world;
    const box = screen.getByTestId('designer-preview_seed');
    fireEvent.change(box, { target: { value: '123' } });
    fireEvent.keyDown(box, { key: 'Enter' });
    await settle(local);
    expect(onChange.mock.calls.map((call) => call[0])).toEqual(['/more']);
    expect(state.dataset.world).not.toBe(before);
    const worlds = local.sent.filter((message) => message.type === 'world');
    expect((worlds.at(-1) as { spec: { seed: string } }).spec.seed).toBe('123');
  });

  it('asks no Name of its own and keeps Where it goes under More options (ADR 0143 D16, D21)', async () => {
    window.msmMoreOptionsOpen = false;
    try {
      const { local } = setUp(presetById('islands')?.data as Json);
      await settle(local);
      expect(screen.queryByTestId('designer-name')).toBeNull();
      expect(screen.getAllByTestId('designer-map')).toHaveLength(1);
      expect(screen.queryByTestId('designer-where-how_much_land')).toBeNull();
      expect(screen.queryByText(/density_function\//)).toBeNull();
      fireEvent.click(screen.getByTestId('more-options-world-designer-land_and_sea'));
      expect(screen.getByTestId('designer-where-how_much_land').textContent).toContain(
        'density_function/my_world/',
      );
      expect(screen.getByTestId('designer-controls').parentElement?.className).toContain(
        '@5xl:grid-cols-[minmax(360px,440px)_minmax(0,1fr)]',
      );
    } finally {
      window.msmMoreOptionsOpen = true;
    }
  });

  it('says so on a version without the World designer', () => {
    setUp(presetById('blank')?.data as Json, { designer: false });
    expect(screen.getByTestId('designer-no-facts').textContent).toContain('no World designer');
  });
});
