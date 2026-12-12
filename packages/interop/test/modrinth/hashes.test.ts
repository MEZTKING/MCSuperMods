import { describe, expect, it } from 'vitest';
import {
  MODRINTH_HASHES_PER_CALL,
  type ModrinthAnswer,
  ModrinthError,
  type ModrinthHashApi,
  modrinthFilesBySha512,
} from '../../src/index';
import { API, fakeModrinth, GAME, hex } from './fake';

/** A made-up Modrinth that also answers `POST`s, recording each body. */
function hashApi(
  answers: (body: { hashes: string[]; algorithm: string }) => {
    status?: number;
    headers?: Record<string, string>;
    json?: unknown;
  },
  projects: unknown[] = [],
): {
  api: ModrinthHashApi;
  posted: { url: string; body: { hashes: string[]; algorithm: string } }[];
  asked: string[];
} {
  const { api, asked } = fakeModrinth({ [`${API}/projects?`]: { json: projects } });
  const posted: { url: string; body: { hashes: string[]; algorithm: string } }[] = [];
  return {
    asked,
    posted,
    api: {
      ...api,
      post: async (url, text) => {
        const body = JSON.parse(text) as { hashes: string[]; algorithm: string };
        posted.push({ url, body });
        const answer = answers(body);
        const headers = new Map(Object.entries(answer.headers ?? {}));
        const result: ModrinthAnswer = {
          status: answer.status ?? 200,
          header: (name) => headers.get(name.toLowerCase()) ?? null,
          body: new TextEncoder().encode(JSON.stringify(answer.json ?? {})),
        };
        return result;
      },
    },
  };
}

const version = (
  id: string,
  project: string,
  digit: string,
  extra: Record<string, unknown> = {},
) => ({
  id,
  project_id: project,
  version_number: `1.0.${digit}`,
  loaders: ['fabric'],
  game_versions: [GAME],
  files: [
    {
      filename: `msm-other-${digit}.jar`,
      size: 9,
      primary: true,
      url: `https://cdn.modrinth.com/data/${project}/versions/${id}/msm-other-${digit}.jar`,
      hashes: { sha1: hex('f', 40), sha512: hex('f', 128) },
    },
    {
      filename: `msm-made-up-${digit}.jar`,
      size: 2048,
      primary: false,
      url: `https://cdn.modrinth.com/data/${project}/versions/${id}/msm-made-up-${digit}.jar`,
      hashes: { sha1: hex(digit, 40), sha512: hex(digit, 128) },
    },
  ],
  ...extra,
});

