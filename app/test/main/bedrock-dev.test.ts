/**
 * Test in Bedrock's main service (B1434; ADR 0160 D5 and its amendment): each `bedrockDev:*`
 * channel on made-up folders. Windows is the injected platform, with a scratch folder standing
 * for `%APPDATA%` and `%LOCALAPPDATA%`; the add-on is built by the real assembler over the
 * built-in targets' real add-on facts; the link opener is a fake. Nothing of Mojang's: the mod's
 * picture is MSM's own, the worlds are made-up folders with a made-up `level.dat`.
 */

import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { BedrockAddonElement } from '@msm/exporters/bedrock-addon';
import { writeBedrockLevelDat } from '@msm/interop';
import { createNodeInstallFileSystem } from '@msm/interop/node';
import type { BedrockAddonFacts, BedrockLowering } from '@msm/plugin-api';
import { builtInTargets } from '@msm/targets';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  BEDROCK_DEV_SENTENCES,
  type BedrockDevDeps,
  type BedrockDevService,
  createBedrockDevService,
} from '../../src/main/platform/bedrock-dev';
import {
  bedrockDevE2eDeps,
  createLazyBedrockDevService,
  E2E_OPENED_LINKS_FILE,
} from '../../src/main/platform/bedrock-dev-lazy';
import { createSettingsStore } from '../../src/main/platform/settings';
import type { BedrockExportRequest } from '../../src/shared/bedrock-export';
import { bedrockDevContract } from '../../src/shared/bedrock-export-contract';
import { makePng } from '../helpers/synthetic-jar';

/** The built-in targets with Bedrock facts, by their facts (ADR 0158's rule). */
const TARGETS = builtInTargets
  .map(({ target }) => target)
  .filter((target) => target.loadBedrockAddonFacts !== undefined);
const TARGET = TARGETS[0];

const PICTURE = 'assets/ruby_mod/textures/block/ruby_block.png';

let base: string;
let root: string;
let appData: string;
let localAppData: string;
let msmHome: string;
let links: string[];
let chosen: string | null;

const comMojang = (game = 'Minecraft Bedrock'): string =>
  join(appData, game, 'Users', 'Shared', 'games', 'com.mojang');

function service(extra: Partial<BedrockDevDeps> = {}): BedrockDevService {
  return createBedrockDevService({
    currentRoot: async () => root,
    msmVersion: '1.5.40',
    msmHome,
    settings: createSettingsStore({
      msmHome,
      installEnv: { platform: 'win32', home: base, env: {} } as never,
    }),
    dialogs: { pickDirectory: async () => chosen },
    openExternal: async (url) => {
      links.push(url);
    },
    env: { platform: 'win32', appData, localAppData },
    fs: createNodeInstallFileSystem({ rename: true }),
    ...extra,
  });
}

/** A made-up block's lowering: its block file, its picture and its name. */
function blockLowering(facts: BedrockAddonFacts): BedrockLowering {
  return {
    files: [
      {
        pack: 'behaviour',
        path: `${facts.paths.behaviour.blocks}/ruby_mod/ruby_block.json`,
        contents: {
          json: {
            format_version: facts.formatVersions.block,
            'minecraft:block': {
              description: { identifier: 'ruby_mod:ruby_block' },
              components: {},
            },
          },
        },
      },
    ],
    entries: [{ kind: 'picture', list: 'terrain', name: 'ruby_mod:ruby_block', java: PICTURE }],
    leftOut: [],
  };
}

async function requestFor(record?: unknown): Promise<BedrockExportRequest> {
  const facts = (await TARGET?.loadBedrockAddonFacts?.()) as BedrockAddonFacts;
  const elements: BedrockAddonElement[] = [
    {
      element: { id: 'ruby_mod:ruby_block', kind: 'msm:block' },
      name: 'Ruby block',
      lowering: blockLowering(facts),
    },
  ];
  return {
    targetId: TARGET?.id ?? '',
    projectName: 'Ruby Mod',
    description: 'Rubies and more.',
    elements,
    assets: [PICTURE],
    output: 'mcaddon',
    ...(record === undefined ? {} : { record: record as never }),
  };
}

