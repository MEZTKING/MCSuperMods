/**
 * Modpacks in the main process (ADR 0046): the remembered list, reading and writing
 * `msm.modpack.json`, adding member projects, read-only member snapshots for builds, and
 * Modrinth lookups, and the one batched check of which pinned mods have a build for another
 * Minecraft version (ADR 0136 D9). The file format lives in `@msm/core`; Modrinth parsing in
 * `@msm/interop`. The network is used only when the renderer asks (a click).
 *
 * Only modpacks in the remembered list are read or written, and only members a remembered
 * modpack lists are snapshotted, so the renderer cannot read arbitrary folders through it.
 *
 * **Bring in a modpack…** (ADR 0151 R3, B1343): the mods of a Modrinth modpack found on Modrinth
 * by SHA-512 in one batched call (`@msm/interop`'s `modrinthFilesBySha512`), the files from the
 * other hosts the format allows downloaded on the user's press into the download cache and
 * checked by SHA-512, the new modpack's folder written (`msm.modpack.json` with its `kept` list,
 * each kept file's bytes at `kept/<side>/<path>`, copied from the opened `.mrpack` through the
 * bring-in process or from the cache), and kept files read back, checked, for a build or the
 * modpack's own instance.
 *
 * @packageDocumentation
 */

import { createHash, randomBytes } from 'node:crypto';
import { lstat, mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, join, normalize, relative, resolve, sep } from 'node:path';
import {
  compareModpackKeptFiles,
  createModpack,
  isFabricLoaderVersion,
  isModpackKeptPath,
  isModpackLoaderVersion,
  isModpackProjectPath,
  MODPACK_FILE,
  type Modpack,
  type ModpackKeptFile,
  modpackKeptLocation,
  modpackLoader,
  parseModpack,
  serialiseModpack,
} from '@msm/core';
import {
  checkModrinthUpdates,
  createModrinthFetch,
  createModrinthPost,
  type Downloader,
  fetchDownloader,
  fetchJsonPoster,
  ModrinthError,
  type ModrinthGet,
  ModrinthLookupError,
  type ModrinthPost,
  MRPACK_DOWNLOAD_HOSTS,
  modrinthFilesBySha512,
  type Poster,
  type RecipeTargetFacts,
  type RunAction,
  resolveModrinthMod,
} from '@msm/interop';
import type { OnlinePacksErrorCode, OnlinePacksFailure } from '../../shared/bring-in';
import {
  MODPACK_DOWNLOAD_MAX_BYTES,
  MODPACK_FILES_CACHE_FOLDER,
  MODPACK_READ_KEPT_MAX_BYTES,
  type ModpackBringInAnswer,
  type ModpackBringInPlatform,
  type ModpackBringInRequest,
  type ModpackDownloadFile,
  type ModpackDownloadResult,
  type ModpackFindModsAnswer,
  type ModpackKeptBytes,
  type ModpackKeptRef,
} from '../../shared/modpack-bring-in';
import type {
  ModpackListEntry,
  ModpackMemberSummary,
  ModpackMemberView,
  ModpackView,
  ModrinthModLookup,
  ModrinthModUpdate,
  ProjectSnapshotFile,
} from '../../shared/platform';
import type { ModpackKeptCopy, ModpackKeptWritten } from '../bring-in/protocol';
import { e2eMrpackFileUrl, readE2eMrpackFiles } from '../e2e-hooks';
import { readModInfo, readRecentSummary } from './recent-summary';
import type { SettingsStore } from './settings';

/** The project file a member folder must hold. */
const PROJECT_FILE = 'msm.project.json';
/** What a member snapshot includes, besides the project file. */
const SNAPSHOT_FOLDERS = ['content', 'assets'] as const;
/** Snapshot limits: a project bigger than this is refused rather than half read. */
export const SNAPSHOT_MAX_FILES = 20_000;
export const SNAPSHOT_MAX_BYTES = 512 * 1024 * 1024;

