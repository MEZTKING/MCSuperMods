/**
 * NeoForge's pinned installer for the app (ADR 0159 D6, B1414): the download cache that keeps it,
 * checked by SHA-256 before it is kept or run.
 *
 * The installer is the target's (`NeoForgeFacts.installer`, checked by `neoforgeInstallerFile`),
 * downloaded once into `<cacheDir>/neoforge-installer/<sha256>/<file name>`; a cached copy is
 * checked again before every use. It installs a server with `--install-server <folder>` (the
 * folder then holds `libraries/` and the arguments file the server is started from, about the
 * spike B1400's 7 to 12 s; `neoforge.ts`) and, for the official launcher, a client with its client
 * argument (`instances/neoforge-official.ts`). The app runs it with Java; nothing here starts a
 * program. Apart from `neoforge.ts` so the app's start path, which plans server starts, does not
 * carry it.
 *
 * No Node imports: the downloader and the hasher are injected.
 */

import { type Sha256, webCryptoSha256 } from '../fabric/changes';
import type { Downloader } from '../fabric/types';
import type { NeoForgeInstallerFile } from '../instances/neoforge-official';
import { type InstallFileSystem, joinInstallPath } from '../minecraft-install/fs';
import { ServerError } from './errors';

/** The installers' folder inside the download cache. */
export const NEOFORGE_INSTALLER_CACHE = 'neoforge-installer';

/** The largest installer accepted, in bytes (the pinned ones are under 4 MB). */
export const NEOFORGE_INSTALLER_MAX_BYTES = 64 * 1024 * 1024;

/** What {@link cachedNeoForgeInstaller} needs. */
export interface NeoForgeInstallerCacheDeps {
  fs: InstallFileSystem;
  /** The download cache folder (absolute). */
  cacheDir: string;
  download: Downloader;
  /** Default: Web Crypto. */
  sha256?: Sha256;
}

/** The installer's path in the download cache. */
export function neoforgeInstallerPath(cacheDir: string, installer: NeoForgeInstallerFile): string {
  return joinInstallPath(cacheDir, NEOFORGE_INSTALLER_CACHE, installer.sha256, installer.fileName);
}

function mismatch(): ServerError {
  return new ServerError(
    'server.checksum-mismatch',
    'The NeoForge installer that came is not the one MCSuperMods expects, so it was not run. Try again later.',
  );
}

/**
 * The pinned installer from the download cache, downloaded once: its bytes' SHA-256 must equal
 * the facts' before it is kept, and a cached copy's again before it is used.
 *
 * @returns The installer's path in the cache.
 * @throws {ServerError} `server.download-failed` when it cannot be downloaded,
 *   `server.checksum-mismatch` when the bytes are not the pinned installer.
 */
export async function cachedNeoForgeInstaller(
  deps: NeoForgeInstallerCacheDeps,
  installer: NeoForgeInstallerFile,
): Promise<string> {
  const { fs } = deps;
  const sha256 = deps.sha256 ?? webCryptoSha256;
  const path = neoforgeInstallerPath(deps.cacheDir, installer);
  if (await fs.exists(path)) {
    try {
      if ((await sha256(await fs.readFile(path))) === installer.sha256) return path;
    } catch {
      // Unreadable: downloaded again below.
    }
  }
  let bytes: Uint8Array;
  try {
    bytes = await deps.download(installer.url);
  } catch (error) {
    throw new ServerError(
      'server.download-failed',
      `The NeoForge installer could not be downloaded (${error instanceof Error ? error.message : String(error)}). Check the connection, then try again.`,
    );
  }
  if (bytes.byteLength > NEOFORGE_INSTALLER_MAX_BYTES || (await sha256(bytes)) !== installer.sha256)
    throw mismatch();
  await fs.mkdirp(joinInstallPath(deps.cacheDir, NEOFORGE_INSTALLER_CACHE, installer.sha256));
  if (await fs.exists(path)) await fs.remove(path);
  await fs.writeFile(path, bytes);
  return path;
}

/** The installer's arguments after Java for a server folder: `-jar <installer> --install-server <folder>`. */
export function neoforgeInstallServerArgs(installerPath: string, serverDir: string): string[] {
  return ['-jar', installerPath, '--install-server', serverDir];
}
