import { describe, expect, it } from 'vitest';
import {
  MRPACK_DOWNLOAD_HOSTS,
  type MrpackIndex,
  MrpackReadError,
  mrpackOnClient,
  type OpenedPack,
  openPackArchive,
  planModpackFromMrpack,
  readMrpackIndex,
  safeInstancePath,
} from '../../src/index';
import {
  inFolder,
  jsonText,
  MADE_UP_GAME,
  MADE_UP_LOADER,
  type MadeUpFiles,
  type MadeUpMrpackOptions,
  madeUpHashes,
  madeUpModrinthFile,
  madeUpMrpack,
  madeUpOverrides,
  rangeOf,
  zipOf,
} from '../helpers/made-up-packs';

const TARGETS = [
  { id: 'mc-msm-made-up-8', mcVersion: 'msm-made-up-8' },
  { id: 'mc-msm-made-up-9', mcVersion: MADE_UP_GAME },
];

async function open(files: MadeUpFiles): Promise<OpenedPack> {
  const bytes = zipOf(files);
  return openPackArchive(rangeOf(bytes), bytes.byteLength);
}

async function read(options: MadeUpMrpackOptions = {}): Promise<MrpackIndex> {
  return readMrpackIndex(await open(madeUpMrpack(options)));
}

async function refusal(files: MadeUpFiles): Promise<MrpackReadError> {
  const error = await readMrpackIndex(await open(files)).catch((caught: unknown) => caught);
  expect(error).toBeInstanceOf(MrpackReadError);
  return error as MrpackReadError;
}

