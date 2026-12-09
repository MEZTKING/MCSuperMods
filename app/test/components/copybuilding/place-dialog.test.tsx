// @vitest-environment happy-dom
/**
 * **Put it in my world** over a stand-in main and Play (B1129; ADR 0145 D11, A1, A8): the world
 * and the spot from the save, the land read again when the spot rests, the turned function and
 * the line, Straight into the save with its backup and Take it back out, Play's `run_function`,
 * and every refusal shown in main's words.
 */
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { placeBuildingOf } from '../../../src/renderer/src/copybuilding/place/Host';
import PutInWorld, {
  type PlaceBuilding,
  type PutInWorldProps,
} from '../../../src/renderer/src/copybuilding/place/PutInWorld';
import type { PlaySeen } from '../../../src/renderer/src/copybuilding/place/place-model';
import type { PlayBridge } from '../../../src/renderer/src/copybuilding/place/play-bridge';
import type {
  CopyBuildingPlaceRequest,
  CopyBuildingPlatform,
  CopyBuildingWorld,
  CopyBuildingWorldDetail,
} from '../../../src/shared/copy-building';

afterEach(cleanup);

const WORLD: CopyBuildingWorld = {
  id: 'official/Home',
  name: 'Home',
  folder: 'Home',
  gameFolder: { id: 'official', name: 'Minecraft' },
  lastPlayed: null,
  versionName: '26.3',
  dataVersion: 4440,
  readable: true,
};

const PLAY_WORLD: CopyBuildingWorld = {
  ...WORLD,
  id: 'msm-play/msm-test-demo',
  name: 'Test world',
  folder: 'msm-test-demo',
  gameFolder: { id: 'msm-play', name: 'MCSuperMods Test (26.3)' },
};

const piece = new TextEncoder().encode('{"size":[3,2,3],"blocks":[]}');
const BUILDING: PlaceBuilding = {
  id: 'demo:castle',
  name: 'castle',
  size: [3, 2, 5],
  origin: [1, 0, 2],
  what: { type: 'pieces', size: [3, 2, 5], pieces: [{ key: 'k1', offset: [0, 0, 0] }] },
  entries: [30_000, 30_000],
  pieceData: () => piece,
};

function stand(open: CopyBuildingWorldDetail['open'], worlds = [WORLD]) {
  const places: CopyBuildingPlaceRequest[] = [];
  const platform = {
    listWorldBox: vi.fn(async (request: { world?: string }) => ({
      worlds,
      ...(request.world === undefined
        ? {}
        : {
            detail: {
              ...(worlds.find((world) => world.id === request.world) as CopyBuildingWorld),
              dimensions: ['minecraft:overworld', 'minecraft:the_nether'],
              player: { dimension: 'minecraft:overworld', pos: [10.7, 64, -3.2] },
              spawn: null,
              open,
              placed: [],
            } satisfies CopyBuildingWorldDetail,
          }),
    })),
    readHeights: vi.fn(async () => ({
      ok: true as const,
      origin: { x: -10, z: -20 },
      size: { x: 40, z: 40 },
      heights: new Int16Array(1600).fill(63),
      colours: new Uint8Array(4800).fill(120),
      coloured: true,
      chunks: { x: -1, z: -2, countX: 3, countZ: 3, states: Array(9).fill('ok') },
    })),
    readWorldBox: vi.fn(async () => ({
      ok: true as const,
      ground: { id: 'land', size: [37, 60, 39] as [number, number, number], blocks: 10 },
      report: {
        origin: [-7, 15, -21] as [number, number, number],
        chunks: { read: 9, missing: 0, notFull: 0 },
        entitiesLeft: 0,
        dataVersions: null,
      },
    })),
    mesh: vi.fn(async () => ({
      ok: true as const,
      size: [3, 2, 5] as [number, number, number],
      pieces: [
        {
          index: 0,
          offset: [0, 0, 0] as [number, number, number],
          size: [3, 2, 5] as [number, number, number],
          quads: 1,
          positions: new Int16Array(12),
          colours: new Uint8Array(16),
        },
      ],
      next: null,
      total: { pieces: 1, quads: 1, blocks: 10 },
      coloured: true,
    })),
    placeInSave: vi.fn(async (request: CopyBuildingPlaceRequest) => {
      places.push(request);
      if (open !== 'closed') {
        return {
          ok: false as const,
          reason: open === 'open' ? ('open' as const) : ('cannot_tell' as const),
          message: open === 'open' ? 'Close Minecraft first.' : 'MCSuperMods cannot tell.',
        };
      }
      if (request.check === true) {
        return {
          ok: true as const,
          checked: true as const,
          at: [9, 64, -6] as [number, number, number],
          size: [5, 2, 3] as [number, number, number],
          replaces: {
            blocks: 12,
            blockEntities: 1,
            containersWithItems: 1,
            byBlock: [{ block: 'minecraft:grass_block', count: 12 }],
          },
        };
      }
      return {
        ok: true as const,
        checked: false as const,
        at: [9, 64, -6] as [number, number, number],
        size: [5, 2, 3] as [number, number, number],
        blocks: 30,
        backup: {
          path: '/b/x.zip',
          fileName: '2026-12-09_10-00-00.zip',
          location: 'l',
          worldDir: 'Home',
        },
        placed: 'placed-2026-12-09_10-00-00',
      };
    }),
    takeBackOut: vi.fn(async () => ({
      ok: true as const,
      backup: {
        path: '/b/y.zip',
        fileName: '2026-12-09_10-01-00.zip',
        location: 'l',
        worldDir: 'Home',
      },
      blocks: 30,
    })),
    installForGame: vi.fn(async (request: { run?: { function: string } }) => ({
      ok: true as const,
      path: '/saves/Home/datapacks/demo.zip',
      backup: null,
      line: `execute in minecraft:overworld positioned 10 64 -4 run function ${request.run?.function}`,
    })),
    cancel: vi.fn(async () => {}),
  };
  return { platform, places };
}

