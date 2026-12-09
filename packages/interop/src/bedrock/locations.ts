/**
 * Where Bedrock keeps its worlds on Windows (ADR 0146 A7, D4): facts of a computer, not of a
 * version, so they live here beside the Java launcher folders (ADR 0019).
 *
 * Every path below is from public documentation only (Microsoft Learn's page on the game's
 * folder since its move out of the Store app's package, and the Minecraft Wiki's `com.mojang`
 * page); none has been seen on a Windows machine yet, so each carries "(verify at
 * implementation)" until the user's check.
 *
 * @packageDocumentation
 */

import { type InstallFileSystem, joinInstallPath } from '../minecraft-install/fs';
import { BEDROCK_DB_FOLDER, BEDROCK_LEVEL_DAT } from './level';

/** What {@link findBedrockWorldFolders} asks of the machine. */
export interface BedrockEnv {
  /** The machine's platform, as `process.platform` names it. */
  platform: string;
  /** `%APPDATA%`. */
  appData?: string | undefined;
  /** `%LOCALAPPDATA%`. */
  localAppData?: string | undefined;
}

/** Which Bedrock a world folder belongs to. */
export type BedrockInstallKind = 'release' | 'preview' | 'store-app';

/** A Bedrock world folder found on this computer. */
export interface BedrockWorldFolder {
  /** The world folder's absolute path. */
  path: string;
  /** The folder's own name (not the world's name: that is in `level.dat`). */
  folder: string;
  install: BedrockInstallKind;
  /** The user folder it is under (`Shared` among them), or `null` for the Store app's one. */
  user: string | null;
}

/** The game's folder under `%APPDATA%` (verify at implementation). */
export const BEDROCK_APPDATA_FOLDER = 'Minecraft Bedrock';
/** The Preview build's folder under `%APPDATA%` (verify at implementation). */
export const BEDROCK_PREVIEW_APPDATA_FOLDER = 'Minecraft Bedrock Preview';
/** The folder of user folders inside the game's folder (verify at implementation). */
export const BEDROCK_USERS_FOLDER = 'Users';
/** From a user folder, or the Store app's `LocalState`, to the worlds (verify at implementation). */
export const BEDROCK_WORLDS_PATH = ['games', 'com.mojang', 'minecraftWorlds'] as const;
/**
 * The Store app's data folder under `%LOCALAPPDATA%`, where worlds were before the move; whether
 * it is left behind afterwards is not known (verify at implementation).
 */
export const BEDROCK_STORE_APP_PATH = [
  'Packages',
  'Microsoft.MinecraftUWP_8wekyb3d8bbwe',
  'LocalState',
] as const;
/** The file whose presence says a `db/` folder holds a database. */
export const BEDROCK_DB_CURRENT = 'CURRENT';

type Files = Pick<InstallFileSystem, 'exists' | 'readDir'>;

/** The names of a folder's subfolders, sorted; none when the folder cannot be listed. */
async function subfolders(files: Files, path: string): Promise<string[]> {
  try {
    const entries = await files.readDir(path);
    return entries
      .filter((entry) => entry.kind === 'directory')
      .map((entry) => entry.name)
      .sort((a, b) => a.localeCompare(b, 'en'));
  } catch {
    return [];
  }
}

async function worldsIn(
  files: Files,
  worldsPath: string,
  install: BedrockInstallKind,
  user: string | null,
): Promise<BedrockWorldFolder[]> {
  const found: BedrockWorldFolder[] = [];
  for (const folder of await subfolders(files, worldsPath)) {
    const path = joinInstallPath(worldsPath, folder);
    try {
      if (
        (await files.exists(joinInstallPath(path, BEDROCK_LEVEL_DAT))) &&
        (await files.exists(joinInstallPath(path, BEDROCK_DB_FOLDER, BEDROCK_DB_CURRENT)))
      ) {
        found.push({ path, folder, install, user });
      }
    } catch {
      // A folder that cannot be looked into is not offered.
    }
  }
  return found;
}

async function underAppData(
  files: Files,
  appData: string,
  gameFolder: string,
  install: BedrockInstallKind,
): Promise<BedrockWorldFolder[]> {
  const game = joinInstallPath(appData, gameFolder);
  // The documentation writes the folder both as `Users` and as `users`.
  const usersName = (await subfolders(files, game)).find(
    (name) => name.toLowerCase() === BEDROCK_USERS_FOLDER.toLowerCase(),
  );
  if (usersName === undefined) return [];
  const users = joinInstallPath(game, usersName);
  const found: BedrockWorldFolder[] = [];
  for (const user of await subfolders(files, users)) {
    const worlds = joinInstallPath(users, user, ...BEDROCK_WORLDS_PATH);
    found.push(...(await worldsIn(files, worlds, install, user)));
  }
  return found;
}

/**
 * The Bedrock world folders on this computer, in this order: each user folder of the game under
 * `%APPDATA%` (the shared one is one of them), the same for the Preview build, then the Store
 * app's old folder under `%LOCALAPPDATA%`. A folder is a world when it has `level.dat` and
 * `db/CURRENT`. Windows only: elsewhere, and where a folder is missing or cannot be read, there
 * is simply nothing to list. Read-only; never throws.
 */
export async function findBedrockWorldFolders(
  env: BedrockEnv,
  files: Files,
): Promise<BedrockWorldFolder[]> {
  if (env.platform !== 'win32') return [];
  const found: BedrockWorldFolder[] = [];
  try {
    if (env.appData !== undefined && env.appData !== '') {
      found.push(...(await underAppData(files, env.appData, BEDROCK_APPDATA_FOLDER, 'release')));
      found.push(
        ...(await underAppData(files, env.appData, BEDROCK_PREVIEW_APPDATA_FOLDER, 'preview')),
      );
    }
    if (env.localAppData !== undefined && env.localAppData !== '') {
      const worlds = joinInstallPath(
        env.localAppData,
        ...BEDROCK_STORE_APP_PATH,
        ...BEDROCK_WORLDS_PATH,
      );
      found.push(...(await worldsIn(files, worlds, 'store-app', null)));
    }
  } catch {
    // Whatever was found before the failure is still worth offering.
  }
  return found;
}
