/**
 * **Put it in my world**'s model and its bridge to Play (B1129; ADR 0145 D11, A1, A3, A8): the
 * turned box and mesh against `@msm/buildings`' own turning, the function and the line, the
 * parts, the land and the map to read, the chunks marked, and the choice of way for every state
 * of the world and of Play.
 */
import { turnBlockPos, turnPoint } from '@msm/buildings';
import { describe, expect, it, vi } from 'vitest';
import {
  buildFunctionId,
  buildingLine,
  buildingSeconds,
  chooseWays,
  chunkMarks,
  chunksUnder,
  GROUND_BLOCKS_MAX,
  gameLine,
  groundBox,
  heightRange,
  heightsArea,
  isPlayWorld,
  type PlaySeen,
  partsOf,
  placedBox,
  replacesWords,
  type Turns,
  turnedSize,
  turnPiece,
  turnPos,
} from '../../../src/renderer/src/copybuilding/place/place-model';
import {
  type PlayBridge,
  playBridge,
  runInGame,
} from '../../../src/renderer/src/copybuilding/place/play-bridge';
import type {
  CopyBuildingMeshPiece,
  CopyBuildingPlaceAnswer,
  CopyBuildingVec3,
  CopyBuildingWorld,
} from '../../../src/shared/copy-building';

const TURNS: Turns[] = [0, 1, 2, 3];

describe('turning', () => {
  it('turns a block as main and the functions turn it', () => {
    const size: CopyBuildingVec3 = [5, 3, 9];
    for (const turns of TURNS) {
      for (const pos of [
        [0, 0, 0],
        [4, 2, 8],
        [2, 1, 3],
        [0, 0, 8],
      ] as CopyBuildingVec3[]) {
        expect(turnPos(pos, size, turns)).toEqual(turnBlockPos(pos, size, { turns }));
      }
      expect(turnedSize(size, turns)).toEqual(turns % 2 === 1 ? [9, 3, 5] : [5, 3, 9]);
    }
  });

  it('puts the origin block on the spot', () => {
    for (const turns of TURNS) {
      const box = placedBox([100, 64, -20], [2, 0, 4], [5, 3, 9], turns);
      const landed = turnBlockPos([2, 0, 4], [5, 3, 9], { turns });
      expect(box.at.map((v, i) => v + (landed[i] as number))).toEqual([100, 64, -20]);
    }
  });

  it('turns a meshed piece with the building, corner by corner', () => {
    const size: CopyBuildingVec3 = [40, 10, 20];
    const piece: CopyBuildingMeshPiece = {
      index: 1,
      offset: [32, 0, 0],
      size: [8, 10, 20],
      quads: 1,
      // One quad's corners in sixteenths of the piece.
      positions: new Int16Array([0, 0, 0, 16, 0, 0, 16, 16, 48, 128, 160, 320]),
      colours: new Uint8Array(16),
    };
    for (const turns of TURNS) {
      const out = turnPiece(piece, size, turns);
      expect(out.size).toEqual(turnedSize(piece.size, turns));
      for (let at = 0; at < 12; at += 3) {
        const before = [0, 1, 2].map(
          (axis) => (piece.offset[axis] as number) + (piece.positions[at + axis] as number) / 16,
        ) as CopyBuildingVec3;
        const after = [0, 1, 2].map(
          (axis) => (out.offset[axis] as number) + (out.positions[at + axis] as number) / 16,
        );
        expect(after).toEqual(turnPoint(before, size, { turns }));
      }
      // The turned piece stays inside the turned box.
      const box = turnedSize(size, turns);
      for (let axis = 0; axis < 3; axis += 1) {
        expect(out.offset[axis]).toBeGreaterThanOrEqual(0);
        expect((out.offset[axis] as number) + (out.size[axis] as number)).toBeLessThanOrEqual(
          box[axis] as number,
        );
      }
    }
  });
});

