import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createNodeInstallFileSystem, openNodeRangeFile, sha1OfFile } from '@msm/interop/node';
import { strToU8, zipSync } from 'fflate';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createLocationResolver } from '../src/main/platform/locations';
import { createMinecraftService, type MinecraftService } from '../src/main/platform/minecraft';
import { isMinecraftJarPath, minecraftFileSource } from '../src/main/platform/minecraft-files';
import { createSettingsStore, resolveMsmHome } from '../src/main/platform/settings';
import {
  InvokeChannels,
  ipcContract,
  MINECRAFT_FILE_MAX_BYTES,
  MINECRAFT_FILES_MAX_PATHS,
} from '../src/shared/ipc-contract';

/** Made-up version and index ids; tests never name a real Minecraft version. */
const VERSION = '9.9-msm-test';
const OTHER = '9.8-msm-test';
const THIRD = '9.7-msm-test';
const INDEX_ID = '99';
/** MSM's own stand-in bytes at Minecraft's paths; no Mojang file is used. */
const WORDS = strToU8(JSON.stringify({ 'block.msm.made_up': 'Made-up block' }));
const RECIPE = strToU8(JSON.stringify({ type: 'msm:made_up', result: { id: 'msm:thing' } }));
const PICTURE = strToU8('a made-up picture');
const STORE_LANG = strToU8(JSON.stringify({ 'block.msm.made_up': 'Erfundener Block' }));
const STORE_PICTURE = strToU8('a made-up panorama');
const HASH_LANG = '12'.repeat(20);
const HASH_PICTURE = '34'.repeat(20);
const HASH_SOUND = '56'.repeat(20);
const HASH_REALMS = '78'.repeat(20);
const HASH_HUGE = '9a'.repeat(20);

let temp: string;
let msmHome: string;
let minecraftDir: string;
let service: MinecraftService;
let hashed: string[];
/** Every range read: the jar's size, the offset and the length. */
let reads: { size: number; offset: number; length: number }[];

function jarBytes(extra: Record<string, Uint8Array> = {}): Uint8Array {
  return zipSync({
    'assets/minecraft/lang/en_us.json': [WORDS, { level: 0 }],
    'assets/minecraft/textures/block/made_up.png': [PICTURE, { level: 6 }],
    'data/minecraft/recipe/made_up.json': [RECIPE, { level: 6 }],
    'assets/realms/lang/en_us.json': WORDS,
    'net/minecraft/MadeUp.class': strToU8('not a class'),
    'pack.png': PICTURE,
    ...extra,
  });
}

async function seedObject(hash: string, bytes: Uint8Array): Promise<void> {
  const dir = join(minecraftDir, 'assets', 'objects', hash.slice(0, 2));
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, hash), bytes);
}

/** An official launcher folder with a jar of `version`, its JSON, the index and some objects. */
async function seedVersion(version: string, jar: Uint8Array = jarBytes()): Promise<string> {
  const versionDir = join(minecraftDir, 'versions', version);
  await mkdir(versionDir, { recursive: true });
  const jarPath = join(versionDir, `${version}.jar`);
  await writeFile(jarPath, jar);
  await writeFile(
    join(versionDir, `${version}.json`),
    JSON.stringify({ id: version, assetIndex: { id: INDEX_ID } }),
  );
  return jarPath;
}

async function seedStore(): Promise<void> {
  await mkdir(join(minecraftDir, 'assets', 'indexes'), { recursive: true });
  await writeFile(
    join(minecraftDir, 'assets', 'indexes', `${INDEX_ID}.json`),
    JSON.stringify({
      objects: {
        'minecraft/lang/xx_msm.json': { hash: HASH_LANG, size: STORE_LANG.byteLength },
        'minecraft/textures/gui/title/background/panorama_0.png': {
          hash: HASH_PICTURE,
          size: STORE_PICTURE.byteLength,
        },
        'minecraft/sounds/made_up/hum1.ogg': { hash: HASH_SOUND, size: 4 },
        'minecraft/realms/textures/made_up.png': { hash: HASH_REALMS, size: 4 },
        'minecraft/resourcepacks/made_up.zip': { hash: HASH_REALMS, size: 4 },
        'minecraft/lang/huge.json': { hash: HASH_HUGE, size: MINECRAFT_FILE_MAX_BYTES + 1 },
        'minecraft/lang/gone.json': { hash: 'bc'.repeat(20), size: 2 },
      },
    }),
  );
  await seedObject(HASH_LANG, STORE_LANG);
  await seedObject(HASH_PICTURE, STORE_PICTURE);
  await seedObject(HASH_SOUND, strToU8('OggS'));
  await seedObject(HASH_REALMS, strToU8('PK..'));
}

