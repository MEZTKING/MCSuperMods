import { describe, expect, it } from 'vitest';
import {
  MODRINTH_USER_AGENT,
  type ModrinthFetch,
  type ModrinthPublishAnswer,
  ModrinthPublishError,
  modrinthCategories,
  modrinthGameVersions,
  modrinthLoaders,
  modrinthMe,
  modrinthOwnProject,
  modrinthSend,
  modrinthSlugFree,
  publishRequests,
} from '../../src/index';
import {
  at,
  createModrinthStub,
  madeUpPlan as newProjectPlan,
  STUB_TOKEN,
  type StubOptions,
} from '../helpers/modrinth-stub';

const ownProject = {
  id: 'PROJ0042',
  slug: 'msm-own-mod',
  title: 'Own Mod',
  status: 'draft',
  team: 'TEAM0042',
  members: [{ id: 'USER0001', username: 'msm_tester', role: 'Owner' }],
  versions: [{ id: 'VERS0042', version_number: '1.0.0', status: 'listed' }],
  gallery: 0,
};

function setUp(options: StubOptions = {}) {
  const stub = createModrinthStub({ projects: [structuredClone(ownProject)], ...options });
  const waits: number[] = [];
  const session = {
    fetch: stub.fetch,
    token: STUB_TOKEN,
    userAgent: MODRINTH_USER_AGENT,
    sleep: async (ms: number) => {
      waits.push(ms);
    },
  };
  return { stub, session, waits };
}

/** Runs `call` and answers the error it threw, failing when it did not. */
async function thrown(call: () => Promise<unknown>): Promise<ModrinthPublishError> {
  try {
    await call();
  } catch (error) {
    expect(error).toBeInstanceOf(ModrinthPublishError);
    const refusal = error as ModrinthPublishError;
    expect(refusal.message).not.toContain(STUB_TOKEN);
    expect(JSON.stringify(refusal.sent)).not.toContain(STUB_TOKEN);
    return refusal;
  }
  throw new Error('expected a refusal');
}

