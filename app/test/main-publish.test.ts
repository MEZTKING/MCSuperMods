/**
 * Publish to Modrinth's main side (ADR 0152 D2, D8, D9, D11, D13; B1263): every channel's
 * service over B1261's in-memory stub of Modrinth (nothing reaches the network), the dry run's
 * keep and its checks, Stop between requests, and the token never in an answer, an event, an
 * error or a log line.
 */
import {
  MODRINTH_API,
  MODRINTH_PUBLISH_MAX_BYTES,
  MODRINTH_PUBLISH_MAX_REQUESTS,
  MODRINTH_ROUTE_FACTS,
  type PublishPlan,
} from '@msm/interop';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  at,
  createModrinthStub,
  type ModrinthStub,
  madeUpPlan,
  STUB_TOKEN,
  type StubOptions,
} from '../../packages/interop/test/helpers/modrinth-stub';
import { E2E_MODRINTH_TOKEN, e2ePublishDeps, readE2eModrinth } from '../src/main/e2e-hooks';
import { createIpcHandlers, type HandlerContext } from '../src/main/ipc';
import type { MainPlatform } from '../src/main/platform/node-platform';
import {
  createPublishService,
  type PublishDeps,
  type PublishService,
} from '../src/main/platform/publish';
import { createLazyPublishService } from '../src/main/platform/publish-lazy';
import { createDryRunKeep, publishBaseAllowed, withoutToken } from '../src/main/publish/guards';
import { createMemoryTokenStore, tokenStoreOf } from '../src/main/publish/token-store';
import { InvokeChannels, ipcContract } from '../src/shared/ipc-contract';
import {
  PUBLISH_MAX_BYTES,
  PUBLISH_MAX_REQUESTS,
  type PublishProgress,
  type PublishSendAnswer,
  publishFileDigests,
} from '../src/shared/publish';

/** Everything main said in a test: answers, events and log lines, checked for the token. */
let seen: unknown[];
let logs: string[];
let consoleLines: unknown[][];

beforeEach(() => {
  seen = [];
  logs = [];
  consoleLines = [];
  for (const method of ['log', 'warn', 'error', 'info', 'debug'] as const) {
    vi.spyOn(console, method).mockImplementation((...args: unknown[]) => {
      consoleLines.push(args);
    });
  }
});

afterEach(() => {
  const text = JSON.stringify([seen, logs, consoleLines.map((line) => line.map(String))]);
  expect(text).not.toContain(STUB_TOKEN);
  expect(text).not.toContain(E2E_MODRINTH_TOKEN);
  vi.restoreAllMocks();
});

function serviceOf(
  options: StubOptions = {},
  deps: Partial<PublishDeps> = {},
): { service: PublishService; stub: ModrinthStub } {
  const stub = createModrinthStub(options);
  const service = createPublishService({
    token: { kind: 'store', store: createMemoryTokenStore(STUB_TOKEN) },
    fetch: stub.fetch,
    log: (line) => logs.push(line),
    sleep: async () => undefined,
    ...deps,
  });
  service.onProgress((progress) => seen.push(progress));
  return { service, stub };
}

async function record<T>(answer: Promise<T>): Promise<T> {
  const value = await answer;
  seen.push(value);
  return value;
}

/** Dry run then send of `plan`, with the window's digests. */
async function publishPlan(service: PublishService, plan: PublishPlan): Promise<PublishSendAnswer> {
  const dry = await record(service.dryRun({ plan }));
  if (!dry.ok) throw new Error(`dry run refused: ${dry.message}`);
  return record(service.send({ hash: dry.hash, files: await publishFileDigests(plan) }));
}

const ownProject = {
  id: 'PROJ0042',
  slug: 'msm-own-mod',
  title: 'Own Mod',
  status: 'approved',
  team: 'TEAM0042',
  members: [{ id: 'USER0001', username: 'msm_tester', role: 'Owner' }],
  versions: [{ id: 'VERS0042', version_number: '1.0.0', status: 'listed' }],
  gallery: 0,
};