describe('readMrpackIndex', () => {
  it('reads the index field by field, skipping unknown fields', async () => {
    const index = await read({ index: { madeUpField: { deep: true } } });
    expect(index).toMatchObject({
      formatVersion: 1,
      name: 'MSM made-up modpack',
      versionId: '1.0.0',
      summary: 'Soft stone and made-up mods',
      minecraft: MADE_UP_GAME,
      loaders: [{ id: 'fabric-loader', version: MADE_UP_LOADER }],
      otherDependencies: [],
      skipped: [],
      overrides: [],
      found: [],
      outside: [],
    });
    expect(index.files).toEqual([
      {
        path: 'mods/msm-soft-stone.jar',
        ...madeUpHashes('a'),
        env: { client: 'required', server: 'required' },
        downloads: ['https://cdn.modrinth.com/data/MsmMadeUa/versions/MsmVersa/msm-soft-stone.jar'],
        hosts: ['cdn.modrinth.com'],
        fileSize: 1014,
      },
    ]);
  });

  it('reads every env value, and an unknown one as unknown', async () => {
    const values = ['required', 'optional', 'unsupported', 'unknown', 'sometimes'];
    const index = await read({
      files: values.map((value, at) =>
        madeUpModrinthFile(`msm-env-${at}`, String(at + 1), { client: value, server: 'optional' }),
      ),
    });
    expect(index.files.map((file) => file.env.client)).toEqual([
      'required',
      'optional',
      'unsupported',
      'unknown',
      'unknown',
    ]);
    expect(index.files.every((file) => file.env.server === 'optional')).toBe(true);
    expect(index.files.map(mrpackOnClient)).toEqual([true, true, false, true, true]);
  });

  it('names every loader and keeps unknown dependencies by name', async () => {
    const index = await read({
      index: {
        dependencies: {
          minecraft: MADE_UP_GAME,
          'quilt-loader': '0.0.2-msm',
          forge: '0.0.3-msm',
          neoforge: '0.0.4-msm',
          'msm-made-up-thing': '1',
        },
      },
    });
    expect(index.loaders.map((loader) => loader.id)).toEqual(['quilt-loader', 'forge', 'neoforge']);
    expect(index.otherDependencies).toEqual(['msm-made-up-thing']);
  });

  it('skips files without both hashes, a second file at a path and entries that are not files', async () => {
    const index = await read({
      files: [
        madeUpModrinthFile('msm-one', 'b'),
        { ...madeUpModrinthFile('msm-two', 'c'), hashes: { sha1: 'c'.repeat(40) } },
        { ...madeUpModrinthFile('MSM-ONE', 'd') },
        { notAPath: true } as never,
      ],
    });
    expect(index.files.map((file) => file.path)).toEqual(['mods/msm-one.jar']);
    expect(index.skipped).toEqual([
      { path: 'mods/msm-two.jar', reason: 'no-hashes' },
      { path: 'mods/MSM-ONE.jar', reason: 'duplicate' },
      { path: '', reason: 'not-a-file' },
    ]);
  });

  it('refuses a hostile path in the index', async () => {
    for (const path of [
      '../mods/x.jar',
      'mods/../../x.jar',
      '/etc/x.jar',
      'C:/x.jar',
      'C:x.jar',
      'mods\\x.jar',
      'mods//x.jar',
      'mods/CON.jar',
      'mods/x\u0000.jar',
      '',
    ]) {
      const error = await refusal(
        madeUpMrpack({ files: [{ ...madeUpModrinthFile('msm-x', 'e'), path }] }),
      );
      expect(error.code).toBe('path-outside');
      expect(error.message).toBe(
        'This modpack names a place outside the game folder, so MSM will not read it.',
      );
    }
    expect(safeInstancePath('./mods/./x.jar')).toBe('mods/x.jar');
  });

  it('refuses a pack with no index, a damaged index, another format or another game', async () => {
    expect((await refusal(madeUpMrpack({ noIndex: true, extra: { 'a.txt': 'x' } }))).code).toBe(
      'no-index',
    );
    expect((await refusal({ 'modrinth.index.json': '{ not json' })).code).toBe('damaged');
    expect((await refusal({ 'modrinth.index.json': '[1]' })).code).toBe('damaged');
    expect((await refusal(madeUpMrpack({ index: { formatVersion: 2 } }))).code).toBe('format');
    expect((await refusal(madeUpMrpack({ index: { game: 'msm-other-game' } }))).code).toBe(
      'not-minecraft',
    );
    const many = Array.from({ length: 4097 }, (_, at) => ({ path: `mods/${at}.jar` }));
    expect((await refusal(madeUpMrpack({ files: many }))).code).toBe('too-many-files');
  });

  it('lists overrides on each side and finds packs and jars by place', async () => {
    const index = await read({ overrides: madeUpOverrides(), extra: { 'msm-notes.txt': 'x' } });
    expect(index.outside).toEqual(['msm-notes.txt']);
    const sides = index.overrides.map((file) => `${file.side}:${file.path}`);
    expect(sides).toContain('both:config/msm-soft-stone.toml');
    expect(sides).toContain('client:options.txt');
    expect(sides).toContain('server:server.properties');
    expect(index.overrides.find((file) => file.path === 'mods/msm-own-helper.jar')).toMatchObject({
      side: 'both',
      entry: 'overrides/mods/msm-own-helper.jar',
      nested: true,
    });
    expect(
      index.found.map(({ path, side, kind, archive }) => ({ path, side, kind, archive })),
    ).toEqual([
      { path: 'datapacks/msm-made-up-data.zip', side: 'both', kind: 'datapack', archive: true },
      { path: 'mods/msm-own-helper.jar', side: 'both', kind: 'mod', archive: true },
      { path: 'resourcepacks/MSM looks', side: 'both', kind: 'resourcepack', archive: false },
      {
        path: 'resourcepacks/msm-made-up-looks.zip',
        side: 'client',
        kind: 'resourcepack',
        archive: true,
      },
      {
        path: 'saves/world/datapacks/msm-world-data',
        side: 'server',
        kind: 'datapack',
        archive: false,
      },
      {
        path: 'shaderpacks/msm-made-up-shader',
        side: 'client',
        kind: 'shaderpack',
        archive: false,
      },
    ]);
    const looks = index.found.find((pack) => pack.path === 'resourcepacks/MSM looks');
    expect(looks?.files).toContain('resourcepacks/MSM looks/pack.mcmeta');
    expect(index.overrides.map(mrpackOnClient)).toEqual(
      index.overrides.map((file) => file.side !== 'server'),
    );
  });

  it('keeps a path given in both overrides and client-overrides once per side', async () => {
    const index = await read({
      overrides: { both: { 'config/a.txt': 'both' }, client: { 'config/a.txt': 'client' } },
    });
    expect(index.overrides.map((file) => `${file.side}:${file.path}`)).toEqual([
      'both:config/a.txt',
      'client:config/a.txt',
    ]);
  });

  it('reads a modpack zipped inside one folder', async () => {
    const index = await readMrpackIndex(
      await open(inFolder('MSM pack', madeUpMrpack({ overrides: { both: { 'a.txt': 'a' } } }))),
    );
    expect(index.overrides).toMatchObject([{ path: 'a.txt', entry: 'MSM pack/overrides/a.txt' }]);
  });

  it('reads 300 files within two seconds', async () => {
    const files = Array.from({ length: 300 }, (_, at) =>
      madeUpModrinthFile(`msm-mod-${at}`, (at % 16).toString(16)),
    );
    const overrides: MadeUpFiles = {};
    for (let at = 0; at < 300; at += 1) overrides[`config/msm-${at}.toml`] = `n = ${at}\n`;
    const started = performance.now();
    const index = await read({ files, overrides: { both: overrides } });
    const plan = planModpackFromMrpack(index, TARGETS);
    expect(performance.now() - started).toBeLessThan(2000);
    expect(index.files).toHaveLength(300);
    expect(plan.ok && plan.kept.length).toBe(300);
  });
});

