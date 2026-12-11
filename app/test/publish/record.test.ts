import type { JsonObject } from '@msm/core';
import type { ModrinthPublishAnswer, PublishPlan } from '@msm/interop';
import { describe, expect, it } from 'vitest';
import {
  PUBLISH_SETTING,
  type PublishRecord,
  publishRecordJson,
  readPublishRecord,
  recordPublish,
  removePublishRecord,
  writePublishRecord,
} from '../../src/renderer/src/publish/record';

const SHA = 'b'.repeat(128);

const RECORD: PublishRecord = {
  modrinth: {
    projectId: 'AbCd1234',
    slug: 'ruby-things',
    title: 'Ruby Things',
    things: [{ id: 'ruby:ruby_block', kind: 'msm:block' }],
    versions: [
      {
        id: 'Ver00001',
        number: '1.0.0',
        route: 'fabric-mod',
        gameVersions: ['made-up'],
        publishedAt: '2026-12-01T10:00:00.000Z',
        files: [{ name: 'ruby-1.0.0.jar', sha512: SHA }],
      },
    ],
  },
};

const bytes = (text: string) => new TextEncoder().encode(text);

async function sha512(data: Uint8Array): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-512', data));
  return [...digest].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** A plan with a new project, its icon, the Fabric mod and the data pack with its looks. */
function plan(): PublishPlan {
  const version = (
    route: 'fabric-mod' | 'data-pack',
    files: PublishPlan['versions'][0]['files'],
  ) => ({
    route,
    files,
    data: {
      name: `Ruby Things 1.1.0`,
      versionNumber: '1.1.0',
      changelog: 'Rubies glow.',
      dependencies: [],
      gameVersions: ['made-up'],
      versionType: 'release' as const,
      loaders: [route === 'fabric-mod' ? 'fabric' : 'datapack'],
      featured: false,
    },
  });
  return {
    project: {
      kind: 'new',
      slug: 'ruby-things',
      icon: { ext: 'png', bytes: bytes('icon') },
      data: {
        title: 'Ruby Things',
        summary: 'Rubies.',
        body: '',
        categories: [],
        additionalCategories: [],
        licenceId: 'MIT',
        licenceUrl: null,
      },
    },
    versions: [
      version('fabric-mod', [{ fileName: 'ruby-1.1.0.jar', bytes: bytes('jar') }]),
      version('data-pack', [
        { fileName: 'ruby-1.1.0-data-pack.zip', bytes: bytes('data') },
        {
          fileName: 'ruby-1.1.0-resource-pack.zip',
          bytes: bytes('looks'),
          fileType: 'required-resource-pack',
        },
      ]),
    ],
    gallery: [],
  };
}

const ANSWER: ModrinthPublishAnswer = {
  projectId: 'NewProj1',
  slug: 'ruby-things',
  versions: [
    { index: 1, route: 'fabric-mod', versionId: 'VerFab01', versionNumber: '1.1.0' },
    { index: 2, route: 'data-pack', versionId: 'VerDat01', versionNumber: '1.1.0' },
  ],
  gallery: [],
  sent: 3,
  stopped: false,
};

