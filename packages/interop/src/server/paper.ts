/**
 * The Paper server of a local server (ADR 0134 D7, B789): the pinned build from PaperMC's own
 * download service (Fill v3), its SHA-256 compared with the target's (`Target.paper.sha256`)
 * before anything is kept or run, a download cache keyed by that SHA-256, and how a Paper server
 * is started from it.
 *
 * Hosts (the user's answer to ADR 0134 question 1): `fill.papermc.io` for the build's record and
 * `fill-data.papermc.io` for the jar, nothing else; Paper's own launcher (paperclip) then fetches
 * Minecraft's server jar from Mojang (`piston-data.mojang.com`) at the first start. Every request
 * sends {@link paperUserAgent}: the app's name, its version and its public repository, nothing
 * about the user, their computer or their mod (question 2). Only the pinned build is ever asked
 * for, never "latest".
 *
 * The cache folder of a build, `<cacheDir>/paper-server/<sha256>/`, holds `paper.jar` and, after
 * the first start, Paper's own `cache/` (Mojang's server jar), `libraries/` and `versions/`
 * (about 220 MB in all): the server is started with `-DbundlerRepoDir=<that folder>`, so every
 * server folder of the same build shares them and a second server downloads nothing. The server
 * folder holds only what the server writes (the world, `plugins/`, settings, logs).
 *
 * No Node imports: the downloader and the hasher are injected (defaults: Web Crypto, and
 * {@link paperDownloader} over the global `fetch`).
 */

import { type Sha256, webCryptoSha256 } from '../fabric/changes';
import { type Downloader, SAFE_VERSION } from '../fabric/types';
import { type InstallFileSystem, joinInstallPath } from '../minecraft-install/fs';
import { ServerError } from './errors';
import { DEFAULT_SERVER_MEMORY_MB, type ServerStartCommand } from './fabric-launcher';

/** PaperMC's Fill v3 service for the `paper` project. */
export const PAPER_FILL = 'https://fill.papermc.io/v3/projects/paper';

/** The hosts the app downloads Paper from, and nothing else (ADR 0134 question 1). */
export const PAPER_HOSTS: readonly string[] = ['fill.papermc.io', 'fill-data.papermc.io'];

/** The app's public repository, named in the User-Agent. */
export const MSM_REPOSITORY = 'https://github.com/MEZTKING/MCSuperMods';

/** The cache folder inside the download cache. */
export const PAPER_SERVER_CACHE = 'paper-server';

/** The Paper jar's file name in its cache folder. */
export const PAPER_SERVER_FILE = 'paper.jar';

/** The largest Paper jar accepted, in bytes (build 273 is 55.3 MB). */
export const PAPER_MAX_BYTES = 160 * 1024 * 1024;

/** The largest build record accepted, in bytes. */
const RECORD_MAX_BYTES = 256 * 1024;

const SHA256 = /^[0-9a-f]{64}$/;

/**
 * The User-Agent the app sends PaperMC: `MCSuperMods/<app version> (+<repository>)`
 * (ADR 0134 question 2). Nothing else is added.
 */
export function paperUserAgent(appVersion: string): string {
  if (!SAFE_VERSION.test(appVersion)) {
    throw new ServerError(
      'server.bad-recipe',
      `${JSON.stringify(appVersion)} is not a valid app version.`,
    );
  }
  return `MCSuperMods/${appVersion} (+${MSM_REPOSITORY})`;
}

/** The pinned build a Paper server uses: the target's `paper.minBuild` and `paper.sha256`. */
export interface PaperBuildWanted {
  mcVersion: string;
  build: number;
  /** Lower-case hex SHA-256 of the build's server jar (`Target.paper.sha256`). */
  sha256: string;
}

function checkWanted(wanted: PaperBuildWanted): void {
  if (!SAFE_VERSION.test(wanted.mcVersion)) {
    throw new ServerError(
      'server.bad-recipe',
      `${JSON.stringify(wanted.mcVersion)} is not a valid Minecraft version.`,
    );
  }
  if (!Number.isInteger(wanted.build) || wanted.build < 1 || wanted.build > 1_000_000) {
    throw new ServerError('server.bad-recipe', `${wanted.build} is not a Paper build.`);
  }
  if (!SHA256.test(wanted.sha256)) {
    throw new ServerError('server.bad-recipe', 'The Paper build has no valid checksum.');
  }
}

/** The Fill call for one build: `<fill>/versions/<mc>/builds/<build>`. */
export function paperBuildUrl(mcVersion: string, build: number): string {
  checkWanted({ mcVersion, build, sha256: '0'.repeat(64) });
  return `${PAPER_FILL}/versions/${encodeURIComponent(mcVersion)}/builds/${build}`;
}

/** The server jar a build record names. */
export interface PaperDownload {
  build: number;
  channel: string;
  name: string;
  sha256: string;
  size: number;
  url: string;
}