/** The service; mirrors `PlatformAdapter['modpacks']`. */
export interface ModpackService extends ModpackBringInPlatform {
  list(): Promise<ModpackListEntry[]>;
  create(name: string, targetId: string): Promise<ModpackView | null>;
  addExisting(): Promise<ModpackView | null>;
  forget(root: string): Promise<void>;
  read(root: string): Promise<ModpackView>;
  write(root: string, modpack: Modpack): Promise<ModpackView>;
  addProject(root: string, projectRoot: string | null): Promise<ModpackView | null>;
  readProject(root: string, path: string): Promise<ProjectSnapshotFile[]>;
  memberSummary(root: string, path: string): Promise<ModpackMemberSummary>;
  lookupMod(
    input: string,
    gameVersion: string,
    loader?: 'fabric' | 'neoforge',
  ): Promise<ModrinthModLookup>;
  checkMods(
    sha1s: string[],
    gameVersion: string,
    loader?: 'fabric' | 'neoforge',
  ): Promise<ModrinthModUpdate[]>;
}

/** What the service needs from its host. */
export interface ModpackDeps {
  settings: Pick<SettingsStore, 'modpackRoots' | 'addModpackRoot' | 'removeModpackRoot'>;
  /** A folder picker; returns an absolute folder or `null`. */
  pickDirectory(opts: { title: string; mustBeEmpty?: boolean }): Promise<string | null>;
  /** Atomic file write (temporary file and rename). */
  writeFileAtomic(path: string, data: Uint8Array): Promise<void>;
  /** Whether paths compare case-insensitively (Windows, macOS). */
  caseInsensitive: boolean;
  /** Defaults to `fetch` over HTTPS. */
  download?: Downloader;
  /** Defaults to a JSON `POST` over HTTPS with MCSuperMods' User-Agent. */
  post?: Poster;
  /** The download cache folder; a modpack's files from other hosts go in its `modpack-files/`. */
  cacheDir?: string;
  /**
   * The bring-in process's copy of an opened `.mrpack`'s kept files into the new modpack's
   * folder (B1343; archives as stored, never opened).
   */
  copyKept?(request: {
    handle: string;
    target: string;
    files: ModpackKeptCopy[];
  }): Promise<ModpackKeptWritten[]>;
  /** Modrinth's `GET` and `POST` for the batched look-up; over `fetch` by default. */
  modrinthGet?: ModrinthGet;
  modrinthPost?: ModrinthPost;
  /** The e2e stub's base address (`MSM_E2E_MODRINTH`), on this machine only. */
  stubBase?: string;
  /**
   * The e2e stub for a modpack's files from other hosts (`MSM_E2E_MRPACK_FILES`, B1352), on this
   * machine only; `null` for none. Read from the e2e hooks when left out, which give `null` in a
   * normal start. The allowed hosts are still checked on each file's own address.
   */
  filesStubBase?: string | null;
  /**
   * Downloads a modpack's file from an allowed host (the address checked before); over `fetch`,
   * HTTPS only, by default.
   */
  fetchFile?(url: string, maxBytes: number): Promise<Uint8Array>;
}

