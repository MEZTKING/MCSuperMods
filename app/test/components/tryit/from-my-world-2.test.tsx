// @vitest-environment happy-dom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  describeGround,
  dimensionWords,
  NO_SINGLE_PLAYER,
  readWorldGround,
  useGroundPresets,
  worldGroundExtras,
} from '../../../src/renderer/src/tryit/grounds';
import TryItView from '../../../src/renderer/src/tryit/TryItView';
import { useTryItStore } from '../../../src/renderer/src/tryit/tryit-store';
import type {
  TryItWorldArea,
  TryItWorldInfo,
  TryItWorldsPlatform,
} from '../../../src/shared/platform';
import { fakeSession } from './tryit-fixture';

// B1170 (ADR 0147 D10): From my world reads any dimension, Where I last stood and the area's
// block entities, frames and mobs.

beforeEach(() => {
  globalThis.localStorage?.clear();
  useGroundPresets.getState().reload();
  useTryItStore.getState().reset();
  useTryItStore.setState({ cardSeen: false, smaller: null });
});

afterEach(() => {
  cleanup();
  useTryItStore.getState().reset();
});

const world = (overrides: Partial<TryItWorldInfo>): TryItWorldInfo => ({
  id: 'official/Home',
  name: 'Home',
  folder: 'Home',
  gameFolder: { id: 'official', name: 'Minecraft', selected: true },
  lastPlayed: '2026-11-01T10:00:00.000Z',
  versionName: '26.3',
  dataVersion: 4440,
  readable: true,
  icon: null,
  seed: '2',
  ...overrides,
});

/** A small area of stone with a chest, a frame, a stand and two mobs. */
function area(overrides: Partial<TryItWorldArea> = {}): TryItWorldArea {
  const blocks = new Uint16Array(48 * 32 * 48);
  for (let z = 0; z < 48; z += 1) {
    for (let x = 0; x < 48; x += 1) blocks[z * 48 + x] = 1;
  }
  blocks[(1 * 48 + 3) * 48 + 3] = 2;
  return {
    format: 1,
    world: 'Home',
    dataVersion: 4440,
    dimension: 'minecraft:the_nether',
    origin: { x: -24, y: 30, z: -24 },
    size: { x: 48, y: 32, z: 48 },
    palette: ['minecraft:air', 'minecraft:netherrack', 'minecraft:chest'],
    blocks,
    blockEntities: [
      {
        pos: [3, 1, 3],
        data: { id: 'minecraft:chest', Items: [{ Slot: 0, id: 'minecraft:diamond', count: 3 }] },
      },
    ],
    entities: [
      { id: 'minecraft:armor_stand', pos: [6.5, 1, 6.5], yaw: 0, kind: 'stand' },
      { id: 'minecraft:zombie', pos: [8.5, 1, 8.5], yaw: 0, kind: 'mob' },
      {
        id: 'zoo:cow',
        pos: [10.5, 1, 10.5],
        yaw: 90,
        kind: 'mob',
        data: { id: 'zoo:cow', Health: 10 },
      },
      {
        id: 'minecraft:item_frame',
        pos: [2.5, 2.5, 4.03],
        yaw: 0,
        kind: 'frame',
        data: {
          id: 'minecraft:item_frame',
          block_pos: [2, 2, 4],
          Facing: 3,
          Item: { id: 'minecraft:compass', count: 1 },
        },
      },
    ],
    skipped: { blockEntities: 0, entities: 0, missingChunks: 0 },
    warnings: [],
    ...overrides,
  };
}

function view(worlds: TryItWorldsPlatform) {
  const fake = fakeSession();
  return render(
    <TryItView
      session={fake.session}
      root="/projects/demo"
      vanilla={null}
      readProjectAsset={async () => null}
      vanillaBlockIds={async () => ['minecraft:stone']}
      playAvailable
      onPlay={() => {}}
      onTestInMinecraft={() => {}}
      onSetUpVanilla={() => {}}
      worlds={worlds}
      webgl={false}
    />,
  );
}