describe('modrinthSend', () => {
  it('makes the project, then its versions and pictures with the new id, with the token', async () => {
    const { stub, session } = setUp();
    const requests = await publishRequests(newProjectPlan());
    const progress: string[] = [];
    const answer = await modrinthSend(requests, {
      ...session,
      onProgress: (step) => progress.push(`${step.index}:${step.state}`),
    });
    expect(answer).toEqual<ModrinthPublishAnswer>({
      projectId: 'PROJ0001',
      slug: 'msm-made-up-mod',
      versions: [
        { index: 1, route: 'fabric-mod', versionId: 'VERS0003', versionNumber: '1.0.0' },
        { index: 2, route: 'data-pack', versionId: 'VERS0004', versionNumber: '1.0.0' },
      ],
      gallery: [3, 4],
      sent: 5,
      stopped: false,
    });
    expect(stub.requests.map((request) => `${request.method} ${request.path}`)).toEqual([
      'POST /project',
      'POST /version',
      'POST /version',
      'POST /project/PROJ0001/gallery',
      'POST /project/PROJ0001/gallery',
    ]);
    expect(stub.requests.map((request) => request.body.byteLength)).toEqual(
      requests.map((request) => request.bodyLength),
    );
    for (const request of stub.requests) {
      expect(request.headers.authorization).toBe(STUB_TOKEN);
      expect(request.headers['user-agent']).toBe(MODRINTH_USER_AGENT);
    }
    const version = stub.requests[2];
    const data = JSON.parse(new TextDecoder().decode(version?.parts[0]?.bytes)) as Record<
      string,
      unknown
    >;
    expect(data.project_id).toBe('PROJ0001');
    expect(version?.parts.map((part) => [part.name, part.fileName])).toEqual([
      ['data', null],
      ['file-0', 'made-up-mod-data.zip'],
      ['file-1', 'made-up-mod-resources.zip'],
    ]);
    expect(stub.requests[0]?.parts[1]?.name).toBe('icon');
    expect(stub.requests[3]?.query.get('featured')).toBe('true');
    expect(stub.requests[3]?.headers['content-type']).toBe('image/png');
    expect(stub.projects.find((project) => project.id === 'PROJ0001')?.gallery).toBe(2);
    expect(progress.slice(0, 2)).toEqual(['0:sending', '0:sent']);
  });

  it('adds a version to a recorded project', async () => {
    const { stub, session } = setUp();
    const plan = newProjectPlan();
    const requests = await publishRequests({
      project: { kind: 'recorded', projectId: 'PROJ0042' },
      versions: [at(plan.versions, 0)],
      gallery: [],
    });
    const answer = await modrinthSend(requests, session);
    expect(answer.projectId).toBe('PROJ0042');
    expect(answer.versions).toHaveLength(1);
    expect(stub.projects[0]?.versions).toHaveLength(2);
  });

  it('says a slug is taken', async () => {
    const { session } = setUp({ takenSlugs: ['msm-made-up-mod'] });
    const error = await thrown(async () =>
      modrinthSend(await publishRequests(newProjectPlan()), session),
    );
    expect(error.code).toBe('slug-taken');
    expect(error.sent?.sent).toBe(0);
  });

  it('names the missing scope and keeps what reached Modrinth', async () => {
    const { session } = setUp({ missingScope: 'VERSION_CREATE' });
    const error = await thrown(async () =>
      modrinthSend(await publishRequests(newProjectPlan()), session),
    );
    expect(error.code).toBe('unauthorised');
    expect(error.missingScope).toBe('VERSION_CREATE');
    expect(error.message).toContain('create versions');
    expect(error.sent).toMatchObject({ projectId: 'PROJ0001', sent: 1, versions: [] });
  });

  it('refuses a wrong token in words', async () => {
    const { session } = setUp();
    const error = await thrown(async () =>
      modrinthSend(await publishRequests(newProjectPlan()), { ...session, token: 'wrong-made-up' }),
    );
    expect(error.code).toBe('unauthorised');
    expect(error.missingScope).toBeNull();
  });

  it('says Modrinth’s reason when it refuses a file', async () => {
    const { session } = setUp({ refuseFile: 'File is not a valid Fabric mod' });
    const error = await thrown(async () =>
      modrinthSend(await publishRequests(newProjectPlan()), session),
    );
    expect(error.code).toBe('file-refused');
    expect(error.message).toContain('File is not a valid Fabric mod');
  });

  it('says when the account is not on the project’s team', async () => {
    const { session } = setUp({ user: { id: 'USER0099', username: 'someone_else' } });
    const plan = newProjectPlan();
    const requests = await publishRequests({
      project: { kind: 'existing', projectId: 'PROJ0042' },
      versions: [at(plan.versions, 0)],
      gallery: [],
    });
    const error = await thrown(() => modrinthSend(requests, session));
    expect(error.code).toBe('not-a-member');
  });

  it('says a version number is taken when Modrinth says so', async () => {
    const fetch: ModrinthFetch = async () => ({
      status: 400,
      headers: { get: () => null },
      arrayBuffer: async () =>
        new TextEncoder().encode(
          JSON.stringify({
            error: 'invalid_input',
            description: `A version with this version number already exists (${STUB_TOKEN})`,
          }),
        ).buffer as ArrayBuffer,
    });
    const plan = newProjectPlan();
    const requests = await publishRequests({
      project: { kind: 'recorded', projectId: 'PROJ0042' },
      versions: [at(plan.versions, 0)],
      gallery: [],
    });
    const error = await thrown(() =>
      modrinthSend(requests, { fetch, token: STUB_TOKEN, userAgent: MODRINTH_USER_AGENT }),
    );
    expect(error.code).toBe('version-taken');
  });

  it('waits once for a 429 and then goes on', async () => {
    const { session, waits } = setUp({ rateLimit: { resetSeconds: 7, count: 1 } });
    const progress: string[] = [];
    const answer = await modrinthSend(await publishRequests(newProjectPlan()), {
      ...session,
      onProgress: (step) => progress.push(`${step.state}${step.waitSeconds ?? ''}`),
    });
    expect(waits).toEqual([7000]);
    expect(progress).toContain('waiting7');
    expect(answer.sent).toBe(5);
  });

  it('stops after a second 429 or a wait over a minute', async () => {
    const twice = setUp({ rateLimit: { resetSeconds: 5, count: 2 } });
    const error = await thrown(async () =>
      modrinthSend(await publishRequests(newProjectPlan()), twice.session),
    );
    expect(error.code).toBe('rate-limited');
    expect(error.retryAfterSeconds).toBe(5);
    expect(twice.waits).toEqual([5000]);

    const long = setUp({ rateLimit: { resetSeconds: 600, count: 1 } });
    const late = await thrown(async () =>
      modrinthSend(await publishRequests(newProjectPlan()), long.session),
    );
    expect(late.code).toBe('rate-limited');
    expect(long.waits).toEqual([]);
  });

  it('honours Stop between requests', async () => {
    const { stub, session } = setUp();
    const signal = { aborted: false };
    const answer = await modrinthSend(await publishRequests(newProjectPlan()), {
      ...session,
      signal,
      onProgress: (step) => {
        if (step.state === 'sent' && step.index === 1) signal.aborted = true;
      },
    });
    expect(answer).toMatchObject({ stopped: true, sent: 2, projectId: 'PROJ0001' });
    expect(stub.requests).toHaveLength(2);
  });

  it('refuses addresses that are not Modrinth’s or a stub on this machine', async () => {
    const requests = await publishRequests(newProjectPlan());
    for (const base of [
      'https://cdn.modrinth.com/v2',
      'https://example.com/v2',
      'http://api.modrinth.com/v2',
      'http://192.168.1.2:8080/v2',
    ]) {
      const { session, stub } = setUp();
      const error = await thrown(() => modrinthSend(requests, { ...session, base }));
      expect(error.code).toBe('refused-address');
      expect(stub.requests).toHaveLength(0);
    }
    const local = setUp({ base: 'http://127.0.0.1:4567/v2' });
    const answer = await modrinthSend(requests, {
      ...local.session,
      base: 'http://127.0.0.1:4567/v2',
    });
    expect(answer.sent).toBe(5);
  });

  it('refuses no token, too many requests and a body over 500 MB before sending', async () => {
    const { session, stub } = setUp();
    const requests = await publishRequests(newProjectPlan());
    expect(
      (await thrown(() => modrinthSend(requests, { ...session, token: undefined }))).code,
    ).toBe('unauthorised');
    expect(
      (await thrown(() => modrinthSend(requests, { ...session, token: 'has space' }))).code,
    ).toBe('unauthorised');
    const many = Array.from({ length: 65 }, () => at(requests, 3));
    expect((await thrown(() => modrinthSend(many, session))).code).toBe('too-large');
    const huge = [{ ...at(requests, 3), bodyLength: 501 * 1024 * 1024 }];
    expect((await thrown(() => modrinthSend(huge, session))).code).toBe('too-large');
    expect(stub.requests).toHaveLength(0);
  });

  it('turns a lost connection into a sentence without the token', async () => {
    const fetch: ModrinthFetch = async () => {
      throw new Error(`socket closed while sending ${STUB_TOKEN}`);
    };
    const error = await thrown(async () =>
      modrinthSend(await publishRequests(newProjectPlan()), {
        fetch,
        token: STUB_TOKEN,
        userAgent: MODRINTH_USER_AGENT,
      }),
    );
    expect(error.code).toBe('unreachable');
  });

  it('refuses an answer it cannot read', async () => {
    const fetch: ModrinthFetch = async () => ({
      status: 200,
      headers: { get: () => null },
      arrayBuffer: async () => new TextEncoder().encode('{"slug":"no-id"}').buffer as ArrayBuffer,
    });
    const error = await thrown(async () =>
      modrinthSend(await publishRequests(newProjectPlan()), {
        fetch,
        token: STUB_TOKEN,
        userAgent: MODRINTH_USER_AGENT,
      }),
    );
    expect(error.code).toBe('bad-answer');
  });
});