describe('the publish record (ADR 0152 D10)', () => {
  it('round-trips through the project settings with sorted keys', () => {
    const settings = writePublishRecord({ other: 1 }, RECORD);
    expect(settings.other).toBe(1);
    const json = settings[PUBLISH_SETTING] as JsonObject;
    expect(JSON.stringify(json)).toBe(JSON.stringify(publishRecordJson(RECORD)));
    expect(Object.keys((json.modrinth as JsonObject) ?? {})).toEqual([
      'projectId',
      'slug',
      'things',
      'title',
      'versions',
    ]);
    expect(readPublishRecord(settings)).toEqual({ state: 'ok', record: RECORD });
    expect(readPublishRecord(removePublishRecord(settings))).toEqual({ state: 'none' });
  });

  it('reads a record without a site or things', () => {
    expect(readPublishRecord({ [PUBLISH_SETTING]: {} })).toEqual({ state: 'ok', record: {} });
    const json = publishRecordJson(RECORD) as JsonObject;
    const modrinth = { ...(json.modrinth as JsonObject) };
    delete modrinth.things;
    const read = readPublishRecord({ [PUBLISH_SETTING]: { modrinth } });
    expect(read.state === 'ok' && read.record.modrinth?.things).toEqual([]);
  });

  it('finds a broken record invalid, naming the first wrong field', () => {
    const json = publishRecordJson(RECORD) as JsonObject;
    const modrinth = json.modrinth as JsonObject;
    const broken = (change: JsonObject) => ({
      [PUBLISH_SETTING]: { modrinth: { ...modrinth, ...change } },
    });
    expect(readPublishRecord({ [PUBLISH_SETTING]: 'yes' })).toMatchObject({ state: 'invalid' });
    expect(readPublishRecord(broken({ projectId: 'not an id!' }))).toEqual({
      state: 'invalid',
      field: 'modrinth.projectId',
      reason: 'is not in its form',
    });
    const versions = modrinth.versions as JsonObject[];
    expect(
      readPublishRecord(broken({ versions: [{ ...versions[0], route: 'forge-mod' }] })),
    ).toMatchObject({ state: 'invalid', field: 'modrinth.versions[0].route' });
    expect(
      readPublishRecord(
        broken({ versions: [{ ...versions[0], files: [{ name: 'a.jar', sha512: 'short' }] }] }),
      ),
    ).toMatchObject({ state: 'invalid', field: 'modrinth.versions[0].files[0].sha512' });
    expect(() =>
      publishRecordJson({ modrinth: { ...RECORD.modrinth, slug: '' } as never }),
    ).toThrow("The publish record's modrinth.slug is not text.");
  });

  it('records a publish: the new project, each version with its files, and the things', async () => {
    const recorded = await recordPublish(
      {},
      {
        answer: ANSWER,
        plan: plan(),
        title: 'Ruby Things',
        slug: 'ruby-things',
        things: [{ id: 'ruby:ruby_block', kind: 'msm:block' }],
        publishedAt: '2026-12-11T09:00:00.000Z',
      },
    );
    expect(recorded.modrinth).toEqual({
      projectId: 'NewProj1',
      slug: 'ruby-things',
      title: 'Ruby Things',
      things: [{ id: 'ruby:ruby_block', kind: 'msm:block' }],
      versions: [
        {
          id: 'VerFab01',
          number: '1.1.0',
          route: 'fabric-mod',
          gameVersions: ['made-up'],
          publishedAt: '2026-12-11T09:00:00.000Z',
          files: [{ name: 'ruby-1.1.0.jar', sha512: await sha512(bytes('jar')) }],
        },
        {
          id: 'VerDat01',
          number: '1.1.0',
          route: 'data-pack',
          gameVersions: ['made-up'],
          publishedAt: '2026-12-11T09:00:00.000Z',
          files: [
            { name: 'ruby-1.1.0-data-pack.zip', sha512: await sha512(bytes('data')) },
            { name: 'ruby-1.1.0-resource-pack.zip', sha512: await sha512(bytes('looks')) },
          ],
        },
      ],
    });
    expect(readPublishRecord(writePublishRecord({}, recorded)).state).toBe('ok');
  });

  it('adds a version to the recorded project and keeps the things when none reached Modrinth', async () => {
    const recordedPlan: PublishPlan = {
      ...plan(),
      project: { kind: 'recorded', projectId: 'AbCd1234' },
    };
    const next = await recordPublish(RECORD, {
      answer: { ...ANSWER, projectId: null, slug: null, versions: ANSWER.versions.slice(0, 1) },
      plan: recordedPlan,
      title: 'Ruby Things',
      slug: 'ruby-things',
      things: [],
      publishedAt: '2026-12-11T09:00:00.000Z',
    });
    expect(next.modrinth?.versions.map((version) => version.id)).toEqual(['Ver00001', 'VerFab01']);
    expect(next.modrinth?.versions[1]?.files[0]?.sha512).toBe(await sha512(bytes('jar')));
    const stopped = await recordPublish(RECORD, {
      answer: { ...ANSWER, projectId: null, slug: null, versions: [], stopped: true, sent: 0 },
      plan: recordedPlan,
      title: 'Ruby Things',
      slug: 'ruby-things',
      things: [],
      publishedAt: '2026-12-11T09:00:00.000Z',
    });
    expect(stopped.modrinth?.things).toEqual(RECORD.modrinth?.things);
  });

  it('changes nothing when no project was made', async () => {
    const answer = { ...ANSWER, projectId: null, slug: null, versions: [], sent: 0 };
    expect(
      await recordPublish(RECORD, {
        answer,
        plan: plan(),
        title: 'Ruby Things',
        slug: 'ruby-things',
        things: [],
        publishedAt: '2026-12-11T09:00:00.000Z',
      }),
    ).toBe(RECORD);
  });
});