function renderIt(
  platform: ReturnType<typeof stand>['platform'],
  play: PlayBridge | null = null,
  pack: PutInWorldProps['pack'] = vi.fn(async () => ({
    fileName: 'demo.zip',
    data: new Uint8Array([1]),
  })),
) {
  const onClose = vi.fn();
  const view = render(
    <PutInWorld
      platform={platform as unknown as CopyBuildingPlatform}
      play={play}
      targetId="mc-26.3"
      entriesPerPart={50_000}
      building={BUILDING}
      pack={pack}
      onClose={onClose}
    />,
  );
  return { view, pack, onClose };
}

describe('Put it in my world', () => {
  it('writes straight into a closed save after its check, and takes it back out', async () => {
    const user = userEvent.setup();
    const { platform, places } = stand('closed');
    const { view } = renderIt(platform);
    // The spot starts where the player stood when the game last saved.
    await waitFor(() =>
      expect((screen.getByTestId('place-spot-x') as HTMLInputElement).value).toBe('10'),
    );
    expect((screen.getByTestId('place-spot-z') as HTMLInputElement).value).toBe('-4');
    // After the spot rests: the map, the check and the land around the spot.
    await waitFor(() => expect(places.some((request) => request.check === true)).toBe(true));
    await screen.findByTestId('place-map');
    await waitFor(() => expect(platform.readWorldBox).toHaveBeenCalled());
    expect(platform.readWorldBox).toHaveBeenCalledWith(expect.objectContaining({ as: 'ground' }));
    expect(places[0]).toMatchObject({
      world: 'official/Home',
      spot: [10, 64, -4],
      origin: [1, 0, 2],
      turns: 0,
      check: true,
      what: { type: 'pieces', pieces: [{ key: 'k1', offset: [0, 0, 0] }] },
    });
    expect(screen.getAllByTestId('place-replaces')[1]?.textContent).toContain('items and all');
    await user.click(screen.getByTestId('place-show-replaces'));
    expect(screen.getByText('grass block (12)')).toBeTruthy();

    // In the game is chosen; the save is offered.
    expect((screen.getByTestId('place-way-game') as HTMLInputElement).checked).toBe(true);
    expect((screen.getByTestId('place-way-save') as HTMLInputElement).disabled).toBe(false);
    await user.click(screen.getByTestId('place-way-save'));
    await user.click(screen.getByTestId('place-put-in'));
    await waitFor(() =>
      expect(screen.getByTestId('place-outcome').textContent).toContain(
        'backed up first as 2026-12-09_10-00-00.zip',
      ),
    );
    expect(places.find((request) => request.check !== true)).toMatchObject({ spot: [10, 64, -4] });

    await user.click(screen.getByTestId('place-take-out'));
    await waitFor(() => expect(platform.takeBackOut).toHaveBeenCalled());
    expect(platform.takeBackOut).toHaveBeenCalledWith(
      expect.objectContaining({ world: 'official/Home', placed: 'placed-2026-12-09_10-00-00' }),
    );
    await waitFor(() =>
      expect(screen.getByTestId('place-outcome').textContent).toContain('Taken back out'),
    );
    view.unmount();
    expect(platform.cancel).toHaveBeenCalledWith(expect.objectContaining({ forget: true }));
  });

  it('gives the turned function’s line in an open world, with the data pack put in first', async () => {
    const user = userEvent.setup();
    const { platform, places } = stand('open');
    const { pack } = renderIt(platform);
    await waitFor(() => expect(places.length).toBeGreaterThan(0));
    await waitFor(() =>
      expect(screen.getByTestId('place-save-sentence').textContent).toBe('Close Minecraft first.'),
    );
    expect((screen.getByTestId('place-way-save') as HTMLInputElement).disabled).toBe(true);
    expect(screen.getByTestId('place-game-sentence').textContent).toContain('type /reload first');

    await user.click(screen.getByTestId('place-turn'));
    await waitFor(() => expect(places.some((request) => request.turns === 1)).toBe(true));
    await user.click(screen.getByTestId('place-put-in'));
    await waitFor(() => expect(platform.installForGame).toHaveBeenCalled());
    expect(pack).toHaveBeenCalled();
    expect(platform.installForGame).toHaveBeenCalledWith(
      expect.objectContaining({
        world: 'official/Home',
        pack: { fileName: 'demo.zip', data: new Uint8Array([1]) },
        run: {
          function: 'demo:build/castle/turned_90',
          dimension: 'minecraft:overworld',
          spot: [10, 64, -4],
        },
      }),
    );
    await waitFor(() =>
      expect(screen.getByTestId('place-line').textContent).toBe(
        '/execute in minecraft:overworld positioned 10 64 -4 run function demo:build/castle/turned_90',
      ),
    );
  });

  it('says why the data pack cannot be made', async () => {
    const user = userEvent.setup();
    const { platform } = stand('unknown');
    renderIt(
      platform,
      null,
      vi.fn(async () => ({ refused: 'This mod needs its mod file in the game.' })),
    );
    await waitFor(() =>
      expect(screen.getByTestId('place-save-sentence').textContent).toBe(
        'MCSuperMods cannot tell.',
      ),
    );
    await user.click(screen.getByTestId('place-put-in'));
    await waitFor(() =>
      expect(screen.getByTestId('copy-building-problems').textContent).toContain(
        'needs its mod file',
      ),
    );
    expect(platform.installForGame).not.toHaveBeenCalled();
  });

  it('asks Play to build it where the player stands now, and says how long the rest takes', async () => {
    const user = userEvent.setup();
    const { platform } = stand('open', [PLAY_WORLD]);
    const listeners = new Set<(status: PlaySeen) => void>();
    const seen = (patch: Partial<PlaySeen> = {}) =>
      ({
        targetId: 'mc-26.3',
        instanceName: 'MCSuperMods Test (26.3)',
        world: 'msm-test-demo',
        handled: null,
        player: { dimension: 'minecraft:the_nether', x: 5.5, y: 70, z: -8.2 },
        ...patch,
      }) as PlaySeen;
    const play: PlayBridge = {
      status: vi.fn(async () => seen()),
      onStatus: (listener) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
      runFunction: vi.fn(async () => {
        setTimeout(() => {
          for (const listener of listeners)
            listener(seen({ handled: { seq: 4, ok: true, result: 'started' } }));
        }, 5);
        return { seq: 4 };
      }),
    };
    renderIt(platform, play);
    await user.click(await screen.findByTestId('place-standing'));
    await waitFor(() =>
      expect((screen.getByTestId('place-spot-x') as HTMLInputElement).value).toBe('5'),
    );
    expect(screen.getByTestId('place-game-sentence').textContent).toContain(
      'Play has this world open',
    );
    await user.click(screen.getByTestId('place-put-in'));
    await waitFor(() =>
      expect(screen.getByTestId('place-outcome').textContent).toBe(
        'Building at 5 70 -9: about 2 seconds.',
      ),
    );
    expect(play.runFunction).toHaveBeenCalledWith({
      targetId: 'mc-26.3',
      function: 'demo:build/castle',
      dimension: 'minecraft:the_nether',
      position: [5, 70, -9],
    });
    expect(platform.installForGame).not.toHaveBeenCalled();
  });
});