/** A made-up Bedrock world: a `level.dat` with its name and `db/CURRENT`. */
async function world(dir: string, name: string): Promise<void> {
  await mkdir(join(dir, 'db'), { recursive: true });
  await writeFile(
    join(dir, 'level.dat'),
    writeBedrockLevelDat(10, { t: 10, v: { LevelName: { t: 8, v: name } } }),
  );
  await writeFile(join(dir, 'db', 'CURRENT'), 'MANIFEST-000001\n');
}

async function written<T extends { ok: boolean }>(answer: T): Promise<Extract<T, { ok: true }>> {
  if (!answer.ok) throw new Error(JSON.stringify(answer));
  return answer as Extract<T, { ok: true }>;
}

beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), 'msm-bedrock-dev-'));
  root = join(base, 'Ruby Mod');
  appData = join(base, 'Roaming');
  localAppData = join(base, 'Local');
  msmHome = join(base, 'msm-home');
  await mkdir(join(root, 'assets/ruby_mod/textures/block'), { recursive: true });
  await writeFile(join(root, PICTURE), makePng(16, 16));
  links = [];
  chosen = null;
});

afterEach(async () => {
  await rm(base, { recursive: true, force: true });
});

describe('Test in Bedrock on Windows (made-up folders)', () => {
  it('has a target with Bedrock facts to test on', () => {
    expect(TARGET).toBeDefined();
  });

  it('writes both packs into the found development folders and asks for the link once', async () => {
    await mkdir(comMojang(), { recursive: true });
    const one = service();
    expect((await one.status()).folder).toEqual({
      kind: 'found',
      game: 'release',
      folder: comMojang().replaceAll('\\', '/'),
      message: BEDROCK_DEV_SENTENCES.found,
    });
    const answer = await written(await one.test(await requestFor()));
    expect(links).toEqual(['minecraft://']);
    expect(answer.opened).toBe(true);
    expect(answer.firstTime).toBe(true);
    expect(answer.packs).toEqual([
      { role: 'behaviour', name: 'Ruby Mod behaviour' },
      { role: 'resources', name: 'Ruby Mod resources' },
    ]);
    const behaviour = await readdir(join(comMojang(), 'development_behavior_packs'));
    const resources = await readdir(join(comMojang(), 'development_resource_packs'));
    expect(behaviour).toContain(answer.packs[0]?.name);
    expect(resources).toContain(answer.packs[1]?.name);
    const manifest = JSON.parse(
      await readFile(
        join(
          comMojang(),
          'development_behavior_packs',
          answer.packs[0]?.name ?? '',
          'manifest.json',
        ),
        'utf8',
      ),
    ) as { header: { uuid: string } };
    expect(manifest.header.uuid).toBe(
      (answer.recordJson as { uuids: { behaviour: string } }).uuids.behaviour,
    );
    expect(bedrockDevContract.test.response.safeParse(answer).success).toBe(true);
  });

  it('says the first time only once, and a second test with the record replaces its own folders', async () => {
    await mkdir(comMojang(), { recursive: true });
    const first = await written(await service().test(await requestFor()));
    const again = await written(await service().test(await requestFor(first.recordJson)));
    expect(again.firstTime).toBe(false);
    expect(again.recordJson).toEqual(first.recordJson);
    expect(await readdir(join(comMojang(), 'development_behavior_packs'))).toEqual([
      first.packs[0]?.name,
    ]);
    expect(links).toEqual(['minecraft://', 'minecraft://']);
  });

  it('keeps the record’s version: a test never moves what an export would use', async () => {
    await mkdir(comMojang(), { recursive: true });
    const record = {
      uuids: {
        behaviour: '11111111-1111-4111-8111-111111111111',
        behaviourData: '22222222-2222-4222-8222-222222222222',
        resources: '33333333-3333-4333-8333-333333333333',
        resourcesModule: '44444444-4444-4444-8444-444444444444',
      },
      version: [1, 0, 4],
    };
    const answer = await written(await service().test(await requestFor(record)));
    expect(answer.recordJson).toEqual(record);
  });

  it('opens Preview by its own link when only the Preview is found', async () => {
    await mkdir(comMojang('Minecraft Bedrock Preview'), { recursive: true });
    await written(await service().test(await requestFor()));
    expect(links).toEqual(['minecraft-preview://']);
  });

  it('Reload writes the packs and opens nothing', async () => {
    await mkdir(comMojang(), { recursive: true });
    const answer = await written(await service().reload(await requestFor()));
    expect(links).toEqual([]);
    expect(answer.opened).toBe(false);
    expect(await readdir(join(comMojang(), 'development_resource_packs'))).toHaveLength(1);
  });

  it('refuses the old Store game alone in words and writes nothing', async () => {
    const store = join(
      localAppData,
      'Packages',
      'Microsoft.MinecraftUWP_8wekyb3d8bbwe',
      'LocalState',
      'games',
      'com.mojang',
    );
    await mkdir(store, { recursive: true });
    const one = service();
    expect((await one.status()).folder.kind).toBe('update-bedrock');
    const answer = await one.test(await requestFor());
    expect(answer).toMatchObject({ ok: false, code: 'update-bedrock' });
    expect(answer.ok ? '' : answer.message).toMatch(/Update Minecraft Bedrock/);
    expect(await readdir(store)).toEqual([]);
    expect(links).toEqual([]);
  });

  it('says where to choose a folder when no Bedrock is found', async () => {
    const answer = await service().test(await requestFor());
    expect(answer).toMatchObject({ ok: false, code: 'no-folder' });
    expect(links).toEqual([]);
  });

  it('writes into a folder chosen in Settings, and forgets it on Use the one found', async () => {
    const mine = join(base, 'My Bedrock');
    await mkdir(mine, { recursive: true });
    chosen = mine;
    const one = service();
    const choice = await written(await one.chooseFolder());
    expect(choice.folder).toMatchObject({ kind: 'chosen', folder: mine });
    await written(await one.test(await requestFor()));
    expect(await readdir(join(mine, 'development_behavior_packs'))).toHaveLength(1);
    expect(links).toEqual(['minecraft://']);
    expect((await written(await one.useFoundFolder())).folder.kind).toBe('none');
  });

  it('lists the worlds by name and switches the packs on in a closed one, a backup first', async () => {
    await mkdir(comMojang(), { recursive: true });
    const worlds = join(
      appData,
      'Minecraft Bedrock',
      'Users',
      'Shared',
      'games',
      'com.mojang',
      'minecraftWorlds',
    );
    await world(join(worlds, 'AbCdEf='), 'Ruby world');
    await writeFile(join(worlds, 'AbCdEf=', 'world_behavior_packs.json'), '[]\n');
    const one = service({ now: () => new Date(2026, 11, 17, 10, 5, 9) });
    const list = await written(await one.worlds());
    expect(list.worlds).toEqual([{ id: 'world-1', name: 'Ruby world', game: 'release' }]);
    const put = await written(
      await one.putInWorld({ ...(await requestFor()), worldId: 'world-1' }),
    );
    expect(put.world).toBe('Ruby world');
    expect(put.lists).toEqual(['world_behavior_packs.json', 'world_resource_packs.json']);
    const record = put.recordJson as { uuids: { behaviour: string; resources: string } };
    const behaviour = JSON.parse(
      await readFile(join(worlds, 'AbCdEf=', 'world_behavior_packs.json'), 'utf8'),
    ) as { pack_id: string }[];
    const resources = JSON.parse(
      await readFile(join(worlds, 'AbCdEf=', 'world_resource_packs.json'), 'utf8'),
    ) as { pack_id: string }[];
    expect(behaviour.map((entry) => entry.pack_id)).toEqual([record.uuids.behaviour]);
    expect(resources.map((entry) => entry.pack_id)).toEqual([record.uuids.resources]);
    const backup = join(msmHome, 'backups', 'bedrock-worlds', 'AbCdEf=', '2026-12-17_10-05-09');
    expect((await readdir(backup)).sort()).toEqual([
      'msm-world-packs-backup.json',
      'world_behavior_packs.json',
    ]);
    expect(await readFile(join(backup, 'world_behavior_packs.json'), 'utf8')).toBe('[]\n');
    expect(links).toEqual([]);
  });

  it('refuses a world Bedrock has open and leaves its lists alone', async () => {
    await mkdir(comMojang(), { recursive: true });
    const worlds = join(comMojang(), 'minecraftWorlds');
    await world(join(worlds, 'open'), 'Open world');
    const one = service({
      readLock: async () => {
        throw Object.assign(new Error('busy'), { code: 'EBUSY' });
      },
    });
    await written(await one.worlds());
    const answer = await one.putInWorld({ ...(await requestFor()), worldId: 'world-1' });
    expect(answer).toMatchObject({ ok: false, code: 'open' });
    expect(await readdir(join(worlds, 'open'))).toEqual(['db', 'level.dat']);
  });

  it('refuses a world it does not know', async () => {
    const answer = await service().putInWorld({ ...(await requestFor()), worldId: 'world-9' });
    expect(answer).toMatchObject({ ok: false, code: 'unknown-world' });
  });
});

