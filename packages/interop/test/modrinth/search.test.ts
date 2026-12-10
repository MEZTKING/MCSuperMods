import { describe, expect, it } from 'vitest';
import { ModrinthError, modrinthSearchFacets, searchModrinth } from '../../src/index';
import { API, fakeModrinth, GAME } from './fake';

const page = {
  hits: [
    {
      project_id: 'AbCd1234',
      project_type: 'mod',
      slug: 'msm-made-up-trees',
      title: 'Made-up Trees',
      author: 'msm_tester',
      description: 'Trees MSM made up for this test.',
      downloads: 12345,
      icon_url: 'https://cdn.modrinth.com/data/AbCd1234/icon.png',
      license: 'LicenseRef-All-Rights-Reserved',
      versions: [GAME],
      date_modified: '2026-11-30T10:00:00Z',
      all_project_types: ['datapack', 'mod'],
      some_new_field: { anything: true },
    },
    {
      project_id: 'EfGh5678',
      project_type: 'datapack',
      slug: 'msm-made-up-ores',
      title: 'Made-up Ores',
      icon_url: 'https://elsewhere.example/icon.png',
      downloads: -4,
      license: 7,
    },
    { slug: 'no-id', title: 'A hit with no project id' },
    'not even an object',
  ],
  offset: 20,
  limit: 20,
  total_hits: 42,
};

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

