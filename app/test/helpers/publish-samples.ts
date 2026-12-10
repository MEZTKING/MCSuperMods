/**
 * One valid and one invalid request and response for every `publish:*` channel (B1263), for
 * `ipc-contract.test.ts`'s table. Made-up names and ids only; no token, real or test-like.
 */
import type { PublishPlan } from '@msm/interop';
import type { PublishPlatform } from '../../src/shared/publish';

const sha512 = 'c'.repeat(128);
const hash = 'd'.repeat(64);
const bytes = new Uint8Array([1, 2, 3]);

const status = { set: true, tail: 'abcd', encryptionAvailable: true, username: 'msm_tester' };

const failure = {
  ok: false,
  code: 'unauthorised',
  message: 'Modrinth did not accept your token for this.',
  retryAfterSeconds: null,
  missingScope: 'USER_READ',
};

/** A small valid plan: a recorded project and one Fabric version. */
export const samplePlan: PublishPlan = {
  project: { kind: 'recorded', projectId: 'PROJ0001' },
  versions: [
    {
      route: 'fabric-mod',
      data: {
        name: 'Made-up Mod 1.0.1',
        versionNumber: '1.0.1',
        changelog: 'Changed: a made-up block.',
        dependencies: [{ projectId: 'FABRIC01', type: 'required' }],
        gameVersions: ['msm-test-1'],
        versionType: 'release',
        loaders: ['fabric'],
        featured: true,
        environment: 'client_and_server',
      },
      files: [{ fileName: 'made-up-mod-1.0.1.jar', bytes }],
    },
  ],
  gallery: [],
};

const publishAnswer = {
  projectId: 'PROJ0001',
  slug: null,
  versions: [{ index: 0, route: 'fabric-mod', versionId: 'VERS0001', versionNumber: '1.0.1' }],
  gallery: [],
  sent: 1,
  stopped: false,
};

type Sample = { request: [unknown, unknown]; response: [unknown, unknown] };

export const publishSamples: Record<Exclude<keyof PublishPlatform, 'onProgress'>, Sample> = {
  tokenStatus: {
    request: [undefined, { reveal: true }],
    response: [status, { ...status, tail: 'stub-token-whole' }],
  },
  setToken: {
    request: [{ token: 'made-up-token-abcd' }, { token: 'has a space' }],
    response: [
      { ok: true, status },
      { ok: true, status: { ...status, token: 'made-up-token-abcd' } },
    ],
  },
  clearToken: {
    request: [undefined, { token: 'x' }],
    response: [
      { ok: true, status: { set: false, tail: null, encryptionAvailable: true, username: null } },
      { ok: true },
    ],
  },
  checkToken: {
    request: [undefined, { token: 'x' }],
    response: [
      { ok: true, username: 'msm_tester', status },
      { ...failure, code: 'nope' },
    ],
  },
  findProject: {
    request: [{ idOrSlug: 'msm-made-up-mod' }, { idOrSlug: '../x' }],
    response: [
      {
        ok: true,
        project: {
          projectId: 'PROJ0001',
          slug: 'msm-made-up-mod',
          title: 'Made-up Mod',
          status: 'draft',
          members: [{ userId: 'USER0001', username: 'msm_tester', role: 'Owner', accepted: true }],
          versions: [{ versionId: 'VERS0001', versionNumber: '1.0.0', status: 'listed' }],
          member: true,
        },
      },
      { ok: true, project: { projectId: 'PROJ0001' } },
    ],
  },
  slugFree: {
    request: [{ slug: 'msm-made-up-mod' }, { slug: 'a b' }],
    response: [
      { ok: true, free: true },
      { ok: true, free: 'yes' },
    ],
  },
  gameVersions: {
    request: [undefined, { all: true }],
    response: [
      { ok: true, versions: [{ version: 'msm-test-1', type: 'release', major: true }] },
      { ok: true, versions: [{ version: 'msm-test-1' }] },
    ],
  },
  loaders: {
    request: [undefined, { all: true }],
    response: [
      { ok: true, loaders: [{ name: 'fabric', projectTypes: ['mod'] }] },
      { ok: true, loaders: [{ name: 3, projectTypes: [] }] },
    ],
  },
  categories: {
    request: [undefined, { all: true }],
    response: [
      {
        ok: true,
        categories: [{ name: 'decoration', projectType: 'mod', header: 'categories' }],
      },
      failure.message,
    ],
  },
  dryRun: {
    request: [
      { plan: samplePlan },
      {
        plan: {
          ...samplePlan,
          versions: [{ ...samplePlan.versions[0], files: [{ fileName: '../x.jar', bytes }] }],
        },
      },
    ],
    response: [
      {
        ok: true,
        hash,
        lines: [
          '1. Upload the Fabric mod as version 1.0.1',
          '   Sent with: Your token (ending …abcd)',
        ],
        requests: [{ kind: 'create-version', route: 'fabric-mod', bodyLength: 900 }],
        totalBytes: 900,
        keptUntil: 1_800_000,
      },
      { ok: true, hash: 'not a hash', lines: [], requests: [], totalBytes: 0, keptUntil: 0 },
    ],
  },
  send: {
    request: [
      { hash, files: [sha512] },
      { hash, files: ['not a digest'] },
    ],
    response: [
      { ok: true, answer: publishAnswer },
      { ...failure, sent: { ...publishAnswer, token: 'x' } },
    ],
  },
  cancel: {
    request: [undefined, { hash }],
    response: [undefined, 'stopped'],
  },
  screenshots: {
    request: [undefined, { folder: '/etc' }],
    response: [
      {
        ok: true,
        available: true,
        screenshots: [{ fileName: '2026-12-10_10.00.00.png', size: 1200, modifiedAt: 1 }],
      },
      {
        ok: true,
        available: true,
        screenshots: [{ fileName: '../x.png', size: 1, modifiedAt: 1 }],
      },
    ],
  },
  screenshot: {
    request: [{ fileName: '2026-12-10_10.00.00.png' }, { fileName: '../../secret.png' }],
    response: [
      { ok: true, bytes },
      { ok: true, bytes: 'png' },
    ],
  },
};