/** A failed Modrinth call in the window's words, as Find online says it. */
function onlineFailure(error: unknown): OnlinePacksFailure {
  if (error instanceof ModrinthError) {
    return {
      ok: false,
      code: error.code as OnlinePacksErrorCode,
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

/** Lower-case hex SHA-512 of bytes. */
function sha512Of(bytes: Uint8Array): string {
  return createHash('sha512').update(bytes).digest('hex');
}

/**
 * The run action of a modpack's own instance (ADR 0133 D2; ADR 0159 D6, B1415): its jars by mod
 * id, its Modrinth mods, and its loader (NeoForge for a NeoForge modpack, so the instance runs
 * NeoForge and gets no Fabric API). For `test-in-minecraft.ts`' modpack run.
 */
export function modpackRunAction(
  modpack: Pick<Modpack, 'name' | 'mods' | 'loader'>,
  modIds: readonly string[],
): Extract<RunAction, { kind: 'modpack' }> {
  return {
    kind: 'modpack',
    name: modpack.name,
    modIds: [...modIds],
    extraMods: modpack.mods.map((mod) => ({ fileName: mod.fileName, projectId: mod.projectId })),
    ...(modpackLoader(modpack) === 'neoforge' ? { loader: 'neoforge' as const } : {}),
  };
}

/**
 * The target's recipe facts for a modpack's own instance: a NeoForge modpack that came with its
 * own NeoForge build (B1400 NQ11) runs on that build, with the channel its name says; any other
 * modpack on the target's. A target without NeoForge facts is left as it is (the recipe then says
 * NeoForge has no build for the version).
 */
export function modpackRecipeTargetFacts(
  facts: RecipeTargetFacts,
  modpack: Pick<Modpack, 'loader' | 'neoforge'>,
): RecipeTargetFacts {
  const own = modpack.neoforge;
  if (modpackLoader(modpack) !== 'neoforge' || own === undefined || facts.neoforge === undefined) {
    return facts;
  }
  return {
    ...facts,
    neoforge: {
      ...facts.neoforge,
      version: own,
      channel: own.endsWith('-beta') ? 'beta' : 'stable',
    },
  };
}

/** The address's host when it is HTTPS on a host a modpack may download from, else `null`. */
export function modpackDownloadHost(url: string): string | null {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' &&
      parsed.username === '' &&
      parsed.password === '' &&
      parsed.port === '' &&
      MRPACK_DOWNLOAD_HOSTS.includes(parsed.hostname)
      ? parsed.hostname
      : null;
  } catch {
    return null;
  }
}

/** The most redirects a download follows (GitHub's release files move to its file host once). */
const MAX_REDIRECTS = 5;

/**
 * A modpack's file over `fetch`: the first address on an allowed host (checked by the caller),
 * redirects followed by hand over HTTPS only (a release file on GitHub moves to its file host),
 * at most `maxBytes`. The SHA-512 check after it is what makes the bytes trusted.
 */
async function fetchFileOverHttps(url: string, maxBytes: number): Promise<Uint8Array> {
  const fetchFn = globalFetch();
  let at = url;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const response = await fetchFn(at, {
      redirect: 'manual',
      headers: { 'User-Agent': 'MCSuperMods', Accept: '*/*' },
    });
    if (response.status >= 300 && response.status < 400) {
      const next = response.headers.get('location');
      if (next === null) throw new Error('The download moved without saying where.');
      const target = new URL(next, at);
      if (target.protocol !== 'https:') throw new Error('The download moved off a secure address.');
      at = target.toString();
      continue;
    }
    return fileBody(response, maxBytes);
  }
  throw new Error('The download moved too many times.');
}

/** The answer `fetch` gives, as far as a download reads it. */
interface FileResponse {
  status: number;
  headers: { get(name: string): string | null };
  arrayBuffer(): Promise<ArrayBuffer>;
}

/** `fetch` as it is at the call (so an e2e run's network watch sees every request). */
function globalFetch(): (
  url: string,
  init: { redirect: 'manual' | 'error'; headers: Record<string, string> },
) => Promise<FileResponse> {
  const fetchFn = (
    globalThis as {
      fetch?: (
        url: string,
        init: { redirect: 'manual' | 'error'; headers: Record<string, string> },
      ) => Promise<FileResponse>;
    }
  ).fetch;
  if (fetchFn === undefined) throw new Error('fetch is not available.');
  return fetchFn;
}

/** A download's bytes when the server answered with them, at most `maxBytes`. */
async function fileBody(response: FileResponse, maxBytes: number): Promise<Uint8Array> {
  if (response.status < 200 || response.status > 299) {
    throw new Error(`The server answered ${response.status}.`);
  }
  const length = Number(response.headers.get('content-length') ?? '0');
  if (length > maxBytes) throw new Error('The file is larger than MCSuperMods takes.');
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.byteLength > maxBytes) throw new Error('The file is larger than MCSuperMods takes.');
  return bytes;
}

