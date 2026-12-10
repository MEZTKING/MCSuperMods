// @vitest-environment happy-dom
/**
 * Buildings and worlds (ADR 0150 D6, D7; B1229): a structure template's Change and Start from
 * through the structure importer (its id kept, a file of another data version refused, lowered
 * with the target's data version and `id` palette keys), the project's changed piece drawn in the
 * assembly over the cache's, the building compare (sizes and differing blocks in words, two views
 * that turn together), the world compare on the live map with Compare with vanilla on, and the
 * worldgen Studios' map line opening on a change. MSM's own made-up templates only; the real jar
 * is read only when `MSM_REAL_CLIENT_JAR` is set, for counts.
 */

import { existsSync, readFileSync } from 'node:fs';
import { createElement, createEmptyProject, type Project, utf8 } from '@msm/core';
import type { Element, Json, Target } from '@msm/plugin-api';
import {
  lowerStructureTemplate,
  readNbt,
  type StructureTemplateData,
  structureTemplateToNbt,
  writeNbt,
} from '@msm/plugin-structures';
import { targetById } from '@msm/targets';
import * as terrain from '@msm/terrain';
import { act, cleanup, render, screen } from '@testing-library/react';
import { unzipSync } from 'fflate';
import { useRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { COMPARE_VIEWS } from '../../../src/renderer/src/components/minecraft-files/compare';
import {
  compareTemplates,
  comparisonWords,
  StructureCompare,
  compare as structureCompare,
  useTwinTurn,
} from '../../../src/renderer/src/components/minecraft-files/compare/structure.compare';
import {
  changedElement,
  WorldCompare,
  compare as worldCompare,
} from '../../../src/renderer/src/components/minecraft-files/compare/world.compare';
import {
  importMinecraftTemplate,
  NEWER_TEMPLATE_WORDS,
  OLDER_TEMPLATE_WORDS,
  structureChangeImporter,
} from '../../../src/renderer/src/components/minecraft-files/structure-change';
import { structureImporter } from '../../../src/renderer/src/components/minecraft-files/use-minecraft-files';
import type {
  AssemblyAnswer,
  AssemblyJob,
  ViewStep,
} from '../../../src/renderer/src/liveviews/structures/assembly/client';
import {
  gatherAssembly,
  placedSteps,
  poolViewStructure,
} from '../../../src/renderer/src/liveviews/structures/assembly/steps';
import { createAssemblyHost } from '../../../src/renderer/src/liveviews/structures/assembly/worker';
import type { VanillaPieceReader } from '../../../src/renderer/src/liveviews/structures/vanilla-pieces';
import {
  type MinecraftEntry,
  minecraftCatalogue,
  minecraftPlaces,
} from '../../../src/renderer/src/minecraft-files/catalogue';
import {
  changeOf,
  MinecraftCopyError,
  startFrom,
} from '../../../src/renderer/src/minecraft-files/copy-model';
import { builtInPlugins } from '../../../src/renderer/src/plugins/built-in';
import { useUiStore } from '../../../src/renderer/src/store/ui-store';
import { CHANGE_LAND_WORDS, MapLine } from '../../../src/renderer/src/studios/worldgen/MapLine';
import { arm, element, pool } from '../liveviews/structures/assembly-fixtures';

const shownMaps: Record<string, unknown>[] = [];

vi.mock('../../../src/renderer/src/terrain/LiveMap', () => ({
  default: (props: Record<string, unknown>) => {
    shownMaps.push(props);
    return <div data-testid="live-map-stub">{String(props.mode)}</div>;
  },
}));

beforeEach(() => {
  shownMaps.length = 0;
  useUiStore.setState({ snapshot: null, selectedId: null });
});
afterEach(cleanup);

const TARGET = targetById('mc-26.3')?.target as Target;

/** A 2 by 1 by 1 template of MSM's own: stone and planks. */
const HOUSE: StructureTemplateData = {
  size: [2, 1, 1],
  palette: ['minecraft:stone', 'minecraft:oak_planks'],
  blocks: [
    [0, 0, 0, 0],
    [1, 0, 0, 1],
  ],
} as unknown as StructureTemplateData;

/** `HOUSE` as a gzipped `.nbt` saved at `dataVersion`. */
const nbtOf = (data: StructureTemplateData, dataVersion: number): Uint8Array =>
  writeNbt(structureTemplateToNbt(data, dataVersion), 'gzip');

/** The picker's entry of a made-up template at Minecraft's own path. */
async function houseEntry(): Promise<MinecraftEntry> {
  const kinds = builtInPlugins.flatMap((plugin) => plugin.contributes.elementKinds ?? []);
  const found = minecraftCatalogue({
    listing: {
      version: 'test',
      jar: [{ path: 'data/minecraft/structure/village/house.nbt', size: 800 }],
      store: [],
    },
    places: await minecraftPlaces(kinds, TARGET),
    names: null,
    soundEvents: [],
  }).entries.find((entry) => entry.path === 'data/minecraft/structure/village/house.nbt');
  if (found === undefined) throw new Error('No house entry');
  return found;
}

describe('a building through the structure importer (B1229)', () => {
  it('reads a template of the target data version and refuses older and newer ones', () => {
    const read = importMinecraftTemplate(nbtOf(HOUSE, TARGET.dataVersion), TARGET);
    expect(read.dataVersion).toBe(TARGET.dataVersion);
    expect(read.data).toMatchObject({ size: [2, 1, 1], palette: HOUSE.palette });
    expect(() => importMinecraftTemplate(nbtOf(HOUSE, TARGET.dataVersion - 1), TARGET)).toThrow(
      OLDER_TEMPLATE_WORDS,
    );
    expect(() => importMinecraftTemplate(nbtOf(HOUSE, TARGET.dataVersion + 1), TARGET)).toThrow(
      NEWER_TEMPLATE_WORDS,
    );
    expect(() => importMinecraftTemplate(new Uint8Array([1, 2, 3]), TARGET)).toThrow(
      MinecraftCopyError,
    );
    expect(() => structureChangeImporter(null)(nbtOf(HOUSE, TARGET.dataVersion))).toThrow(
      MinecraftCopyError,
    );
  });

  it('changes Minecraft’s template at its own id, lowered with the target’s data version and id keys', async () => {
    const house = await houseEntry();
    const change = changeOf(house, nbtOf(HOUSE, TARGET.dataVersion), createEmptyProject('t'), {
      importStructure: structureImporter(TARGET),
    });
    expect(change.opens).toEqual({
      element: 'minecraft:village/house',
      kind: 'minecraft:structure_template',
    });
    const item = change.items[0] as { elementId: string; kind: string; after: Json };
    expect(item).toMatchObject({
      elementId: 'minecraft:village/house',
      kind: 'minecraft:structure_template',
    });
    const [file] = lowerStructureTemplate(
      createElement({ id: 'minecraft:village/house', kind: item.kind, data: item.after }),
      TARGET,
    );
    expect(file?.path).toBe('data/minecraft/structure/village/house.nbt');
    const { root } = readNbt(file?.contents as Uint8Array);
    expect(root.get('DataVersion')?.getAsNumber()).toBe(TARGET.dataVersion);
    const keys: string[] = [];
    (root.get('palette') as unknown as { forEach(f: (tag: never) => void): void }).forEach(
      (tag: { hasString(key: string): boolean }) => {
        keys.push(tag.hasString('id') ? 'id' : tag.hasString('Name') ? 'Name' : '?');
      },
    );
    expect(keys).toEqual(['id', 'id']);
  });

  it('starts from Minecraft’s template under the user’s own id, and refuses an older file', async () => {
    const house = await houseEntry();
    const started = startFrom(house, nbtOf(HOUSE, TARGET.dataVersion), {
      namespace: 'demo',
      name: 'My cottage',
      project: createEmptyProject('t'),
      importStructure: structureImporter(TARGET),
    });
    expect(started?.items).toMatchObject([
      { elementId: 'demo:village/my_cottage', kind: 'minecraft:structure_template' },
    ]);
    expect(() =>
      startFrom(house, nbtOf(HOUSE, TARGET.dataVersion - 1), {
        namespace: 'demo',
        name: 'My cottage',
        project: createEmptyProject('t'),
        importStructure: structureImporter(TARGET),
      }),
    ).toThrow(OLDER_TEMPLATE_WORDS);
  });
});

/** Runs the structures worker's host with the real engine. */
function assembleAll(job: AssemblyJob): ViewStep[] {
  const steps: ViewStep[] = [];
  const host = createAssemblyHost(
    terrain,
    (answer: AssemblyAnswer) => {
      if (answer.kind === 'steps') steps.push(...answer.steps);
    },
    (run) => run(),
  );
  host.receive({ token: 1, kind: 'assemble', job });
  return steps;
}

describe('the assembly draws the project’s change over the cache’s piece', () => {
  it('uses the changed piece and never asks the cache for it', async () => {
    const changed = arm('minecraft:village/house');
    const project = {
      formatVersion: 1,
      name: 'Demo',
      namespaces: [
        { name: 'demo', assets: [], elements: [pool('demo:start', 'minecraft:village/house')] },
        { name: 'minecraft', assets: [], elements: [changed] },
      ],
      targets: [],
      plugins: [],
      settings: {},
    } as unknown as Project;
    const asked: string[] = [];
    const cache: VanillaPieceReader = {
      mcVersion: '26.3',
      template: async () => ({ status: 'not_set_up' }),
      templates: async (ids) => {
        asked.push(...ids);
        return new Map(ids.map((id) => [id, { status: 'missing' as const, id }]));
      },
      cached: () => undefined,
      forget: () => {},
    };
    const gathered = await gatherAssembly({
      project,
      startPool: 'demo:start',
      pieces: cache,
      readVanillaPools: async () => ({ status: 'not_set_up' }),
    });
    expect(asked).toEqual([]);
    expect(gathered.templates['minecraft:village/house']?.template.palette).toContain(
      'minecraft:oak_planks',
    );
    const steps = assembleAll({
      structure: poolViewStructure('demo:start', 1),
      pools: gathered.pools,
      templates: gathered.templates,
      seed: '1',
      pieceLimit: 50,
      origin: [0, 1, 0],
    });
    const placed = placedSteps(steps);
    // The piece keeps Minecraft's id (the engine calls it Minecraft's by its namespace); its
    // blocks are the project's.
    expect(placed.map((step) => step.piece.template)).toEqual(['minecraft:village/house']);
    expect(placed[0]?.cells.palette).toContain('minecraft:oak_planks');
  });
});

describe('Compare a building', () => {
  it('is found with the world view beside the registry by glob', () => {
    const ids = COMPARE_VIEWS.map((view) => view.id);
    expect(ids).toEqual(expect.arrayContaining(['structure', 'world']));
  });

  const yours = (data: unknown) => utf8.encode(JSON.stringify(data));

  it('accepts a template change and counts the blocks that differ', () => {
    expect(
      structureCompare.accepts({
        packPath: 'data/minecraft/structure/village/house.nbt',
        kindId: 'minecraft:structure_template',
        minecraft: null,
        yours: null,
      }),
    ).toBe(true);
    expect(
      structureCompare.accepts({
        packPath: 'data/minecraft/recipe/stone.json',
        kindId: 'minecraft:recipe',
        minecraft: null,
        yours: null,
      }),
    ).toBe(false);
    const changed = { ...HOUSE, palette: ['minecraft:stone', 'minecraft:glass'] };
    const comparison = compareTemplates(HOUSE as never, changed as never);
    expect(comparison.differ).toBe(1);
    expect(comparisonWords(comparison)).toEqual([
      "Minecraft's: 2 by 1 by 1 blocks, 2 blocks placed.",
      'Yours: 2 by 1 by 1 blocks, 2 blocks placed.',
      "1 block differs from Minecraft's.",
    ]);
    expect(comparisonWords(compareTemplates(HOUSE as never, HOUSE as never))[2]).toBe(
      "Yours is the same as Minecraft's.",
    );
  });

  it('reads Minecraft’s .nbt and the user’s data and says so in words', () => {
    render(
      <StructureCompare
        subject={{
          packPath: 'data/minecraft/structure/village/house.nbt',
          kindId: 'minecraft:structure_template',
          minecraft: nbtOf(HOUSE, TARGET.dataVersion),
          yours: yours({ ...HOUSE, blocks: [[0, 0, 0, 0]] }),
        }}
      />,
    );
    expect(screen.getByTestId('compare-structure-words').textContent).toContain(
      "1 block differs from Minecraft's.",
    );
    // No WebGL here: the lines stand alone.
    expect(screen.getByTestId('compare-structure-no-webgl')).toBeTruthy();
  });

  it('turns both views together: a key on one is handed to the other, once', () => {
    const seen: string[] = [];
    function Twins() {
      const ref = useRef<HTMLDivElement | null>(null);
      useTwinTurn(ref);
      return (
        <div ref={ref}>
          {['minecraft', 'yours'].map((id) => (
            <figure key={id} data-twin={id}>
              <div
                role="img"
                data-testid={`twin-${id}`}
                onKeyDown={(event) => seen.push(`${id}:${event.key}`)}
              />
            </figure>
          ))}
        </div>
      );
    }
    render(<Twins />);
    act(() => {
      screen
        .getByTestId('twin-minecraft')
        .dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    });
    expect(seen.sort()).toEqual(['minecraft:ArrowLeft', 'yours:ArrowLeft']);
  });
});

function worldProject(elements: Element[]): Project {
  return {
    formatVersion: 1,
    name: 'Demo',
    namespaces: [{ name: 'minecraft', elements, assets: [] }],
    plugins: [],
    settings: {},
    targets: ['mc-26.3'],
  } as unknown as Project;
}

describe('Compare world generation', () => {
  const settings = element('minecraft:overworld', 'minecraft:worldgen/noise_settings', {});
  const height = element('minecraft:overworld', 'minecraft:dimension_type', {});

  it('finds the change by its kind and id, never by id alone', () => {
    const project = worldProject([settings, height]);
    const subject = {
      packPath: 'data/minecraft/dimension_type/overworld.json',
      kindId: 'minecraft:dimension_type',
      minecraft: null,
      yours: null,
    };
    expect(changedElement(project, subject)).toBe(height);
    expect(
      changedElement(project, {
        ...subject,
        packPath: 'data/minecraft/worldgen/noise_settings/overworld.json',
        kindId: 'minecraft:worldgen/noise_settings',
      }),
    ).toBe(settings);
    expect(worldCompare.accepts(subject)).toBe(true);
    expect(worldCompare.accepts({ ...subject, kindId: 'minecraft:structure_template' })).toBe(
      false,
    );
  });

  it('opens the live map with Compare with vanilla on', () => {
    useUiStore.setState({
      snapshot: { project: worldProject([settings, height]), root: '/demo' } as never,
    });
    render(
      <WorldCompare
        subject={{
          packPath: 'data/minecraft/dimension_type/overworld.json',
          kindId: 'minecraft:dimension_type',
          minecraft: null,
          yours: null,
        }}
      />,
    );
    return screen.findByTestId('live-map-stub').then(() => {
      expect(shownMaps[0]).toMatchObject({ compareFirst: true, mode: 'host', element: height });
    });
  });
});

describe('the worldgen Studios’ map line on a change', () => {
  it('opens the map with Compare on and says what an open world does', async () => {
    const biome = element('minecraft:plains', 'minecraft:worldgen/biome', {});
    render(
      <MapLine
        project={worldProject([biome])}
        target={TARGET}
        element={biome}
        mode="element"
        words="Where this biome lies."
      />,
    );
    await screen.findByTestId('live-map-stub');
    expect(shownMaps[0]).toMatchObject({ compareFirst: true });
    expect(screen.getByTestId('studio-map-change').textContent).toBe(CHANGE_LAND_WORDS);
  });

  it('stays closed with Compare off for the user’s own land', async () => {
    const biome = element('demo:moor', 'minecraft:worldgen/biome', {});
    render(
      <MapLine
        project={worldProject([biome])}
        target={TARGET}
        element={biome}
        mode="element"
        words="Where this biome lies."
      />,
    );
    expect(screen.queryByTestId('live-map-stub')).toBeNull();
    expect(screen.queryByTestId('studio-map-change')).toBeNull();
  });
});

const REAL_JAR = process.env.MSM_REAL_CLIENT_JAR;

describe.skipIf(REAL_JAR === undefined || !existsSync(REAL_JAR ?? ''))(
  'Minecraft’s own templates on the real jar (counts only)',
  () => {
    it('counts the templates the importer takes on each target', () => {
      const files = unzipSync(readFileSync(REAL_JAR as string), {
        filter: (file) => /^data\/minecraft\/structure\/.+\.nbt$/.test(file.name),
      });
      for (const id of ['mc-26.3', 'mc-26.4']) {
        const target = targetById(id)?.target;
        if (target === undefined) continue;
        const counts = { taken: 0, older: 0, newer: 0, unreadable: 0 };
        for (const bytes of Object.values(files)) {
          try {
            importMinecraftTemplate(bytes, target);
            counts.taken += 1;
          } catch (error) {
            const message = error instanceof Error ? error.message : '';
            if (message === OLDER_TEMPLATE_WORDS) counts.older += 1;
            else if (message === NEWER_TEMPLATE_WORDS) counts.newer += 1;
            else counts.unreadable += 1;
          }
        }
        console.info(`${id}: ${Object.keys(files).length} templates`, counts);
      }
      expect(Object.keys(files).length).toBeGreaterThan(0);
    });
  },
);