beforeEach(async () => {
  temp = await mkdtemp(join(tmpdir(), 'msm-main-minecraft-files-'));
  msmHome = resolveMsmHome({ MSM_HOME: join(temp, 'msm-home') }, join(temp, 'home'));
  minecraftDir = join(temp, 'minecraft');
  await mkdir(minecraftDir, { recursive: true });
  const installEnv = { platform: 'linux', home: join(temp, 'home') };
  const settings = createSettingsStore({ msmHome, installEnv });
  await settings.set({ minecraftDir });
  const fs = createNodeInstallFileSystem();
  hashed = [];
  reads = [];
  service = createMinecraftService({
    msmHome,
    fs,
    locations: createLocationResolver({ fs, env: installEnv, settings }),
    async openRangeFile(path) {
      const file = await openNodeRangeFile(path);
      return {
        ...file,
        read: (offset, length) => {
          reads.push({ size: file.size, offset, length });
          return file.read(offset, length);
        },
      };
    },
    hashFile(path) {
      hashed.push(path);
      return sha1OfFile(path);
    },
  });
});

afterEach(async () => {
  await rm(temp, { recursive: true, force: true });
});

const listingOf = (answer: unknown) =>
  ipcContract[InvokeChannels.minecraftListFiles].response.parse(answer);
const answerOf = (answer: unknown) =>
  ipcContract[InvokeChannels.minecraftReadFile].response.parse(answer);
const answersOf = (answer: unknown) =>
  ipcContract[InvokeChannels.minecraftReadFiles].response.parse(answer);

/** The reads of a jar's tail, where its end record is: one per index read. */
const indexReads = () => reads.filter((read) => read.offset + read.length === read.size).length;