/**
 * An e2e run's downloads (B1352): each allowed address asked of the local stub at `base` as
 * `<base>/<host><path>`, with no redirect followed, so nothing leaves the machine.
 */
export function stubFileFetcher(
  base: string,
): (url: string, maxBytes: number) => Promise<Uint8Array> {
  return async (url, maxBytes) =>
    fileBody(
      await globalFetch()(e2eMrpackFileUrl(base, url), {
        redirect: 'error',
        headers: { 'User-Agent': 'MCSuperMods', Accept: '*/*' },
      }),
      maxBytes,
    );
}

/** `path` with `/` separators, for member paths written to the modpack file. */
function posix(path: string): string {
  return path.split(sep).join('/');
}

async function isFile(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isFile();
  } catch {
    return false;
  }
}

async function isDirectory(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isDirectory();
  } catch {
    return false;
  }
}

/** Reads `msm.project.json`'s name and target id; `null`s when unreadable. */
async function projectFacts(
  root: string,
): Promise<{ name: string | null; targetId: string | null }> {
  try {
    const parsed = JSON.parse(await readFile(join(root, PROJECT_FILE), 'utf8')) as Record<
      string,
      unknown
    >;
    return {
      name: typeof parsed.name === 'string' ? parsed.name : null,
      targetId:
        Array.isArray(parsed.targets) && typeof parsed.targets[0] === 'string'
          ? parsed.targets[0]
          : null,
    };
  } catch {
    return { name: null, targetId: null };
  }
}