describe('the function, the line and the time', () => {
  it('names the building function of each turn', () => {
    expect(buildFunctionId('demo:town/castle', 0)).toBe('demo:build/town/castle');
    expect(buildFunctionId('demo:castle', 1)).toBe('demo:build/castle/turned_90');
    expect(buildFunctionId('demo:castle', 2)).toBe('demo:build/castle/turned_180');
    expect(buildFunctionId('demo:castle', 3)).toBe('demo:build/castle/turned_270');
    expect(gameLine('demo:build/castle', 'minecraft:the_nether', [1, -2, 3])).toBe(
      'execute in minecraft:the_nether positioned 1 -2 3 run function demo:build/castle',
    );
  });

  it('counts parts as the lowering cuts them and says how long the rest takes', () => {
    expect(partsOf([], 50_000)).toBe(0);
    expect(partsOf([32_768], 50_000)).toBe(1);
    expect(partsOf([30_000, 20_000, 1], 50_000)).toBe(2);
    expect(partsOf([60_000, 10, 10], 50_000)).toBe(2);
    // No budget known: a part a piece.
    expect(partsOf([5, 5, 5], 0)).toBe(3);
    // The entry only keeps the spot and a last step tidies up: n + 2 steps a tick apart (B1130b).
    expect(buildingSeconds(1)).toBe(1);
    expect(buildingSeconds(2)).toBe(2);
    expect(buildingSeconds(9)).toBe(6);
    expect(buildingLine(1, [1, 2, 3])).toBe('Building at 1 2 3: it appears in a moment.');
    expect(buildingLine(9, [1, 2, 3])).toBe('Building at 1 2 3: about 6 seconds.');
  });
});

describe('the land and the map', () => {
  const box = { at: [10, 60, -40] as CopyBuildingVec3, size: [40, 20, 20] as CopyBuildingVec3 };

  it('reads the map around the box, within main’s radius', () => {
    expect(heightsArea(box, 256)).toEqual({ centre: { x: 30, z: -30 }, radius: 36 });
    expect(heightsArea({ at: [0, 0, 0], size: [512, 1, 512] }, 256).radius).toBe(256);
    expect(heightRange(new Int16Array([-32768, 70, 64, 90]))).toEqual({ min: 64, max: 90 });
    expect(heightRange(new Int16Array([-32768]))).toBeNull();
  });

  it('reads the box and 16 blocks around it, from below the lowest column to the top', () => {
    const area = groundBox(box, { min: 50, max: 100 });
    expect(area.from[0]).toBe(-6);
    expect(area.to[0]).toBe(65);
    expect(area.from[2]).toBe(-56);
    expect(area.to[2]).toBe(-5);
    expect(area.to[1]).toBe(100);
    expect(area.from[1]).toBe(2);
    // A wide box reads a thinner layer, so the land stays under the reader's limit.
    const wide = groundBox({ at: [0, 64, 0], size: [400, 30, 400] }, { min: 60, max: 70 });
    const columns = (wide.to[0] - wide.from[0] + 1) * (wide.to[2] - wide.from[2] + 1);
    expect(columns * (60 - wide.from[1])).toBeLessThanOrEqual(GROUND_BLOCKS_MAX);
    expect(wide.to[1] - wide.from[1]).toBeLessThan(384);
  });

  it('marks the chunks under the building that refuse a straight write', () => {
    expect(chunksUnder({ at: [-1, 0, 15], size: [2, 1, 2] })).toEqual([
      { x: -1, z: 0 },
      { x: 0, z: 0 },
      { x: -1, z: 1 },
      { x: 0, z: 1 },
    ]);
    const map = {
      chunks: {
        x: -1,
        z: 0,
        countX: 2,
        countZ: 2,
        states: ['ok', 'missing', 'not_full', 'old_version'] as const,
      },
    };
    const under = { at: [-1, 0, 15] as CopyBuildingVec3, size: [2, 1, 2] as CopyBuildingVec3 };
    expect(
      chunkMarks(under, { chunks: { ...map.chunks, states: [...map.chunks.states] } }, null),
    ).toEqual([
      { x: 0, z: 0, reason: 'missing' },
      { x: -1, z: 1, reason: 'not_full' },
      { x: 0, z: 1, reason: 'old_version' },
    ]);
    const refused: CopyBuildingPlaceAnswer = {
      ok: false,
      reason: 'chunks',
      message:
        'This land is not finished yet (chunk 0, 0). Walk there in the game once, or use In the game.',
      chunks: [{ x: 0, z: 0, reason: 'not_full' }],
    };
    expect(chunkMarks(under, null, refused)).toEqual([{ x: 0, z: 0, reason: 'not_full' }]);
  });
});

