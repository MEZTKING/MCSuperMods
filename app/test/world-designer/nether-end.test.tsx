// @vitest-environment happy-dom
/**
 * The World designer's Nether and End (ADR 0139 D16 to D18; B1035): the model's switches and
 * ranges, the map's requests per dimension, the screen's three dimensions with their groups,
 * Where it goes on each new control, the End's sentences, the preview panel's three choices and
 * Try it's design Nether and End.
 */

import type { Element, Json, OutputFile, Project, Target } from '@msm/plugin-api';
import {
  WORLD_DESIGN_MSM_NETHER,
  WORLD_DESIGN_OWN_END,
  WORLD_DESIGN_RANGES,
} from '@msm/plugin-worldgen';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StudioProps } from '../../src/renderer/src/studios/types';
import { whereItGoes } from '../../src/renderer/src/studios/world-designer/controls';
import {
  compareDimensionOf,
  dimensionNotes,
} from '../../src/renderer/src/studios/world-designer/DesignerMap';
import {
  planLandOf,
  prepareDesign,
} from '../../src/renderer/src/studios/world-designer/design-files';
import {
  CONTROLS,
  controlById,
  dimensionOf,
  GROUPS,
  groupsOf,
  type SliderControl,
  showsOn,
  snap,
  withLand,
  writeControl,
} from '../../src/renderer/src/studios/world-designer/design-model';
import {
  DesignerMapDriver,
  type PreparedWorld,
} from '../../src/renderer/src/studios/world-designer/map-requests';
import {
  applyPreset,
  presetById,
  presetOf,
} from '../../src/renderer/src/studios/world-designer/presets';
import WorldDesigner, {
  controlsMatching,
} from '../../src/renderer/src/studios/world-designer/WorldDesigner';
import {
  CONTROL_WORDS,
  DIMENSION_NOTES,
  END_MIDDLE_LINE,
  NO_DIMENSION_LINE,
} from '../../src/renderer/src/studios/world-designer/words';
import {
  TerrainClient,
  type WorkerInbound,
  type WorldSummary,
} from '../../src/renderer/src/terrain/client';
import { forgetVanillaWorldgen } from '../../src/renderer/src/terrain/files';
import { designHostKey, hostsFor, ownDesignDimensions } from '../../src/renderer/src/terrain/hosts';
import { useTerrainView } from '../../src/renderer/src/terrain/view-store';
import { groundSources } from '../../src/renderer/src/tryit/GroundPicker';
import { fakeEngine, type LocalWorker, localWorker } from '../components/terrain/fake-engine';
import { manualClock } from './clock';

const NETHER_BIOMES = [
  { id: 'minecraft:basalt_deltas', name: 'Basalt deltas' },
  { id: 'minecraft:crimson_forest', name: 'Crimson forest' },
  { id: 'minecraft:nether_wastes', name: 'Nether wastes' },
  { id: 'minecraft:soul_sand_valley', name: 'Soul sand valley' },
  { id: 'minecraft:warped_forest', name: 'Warped forest' },
];
const OUTER_BIOMES = [
  { id: 'minecraft:end_barrens', name: 'End barrens' },
  { id: 'minecraft:end_highlands', name: 'End highlands' },
  { id: 'minecraft:end_midlands', name: 'End midlands' },
  { id: 'minecraft:small_end_islands', name: 'Small end islands' },
];

function target(options: { nether?: boolean; end?: boolean; approximate?: string[] } = {}): Target {
  return {
    id: 'mc-26.3',
    mcVersion: '26.3',
    worldgen: {
      terrainPreview: {
        dataFolders: ['dimension_type', 'worldgen/noise_settings', 'worldgen/world_preset'],
        approximate: options.approximate ?? ['end'],
      },
      designer: {
        biomes: [{ id: 'minecraft:plains', kind: 'land', climate: 'temperate', dry: false }],
        structures: [],
        ores: {},
        ...(options.nether === false ? {} : { nether: { biomes: NETHER_BIOMES } }),
        ...(options.end === false ? {} : { end: { outerBiomes: OUTER_BIOMES } }),
      },
    },
  } as unknown as Target;
}

