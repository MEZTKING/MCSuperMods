import {
  NbtCompound,
  NbtDouble,
  NbtFile,
  NbtFloat,
  NbtInt,
  NbtIntArray,
  NbtList,
  NbtString,
} from 'deepslate/nbt';
import { describe, expect, it } from 'vitest';
import { readLevelSummary } from '../../src/world/level';
import {
  playerFile,
  readPlayerPlace,
  readSinglePlayer,
  singlePlayerOf,
  uuidOfInts,
} from '../../src/world/player';

/** B1156 TQ9's single-player save (both targets alike), shaped as `level-dat.json` shows it. */
const UUID_INTS = [643097539, 353187927, -1541010668, 395748576];
const UUID = '2654e3c3-150d-3857-a426-0b141796a4e0';

function gzip(root: NbtCompound): Uint8Array {
  return new NbtFile('', root, 'gzip', false, undefined).write();
}

function levelDat(options: { singlePlayer?: boolean; embedded?: NbtCompound } = {}): Uint8Array {
  const data = new NbtCompound()
    .set('DataVersion', new NbtInt(5023))
    .set('LevelName', new NbtString('New World'))
    .set(
      'Version',
      new NbtCompound()
        .set('Id', new NbtInt(5023))
        .set('Name', new NbtString('9.9-msm-test'))
        .set('Series', new NbtString('main')),
    )
    .set(
      'spawn',
      new NbtCompound()
        .set('dimension', new NbtString('minecraft:overworld'))
        .set('pitch', new NbtFloat(0))
        .set('pos', new NbtIntArray([5, 100, 7]))
        .set('yaw', new NbtFloat(0)),
    );
  if (options.singlePlayer !== false) data.set('singleplayer_uuid', new NbtIntArray(UUID_INTS));
  if (options.embedded !== undefined) data.set('Player', options.embedded);
  return gzip(new NbtCompound().set('Data', data));
}

function playerCompound(dimension: NbtString | NbtInt = new NbtString('minecraft:the_nether')) {
  return new NbtCompound()
    .set('DataVersion', new NbtInt(5023))
    .set('Dimension', dimension)
    .set(
      'Pos',
      new NbtList([new NbtDouble(10.5), new NbtDouble(25.318608934149392), new NbtDouble(20.5)]),
    )
    .set('Rotation', new NbtList([new NbtFloat(30), new NbtFloat(15)]))
    .set('UUID', new NbtIntArray(UUID_INTS))
    .set('playerGameType', new NbtInt(1))
    .set(
      'respawn',
      new NbtCompound()
        .set('dimension', new NbtString('minecraft:overworld'))
        .set('pos', new NbtIntArray([1, 101, 2])),
    );
}

/** A save in memory, files by their path under `/saves/world`. */
function save(files: Record<string, Uint8Array>) {
  const reads: string[] = [];
  return {
    reads,
    read: async (path: string): Promise<Uint8Array | null> => {
      reads.push(path);
      if (!path.startsWith('/saves/world/')) throw new Error(`outside: ${path}`);
      return files[path.slice('/saves/world/'.length)] ?? null;
    },
  };
}

describe('the single player of a save', () => {
  it('reads the spawn as level-dat.json shows it', () => {
    expect(readLevelSummary(levelDat())?.spawn).toEqual({
      x: 5,
      y: 100,
      z: 7,
      dimension: 'minecraft:overworld',
    });
  });

  it('turns singleplayer_uuid into the player file', () => {
    expect(uuidOfInts(UUID_INTS)).toBe(UUID);
    expect(playerFile(UUID)).toBe(`players/data/${UUID}.dat`);
    expect(singlePlayerOf(levelDat())).toEqual({ kind: 'uuid', uuid: UUID });
  });

  it('reads where the player last stood from players/data/<uuid>.dat', async () => {
    const world = save({
      'level.dat': levelDat(),
      [`players/data/${UUID}.dat`]: gzip(playerCompound()),
    });
    expect(await readSinglePlayer(world.read, '/saves/world/')).toEqual({
      source: 'file',
      uuid: UUID,
      file: `players/data/${UUID}.dat`,
      place: {
        x: 10.5,
        y: 25.318608934149392,
        z: 20.5,
        dimension: 'minecraft:the_nether',
        yaw: 30,
        pitch: 15,
      },
    });
    expect(world.reads).toEqual([
      '/saves/world/level.dat',
      `/saves/world/players/data/${UUID}.dat`,
    ]);
  });

  it('has no single player for a server save (no singleplayer_uuid)', async () => {
    const world = save({
      'level.dat': levelDat({ singlePlayer: false }),
      [`players/data/${UUID}.dat`]: gzip(playerCompound()),
    });
    expect(singlePlayerOf(levelDat({ singlePlayer: false }))).toBeNull();
    expect(await readSinglePlayer(world.read, '/saves/world')).toBeNull();
  });

  it('names a player without a place when its file is missing or damaged', async () => {
    const missing = save({ 'level.dat': levelDat() });
    expect((await readSinglePlayer(missing.read, '/saves/world'))?.place).toBeNull();
    const damaged = save({
      'level.dat': levelDat(),
      [`players/data/${UUID}.dat`]: new Uint8Array([1, 2, 3]),
    });
    expect((await readSinglePlayer(damaged.read, '/saves/world'))?.place).toBeNull();
    expect(readPlayerPlace(gzip(new NbtCompound().set('Health', new NbtFloat(20))))).toBeNull();
  });

  it('reads Data.Player of an older save, and old dimension numbers', async () => {
    const older = levelDat({ singlePlayer: false, embedded: playerCompound(new NbtInt(-1)) });
    const world = save({ 'level.dat': older });
    expect(await readSinglePlayer(world.read, '/saves/world', older)).toEqual({
      source: 'level',
      uuid: null,
      file: null,
      place: expect.objectContaining({ dimension: 'minecraft:the_nether', x: 10.5 }),
    });
    expect(world.reads).toEqual([]);
    const overworld = gzip(playerCompound(new NbtString('overworld')));
    expect(readPlayerPlace(overworld)?.dimension).toBe('minecraft:overworld');
  });

  it('has none when level.dat is missing or unreadable', async () => {
    expect(await readSinglePlayer(save({}).read, '/saves/world')).toBeNull();
    expect(singlePlayerOf(new Uint8Array([9, 9, 9]))).toBeNull();
  });
});
