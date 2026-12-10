/**
 * One valid and one invalid request and response for every `bringIn:*` and `onlinePacks:*`
 * channel (B1240), for `ipc-contract.test.ts`'s table. MSM's own made-up names only.
 */
import type {
  BringInOpened,
  BringInPlatform,
  OnlinePacksPlatform,
} from '../../src/shared/bring-in';

const sha512 = 'a'.repeat(128);
const sha1 = 'b'.repeat(40);

export const bringInOpenedSample: BringInOpened = {
  handle: 'pack-0a1b2c3d4e5f6071',
  name: 'msm-made-up-pack.zip',
  source: 'archive',
  fileBytes: 1200,
  sha512,
  sha1,
  identity: { kind: 'datapack', hasPackMeta: true, hasData: true, hasAssets: false },
  rootPrefix: '',
  packMeta: {
    ok: true,
    meta: {
      packFormat: { major: 1, minor: 0 },
      supportedFormats: null,
      minFormat: null,
      maxFormat: null,
      range: { min: { major: 1, minor: 0 }, max: { major: 1, minor: 0 } },
      description: 'An MSM made-up pack',
      descriptionText: 'An MSM made-up pack',
      overlays: [],
      filter: [],
      features: [],
      lenient: { byteOrderMark: false, comments: true, trailingCommas: false },
      problems: [],
      json: { pack: { pack_format: 1, description: 'An MSM made-up pack' } },
    },
  },
  mod: null,
  entries: [
    { path: 'pack.mcmeta', size: 60, kind: 'mcmeta', nested: false, tooLarge: false },
    {
      path: 'data/msm_test/recipe/made_up.json',
      size: 40,
      kind: 'json',
      nested: false,
      tooLarge: false,
    },
  ],
  junk: [{ path: '__MACOSX/pack.mcmeta', size: 4 }],
  outside: [],
  totalBytes: 100,
  originalKeepable: true,
};

const modrinthVersion = {
  versionId: 'MSMver01',
  projectId: 'MSMproj1',
  name: 'Made-up 1.0',
  versionNumber: '1.0',
  published: '2026-12-10T00:00:00Z',
  loaders: ['datapack'],
  gameVersions: ['1.0-test'],
  files: [
    {
      fileName: 'made-up.zip',
      size: 1200,
      primary: true,
      url: 'https://cdn.modrinth.com/data/MSMproj1/versions/MSMver01/made-up.zip',
      sha1,
      sha512,
    },
  ],
};

const failure = {
  ok: false,
  code: 'rate-limited',
  message: 'Modrinth asked MCSuperMods to slow down. Try again in 5 seconds.',
  retryAfterSeconds: 5,
};

type Samples<P> = Record<
  keyof Omit<P, 'onProgress'>,
  { request: [unknown, unknown]; response: [unknown, unknown] }
>;