describe('planModpackFromMrpack', () => {
  it('chooses the target by its Minecraft version and sorts files by host', async () => {
    const github = {
      path: 'resourcepacks/msm-hub.zip',
      hashes: madeUpHashes('1'),
      downloads: ['https://github.com/msm-made-up/hub/releases/download/v1/msm-hub.zip'],
      fileSize: 10,
    };
    const modrinthPack = {
      path: 'resourcepacks/msm-cdn.zip',
      hashes: madeUpHashes('2'),
      downloads: ['https://cdn.modrinth.com/data/MsmMadeU2/versions/MsmVers2/msm-cdn.zip'],
      fileSize: 10,
    };
    const elsewhere = {
      path: 'mods/msm-elsewhere.jar',
      hashes: madeUpHashes('3'),
      downloads: ['https://msm-made-up.invalid/msm-elsewhere.jar', 'ftp://msm.invalid/x.jar'],
      fileSize: 10,
    };
    const plain = {
      path: 'mods/msm-plain.jar',
      hashes: madeUpHashes('4'),
      downloads: ['http://github.com/msm-made-up/plain.jar'],
      fileSize: 10,
    };
    const none = {
      path: 'mods/msm-none.jar',
      hashes: madeUpHashes('5'),
      downloads: [],
      fileSize: 1,
    };
    const index = await read({
      files: [
        madeUpModrinthFile('msm-soft-stone', 'a'),
        github,
        modrinthPack,
        elsewhere,
        plain,
        none,
      ],
      overrides: madeUpOverrides(),
    });
    const plan = planModpackFromMrpack(index, TARGETS);
    if (!plan.ok) throw new Error(plan.sentence);
    expect(plan.targetId).toBe('mc-msm-made-up-9');
    expect(plan.minecraft).toBe(MADE_UP_GAME);
    expect(plan.fabricLoader).toBe(MADE_UP_LOADER);
    expect(plan.modrinthMods.map((entry) => entry.file.path)).toEqual(['mods/msm-soft-stone.jar']);
    expect(plan.downloads.map((entry) => entry.file.path)).toEqual([
      'resourcepacks/msm-hub.zip',
      'resourcepacks/msm-cdn.zip',
    ]);
    expect(plan.refused.map((entry) => entry.sentence)).toEqual([
      'msm-elsewhere.jar comes from msm-made-up.invalid, which modpacks may not download from, so MSM leaves it out.',
      'msm-plain.jar would be downloaded without a secure connection, so MSM leaves it out.',
      'msm-none.jar has no address to download it from, so MSM leaves it out.',
    ]);
    expect(plan.kept).toBe(index.overrides);
    expect(plan.found).toBe(index.found);
    expect(MRPACK_DOWNLOAD_HOSTS).toContain('raw.githubusercontent.com');
  });

  it('leaves out a file from gitlab.com, which Modrinth does not list (FX8)', async () => {
    const gitlab = {
      path: 'mods/msm-gitlab.jar',
      hashes: madeUpHashes('6'),
      downloads: ['https://gitlab.com/msm-made-up/mod/-/raw/main/msm-gitlab.jar'],
      fileSize: 10,
    };
    const plan = planModpackFromMrpack(
      await read({ files: [gitlab], overrides: madeUpOverrides() }),
      TARGETS,
    );
    if (!plan.ok) throw new Error(plan.sentence);
    expect(MRPACK_DOWNLOAD_HOSTS).toEqual([
      'cdn.modrinth.com',
      'github.com',
      'raw.githubusercontent.com',
    ]);
    expect(plan.downloads).toEqual([]);
    expect(plan.modrinthMods).toEqual([]);
    expect(plan.refused.map((entry) => entry.sentence)).toEqual([
      'msm-gitlab.jar comes from gitlab.com, which modpacks may not download from, so MSM leaves it out.',
    ]);
  });

  it('takes a pack that names no loader', async () => {
    const plan = planModpackFromMrpack(
      await read({ index: { dependencies: { minecraft: MADE_UP_GAME } } }),
      TARGETS,
    );
    expect(plan).toMatchObject({ ok: true, fabricLoader: null });
  });

  it('refuses another Minecraft version, naming both', async () => {
    const plan = planModpackFromMrpack(
      await read({ index: { dependencies: { minecraft: 'msm-made-up-1' } } }),
      TARGETS,
    );
    expect(plan).toEqual({
      ok: false,
      reasons: ['minecraft-version'],
      minecraft: 'msm-made-up-1',
      loaders: [],
      sentence:
        'This modpack is for Minecraft msm-made-up-1, and MSM makes modpacks for Minecraft msm-made-up-8 and msm-made-up-9. MSM cannot bring it in.',
    });
  });

  it('refuses another loader by name', async () => {
    for (const [loader, words] of [
      ['quilt-loader', 'Quilt'],
      ['forge', 'Forge'],
      ['neoforge', 'NeoForge'],
    ] as const) {
      const plan = planModpackFromMrpack(
        await read({ index: { dependencies: { minecraft: MADE_UP_GAME, [loader]: '1' } } }),
        TARGETS,
      );
      expect(plan).toEqual({
        ok: false,
        reasons: ['loader'],
        minecraft: MADE_UP_GAME,
        loaders: [words],
        sentence: `This modpack is made for ${words}, and MSM makes modpacks for Fabric only. MSM cannot bring it in.`,
      });
    }
  });

  it('names both when the version and the loader are wrong, or no version is given', async () => {
    const both = planModpackFromMrpack(
      await read({
        index: { dependencies: { minecraft: 'msm-made-up-1', forge: '1', 'quilt-loader': '2' } },
      }),
      TARGETS.slice(1),
    );
    expect(both).toMatchObject({
      ok: false,
      reasons: ['minecraft-version', 'loader'],
      sentence:
        'This modpack is for Minecraft msm-made-up-1, and MSM makes modpacks for Minecraft msm-made-up-9. It is made for Forge and Quilt, and MSM makes modpacks for Fabric only. MSM cannot bring it in.',
    });
    const unnamed = planModpackFromMrpack(await read({ index: { dependencies: {} } }), TARGETS);
    expect(unnamed).toMatchObject({
      ok: false,
      reasons: ['no-minecraft'],
      minecraft: null,
      sentence: 'This modpack does not say which Minecraft it is for. MSM cannot bring it in.',
    });
  });

  it('reads the index text exactly as the writer lays it out', async () => {
    // The writer's layout (`@msm/exporters` `createMrpack`): the index as 2-space JSON, member
    // jars in `overrides/mods/`, kept files in their side's folder.
    const files: MadeUpFiles = {
      'modrinth.index.json': jsonText({
        dependencies: { 'fabric-loader': MADE_UP_LOADER, minecraft: MADE_UP_GAME },
        files: [
          {
            downloads: ['https://cdn.modrinth.com/data/MsmMadeUa/versions/MsmVersa/msm-a.jar'],
            env: { client: 'unsupported', server: 'required' },
            fileSize: 5,
            hashes: madeUpHashes('a'),
            path: 'mods/msm-a.jar',
          },
        ],
        formatVersion: 1,
        game: 'minecraft',
        name: 'MSM pack',
        versionId: '2.0.0',
      }),
      'client-overrides/options.txt': 'x',
      'overrides/mods/msm_member.jar': new Uint8Array([1, 2, 3]),
      'server-overrides/server.properties': 'y',
    };
    const index = await readMrpackIndex(await open(files));
    expect(index.files[0]?.env).toEqual({ client: 'unsupported', server: 'required' });
    expect(index.overrides.map((file) => [file.side, file.path, file.size])).toEqual([
      ['both', 'mods/msm_member.jar', 3],
      ['client', 'options.txt', 1],
      ['server', 'server.properties', 1],
    ]);
  });
});
