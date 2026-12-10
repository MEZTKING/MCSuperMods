/**
 * Find online (ADR 0151 D3; B1240): Modrinth's search, a project's details and versions, a
 * file downloaded and checked against Modrinth's SHA-512 into the download cache
 * (`<downloads>/bring-in/<sha512>`, opened from there by `bringIn:open`), and the lookup of a file
 * by its SHA-1 (**Where did this come from?**), over `@msm/interop`'s Modrinth client. Only on the
 * user's press; only the words typed, the filters, ids and hashes are sent, with MCSuperMods'
 * generic user agent. An e2e run points it at a local stub (`MSM_E2E_MODRINTH`).
 *
 * @packageDocumentation
 */

import { randomBytes } from 'node:crypto';
import { mkdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  createModrinthFetch,
  type Downloader,
  downloadChecked,
  MODRINTH_MAX_FILE_BYTES,
  type ModrinthApi,
  ModrinthError,
  type ModrinthGet,
  modrinthProject,
  modrinthVersionByHash,
  modrinthVersions,
  searchModrinth,
} from '@msm/interop';
import type {
  OnlinePacksErrorCode,
  OnlinePacksFailure,
  OnlinePacksPlatform,
} from '../../shared/bring-in';
import { BRING_IN_CACHE_FOLDER } from './bring-in';

/** What the service needs from its host. */
export interface OnlinePacksDeps {
  /** The download cache folder; files go in its `bring-in/`. */
  cacheDir: string;
  /** The `GET` Modrinth's calls go through; one over `fetch` by default. */
  get?: ModrinthGet;
  /** The e2e stub's base address (`MSM_E2E_MODRINTH`), on this machine only. */
  stubBase?: string;
  /** The largest file taken; D2's 1 GB by default. */
  maxBytes?: number;
}

/** The service the IPC layer serves `onlinePacks:*` from. */
export type OnlinePacksService = OnlinePacksPlatform;

const CODES: readonly OnlinePacksErrorCode[] = [
  'rate-limited',
  'unreachable',
  'bad-answer',
  'bad-request',
  'refused-address',
  'too-large',
  'hash-mismatch',
];

function isOnlineCode(code: string): code is OnlinePacksErrorCode {
  return (CODES as readonly string[]).includes(code);
}

/** A failed call in the window's words (a publish's own codes, ADR 0152, never come from reading). */
export function onlineFailure(error: unknown): OnlinePacksFailure {
  if (error instanceof ModrinthError && isOnlineCode(error.code)) {
    return {
      ok: false,
      code: error.code,
      message: error.message,
      retryAfterSeconds: error.retryAfterSeconds,
    };
  }
  return {
    ok: false,
    code: 'unreachable',
    message: 'Modrinth could not be reached. Check the internet connection and try again.',
    retryAfterSeconds: null,
  };
}

/** Creates the service. */
export function createOnlinePacksService(deps: OnlinePacksDeps): OnlinePacksService {
  const stub = deps.stubBase === undefined ? {} : { stubBase: deps.stubBase };
  const get = deps.get ?? createModrinthFetch(stub);
  const api: ModrinthApi = deps.stubBase === undefined ? { get } : { get, base: deps.stubBase };
  const folder = join(deps.cacheDir, BRING_IN_CACHE_FOLDER);
  const maxBytes = deps.maxBytes ?? MODRINTH_MAX_FILE_BYTES;
  /** A file's bytes through the same `GET`, a non-2xx answer an error. */
  const download: Downloader = async (url) => {
    const answer = await get(url);
    if (answer.status < 200 || answer.status > 299) {
      throw new Error(`GET returned ${answer.status}.`);
    }
    return answer.body;
  };

  return {
    async search(request) {
      try {
        return { ok: true, ...(await searchModrinth(api, request)) };
      } catch (error) {
        return onlineFailure(error);
      }
    },
    async project(request) {
      try {
        return { ok: true, project: await modrinthProject(api, request.id) };
      } catch (error) {
        return onlineFailure(error);
      }
    },
    async versions(request) {
      try {
        return {
          ok: true,
          versions: await modrinthVersions(api, request.id, {
            loaders: request.loaders,
            mcVersion: request.mcVersion ?? null,
          }),
        };
      } catch (error) {
        return onlineFailure(error);
      }
    },
    async download(request) {
      const { file } = request;
      const sha512 = file.sha512.toLowerCase();
      const at = join(folder, sha512);
      try {
        // A file already in the cache under its SHA-512 was checked when it was written.
        const known = await stat(at).catch(() => null);
        if (known?.isFile() === true && known.size === file.size) {
          return { ok: true, download: { sha512, fileName: file.fileName, size: known.size } };
        }
        const checked = await downloadChecked(download, file, {
          maxBytes,
          ...(deps.stubBase === undefined ? {} : { api: { base: deps.stubBase } }),
        });
        await mkdir(folder, { recursive: true });
        const partial = join(folder, `.${sha512.slice(0, 16)}-${randomBytes(4).toString('hex')}`);
        try {
          await writeFile(partial, checked.bytes);
          await rename(partial, at);
        } catch (error) {
          await rm(partial, { force: true }).catch(() => undefined);
          throw error;
        }
        return {
          ok: true,
          download: {
            sha512: checked.sha512,
            fileName: file.fileName,
            size: checked.bytes.byteLength,
          },
        };
      } catch (error) {
        if (error instanceof ModrinthError) return onlineFailure(error);
        return {
          ok: false,
          code: 'unreachable',
          message: 'The file could not be kept in MSM’s download folder. Check the disk has room.',
          retryAfterSeconds: null,
        };
      }
    },
    async byHash(request) {
      try {
        return { ok: true, version: await modrinthVersionByHash(api, request.sha1) };
      } catch (error) {
        return onlineFailure(error);
      }
    },
  };
}