/** Whether `url` is HTTPS on one of {@link PAPER_HOSTS}. */
export function isPaperUrl(url: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  return parsed.protocol === 'https:' && PAPER_HOSTS.includes(parsed.hostname);
}

/**
 * Reads Fill's record of one build: `{ id, channel, downloads: { "server:default": { name,
 * checksums: { sha256 }, size, url } } }`. A record for another build, without a SHA-256, or
 * naming a download outside {@link PAPER_HOSTS} is `server.download-failed`.
 */
export function parsePaperBuild(json: unknown, build: number): PaperDownload {
  const odd = (): ServerError =>
    new ServerError(
      'server.download-failed',
      `PaperMC's download service did not describe Paper build ${build} as expected. Try again later.`,
    );
  if (typeof json !== 'object' || json === null || Array.isArray(json)) throw odd();
  const answer = json as {
    id?: unknown;
    channel?: unknown;
    downloads?: Record<
      string,
      { name?: unknown; checksums?: { sha256?: unknown }; size?: unknown; url?: unknown } | null
    >;
  };
  if (answer.id !== build) throw odd();
  const server = answer.downloads?.['server:default'];
  const sha256 = server?.checksums?.sha256;
  if (
    server === undefined ||
    server === null ||
    typeof server.name !== 'string' ||
    !/^[A-Za-z0-9._-]{1,128}\.jar$/.test(server.name) ||
    typeof sha256 !== 'string' ||
    !SHA256.test(sha256) ||
    typeof server.url !== 'string' ||
    !isPaperUrl(server.url) ||
    typeof server.size !== 'number'
  ) {
    throw odd();
  }
  return {
    build,
    channel: typeof answer.channel === 'string' ? answer.channel : 'unknown',
    name: server.name,
    sha256,
    size: server.size,
    url: server.url,
  };
}

/** The cache folder of one Paper build: `<cacheDir>/paper-server/<sha256>`. */
export function paperBuildDir(cacheDir: string, sha256: string): string {
  if (!SHA256.test(sha256)) {
    throw new ServerError('server.bad-recipe', 'The Paper build has no valid checksum.');
  }
  return joinInstallPath(cacheDir, PAPER_SERVER_CACHE, sha256);
}

/** The cached Paper jar of a build. */
export function paperJarPath(cacheDir: string, sha256: string): string {
  return joinInstallPath(paperBuildDir(cacheDir, sha256), PAPER_SERVER_FILE);
}

/** What {@link cachedPaperServer} needs. */
export interface PaperServerCacheDeps {
  fs: InstallFileSystem;
  /** The download cache folder (absolute), such as `<userData>/downloads`. */
  cacheDir: string;
  /**
   * Fetches a URL from PaperMC (it must send {@link paperUserAgent}: {@link paperDownloader}
   * does); never called for what the cache already holds. Tests inject one.
   */
  download: Downloader;
  sha256?: Sha256;
}

/** A verified Paper jar. */
export interface PaperServerJar {
  mcVersion: string;
  build: number;
  /** Lower-case hex SHA-256, equal to the target's. */
  sha256: string;
  /** Where it is: `<cacheDir>/paper-server/<sha256>/paper.jar`. */
  jarPath: string;
  /** The folder Paper's launcher keeps its downloads in (`-DbundlerRepoDir`). */
  repoDir: string;
  /** `true` when it came from the cache without a download. */
  cached: boolean;
}

/** Whether the bytes start as a zip (a jar) does: `PK\x03\x04`. */
function looksLikeJar(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    bytes[2] === 0x03 &&
    bytes[3] === 0x04
  );
}

function checksumMismatch(build: number): ServerError {
  return new ServerError(
    'server.checksum-mismatch',
    `The Paper server PaperMC offers as build ${build} is not the one MCSuperMods expects, so it was not used. Nothing was changed.`,
  );
}

function downloadFailed(build: number, error: unknown): ServerError {
  return new ServerError(
    'server.download-failed',
    `Paper build ${build} could not be downloaded from papermc.io: ${error instanceof Error ? error.message : String(error)}`,
  );
}

/**
 * The Paper jar of the pinned build, from the cache when its bytes still have the target's
 * SHA-256, otherwise asked of Fill (`fill.papermc.io`) and downloaded from the address it names
 * (`fill-data.papermc.io`). Fill's checksum and the downloaded bytes are both compared with
 * `wanted.sha256` before anything is written: a difference is `server.checksum-mismatch` and the
 * cache keeps nothing. A network failure or a response that is not a jar is
 * `server.download-failed`.
 *
 * Call it only for a Paper server the user asked for, after the EULA tick (ADR 0134 question 1).
 * Must not run twice at once for the same cache folder; the app's main process runs these one at
 * a time.
 */
