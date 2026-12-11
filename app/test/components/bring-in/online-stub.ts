/**
 * A stand-in for main's `onlinePacks` service (B1245): made-up Modrinth projects with MSM's own
 * names, every call recorded, nothing sent anywhere. Never Modrinth's real answers.
 */
import type { ModrinthHit, ModrinthProjectDetails, ModrinthVersion } from '@msm/interop';
import type {
  OnlinePacksByHashRequest,
  OnlinePacksDownloadRequest,
  OnlinePacksPlatform,
  OnlinePacksSearchRequest,
  OnlinePacksVersionsRequest,
} from '../../../src/shared/bring-in';

export const SHA512 = 'ab'.repeat(64);
export const SHA1 = 'cd'.repeat(20);

/** A made-up result. */
export function madeUpHit(index: number, over: Partial<ModrinthHit> = {}): ModrinthHit {
  return {
    projectId: `msmproj${index}`,
    slug: `made-up-pack-${index}`,
    title: `Made-up Pack ${index}`,
    author: 'Ann Example',
    description: 'A pack made up for the tests.',
    downloads: 12_345,
    iconUrl: null,
    licenceId: 'MIT',
    updated: '2026-11-20T12:00:00.000Z',
    types: ['datapack'],
    ...over,
  };
}

/** A made-up version with one checked file. */
export function madeUpVersion(
  projectId: string,
  over: Partial<ModrinthVersion> = {},
): ModrinthVersion {
  return {
    versionId: `ver-${projectId}`,
    projectId,
    name: 'First',
    versionNumber: '1.0.0',
    published: '2026-11-20T12:00:00.000Z',
    loaders: ['datapack'],
    gameVersions: ['26.3'],
    files: [
      {
        fileName: 'made-up-pack.zip',
        size: 2048,
        primary: true,
        url: 'https://cdn.modrinth.com/data/msmproj/made-up-pack.zip',
        sha1: SHA1,
        sha512: SHA512,
      },
    ],
    ...over,
  };
}

/** A made-up project's details. */
export function madeUpProject(id: string): ModrinthProjectDetails {
  return {
    projectId: id,
    slug: 'made-up-pack',
    title: 'Made-up Pack',
    description: 'A pack made up for the tests.',
    types: ['datapack'],
    licence: { id: 'CC-BY-4.0', name: 'Creative Commons Attribution 4.0', url: null },
    sourceUrl: null,
    issuesUrl: null,
    pageUrl: 'https://modrinth.com/datapack/made-up-pack',
    iconUrl: null,
    members: ['Ann Example', 'Bo Example'],
  };
}

export interface OnlineStub extends OnlinePacksPlatform {
  searches: OnlinePacksSearchRequest[];
  versionCalls: OnlinePacksVersionsRequest[];
  downloads: OnlinePacksDownloadRequest[];
  hashes: OnlinePacksByHashRequest[];
  projects: string[];
  calls(): number;
}

/** The stub's switches. */
export interface OnlineStubOptions {
  total?: number;
  hits?: (request: OnlinePacksSearchRequest) => ModrinthHit[];
  versions?: ModrinthVersion[] | null;
  mismatch?: boolean;
  known?: boolean;
}

export function onlineStub(options: OnlineStubOptions = {}): OnlineStub {
  const stub: OnlineStub = {
    searches: [],
    versionCalls: [],
    downloads: [],
    hashes: [],
    projects: [],
    calls() {
      return (
        stub.searches.length +
        stub.versionCalls.length +
        stub.downloads.length +
        stub.hashes.length +
        stub.projects.length
      );
    },
    async search(request) {
      stub.searches.push(request);
      const hits = options.hits?.(request) ?? [madeUpHit(1), madeUpHit(2)];
      return {
        ok: true,
        hits,
        total: options.total ?? hits.length,
        offset: request.offset ?? 0,
        limit: request.limit ?? 20,
      };
    },
    async project(request) {
      stub.projects.push(request.id);
      return { ok: true, project: options.known === false ? null : madeUpProject(request.id) };
    },
    async versions(request) {
      stub.versionCalls.push(request);
      return { ok: true, versions: options.versions ?? [madeUpVersion(request.id)] };
    },
    async download(request) {
      stub.downloads.push(request);
      if (options.mismatch === true) {
        return {
          ok: false,
          code: 'hash-mismatch',
          message:
            'The downloaded file is not the one Modrinth lists, so MCSuperMods did not keep it.',
          retryAfterSeconds: null,
        };
      }
      return {
        ok: true,
        download: {
          sha512: request.file.sha512,
          fileName: request.file.fileName,
          size: request.file.size,
        },
      };
    },
    async byHash(request) {
      stub.hashes.push(request);
      return {
        ok: true,
        version: options.known === false ? null : madeUpVersion('msmproj9'),
      };
    },
  };
  return stub;
}