describe("Minecraft's own files from the user's game (ADR 0150 D2, B1221)", () => {
  it('lists nothing and reads nothing without the version installed', async () => {
    expect(await service.listMinecraftFiles(VERSION)).toBeNull();
    expect(await service.readMinecraftFile(VERSION, 'data/minecraft/recipe/made_up.json')).toEqual({
      ok: false,
      reason: 'no-minecraft',
    });
    expect(await service.readMinecraftFile(VERSION, 'minecraft/lang/xx_msm.json')).toEqual({
      ok: false,
      reason: 'no-minecraft',
    });
  });

  it("lists the jar's two folders and the store's allowed keys, sorted, paths and sizes only", async () => {
    await seedVersion(VERSION);
    await seedStore();
    const listing = listingOf(await service.listMinecraftFiles(VERSION));
    expect(listing).toEqual({
      version: VERSION,
      jar: [
        { path: 'assets/minecraft/lang/en_us.json', size: WORDS.byteLength },
        { path: 'assets/minecraft/textures/block/made_up.png', size: PICTURE.byteLength },
        { path: 'data/minecraft/recipe/made_up.json', size: RECIPE.byteLength },
      ],
      store: [
        { key: 'minecraft/lang/gone.json', size: 2 },
        { key: 'minecraft/lang/huge.json', size: MINECRAFT_FILE_MAX_BYTES + 1 },
        { key: 'minecraft/lang/xx_msm.json', size: STORE_LANG.byteLength },
        { key: 'minecraft/sounds/made_up/hum1.ogg', size: 4 },
        {
          key: 'minecraft/textures/gui/title/background/panorama_0.png',
          size: STORE_PICTURE.byteLength,
        },
      ],
    });
  });

  it('lists the jar with an empty store when the store cannot be read', async () => {
    await seedVersion(VERSION);
    const listing = await service.listMinecraftFiles(VERSION);
    expect(listing?.jar).toHaveLength(3);
    expect(listing?.store).toEqual([]);
  });

  it('reads a stored and a deflated jar entry, a language file and a picture of the store', async () => {
    await seedVersion(VERSION);
    await seedStore();
    const read = async (path: string) => answerOf(await service.readMinecraftFile(VERSION, path));
    expect(await read('assets/minecraft/lang/en_us.json')).toEqual({ ok: true, bytes: WORDS });
    expect(await read('data/minecraft/recipe/made_up.json')).toEqual({ ok: true, bytes: RECIPE });
    expect(await read('minecraft/lang/xx_msm.json')).toEqual({ ok: true, bytes: STORE_LANG });
    expect(await read('minecraft/textures/gui/title/background/panorama_0.png')).toEqual({
      ok: true,
      bytes: STORE_PICTURE,
    });
  });

  it('answers not-found for a path the jar or the store does not have', async () => {
    await seedVersion(VERSION);
    await seedStore();
    for (const path of [
      'data/minecraft/recipe/nothing.json',
      'minecraft/lang/zz_none.json',
      'minecraft/lang/gone.json',
    ]) {
      expect(await service.readMinecraftFile(VERSION, path), path).toEqual({
        ok: false,
        reason: 'not-found',
      });
    }
  });

  it('answers not-allowed for a path outside the two folders and the allowed keys', async () => {
    await seedVersion(VERSION);
    await seedStore();
    for (const path of [
      'assets/realms/lang/en_us.json',
      'net/minecraft/MadeUp.class',
      'pack.png',
      'minecraft/realms/textures/made_up.png',
      'minecraft/resourcepacks/made_up.zip',
      'data/minecraft/../../pack.png',
      '/data/minecraft/recipe/made_up.json',
      'data\\minecraft\\recipe\\made_up.json',
      'assets/minecraft/',
    ]) {
      expect(await service.readMinecraftFile(VERSION, path), path).toEqual({
        ok: false,
        reason: 'not-allowed',
      });
    }
  });

  it('answers too-large for a file over 16 MB, in the jar and in the store', async () => {
    await seedVersion(
      VERSION,
      jarBytes({ 'assets/minecraft/texts/huge.txt': new Uint8Array(MINECRAFT_FILE_MAX_BYTES + 1) }),
    );
    await seedStore();
    expect(await service.readMinecraftFile(VERSION, 'assets/minecraft/texts/huge.txt')).toEqual({
      ok: false,
      reason: 'too-large',
    });
    expect(await service.readMinecraftFile(VERSION, 'minecraft/lang/huge.json')).toEqual({
      ok: false,
      reason: 'too-large',
    });
  });

  it('reads several files in order, stopping an answer at 32 MB', async () => {
    const twelve = 12 * 1024 * 1024;
    await seedVersion(
      VERSION,
      jarBytes({
        'assets/minecraft/texts/one.txt': new Uint8Array(twelve).fill(1),
        'assets/minecraft/texts/two.txt': new Uint8Array(twelve).fill(2),
        'assets/minecraft/texts/three.txt': new Uint8Array(twelve).fill(3),
      }),
    );
    await seedStore();
    const answers = answersOf(
      await service.readMinecraftFiles(VERSION, [
        'assets/minecraft/texts/one.txt',
        'minecraft/lang/xx_msm.json',
        'assets/minecraft/texts/two.txt',
        'assets/minecraft/texts/three.txt',
        'net/minecraft/MadeUp.class',
        'data/minecraft/recipe/made_up.json',
      ]),
    );
    expect(answers.map((answer) => [answer.path, answer.ok ? 'ok' : answer.reason])).toEqual([
      ['assets/minecraft/texts/one.txt', 'ok'],
      ['minecraft/lang/xx_msm.json', 'ok'],
      ['assets/minecraft/texts/two.txt', 'ok'],
      ['assets/minecraft/texts/three.txt', 'too-large'],
      ['net/minecraft/MadeUp.class', 'not-allowed'],
      ['data/minecraft/recipe/made_up.json', 'ok'],
    ]);
    expect(answers[0]?.ok && answers[0].bytes.every((byte) => byte === 1)).toBe(true);
  });

  it('refuses more than 64 paths at once', async () => {
    const paths = Array.from(
      { length: MINECRAFT_FILES_MAX_PATHS + 1 },
      (_, n) => `data/minecraft/recipe/r${n}.json`,
    );
    await expect(service.readMinecraftFiles(VERSION, paths)).rejects.toThrow(/At most 64/);
  });

  it('hashes and indexes a jar once a run, and keeps the indexes of two jars', async () => {
    const jarPath = await seedVersion(VERSION);
    // Three different jars (the same bytes would share one index by their SHA-1).
    await seedVersion(OTHER, jarBytes({ 'data/minecraft/recipe/other.json': RECIPE }));
    await seedVersion(THIRD, jarBytes({ 'data/minecraft/recipe/third.json': RECIPE }));
    await service.listMinecraftFiles(VERSION);
    await service.readMinecraftFile(VERSION, 'data/minecraft/recipe/made_up.json');
    await service.readMinecraftFiles(VERSION, ['assets/minecraft/lang/en_us.json']);
    expect(hashed).toEqual([jarPath]);
    expect(indexReads()).toBe(1);

    await service.listMinecraftFiles(OTHER);
    reads = [];
    // Still kept: no index read.
    await service.listMinecraftFiles(VERSION);
    expect(indexReads()).toBe(0);
    // A third jar pushes out the oldest kept one (OTHER's).
    await service.listMinecraftFiles(THIRD);
    reads = [];
    await service.listMinecraftFiles(OTHER);
    expect(indexReads()).toBe(1);
  });

  it('reads a jar again after it changed', async () => {
    await seedVersion(VERSION);
    await service.listMinecraftFiles(VERSION);
    await seedVersion(
      VERSION,
      jarBytes({ 'data/minecraft/recipe/new_one.json': strToU8('{"made":"up"}') }),
    );
    expect(await service.readMinecraftFile(VERSION, 'data/minecraft/recipe/new_one.json')).toEqual({
      ok: true,
      bytes: strToU8('{"made":"up"}'),
    });
    expect(hashed).toHaveLength(2);
  });

  it('writes nothing: no cache, no copy', async () => {
    await seedVersion(VERSION);
    await seedStore();
    await service.listMinecraftFiles(VERSION);
    await service.readMinecraftFiles(VERSION, [
      'data/minecraft/recipe/made_up.json',
      'minecraft/lang/xx_msm.json',
    ]);
    let written: string[] = [];
    try {
      written = await readdir(msmHome, { recursive: true });
    } catch {
      written = [];
    }
    expect(written.filter((path) => !path.endsWith('settings.json'))).toEqual([]);
  });

  it('names the source of a path', () => {
    expect(minecraftFileSource('data/minecraft/recipe/made_up.json')).toBe('jar');
    expect(minecraftFileSource('minecraft/lang/de_de.json')).toBe('store');
    expect(minecraftFileSource('minecraft/sounds.json')).toBe('store');
    expect(minecraftFileSource('minecraft/realms/x.png')).toBeNull();
    expect(isMinecraftJarPath('data/minecraft/datapacks/made_up/pack.mcmeta')).toBe(true);
    expect(isMinecraftJarPath('data/minecraft')).toBe(false);
    expect(isMinecraftJarPath('data/minecraft/a b.json')).toBe(false);
  });
});