/** A World Type with all three stems, each over noise settings holding its part of the design. */
const KIND = {
  id: 'msm:world_design',
  folder: 'world_design',
  lower(element: Element): OutputFile[] {
    const [ns, path] = element.id.split(':') as [string, string];
    const data = (element.data ?? {}) as Record<string, Json>;
    const stem = (settings: string) => ({
      type: 'minecraft:overworld',
      generator: {
        type: 'minecraft:noise',
        settings,
        biome_source: { type: 'minecraft:fixed', biome: 'minecraft:plains' },
      },
    });
    const settings = (name: string, contents: Json): OutputFile => ({
      path: `data/${ns}/worldgen/noise_settings/${name}.json`,
      layer: 'datapack',
      contents: { design: contents },
    });
    return [
      {
        path: `data/${ns}/worldgen/world_preset/${path}.json`,
        layer: 'datapack',
        contents: {
          dimensions: {
            'minecraft:overworld': stem(`${ns}:${path}`),
            'minecraft:the_nether': stem(`${ns}:${path}/nether/terrain`),
            'minecraft:the_end': stem(`${ns}:${path}/end/terrain`),
          },
        },
      },
      settings(path, { land: data.land ?? null }),
      settings(`${path}/nether/terrain`, data.nether ?? null),
      settings(`${path}/end/terrain`, data.end ?? null),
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

function project(...elements: Element[]): Project {
  return {
    formatVersion: 1,
    name: 'Demo',
    namespaces: [{ namespace: 'demo', elements }],
    plugins: [],
    settings: {},
    targets: ['mc-26.3'],
  } as unknown as Project;
}

const blank = (): Json => structuredClone(presetById('blank')?.data) as Json;
const withNether = (data: Json, nether: Json): Json => ({ ...(data as object), nether }) as Json;

function setUp(data: Json, options: Parameters<typeof target>[0] = {}) {
  const clock = manualClock();
  const { engine } = fakeEngine();
  const local = localWorker(engine);
  const posted: { type: string; step: number }[] = [];
  const post = local.worker.postMessage.bind(local.worker);
  local.worker.postMessage = (message: WorkerInbound) => {
    if (message.type === 'biomes' || message.type === 'heights') {
      posted.push({ type: message.type, step: (message.region as { step: number }).step });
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
    target: target(options),
    onChange,
    mapHooks: { client, clock, readVanilla: async () => null },
  } as unknown as StudioProps;
  render(<WorldDesigner {...props} />);
  return { clock, local, posted, onChange };
}

async function settle(local: LocalWorker, rounds = 6): Promise<void> {
  for (let i = 0; i < rounds; i += 1) {
    await act(async () => {
      await local.flush();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
}

/** The stem the last world made was asked for. */
function lastStem(local: LocalWorker): string | undefined {
  const worlds = local.sent.filter((message) => message.type === 'world');
  return (worlds.at(-1) as { spec: { source: { dimension: string } } } | undefined)?.spec.source
    .dimension;
}

beforeEach(() => {
  forgetVanillaWorldgen();
  useTerrainView.getState().reset();
  useTerrainView
    .getState()
    .setView('unsaved:Demo', { seed: '42', x: 0, z: 0, zoom: 4, mode: 'biomes' });
});

afterEach(() => cleanup());

describe('The Nether and the End in the model (B1035)', () => {
  it('has a group for each, of its own dimension, with the overworld keeping its eight', () => {
    expect(groupsOf('nether').map((group) => group.id)).toEqual(['nether']);
    expect(groupsOf('end').map((group) => group.id)).toEqual(['end']);
    expect(groupsOf('overworld')).toHaveLength(GROUPS.length - 2);
    for (const control of CONTROLS) {
      expect(dimensionOf(control), control.id).toBe(
        control.id.startsWith('nether_')
          ? 'nether'
          : control.id.startsWith('end_')
            ? 'end'
            : 'overworld',
      );
    }
  });

  it("starts MCSuperMods Nether and An End of my own from the format's starting values", () => {
    const kind = controlById('nether_kind');
    const msm = writeControl(blank(), kind, 'msm') as { nether: Json };
    expect(msm.nether).toEqual(WORLD_DESIGN_MSM_NETHER);
    expect(msm.nether).not.toBe(WORLD_DESIGN_MSM_NETHER);
    const end = writeControl(blank(), controlById('end_kind'), 'own') as { end: Json };
    expect(end.end).toEqual(WORLD_DESIGN_OWN_END);
    // Minecraft's: the field left out, so the design lowers to its bytes before part 2.
    expect(writeControl(msm as Json, kind, undefined)).toEqual(blank());
    expect(writeControl(end as Json, controlById('end_kind'), undefined)).toEqual(blank());
  });

  it("a switch of the Nether's kind drops the other kind's fields and keeps the biomes", () => {
    const kind = controlById('nether_kind');
    const msm = writeControl(blank(), kind, 'msm');
    const mixed = writeControl(msm, controlById('nether_biomes'), {
      layout: 'mix',
      list: [
        { biome: 'minecraft:crimson_forest', share: 60 },
        { biome: 'minecraft:warped_forest', share: 40 },
      ],
    });
    const own = writeControl(mixed, kind, 'minecraft_biomes') as { nether: Json };
    expect(own.nether).toEqual({
      kind: 'minecraft_biomes',
      biomes: {
        layout: 'mix',
        list: [
          { biome: 'minecraft:crimson_forest', share: 60 },
          { biome: 'minecraft:warped_forest', share: 40 },
        ],
      },
    });
    const fresh = writeControl(blank(), kind, 'minecraft_biomes') as { nether: { biomes: Json } };
    expect(fresh.nether.biomes).toEqual(WORLD_DESIGN_MSM_NETHER.biomes);
  });

  it("shows the Nether's and the End's controls by what each is", () => {
    const data = blank();
    const shownIds = (value: Json, group: string) =>
      CONTROLS.filter((control) => control.group === group && showsOn(control, 'msm', value)).map(
        (control) => control.id,
      );
    expect(shownIds(data, 'nether')).toEqual(['nether_kind']);
    expect(shownIds(withNether(data, { kind: 'minecraft_biomes' }), 'nether')).toEqual([
      'nether_kind',
      'nether_biomes',
    ]);
    expect(
      shownIds(withNether(data, WORLD_DESIGN_MSM_NETHER as unknown as Json), 'nether'),
    ).toEqual([
      'nether_kind',
      'nether_open',
      'nether_lava_sea',
      'nether_roof',
      'nether_rock',
      'nether_biome_size',
      'nether_biomes',
    ]);
    expect(shownIds(data, 'end')).toEqual(['end_kind']);
    expect(shownIds({ ...(data as object), end: { kind: 'own' } } as Json, 'end')).toEqual([
      'end_kind',
      'end_outer_islands',
      'end_outer_biomes',
    ]);
    // On every kind of land alike.
    for (const land of ['minecraft', 'caves', 'empty'] as const) {
      expect(showsOn(controlById('nether_kind'), land, data)).toBe(true);
    }
  });

  it('keeps the Nether and the End through a change of land and a preset', () => {
    const data = withNether(blank(), WORLD_DESIGN_MSM_NETHER as unknown as Json);
    const withEnd = { ...(data as object), end: { kind: 'own', outer_islands: 0.05 } } as Json;
    const caves = withLand(withEnd, 'caves', presetById('caves_only')?.data as Json) as {
      nether: Json;
      end: Json;
    };
    expect(caves.nether).toEqual(WORLD_DESIGN_MSM_NETHER);
    expect(caves.end).toEqual({ kind: 'own', outer_islands: 0.05 });
    const islands = presetById('islands');
    const applied = applyPreset(withEnd, islands as NonNullable<typeof islands>) as {
      nether: Json;
      end: Json;
    };
    expect(applied.nether).toEqual(WORLD_DESIGN_MSM_NETHER);
    expect(applied.end).toEqual({ kind: 'own', outer_islands: 0.05 });
    // The preset strip still names the overworld's preset.
    expect(presetOf(applied as Json)?.id).toBe('islands');
  });

  it('reads its ranges from the format, How jagged at 0.1 above 3 (ADR 0139 D24)', () => {
    const range = (id: string) => {
      const control = controlById(id) as SliderControl;
      return { min: control.min, max: control.max };
    };
    expect(range('mountain_top')).toEqual(WORLD_DESIGN_RANGES.mountainTop);
    expect(range('jagged')).toEqual(WORLD_DESIGN_RANGES.jagged);
    expect(range('nether_open')).toEqual(WORLD_DESIGN_RANGES.netherOpen);
    expect(range('nether_lava_sea')).toEqual(WORLD_DESIGN_RANGES.netherLavaSea);
    expect(range('nether_roof')).toEqual(WORLD_DESIGN_RANGES.netherRoof);
    expect(range('end_outer_islands')).toEqual(WORLD_DESIGN_RANGES.endOuterIslands);
    const jagged = controlById('jagged') as SliderControl;
    expect(snap(jagged, 1.27, 'msm')).toBe(1.25);
    expect(snap(jagged, 3.07, 'msm')).toBe(3.1);
    expect(snap(jagged, 15.96, 'msm')).toBe(16);
    expect(snap(controlById('mountain_top') as SliderControl, 61, 'msm')).toBe(60);
    expect(snap(controlById('nether_roof') as SliderControl, 250, 'msm')).toBe(256);
  });

  it('every new control has search words and a Where it goes naming the design', () => {
    for (const control of CONTROLS.filter((entry) => dimensionOf(entry) !== 'overworld')) {
      expect(CONTROL_WORDS[control.id]?.length ?? 0, control.id).toBeGreaterThan(0);
      const where = whereItGoes(control, 'demo:my_world');
      expect(where, control.id).toMatch(/my_world/);
      expect(where, control.id).not.toContain('<id>');
    }
    // Find a control finds a Nether control only while the Nether shows it.
    expect(controlsMatching('lava sea', 'msm', blank()).map((c) => c.id)).toEqual([]);
    expect(
      controlsMatching(
        'lava sea',
        'msm',
        withNether(blank(), WORLD_DESIGN_MSM_NETHER as unknown as Json),
      ).map((c) => c.id),
    ).toEqual(['nether_lava_sea']);
  });
});

describe("the map's requests per dimension (B1035)", () => {
  const SUMMARY = {
    generator: 'noise',
    minY: 0,
    height: 128,
    seaLevel: 32,
    biomesKnown: true,
    seed: '1',
    unsupported: [],
  } as unknown as WorldSummary;

  it('asks for the dimension shown, and draws the last values again on another one', async () => {
    const clock = manualClock();
    const asked: string[] = [];
    const client = {
      worldHash: 'w' as string | null,
      async setWorld() {
        return SUMMARY;
      },
      async sample(_lane: string, query: { type: string; region: { step: number } }) {
        asked.push(`${query.type}:${query.region.step}`);
        return {
          pass: 'fine',
          data:
            query.type === 'biomes'
              ? { palette: ['minecraft:plains'], cells: new Uint16Array(4096) }
              : new Int16Array(4096),
        };
      },
      cancel() {},
    } as unknown as TerrainClient;
    const prepared: string[] = [];
    const driver = new DesignerMapDriver(
      {
        client,
        clock,
        async prepare(data, dimension): Promise<PreparedWorld> {
          prepared.push(dimension);
          return {
            spec: {} as never,
            filesHash: `${dimension}:${JSON.stringify(data)}`,
            vanillaKey: null,
            land: planLandOf(data, dimension),
          };
        },
        onWorld() {},
        onLayer() {},
        onDrawing() {},
        onError() {},
      },
      { x: 0, z: 0, zoom: 4, mode: 'biomes' },
    );
    const settled = async () => {
      for (let i = 0; i < 30; i += 1) await Promise.resolve();
    };
    const data = withNether(blank(), WORLD_DESIGN_MSM_NETHER as unknown as Json);
    driver.push(data, 'release');
    await settled();
    expect(prepared).toEqual(['overworld']);
    driver.setView({ x: 0, z: 0, zoom: 4, mode: 'biomes', dimension: 'nether' });
    await settled();
    expect(prepared).toEqual(['overworld', 'nether']);
    // The same view again draws nothing new.
    driver.setView({ x: 0, z: 0, zoom: 4, mode: 'biomes', dimension: 'nether' });
    await settled();
    expect(prepared).toHaveLength(2);
    // MCSuperMods Nether drags as MCSuperMods land (the Height at step 32 too).
    asked.length = 0;
    clock.advance(200);
    driver.push(data, 'drag');
    await settled();
    expect(asked).toEqual(['biomes:16', 'heights:32']);
    driver.dispose();
  });

  it("drags Minecraft's own Nether and the End as Minecraft's land", () => {
    const data = blank();
    expect(planLandOf(data, 'overworld')).toBe('msm');
    expect(planLandOf(data, 'nether')).toBe('minecraft');
    expect(planLandOf(withNether(data, { kind: 'minecraft_biomes' }), 'nether')).toBe('minecraft');
    expect(planLandOf(withNether(data, { kind: 'msm' }), 'nether')).toBe('msm');
    expect(planLandOf(data, 'end')).toBe('minecraft');
  });

  it("prepares the World Type's stem of the dimension asked", async () => {
    const element = design(withNether(blank(), WORLD_DESIGN_MSM_NETHER as unknown as Json));
    for (const [dimension, stem] of [
      ['overworld', 'minecraft:overworld'],
      ['nether', 'minecraft:the_nether'],
      ['end', 'minecraft:the_end'],
    ] as const) {
      const made = await prepareDesign({
        element,
        data: element.data,
        kind: KIND,
        target: target(),
        vanilla: { files: null, key: null, needsSetUp: true },
        seed: '1',
        dimension,
      });
      expect(made.spec.source).toEqual({ preset: 'demo:my_world', dimension: stem });
    }
  });

  it('compares a Nether with vanilla’s Nether and says what each dimension leaves to Minecraft', () => {
    expect(
      compareDimensionOf('nether', { generator: { settings: 'demo:my_world/nether/terrain' } }),
    ).toEqual({ generator: { type: 'minecraft:noise', settings: 'minecraft:nether' } });
    const own = { generator: { settings: 'demo:x' } };
    expect(compareDimensionOf('end', own)).toBe(own);
    expect(dimensionNotes('nether', blank(), [])).toEqual([DIMENSION_NOTES.minecraft.nether]);
    expect(dimensionNotes('nether', withNether(blank(), { kind: 'msm' }), [])).toEqual([]);
    expect(dimensionNotes('end', blank(), ['end'])).toEqual([DIMENSION_NOTES.minecraft.end]);
    const ownEnd = { ...(blank() as object), end: { kind: 'own' } } as Json;
    expect(dimensionNotes('end', ownEnd, ['end'])).toEqual([]);
    // L17: on a version whose biome layout is about right, the outer biomes are said to be too.
    expect(dimensionNotes('end', ownEnd, ['biome_layout', 'end'])).toEqual([
      DIMENSION_NOTES.endOuterAboutRight,
    ]);
  });
});

describe('The Nether and The End on the screen (B1035)', () => {
  it('opens each dimension’s group and draws that stem of the World Type', async () => {
    const { local } = setUp(blank());
    await settle(local);
    expect(lastStem(local)).toBe('minecraft:overworld');
    expect(screen.getByTestId('designer-group-land_and_sea')).toBeTruthy();
    expect(screen.queryByTestId('designer-group-nether')).toBeNull();

    fireEvent.click(screen.getByTestId('designer-dimension-nether'));
    await settle(local);
    expect(lastStem(local)).toBe('minecraft:the_nether');
    expect(screen.getByTestId('designer-dimension-nether').getAttribute('aria-selected')).toBe(
      'true',
    );
    expect(screen.getByTestId('designer-group-nether')).toBeTruthy();
    expect(screen.queryByTestId('designer-group-land_and_sea')).toBeNull();
    expect(screen.getByTestId('designer-map-state').dataset.dimension).toBe('nether');
    // Minecraft's Nether: its line, and Walk in it is for a Nether of the design's own.
    expect(screen.getByTestId('designer-nether-kind-line').textContent).toContain(
      'needs your Minecraft folder',
    );
    expect((screen.getByTestId('designer-walk-in') as HTMLButtonElement).disabled).toBe(true);

    fireEvent.click(screen.getByTestId('designer-dimension-end'));
    await settle(local);
    expect(lastStem(local)).toBe('minecraft:the_end');
    expect(screen.getByTestId('designer-end-middle-line').textContent).toBe(END_MIDDLE_LINE);
  });

  it('MCSuperMods Nether: chosen as one save, its controls with Where it goes, a drag redraws coarse', async () => {
    const { local, posted, clock, onChange } = setUp(blank());
    await settle(local);
    fireEvent.click(screen.getByTestId('designer-dimension-nether'));
    await settle(local);
    fireEvent.click(screen.getByTestId('designer-nether_kind-2'));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0]?.[0]).toBe('/nether');
    expect(onChange.mock.calls[0]?.[1]).toEqual(WORLD_DESIGN_MSM_NETHER);
    expect(onChange.mock.calls[0]?.[2]).toEqual({ coalesce: 'world-designer' });
    await settle(local);
    for (const id of [
      'nether_open',
      'nether_lava_sea',
      'nether_roof',
      'nether_rock',
      'nether_biome_size',
      'nether_biomes',
    ]) {
      expect(screen.getByTestId(`designer-where-${id}`).textContent, id).toBe(
        `Where it goes: ${whereItGoes(controlById(id), 'demo:my_world')}`,
      );
    }
    expect(screen.getByTestId('designer-nether-kind-line').textContent).toContain(
      'without your Minecraft folder',
    );
    expect(screen.getAllByTestId(/^designer-nether_biomes-\d+$/)).toHaveLength(5);

    // A drag of How open: coarse rounds of the Nether only, nothing saved until let go.
    onChange.mockClear();
    posted.length = 0;
    const slider = screen.getByTestId('designer-nether_open');
    fireEvent.pointerDown(slider);
    for (let i = 1; i <= 6; i += 1) {
      fireEvent.change(slider, { target: { value: String(-0.2 + i * 0.05) } });
      await settle(local, 2);
      act(() => clock.advance(40));
      await settle(local, 2);
    }
    expect(onChange).not.toHaveBeenCalled();
    expect(posted.filter((entry) => entry.type === 'heights').every((e) => e.step === 32)).toBe(
      true,
    );
    expect(lastStem(local)).toBe('minecraft:the_nether');
    fireEvent.pointerUp(slider);
    await settle(local);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0]?.[0]).toBe('/nether');
    expect((onChange.mock.calls[0]?.[1] as { open?: number } | undefined)?.open).toBeCloseTo(
      0.1,
      5,
    );
  });

  it('An End of my own: its controls, Where it goes and the outer biomes left where Minecraft lays them', async () => {
    const { local, onChange } = setUp({ ...(blank() as object), end: { kind: 'own' } } as Json);
    await settle(local);
    fireEvent.click(screen.getByTestId('designer-dimension-end'));
    await settle(local);
    expect(screen.getByTestId('designer-where-end_outer_islands').textContent).toContain(
      'end/terrain',
    );
    expect(screen.getByTestId('designer-where-end_outer_biomes').textContent).toContain(
      'world_preset/my_world',
    );
    const layout = screen.getByTestId('designer-end_outer_biomes-layout') as HTMLSelectElement;
    expect(layout.value).toBe('minecraft');
    fireEvent.change(layout, { target: { value: 'fixed' } });
    expect(onChange.mock.calls.at(-1)?.[1]).toEqual({
      kind: 'own',
      outer_biomes: { layout: 'fixed', list: [{ biome: 'minecraft:end_barrens', share: 100 }] },
    });
    expect(screen.getByTestId('designer-end-middle-line').textContent).toBe(END_MIDDLE_LINE);
    // Saved as the design's own, the End is walked in (Try it lists it).
    expect((screen.getByTestId('designer-walk-in') as HTMLButtonElement).disabled).toBe(false);
    expect(screen.getByTestId('designer-walk-in-line').textContent).toContain('The End of this');
  });

  it('says in one sentence when the version offers no Nether or End of a design’s own', async () => {
    const { local } = setUp(blank(), { nether: false, end: false });
    await settle(local);
    fireEvent.click(screen.getByTestId('designer-dimension-end'));
    expect(screen.getByTestId('designer-end-none').textContent).toBe(NO_DIMENSION_LINE.end);
    expect(screen.queryByTestId('designer-control-end_kind')).toBeNull();
    fireEvent.click(screen.getByTestId('designer-dimension-nether'));
    expect(screen.getByTestId('designer-nether-none').textContent).toBe(NO_DIMENSION_LINE.nether);
    expect(screen.queryByTestId('designer-control-nether_kind')).toBeNull();
  });
});

describe("the preview panel's map and Try it (B1035)", () => {
  const PRESET = {
    dimensions: {
      'minecraft:the_end': {},
      'minecraft:overworld': {},
      'minecraft:the_nether': {},
    },
  };

  it("offers the design's three dimensions, the overworld first", () => {
    const hosts = hostsFor(
      { kind: 'msm:world_design', id: 'demo:sky', data: {} },
      { 'worldgen/world_preset': { 'demo:sky': PRESET } },
      null,
    );
    expect(hosts.map((host) => host.key)).toEqual([
      designHostKey('demo:sky'),
      designHostKey('demo:sky', 'minecraft:the_nether'),
      designHostKey('demo:sky', 'minecraft:the_end'),
    ]);
    expect(hosts[1]?.label).toBe('minecraft:the_nether of demo:sky');
  });

  it("lists a design's own Nether and End in Try it, after its overworld, under the map's keys", () => {
    const own = design({
      display_name: 'Ruby Lands',
      land: 'msm',
      nether: { kind: 'msm' },
      end: { kind: 'own' },
    });
    const plain = { ...design({ land: 'msm' }), id: 'demo:plain' } as Element;
    const half = {
      ...design({ display_name: 'Ash', nether: { kind: 'minecraft_biomes' } }),
      id: 'demo:ash',
    } as Element;
    const sources = groundSources(project(own, plain, half));
    expect(sources.map((source) => source.label)).toEqual([
      'Ruby Lands',
      'The Nether of Ruby Lands',
      'The End of Ruby Lands',
      'Plain',
      'Ash',
      'The Nether of Ash',
    ]);
    expect(sources[1]?.key).toBe(designHostKey('demo:my_world', 'minecraft:the_nether'));
    expect(sources[1]?.source).toEqual({
      preset: 'demo:my_world',
      dimension: 'minecraft:the_nether',
    });
    expect(sources[2]?.elementId).toBe('demo:my_world');
    expect(
      ownDesignDimensions({ nether: { kind: 'minecraft' }, end: { kind: 'minecraft' } }),
    ).toEqual([]);
  });
});