describe('From my world 2 (B1170)', () => {
  it('names dimensions in words', () => {
    expect(dimensionWords('minecraft:overworld')).toBe('The Overworld');
    expect(dimensionWords('minecraft:the_nether')).toBe('The Nether');
    expect(dimensionWords('minecraft:the_end')).toBe('The End');
    expect(dimensionWords('mymod:sky_islands')).not.toContain(':');
    expect(
      describeGround({
        kind: 'world',
        worldId: 'official/Home',
        worldName: 'Home',
        centre: 'lastStood',
        dimension: 'minecraft:the_nether',
      }),
    ).toContain('where you last stood');
  });

  it('turns the area into block entities, frames, mobs and counted stands', () => {
    const extras = worldGroundExtras(area());
    expect(extras.blockEntities).toEqual([
      {
        pos: { x: 3, y: 1, z: 3 },
        data: { id: 'minecraft:chest', Items: [{ Slot: 0, id: 'minecraft:diamond', count: 3 }] },
      },
    ]);
    expect(extras.frames).toHaveLength(1);
    expect(extras.frames?.[0]?.pos).toEqual({ x: 2, y: 2, z: 4 });
    expect(extras.mobs?.map((mob) => mob.type)).toEqual(['minecraft:zombie', 'zoo:cow']);
    expect(extras.counted).toEqual({ 'minecraft:armor_stand': 1 });
    // An old area without the new fields brings nothing.
    const { blockEntities: _blockEntities, entities: _entities, ...old } = area();
    const bare = worldGroundExtras(old);
    expect([bare.blockEntities, bare.frames, bare.mobs]).toEqual([[], [], []]);
  });

  it('asks for a dimension only when it is not the Overworld', async () => {
    const readArea = vi.fn(async () => area());
    const worlds: TryItWorldsPlatform = { listWorlds: async () => [world({})], readArea };
    const base = { kind: 'world', worldId: 'official/Home', worldName: 'Home' } as const;
    await readWorldGround(worlds, { ...base, centre: 'spawn', dimension: 'minecraft:overworld' });
    expect(readArea).toHaveBeenLastCalledWith({ worldId: 'official/Home', centre: 'spawn' });
    const read = await readWorldGround(worlds, {
      ...base,
      centre: { x: 1, z: 2 },
      dimension: 'minecraft:the_nether',
    });
    expect(readArea).toHaveBeenLastCalledWith({
      worldId: 'official/Home',
      centre: { x: 1, z: 2 },
      dimension: 'minecraft:the_nether',
    });
    expect(read.lines[0]).toContain('The Nether');
    expect(read.extras.mobs).toHaveLength(2);
  });

  it('offers Where I last stood only with a single player, in their dimension', async () => {
    const readArea = vi.fn(async () => area());
    const worlds: TryItWorldsPlatform = {
      listWorlds: async () => [
        world({
          dimensions: ['minecraft:overworld', 'minecraft:the_nether', 'mymod:sky_islands'],
          singlePlayer: { dimension: 'minecraft:the_nether' },
        }),
        world({
          id: 'official/Server',
          name: 'Server',
          folder: 'Server',
          lastPlayed: '2026-10-01T10:00:00.000Z',
          dimensions: ['minecraft:overworld'],
          singlePlayer: null,
        }),
      ],
      readArea,
    };
    view(worlds);
    await waitFor(() => expect(screen.getByTestId('tryit-state')).toBeTruthy());
    fireEvent.click(screen.getByTestId('tryit-card-ground-world'));
    const items = await screen.findAllByTestId('tryit-world-item');
    const select = () => screen.getByTestId('tryit-world-dimension') as HTMLSelectElement;
    // The player's dimension first; every dimension of the save offered by name.
    expect(select().value).toBe('minecraft:the_nether');
    expect([...select().options].map((option) => option.textContent)).toEqual([
      'The Overworld',
      'The Nether',
      dimensionWords('mymod:sky_islands'),
    ]);
    expect(screen.queryByTestId('tryit-world-no-player')).toBeNull();
    fireEvent.click(screen.getByTestId('tryit-world-centre-last'));
    expect(select().disabled).toBe(true);
    fireEvent.click(screen.getByTestId('tryit-ground-apply'));
    await waitFor(() => expect(screen.getByTestId('tryit-state').dataset.ground).toBe('world'));
    expect(readArea).toHaveBeenCalledWith(
      expect.objectContaining({ worldId: 'official/Home', centre: 'lastStood' }),
    );

    // A save without a single player: no Where I last stood, and the line saying so.
    fireEvent.click(screen.getByTestId('tryit-ground-change'));
    fireEvent.click(screen.getByTestId('tryit-card-ground-world'));
    const again = await screen.findAllByTestId('tryit-world-item');
    fireEvent.click(again[1] as HTMLElement);
    expect(items).toHaveLength(2);
    expect(screen.queryByTestId('tryit-world-centre-last')).toBeNull();
    expect(screen.getByTestId('tryit-world-no-player').textContent).toBe(NO_SINGLE_PLAYER);
    expect(select().value).toBe('minecraft:overworld');
    expect(select().disabled).toBe(true);
  });
});
