import { strFromU8, strToU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import {
  chooseMrpackFabricLoader,
  compareFabricLoaderVersions,
  createMrpack,
  MRPACK_OVERRIDES_FOLDERS,
  type MrpackCommonInput,
  type MrpackDownload,
  type MrpackEnv,
  type MrpackInput,
  type MrpackKeptFile,
  mrpackFileName,
  mrpackIndex,
} from '../src/index';

const fabricApi = {
  fileName: 'fabric-api-0.1.0+test.jar',
  url: 'https://cdn.modrinth.com/data/P7dR8mSH/versions/abcdefgh/fabric-api-0.1.0%2Btest.jar',
  sha1: '1'.repeat(40),
  sha512: '2'.repeat(128),
  size: 10,
};

function input(overrides: Partial<MrpackCommonInput> = {}): MrpackInput {
  return {
    name: 'Ruby pack',
    version: '1.0.0',
    minecraft: '9.9-msm-test',
    fabricLoader: '0.20.1',
    downloads: [fabricApi],
    jars: [
      { fileName: 'ruby_mod.jar', data: new Uint8Array([1, 2, 3]) },
      { fileName: 'golem.jar', data: new Uint8Array([4]) },
    ],
    ...overrides,
  };
}

describe('mrpack', () => {
  it('writes the index and the member jars as overrides', () => {
    const files = unzipSync(createMrpack(input({ summary: 'Shiny' })));
    expect(Object.keys(files).sort()).toEqual([
      'modrinth.index.json',
      'overrides/mods/golem.jar',
      'overrides/mods/ruby_mod.jar',
    ]);
    expect(files['overrides/mods/ruby_mod.jar']).toEqual(new Uint8Array([1, 2, 3]));
    expect(JSON.parse(strFromU8(files['modrinth.index.json'] ?? new Uint8Array()))).toEqual({
      dependencies: { 'fabric-loader': '0.20.1', minecraft: '9.9-msm-test' },
      files: [
        {
          downloads: [fabricApi.url],
          env: { client: 'required', server: 'required' },
          fileSize: 10,
          hashes: { sha1: fabricApi.sha1, sha512: fabricApi.sha512 },
          path: 'mods/fabric-api-0.1.0+test.jar',
        },
      ],
      formatVersion: 1,
      game: 'minecraft',
      name: 'Ruby pack',
      summary: 'Shiny',
      versionId: '1.0.0',
    });
  });

  it('names NeoForge in place of Fabric Loader for a NeoForge modpack (ADR 0159 D6)', () => {
    const { fabricLoader: _fabric, ...rest } = input({ downloads: [] });
    const index = mrpackIndex({ ...rest, neoforge: '99.0.1-beta' });
    expect(JSON.parse(JSON.stringify(index.dependencies))).toStrictEqual({
      minecraft: '9.9-msm-test',
      neoforge: '99.0.1-beta',
    });
    const fabric = mrpackIndex(input());
    expect(JSON.stringify(fabric.dependencies)).toBe(
      '{"fabric-loader":"0.20.1","minecraft":"9.9-msm-test"}',
    );
  });

  it('is deterministic', () => {
    expect(createMrpack(input())).toEqual(createMrpack(input()));
    expect(mrpackIndex(input())).not.toHaveProperty('summary');
  });

  it('refuses unsafe or clashing file names', () => {
    expect(() =>
      createMrpack(input({ jars: [{ fileName: '../x.jar', data: new Uint8Array() }] })),
    ).toThrow();
    expect(() =>
      createMrpack(
        input({ jars: [{ fileName: 'Fabric-API-0.1.0+test.jar', data: new Uint8Array() }] }),
      ),
    ).toThrow(/Two files/);
  });

  it('names the file after the modpack', () => {
    expect(mrpackFileName('Ruby pack', '1.0.0')).toBe('Ruby pack-1.0.0.mrpack');
    expect(mrpackFileName('a/b:c', '')).toBe('a_b_c-modpack.mrpack');
  });

  it('writes kept files to the overrides folder of their side', () => {
    const files = unzipSync(
      createMrpack(
        input({
          kept: [
            { path: 'server.properties', side: 'server', data: strToU8('motd=MSM') },
            { path: 'config/msm.toml', side: 'both', data: strToU8('a = 1') },
            { path: 'config/msm.toml', side: 'client', data: strToU8('a = 2') },
            { path: 'resourcepacks/MSM looks.zip', side: 'client', data: new Uint8Array([9]) },
          ],
        }),
      ),
    );
    expect(Object.keys(files).sort()).toEqual([
      'client-overrides/config/msm.toml',
      'client-overrides/resourcepacks/MSM looks.zip',
      'modrinth.index.json',
      'overrides/config/msm.toml',
      'overrides/mods/golem.jar',
      'overrides/mods/ruby_mod.jar',
      'server-overrides/server.properties',
    ]);
    expect(strFromU8(files['client-overrides/config/msm.toml'] ?? new Uint8Array())).toBe('a = 2');
  });

  it("writes each download's env as given, required by default", () => {
    const index = mrpackIndex(
      input({
        downloads: [
          fabricApi,
          {
            ...fabricApi,
            fileName: 'msm-server-only.jar',
            env: { client: 'unsupported', server: 'required' },
          },
          {
            ...fabricApi,
            fileName: 'msm-maybe.jar',
            env: { client: 'optional', server: 'unknown' },
          },
        ],
      }),
    ) as { files: { path: string; env: unknown }[] };
    expect(index.files.map((file) => [file.path, file.env])).toEqual([
      ['mods/fabric-api-0.1.0+test.jar', { client: 'required', server: 'required' }],
      ['mods/msm-maybe.jar', { client: 'optional', server: 'unknown' }],
      ['mods/msm-server-only.jar', { client: 'unsupported', server: 'required' }],
    ]);
  });

  it('writes the same bytes without kept files as with an empty list', () => {
    expect(createMrpack(input({ kept: [] }))).toEqual(createMrpack(input()));
  });

  it('refuses unsafe kept paths and two files at one place', () => {
    for (const path of ['../x', '/x', 'C:/x', 'a\\b', 'a//b', 'aux.txt', '']) {
      expect(() =>
        createMrpack(input({ kept: [{ path, side: 'both', data: new Uint8Array() }] })),
      ).toThrow(/not a path in the game folder/);
    }
    expect(() =>
      createMrpack(
        input({ kept: [{ path: 'mods/Golem.jar', side: 'client', data: new Uint8Array() }] }),
      ),
    ).toThrow(/Two files/);
    expect(() =>
      createMrpack(
        input({
          kept: [
            { path: 'config/a', side: 'both', data: new Uint8Array() },
            { path: 'config/A', side: 'both', data: new Uint8Array() },
          ],
        }),
      ),
    ).toThrow(/Two files/);
  });

  it('round-trips the index and kept files, equal once parsed', () => {
    const downloads: MrpackDownload[] = [
      { ...fabricApi, env: { client: 'required', server: 'optional' } },
      {
        ...fabricApi,
        fileName: 'msm-client.jar',
        sha1: '3'.repeat(40),
        env: { client: 'required', server: 'unsupported' },
      },
    ];
    const kept: MrpackKeptFile[] = [
      { path: 'config/msm.toml', side: 'both', data: strToU8('a = 1') },
      { path: 'options.txt', side: 'client', data: strToU8('msm:true') },
      { path: 'server.properties', side: 'server', data: strToU8('motd=MSM') },
    ];
    const written = input({ summary: 'Round trip', downloads, kept, jars: [] });
    const read = parseMrpack(createMrpack(written));
    expect(read).toEqual({
      name: written.name,
      version: written.version,
      summary: written.summary,
      minecraft: written.minecraft,
      fabricLoader: written.fabricLoader,
      downloads: [...downloads].sort((a, b) => (a.fileName < b.fileName ? -1 : 1)),
      kept,
    });
  });
});

/** Reads a `.mrpack` back into the writer's input, as a reader would: the test's own parser. */
function parseMrpack(bytes: Uint8Array): Omit<MrpackInput, 'jars'> {
  const files = unzipSync(bytes);
  const index = JSON.parse(strFromU8(files['modrinth.index.json'] ?? new Uint8Array())) as {
    name: string;
    versionId: string;
    summary?: string;
    dependencies: Record<string, string>;
    files: {
      path: string;
      downloads: string[];
      env: MrpackEnv;
      fileSize: number;
      hashes: { sha1: string; sha512: string };
    }[];
  };
  const kept: MrpackKeptFile[] = [];
  for (const [path, data] of Object.entries(files)) {
    for (const [side, folder] of Object.entries(MRPACK_OVERRIDES_FOLDERS)) {
      if (path.startsWith(`${folder}/`)) {
        kept.push({
          path: path.slice(folder.length + 1),
          side: side as MrpackKeptFile['side'],
          data,
        });
      }
    }
  }
  return {
    name: index.name,
    version: index.versionId,
    ...(index.summary === undefined ? {} : { summary: index.summary }),
    minecraft: index.dependencies.minecraft ?? '',
    fabricLoader: index.dependencies['fabric-loader'] ?? '',
    downloads: index.files.map((file) => ({
      fileName: file.path.slice('mods/'.length),
      url: file.downloads[0] ?? '',
      sha1: file.hashes.sha1,
      sha512: file.hashes.sha512,
      size: file.fileSize,
      env: file.env,
    })),
    kept: kept.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0)),
  };
}