const WORLD: CopyBuildingWorld = {
  id: 'msm-play/msm-test-demo',
  name: 'MCSuperMods test world',
  folder: 'msm-test-demo',
  gameFolder: { id: 'msm-play', name: 'MCSuperMods Test (26.3)' },
  lastPlayed: null,
  versionName: null,
  dataVersion: 4440,
  readable: true,
};

function playSeen(patch: Partial<PlaySeen> = {}): PlaySeen {
  return {
    targetId: 'mc-26.3',
    mcVersion: '26.3',
    instanceName: 'MCSuperMods Test (26.3)',
    instance: 'ready',
    gameDir: '/instances/x/minecraft',
    state: 'in-test-world',
    testWorld: 'msm-test-demo',
    world: 'msm-test-demo',
    seed: null,
    handled: null,
    canReload: true,
    restartNeeded: [],
    label: 'In the test world',
    busy: null,
    progress: null,
    ...patch,
  } as PlaySeen;
}

describe('Play’s world', () => {
  it('knows the world Play has open, in the managed instance only', () => {
    expect(isPlayWorld(WORLD, playSeen())).toBe(true);
    expect(isPlayWorld(WORLD, playSeen({ world: null }))).toBe(false);
    expect(isPlayWorld(WORLD, playSeen({ world: 'other' }))).toBe(false);
    expect(isPlayWorld(WORLD, null)).toBe(false);
    // Discovery listed the instance under its own name.
    const listed = { ...WORLD, gameFolder: { id: 'prism-x', name: 'MCSuperMods Test (26.3)' } };
    expect(isPlayWorld(listed, playSeen())).toBe(true);
    // The same folder name in another game folder is not Play's.
    const other = { ...WORLD, gameFolder: { id: 'official', name: 'Minecraft' } };
    expect(isPlayWorld(other, playSeen())).toBe(false);
  });
});

describe('the way', () => {
  const passed: CopyBuildingPlaceAnswer = {
    ok: true,
    checked: true,
    at: [0, 0, 0],
    size: [1, 1, 1],
    replaces: { blocks: 3, blockEntities: 1, containersWithItems: 1, byBlock: [] },
  };
  const base = { inProject: true, playHere: false, canRun: false };

  it('offers Straight into the save only when Minecraft is closed and every chunk passed', () => {
    const closed = chooseWays({ ...base, open: 'closed', check: passed });
    expect(closed.save).not.toBeNull();
    expect(closed.game?.via).toBe('pack');
    expect(closed.chosen).toBe('game');
    expect(closed.saveRefused).toBeNull();

    const open = chooseWays({
      ...base,
      open: 'open',
      check: { ok: false, reason: 'open', message: 'Close Minecraft first.' },
    });
    expect(open.save).toBeNull();
    expect(open.saveRefused).toBe('Close Minecraft first.');
    expect(open.game?.sentence).toContain('type /reload first');

    const unknown = chooseWays({
      ...base,
      open: 'unknown',
      check: { ok: false, reason: 'cannot_tell', message: 'MCSuperMods cannot tell.' },
    });
    expect(unknown.save).toBeNull();
    expect(unknown.saveRefused).toBe('MCSuperMods cannot tell.');
    expect(unknown.game?.via).toBe('pack');

    for (const reason of ['chunks', 'other_data_version'] as const) {
      const refused = chooseWays({
        ...base,
        open: 'closed',
        check: { ok: false, reason, message: `refused: ${reason}` },
      });
      expect(refused.save).toBeNull();
      expect(refused.saveRefused).toBe(`refused: ${reason}`);
      expect(refused.chosen).toBe('game');
    }

    // Still asking: neither way of the save, nothing refused yet.
    const asking = chooseWays({ ...base, open: null, check: null });
    expect(asking.save).toBeNull();
    expect(asking.saveRefused).toBeNull();
    // A check that passed while the world was closed does not count once it is open.
    expect(chooseWays({ ...base, open: 'open', check: passed }).save).toBeNull();
  });

  it('asks Play when Play has the world open and can be asked, else gives the line', () => {
    expect(
      chooseWays({ ...base, open: 'open', check: null, playHere: true, canRun: true }).game?.via,
    ).toBe('play');
    // Main cannot ask Play yet: the line only, since the mod already holds the function.
    expect(chooseWays({ ...base, open: 'open', check: null, playHere: true }).game?.via).toBe(
      'line',
    );
  });

  it('needs the building in the mod for In the game', () => {
    const copy = chooseWays({ ...base, inProject: false, open: 'closed', check: passed });
    expect(copy.game).toBeNull();
    expect(copy.gameRefused).toContain('Add it to your mod first');
    expect(copy.chosen).toBe('save');
    expect(chooseWays({ ...base, inProject: false, open: 'open', check: null }).chosen).toBeNull();
  });

  it('says what it replaces, containers first', () => {
    expect(replacesWords(passed)).toEqual([
      'It replaces 3 blocks of the world.',
      'Containers with items in, items and all: 1.',
    ]);
    expect(replacesWords(null)).toEqual([]);
  });
});

