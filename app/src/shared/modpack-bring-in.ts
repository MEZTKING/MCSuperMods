/**
 * The types of **Bring in a modpack…** (ADR 0151 R3; B1343) between the Modpack Studio and main:
 * the mods of a Modrinth modpack found on Modrinth by their SHA-512 in one batched call, the files
 * from the other hosts the format allows downloaded on the user's press and checked, the new
 * modpack's folder written (`msm.modpack.json` with its `kept` list, the kept files' bytes in
 * `kept/<side>/<path>`), and kept files read back for a build, the modpack's own instance and the
 * Studio's look at one file. The zod half is in `./ipc-contract.ts`.
 *
 * A kept file's bytes are copied by main from the opened `.mrpack` (through the bring-in
 * process) or from the download cache; they never cross to the window on the way in.
 *
 * @packageDocumentation
 */

import type { ModpackMod, ModpackSide } from '@msm/core';
import type { ModrinthLicence } from '@msm/interop';
import type { OnlinePacksFailure } from './bring-in';
import type { ModpackView } from './platform';

/** The most hashes one `modpacks:findMods` sends (`@msm/interop`'s `MODRINTH_HASHES_MAX`). */
export const MODPACK_FIND_MAX = 4096;
/** The most files one `modpacks:downloadFiles` downloads. */
export const MODPACK_DOWNLOAD_MAX = 4096;
/** The most addresses one downloaded file names. */
export const MODPACK_DOWNLOAD_URLS_MAX = 16;
/** The largest file downloaded from another host (ADR 0151 D2's 1 GB). */
export const MODPACK_DOWNLOAD_MAX_BYTES = 1024 * 1024 * 1024;
/** The most kept files one `modpacks:bringIn` writes (`@msm/core`'s `MODPACK_MAX_KEPT_FILES`). */
export const MODPACK_KEPT_MAX = 10_000;
/** The most kept files' bytes one `modpacks:readKept` answers, in all. */
export const MODPACK_READ_KEPT_MAX_BYTES = 512 * 1024 * 1024;
/** The download cache's folder of a modpack's files from other hosts, below main's cache. */
export const MODPACK_FILES_CACHE_FOLDER = 'modpack-files';

/**
 * A file Modrinth knows by its SHA-512: its project, version and title, and the project's
 * licence. The window makes the pinned mod from these and the index's own file (its address,
 * name, hashes, size and `env`).
 */
export interface ModpackFoundMod {
  /** Lower-case hex, as asked. */
  sha512: string;
  projectId: string;
  versionId: string;
  title: string;
  versionNumber: string;
  /** The project's licence as Modrinth gives it, or `null`. */
  licence: ModrinthLicence | null;
}

/** `modpacks:findMods`' answer. A hash Modrinth does not know is absent. */
export type ModpackFindModsAnswer = { ok: true; found: ModpackFoundMod[] } | OnlinePacksFailure;

/** One file to download from a host the format allows (ADR 0151 R3). */
export interface ModpackDownloadFile {
  /** Its file name, for the sentence of a failure. */
  name: string;
  /** Its addresses, tried in order; HTTPS on an allowed host only. */
  urls: string[];
  sha512: string;
  size: number;
}

/** One download's outcome: checked and in the cache, or why not in one sentence. */
export type ModpackDownloadResult =
  | { sha512: string; ok: true }
  | { sha512: string; ok: false; message: string };

/** Where a kept file's bytes come from when the modpack is written. */
export type ModpackKeptSource =
  /** A file of the opened `.mrpack`, by its path inside the pack. */
  | { type: 'pack'; entry: string }
  /** A file `modpacks:downloadFiles` checked into the cache. */
  | { type: 'download'; sha512: string };

/** One file the new modpack keeps as it is. */
export interface ModpackBringInKept {
  /** Where it goes in the game folder (checked as the index's). */
  path: string;
  side: ModpackSide;
  from: ModpackKeptSource;
}

/** `modpacks:bringIn`: the new modpack's folder written from the review. */
export interface ModpackBringInRequest {
  /** The opened `.mrpack`'s handle (`bringIn:open` with `accept: 'modpack'`). */
  handle: string;
  name: string;
  version: string;
  summary?: string;
  targetId: string;
  /**
   * The pack's own Fabric Loader version, kept with the modpack (ADR 0151 F19, B1351); may come
   * over the channel as `undefined`, which main reads as none.
   */
  fabricLoader?: string | undefined;
  /**
   * The modpack's loader (ADR 0159 D6, B1415): `neoforge` for a NeoForge `.mrpack`, whose
   * `fabricLoader` is then not read; Fabric when absent.
   */
  loader?: 'fabric' | 'neoforge' | undefined;
  /** A NeoForge pack's own NeoForge build, kept as `fabricLoader` is (B1400 NQ11). */
  neoforge?: string | undefined;
  mods: ModpackMod[];
  kept: ModpackBringInKept[];
}

/** `modpacks:bringIn`'s answer: the new modpack, remembered, or why not. */
export type ModpackBringInAnswer =
  | { ok: true; view: ModpackView; files: number; bytes: number }
  | { ok: false; cancelled: boolean; reason: string };

/** One kept file asked of `modpacks:readKept`. */
export interface ModpackKeptRef {
  path: string;
  side: ModpackSide;
}

/** A kept file's bytes, checked against its SHA-512. */
export interface ModpackKeptBytes extends ModpackKeptRef {
  data: Uint8Array;
}

/** The Modpack Studio's bring-in calls, beside `PlatformAdapter['modpacks']`'s others. */
export interface ModpackBringInPlatform {
  /** Finds files on Modrinth by SHA-512, with titles and licences, in one batched call. */
  findMods(sha512s: string[]): Promise<ModpackFindModsAnswer>;
  /** Downloads files from the hosts a modpack may name, each checked by its SHA-512. */
  downloadFiles(files: ModpackDownloadFile[]): Promise<ModpackDownloadResult[]>;
  /** Asks for an empty folder and writes the new modpack there; remembers it. */
  bringIn(request: ModpackBringInRequest): Promise<ModpackBringInAnswer>;
  /**
   * The kept files of a remembered modpack, every one or those asked, each checked by its
   * SHA-512 (a file that changed on disk is refused by name).
   */
  readKept(root: string, files?: ModpackKeptRef[]): Promise<ModpackKeptBytes[]>;
}
