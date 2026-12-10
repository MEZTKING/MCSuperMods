import { describe, expect, it } from 'vitest';
import {
  ModrinthError,
  modrinthProject,
  modrinthVersionByHash,
  modrinthVersions,
  primaryFile,
} from '../../src/index';
import { API, fakeModrinth, GAME, hex } from './fake';

const project = {
  id: 'AbCd1234',
  slug: 'msm-made-up-trees',
  project_type: 'datapack',
  title: 'Made-up Trees',
  description: 'Trees MSM made up for this test.',
  license: {
    id: 'LicenseRef-Custom',
    name: 'The made-up licence',
    url: 'https://example.com/made-up-licence',
  },
  source_url: 'https://example.com/source',
  issues_url: 'javascript:alert(1)',
  icon_url: 'https://cdn.modrinth.com/data/AbCd1234/icon.png',
  team: 'TEAM0001',
};

const members = [
  { user: { username: 'msm_tester', name: 'MSM Tester' }, role: 'Owner' },
  { user: { username: 'msm_helper' }, role: 'Member' },
  { user: {}, role: 'Ghost' },
];

const file = (name: string, primary: boolean, digit: string): Record<string, unknown> => ({
  filename: name,
  size: 2048,
  primary,
  url: `https://cdn.modrinth.com/data/AbCd1234/versions/V/${name}`,
  hashes: { sha1: hex(digit, 40), sha512: hex(digit, 128) },
});

const versions = [
  {
    id: 'OLDER001',
    project_id: 'AbCd1234',
    name: 'Made-up Trees 1.0',
    version_number: '1.0.0',
    date_published: '2026-10-01T00:00:00Z',
    loaders: ['datapack'],
    game_versions: [GAME],
    files: [file('trees-1.0.zip', true, 'a')],
  },
  {
    id: 'NEWER002',
    project_id: 'AbCd1234',
    name: 'Made-up Trees 1.1',
    version_number: '1.1.0',
    date_published: '2026-11-01T00:00:00Z',
    loaders: ['datapack'],
    game_versions: [GAME],
    files: [
      file('trees-1.1-extras.zip', false, 'b'),
      file('trees-1.1.zip', true, 'c'),
      { ...file('../escape.zip', false, 'd') },
      { ...file('elsewhere.zip', false, 'e'), url: 'https://example.com/elsewhere.zip' },
      { ...file('BADHASH.zip', false, 'f'), hashes: { sha1: 'XYZ', sha512: 42 } },
    ],
  },
  { name: 'A version with no id' },
];

function rejection(run: Promise<unknown>): Promise<ModrinthError> {
  return run.then(
    () => {
      throw new Error('The call did not fail.');
    },
    (error: unknown) => {
      if (!(error instanceof ModrinthError)) throw error;
      return error;
    },
  );
}

describe('modrinthProject', () => {
  it('reads the licence, the links, the page and the team', async () => {
    const { api, asked } = fakeModrinth({
      [`${API}/project/msm-made-up-trees`]: { json: project },
      [`${API}/project/AbCd1234/members`]: { json: members },
    });
    expect(await modrinthProject(api, 'msm-made-up-trees')).toEqual({
      projectId: 'AbCd1234',
      slug: 'msm-made-up-trees',
      title: 'Made-up Trees',
      description: 'Trees MSM made up for this test.',
      types: ['datapack'],
      licence: {
        id: 'LicenseRef-Custom',
        name: 'The made-up licence',
        url: 'https://example.com/made-up-licence',
      },
      sourceUrl: 'https://example.com/source',
      // Only web pages are kept as links.
      issuesUrl: null,
      pageUrl: 'https://modrinth.com/datapack/msm-made-up-trees',
      iconUrl: 'https://cdn.modrinth.com/data/AbCd1234/icon.png',
      members: ['msm_tester', 'msm_helper'],
    });
    expect(asked).toEqual([`${API}/project/msm-made-up-trees`, `${API}/project/AbCd1234/members`]);
  });

  it('answers null for a project Modrinth does not know, and an empty team when it lists none', async () => {
    const { api } = fakeModrinth({
      [`${API}/project/AbCd1234`]: { json: { id: 'AbCd1234', license: 'MIT' } },
      [`${API}/project/AbCd1234/members`]: { status: 404 },
    });
    expect(await modrinthProject(api, 'nobody-made-this')).toBeNull();
    const bare = await modrinthProject(api, 'AbCd1234');
    expect(bare?.members).toEqual([]);
    expect(bare?.licence).toEqual({ id: '', name: '', url: null });
    expect(bare?.types).toEqual([]);
    expect(bare?.pageUrl).toBe('https://modrinth.com/project/AbCd1234');
  });

  it('refuses an id that could leave the project path, before sending anything', async () => {
    const { api, asked } = fakeModrinth({});
    expect((await rejection(modrinthProject(api, '../search'))).code).toBe('bad-request');
    expect((await rejection(modrinthProject(api, 'two words'))).code).toBe('bad-request');
    expect(asked).toEqual([]);
  });
});