describe('Publish to Modrinth: the token', () => {
  it('shows only the token’s tail and keeps it in main', async () => {
    const { service } = serviceOf();
    const status = await record(service.tokenStatus());
    expect(status).toEqual({
      set: true,
      tail: 'abcd',
      encryptionAvailable: true,
      username: null,
    });
  });

  it('saves and forgets a token without sending anything', async () => {
    const { service, stub } = serviceOf(
      {},
      { token: { kind: 'store', store: createMemoryTokenStore(null) } },
    );
    expect((await record(service.tokenStatus())).set).toBe(false);
    const saved = await record(service.setToken({ token: `  ${STUB_TOKEN}\n` }));
    expect(saved).toEqual({
      ok: true,
      status: { set: true, tail: 'abcd', encryptionAvailable: true, username: null },
    });
    const cleared = await record(service.clearToken());
    expect(cleared.ok && cleared.status.set).toBe(false);
    expect(stub.requests).toHaveLength(0);
  });

  it('checks the token and remembers the user name for this run', async () => {
    const { service, stub } = serviceOf();
    const checked = await record(service.checkToken());
    expect(checked).toMatchObject({ ok: true, username: 'msm_tester' });
    expect((await record(service.tokenStatus())).username).toBe('msm_tester');
    expect(stub.requests.map((request) => `${request.method} ${request.path}`)).toEqual([
      'GET /user',
    ]);
    expect(at(stub.requests, 0).headers.authorization).toBe(STUB_TOKEN);
    expect(at(stub.requests, 0).headers['user-agent']).toMatch(/^MCSuperMods/);
  });

  it('says there is no token when none is saved, and sends nothing', async () => {
    const { service, stub } = serviceOf(
      {},
      { token: { kind: 'store', store: createMemoryTokenStore(null) } },
    );
    const checked = await record(service.checkToken());
    expect(checked).toMatchObject({ ok: false, code: 'no-token' });
    expect(stub.requests).toHaveLength(0);
  });

  it('names the missing scope when Modrinth does', async () => {
    const { service } = serviceOf({ missingScope: 'USER_READ' });
    const checked = await record(service.checkToken());
    expect(checked).toMatchObject({ ok: false, code: 'unauthorised', missingScope: 'USER_READ' });
    expect(checked.ok ? '' : checked.message).toContain('read user data');
  });

  it('keeps the token out of a refusal that echoes it', async () => {
    const service = createPublishService({
      token: { kind: 'store', store: createMemoryTokenStore(STUB_TOKEN) },
      log: (line) => logs.push(line),
      fetch: async () => ({
        status: 401,
        headers: { get: () => null },
        arrayBuffer: async () =>
          new TextEncoder().encode(
            JSON.stringify({ error: 'invalid_auth', description: `Bad token ${STUB_TOKEN}` }),
          ).buffer as ArrayBuffer,
      }),
    });
    const checked = await record(service.checkToken());
    expect(checked).toMatchObject({ ok: false, code: 'unauthorised' });
  });

  it('answers a plain sentence when the network throws, never the thrown text', async () => {
    const service = createPublishService({
      token: { kind: 'store', store: createMemoryTokenStore(STUB_TOKEN) },
      log: (line) => logs.push(line),
      fetch: async () => {
        throw new Error(`socket closed while sending ${STUB_TOKEN}`);
      },
    });
    const checked = await record(service.checkToken());
    expect(checked).toMatchObject({ ok: false, code: 'unreachable' });
  });
});

