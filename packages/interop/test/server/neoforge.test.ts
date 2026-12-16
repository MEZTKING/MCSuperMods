/**
 * A local NeoForge server's pure parts (ADR 0159 D6, B1414): the installer kept in the download
 * cache under its SHA-256 and refused when another file comes, the server install's arguments,
 * the arguments file the server starts from, and NeoForge's failed start read from its log.
 */

import { describe, expect, it } from 'vitest';
import {
  cachedNeoForgeInstaller,
  isNeoForgeStartFailure,
  neoforgeArgsFile,
  neoforgeInstalledMarker,
  neoforgeInstallerPath,
  neoforgeInstallServerArgs,
  neoforgeServerInstalled,
  neoforgeStartCommand,
  ServerError,
  serverLogState,
} from '../../src/index';
import { CACHE, ServerMemoryFs, sha256 } from './helpers';

const BUILD = '99.0.1-beta';
const INSTALLER_BYTES = new TextEncoder().encode('made-up neoforge installer');

async function installerFile() {
  const digest = await sha256(INSTALLER_BYTES);
  return {
    url: `https://msm-made-up.invalid/neoforge-${BUILD}-installer.jar`,
    sha256: digest,
    bytes: INSTALLER_BYTES.length,
    fileName: `neoforge-${BUILD}-installer.jar`,
  };
}

describe('the NeoForge installer in the cache', () => {
  it('downloads once, keeps it under its SHA-256 and reads it from there next time', async () => {
    const fs = new ServerMemoryFs();
    const urls: string[] = [];
    const download = async (url: string) => {
      urls.push(url);
      return INSTALLER_BYTES;
    };
    const installer = await installerFile();
    const path = await cachedNeoForgeInstaller({ fs, cacheDir: CACHE, download }, installer);
    expect(path).toBe(neoforgeInstallerPath(CACHE, installer));
    expect(path).toContain(installer.sha256);
    expect(await cachedNeoForgeInstaller({ fs, cacheDir: CACHE, download }, installer)).toBe(path);
    expect(urls).toHaveLength(1);
  });

  it('refuses a file with another SHA-256 and keeps nothing', async () => {
    const fs = new ServerMemoryFs();
    const installer = { ...(await installerFile()), sha256: 'cd'.repeat(32) };
    const error = await cachedNeoForgeInstaller(
      { fs, cacheDir: CACHE, download: async () => INSTALLER_BYTES },
      installer,
    ).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ServerError);
    expect((error as ServerError).code).toBe('server.checksum-mismatch');
    expect((error as Error).message).toBe(
      'The NeoForge installer that came is not the one MCSuperMods expects, so it was not run. Try again later.',
    );
    expect(await fs.exists(neoforgeInstallerPath(CACHE, installer))).toBe(false);
  });
});

describe("a NeoForge server's start", () => {
  it('installs with --install-server and starts from the arguments file of the build', () => {
    expect(neoforgeInstallServerArgs('/c/i.jar', '/s/one')).toEqual([
      '-jar',
      '/c/i.jar',
      '--install-server',
      '/s/one',
    ]);
    expect(neoforgeArgsFile(BUILD, false).join('/')).toBe(
      `libraries/net/neoforged/neoforge/${BUILD}/unix_args.txt`,
    );
    expect(neoforgeArgsFile(BUILD, true).at(-1)).toBe('win_args.txt');
    expect(
      neoforgeStartCommand({
        java: '/j/java',
        serverDir: '/s/one',
        version: BUILD,
        windows: false,
      }),
    ).toEqual({
      program: '/j/java',
      args: ['-Xmx2048M', `@libraries/net/neoforged/neoforge/${BUILD}/unix_args.txt`, 'nogui'],
      cwd: '/s/one',
    });
    expect(() => neoforgeArgsFile('../evil', false)).toThrow(ServerError);
  });

  it('is installed only with the marker and the arguments file', async () => {
    const fs = new ServerMemoryFs();
    const dir = '/home/alex/.msm/servers/gems-99.0-neoforge';
    expect(await neoforgeServerInstalled(fs, dir, BUILD, false)).toBe(false);
    fs.seed(`${dir}/${neoforgeArgsFile(BUILD, false).join('/')}`, '-x\n');
    expect(await neoforgeServerInstalled(fs, dir, BUILD, false)).toBe(false);
    fs.seed(`${dir}/${neoforgeInstalledMarker(BUILD)}`, `${BUILD}\n`);
    expect(await neoforgeServerInstalled(fs, dir, BUILD, false)).toBe(true);
    expect(await neoforgeServerInstalled(fs, dir, BUILD, true)).toBe(false);
  });

  it('reads "Failed to start FML" as a crash, and not a mod merely naming it', () => {
    for (const line of [
      '[12:00:01] [main/ERROR]: Failed to start FML',
      'Failed to start FML',
      'java.lang.RuntimeException: Failed to start FML',
    ]) {
      expect(isNeoForgeStartFailure(line), line).toBe(true);
      expect(serverLogState(line), line).toBe('crashed');
    }
    for (const line of [
      '[12:00:01] [main/INFO]: Mod says: we never Failed to start FML here',
      '[12:00:01] [main/INFO]: Loading mods',
    ]) {
      expect(isNeoForgeStartFailure(line), line).toBe(false);
    }
  });
});