export async function cachedPaperServer(
  deps: PaperServerCacheDeps,
  wanted: PaperBuildWanted,
): Promise<PaperServerJar> {
  checkWanted(wanted);
  const { fs } = deps;
  const sha256 = deps.sha256 ?? webCryptoSha256;
  const repoDir = paperBuildDir(deps.cacheDir, wanted.sha256);
  const jarPath = joinInstallPath(repoDir, PAPER_SERVER_FILE);
  const result = (cached: boolean): PaperServerJar => ({
    mcVersion: wanted.mcVersion,
    build: wanted.build,
    sha256: wanted.sha256,
    jarPath,
    repoDir,
    cached,
  });
  if (await fs.exists(jarPath)) {
    try {
      if ((await sha256(await fs.readFile(jarPath))) === wanted.sha256) return result(true);
    } catch {
      // Unreadable: downloaded again below.
    }
  }

  let record: unknown;
  try {
    const bytes = await deps.download(paperBuildUrl(wanted.mcVersion, wanted.build));
    if (bytes.byteLength > RECORD_MAX_BYTES) throw new Error('the answer is too large');
    record = JSON.parse(new TextDecoder().decode(bytes));
  } catch (error) {
    throw downloadFailed(wanted.build, error);
  }
  const download = parsePaperBuild(record, wanted.build);
  if (download.sha256 !== wanted.sha256) throw checksumMismatch(wanted.build);

  let bytes: Uint8Array;
  try {
    bytes = await deps.download(download.url);
  } catch (error) {
    throw downloadFailed(wanted.build, error);
  }
  if (!looksLikeJar(bytes) || bytes.byteLength > PAPER_MAX_BYTES) {
    throw new ServerError(
      'server.download-failed',
      `PaperMC's download service did not send the Paper server for build ${wanted.build}. Try again later.`,
    );
  }
  if ((await sha256(bytes)) !== wanted.sha256) throw checksumMismatch(wanted.build);
  await fs.mkdirp(repoDir);
  if (await fs.exists(jarPath)) await fs.remove(jarPath);
  await fs.writeFile(jarPath, bytes);
  return result(false);
}

/** The subset of a `fetch` response the downloader reads. */
interface FetchResponseLike {
  ok: boolean;
  status: number;
  url?: string;
  arrayBuffer(): Promise<ArrayBuffer>;
}

/** The global `fetch` as {@link paperDownloader} calls it. */
export type PaperFetch = (
  url: string,
  init: { redirect: 'follow'; headers: Record<string, string> },
) => Promise<FetchResponseLike>;

/**
 * A downloader for PaperMC over the global `fetch` (or `fetchFn`): HTTPS on {@link PAPER_HOSTS}
 * only (the address asked for and, after redirects, the one answered), the User-Agent of
 * {@link paperUserAgent} and no other header, at most {@link PAPER_MAX_BYTES}.
 */
export function paperDownloader(appVersion: string, fetchFn?: PaperFetch): Downloader {
  const userAgent = paperUserAgent(appVersion);
  return async (url) => {
    if (!isPaperUrl(url)) throw new Error(`Refusing to download ${url}: not PaperMC's service.`);
    const doFetch = fetchFn ?? (globalThis as { fetch?: PaperFetch }).fetch;
    if (doFetch === undefined) throw new Error('fetch is not available.');
    const response = await doFetch(url, {
      redirect: 'follow',
      headers: { 'User-Agent': userAgent },
    });
    if (response.url !== undefined && response.url !== '' && !isPaperUrl(response.url)) {
      throw new Error(`${url} led outside PaperMC's service.`);
    }
    if (!response.ok) throw new Error(`GET ${url} returned HTTP ${response.status}.`);
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.byteLength > PAPER_MAX_BYTES) throw new Error(`${url} is too large.`);
    return bytes;
  };
}

/**
 * The start command of a Paper server folder: `<java> -Xmx<memory>M
 * -DbundlerRepoDir=<repoDir> -jar <jarPath> --nogui` in the folder. Paper's launcher keeps
 * Mojang's server jar and the libraries in `repoDir` (the build's cache folder), so the server
 * folder holds only what the server writes. Spawn it directly, never through a shell, as the
 * Fabric server's; stop it with `stop` on standard input.
 */
export function paperStartCommand(options: {
  java: string;
  serverDir: string;
  /** The cached Paper jar ({@link PaperServerJar.jarPath}). */
  jarPath: string;
  /** Its cache folder ({@link PaperServerJar.repoDir}). */
  repoDir: string;
  memoryMb?: number;
}): ServerStartCommand {
  const memory = options.memoryMb ?? DEFAULT_SERVER_MEMORY_MB;
  if (!Number.isInteger(memory) || memory < 512 || memory > 65536) {
    throw new ServerError('server.bad-recipe', `${memory} MB is not a memory size for a server.`);
  }
  if (
    options.java === '' ||
    options.serverDir === '' ||
    options.jarPath === '' ||
    options.repoDir === ''
  ) {
    throw new ServerError('server.bad-recipe', 'The server has no Java program or no folder.');
  }
  return {
    program: options.java,
    args: [
      `-Xmx${memory}M`,
      `-DbundlerRepoDir=${options.repoDir}`,
      '-jar',
      options.jarPath,
      '--nogui',
    ],
    cwd: options.serverDir,
  };
}
