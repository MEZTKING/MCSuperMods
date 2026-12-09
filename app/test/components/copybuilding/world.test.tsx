// @vitest-environment happy-dom
/**
 * From one of my worlds over a stand-in main (B1126; ADR 0145 D4): a world and its dimension, the
 * box around where the player stood, the map read around it, D9's limits said before the read,
 * **Choose a world folder…** for a server's world, and the box read into a copy with its report.
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CopyClient } from '../../../src/renderer/src/copybuilding/client';
import type { SourceResult } from '../../../src/renderer/src/copybuilding/sources';
import FromWorld from '../../../src/renderer/src/copybuilding/world/FromWorld';
import type {
  CopyBuildingCopyInfo,
  CopyBuildingPlatform,
  CopyBuildingReadHeightsRequest,
  CopyBuildingWorld,
  CopyBuildingWorldDetail,
} from '../../../src/shared/copy-building';
import type { MsmBridge, PlayStatus } from '../../../src/shared/platform';

afterEach(cleanup);
beforeEach(() => window.localStorage.clear());

const HOME: CopyBuildingWorld = {
  id: 'official/Home',
  name: 'Home',
  folder: 'Home',
  gameFolder: { id: 'official', name: 'Minecraft' },
  lastPlayed: '2026-12-01T10:00:00.000Z',
  versionName: '26.3',
  dataVersion: 5000,
  readable: true,
};
const OLD: CopyBuildingWorld = {
  ...HOME,
  id: 'official/Old',
  name: 'Old',
  folder: 'Old',
  versionName: '1.16.5',
  dataVersion: 2586,
  readable: false,
};
const SERVER: CopyBuildingWorld = {
  ...HOME,
  id: 'folder:0/world',
  name: 'Server world',
  folder: 'world',
  gameFolder: null,
};
const detail = (world: CopyBuildingWorld, over: Partial<CopyBuildingWorldDetail> = {}) => ({
  ...world,
  dimensions: ['minecraft:overworld', 'minecraft:the_nether', 'minecraft:the_end'],
  player: { dimension: 'minecraft:the_nether', pos: [100, 70, -40] as [number, number, number] },
  spawn: null,
  open: 'closed' as const,
  placed: [],
  ...over,
});

const COPY: CopyBuildingCopyInfo = {
  id: 'copy-1',
  name: 'Home',
  source: {
    type: 'world',
    world_name: 'Home',
    dimension: 'minecraft:the_nether',
    from: [84, 69, -56],
    to: [115, 100, -25],
  },
  size: [32, 32, 32],
  origin: [16, 0, 16],
  stats: {
    size: [32, 32, 32],
    blocks: 900,
    pieces: 1,
    states: 4,
    blockEntities: 2,
    entities: 0,
    byBlock: [],
  },
  replaced: [],
  droppedBlockEntities: 0,
  dataVersion: 5000,
  problems: [],
} as unknown as CopyBuildingCopyInfo;

function stand() {
  const heights: CopyBuildingReadHeightsRequest[] = [];
  const platform = {
    listWorldBox: vi.fn(async (request: { world?: string; chooseFolder?: boolean }) => {
      if (request.chooseFolder === true) {
        return {
          worlds: [HOME, OLD, SERVER],
          chosen: SERVER.id,
          detail: detail(SERVER, { player: null }),
        };
      }
      if (request.world === HOME.id) return { worlds: [HOME, OLD, SERVER], detail: detail(HOME) };
      if (request.world === SERVER.id) {
        return { worlds: [HOME, OLD, SERVER], detail: detail(SERVER, { player: null }) };
      }
      return { worlds: [HOME, OLD, SERVER] };
    }),
    readHeights: vi.fn(async (request: CopyBuildingReadHeightsRequest) => {
      heights.push(request);
      const cx = (request.centre.x - request.radius) >> 4;
      const cz = (request.centre.z - request.radius) >> 4;
      const count = ((request.centre.x + request.radius) >> 4) - cx + 1;
      const size = { x: count * 16, z: count * 16 };
      return {
        ok: true as const,
        origin: { x: cx * 16, z: cz * 16 },
        size,
        heights: new Int16Array(size.x * size.z),
        colours: new Uint8Array(size.x * size.z * 3),
        coloured: false,
        chunks: {
          x: cx,
          z: cz,
          countX: count,
          countZ: count,
          states: Array(count * count).fill('ok'),
        },
      };
    }),
    readWorldBox: vi.fn(async () => ({
      ok: true as const,
      copy: COPY,
      report: {
        origin: [84, 69, -56] as [number, number, number],
        chunks: { read: 9, missing: 1, notFull: 0 },
        entitiesLeft: 3,
        dataVersions: { oldest: 5000, newest: 5000 },
      },
    })),
    cancel: vi.fn(async () => {}),
  };
  const client = new CopyClient(
    platform as unknown as CopyBuildingPlatform,
    'mc-26.3',
    undefined,
    's-1',
  );
  return { platform, client, heights };
}

describe('From one of my worlds', () => {
  it('copies a box around where the player stood, the map following it', async () => {
    const user = userEvent.setup();
    const { platform, client, heights } = stand();
    const onCopy = vi.fn<(result: SourceResult) => void>();
    render(<FromWorld client={client} onCopy={onCopy} />);

    const select = await screen.findByTestId('copy-building-world-select');
    await waitFor(() => expect(select.textContent).toContain('Old, 1.16.5 (too old)'));
    expect(
      screen.getByText(/Worlds marked too old: Open this world in Minecraft 1.18 or newer once/),
    ).toBeTruthy();
    // A folder chosen in another project, or never, is not offered.
    expect(select.textContent).not.toContain('Server world');
    fireEvent.change(select, { target: { value: HOME.id } });

    await user.click(await screen.findByTestId('copy-building-where-i-stood'));
    expect(screen.getByTestId('copy-building-dimension')).toHaveProperty(
      'value',
      'minecraft:the_nether',
    );
    expect(screen.getByTestId('copy-building-spot-0')).toHaveProperty('value', '100');
    expect(screen.getByTestId('copy-building-world-size').textContent).toContain(
      '32 × 32 × 32 blocks (wide, high, deep): 32,768 places in 9 chunks.',
    );
    await waitFor(() => expect(heights.at(-1)?.centre).toEqual({ x: 100, z: -40 }));
    expect(heights.at(-1)).toMatchObject({
      world: HOME.id,
      dimension: 'minecraft:the_nether',
      radius: 64,
    });
    await screen.findByTestId('copy-building-heights-map');

    await user.click(screen.getByTestId('copy-building-read-box'));
    expect(platform.readWorldBox).toHaveBeenCalledWith(
      expect.objectContaining({
        session: 's-1',
        world: HOME.id,
        dimension: 'minecraft:the_nether',
        from: [84, 69, -56],
        to: [115, 100, -25],
      }),
    );
    await waitFor(() => expect(onCopy).toHaveBeenCalledTimes(1));
    const result = onCopy.mock.calls[0]?.[0] as SourceResult;
    expect(result.copy).toBe(COPY);
    cleanup();
    render(<div>{result.panel?.(() => {})}</div>);
    const report = screen.getByTestId('copy-building-world-report').textContent ?? '';
    expect(report).toContain('Copied from Home, The Nether, at 84 69 -56 (9 chunks read).');
    expect(report).toContain('Never made, so empty: 1 chunk.');
    expect(report).toContain('3 mobs and dropped items were left behind.');
  });

  it('says D9’s limit before the read and offers no read past it', async () => {
    const user = userEvent.setup();
    const { client } = stand();
    render(<FromWorld client={client} onCopy={() => {}} />);
    const select = await screen.findByTestId('copy-building-world-select');
    await waitFor(() => expect(select.textContent).toContain('Home'));
    fireEvent.change(select, { target: { value: HOME.id } });
    const wide = await screen.findByTestId('copy-building-size-0');
    await user.clear(wide);
    await user.type(wide, '600');
    expect(screen.getByText(/A copy can be at most 512 by 384 by 512 blocks/)).toBeTruthy();
    expect(screen.queryByTestId('copy-building-read-box')).toBeNull();
  });

  it('offers Where I am standing now only while Play has the chosen world open', async () => {
    const user = userEvent.setup();
    const PLAY: CopyBuildingWorld = {
      ...HOME,
      id: 'msm-play/msm-test-ruby',
      name: 'msm-test-ruby',
      folder: 'msm-test-ruby',
      gameFolder: { id: 'msm-play', name: 'MCSuperMods Test (26.3)' },
    };
    const { platform, client } = stand();
    platform.listWorldBox.mockImplementation(async (request: { world?: string }) =>
      request.world === PLAY.id
        ? { worlds: [HOME, PLAY], detail: detail(PLAY) }
        : request.world === HOME.id
          ? { worlds: [HOME, PLAY], detail: detail(HOME) }
          : { worlds: [HOME, PLAY] },
    );
    const listeners = new Set<(status: PlayStatus) => void>();
    const status = (over: Partial<Record<keyof PlayStatus, unknown>>): PlayStatus =>
      ({
        targetId: 'mc-26.3',
        instanceName: 'MCSuperMods Test (26.3)',
        world: 'msm-test-ruby',
        player: { dimension: 'minecraft:the_end', x: 10.7, y: 64.2, z: -3.5 },
        ...over,
      }) as PlayStatus;
    const play = {
      status: vi.fn(async () => status({})),
      onStatus: (listener: (status: PlayStatus) => void) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
    };
    const saved = window.msm;
    window.msm = { play } as unknown as MsmBridge;
    try {
      render(<FromWorld client={client} onCopy={() => {}} />);
      const select = await screen.findByTestId('copy-building-world-select');
      await waitFor(() => expect(select.textContent).toContain('msm-test-ruby'));
      fireEvent.change(select, { target: { value: HOME.id } });
      await screen.findByTestId('copy-building-where-i-stood');
      expect(play.status).toHaveBeenCalledWith('mc-26.3');
      // Another world than Play's: no button.
      expect(screen.queryByTestId('copy-building-standing')).toBeNull();

      fireEvent.change(select, { target: { value: PLAY.id } });
      await user.click(await screen.findByTestId('copy-building-standing'));
      expect(screen.getByTestId('copy-building-dimension')).toHaveProperty(
        'value',
        'minecraft:the_end',
      );
      expect(
        [0, 1, 2].map(
          (axis) => (screen.getByTestId(`copy-building-spot-${axis}`) as HTMLInputElement).value,
        ),
      ).toEqual(['10', '64', '-4']);

      // The game left the world: the button goes.
      for (const listener of listeners) listener(status({ world: null, player: undefined }));
      await waitFor(() => expect(screen.queryByTestId('copy-building-standing')).toBeNull());
      // Another project's target is not this one's.
      for (const listener of listeners) listener(status({ targetId: 'mc-26.4' }));
      expect(screen.queryByTestId('copy-building-standing')).toBeNull();
    } finally {
      window.msm = saved;
    }
  });

  it('chooses a server’s world folder, remembered for this project', async () => {
    const user = userEvent.setup();
    const { client, platform } = stand();
    const { unmount } = render(<FromWorld client={client} onCopy={() => {}} />);
    await user.click(await screen.findByTestId('copy-building-choose-folder'));
    expect(platform.listWorldBox).toHaveBeenCalledWith({ targetId: 'mc-26.3', chooseFolder: true });
    const select = screen.getByTestId('copy-building-world-select');
    await waitFor(() => expect(select).toHaveProperty('value', SERVER.id));
    expect(screen.getByTestId('copy-building-where-i-stood')).toHaveProperty('disabled', true);
    expect(screen.getByTestId('copy-building-dimension').textContent).toContain('The End');

    // Opened again in the same project: the folder is still there and chosen.
    unmount();
    render(<FromWorld client={client} onCopy={() => {}} />);
    await waitFor(() =>
      expect(screen.getByTestId('copy-building-world-select')).toHaveProperty('value', SERVER.id),
    );
  });
});
