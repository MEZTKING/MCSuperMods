/**
 * NeoForge for the official Minecraft launcher (ADR 0159 D6, B1406): the official launcher has
 * no instances, so NeoForge comes through the target's pinned installer run with its client
 * install argument into a game folder that holds the launcher's profile file. The installer adds
 * a profile to that file; the game is then started from the launcher with that profile.
 *
 * As found (B1400 NQ10): `java -jar <installer> --install-client <folder>` needs the folder's
 * `launcher_profiles.json`, installed in 6 s and added the profile named `NeoForge` with
 * `lastVersionId` `neoforge-<build>` and type `custom`. The argument and the file name are the
 * target's facts (`NeoForgeFacts.launchers.official`); the profile's name, type and version id
 * pattern are the installer's own, read by the spike.
 *
 * Pure: builds the command line and reads the profile file's text. The installer is downloaded,
 * checked by SHA-256 and run by the host (B1414); nothing here starts a program or downloads.
 */

import { SAFE_VERSION } from '../fabric/types';
import { isAbsoluteInstallPath } from '../launchers/paths';
import { type InstallFileSystem, joinInstallPath } from '../minecraft-install/fs';
import { InstanceError, noNeoForgeSentence, type RecipeTargetFacts } from './recipe';

/** The profile name the NeoForge installer writes into the launcher's profile file (B1400 NQ10). */
export const NEOFORGE_OFFICIAL_PROFILE_NAME = 'NeoForge';

/** The profile type the installer writes (B1400 NQ10). */
export const NEOFORGE_OFFICIAL_PROFILE_TYPE = 'custom';

/** The profile the installer adds for a build. */
export interface NeoForgeOfficialProfile {
  name: string;
  type: string;
  /** The game version the profile starts: `neoforge-<build>`. */
  lastVersionId: string;
}

/** The pinned installer as the host downloads it. */
export interface NeoForgeInstallerFile {
  url: string;
  /** 64 lower-case hex characters, compared before the jar is first run. */
  sha256: string;
  bytes: number;
  /** The file name to keep it under: the URL's last segment. */
  fileName: string;
}

/** The official launcher's NeoForge install, ready for the host to run. */
export interface NeoForgeClientInstall {
  /** The NeoForge build. */
  version: string;
  installer: NeoForgeInstallerFile;
  /** The arguments after the Java program: `-jar <installer> <install client argument> <game folder>`. */
  args: string[];
  /** The game folder. */
  gameDir: string;
  /** The launcher's profile file the folder must hold before the installer runs. */
  profileFile: string;
  /** The profile the installer adds. */
  profile: NeoForgeOfficialProfile;
}

const SHA256 = /^[0-9a-f]{64}$/;
const INSTALLER_NAME = /^[A-Za-z0-9][A-Za-z0-9._+-]{0,200}\.jar$/;
const ARGUMENT = /^--[a-z][a-z-]{0,62}$/;
const PROFILE_FILE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,126}\.json$/;

function bad(message: string): InstanceError {
  return new InstanceError('recipe.bad-input', message);
}

/** The version id the installer's profile starts: `neoforge-<build>`. */
export function neoforgeOfficialVersionId(version: string): string {
  if (!SAFE_VERSION.test(version)) throw bad('The NeoForge version is not valid.');
  return `neoforge-${version}`;
}

/** The pinned installer's file, checked: HTTPS, a jar name, a SHA-256 and a size. */
export function neoforgeInstallerFile(target: RecipeTargetFacts): NeoForgeInstallerFile {
  const facts = target.neoforge;
  if (facts === undefined) {
    throw new InstanceError('recipe.no-neoforge', noNeoForgeSentence(target.mcVersion));
  }
  const { url, sha256, bytes } = facts.installer;
  let fileName = '';
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' || parsed.username !== '' || parsed.password !== '') {
      throw bad('The NeoForge installer is not on a secure address.');
    }
    fileName = decodeURIComponent(parsed.pathname.split('/').pop() ?? '');
  } catch (error) {
    if (error instanceof InstanceError) throw error;
    throw bad('The NeoForge installer has no usable address.');
  }
  if (!INSTALLER_NAME.test(fileName)) throw bad('The NeoForge installer is not a jar.');
  if (!SHA256.test(sha256)) throw bad('The NeoForge installer has no usable SHA-256.');
  if (!Number.isSafeInteger(bytes) || bytes <= 0) {
    throw bad('The NeoForge installer has no usable size.');
  }
  return { url, sha256, bytes, fileName };
}