describe('In the game through Play', () => {
  const input = {
    targetId: 'mc-26.3',
    function: 'demo:build/castle',
    dimension: 'minecraft:overworld',
    position: [1, 2, 3] as CopyBuildingVec3,
  };

  function bridgeWith(answers: (seq: number) => PlaySeen['handled'] | 'never') {
    const listeners = new Set<(status: PlaySeen) => void>();
    let handled: PlaySeen['handled'] = null;
    const bridge: PlayBridge = {
      status: vi.fn(async () => playSeen({ handled })),
      onStatus: (listener) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
      runFunction: vi.fn(async () => {
        const seq = 7;
        setTimeout(() => {
          const answer = answers(seq);
          if (answer === 'never') return;
          handled = answer;
          for (const listener of listeners) listener(playSeen({ handled }));
        }, 5);
        return { seq };
      }),
    };
    return { bridge, listeners };
  }

  it('waits for the game’s answer: started, refused, or none in time', async () => {
    const started = bridgeWith((seq) => ({ seq, ok: true, result: 'started' }));
    expect(await runInGame(started.bridge, input, 2_000, 10)).toEqual({ type: 'started' });
    expect(started.bridge.runFunction).toHaveBeenCalledWith(input);
    expect(started.listeners.size).toBe(0);

    const refused = bridgeWith((seq) => ({
      seq,
      ok: false,
      message:
        'This world does not have the function demo:build/castle yet. Press Reload, then try again.',
    }));
    expect(await runInGame(refused.bridge, input, 2_000, 10)).toEqual({
      type: 'refused',
      message:
        'This world does not have the function demo:build/castle yet. Press Reload, then try again.',
    });

    // A runtime of 1.5.28 or older never answers.
    const old = bridgeWith(() => 'never');
    expect(await runInGame(old.bridge, input, 60, 10)).toEqual({ type: 'no_answer' });

    // Another request was answered after it: this one was passed over.
    const passed = bridgeWith((seq) => ({ seq: seq + 1, ok: true }));
    expect(await runInGame(passed.bridge, input, 2_000, 10)).toEqual({ type: 'no_answer' });
  });

  it('offers runFunction only when main does', async () => {
    const play = {
      status: vi.fn(async () => playSeen()),
      onStatus: vi.fn(() => () => {}),
      play: vi.fn(),
      reload: vi.fn(),
      restart: vi.fn(),
      newWorld: vi.fn(),
    };
    const without = playBridge(play as never);
    expect(without?.runFunction).toBeUndefined();
    await expect(runInGame(without as PlayBridge, input)).rejects.toThrow();
    const runFunction = vi.fn(async () => ({ seq: 3 }));
    const withRun = playBridge({ ...play, runFunction } as never);
    await withRun?.runFunction?.(input);
    expect(runFunction).toHaveBeenCalledWith(input);
    expect(playBridge(undefined)).toBeNull();
  });
});
