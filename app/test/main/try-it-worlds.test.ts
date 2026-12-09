import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import { playerFile, uuidOfInts } from '@msm/interop';
import { createNodeInstallFileSystem } from '@msm/interop/node';
import {
  NbtByte,
  NbtCompound,
  NbtDouble,
  NbtFile,
  NbtFloat,
  NbtInt,
  NbtIntArray,
  NbtList,
  NbtLong,
  NbtString,
  type NbtTag,
} from 'deepslate/nbt';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createIpcHandlers } from '../../src/main/ipc';
import { createLocationResolver } from '../../src/main/platform/locations';
import type { MainPlatform } from '../../src/main/platform/node-platform';
import { createSettingsStore } from '../../src/main/platform/settings';
import {
  createTryItWorldsService,
  MANAGED_GAME_FOLDER_ID,
  type TryItWorldsService,
} from '../../src/main/platform/try-it-worlds';
import { InvokeChannels, ipcContract } from '../../src/shared/ipc-contract';

let temp: string;
let minecraftDir: string;

/** A synthetic gzip `level.dat` (never a Mojang file). */
function levelDat(
  name: string,
  spawn: [number, number, number],
  dataVersion = 4440,
  singlePlayer?: [number, number, number, number],
): Uint8Array {
  const data = new NbtCompound()
    .set('LevelName', new NbtString(name))
    .set('DataVersion', new NbtInt(dataVersion))
    .set('LastPlayed', new NbtLong(BigInt(Date.UTC(2026, 10, 1 + spawn[1] / 100))))
    .set('Version', new NbtCompound().set('Name', new NbtString('9.9-msm-test')))
    .set(
      'spawn',
      new NbtCompound()
        .set('dimension', new NbtString('minecraft:overworld'))
        .set('pos', new NbtIntArray(spawn)),
    );
  if (singlePlayer !== undefined) data.set('singleplayer_uuid', new NbtIntArray(singlePlayer));
  return new NbtFile('', new NbtCompound().set('Data', data), 'gzip', false, undefined).write();
}

/** A full chunk: one block state per section, `stone` below section 4 (y < 64), air above. */
function chunk(cx: number, cz: number, top: string, blockEntities: NbtCompound[] = []): Uint8Array {
  const sections = new NbtList<NbtTag>();
  for (let y = -4; y <= 19; y += 1) {
    const state = y < 3 ? 'minecraft:stone' : y === 3 ? top : 'minecraft:air';
    sections.add(
      new NbtCompound()
        .set('Y', new NbtInt(y))
        .set(
          'block_states',
          new NbtCompound().set(
            'palette',
            new NbtList([new NbtCompound().set('Name', new NbtString(state))]),
          ),
        ),
    );
  }
  const root = new NbtCompound()
    .set('DataVersion', new NbtInt(4440))
    .set('xPos', new NbtInt(cx))
    .set('zPos', new NbtInt(cz))
    .set('Status', new NbtString('minecraft:full'))
    .set('sections', sections);
  if (blockEntities.length > 0) root.set('block_entities', new NbtList<NbtTag>(blockEntities));
  return new NbtFile('', root, 'none', false, undefined).write();
}

/** An entity chunk of the `entities/` region files. */
function entityChunk(cx: number, cz: number, entities: NbtCompound[]): Uint8Array {
  const root = new NbtCompound()
    .set('DataVersion', new NbtInt(4440))
    .set('Position', new NbtIntArray([cx, cz]))
    .set('Entities', new NbtList<NbtTag>(entities));
  return new NbtFile('', root, 'none', false, undefined).write();
}

/** An entity's compound at a place, with the fields a saved entity has. */
function entityAt(id: string, pos: [number, number, number], extra?: NbtCompound): NbtCompound {
  const entity = new NbtCompound()
    .set('id', new NbtString(id))
    .set('Pos', new NbtList<NbtTag>(pos.map((value) => new NbtDouble(value))))
    .set('Rotation', new NbtList<NbtTag>([new NbtFloat(90), new NbtFloat(0)]))
    .set('UUID', new NbtIntArray([1, 2, 3, pos[0]]));
  extra?.forEach((key, value) => {
    entity.set(key, value);
  });
  return entity;
}