describe('Test in Bedrock on Mac and Linux', () => {
  for (const platform of ['darwin', 'linux']) {
    it(`gives Export for Bedrock on ${platform}: nothing written, nothing opened`, async () => {
      await mkdir(comMojang(), { recursive: true });
      const one = service({ env: { platform, appData, localAppData } });
      expect(await one.status()).toEqual({
        windows: false,
        folder: {
          kind: 'not-windows',
          game: null,
          folder: null,
          message: BEDROCK_DEV_SENTENCES.notWindows,
        },
      });
      expect(await one.test(await requestFor())).toMatchObject({ ok: false, code: 'not-windows' });
      expect(await one.worlds()).toMatchObject({ ok: false, code: 'not-windows' });
      expect(await one.chooseFolder()).toMatchObject({ ok: false, code: 'not-windows' });
      expect(await readdir(comMojang())).toEqual([]);
      expect(links).toEqual([]);
    });
  }
});

describe('the lazy entry and the end-to-end hook', () => {
  it('makes the service on the first call', async () => {
    await mkdir(comMojang(), { recursive: true });
    const lazy = createLazyBedrockDevService({
      currentRoot: async () => root,
      msmVersion: '1.5.40',
      msmHome,
      settings: createSettingsStore({
        msmHome,
        installEnv: { platform: 'win32', home: base, env: {} } as never,
      }),
      dialogs: { pickDirectory: async () => null },
      openExternal: async (url) => {
        links.push(url);
      },
      env: { platform: 'win32', appData, localAppData },
      fs: createNodeInstallFileSystem({ rename: true }),
    });
    expect((await lazy.status()).folder.kind).toBe('found');
  });

  it('stands a scratch folder for %APPDATA% and writes links to a file in an e2e run', async () => {
    expect(bedrockDevE2eDeps({})).toBeNull();
    const hook = bedrockDevE2eDeps({ MSM_E2E_BEDROCK_DEV_DIR: appData });
    expect(hook?.env).toEqual({ platform: 'win32', appData });
    await mkdir(appData, { recursive: true });
    await hook?.openExternal('minecraft://');
    expect(await readFile(join(appData, E2E_OPENED_LINKS_FILE), 'utf8')).toBe('minecraft://\n');
  });
});

describe('the settings Test in Bedrock keeps', () => {
  it('keeps the chosen folder and the first time, none written by default', async () => {
    const store = createSettingsStore({
      msmHome,
      installEnv: { platform: 'win32', home: base, env: {} } as never,
    });
    expect(await store.bedrockDevFolder()).toBeNull();
    expect(await store.bedrockDevHelpShown()).toBe(false);
    await store.setBedrockDevFolder(join(base, 'Bedrock'));
    await store.setBedrockDevHelpShown();
    const saved = JSON.parse(await readFile(join(msmHome, 'settings.json'), 'utf8')) as Record<
      string,
      unknown
    >;
    expect(saved.bedrockDevFolder).toBe(join(base, 'Bedrock'));
    expect(saved.bedrockDevHelpShown).toBe(true);
    expect(await store.get()).not.toHaveProperty('bedrockDevFolder');
    await store.setBedrockDevFolder(null);
    expect(await store.bedrockDevFolder()).toBeNull();
    await expect(store.setBedrockDevFolder('relative/folder')).rejects.toThrow(/absolute/);
  });
});