describe('Publish to Modrinth: reads on a press', () => {
  it('finds my project with its team and versions', async () => {
    const { service } = serviceOf({ projects: [ownProject] });
    const found = await record(service.findProject({ idOrSlug: 'msm-own-mod' }));
    expect(found).toMatchObject({
      ok: true,
      project: {
        projectId: 'PROJ0042',
        slug: 'msm-own-mod',
        member: true,
        versions: [{ versionId: 'VERS0042', versionNumber: '1.0.0', status: 'listed' }],
      },
    });
  });

  it('says when the token’s owner is not on the project’s team', async () => {
    const { service } = serviceOf({
      projects: [
        { ...ownProject, members: [{ id: 'USER0099', username: 'other', role: 'Owner' }] },
      ],
    });
    const found = await record(service.findProject({ idOrSlug: 'PROJ0042' }));
    expect(found).toMatchObject({ ok: true, project: { member: false } });
  });

  it('answers no project for one Modrinth does not have', async () => {
    const { service } = serviceOf();
    expect(await record(service.findProject({ idOrSlug: 'msm-no-such-mod' }))).toEqual({
      ok: true,
      project: null,
    });
  });

  it('checks a name with the token, so the user’s drafts count', async () => {
    const { service, stub } = serviceOf({ takenSlugs: ['msm-taken'] });
    expect(await record(service.slugFree({ slug: 'msm-taken' }))).toEqual({
      ok: true,
      free: false,
    });
    expect(await record(service.slugFree({ slug: 'msm-free-name' }))).toEqual({
      ok: true,
      free: true,
    });
    expect(stub.requests.every((request) => request.headers.authorization === STUB_TOKEN)).toBe(
      true,
    );
  });

  it('reads game versions, loaders and categories without the token', async () => {
    const { service, stub } = serviceOf();
    const versions = await record(service.gameVersions());
    const loaders = await record(service.loaders());
    const categories = await record(service.categories());
    expect(versions.ok && versions.versions.map((entry) => entry.version)).toEqual([
      'msm-test-2',
      'msm-test-1',
    ]);
    expect(loaders.ok && loaders.loaders.map((entry) => entry.name)).toContain('paper');
    expect(categories.ok && categories.categories.map((entry) => entry.name)).toEqual([
      'decoration',
      'mobs',
    ]);
    expect(stub.requests).toHaveLength(3);
    expect(stub.requests.some((request) => 'authorization' in request.headers)).toBe(false);
  });

  it('refuses an address that is not Modrinth’s or this machine’s, before any call', async () => {
    const { service, stub } = serviceOf({}, { base: 'https://example.com/v2' });
    expect(await record(service.checkToken())).toMatchObject({ code: 'refused-address' });
    expect(await record(service.gameVersions())).toMatchObject({ code: 'refused-address' });
    expect(await record(service.dryRun({ plan: madeUpPlan() }))).toMatchObject({
      code: 'refused-address',
    });
    expect(stub.requests).toHaveLength(0);
    expect(publishBaseAllowed(MODRINTH_API)).toBe(true);
    expect(publishBaseAllowed('http://127.0.0.1:4567/v2')).toBe(true);
    expect(publishBaseAllowed('http://user:pass@127.0.0.1:4567/v2')).toBe(false);
    expect(publishBaseAllowed('https://api.modrinth.com.example.com/v2')).toBe(false);
  });

  it('lists Play’s screenshots newest first through B1262’s reader, and none without it', async () => {
    const { service } = serviceOf();
    expect(await record(service.screenshots())).toEqual({
      ok: true,
      available: false,
      screenshots: [],
    });
    expect(await record(service.screenshot({ fileName: 'a.png' }))).toMatchObject({
      ok: false,
      code: 'unavailable',
    });
    const withReader = serviceOf(
      {},
      {
        screenshots: {
          list: async () =>
            Array.from({ length: 60 }, (_, index) => ({
              fileName: `shot-${index}.png`,
              size: 10,
              modifiedAt: index,
            })),
          read: async (fileName) => (fileName === 'shot-1.png' ? new Uint8Array([9]) : null),
        },
      },
    ).service;
    const listed = await record(withReader.screenshots());
    expect(listed.ok && listed.screenshots).toHaveLength(50);
    expect(listed.ok && at(listed.screenshots, 0).fileName).toBe('shot-59.png');
    expect(await record(withReader.screenshot({ fileName: 'shot-1.png' }))).toEqual({
      ok: true,
      bytes: new Uint8Array([9]),
    });
    expect(await record(withReader.screenshot({ fileName: 'gone.png' }))).toMatchObject({
      code: 'unavailable',
    });
  });
});

