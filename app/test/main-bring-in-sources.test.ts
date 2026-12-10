/**
 * Bring in a pack or mod's sources in main (ADR 0151 D1, D3, D10; B1240): the game's packs and
 * mods over fake launcher folders, `registered.json` read like a save, and Find online over a
 * Modrinth written by hand with MSM's made-up names. Nothing leaves the computer.
 */
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ModrinthAnswer } from '@msm/interop';
import { createNodeInstallFileSystem } from '@msm/interop/node';
import { strToU8 } from 'fflate';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { findGameSources } from '../src/main/bring-in/game-sources';
import {
  parseRegistered,
  REGISTERED_MAX_BYTES,
  readRegistered,
} from '../src/main/bring-in/registered';
import { readE2eModrinth } from '../src/main/e2e-hooks';
import { createBringInService } from '../src/main/platform/bring-in';
import { createLocationResolver } from '../src/main/platform/locations';
import { createOnlinePacksService } from '../src/main/platform/online-packs';
import { createSettingsStore } from '../src/main/platform/settings';
import { makeMmcRoot, makeOfficialDir, makeWorld } from './helpers/fake-launchers';

/** A made-up version id; tests never name a real Minecraft version. */
const VERSION = '9.9-msm-test';

let temp: string;

beforeEach(async () => {
  temp = await mkdtemp(join(tmpdir(), 'msm-bring-in-sources-'));
});

afterEach(async () => {
  await rm(temp, { recursive: true, force: true });
});

async function put(path: string, text = 'MSM made-up'): Promise<void> {
  await mkdir(join(path, '..'), { recursive: true });
  await writeFile(path, text);
}

describe('From my game', () => {
  it("lists every found game folder's resource packs, worlds' data packs and mods, read only", async () => {
    const official = await makeOfficialDir(join(temp, 'official'), { worlds: ['Made-up World'] });
    await put(join(official, 'resourcepacks', 'Made-up Looks.zip'));
    await mkdir(join(official, 'resourcepacks', 'Folder Looks'), { recursive: true });
    await put(join(official, 'resourcepacks', 'notes.txt'));
    await put(join(official, 'saves', 'Made-up World', 'datapacks', 'Made-up Rules.zip'));
    await put(join(official, 'mods', 'made-up-mod.jar'));
    await put(join(official, 'mods', 'made-up-mod.jar.disabled'));
    const prism = await makeMmcRoot(join(temp, 'prism'), {
      instances: [{ folder: 'made-up', name: 'Made-up Instance', mcVersion: VERSION }],
    });
    await put(join(prism.gameDir('made-up'), 'mods', 'other-made-up.jar'));
    // A link that leads out of the game folder is never listed.
    await put(join(temp, 'elsewhere', 'outside.zip'));
    await symlink(
      join(temp, 'elsewhere', 'outside.zip'),
      join(official, 'resourcepacks', 'outside.zip'),
    );

    const installEnv = { platform: 'linux', home: join(temp, 'home') };
    const settings = createSettingsStore({ msmHome: join(temp, 'msm-home'), installEnv });
    await settings.set({
      minecraftDir: official,
      launchers: { prismDataDirs: [prism.root], multimcRoots: [], curseForgeRoots: [] },
    });
    const locations = createLocationResolver({
      fs: createNodeInstallFileSystem(),
      env: installEnv,
      settings,
    });
    const service = createBringInService({
      dialogs: { openFiles: async () => [], pickDirectory: async () => null },
      locations,
      managedGameDir: () => null,
      cacheDir: join(temp, 'downloads'),
      start: async () => {
        throw new Error('no process needed');
      },
    });
    const before = await readdir(official, { recursive: true });
    const { sources, cut } = await service.gameSources();
    expect(cut).toBe(false);
    const summary = sources.map((source) => [
      source.gameFolder.name,
      source.type,
      source.name,
      source.isFolder,
      source.world?.folder ?? null,
    ]);
    expect(summary).toEqual(
      expect.arrayContaining([
        [expect.any(String), 'resourcepack', 'Folder Looks', true, null],
        [expect.any(String), 'resourcepack', 'Made-up Looks.zip', false, null],
        [expect.any(String), 'datapack', 'Made-up Rules.zip', false, 'Made-up World'],
        [expect.any(String), 'mod', 'made-up-mod.jar', false, null],
        ['Made-up Instance', 'mod', 'other-made-up.jar', false, null],
      ]),
    );
    expect(sources).toHaveLength(5);
    // The window sees ids, never paths; the listing wrote nothing.
    expect(JSON.stringify(sources)).not.toContain(temp);
    expect(await readdir(official, { recursive: true })).toEqual(before);
    service.dispose();
  });

  it("names a data pack's world, and lists MSM's own Play instance", async () => {
    const managed = join(temp, 'msm-instance', 'minecraft');
    await makeWorld(managed, 'Test World');
    await mkdir(join(managed, 'saves', 'Test World', 'datapacks', 'rules'), { recursive: true });
    const found = await findGameSources([
      { id: 'msm-play', name: 'msm-instance', gameDir: managed },
    ]);
    expect(found).toEqual([
      expect.objectContaining({
        type: 'datapack',
        name: 'rules',
        isFolder: true,
        size: null,
        world: { folder: 'Test World', name: 'Test World' },
      }),
    ]);
  });
});