/** Creates the service. */
export function createModpackService(deps: ModpackDeps): ModpackService {
  const download = deps.download ?? fetchDownloader;
  const post = deps.post ?? fetchJsonPoster;
  const key = (path: string) => {
    const folder = normalize(path).replace(/[\\/]+$/, '');
    return deps.caseInsensitive ? folder.toLowerCase() : folder;
  };

  /** The remembered root matching `root`, or a thrown error. */
  const known = async (root: string): Promise<string> => {
    if (!isAbsolute(root)) throw new Error('A modpack folder must be an absolute path.');
    const match = (await deps.settings.modpackRoots()).find((entry) => key(entry) === key(root));
    if (match === undefined) throw new Error('That modpack is not in the Modpacks list.');
    return match;
  };

  const readFileOf = async (root: string): Promise<Modpack> => {
    let text: string;
    try {
      text = await readFile(join(root, MODPACK_FILE), 'utf8');
    } catch {
      throw new Error(`${root} has no ${MODPACK_FILE}.`);
    }
    return parseModpack(text);
  };

  /** The absolute folder of member `path`. */
  const memberRoot = (root: string, path: string): string =>
    path.startsWith('/') || /^[A-Za-z]:\//.test(path)
      ? normalize(path)
      : resolve(root, ...path.split('/'));

  const view = async (root: string, modpack: Modpack): Promise<ModpackView> => {
    const members: ModpackMemberView[] = [];
    for (const { path } of modpack.projects) {
      const folder = memberRoot(root, path);
      const found = await isFile(join(folder, PROJECT_FILE));
      members.push({
        path,
        root: folder,
        found,
        ...(found ? await projectFacts(folder) : { name: null, targetId: null }),
      });
    }
    return { root, modpack, members };
  };

  /**
   * The folder of member `path` of the remembered modpack `root`, or a thrown error: only members
   * a remembered modpack lists are read, so the renderer cannot read arbitrary folders.
   */
  const knownMember = async (root: string, path: string): Promise<string> => {
    const match = await known(root);
    const modpack = await readFileOf(match);
    if (!modpack.projects.some((entry) => entry.path === path)) {
      throw new Error(`${path} is not a project of this modpack.`);
    }
    return memberRoot(match, path);
  };

  const writeModpack = async (root: string, modpack: Modpack): Promise<void> => {
    // Round-trip through the parser so only a valid file is ever written.
    const text = serialiseModpack(parseModpack(serialiseModpack(modpack)));
    await deps.writeFileAtomic(join(root, MODPACK_FILE), new TextEncoder().encode(text));
  };

  const modrinthApi = () => {
    const stub = deps.stubBase === undefined ? {} : { stubBase: deps.stubBase };
    const get = deps.modrinthGet ?? createModrinthFetch(stub);
    const postJson = deps.modrinthPost ?? createModrinthPost(stub);
    return deps.stubBase === undefined
      ? { get, post: postJson }
      : { get, post: postJson, base: deps.stubBase };
  };
  const filesStub =
    deps.filesStubBase === undefined ? readE2eMrpackFiles(process.env) : deps.filesStubBase;
  const fetchFile =
    deps.fetchFile ?? (filesStub === null ? fetchFileOverHttps : stubFileFetcher(filesStub));
  const filesCache = (): string | null =>
    deps.cacheDir === undefined ? null : join(deps.cacheDir, MODPACK_FILES_CACHE_FOLDER);

  /** A checked file of the cache by its SHA-512, or `null` when it is not there or changed. */
  const cachedFile = async (sha512: string): Promise<Uint8Array | null> => {
    const folder = filesCache();
    if (folder === null || !/^[0-9a-f]{128}$/.test(sha512)) return null;
    const bytes = await readFile(join(folder, sha512)).catch(() => null);
    if (bytes === null) return null;
    const data = new Uint8Array(bytes);
    return sha512Of(data) === sha512 ? data : null;
  };

  /** One download: the first address that answers with the right bytes, into the cache. */
  const downloadOne = async (file: ModpackDownloadFile): Promise<ModpackDownloadResult> => {
    const sha512 = file.sha512.toLowerCase();
    const folder = filesCache();
    if (folder === null) {
      return { sha512, ok: false, message: 'MCSuperMods has no download folder to keep it in.' };
    }
    if ((await cachedFile(sha512)) !== null) return { sha512, ok: true };
    const hosts = file.urls.map(modpackDownloadHost);
    const urls = file.urls.filter((_, index) => hosts[index] !== null);
    if (urls.length === 0) {
      return {
        sha512,
        ok: false,
        message: `${file.name} is not on a site modpacks may download from, so MCSuperMods leaves it out.`,
      };
    }
    let mismatch = false;
    for (const url of urls) {
      let bytes: Uint8Array;
      try {
        bytes = await fetchFile(
          url,
          Math.min(MODPACK_DOWNLOAD_MAX_BYTES, file.size || MODPACK_DOWNLOAD_MAX_BYTES),
        );
      } catch {
        continue;
      }
      if (sha512Of(bytes) !== sha512) {
        mismatch = true;
        continue;
      }
      await mkdir(folder, { recursive: true });
      const partial = join(folder, `.${sha512.slice(0, 16)}-${randomBytes(4).toString('hex')}`);
      try {
        await writeFile(partial, bytes);
        await rename(partial, join(folder, sha512));
      } catch {
        await rm(partial, { force: true }).catch(() => undefined);
        return {
          sha512,
          ok: false,
          message: `${file.name} could not be kept in MCSuperMods’ download folder. Check the disk has room.`,
        };
      }
      return { sha512, ok: true };
    }
    return {
      sha512,
      ok: false,
      message: mismatch
        ? `The download of ${file.name} is not the file the modpack names, so MCSuperMods leaves it out.`
        : `${file.name} could not be downloaded. Check the internet connection and try again.`,
    };
  };

  /** The modpack a bring-in would write, checked by the parser before any folder is asked for. */
  const plannedModpack = (request: ModpackBringInRequest, kept: ModpackKeptFile[]): Modpack =>
    parseModpack(
      serialiseModpack({
        ...createModpack(
          request.name.trim() === '' ? 'My modpack' : request.name.trim(),
          request.targetId,
        ),
        version: request.version.trim() === '' ? '1.0.0' : request.version.trim(),
        ...(request.summary === undefined || request.summary.trim() === ''
          ? {}
          : { summary: request.summary.trim() }),
        mods: request.mods,
        ...(kept.length === 0 ? {} : { kept }),
        // The pack's own loader, kept only when it reads as a version (ADR 0151 F19, B1351);
        // a NeoForge pack's own NeoForge build the same way (ADR 0159 D7, B1415).
        ...(request.loader === 'neoforge'
          ? {
              loader: 'neoforge' as const,
              ...(request.neoforge === undefined || !isModpackLoaderVersion(request.neoforge)
                ? {}
                : { neoforge: request.neoforge }),
            }
          : request.fabricLoader === undefined || !isFabricLoaderVersion(request.fabricLoader)
            ? {}
            : { fabricLoader: request.fabricLoader }),
      }),
    );

  const bringIn = async (request: ModpackBringInRequest): Promise<ModpackBringInAnswer> => {
    const refused = (reason: string): ModpackBringInAnswer => ({
      ok: false,
      cancelled: false,
      reason,
    });
    const seen = new Set<string>();
    for (const file of request.kept) {
      if (!isModpackKeptPath(file.path))
        return refused('A file of this modpack has a place MCSuperMods cannot use.');
      const place = `${file.side}\n${file.path}`;
      if (seen.has(place)) return refused('Two files of this modpack would go to the same place.');
      seen.add(place);
    }
    // The names, mods and paths are checked before a folder is asked for (sizes come later).
    const placeholder = 'f'.repeat(128);
    try {
      plannedModpack(
        request,
        request.kept.map((file) => ({
          path: file.path,
          side: file.side,
          sha512: placeholder,
          size: 0,
        })),
      );
    } catch (error) {
      return refused(error instanceof Error ? error.message : 'This modpack cannot be written.');
    }
    const picked = await deps.pickDirectory({
      title: 'Choose an empty folder for the modpack',
      mustBeEmpty: true,
    });
    if (picked === null) return { ok: false, cancelled: true, reason: '' };
    if (!isAbsolute(picked)) return refused('The modpack folder must be an absolute path.');
    const root = normalize(picked);
    const inside = await readdir(root).catch(() => null);
    if (inside === null) return refused('That folder is not there. Choose another.');
    if (inside.length > 0) return refused('That folder is not empty. Choose an empty one.');
    const kept: ModpackKeptFile[] = [];
    let bytes = 0;
    try {
      // The pack's own files are copied in the bring-in process, archives as stored.
      const fromPack = request.kept.flatMap((file) =>
        file.from.type === 'pack' ? [{ file, entry: file.from.entry }] : [],
      );
      if (fromPack.length > 0) {
        if (deps.copyKept === undefined) {
          throw new Error('This modpack is no longer open. Open it again.');
        }
        const written = await deps.copyKept({
          handle: request.handle,
          target: root,
          files: fromPack.map(({ file, entry }) => ({ entry, to: modpackKeptLocation(file) })),
        });
        for (const { file } of fromPack) {
          const done = written.find((entry) => entry.to === modpackKeptLocation(file));
          if (done === undefined) throw new Error(`${file.path} could not be kept.`);
          kept.push({ path: file.path, side: file.side, sha512: done.sha512, size: done.size });
          bytes += done.size;
        }
      }
      // Downloads come from the cache, checked again by their SHA-512.
      for (const file of request.kept) {
        if (file.from.type !== 'download') continue;
        const data = await cachedFile(file.from.sha512.toLowerCase());
        if (data === null) {
          throw new Error(
            'A downloaded file of this modpack is no longer in the download folder. Download them again.',
          );
        }
        const at = join(root, ...modpackKeptLocation(file).split('/'));
        await mkdir(dirname(at), { recursive: true });
        await deps.writeFileAtomic(at, data);
        kept.push({
          path: file.path,
          side: file.side,
          sha512: sha512Of(data),
          size: data.byteLength,
        });
        bytes += data.byteLength;
      }
      kept.sort(compareModpackKeptFiles);
      const modpack = plannedModpack(request, kept);
      await writeModpack(root, modpack);
      await deps.settings.addModpackRoot(root);
      return { ok: true, view: await view(root, modpack), files: kept.length, bytes };
    } catch (error) {
      // Nothing half-written is left in the folder the user picked.
      await rm(join(root, 'kept'), { recursive: true, force: true }).catch(() => undefined);
      await rm(join(root, MODPACK_FILE), { force: true }).catch(() => undefined);
      return refused(error instanceof Error ? error.message : 'The modpack could not be written.');
    }
  };

  const readKept = async (root: string, files?: ModpackKeptRef[]): Promise<ModpackKeptBytes[]> => {
    const match = await known(root);
    const listed = (await readFileOf(match)).kept ?? [];
    const wanted =
      files === undefined
        ? listed
        : files.map((file) => {
            const entry = listed.find((item) => item.path === file.path && item.side === file.side);
            if (entry === undefined) throw new Error(`${file.path} is not kept with this modpack.`);
            return entry;
          });
    const out: ModpackKeptBytes[] = [];
    let total = 0;
    for (const entry of wanted) {
      total += entry.size;
      if (total > MODPACK_READ_KEPT_MAX_BYTES) {
        throw new Error('The files kept with this modpack are too large to read at once.');
      }
      const at = join(match, ...modpackKeptLocation(entry).split('/'));
      const info = await lstat(at).catch(() => null);
      if (info === null || !info.isFile()) {
        throw new Error(`${entry.path}, kept with this modpack, is missing from its folder.`);
      }
      const data = new Uint8Array(await readFile(at));
      if (data.byteLength !== entry.size || sha512Of(data) !== entry.sha512) {
        throw new Error(`${entry.path}, kept with this modpack, was changed outside MCSuperMods.`);
      }
      out.push({ path: entry.path, side: entry.side, data });
    }
    return out;
  };

  return {
    async list() {
      const out: ModpackListEntry[] = [];
      for (const root of await deps.settings.modpackRoots()) {
        try {
          out.push({ root, name: (await readFileOf(root)).name, found: true });
        } catch {
          out.push({ root, name: null, found: false });
        }
      }
      return out;
    },

    async create(name, targetId) {
      const picked = await deps.pickDirectory({
        title: 'Choose an empty folder for the modpack',
        mustBeEmpty: true,
      });
      if (picked === null) return null;
      if (!isAbsolute(picked)) throw new Error('The modpack folder must be an absolute path.');
      const root = normalize(picked);
      if (await isFile(join(root, MODPACK_FILE))) {
        throw new Error('That folder already holds a modpack: use Add existing modpack instead.');
      }
      const modpack = createModpack(name.trim() === '' ? 'My modpack' : name.trim(), targetId);
      await writeModpack(root, modpack);
      await deps.settings.addModpackRoot(root);
      return view(root, modpack);
    },

    async addExisting() {
      const picked = await deps.pickDirectory({ title: 'Choose a modpack folder' });
      if (picked === null) return null;
      const root = normalize(picked);
      const modpack = await readFileOf(root);
      await deps.settings.addModpackRoot(root);
      return view(root, modpack);
    },

    async forget(root) {
      await deps.settings.removeModpackRoot(root);
    },

    async read(root) {
      const match = await known(root);
      return view(match, await readFileOf(match));
    },

    async write(root, modpack) {
      const match = await known(root);
      await writeModpack(match, modpack);
      return view(match, await readFileOf(match));
    },

    async addProject(root, projectRoot) {
      const match = await known(root);
      const chosen =
        projectRoot ?? (await deps.pickDirectory({ title: 'Choose a project folder to add' }));
      if (chosen === null) return null;
      if (!isAbsolute(chosen)) throw new Error('The project folder must be an absolute path.');
      const folder = normalize(chosen);
      if (!(await isFile(join(folder, PROJECT_FILE)))) {
        throw new Error(`${folder} is not an MCSuperMods project (it has no ${PROJECT_FILE}).`);
      }
      const rel = relative(match, folder);
      // Relative when on the same drive (`relative` gives an absolute path otherwise).
      const path = rel === '' ? '.' : isAbsolute(rel) ? posix(folder) : posix(rel);
      if (!isModpackProjectPath(path)) {
        throw new Error('A modpack cannot list its own folder as a project.');
      }
      const modpack = await readFileOf(match);
      if (modpack.projects.some((entry) => key(memberRoot(match, entry.path)) === key(folder))) {
        throw new Error('That project is already in the modpack.');
      }
      const next = { ...modpack, projects: [...modpack.projects, { path }] };
      await writeModpack(match, next);
      return view(match, next);
    },

    async readProject(root, path) {
      const folder = await knownMember(root, path);
      if (!(await isFile(join(folder, PROJECT_FILE)))) {
        throw new Error(`The project ${path} was not found.`);
      }
      const files: ProjectSnapshotFile[] = [
        { path: PROJECT_FILE, data: new Uint8Array(await readFile(join(folder, PROJECT_FILE))) },
      ];
      let bytes = files[0]?.data.byteLength ?? 0;
      const walk = async (absolute: string, rel: string): Promise<void> => {
        for (const entry of await readdir(absolute, { withFileTypes: true })) {
          // Symbolic links are skipped: a snapshot never leaves the project folder.
          if (entry.isSymbolicLink()) continue;
          const childRel = `${rel}/${entry.name}`;
          const childAbs = join(absolute, entry.name);
          if (entry.isDirectory()) {
            await walk(childAbs, childRel);
          } else if (entry.isFile()) {
            const data = new Uint8Array(await readFile(childAbs));
            bytes += data.byteLength;
            files.push({ path: childRel, data });
            if (files.length > SNAPSHOT_MAX_FILES || bytes > SNAPSHOT_MAX_BYTES) {
              throw new Error(`The project ${path} is too large to build in a modpack.`);
            }
          }
        }
      };
      for (const name of SNAPSHOT_FOLDERS) {
        if (await isDirectory(join(folder, name))) await walk(join(folder, name), name);
      }
      return files;
    },

    async memberSummary(root, path) {
      const folder = await knownMember(root, path);
      if (!(await isFile(join(folder, PROJECT_FILE)))) {
        throw new Error(`The project ${path} was not found.`);
      }
      const [summary, mod] = await Promise.all([readRecentSummary(folder), readModInfo(folder)]);
      return { ...summary, modId: mod.modId, modName: mod.name, modVersion: mod.version };
    },

    async lookupMod(input, gameVersion, loader) {
      try {
        return await resolveModrinthMod(download, input, gameVersion, loader ?? 'fabric');
      } catch (error) {
        if (error instanceof ModrinthLookupError) throw new Error(error.message);
        throw error;
      }
    },

    async checkMods(sha1s, gameVersion, loader) {
      try {
        return await checkModrinthUpdates(post, sha1s, gameVersion, loader ?? 'fabric');
      } catch (error) {
        if (error instanceof ModrinthLookupError) throw new Error(error.message);
        throw error;
      }
    },

    async findMods(sha512s): Promise<ModpackFindModsAnswer> {
      if (sha512s.length === 0) return { ok: true, found: [] };
      try {
        const found = await modrinthFilesBySha512(modrinthApi(), sha512s);
        return {
          ok: true,
          found: [...found.values()].map((file) => ({
            sha512: file.sha512,
            projectId: file.projectId,
            versionId: file.versionId,
            title: file.title.trim() === '' ? file.projectId : file.title,
            versionNumber: file.versionNumber.slice(0, 256),
            licence: file.licence,
          })),
        };
      } catch (error) {
        return onlineFailure(error);
      }
    },

    async downloadFiles(files) {
      const out: ModpackDownloadResult[] = [];
      for (const file of files) out.push(await downloadOne(file));
      return out;
    },

    bringIn,
    readKept,
  };
}