describe('Publish to Modrinth: the dry run and the send', () => {
  it('lists exactly what will be sent and sends nothing', async () => {
    const { service, stub } = serviceOf();
    const dry = await record(service.dryRun({ plan: madeUpPlan() }));
    if (!dry.ok) throw new Error(dry.message);
    expect(dry.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(dry.requests.map((request) => request.kind)).toEqual([
      'create-project',
      'create-version',
      'create-version',
      'add-gallery-image',
      'add-gallery-image',
    ]);
    expect(dry.lines.join('\n')).toContain('Your token (ending …abcd)');
    expect(dry.lines.join('\n')).toContain(`POST ${MODRINTH_API}/project`);
    expect(dry.totalBytes).toBe(dry.requests.reduce((sum, entry) => sum + entry.bodyLength, 0));
    expect(stub.requests).toHaveLength(0);
    expect(ipcContract[InvokeChannels.publishDryRun].response.safeParse(dry).success).toBe(true);
  });

  it('refuses a plan Modrinth would refuse, in words', async () => {
    const { service } = serviceOf();
    const plan = madeUpPlan();
    if (plan.project.kind === 'new') plan.project.slug = 'a';
    expect(await record(service.dryRun({ plan }))).toMatchObject({
      ok: false,
      code: 'bad-request',
    });
  });

  it('sends the dry run once, with progress and the token only in the header', async () => {
    const { service, stub } = serviceOf();
    const plan = madeUpPlan();
    const sent = await publishPlan(service, plan);
    expect(sent.ok).toBe(true);
    if (!sent.ok) return;
    expect(sent.answer).toMatchObject({ projectId: 'PROJ0001', slug: 'msm-made-up-mod', sent: 5 });
    expect(sent.answer.versions.map((version) => version.route)).toEqual([
      'fabric-mod',
      'data-pack',
    ]);
    expect(stub.requests.map((request) => `${request.method} ${request.path}`)).toEqual([
      'POST /project',
      'POST /version',
      'POST /version',
      'POST /project/PROJ0001/gallery',
      'POST /project/PROJ0001/gallery',
    ]);
    expect(stub.requests.every((request) => request.headers.authorization === STUB_TOKEN)).toBe(
      true,
    );
    const progress = seen.filter(
      (entry): entry is PublishProgress =>
        typeof entry === 'object' && entry !== null && 'state' in entry,
    );
    expect(progress.filter((entry) => entry.state === 'sent')).toHaveLength(5);
    expect(progress.every((entry) => entry.hash.length === 64)).toBe(true);
    expect(logs).toContain('MSM Modrinth publishing: 5 of 5 requests reached Modrinth.');
    expect(ipcContract[InvokeChannels.publishSend].response.safeParse(sent).success).toBe(true);

    // The same dry run is not sent twice.
    const again = await record(
      service.send({ hash: (await serviceDryHash(plan)) ?? '', files: [] }),
    );
    expect(again).toMatchObject({ ok: false, code: 'no-dry-run' });
    expect(stub.requests).toHaveLength(5);
  });

  it('sends a NeoForge version beside the Fabric one after its dry run, its hash and files matching (ADR 0159 D6)', async () => {
    const { service, stub } = serviceOf();
    const plan = madeUpPlan();
    const fabric = at(plan.versions, 0);
    plan.versions.splice(1, 0, {
      route: 'neoforge-mod',
      data: {
        ...fabric.data,
        name: 'Made-up Mod 1.0.0 (NeoForge mod)',
        dependencies: [],
        loaders: [...MODRINTH_ROUTE_FACTS['neoforge-mod'].loaders],
        featured: false,
        environment: MODRINTH_ROUTE_FACTS['neoforge-mod'].environment,
      },
      files: [{ fileName: 'made-up-mod-1.0.0+neoforge.jar', bytes: new Uint8Array([7, 8, 9]) }],
    });
    const dry = await record(service.dryRun({ plan }));
    if (!dry.ok) throw new Error(dry.message);
    expect(ipcContract[InvokeChannels.publishDryRun].request.safeParse({ plan }).success).toBe(
      true,
    );
    expect(dry.lines.join('\n')).toContain('made-up-mod-1.0.0+neoforge.jar');
    const changed = structuredClone(plan);
    at(at(changed.versions, 1).files, 0).bytes = new Uint8Array([7, 8, 0]);
    expect(
      await record(service.send({ hash: dry.hash, files: await publishFileDigests(changed) })),
    ).toMatchObject({ ok: false, code: 'files-changed' });
    const sent = await record(
      service.send({ hash: dry.hash, files: await publishFileDigests(plan) }),
    );
    if (!sent.ok) throw new Error(sent.message);
    expect(sent.answer.versions.map((version) => version.route)).toEqual([
      'fabric-mod',
      'neoforge-mod',
      'data-pack',
    ]);
    const versions = stub.requests.filter((request) => request.path === '/version');
    expect(versions).toHaveLength(3);
    expect(new TextDecoder().decode(versions[1]?.body)).toContain('"loaders":["neoforge"]');
  });

  it('refuses a send without a matching dry run', async () => {
    const { service, stub } = serviceOf();
    const plan = madeUpPlan();
    const answer = await record(
      service.send({ hash: 'e'.repeat(64), files: await publishFileDigests(plan) }),
    );
    expect(answer).toMatchObject({ ok: false, code: 'no-dry-run', sent: null });
    expect(stub.requests).toHaveLength(0);
  });

  it('refuses a send when a file changed after the dry run', async () => {
    const { service, stub } = serviceOf();
    const plan = madeUpPlan();
    const dry = await record(service.dryRun({ plan }));
    if (!dry.ok) throw new Error(dry.message);
    const changed = madeUpPlan();
    const jar = at(at(changed.versions, 0).files, 0);
    jar.bytes = new Uint8Array([...jar.bytes, 0]);
    const answer = await record(
      service.send({ hash: dry.hash, files: await publishFileDigests(changed) }),
    );
    expect(answer).toMatchObject({ ok: false, code: 'files-changed' });
    expect(stub.requests).toHaveLength(0);
    // The kept dry run is still there for the files it was made from.
    const sent = await record(
      service.send({ hash: dry.hash, files: await publishFileDigests(plan) }),
    );
    expect(sent.ok).toBe(true);
  });

  it('agrees with the window on the files’ digests, in plan order', async () => {
    const { service } = serviceOf();
    const plan = madeUpPlan();
    const digests = await publishFileDigests(plan);
    expect(digests).toHaveLength(6);
    const dry = await record(service.dryRun({ plan }));
    if (!dry.ok) throw new Error(dry.message);
    expect(dry.lines.filter((line) => /SHA-512 [0-9a-f]{128}$/.test(line))).toHaveLength(6);
    digests.forEach((digest) => {
      expect(dry.lines.join('\n')).toContain(digest);
    });
  });

  it('stops between requests on Stop, and says what reached Modrinth', async () => {
    const { service, stub } = serviceOf();
    service.onProgress((progress) => {
      if (progress.state === 'sent' && progress.index === 0) void service.cancel();
    });
    const answer = await publishPlan(service, madeUpPlan());
    expect(answer).toMatchObject({
      ok: true,
      answer: { projectId: 'PROJ0001', sent: 1, stopped: true },
    });
    expect(stub.requests).toHaveLength(1);
    expect(logs).toContain(
      'MSM Modrinth publishing: 1 of 5 requests reached Modrinth before Stop.',
    );
  });

  it('says what had reached Modrinth when a later request is refused', async () => {
    const { service, stub } = serviceOf({ missingScope: 'VERSION_CREATE' });
    const answer = await publishPlan(service, madeUpPlan());
    expect(answer).toMatchObject({
      ok: false,
      code: 'unauthorised',
      missingScope: 'VERSION_CREATE',
      sent: { projectId: 'PROJ0001', sent: 1 },
    });
    expect(stub.requests).toHaveLength(2);
    expect(logs).toContain(
      'MSM Modrinth publishing: the publish stopped (unauthorised) after 1 of 5 requests.',
    );
  });

  it('refuses a second send while one is under way', async () => {
    const stub = createModrinthStub();
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    const service = createPublishService({
      token: { kind: 'store', store: createMemoryTokenStore(STUB_TOKEN) },
      log: (line) => logs.push(line),
      fetch: async (url, init) => {
        await held;
        return stub.fetch(url, init);
      },
    });
    const plan = madeUpPlan();
    const dry = await record(service.dryRun({ plan }));
    if (!dry.ok) throw new Error(dry.message);
    const files = await publishFileDigests(plan);
    const first = service.send({ hash: dry.hash, files });
    const second = await record(service.send({ hash: dry.hash, files }));
    expect(second).toMatchObject({ ok: false, code: 'busy' });
    release();
    expect((await record(first)).ok).toBe(true);
  });

  it('needs a token to send, and keeps the dry run for when one is saved', async () => {
    const store = createMemoryTokenStore(null);
    const { service, stub } = serviceOf({}, { token: { kind: 'store', store: store } });
    const plan = madeUpPlan();
    const dry = await record(service.dryRun({ plan }));
    if (!dry.ok) throw new Error(dry.message);
    expect(dry.lines.join('\n')).toContain('Sent with: Your token\n');
    const files = await publishFileDigests(plan);
    expect(await record(service.send({ hash: dry.hash, files }))).toMatchObject({
      code: 'no-token',
    });
    expect(stub.requests).toHaveLength(0);
    await store.set(STUB_TOKEN);
    expect((await record(service.send({ hash: dry.hash, files }))).ok).toBe(true);
  });

  it('keeps a dry run for 30 minutes', async () => {
    let time = 1_000_000;
    const { service, stub } = serviceOf({}, { keep: { now: () => time } });
    const plan = madeUpPlan();
    const dry = await record(service.dryRun({ plan }));
    if (!dry.ok) throw new Error(dry.message);
    expect(dry.keptUntil).toBe(1_000_000 + 30 * 60 * 1000);
    time += 30 * 60 * 1000;
    const answer = await record(
      service.send({ hash: dry.hash, files: await publishFileDigests(plan) }),
    );
    expect(answer).toMatchObject({ code: 'no-dry-run' });
    expect(stub.requests).toHaveLength(0);
  });
});

/** The hash a fresh service's dry run gives `plan` (the same for any service). */
async function serviceDryHash(plan: PublishPlan): Promise<string | null> {
  const service = createPublishService({
    token: { kind: 'store', store: createMemoryTokenStore(STUB_TOKEN) },
  });
  const dry = await service.dryRun({ plan });
  return dry.ok ? dry.hash : null;
}

describe('Publish to Modrinth: the keep and the guards', () => {
  it('drops the oldest dry runs over the byte limit', () => {
    const keep = createDryRunKeep({ keepBytes: 100 });
    const entry = (hash: string, bytes: number) => ({
      hash,
      plan: madeUpPlan(),
      requests: [],
      digests: [],
      bytes,
    });
    keep.put(entry('a', 60));
    keep.put(entry('b', 60));
    expect(keep.get('a')).toBeNull();
    expect(keep.get('b')?.bytes).toBe(60);
    expect(keep.keptBytes()).toBe(60);
  });

  it('holds the window’s limits equal to the write client’s', () => {
    expect(PUBLISH_MAX_BYTES).toBe(MODRINTH_PUBLISH_MAX_BYTES);
    expect(PUBLISH_MAX_REQUESTS).toBe(MODRINTH_PUBLISH_MAX_REQUESTS);
  });

  it('takes every copy of the token out of a text', () => {
    expect(withoutToken(`a ${STUB_TOKEN} b ${STUB_TOKEN}`, STUB_TOKEN)).toBe(
      'a (your token) b (your token)',
    );
  });
});

describe('Publish to Modrinth: the lazy service, e2e and the channels', () => {
  it('loads the service on its first call and passes progress on', async () => {
    const stub = createModrinthStub();
    const lazy = createLazyPublishService({
      token: { kind: 'store', store: createMemoryTokenStore(STUB_TOKEN) },
      fetch: stub.fetch,
      log: (line) => logs.push(line),
    });
    const events: PublishProgress[] = [];
    lazy.onProgress((progress) => events.push(progress));
    await lazy.cancel();
    const plan = madeUpPlan();
    const dry = await record(lazy.dryRun({ plan }));
    if (!dry.ok) throw new Error(dry.message);
    const sent = await record(lazy.send({ hash: dry.hash, files: await publishFileDigests(plan) }));
    expect(sent.ok).toBe(true);
    expect(events.filter((event) => event.state === 'sent')).toHaveLength(5);
    seen.push(events);
  });

  it('sends an e2e run to its local stub with a made-up token in memory', async () => {
    const env = {
      MSM_E2E_PROJECT_DIR: '/tmp/msm-e2e',
      MSM_E2E_MODRINTH: 'http://127.0.0.1:4567/v2/',
    };
    const base = readE2eModrinth(env);
    expect(base).toBe('http://127.0.0.1:4567/v2');
    if (base === null) return;
    const deps = e2ePublishDeps(base);
    expect(await record(tokenStoreOf(deps.token).status())).toEqual({
      set: true,
      tail: 'fake',
      encryptionAvailable: true,
      username: null,
    });
    const stub = createModrinthStub({ base, token: E2E_MODRINTH_TOKEN });
    const service = createPublishService({
      ...deps,
      fetch: stub.fetch,
      log: (line) => logs.push(line),
    });
    const sent = await publishPlan(service, madeUpPlan());
    expect(sent.ok).toBe(true);
    expect(stub.requests.every((request) => request.url.startsWith(`${base}/`))).toBe(true);
  });

  it('serves every publish channel from the service, with the request main checked', async () => {
    const { service } = serviceOf();
    const handlers = createIpcHandlers(
      {} as MainPlatform,
      {} as never,
      {} as never,
      {} as never,
      undefined,
      undefined,
      undefined,
      service,
    );
    const context = {} as HandlerContext;
    const status = await record(handlers[InvokeChannels.publishTokenStatus](undefined, context));
    expect(status).toMatchObject({ set: true, tail: 'abcd' });
    const checked = await record(handlers[InvokeChannels.publishCheckToken](undefined, context));
    expect(checked).toMatchObject({ ok: true, username: 'msm_tester' });
    const parsed = ipcContract[InvokeChannels.publishSetToken].request.safeParse({
      token: STUB_TOKEN,
      extra: true,
    });
    expect(parsed.success).toBe(false);
  });
});
