/**
 * Where Bedrock keeps its worlds on Windows (ADR 0146 A7, D4), and since ADR 0160 D5 its
 * development pack folders: facts of a computer, not of a version, so they live here beside the
 * Java launcher folders (ADR 0019).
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

/**
 * Where creator content lives since the game moved out of the Store app (ADR 0160 D5 as found,
 * B1426 BPQ6), each "(verify at implementation)" from Microsoft's "GDK Migration on Windows"
 * (updated 2025-11-11) and "Getting Started with Minecraft Add-Ons" (2026-01-28): the user folder
 * `Shared` (Microsoft writes `shared`; matched without case, as {@link BEDROCK_USERS_FOLDER} is)
 * under the game's folder of users.
 */
export const BEDROCK_SHARED_USER = 'Shared';
/** From a user folder, or the Store app's `LocalState`, to `com.mojang` (verify at implementation). */
export const BEDROCK_COM_MOJANG_PATH = ['games', 'com.mojang'] as const;
/** The development behaviour pack folder inside `com.mojang` (verify at implementation). */
export const BEDROCK_DEV_BEHAVIOUR_PACKS = 'development_behavior_packs';
/** The development resource pack folder inside `com.mojang` (verify at implementation). */
export const BEDROCK_DEV_RESOURCE_PACKS = 'development_resource_packs';
/**
 * The content log's folder inside the game's folder under `%APPDATA%`, written when logging is
 * on in the game's Creator settings (verify at implementation).
 */
export const BEDROCK_LOGS_FOLDER = 'logs';

/** One Bedrock's development pack folders, found on this computer or chosen by the user. */
export interface BedrockDevFolders {
  /** Which game they belong to; `null` for a folder the user chose. */
  install: BedrockInstallKind | null;
  /** The `com.mojang` folder (or the folder the user chose) that holds the two folders below. */
  comMojang: string;
  /** Where development behaviour packs go. */
  behaviour: string;
  /** Where development resource packs go. */
  resources: string;
  /** The content log's folder, or `null` for the Store app's game and a chosen folder. */
  logs: string | null;
  /**
   * Whether MSM may write here. The Store app's folder alone means a game from before that move,
   * too old to load packs made for the paired Bedrock version (ADR 0160 D5 as found), so it is
   * found and never written.
   */
  writable: boolean;
}

/** The two development folders under a `com.mojang` folder (one found, or one the user chose). */
export function bedrockDevFoldersIn(
  comMojang: string,
  install: BedrockInstallKind | null = null,
  logs: string | null = null,
): BedrockDevFolders {
  return {
    install,
    comMojang,
    behaviour: joinInstallPath(comMojang, BEDROCK_DEV_BEHAVIOUR_PACKS),
    resources: joinInstallPath(comMojang, BEDROCK_DEV_RESOURCE_PACKS),
    logs,
    writable: install !== 'store-app',
  };
}

/** A subfolder's name as it is written on disk, matched without case; `undefined` when absent. */
async function subfolderNamed(
  files: Files,
  path: string,
  name: string,
): Promise<string | undefined> {
  return (await subfolders(files, path)).find(
    (found) => found.toLowerCase() === name.toLowerCase(),
  );
}

async function devFoldersUnderAppData(
  files: Files,
  appData: string,
  gameFolder: string,
  install: BedrockInstallKind,
): Promise<BedrockDevFolders | null> {
  const game = joinInstallPath(appData, gameFolder);
  const usersName = await subfolderNamed(files, game, BEDROCK_USERS_FOLDER);
  if (usersName === undefined) return null;
  const users = joinInstallPath(game, usersName);
  const sharedName = await subfolderNamed(files, users, BEDROCK_SHARED_USER);
  if (sharedName === undefined) return null;
  const comMojang = joinInstallPath(users, sharedName, ...BEDROCK_COM_MOJANG_PATH);
  try {
    if (!(await files.exists(comMojang))) return null;
  } catch {
    return null;
  }
  return bedrockDevFoldersIn(comMojang, install, joinInstallPath(game, BEDROCK_LOGS_FOLDER));
}

/**
 * The development pack folders of each Bedrock on this computer, in this order: the game, the
 * Preview build, then the Store app's old folder (found so the app can say to update Bedrock,
 * never written: {@link BedrockDevFolders.writable} is `false`). A game counts when its
 * `com.mojang` folder exists; the two development folders themselves may still be missing and
 * are made on the first write. Windows only; read-only; never throws.
 */
export async function findBedrockDevFolders(
  env: BedrockEnv,
  files: Files,
): Promise<BedrockDevFolders[]> {
  if (env.platform !== 'win32') return [];
  const found: BedrockDevFolders[] = [];
  try {
    if (env.appData !== undefined && env.appData !== '') {
      for (const [folder, install] of [
        [BEDROCK_APPDATA_FOLDER, 'release'],
        [BEDROCK_PREVIEW_APPDATA_FOLDER, 'preview'],
      ] as const) {
        const one = await devFoldersUnderAppData(files, env.appData, folder, install);
        if (one !== null) found.push(one);
      }
    }
    if (env.localAppData !== undefined && env.localAppData !== '') {
      const comMojang = joinInstallPath(
        env.localAppData,
        ...BEDROCK_STORE_APP_PATH,
        ...BEDROCK_COM_MOJANG_PATH,
      );
      if (await files.exists(comMojang)) found.push(bedrockDevFoldersIn(comMojang, 'store-app'));
    }
  } catch {
    // Whatever was found before the failure is still worth offering.
  }
  return found;
}

/** Which development folders MSM writes to, from {@link findBedrockDevFolders}' list. */
export type BedrockDevFoldersChoice =
  /** The first writable Bedrock: the game before the Preview build. */
  | { kind: 'found'; folders: BedrockDevFolders }
  /** Only the Store app's old game: too old for the add-on, so nothing is written. */
  | { kind: 'update-bedrock'; folders: BedrockDevFolders; message: string }
  /** No Bedrock found: the user may choose a folder in Settings. */
  | { kind: 'none'; message: string };

/** The sentence when only the Store app's old Bedrock is on this computer. */
export const BEDROCK_UPDATE_SENTENCE =
  'This computer has an older Bedrock that cannot load these add-ons. Update Minecraft Bedrock, then try again.';
/** The sentence when no Bedrock is found. */
export const BEDROCK_NOT_FOUND_SENTENCE =
  'MSM could not find Minecraft Bedrock on this computer. Choose its development folder in Settings > Bedrock.';

/** Picks the folders to write to: release first, then Preview; the Store app's never. */
export function pickBedrockDevFolders(
  found: readonly BedrockDevFolders[],
): BedrockDevFoldersChoice {
  const writable = found.find((folders) => folders.writable);
  if (writable !== undefined) return { kind: 'found', folders: writable };
  const storeApp = found.find((folders) => folders.install === 'store-app');
  if (storeApp !== undefined) {
    return { kind: 'update-bedrock', folders: storeApp, message: BEDROCK_UPDATE_SENTENCE };
  }
  return { kind: 'none', message: BEDROCK_NOT_FOUND_SENTENCE };
}