describe('the channels of the reader (ADR 0150 D2)', () => {
  it('bound the paths a request may name', () => {
    const { request } = ipcContract[InvokeChannels.minecraftReadFile];
    const asks = (path: unknown) => request.safeParse({ mcVersion: '1.0', path }).success;
    for (const path of [
      'assets/minecraft/lang/en_us.json',
      'data/minecraft/recipe/made_up.json',
      'minecraft/lang/de_de.json',
    ]) {
      expect(asks(path), path).toBe(true);
    }
    for (const path of [
      '',
      '/data/minecraft/x.json',
      'data/minecraft/../x.json',
      'data/minecraft//x.json',
      'data\\minecraft\\x.json',
      'net/minecraft/X.class',
      `data/minecraft/${'a'.repeat(1100)}`,
    ]) {
      expect(asks(path), path).toBe(false);
    }
    const many = ipcContract[InvokeChannels.minecraftReadFiles].request;
    expect(many.safeParse({ mcVersion: '1.0', paths: [] }).success).toBe(false);
    expect(
      many.safeParse({
        mcVersion: '1.0',
        paths: Array.from({ length: 65 }, () => 'minecraft/sounds.json'),
      }).success,
    ).toBe(false);
  });

  it('bound the answers', () => {
    const one = ipcContract[InvokeChannels.minecraftReadFile].response;
    expect(one.safeParse({ ok: true, bytes: new Uint8Array(3) }).success).toBe(true);
    expect(
      one.safeParse({ ok: true, bytes: new Uint8Array(MINECRAFT_FILE_MAX_BYTES + 1) }).success,
    ).toBe(false);
    for (const reason of ['no-minecraft', 'not-found', 'too-large', 'not-allowed']) {
      expect(one.safeParse({ ok: false, reason }).success, reason).toBe(true);
    }
    expect(one.safeParse({ ok: false, reason: 'nope' }).success).toBe(false);
    const many = ipcContract[InvokeChannels.minecraftReadFiles].response;
    const twelve = new Uint8Array(12 * 1024 * 1024);
    expect(
      many.safeParse([
        { path: 'a', ok: true, bytes: twelve },
        { path: 'b', ok: true, bytes: twelve },
      ]).success,
    ).toBe(true);
    expect(
      many.safeParse([
        { path: 'a', ok: true, bytes: twelve },
        { path: 'b', ok: true, bytes: twelve },
        { path: 'c', ok: true, bytes: twelve },
      ]).success,
    ).toBe(false);
    const list = ipcContract[InvokeChannels.minecraftListFiles].response;
    expect(list.safeParse(null).success).toBe(true);
    expect(
      list.safeParse({ version: '1.0', jar: [], store: [{ key: 'k', size: -1 }] }).success,
    ).toBe(false);
  });
});