/** A region file holding the given chunks (zlib), keyed by world chunk coordinates. */
function region(chunks: [number, number, Uint8Array][]): Uint8Array {
  const parts: Uint8Array[] = [];
  const header = new Uint8Array(8192);
  let sector = 2;
  for (const [cx, cz, nbt] of chunks) {
    const data = deflateSync(nbt);
    const sectors = Math.ceil((data.length + 5) / 4096);
    const stored = new Uint8Array(sectors * 4096);
    new DataView(stored.buffer).setUint32(0, data.length + 1);
    stored[4] = 2;
    stored.set(data, 5);
    new DataView(header.buffer).setUint32(
      (((cz & 31) << 5) | (cx & 31)) * 4,
      (sector << 8) | sectors,
    );
    parts.push(stored);
    sector += sectors;
  }
  const out = new Uint8Array(sector * 4096);
  out.set(header);
  let offset = 8192;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

/** Writes a save with the four regions around (0, 0); `top` fills section 3 (y 48..63). */
async function makeWorld(
  gameDir: string,
  folder: string,
  options: {
    name?: string;
    spawn?: [number, number, number];
    top?: string;
    dataVersion?: number;
    icon?: boolean;
    singlePlayer?: [number, number, number, number];
  } = {},
): Promise<string> {
  const world = join(gameDir, 'saves', folder);
  await mkdir(join(world, 'region'), { recursive: true });
  await writeFile(
    join(world, 'level.dat'),
    levelDat(
      options.name ?? folder,
      options.spawn ?? [0, 64, 0],
      options.dataVersion,
      options.singlePlayer,
    ),
  );
  await writeRegions(world, 'region', options.top ?? 'minecraft:grass_block');
  if (options.icon) await writeFile(join(world, 'icon.png'), new Uint8Array([137, 80, 78, 71]));
  return world;
}

/** Writes the four regions around (0, 0) into `<world>/<folder>`; `top` fills section 3. */
async function writeRegions(world: string, folder: string, top: string): Promise<void> {
  await mkdir(join(world, folder), { recursive: true });
  for (const [rx, rz] of [
    [-1, -1],
    [-1, 0],
    [0, -1],
    [0, 0],
  ] as const) {
    const chunks: [number, number, Uint8Array][] = [];
    for (let i = 0; i < 4; i += 1) {
      const cx = rx * 32 + (rx < 0 ? 32 - 1 - (i & 1) : i & 1);
      const cz = rz * 32 + (rz < 0 ? 32 - 1 - (i >> 1) : i >> 1);
      chunks.push([cx, cz, chunk(cx, cz, top)]);
    }
    await writeFile(join(world, folder, `r.${rx}.${rz}.mca`), region(chunks));
  }
}

async function serviceFor(managed: string | null = null): Promise<TryItWorldsService> {
  const fs = createNodeInstallFileSystem();
  const installEnv = { platform: 'linux', home: join(temp, 'home') };
  const settings = createSettingsStore({ msmHome: join(temp, 'msm-home'), installEnv });
  await settings.set({ minecraftDir });
  return createTryItWorldsService({
    locations: createLocationResolver({ fs, env: installEnv, settings }),
    managedGameDir: () => managed,
  });
}

beforeEach(async () => {
  temp = await mkdtemp(join(tmpdir(), 'msm-tryit-worlds-'));
  minecraftDir = join(temp, 'minecraft');
  await mkdir(join(minecraftDir, 'saves'), { recursive: true });
});

afterEach(async () => {
  await rm(temp, { recursive: true, force: true });
});

describe('Try it worlds', () => {
  it('lists worlds with name, folder, game folder, last played and icon', async () => {
    await makeWorld(minecraftDir, 'Castle', {
      name: 'Castle Build',
      spawn: [0, 200, 0],
      icon: true,
    });
    await makeWorld(minecraftDir, 'Old', { dataVersion: 2730 });
    await mkdir(join(minecraftDir, 'saves', 'Empty'));
    const service = await serviceFor();
    const worlds = await service.listWorlds();
    expect(worlds.map((world) => [world.folder, world.name, world.readable])).toEqual([
      ['Castle', 'Castle Build', true],
      ['Old', 'Old', false],
    ]);
    const castle = worlds[0];
    expect(castle?.id).toBe('official:default/Castle');
    expect(castle?.gameFolder).toEqual({
      id: 'official:default',
      name: 'Official launcher',
      selected: true,
    });
    expect(castle?.lastPlayed).toBe('2026-11-03T00:00:00.000Z');
    expect(castle?.versionName).toBe('9.9-msm-test');
    expect(castle?.icon).toEqual(new Uint8Array([137, 80, 78, 71]));
    expect(worlds[1]?.icon).toBeNull();
    expect(ipcContract[InvokeChannels.tryItListWorlds].response.safeParse(worlds).success).toBe(
      true,
    );
  });

  it('lists the seed of each world from world_gen_settings.dat (B574 WS17)', async () => {
    const settings = (seed: bigint) =>
      new NbtFile(
        '',
        new NbtCompound().set('data', new NbtCompound().set('seed', new NbtLong(seed))),
        'gzip',
        false,
        undefined,
      ).write();
    for (const [folder, seed] of [
      ['Plus', 12345n],
      ['Minus', -7046235981325167892n],
    ] as const) {
      const world = await makeWorld(minecraftDir, folder);
      await mkdir(join(world, 'data', 'minecraft'), { recursive: true });
      await writeFile(join(world, 'data', 'minecraft', 'world_gen_settings.dat'), settings(seed));
    }
    await makeWorld(minecraftDir, 'NoSettings');
    const worlds = await (await serviceFor()).listWorlds();
    const seeds = Object.fromEntries(worlds.map((world) => [world.folder, world.seed]));
    expect(seeds).toEqual({
      Plus: '12345',
      Minus: '-7046235981325167892',
      NoSettings: null,
    });
    expect(ipcContract[InvokeChannels.tryItListWorlds].response.safeParse(worlds).success).toBe(
      true,
    );
  });

  it('reads the area around the spawn from level.dat', async () => {
    await makeWorld(minecraftDir, 'Flat', { spawn: [5, 64, -3], top: 'minecraft:sand' });
    const service = await serviceFor();
    const area = await service.readArea({ worldId: 'official:default/Flat', centre: 'spawn' });
    // Highest block at the centre is sand at y 63 (sand fills 48..63): the area runs from 55 to 86.
    expect(area.origin).toEqual({ x: 5 - 24, y: 55, z: -3 - 24 });
    expect(area.palette).toEqual(['minecraft:air', 'minecraft:sand']);
    const at = (x: number, y: number, z: number) =>
      area.palette[area.blocks[(y * 48 + z) * 48 + x] ?? 0];
    expect(at(0, 0, 0)).toBe('minecraft:sand');
    expect(at(47, 8, 47)).toBe('minecraft:sand');
    expect(at(10, 9, 10)).toBe('minecraft:air');
    expect(area.skipped.missingChunks).toBe(0);
    expect(ipcContract[InvokeChannels.tryItReadArea].response.safeParse(area).success).toBe(true);

    const typed = await service.readArea({
      worldId: 'official:default/Flat',
      centre: { x: 100, z: 100 },
    });
    expect(typed.origin.x).toBe(76);
    expect(typed.skipped.missingChunks).toBe(16);
    expect(typed.warnings[0]).toMatch(/not generated yet/);
  });

  it('never reads outside saves/', async () => {
    await makeWorld(minecraftDir, 'Real');
    // A world folder that is a symlink to a save elsewhere is not listed or read.
    const elsewhere = join(temp, 'elsewhere');
    await makeWorld(elsewhere, 'Outside');
    await symlink(join(elsewhere, 'saves', 'Outside'), join(minecraftDir, 'saves', 'Linked'));
    // A region file that is a symlink out of the world folder is refused.
    const sneaky = await makeWorld(minecraftDir, 'Sneaky');
    await rm(join(sneaky, 'region', 'r.0.0.mca'));
    await symlink(
      join(elsewhere, 'saves', 'Outside', 'region', 'r.0.0.mca'),
      join(sneaky, 'region', 'r.0.0.mca'),
    );
    const service = await serviceFor();
    const folders = (await service.listWorlds()).map((world) => world.folder).sort();
    expect(folders).toEqual(['Real', 'Sneaky']);
    await expect(
      service.readArea({ worldId: 'official:default/Linked', centre: 'spawn' }),
    ).rejects.toThrow(/tryit\.unknown-world/);
    await expect(
      service.readArea({ worldId: 'official:default/Sneaky', centre: 'spawn' }),
    ).rejects.toThrow(/tryit\.read-failed: .*outside the world folder/);
    for (const worldId of [
      'official:default/..',
      'official:default/../../elsewhere',
      'nowhere/Real',
      '/Real',
    ]) {
      await expect(service.readArea({ worldId, centre: 'spawn' })).rejects.toThrow(
        /tryit\.unknown-world/,
      );
    }
    // Reading never writes: the save holds the same files afterwards.
    expect((await readdir(join(minecraftDir, 'saves', 'Real'))).sort()).toEqual([
      'level.dat',
      'region',
    ]);
  });

  it('reports a world saved before 1.18 plainly', async () => {
    await makeWorld(minecraftDir, 'Old', { dataVersion: 2730 });
    const service = await serviceFor();
    await expect(
      service.readArea({ worldId: 'official:default/Old', centre: 'spawn' }),
    ).rejects.toThrow(/tryit\.old-format: .*1\.18 or later/);
  });

  it('includes the managed Play instance once', async () => {
    const instance = join(temp, 'prism', 'instances', 'MCSuperMods Test (9.9-msm-test)');
    const gameDir = join(instance, 'minecraft');
    await makeWorld(gameDir, 'msm-test-ruby');
    const service = await serviceFor(gameDir);
    const worlds = await service.listWorlds();
    const managed = worlds.find((world) => world.folder === 'msm-test-ruby');
    expect(managed?.id).toBe(`${MANAGED_GAME_FOLDER_ID}/msm-test-ruby`);
    expect(managed?.gameFolder.name).toBe('MCSuperMods Test (9.9-msm-test)');
    const area = await service.readArea({ worldId: managed?.id ?? '', centre: 'spawn' });
    expect(area.origin.y).toBe(55);
    // Pointing the managed folder at the official one does not list it twice.
    const same = await serviceFor(minecraftDir);
    await makeWorld(minecraftDir, 'Once');
    expect((await same.listWorlds()).filter((world) => world.folder === 'Once')).toHaveLength(1);
  });

  it('serves both channels through the IPC handlers', async () => {
    await makeWorld(minecraftDir, 'Flat');
    const tryItWorlds = await serviceFor();
    const handlers = createIpcHandlers(
      { tryItWorlds } as unknown as MainPlatform,
      {} as never,
      {} as never,
      {} as never,
    );
    const context = { sendProgress() {}, sender: {} as never };
    const worlds = await handlers[InvokeChannels.tryItListWorlds](undefined, context);
    expect(worlds.map((world) => world.id)).toEqual(['official:default/Flat']);
    const request = ipcContract[InvokeChannels.tryItReadArea].request.parse({
      worldId: 'official:default/Flat',
      centre: { x: 0, z: 0 },
    });
    const area = await handlers[InvokeChannels.tryItReadArea](request, context);
    expect(area.blocks).toBeInstanceOf(Uint16Array);
    expect(area.size).toEqual({ x: 48, y: 32, z: 48 });
  });
});

/** A hash of every file under a folder, by path, to show a read changes nothing. */
async function folderHash(folder: string): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  const walk = async (dir: string, prefix: string): Promise<void> => {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) await walk(path, `${prefix}${entry.name}/`);
      else {
        out[`${prefix}${entry.name}`] = createHash('sha256')
          .update(await readFile(path))
          .digest('hex');
      }
    }
  };
  await walk(folder, '');
  return out;
}