describe("the modpack's own Fabric Loader (ADR 0151 F19, B1351)", () => {
  it('compares loader versions number by number', () => {
    expect(compareFabricLoaderVersions('0.20.1', '0.20.1')).toBe(0);
    expect(compareFabricLoaderVersions('0.20', '0.20.0')).toBe(0);
    expect(compareFabricLoaderVersions('0.20.10', '0.20.9')).toBe(1);
    expect(compareFabricLoaderVersions('0.9.0', '0.20.1')).toBe(-1);
    expect(compareFabricLoaderVersions('1.0.0', '0.99.99')).toBe(1);
    expect(compareFabricLoaderVersions('0.20.1+build.3', '0.20.1')).toBe(0);
  });

  it('puts a pre-release before its release and compares pre-releases part by part', () => {
    expect(compareFabricLoaderVersions('0.21.0-beta.1', '0.21.0')).toBe(-1);
    expect(compareFabricLoaderVersions('0.21.0', '0.21.0-beta.1')).toBe(1);
    expect(compareFabricLoaderVersions('0.21.0-beta.2', '0.21.0-beta.10')).toBe(-1);
    expect(compareFabricLoaderVersions('0.21.0-alpha', '0.21.0-beta')).toBe(-1);
    expect(compareFabricLoaderVersions('0.21.0-beta', '0.21.0-beta.1')).toBe(-1);
    expect(compareFabricLoaderVersions('0.21.0-1', '0.21.0-rc')).toBe(-1);
    expect(compareFabricLoaderVersions('0.21.0-beta.1', '0.20.1')).toBe(1);
  });

  it('cannot compare what is not a version', () => {
    expect(compareFabricLoaderVersions('latest', '0.20.1')).toBeNull();
    expect(compareFabricLoaderVersions('0.20.1', '')).toBeNull();
  });

  it("writes the pack's own loader when newer or equal, else the target's", () => {
    expect(chooseMrpackFabricLoader(undefined, '0.20.1')).toEqual({
      version: '0.20.1',
      setAside: null,
    });
    expect(chooseMrpackFabricLoader('0.21.0', '0.20.1')).toEqual({
      version: '0.21.0',
      setAside: null,
    });
    expect(chooseMrpackFabricLoader('0.20.1', '0.20.1')).toEqual({
      version: '0.20.1',
      setAside: null,
    });
    expect(chooseMrpackFabricLoader('0.16.14', '0.20.1')).toEqual({
      version: '0.20.1',
      setAside: '0.16.14',
    });
  });
});