describe('a building of the project', () => {
  it('is read with its pieces, entries and a key that changes only with the piece', () => {
    const template = {
      size: [32, 4, 32],
      blocks: [
        [0, 0, 0, 0],
        [1, 0, 0, 0],
      ],
    };
    const elements = [
      {
        id: 'demo:castle',
        kind: 'msm:building',
        data: {
          size: [40, 4, 32],
          origin: [20, 0, 16],
          pieces: [
            { structure: 'demo:castle/piece_0_0_0', offset: [0, 0, 0] },
            { structure: 'demo:castle/piece_1_0_0', offset: [32, 0, 0] },
          ],
        },
      },
      { id: 'demo:castle/piece_0_0_0', kind: 'minecraft:structure_template', data: template },
    ];
    const keyOf = (found: PlaceBuilding | null, n: number) =>
      found?.what.type === 'pieces' ? found.what.pieces[n]?.key : undefined;
    const building = placeBuildingOf(elements, 'demo:castle');
    expect(building).not.toBeNull();
    expect(building?.size).toEqual([40, 4, 32]);
    expect(building?.origin).toEqual([20, 0, 16]);
    expect(building?.entries).toEqual([2, 32 ** 3]);
    expect(
      JSON.parse(new TextDecoder().decode(building?.pieceData?.(keyOf(building, 0) as string))),
    ).toEqual(template);
    // The missing piece has nothing to send.
    expect(building?.pieceData?.(keyOf(building, 1) as string)).toBeUndefined();
    const again = placeBuildingOf(elements, 'demo:castle');
    expect(keyOf(again, 0)).toBe(keyOf(building, 0));
    const edited = placeBuildingOf(
      [elements[0] as never, { ...elements[1], data: { ...template } } as never],
      'demo:castle',
    );
    expect(keyOf(edited, 0)).not.toBe(keyOf(building, 0));
    expect(placeBuildingOf(elements, 'demo:castle/piece_0_0_0')).toBeNull();
  });
});