/**
 * The official launcher's NeoForge install for `target`: the installer's file, the command
 * line that installs the client into `gameDir` (with the installer kept at `installerPath`), the
 * profile file it needs and the profile it adds.
 *
 * @throws {InstanceError} `recipe.no-neoforge` for a target without NeoForge, `recipe.bad-input`
 *   for a path that is not absolute or facts that cannot be used.
 */
export function neoforgeClientInstall(
  target: RecipeTargetFacts,
  gameDir: string,
  installerPath: string,
): NeoForgeClientInstall {
  const installer = neoforgeInstallerFile(target);
  const facts = target.neoforge;
  if (facts === undefined) throw new Error('unreachable');
  if (!isAbsoluteInstallPath(gameDir)) throw bad('The game folder is not a full path.');
  if (!isAbsoluteInstallPath(installerPath)) throw bad('The installer is not at a full path.');
  const { installClientArgument, profileFile } = facts.launchers.official;
  if (!ARGUMENT.test(installClientArgument)) {
    throw bad("The NeoForge installer's client argument is not valid.");
  }
  if (!PROFILE_FILE.test(profileFile)) throw bad("The launcher's profile file is not valid.");
  return {
    version: facts.version,
    installer,
    args: ['-jar', installerPath, installClientArgument, gameDir],
    gameDir,
    profileFile: joinInstallPath(gameDir, profileFile),
    profile: {
      name: NEOFORGE_OFFICIAL_PROFILE_NAME,
      type: NEOFORGE_OFFICIAL_PROFILE_TYPE,
      lastVersionId: neoforgeOfficialVersionId(facts.version),
    },
  };
}

/** Whether a game folder is ready for the installer. */
export type NeoForgeClientReadiness =
  | { ok: true }
  | { ok: false; reason: 'no-folder' | 'no-profile-file'; sentence: string };

/**
 * Whether `install.gameDir` can take the installer: the folder exists and holds the launcher's
 * profile file (the installer adds its profile there and stops without it). Read-only.
 */
export async function neoforgeClientReadiness(
  fs: InstallFileSystem,
  install: NeoForgeClientInstall,
): Promise<NeoForgeClientReadiness> {
  if (!(await fs.exists(install.gameDir))) {
    return {
      ok: false,
      reason: 'no-folder',
      sentence: 'The game folder was not found. Start the official launcher once, then try again.',
    };
  }
  if (!(await fs.exists(install.profileFile))) {
    return {
      ok: false,
      reason: 'no-profile-file',
      sentence:
        'The game folder has no launcher profiles yet, which the NeoForge installer needs. Start the official launcher once, then try again.',
    };
  }
  return { ok: true };
}

/**
 * The key of the installer's profile in the launcher's profile file text (`profiles.<key>`), the
 * one whose `lastVersionId` is the build's version id, or `null` when there is none (the install
 * did not run, or the text is not the launcher's JSON).
 */
export function findNeoForgeOfficialProfile(
  profilesText: string,
  install: Pick<NeoForgeClientInstall, 'profile'>,
): string | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(profilesText);
  } catch {
    return null;
  }
  if (typeof parsed !== 'object' || parsed === null) return null;
  const profiles = (parsed as { profiles?: unknown }).profiles;
  if (typeof profiles !== 'object' || profiles === null || Array.isArray(profiles)) return null;
  for (const [key, value] of Object.entries(profiles as Record<string, unknown>).sort(([a], [b]) =>
    a < b ? -1 : a > b ? 1 : 0,
  )) {
    if (typeof value !== 'object' || value === null) continue;
    if ((value as { lastVersionId?: unknown }).lastVersionId === install.profile.lastVersionId) {
      return key;
    }
  }
  return null;
}