describe('registered.json (written by the runtime after a Play)', () => {
  const file = {
    formatVersion: 1,
    mcVersion: VERSION,
    namespaces: {
      msm_made_up: {
        blocks: [{ id: 'msm_made_up:soft_stone', hardness: 1.5, resistance: 6, light: 3 }],
        items: [{ id: 'msm_made_up:soft_stone', maxStack: 64, maxDamage: 0, food: false }],
        entities: [
          { id: 'msm_made_up:darter', category: 'water_creature', width: 0.5, height: 0.4 },
        ],
        sounds: ['msm_made_up:darter.swim'],
      },
      minecraft: { blocks: [], items: [], entities: [], sounds: [] },
    },
  };

  async function written(value: unknown, at = join(temp, 'game')): Promise<string> {
    await mkdir(join(at, 'msm-dev'), { recursive: true });
    await writeFile(join(at, 'msm-dev', 'registered.json'), JSON.stringify(value));
    return at;
  }

  it("reads the file of the target's version, leaving Minecraft's namespace out", async () => {
    const gameDir = await written(file);
    const read = await readRegistered({ mcVersion: VERSION, managedGameDir: gameDir });
    expect(read?.file.namespaces).toEqual({ msm_made_up: file.namespaces.msm_made_up });
    expect(read?.readAt).toMatch(/^\d{4}-\d\d-\d\dT/);
  });

  it('reads nothing without a Play, for another version, or from a link out of the game folder', async () => {
    expect(await readRegistered({ mcVersion: VERSION, managedGameDir: null })).toBeNull();
    const gameDir = await written(file);
    expect(await readRegistered({ mcVersion: '9.8-msm-test', managedGameDir: gameDir })).toBeNull();
    const outside = await written(file, join(temp, 'outside'));
    const linked = join(temp, 'linked');
    await mkdir(join(linked, 'msm-dev'), { recursive: true });
    await symlink(
      join(outside, 'msm-dev', 'registered.json'),
      join(linked, 'msm-dev', 'registered.json'),
    );
    expect(await readRegistered({ mcVersion: VERSION, managedGameDir: linked })).toBeNull();
  });

  it('refuses a file over 8 MB', async () => {
    const gameDir = join(temp, 'large');
    await mkdir(join(gameDir, 'msm-dev'), { recursive: true });
    await writeFile(
      join(gameDir, 'msm-dev', 'registered.json'),
      `${JSON.stringify(file)}${' '.repeat(REGISTERED_MAX_BYTES)}`,
    );
    expect(await readRegistered({ mcVersion: VERSION, managedGameDir: gameDir })).toBeNull();
  });

  it('checks every value', () => {
    const text = (change: (copy: typeof file) => void): string => {
      const copy = structuredClone(file);
      change(copy);
      return JSON.stringify(copy);
    };
    expect(parseRegistered(JSON.stringify(file), VERSION)).not.toBeNull();
    const broken = [
      text((copy) => {
        copy.formatVersion = 2;
      }),
      text((copy) => {
        (copy.namespaces.msm_made_up.blocks[0] as { light: number }).light = 16;
      }),
      text((copy) => {
        (copy.namespaces.msm_made_up.blocks[0] as { id: string }).id = 'other:soft_stone';
      }),
      text((copy) => {
        (copy.namespaces.msm_made_up.items[0] as { maxStack: number }).maxStack = 0;
      }),
      text((copy) => {
        (copy.namespaces.msm_made_up.entities[0] as { width: number }).width = -1;
      }),
      text((copy) => {
        (copy.namespaces.msm_made_up as { sounds: unknown[] }).sounds = [7];
      }),
      text((copy) => {
        (copy.namespaces as Record<string, unknown>)['Bad Namespace'] = copy.namespaces.minecraft;
      }),
      '{not json',
    ];
    for (const value of broken) expect(parseRegistered(value, VERSION), value).toBeNull();
  });
});

