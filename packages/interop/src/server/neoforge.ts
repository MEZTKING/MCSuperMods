/**
 * The local NeoForge server for the app (ADR 0159 D6, B1414): where the pinned installer's server
 * install puts its arguments file, the app's marker that it finished, and the start command. The
 * installer's download cache is `neoforge-installer.ts`.
 *
 * A NeoForge server whose mods fail to load logs "Failed to start FML" and never exits (B1400 S6):
 * {@link isNeoForgeStartFailure} names the line, so the host ends the process.
 *
 * No Node imports.
 */

import { SAFE_VERSION } from '../fabric/types';
import { type InstallFileSystem, joinInstallPath } from '../minecraft-install/fs';
import { ServerError } from './errors';
import { DEFAULT_SERVER_MEMORY_MB, type ServerStartCommand } from './fabric-launcher';

function checkVersion(version: string): void {
  if (!SAFE_VERSION.test(version)) {
    throw new ServerError('server.bad-recipe', 'The NeoForge version is not valid.');
  }
}

/**
 * The arguments file the installer writes for a build, relative to the server folder as `/`
 * parts: `libraries/net/neoforged/neoforge/<version>/unix_args.txt` (`win_args.txt` on Windows).
 */
export function neoforgeArgsFile(version: string, windows: boolean): string[] {
  checkVersion(version);
  return [
    'libraries',
    'net',
    'neoforged',
    'neoforge',
    version,
    windows ? 'win_args.txt' : 'unix_args.txt',
  ];
}

/** The file the app writes in a server folder once the installer has finished there. */
export function neoforgeInstalledMarker(version: string): string {
  checkVersion(version);
  return `.msm-neoforge-installed-${version}`;
}

/** Whether the build is installed in the folder: the app's marker and the arguments file. */
export async function neoforgeServerInstalled(
  fs: InstallFileSystem,
  serverDir: string,
  version: string,
  windows: boolean,
): Promise<boolean> {
  return (
    (await fs.exists(joinInstallPath(serverDir, neoforgeInstalledMarker(version)))) &&
    (await fs.exists(joinInstallPath(serverDir, ...neoforgeArgsFile(version, windows))))
  );
}

/**
 * The start command of a NeoForge server folder: `<java> -Xmx<memory>M @<arguments file> nogui`
 * in the folder, one process. Spawn it without a shell; stop it with `stop` on standard input.
 */
export function neoforgeStartCommand(options: {
  java: string;
  serverDir: string;
  version: string;
  windows: boolean;
  memoryMb?: number;
}): ServerStartCommand {
  const memory = options.memoryMb ?? DEFAULT_SERVER_MEMORY_MB;
  if (!Number.isInteger(memory) || memory < 512 || memory > 65536) {
    throw new ServerError('server.bad-recipe', `${memory} MB is not a memory size for a server.`);
  }
  if (options.java === '' || options.serverDir === '') {
    throw new ServerError('server.bad-recipe', 'The server has no Java program or no folder.');
  }
  return {
    program: options.java,
    args: [
      `-Xmx${memory}M`,
      `@${neoforgeArgsFile(options.version, options.windows).join('/')}`,
      'nogui',
    ],
    cwd: options.serverDir,
  };
}

/** NeoForge's line when its mods fail to load; the server then never exits (B1400 S6). */
const START_FAILURE = /(?:^|\]: |Exception: )Failed to start FML\b/;

/** Whether a server log line is NeoForge's "Failed to start FML". */
export function isNeoForgeStartFailure(line: string): boolean {
  return START_FAILURE.test(line);
}