const PLAYER_INTS: [number, number, number, number] = [0x12345678, -2, 0x0badcafe, 7];

/** Writes `players/data/<uuid>.dat` with where the player last stood. */
async function writePlayer(
  world: string,
  pos: [number, number, number],
  dimension: string,
): Promise<void> {
  const uuid = uuidOfInts(PLAYER_INTS) ?? '';
  const root = new NbtCompound()
    .set('DataVersion', new NbtInt(4440))
    .set('Pos', new NbtList<NbtTag>(pos.map((value) => new NbtDouble(value))))
    .set('Rotation', new NbtList<NbtTag>([new NbtFloat(45), new NbtFloat(10)]))
    .set('Dimension', new NbtString(dimension));
  await mkdir(join(world, 'players', 'data'), { recursive: true });
  await writeFile(
    join(world, playerFile(uuid)),
    new NbtFile('', root, 'gzip', false, undefined).write(),
  );
}

describe('Try it worlds: dimensions, the single player and what the area holds (B1170)', () => {
  it('lists and reads the Nether and a data pack dimension, never a server folder beside', async () => {
    const home = await makeWorld(minecraftDir, 'Home');
    await writeRegions(home, 'dimensions/minecraft/the_nether/region', 'minecraft:netherrack');
    await writeRegions(home, 'dimensions/mymod/sky_islands/region', 'minecraft:end_stone');
    // The older layout of the Nether inside the world folder.
    const older = await makeWorld(minecraftDir, 'Older');
    await writeRegions(older, 'DIM-1/region', 'minecraft:soul_sand');
    // A server keeps its Nether beside the world, as `<world>_nether`: never read.
    await makeWorld(minecraftDir, 'Server');
    await writeRegions(
      join(minecraftDir, 'saves', 'Server_nether'),
      'DIM-1/region',
      'minecraft:gold_block',
    );
    const before = await folderHash(join(minecraftDir, 'saves'));
    const service = await serviceFor();
    const worlds = await service.listWorlds();
    const byFolder = Object.fromEntries(worlds.map((world) => [world.folder, world]));
    expect(byFolder.Home?.dimensions).toEqual([
      'minecraft:overworld',
      'minecraft:the_nether',
      'mymod:sky_islands',
    ]);
    expect(byFolder.Older?.dimensions).toEqual(['minecraft:overworld', 'minecraft:the_nether']);
    expect(byFolder.Server?.dimensions).toEqual(['minecraft:overworld']);
    expect(byFolder.Server_nether).toBeUndefined();
    expect(ipcContract[InvokeChannels.tryItListWorlds].response.safeParse(worlds).success).toBe(
      true,
    );

    const nether = await service.readArea({
      worldId: 'official:default/Home',
      centre: 'spawn',
      dimension: 'minecraft:the_nether',
    });
    expect(nether.dimension).toBe('minecraft:the_nether');
    expect(nether.palette).toEqual(['minecraft:air', 'minecraft:netherrack']);
    expect(nether.origin).toEqual({ x: -24, y: 55, z: -24 });
    expect(nether.warnings[0]).toMatch(
      /world spawn is in the Overworld, so the area of the Nether/,
    );
    expect(ipcContract[InvokeChannels.tryItReadArea].response.safeParse(nether).success).toBe(true);

    const sky = await service.readArea({
      worldId: 'official:default/Home',
      centre: { x: 0, z: 0 },
      dimension: 'mymod:sky_islands',
    });
    expect(sky.palette).toEqual(['minecraft:air', 'minecraft:end_stone']);
    const soul = await service.readArea({
      worldId: 'official:default/Older',
      centre: { x: 0, z: 0 },
      dimension: 'minecraft:the_nether',
    });
    expect(soul.palette).toEqual(['minecraft:air', 'minecraft:soul_sand']);

    const server = await service.readArea({
      worldId: 'official:default/Server',
      centre: { x: 0, z: 0 },
      dimension: 'minecraft:the_nether',
    });
    expect(server.palette).toEqual(['minecraft:air']);
    expect(server.skipped.missingChunks).toBe(16);
    expect(server.warnings.some((line) => /not generated yet/.test(line))).toBe(true);

    // Reading never writes: every file of the saves is the same afterwards.
    expect(await folderHash(join(minecraftDir, 'saves'))).toEqual(before);
  });

  it('centres on where the single player last stood, in their dimension', async () => {
    const world = await makeWorld(minecraftDir, 'Player', { singlePlayer: PLAYER_INTS });
    await writeRegions(world, 'dimensions/minecraft/the_nether/region', 'minecraft:netherrack');
    await writePlayer(world, [5.5, 70, -3.2], 'minecraft:the_nether');
    await makeWorld(minecraftDir, 'Nobody');
    const service = await serviceFor();
    const worlds = await service.listWorlds();
    const byFolder = Object.fromEntries(worlds.map((one) => [one.folder, one]));
    expect(byFolder.Player?.singlePlayer).toEqual({ dimension: 'minecraft:the_nether' });
    expect(byFolder.Nobody?.singlePlayer).toBeNull();

    const area = await service.readArea({
      worldId: 'official:default/Player',
      centre: 'lastStood',
    });
    expect(area.dimension).toBe('minecraft:the_nether');
    // Feet at y 70 stand on y 69, eight blocks above the area's floor.
    expect(area.origin).toEqual({ x: 5 - 24, y: 70 - 1 - 8, z: -4 - 24 });
    expect(area.warnings).toEqual([]);

    // Asked for another dimension, the area is centred on X 0, Z 0 there and says why.
    const overworld = await service.readArea({
      worldId: 'official:default/Player',
      centre: 'lastStood',
      dimension: 'minecraft:overworld',
    });
    expect(overworld.dimension).toBe('minecraft:overworld');
    expect(overworld.origin.x).toBe(-24);
    expect(overworld.warnings[0]).toMatch(
      /You last stood in the Nether, so the area of the Overworld/,
    );

    await expect(
      service.readArea({ worldId: 'official:default/Nobody', centre: 'lastStood' }),
    ).rejects.toThrow(
      /tryit\.no-player: This world has no single player: use its spawn or type where\./,
    );
  });

  it('brings the block entities, frames, stands and mobs of the area', async () => {
    const world = await makeWorld(minecraftDir, 'Things');
    const chest = new NbtCompound()
      .set('id', new NbtString('minecraft:chest'))
      .set('x', new NbtInt(2))
      .set('y', new NbtInt(63))
      .set('z', new NbtInt(3))
      .set(
        'Items',
        new NbtList<NbtTag>([
          new NbtCompound()
            .set('Slot', new NbtByte(0))
            .set('id', new NbtString('minecraft:diamond'))
            .set('count', new NbtInt(3)),
        ]),
      );
    await writeFile(
      join(world, 'region', 'r.0.0.mca'),
      region([
        [0, 0, chunk(0, 0, 'minecraft:grass_block', [chest])],
        [1, 0, chunk(1, 0, 'minecraft:grass_block')],
        [0, 1, chunk(0, 1, 'minecraft:grass_block')],
        [1, 1, chunk(1, 1, 'minecraft:grass_block')],
      ]),
    );
    const frame = entityAt(
      'minecraft:item_frame',
      [1.5, 64.5, 1.03],
      new NbtCompound()
        .set('block_pos', new NbtIntArray([1, 64, 1]))
        .set('Facing', new NbtByte(3))
        .set(
          'Item',
          new NbtCompound()
            .set('id', new NbtString('minecraft:compass'))
            .set('count', new NbtInt(1)),
        ),
    );
    const health = new NbtCompound().set('Health', new NbtFloat(20));
    await mkdir(join(world, 'entities'), { recursive: true });
    await writeFile(
      join(world, 'entities', 'r.0.0.mca'),
      region([
        [
          0,
          0,
          entityChunk(0, 0, [
            frame,
            entityAt('minecraft:armor_stand', [4.5, 64, 4.5]),
            entityAt('minecraft:zombie', [6.5, 64, 6.5], health),
            entityAt('mymod:cow', [8.5, 64, 8.5], health),
          ]),
        ],
      ]),
    );
    const area = await (await serviceFor()).readArea({
      worldId: 'official:default/Things',
      centre: 'spawn',
    });
    expect(area.blockEntities).toHaveLength(1);
    const kept = area.blockEntities?.[0];
    expect(kept?.pos).toEqual([2 + 24, 63 - 55, 3 + 24]);
    expect(kept?.data.id).toBe('minecraft:chest');
    expect(kept?.data.Items).toEqual([{ Slot: 0, id: 'minecraft:diamond', count: 3 }]);
    const entities = area.entities ?? [];
    // In the order of their places, lowest first; only frames and a project's mobs keep data.
    expect(entities.map((one) => [one.id, one.kind, one.data !== undefined])).toEqual([
      ['minecraft:armor_stand', 'stand', false],
      ['minecraft:zombie', 'mob', false],
      ['mymod:cow', 'mob', true],
      ['minecraft:item_frame', 'frame', true],
    ]);
    const hung = entities.find((one) => one.kind === 'frame');
    expect(hung?.pos).toEqual([1.5 + 24, 64.5 - 55, 1.03 + 24]);
    expect(hung?.yaw).toBe(90);
    expect(hung?.data?.block_pos).toEqual([25, 9, 25]);
    expect(ipcContract[InvokeChannels.tryItReadArea].response.safeParse(area).success).toBe(true);
  });

  it('passes the dimension and Where I last stood through the IPC contract', async () => {
    await makeWorld(minecraftDir, 'Flat');
    const tryItWorlds = await serviceFor();
    const handlers = createIpcHandlers(
      { tryItWorlds } as unknown as MainPlatform,
      {} as never,
      {} as never,
      {} as never,
    );
    const context = { sendProgress() {}, sender: {} as never };
    const contract = ipcContract[InvokeChannels.tryItReadArea].request;
    const request = contract.parse({
      worldId: 'official:default/Flat',
      centre: 'spawn',
      dimension: 'minecraft:the_end',
    });
    const area = await handlers[InvokeChannels.tryItReadArea](request, context);
    expect(area.dimension).toBe('minecraft:the_end');
    expect(area.palette).toEqual(['minecraft:air']);
    expect(contract.safeParse({ worldId: 'a/b', centre: 'lastStood' }).success).toBe(true);
    for (const dimension of ['Nether', '../the_nether', 'minecraft:', 'a:b c']) {
      expect(contract.safeParse({ worldId: 'a/b', centre: 'spawn', dimension }).success).toBe(
        false,
      );
    }
  });
});