describe('Find online', () => {
  const pack = strToU8('MSM made-up pack bytes');
  const sha512 = createHash('sha512').update(pack).digest('hex');
  const file = {
    fileName: 'made-up.zip',
    url: 'https://cdn.modrinth.com/data/MSMproj1/versions/MSMver01/made-up.zip',
    size: pack.byteLength,
    sha512,
  };

  function answer(status: number, body: Uint8Array | string): ModrinthAnswer {
    return {
      status,
      header: () => null,
      body: typeof body === 'string' ? strToU8(body) : body,
    };
  }

  it('downloads a file into the cache under its SHA-512 once it matches', async () => {
    const asked: string[] = [];
    const service = createOnlinePacksService({
      cacheDir: join(temp, 'downloads'),
      get: async (url) => {
        asked.push(url);
        return answer(200, pack);
      },
    });
    const got = await service.download({ file });
    expect(got).toEqual({
      ok: true,
      download: { sha512, fileName: 'made-up.zip', size: pack.byteLength },
    });
    expect(await readdir(join(temp, 'downloads', 'bring-in'))).toEqual([sha512]);
    // A second time comes from the cache.
    await service.download({ file });
    expect(asked).toEqual([file.url]);
  });

  it('refuses a file whose bytes are not the ones Modrinth lists, keeping nothing', async () => {
    const service = createOnlinePacksService({
      cacheDir: join(temp, 'downloads'),
      get: async () => answer(200, strToU8('other made-up bytes')),
    });
    const got = await service.download({ file: { ...file, size: 19 } });
    expect(got).toMatchObject({ ok: false, code: 'hash-mismatch' });
    await expect(readdir(join(temp, 'downloads', 'bring-in'))).rejects.toThrow();
  });

  it("refuses a file over the cap before downloading it, and one not on Modrinth's hosts", async () => {
    const asked: string[] = [];
    const service = createOnlinePacksService({
      cacheDir: join(temp, 'downloads'),
      maxBytes: 4,
      get: async (url) => {
        asked.push(url);
        return answer(200, pack);
      },
    });
    expect(await service.download({ file })).toMatchObject({ ok: false, code: 'too-large' });
    expect(
      await service.download({ file: { ...file, size: 1, url: 'https://example.invalid/x.zip' } }),
    ).toMatchObject({ ok: false, code: 'refused-address' });
    expect(asked).toEqual([]);
  });

  it('searches, and turns a 429 into a sentence', async () => {
    const service = createOnlinePacksService({
      cacheDir: join(temp, 'downloads'),
      get: async (url) => {
        if (url.includes('query=busy')) {
          return {
            status: 429,
            header: (name) => (name === 'x-ratelimit-reset' ? '7' : null),
            body: new Uint8Array(),
          };
        }
        return answer(
          200,
          JSON.stringify({
            hits: [
              {
                project_id: 'MSMproj1',
                slug: 'made-up-pack',
                title: 'Made-up pack',
                author: 'msm',
                license: 'MIT',
                project_type: 'datapack',
              },
            ],
            total_hits: 1,
            offset: 0,
            limit: 20,
          }),
        );
      },
    });
    const found = await service.search({ query: 'made up', type: 'datapack', mcVersion: VERSION });
    expect(found).toMatchObject({ ok: true, total: 1, hits: [{ projectId: 'MSMproj1' }] });
    expect(await service.search({ query: 'busy', type: 'datapack' })).toEqual({
      ok: false,
      code: 'rate-limited',
      message: 'Modrinth asked MCSuperMods to slow down. Try again in 7 seconds.',
      retryAfterSeconds: 7,
    });
  });

  it('answers an unknown file by its hash with nothing, and sends only the hash', async () => {
    const asked: string[] = [];
    const service = createOnlinePacksService({
      cacheDir: join(temp, 'downloads'),
      get: async (url) => {
        asked.push(url);
        return answer(404, '');
      },
    });
    expect(await service.byHash({ sha1: 'b'.repeat(40) })).toEqual({ ok: true, version: null });
    expect(asked).toEqual([
      `https://api.modrinth.com/v2/version_file/${'b'.repeat(40)}?algorithm=sha1`,
    ]);
  });

  it('goes to a local stub only when an e2e run names one on this machine', async () => {
    const asked: string[] = [];
    const service = createOnlinePacksService({
      cacheDir: join(temp, 'downloads'),
      stubBase: 'http://127.0.0.1:4321/v2',
      get: async (url) => {
        asked.push(url);
        return answer(200, JSON.stringify({ hits: [], total_hits: 0, offset: 0, limit: 20 }));
      },
    });
    await service.search({ query: 'x', type: 'mod', loader: 'fabric' });
    expect(asked[0]).toMatch(/^http:\/\/127\.0\.0\.1:4321\/v2\/search\?/);
    const e2e = { MSM_E2E_PROJECT_DIR: temp };
    expect(readE2eModrinth({ ...e2e, MSM_E2E_MODRINTH: 'http://127.0.0.1:4321/v2/' })).toBe(
      'http://127.0.0.1:4321/v2',
    );
    expect(readE2eModrinth({ MSM_E2E_MODRINTH: 'http://127.0.0.1:4321/v2' })).toBeNull();
    expect(() =>
      readE2eModrinth({ ...e2e, MSM_E2E_MODRINTH: 'https://api.example.invalid' }),
    ).toThrow();
  });
});