describe('searchModrinth', () => {
  it('sends the words, the type, the version and the loader as facets, sorted and paged', async () => {
    const { api, asked } = fakeModrinth({ [`${API}/search`]: { json: page } });
    await searchModrinth(api, {
      query: '  made-up trees  ',
      type: 'mod',
      mcVersion: GAME,
      loader: 'fabric',
      sort: 'downloads',
      offset: 20,
    });
    expect(asked).toHaveLength(1);
    const url = new URL(asked[0] as string);
    expect(`${url.origin}${url.pathname}`).toBe(`${API}/search`);
    expect(url.searchParams.get('query')).toBe('made-up trees');
    expect(JSON.parse(url.searchParams.get('facets') ?? '')).toEqual([
      ['project_type:mod'],
      [`versions:${GAME}`],
      ['categories:fabric'],
    ]);
    expect(url.searchParams.get('index')).toBe('downloads');
    expect(url.searchParams.get('offset')).toBe('20');
    expect(url.searchParams.get('limit')).toBe('20');
  });

  it('searches data packs by their own project type, and any version when none is given', () => {
    expect(modrinthSearchFacets({ query: '', type: 'datapack', mcVersion: GAME })).toEqual([
      ['project_type:datapack'],
      [`versions:${GAME}`],
    ]);
    expect(modrinthSearchFacets({ query: '', type: 'resourcepack', mcVersion: null })).toEqual([
      ['project_type:resourcepack'],
    ]);
  });

  it('sends no query for empty words, caps long words and the page size, and sorts by newest', async () => {
    const { api, asked } = fakeModrinth({ [`${API}/search`]: { json: page } });
    await searchModrinth(api, { query: '   ', type: 'resourcepack', sort: 'newest', limit: 500 });
    await searchModrinth(api, { query: 'x'.repeat(300), type: 'resourcepack', offset: -3 });
    const [first, second] = asked.map((entry) => new URL(entry).searchParams);
    expect(first?.has('query')).toBe(false);
    expect(first?.get('index')).toBe('newest');
    expect(first?.get('limit')).toBe('100');
    expect(second?.get('query')).toHaveLength(200);
    expect(second?.get('index')).toBe('relevance');
    expect(second?.get('offset')).toBe('0');
  });

  it('reads each hit field by field, leaving out hits with no id and odd values', async () => {
    const { api } = fakeModrinth({ [`${API}/search`]: { json: page } });
    const result = await searchModrinth(api, { query: 'made-up', type: 'datapack' });
    expect(result.total).toBe(42);
    expect(result.offset).toBe(20);
    expect(result.limit).toBe(20);
    expect(result.hits).toEqual([
      {
        projectId: 'AbCd1234',
        slug: 'msm-made-up-trees',
        title: 'Made-up Trees',
        author: 'msm_tester',
        description: 'Trees MSM made up for this test.',
        downloads: 12345,
        iconUrl: 'https://cdn.modrinth.com/data/AbCd1234/icon.png',
        licenceId: 'LicenseRef-All-Rights-Reserved',
        updated: '2026-11-30T10:00:00Z',
        types: ['datapack', 'mod'],
      },
      {
        projectId: 'EfGh5678',
        slug: 'msm-made-up-ores',
        title: 'Made-up Ores',
        author: '',
        description: '',
        downloads: 0,
        // A picture anywhere but Modrinth's file host is never fetched.
        iconUrl: null,
        licenceId: '',
        updated: '',
        types: ['datapack'],
      },
    ]);
  });

  it('answers an empty page for an answer with no hits list', async () => {
    const { api } = fakeModrinth({ [`${API}/search`]: { json: { total_hits: 'many' } } });
    expect(await searchModrinth(api, { query: 'x', type: 'mod' })).toEqual({
      hits: [],
      total: 0,
      offset: 0,
      limit: 0,
    });
  });

  it('refuses a malformed version or loader before sending anything', async () => {
    const { api, asked } = fakeModrinth({});
    const version = await rejection(
      searchModrinth(api, { query: 'x', type: 'mod', mcVersion: 'a version"]' }),
    );
    const loader = await rejection(
      searchModrinth(api, { query: 'x', type: 'mod', loader: 'Fabric Loader' }),
    );
    expect([version.code, loader.code]).toEqual(['bad-request', 'bad-request']);
    expect(asked).toEqual([]);
  });

  it('turns a 429 and its reset header into a sentence with the wait', async () => {
    const { api } = fakeModrinth({
      [`${API}/search`]: {
        status: 429,
        headers: {
          'X-Ratelimit-Limit': '300',
          'X-Ratelimit-Remaining': '0',
          'X-Ratelimit-Reset': '42',
        },
        json: { error: 'ratelimited' },
      },
    });
    const error = await rejection(searchModrinth(api, { query: 'x', type: 'mod' }));
    expect(error.code).toBe('rate-limited');
    expect(error.retryAfterSeconds).toBe(42);
    expect(error.message).toBe('Modrinth asked MCSuperMods to slow down. Try again in 42 seconds.');
  });

  it('says minutes for a long wait and a minute when Modrinth gives no wait', async () => {
    const long = fakeModrinth({
      [`${API}/search`]: { status: 429, headers: { 'x-ratelimit-reset': '61' } },
    });
    const none = fakeModrinth({ [`${API}/search`]: { status: 429 } });
    const one = fakeModrinth({
      [`${API}/search`]: { status: 429, headers: { 'retry-after': '1' } },
    });
    expect((await rejection(searchModrinth(long.api, { query: 'x', type: 'mod' }))).message).toBe(
      'Modrinth asked MCSuperMods to slow down. Try again in 2 minutes.',
    );
    const unsaid = await rejection(searchModrinth(none.api, { query: 'x', type: 'mod' }));
    expect(unsaid.message).toBe('Modrinth asked MCSuperMods to slow down. Try again in a minute.');
    expect(unsaid.retryAfterSeconds).toBeNull();
    expect((await rejection(searchModrinth(one.api, { query: 'x', type: 'mod' }))).message).toBe(
      'Modrinth asked MCSuperMods to slow down. Try again in 1 second.',
    );
  });

  it('says so when Modrinth cannot be reached, fails, or answers something unreadable', async () => {
    const down = fakeModrinth({
      [`${API}/search`]: () => {
        throw new Error('getaddrinfo ENOTFOUND');
      },
    });
    const failing = fakeModrinth({ [`${API}/search`]: { status: 503 } });
    const garbled = fakeModrinth({
      [`${API}/search`]: { bytes: new TextEncoder().encode('<html>') },
    });
    const errors = [
      await rejection(searchModrinth(down.api, { query: 'x', type: 'mod' })),
      await rejection(searchModrinth(failing.api, { query: 'x', type: 'mod' })),
      await rejection(searchModrinth(garbled.api, { query: 'x', type: 'mod' })),
    ];
    expect(errors.map((error) => [error.code, error.message])).toEqual([
      [
        'unreachable',
        'Modrinth could not be reached. Check the internet connection and try again.',
      ],
      ['unreachable', 'Modrinth could not answer just now (it said 503). Try again later.'],
      ['bad-answer', 'Modrinth sent an answer MCSuperMods cannot read.'],
    ]);
  });

  it('asks only Modrinth, or the stub whose base it is given', async () => {
    const elsewhere = fakeModrinth({}, 'https://example.com/v2');
    expect((await rejection(searchModrinth(elsewhere.api, { query: 'x', type: 'mod' }))).code).toBe(
      'refused-address',
    );
    expect(elsewhere.asked).toEqual([]);
    const stub = 'http://127.0.0.1:41234/v2';
    const local = fakeModrinth(
      {
        [`${stub}/search`]: {
          json: { hits: [{ project_id: 'AbCd1234', icon_url: `${stub}/icon.png` }] },
        },
      },
      stub,
    );
    const result = await searchModrinth(local.api, { query: 'x', type: 'mod' });
    expect(local.asked[0]?.startsWith(`${stub}/search?`)).toBe(true);
    expect(result.hits[0]?.iconUrl).toBe(`${stub}/icon.png`);
  });
});
