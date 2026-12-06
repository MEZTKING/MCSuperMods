// @vitest-environment happy-dom
/**
 * B908: **Redstone in your map** on the Map tab: the mod's buildings that hold a contraption,
 * counted and listed with their parts in words (by the target's redstone facts), each opening its
 * Studio, and **Add a contraption**, which opens the Redstone showroom through the host's
 * handler (hidden without it). A building of command blocks alone, or of no redstone at all, is
 * no contraption.
 */
import type { Element, Json, Project, ResourceLocation } from '@msm/core';
import type { Target } from '@msm/plugin-api';
import { REDSTONE_CONTRAPTIONS } from '@msm/plugin-library';
import { chainTemplateData } from '@msm/plugin-structures/command-blocks';
import { builtInTargets } from '@msm/targets';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { redstoneInMap } from '../../../../src/renderer/src/gamehub/map-steps';
import { MapTab } from '../../../../src/renderer/src/gamehub/tabs/MapTab';
import {
  type HubActions,
  type HubContextValue,
  HubProvider,
} from '../../../../src/renderer/src/gamehub/tabs/shared/hub-context';
import { expectPlain } from '../../plain-sweep';

afterEach(cleanup);

const T263 = builtInTargets.find((bundle) => bundle.target.id === 'mc-26.3')?.target as Target;

const building = (id: string, data: Json, name: string): Element => ({
  formatVersion: 1,
  id: id as ResourceLocation,
  kind: 'minecraft:structure_template',
  data,
  meta: { createdAt: '2026-12-06T00:00:00.000Z', ...{ name } },
});

/** The showroom's contraption `name` built for namespace `demo`, as its template's data. */
async function contraptionData(name: string): Promise<Json> {
  const contraption = REDSTONE_CONTRAPTIONS.find((one) => one.example.id === `redstone_${name}`);
  if (contraption === undefined) throw new Error(name);
  const bundle = await contraption.example.build({
    namespace: 'demo',
    projectName: 'demo',
    target: T263,
    values: {},
  });
  const template = bundle.elements.find((one) => one.kind === 'minecraft:structure_template');
  return template?.data as Json;
}

async function mapMod(): Promise<Project> {
  return {
    formatVersion: 1,
    name: 'Demo',
    targets: ['mc-26.3'],
    plugins: [],
    settings: {},
    namespaces: [
      {
        name: 'demo',
        elements: [
          building('demo:gate', await contraptionData('piston_door_2x2'), 'Gate'),
          building('demo:bell', await contraptionData('doorbell'), 'Bell'),
          building(
            'demo:chain',
            chainTemplateData(['say hi'], T263, { start: 'always' }) as unknown as Json,
            'Chain',
          ),
          building(
            'demo:house',
            { size: [1, 1, 1], palette: ['minecraft:stone'], blocks: [[0, 0, 0, 0]] },
            'House',
          ),
        ],
        assets: [],
      },
    ],
  } as unknown as Project;
}

function show(project: Project, actions: HubActions = {}) {
  const value: HubContextValue = {
    project,
    game: null,
    selectedId: null,
    selectedPointer: null,
    studio: <p>The Studio</p>,
    onOpen: vi.fn(),
    onMakeNew: vi.fn(),
    actions,
    library: { starters: [], examples: [], target: T263 },
  };
  render(
    <HubProvider value={value}>
      <MapTab />
    </HubProvider>,
  );
  return value;
}

describe('Redstone in your map', () => {
  it('counts and lists the buildings that hold a contraption, with their parts', async () => {
    const redstone = redstoneInMap(await mapMod(), T263);
    expect(redstone.sentence).toBe('2 buildings hold redstone.');
    expect(redstone.buildings.map((one) => [one.id, one.name])).toEqual([
      ['demo:bell', 'Bell'],
      ['demo:gate', 'Gate'],
    ]);
    expect(redstone.buildings[0]?.words).toMatch(/^A stone button.*note block/);
    for (const one of redstone.buildings) expect(one.parts).toBeGreaterThan(0);
    expect(redstoneInMap(null, T263).sentence).toBe(
      'No redstone in your buildings yet. Add a contraption from the Redstone showroom: a door, a trap or a start button.',
    );
  });

  it('shows the list on the Map tab, opens a building and the showroom', async () => {
    const onOpenShowroom = vi.fn();
    const value = show(await mapMod(), { onOpenShowroom });
    expect(screen.getByTestId('game-hub-map-redstone-count').textContent).toBe(
      '2 buildings hold redstone.',
    );
    expect(screen.getByTestId('game-hub-map-redstone-row-1').textContent).toContain('Gate');
    fireEvent.click(screen.getByTestId('game-hub-map-redstone-row-1-open'));
    expect(value.onOpen).toHaveBeenCalledWith('demo:gate', null);
    fireEvent.click(screen.getByTestId('game-hub-map-add-contraption'));
    expect(onOpenShowroom).toHaveBeenCalledTimes(1);
    expectPlain(screen.getByTestId('game-hub-map-redstone'));
  });

  it('hides Add a contraption without the host’s handler', async () => {
    show(await mapMod());
    expect(screen.getByTestId('game-hub-map-redstone')).toBeTruthy();
    expect(screen.queryByTestId('game-hub-map-add-contraption')).toBeNull();
  });
});