describe('the reads with the token', () => {
  it('names the token’s owner, and refuses a token without USER_READ by name', async () => {
    expect(await modrinthMe(setUp().session)).toEqual({
      userId: 'USER0001',
      username: 'msm_tester',
    });
    const error = await thrown(() => modrinthMe(setUp({ missingScope: 'USER_READ' }).session));
    expect(error.code).toBe('unauthorised');
    expect(error.missingScope).toBe('USER_READ');
    expect(error.message).toContain('read user data');
  });

  it('checks whether a slug is free', async () => {
    const { session, stub } = setUp({ takenSlugs: ['msm-taken'] });
    expect(await modrinthSlugFree(session, 'msm-free')).toBe(true);
    expect(await modrinthSlugFree(session, 'msm-taken')).toBe(false);
    expect(await modrinthSlugFree(session, 'msm-own-mod')).toBe(false);
    expect(stub.requests.map((request) => request.path)).toEqual([
      '/project/msm-free/check',
      '/project/msm-taken/check',
      '/project/msm-own-mod/check',
    ]);
    await expect(modrinthSlugFree(session, 'a/b')).rejects.toMatchObject({ code: 'bad-request' });
  });

  it('reads the user’s own project with its team and versions, drafts too', async () => {
    const { session } = setUp();
    expect(await modrinthOwnProject(session, 'msm-own-mod')).toEqual({
      projectId: 'PROJ0042',
      slug: 'msm-own-mod',
      title: 'Own Mod',
      status: 'draft',
      members: [{ userId: 'USER0001', username: 'msm_tester', role: 'Owner', accepted: true }],
      versions: [{ versionId: 'VERS0042', versionNumber: '1.0.0', status: 'listed' }],
    });
    expect(await modrinthOwnProject(session, 'msm-nothing')).toBeNull();
    await expect(
      modrinthOwnProject({ ...session, token: undefined }, 'msm-own-mod'),
    ).rejects.toMatchObject({
      code: 'unauthorised',
    });
  });

  it('reads game versions, loaders and categories', async () => {
    const { session } = setUp();
    expect((await modrinthGameVersions(session)).map((entry) => entry.version)).toEqual([
      'msm-test-2',
      'msm-test-1',
    ]);
    expect((await modrinthLoaders(session)).map((entry) => entry.name)).toEqual([
      'fabric',
      'datapack',
      'minecraft',
      'paper',
    ]);
    expect(await modrinthCategories(session)).toContainEqual({
      name: 'decoration',
      projectType: 'mod',
      header: 'categories',
    });
  });
});