export const bringInSamples: Samples<BringInPlatform> = {
  open: {
    request: [
      { source: { type: 'download', sha512, fileName: 'made-up.zip' }, progressId: 'open-1' },
      { source: { type: 'download', sha512: '../x', fileName: 'made-up.zip' } },
    ],
    response: [
      { ok: true, opened: bringInOpenedSample },
      { ok: false, reason: 'MSM found no data pack.', kind: 'unknown' },
    ],
  },
  read: {
    request: [
      { handle: 'pack-0a1b', files: [{ path: 'data/msm_test/recipe/made_up.json', from: 0 }] },
      { handle: 'pack-0a1b', files: [{ path: '../escape.json' }] },
    ],
    response: [
      [
        {
          path: 'data/msm_test/recipe/made_up.json',
          ok: true,
          bytes: new Uint8Array([123, 125]),
          from: 0,
          size: 2,
        },
        { path: 'x.class', ok: false, reason: 'not-allowed', message: 'MSM does not read code.' },
      ],
      [{ path: 'a.json', ok: false, reason: 'gone', message: 'x' }],
    ],
  },
  close: {
    request: [{ handle: 'pack-0a1b' }, { handle: 'pack 0a1b' }],
    response: [undefined, 1],
  },
  writeProject: {
    request: [
      {
        handle: 'pack-0a1b',
        parent: '/home/a/mods',
        folderName: 'Made-up pack',
        files: [{ path: 'msm.project.json', text: '{}' }],
        copies: [{ from: 'assets/msm_test/textures/a.png', to: 'assets/msm_test/textures/a.png' }],
        keepOriginal: true,
        progressId: 'write-1',
      },
      {
        handle: 'pack-0a1b',
        parent: '/home/a/mods',
        folderName: '../escape',
        files: [{ path: 'msm.project.json', text: '{}' }],
        copies: [],
        keepOriginal: false,
      },
    ],
    response: [
      {
        ok: true,
        root: '/home/a/mods/Made-up pack',
        files: 1,
        copied: 1,
        bytes: 9,
        original: 'kept',
      },
      {
        ok: true,
        root: '/home/a/mods/Made-up pack',
        files: 1,
        copied: 1,
        bytes: 9,
        original: 'yes',
      },
    ],
  },
  gameSources: {
    request: [undefined, { all: true }],
    response: [
      {
        sources: [
          {
            id: 'game-1',
            type: 'datapack',
            name: 'made-up-pack.zip',
            isFolder: false,
            size: 1200,
            gameFolder: { id: 'prism:Made_up', name: 'Made up' },
            world: { folder: 'New World', name: 'My made-up world' },
          },
        ],
        cut: false,
      },
      { sources: [{ id: 'game 1' }], cut: false },
    ],
  },
  registered: {
    request: [{ mcVersion: '1.0-test' }, { mcVersion: '../1.0' }],
    response: [
      {
        readAt: '2026-12-10T00:00:00.000Z',
        file: {
          formatVersion: 1,
          mcVersion: '1.0-test',
          namespaces: {
            msm_test: {
              blocks: [{ id: 'msm_test:amber', hardness: 1.5, resistance: 6, light: 0 }],
              items: [{ id: 'msm_test:amber', maxStack: 64, maxDamage: 0, food: false }],
              entities: [
                { id: 'msm_test:darter', category: 'water_creature', width: 0.5, height: 0.3 },
              ],
              sounds: ['msm_test:darter.swim'],
            },
          },
        },
      },
      { readAt: 'now', file: { formatVersion: 2, mcVersion: '1.0-test', namespaces: {} } },
    ],
  },
};

export const onlinePacksSamples: Samples<OnlinePacksPlatform> = {
  search: {
    request: [
      { query: 'made up', type: 'datapack', mcVersion: '1.0-test', sort: 'downloads', offset: 0 },
      { query: 'made up', type: 'shader' },
    ],
    response: [
      {
        ok: true,
        hits: [
          {
            projectId: 'MSMproj1',
            slug: 'made-up-pack',
            title: 'Made-up pack',
            author: 'msm',
            description: 'An MSM made-up pack',
            downloads: 3,
            iconUrl: null,
            licenceId: 'MIT',
            updated: '2026-12-10T00:00:00Z',
            types: ['datapack'],
          },
        ],
        total: 1,
        offset: 0,
        limit: 20,
      },
      { ok: true, hits: [], total: -1, offset: 0, limit: 20 },
    ],
  },
  project: {
    request: [{ id: 'made-up-pack' }, { id: '../x' }],
    response: [
      { ok: true, project: null },
      { ok: false, code: 'nope', message: 'x' },
    ],
  },
  versions: {
    request: [
      { id: 'MSMproj1', loaders: ['datapack'], mcVersion: '1.0-test' },
      { id: 'MSMproj1', loaders: ['Data Pack'] },
    ],
    response: [
      { ok: true, versions: [modrinthVersion] },
      { ok: true, versions: [{}] },
    ],
  },
  download: {
    request: [
      { file: { fileName: 'made-up.zip', url: modrinthVersion.files[0]?.url, size: 1200, sha512 } },
      { file: { fileName: 'made-up.zip', url: 'x', size: 1200, sha512: 'abc' } },
    ],
    response: [
      { ok: true, download: { sha512, fileName: 'made-up.zip', size: 1200 } },
      { ok: true, download: { sha512, fileName: '../made-up.zip', size: 1200 } },
    ],
  },
  byHash: {
    request: [{ sha1 }, { sha1: 'not a hash' }],
    response: [failure, { ok: true }],
  },
};
