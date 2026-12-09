// @vitest-environment happy-dom
/**
 * B1169, portal travel in the view (ADR 0147 D9 as amended by A8): an obsidian frame lit with
 * flint and steel takes the player to vanilla's Nether after the survival wait, its land made
 * around an eighth of the position by the view's land maker, with the travel bar's line and
 * **Back**, which gives the same blocks back. The land maker here is a fake of
 * `useGeneratedGround`'s `apply` (a flat ground with a floor of stone).
 */
import {
  type BlockPos,
  type BlockState,
  GROUND_AIR,
  type GroundBlocks,
  keepBlocks,
  type PortalAxis,
} from '@msm/sim';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { TravelBar } from '../../../src/renderer/src/tryit/panels/TravelBar';
import { TryItArea, toSimFiles } from '../../../src/renderer/src/tryit/session-source';
import { followTravel, type TravelLand, travelOf } from '../../../src/renderer/src/tryit/travel';
import { demoOutputs, TARGET } from './tryit-fixture';

afterEach(cleanup);

const FLINT = 'minecraft:flint_and_steel';
const PRESET = 'minecraft:normal';

/** Vanilla's normal preset and dimension types, as the jar's cache gives them. */
const VANILLA: Record<string, Record<string, unknown>> = {
  'worldgen/world_preset': {
    [PRESET]: {
      dimensions: {
        'minecraft:overworld': { type: 'minecraft:overworld' },
        'minecraft:the_nether': { type: 'minecraft:the_nether' },
      },
    },
  },
  dimension_type: {
    'minecraft:overworld': { coordinate_scale: 1 },
    'minecraft:the_nether': { coordinate_scale: 8 },
  },
};

/** A floor of stone four blocks deep over the whole area. */
function stoneFloor(area: TryItArea): GroundBlocks {
  const world = area.source.world;
  const size = { x: world.sizeX, y: world.sizeY, z: world.sizeZ };
  const blocks = new Uint16Array(size.x * size.y * size.z);
  blocks.fill(1, 0, size.x * size.z * 4);
  return { size, palette: [GROUND_AIR, 'minecraft:netherrack'], blocks };
}

function frame(area: TryItArea, min: BlockPos, axis: PortalAxis, block: string): void {
  const state = area.source.catalogue.normalise({ name: block, properties: {} }) as BlockState;
  for (let right = -1; right <= 2; right += 1) {
    for (let up = -1; up <= 3; up += 1) {
      if (right >= 0 && right < 2 && up >= 0 && up < 3) continue;
      const pos =
        axis === 'x'
          ? { x: min.x + right, y: min.y + up, z: min.z }
          : { x: min.x, y: min.y + up, z: min.z + right };
      area.source.world.set(pos, state);
    }
  }
}

describe('portal travel in the view (B1169)', () => {
  it("goes to vanilla's Nether after 82 ticks, shows where, and Back gives the same blocks", async () => {
    const area = new TryItArea({ files: toSimFiles(demoOutputs()), target: TARGET });
    const asked: { dimension: string; preset?: string; centre: { x: number; z: number } }[] = [];
    const land: TravelLand = {
      sources: [],
      seed: '5',
      apply: async (choice) => {
        asked.push({
          dimension: choice.world.source.dimension,
          ...('preset' in choice.world.source ? { preset: choice.world.source.preset } : {}),
          centre: choice.centre,
        });
        area.loadGround('flat', stoneFloor(area), 'The Nether');
      },
    };
    const stop = followTravel(area, {
      land: () => land,
      vanilla: (folder, id) => VANILLA[folder]?.[id] as never,
    });
    render(<TravelBar area={area} onChanged={() => {}} />);
    expect(screen.queryByTestId('tryit-travel-bar')).toBeNull();

    // An obsidian frame on the floor, lit with flint and steel; a chest beside it.
    const min = { x: 10, y: 1, z: 10 };
    frame(area, min, 'x', 'minecraft:obsidian');
    const chest = { x: 4, y: 0, z: 4 };
    area.source.world.set(
      chest,
      area.source.catalogue.normalise({ name: 'minecraft:chest', properties: {} }),
    );
    area.source.world.setBlockEntity(chest, { Items: [{ id: 'minecraft:apple', count: 3 }] });
    expect(
      area.source.travel.useIgniter({ pos: { x: 10, y: 0, z: 10 }, face: 'up', item: FLINT }),
    ).toBe(true);
    const left = keepBlocks(area.source.world);

    area.source.player.teleport({ x: 11, y: 1, z: 10.5 });
    act(() => {
      for (let i = 0; i < 81; i += 1) area.source.tick();
    });
    expect(asked).toEqual([]);
    expect(screen.getByTestId('tryit-travel-waiting').textContent).toContain(
      'In creative it is at once.',
    );
    act(() => {
      area.source.tick();
    });
    await waitFor(() => expect(screen.getByTestId('tryit-travel-where')).toBeTruthy());
    expect(asked).toEqual([
      { dimension: 'minecraft:the_nether', preset: PRESET, centre: { x: 1, z: 1 } },
    ]);
    expect(screen.getByTestId('tryit-travel-where').textContent).toBe(
      'You are in the Nether (a window of it).',
    );
    expect(area.source.travel.dimension).toBe('minecraft:the_nether');
    // The exit portal of obsidian stands where the player arrived.
    const at = area.source.player.position;
    expect(area.source.world.get({ x: Math.floor(at.x), y: at.y, z: Math.floor(at.z) })?.name).toBe(
      'minecraft:nether_portal',
    );

    fireEvent.click(screen.getByTestId('tryit-travel-back'));
    await waitFor(() => expect(screen.queryByTestId('tryit-travel-where')).toBeNull());
    expect(keepBlocks(area.source.world)).toEqual(left);
    expect(area.source.travel.dimension).toBe('minecraft:overworld');
    expect(area.source.player.position).toEqual({ x: 11, y: 1, z: 10.5 });
    stop();
    area.dispose();
  });

  it('says why when a destination has no land to make', async () => {
    const area = new TryItArea({ files: toSimFiles(demoOutputs()), target: TARGET });
    const stop = followTravel(area, { vanilla: (folder, id) => VANILLA[folder]?.[id] as never });
    frame(area, { x: 10, y: 1, z: 10 }, 'x', 'minecraft:obsidian');
    area.source.travel.useIgniter({ pos: { x: 10, y: 0, z: 10 }, face: 'up', item: FLINT });
    area.source.player.teleport({ x: 11, y: 1, z: 10.5 });
    for (let i = 0; i < 82; i += 1) area.source.tick();
    render(<TravelBar area={area} onChanged={() => {}} />);
    // No land maker and no generated land before: the area's own words say why.
    await waitFor(() =>
      expect(screen.getByTestId('tryit-travel-line').textContent).toBe(
        'Could not travel to the Nether: This test area has made no generated land to travel to. ' +
          'Choose My world generation as the ground once; portals then make their land the same way.',
      ),
    );
    expect(area.source.travel.dimension).toBe('minecraft:overworld');
    stop();
    expect(travelOf(area)).toBeUndefined();
    area.dispose();
  });
});