describe('modrinthVersions', () => {
  it('lists the versions for the loaders and version, the newest first, with safe files only', async () => {
    const { api, asked } = fakeModrinth({
      [`${API}/project/AbCd1234/version`]: { json: versions },
    });
    const listed = await modrinthVersions(api, 'AbCd1234', {
      loaders: ['datapack'],
      mcVersion: GAME,
    });
    const url = new URL(asked[0] as string);
    expect(url.pathname).toBe('/v2/project/AbCd1234/version');
    expect(url.searchParams.get('loaders')).toBe('["datapack"]');
    expect(url.searchParams.get('game_versions')).toBe(JSON.stringify([GAME]));
    expect(listed.map((version) => version.versionId)).toEqual(['NEWER002', 'OLDER001']);
    const newest = listed[0];
    expect(newest?.files.map((entry) => entry.fileName)).toEqual([
      'trees-1.1-extras.zip',
      'trees-1.1.zip',
      'BADHASH.zip',
    ]);
    expect(newest?.files[2]).toMatchObject({ sha1: '', sha512: '' });
    expect(newest && primaryFile(newest)).toEqual({
      fileName: 'trees-1.1.zip',
      size: 2048,
      primary: true,
      url: 'https://cdn.modrinth.com/data/AbCd1234/versions/V/trees-1.1.zip',
      sha1: hex('c', 40),
      sha512: hex('c', 128),
    });
    expect(newest).toMatchObject({
      projectId: 'AbCd1234',
      name: 'Made-up Trees 1.1',
      versionNumber: '1.1.0',
      published: '2026-11-01T00:00:00Z',
      loaders: ['datapack'],
      gameVersions: [GAME],
    });
  });

  it('asks for any version when none is given, and answers none for an unknown project', async () => {
    const { api, asked } = fakeModrinth({});
    expect(await modrinthVersions(api, 'AbCd1234', { loaders: ['minecraft'] })).toEqual([]);
    expect(new URL(asked[0] as string).searchParams.has('game_versions')).toBe(false);
  });

  it('refuses a malformed loader or version', async () => {
    const { api, asked } = fakeModrinth({});
    const loader = await rejection(modrinthVersions(api, 'AbCd1234', { loaders: ['"]'] }));
    const version = await rejection(
      modrinthVersions(api, 'AbCd1234', { loaders: [], mcVersion: 'one two' }),
    );
    expect([loader.code, version.code]).toEqual(['bad-request', 'bad-request']);
    expect(asked).toEqual([]);
  });

  it('answers no primary file for a version with none', () => {
    expect(
      primaryFile({
        versionId: 'V',
        projectId: 'P',
        name: '',
        versionNumber: '',
        published: '',
        loaders: [],
        gameVersions: [],
        files: [],
      }),
    ).toBeNull();
  });
});

describe('modrinthVersionByHash', () => {
  it('finds the version of a file by its SHA-1, and answers null for a 404', async () => {
    const known = hex('c', 40);
    const { api, asked } = fakeModrinth({
      [`${API}/version_file/${known}`]: { json: versions[1] },
    });
    const found = await modrinthVersionByHash(api, known.toUpperCase());
    expect(found?.versionId).toBe('NEWER002');
    expect(found?.projectId).toBe('AbCd1234');
    expect(asked[0]).toBe(`${API}/version_file/${known}?algorithm=sha1`);
    expect(await modrinthVersionByHash(api, hex('9', 40))).toBeNull();
  });

  it('refuses anything but a SHA-1', async () => {
    const { api, asked } = fakeModrinth({});
    expect((await rejection(modrinthVersionByHash(api, 'abc'))).code).toBe('bad-request');
    expect((await rejection(modrinthVersionByHash(api, `${hex('a', 39)}/`))).code).toBe(
      'bad-request',
    );
    expect(asked).toEqual([]);
  });
});