describe('modrinthFilesBySha512', () => {
  it('asks once by SHA-512 and once for the titles, answering field by field', async () => {
    const { api, posted, asked } = hashApi(
      () => ({
        json: {
          [hex('a', 128).toUpperCase()]: version('VerA0001', 'ProjA001', 'a'),
          [hex('b', 128)]: version('VerB0001', 'ProjB001', 'b', { unknownField: [1, 2] }),
          [hex('c', 128)]: { id: 'VerC0001', project_id: 'ProjC001', files: 'not a list' },
        },
      }),
      [
        {
          id: 'ProjA001',
          title: 'MSM Made-up Stone',
          slug: 'msm-stone',
          license: { id: 'MIT', name: 'MIT License', url: 'https://msm-made-up.invalid/licence' },
        },
        { id: 'ProjB001', title: '' },
      ],
    );
    const found = await modrinthFilesBySha512(api, [
      hex('A', 128),
      hex('a', 128),
      hex('b', 128),
      hex('c', 128),
      hex('d', 128),
    ]);
    expect(posted).toEqual([
      {
        url: `${API}/version_files`,
        body: {
          hashes: [hex('a', 128), hex('b', 128), hex('c', 128), hex('d', 128)],
          algorithm: 'sha512',
        },
      },
    ]);
    expect(asked).toEqual([`${API}/projects?ids=${encodeURIComponent('["ProjA001","ProjB001"]')}`]);
    expect([...found.keys()]).toEqual([hex('a', 128), hex('b', 128)]);
    expect(found.get(hex('a', 128))).toEqual({
      sha512: hex('a', 128),
      projectId: 'ProjA001',
      versionId: 'VerA0001',
      title: 'MSM Made-up Stone',
      versionNumber: '1.0.a',
      loaders: ['fabric'],
      gameVersions: [GAME],
      file: {
        fileName: 'msm-made-up-a.jar',
        size: 2048,
        primary: false,
        url: 'https://cdn.modrinth.com/data/ProjA001/versions/VerA0001/msm-made-up-a.jar',
        sha1: hex('a', 40),
        sha512: hex('a', 128),
      },
      licence: { id: 'MIT', name: 'MIT License', url: 'https://msm-made-up.invalid/licence' },
    });
    // No title given: the project's id stands in; no licence given: none.
    expect(found.get(hex('b', 128))?.title).toBe('ProjB001');
    expect(found.get(hex('b', 128))?.licence).toBeNull();
  });

  it('leaves out a file whose address is not on Modrinth or whose name is unsafe', async () => {
    const bad = version('VerA0001', 'ProjA001', 'a');
    (bad.files[1] as Record<string, unknown>).url = 'https://msm-made-up.invalid/x.jar';
    const unsafe = version('VerB0001', 'ProjB001', 'b');
    (unsafe.files[1] as Record<string, unknown>).filename = '../x.jar';
    const { api } = hashApi(() => ({ json: { [hex('a', 128)]: bad, [hex('b', 128)]: unsafe } }));
    expect((await modrinthFilesBySha512(api, [hex('a', 128), hex('b', 128)])).size).toBe(0);
  });

  it('asks nothing for no hashes, and splits a long list into calls', async () => {
    const { api, posted } = hashApi(() => ({ json: {} }));
    expect((await modrinthFilesBySha512(api, [])).size).toBe(0);
    expect(posted).toHaveLength(0);
    const many = Array.from({ length: MODRINTH_HASHES_PER_CALL + 1 }, (_, at) =>
      at.toString(16).padStart(128, '0'),
    );
    await modrinthFilesBySha512(api, many);
    expect(posted.map((entry) => entry.body.hashes.length)).toEqual([MODRINTH_HASHES_PER_CALL, 1]);
  });

  it('refuses a hash that is not a SHA-512', async () => {
    const { api } = hashApi(() => ({ json: {} }));
    await expect(modrinthFilesBySha512(api, [hex('a', 40)])).rejects.toMatchObject({
      code: 'bad-request',
    });
  });

  it('says when Modrinth is busy, unreachable or answers what it cannot read', async () => {
    const busy = hashApi(() => ({ status: 429, headers: { 'x-ratelimit-reset': '12' } }));
    await expect(modrinthFilesBySha512(busy.api, [hex('a', 128)])).rejects.toMatchObject({
      code: 'rate-limited',
      retryAfterSeconds: 12,
      message: 'Modrinth asked MCSuperMods to slow down. Try again in 12 seconds.',
    });
    const down = hashApi(() => ({ status: 503 }));
    await expect(modrinthFilesBySha512(down.api, [hex('a', 128)])).rejects.toMatchObject({
      code: 'unreachable',
    });
    const { api } = hashApi(() => ({ json: {} }));
    const offline: ModrinthHashApi = {
      ...api,
      post: async () => {
        throw new Error('offline');
      },
    };
    await expect(modrinthFilesBySha512(offline, [hex('a', 128)])).rejects.toBeInstanceOf(
      ModrinthError,
    );
    const garbled: ModrinthHashApi = {
      ...api,
      post: async () => ({ status: 200, header: () => null, body: new TextEncoder().encode('{') }),
    };
    await expect(modrinthFilesBySha512(garbled, [hex('a', 128)])).rejects.toMatchObject({
      code: 'bad-answer',
    });
  });

  it('sends only to Modrinth, or to a stub on this machine', async () => {
    const { api, posted } = hashApi(() => ({ json: {} }));
    await expect(
      modrinthFilesBySha512({ ...api, base: 'https://msm-made-up.invalid/v2' }, [hex('a', 128)]),
    ).rejects.toMatchObject({ code: 'refused-address' });
    await modrinthFilesBySha512({ ...api, base: 'http://127.0.0.1:9/v2' }, [hex('a', 128)]);
    expect(posted.map((entry) => entry.url)).toEqual(['http://127.0.0.1:9/v2/version_files']);
  });
});
