/**
 * **Bring in a modpack…**'s review, pure (ADR 0151 R3; B1343; a NeoForge pack since ADR 0159 D7,
 * B1416): a Modrinth modpack's index (read
 * by `@msm/interop`'s `readMrpackIndex` in the bring-in process) planned for MSM's targets by
 * `planModpackFromMrpack`, the mods Modrinth knows by SHA-512 made into the modpack's pinned
 * extra mods (ADR 0046 D6) with their licences in words, the files from the format's other
 * hosts to download on the user's press and keep, the files left out with a sentence each, and
 * the overrides kept as they are; then the request main writes the new modpack from.
 *
 * Which file wins: the overrides are laid over the downloads, as a launcher installs a pack, so
 * a download or pinned mod at an override's place is left out for the override.
 *
 * @packageDocumentation
 */

import type { ModpackMod, ModpackModEnv, ModpackSide } from '@msm/core';
import type {
  MrpackEnv,
  MrpackFoundKind,
  MrpackFoundPack,
  MrpackIndex,
  MrpackIndexFile,
  MrpackOverrideFile,
  MrpackPlanReady,
} from '@msm/interop';
import type {
  ModpackBringInKept,
  ModpackBringInRequest,
  ModpackDownloadFile,
  ModpackFoundMod,
} from '../../../shared/modpack-bring-in';
import { type LicenceWords, licenceWords } from '../bring-in/licences';

/** The heading of the review (ADR 0151 R3's words). */
export const MODPACK_REVIEW_TITLE = 'What this modpack is made of';

/** A jar name a pinned mod may have (`@msm/core`'s modpack check). */
const MOD_FILE_NAME = /^[A-Za-z0-9][A-Za-z0-9._+-]*\.jar$/;
/** A Modrinth project or version id a pinned mod may have. */
const MODRINTH_ID = /^[A-Za-z0-9]{8}$/;
/** The longest name, version or summary a modpack file takes. */
const TEXT_MAX = 256;

/** A mod found on Modrinth, as the review shows it and the modpack pins it. */
export interface ModpackReviewMod {
  mod: ModpackMod;
  versionNumber: string;
  /** The project's licence in words, or `null` when Modrinth gave none. */
  licence: LicenceWords | null;
  /** Where it is needed, in words, when not everywhere. */
  sideWords: string | null;
}

/** A file to download from another site the format allows, then keep. */
export interface ModpackReviewDownload {
  /** Its file name. */
  name: string;
  /** Where it goes in the game folder. */
  path: string;
  side: ModpackSide;
  /** The sites it comes from, each once. */
  hosts: string[];
  file: ModpackDownloadFile;
}

/** A file left out, with one sentence. */
export interface ModpackReviewLeftOut {
  name: string;
  sentence: string;
}

/** The review of an opened modpack that can come in. */
export interface ModpackReview {
  name: string;
  version: string;
  summary: string | null;
  targetId: string;
  /** "Made for Minecraft <version> with Fabric Loader <version>." (or NeoForge's build). */
  madeFor: string;
  /** The loader the modpack runs on: NeoForge for a NeoForge pack (ADR 0159 D7), else Fabric. */
  loader: 'fabric' | 'neoforge';
  /**
   * A NeoForge pack's own NeoForge build, kept with the modpack as `fabricLoader` is (B1400 NQ11:
   * often older than the version's pinned build); `null` for a Fabric pack.
   */
  neoforge: string | null;
  /**
   * The pack's own Fabric Loader version, kept with the modpack for its export (ADR 0151 F19,
   * B1351); `null` when it names none. Main keeps it only when it can compare it as a version.
   */
  fabricLoader: string | null;
  mods: ModpackReviewMod[];
  downloads: ModpackReviewDownload[];
  leftOut: ModpackReviewLeftOut[];
  /** The overrides kept as they are. */
  kept: MrpackOverrideFile[];
  /** Kept files by side. */
  keptBySide: Record<ModpackSide, number>;
  /** The resource and data packs among the overrides (Bring this in, once the modpack is in). */
  packs: MrpackFoundPack[];
}

/** A file's base name. */
function nameOf(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1);
}

/**
 * The side of a file kept from a download: the server's only when the pack marks it unsupported
 * on the client (it is then kept but never installed in MSM's client instance), the client's
 * when unsupported on the server, else both.
 */
export function sideOfEnv(env: MrpackEnv): ModpackSide {
  if (env.client === 'unsupported') return 'server';
  if (env.server === 'unsupported') return 'client';
  return 'both';
}

/** What a side means, in words. */
export function sideWords(side: ModpackSide): string {
  if (side === 'client') return 'for players’ games';
  if (side === 'server') return 'for the server';
  return 'for both';
}

/** A pinned mod's `env` when the pack says it differs from both `required`, else `undefined`. */
function envOf(env: MrpackEnv): ModpackModEnv | undefined {
  return env.client === 'required' && env.server === 'required'
    ? undefined
    : { client: env.client, server: env.server };
}

/** What a pack found among the overrides is, in words. */
export function packKindWords(kind: MrpackFoundKind): string {
  switch (kind) {
    case 'resourcepack':
      return 'Resource pack';
    case 'datapack':
      return 'Data pack';
    case 'datapack-and-resourcepack':
      return 'Data and resource pack';
    case 'shaderpack':
      return 'Shader pack';
    default:
      return 'Mod';
  }
}

/** Whether **Bring this in** can make a member project of a pack found (a resource or data pack). */
export function canBringPackIn(pack: Pick<MrpackFoundPack, 'kind'>): boolean {
  return (
    pack.kind === 'resourcepack' ||
    pack.kind === 'datapack' ||
    pack.kind === 'datapack-and-resourcepack'
  );
}

function clip(text: string): string {
  return text.trim().slice(0, TEXT_MAX);
}

function downloadOf(file: MrpackIndexFile, urls: readonly string[]): ModpackReviewDownload {
  const hosts = [...new Set(urls.map((url) => new URL(url).hostname))];
  return {
    name: nameOf(file.path),
    path: file.path,
    side: sideOfEnv(file.env),
    hosts,
    file: { name: nameOf(file.path), urls: [...urls], sha512: file.sha512, size: file.fileSize },
  };
}

/** What the pack is made for, in words: its Minecraft, and its Fabric Loader or NeoForge build. */
function madeForWords(plan: MrpackPlanReady): string {
  if (plan.loader === 'neoforge') {
    return plan.neoforge === null || plan.neoforge === undefined
      ? `Made for Minecraft ${plan.minecraft} with NeoForge.`
      : `Made for Minecraft ${plan.minecraft} with NeoForge ${plan.neoforge}.`;
  }
  return plan.fabricLoader === null
    ? `Made for Minecraft ${plan.minecraft}; it names no loader, so it comes in with Fabric.`
    : `Made for Minecraft ${plan.minecraft} with Fabric Loader ${plan.fabricLoader}.`;
}

/**
 * The review of a modpack that can come in: its Modrinth mods pinned once `found` (the batched
 * call's answer; `null` before it answered, or when it failed: those files are then downloads
 * from Modrinth's host to keep), the other hosts' files to download, what is left out and why,
 * and the overrides kept.
 */
export function reviewModpack(
  index: MrpackIndex,
  plan: MrpackPlanReady,
  found: readonly ModpackFoundMod[] | null,
): ModpackReview {
  const byHash = new Map((found ?? []).map((entry) => [entry.sha512, entry]));
  const leftOut: ModpackReviewLeftOut[] = [];
  const kept: MrpackOverrideFile[] = [];
  for (const file of index.overrides) {
    if (file.tooLarge) {
      leftOut.push({
        name: nameOf(file.path),
        sentence: `${nameOf(file.path)} is larger than MSM reads, so it is left out.`,
      });
    } else {
      kept.push(file);
    }
  }
  // The overrides are laid over the downloads: a download at an override's place is left out.
  const overridden = new Set(kept.map((file) => file.path.toLowerCase()));
  const covered = (file: MrpackIndexFile): boolean => {
    if (!overridden.has(file.path.toLowerCase())) return false;
    leftOut.push({
      name: nameOf(file.path),
      sentence: `${nameOf(file.path)} is also among the modpack’s own files, which are kept in its place.`,
    });
    return true;
  };

  const mods: ModpackReviewMod[] = [];
  const downloads: ModpackReviewDownload[] = [];
  const projects = new Set<string>();
  const names = new Set<string>();
  for (const { file, urls } of plan.modrinthMods) {
    if (covered(file)) continue;
    const known = byHash.get(file.sha512);
    const fileName = nameOf(file.path);
    const url = urls[0];
    if (
      known !== undefined &&
      url !== undefined &&
      MODRINTH_ID.test(known.projectId) &&
      MODRINTH_ID.test(known.versionId) &&
      MOD_FILE_NAME.test(fileName) &&
      file.fileSize > 0 &&
      !projects.has(known.projectId) &&
      !names.has(fileName.toLowerCase())
    ) {
      projects.add(known.projectId);
      names.add(fileName.toLowerCase());
      const env = envOf(file.env);
      const side = sideOfEnv(file.env);
      mods.push({
        mod: {
          projectId: known.projectId,
          versionId: known.versionId,
          title: clip(known.title) || known.projectId,
          fileName,
          url,
          sha1: file.sha1,
          sha512: file.sha512,
          size: file.fileSize,
          ...(env === undefined ? {} : { env }),
        },
        versionNumber: known.versionNumber,
        licence:
          known.licence === null
            ? null
            : licenceWords(known.licence.id, { name: known.licence.name }),
        sideWords: side === 'both' ? null : sideWords(side),
      });
    } else {
      // Not known on Modrinth (or not a mod MSM can pin): downloaded from Modrinth and kept.
      downloads.push(downloadOf(file, urls));
    }
  }
  for (const { file, urls } of plan.downloads) {
    if (!covered(file)) downloads.push(downloadOf(file, urls));
  }
  for (const refused of plan.refused) {
    leftOut.push({ name: nameOf(refused.file.path), sentence: refused.sentence });
  }
  if (index.skipped.length > 0) {
    leftOut.push({
      name: 'modrinth.index.json',
      sentence:
        index.skipped.length === 1
          ? 'One file the modpack lists has no check MSM can use, so it is left out.'
          : `${index.skipped.length} files the modpack lists have no check MSM can use, so they are left out.`,
    });
  }
  const keptBySide: Record<ModpackSide, number> = { both: 0, client: 0, server: 0 };
  for (const file of kept) keptBySide[file.side] += 1;
  return {
    name: clip(index.name) || 'Brought-in modpack',
    version: clip(index.versionId) || '1.0.0',
    summary:
      index.summary === undefined || index.summary.trim() === '' ? null : clip(index.summary),
    targetId: plan.targetId,
    madeFor: madeForWords(plan),
    loader: plan.loader === 'neoforge' ? 'neoforge' : 'fabric',
    neoforge: plan.loader === 'neoforge' ? (plan.neoforge ?? null) : null,
    fabricLoader: plan.loader === 'neoforge' ? null : plan.fabricLoader,
    mods,
    downloads,
    leftOut,
    kept,
    keptBySide,
    packs: plan.found.filter(canBringPackIn),
  };
}

/**
 * The request main writes the new modpack from: its pinned mods, the overrides kept from the
 * pack and the downloads that were checked into the cache (`downloaded`, by SHA-512); a download
 * not done is left out.
 */
export function modpackBringInRequest(
  review: ModpackReview,
  handle: string,
  downloaded: ReadonlySet<string>,
): ModpackBringInRequest {
  const kept: ModpackBringInKept[] = review.kept.map((file) => ({
    path: file.path,
    side: file.side,
    from: { type: 'pack', entry: file.entry },
  }));
  const places = new Set(kept.map((file) => `${file.side}\n${file.path}`));
  for (const download of review.downloads) {
    const place = `${download.side}\n${download.path}`;
    if (!downloaded.has(download.file.sha512) || places.has(place)) continue;
    places.add(place);
    kept.push({
      path: download.path,
      side: download.side,
      from: { type: 'download', sha512: download.file.sha512 },
    });
  }
  return {
    handle,
    name: review.name,
    version: review.version,
    ...(review.summary === null ? {} : { summary: review.summary }),
    targetId: review.targetId,
    ...(review.fabricLoader === null ? {} : { fabricLoader: review.fabricLoader }),
    // A NeoForge pack comes in on NeoForge with its own build (ADR 0159 D7; B1415's members).
    ...(review.loader === 'neoforge'
      ? { loader: 'neoforge', ...(review.neoforge === null ? {} : { neoforge: review.neoforge }) }
      : {}),
    mods: review.mods.map((entry) => entry.mod),
    kept,
  };
}

/** The SHA-512s the batched Modrinth call asks for: the plan's Modrinth jars. */
export function hashesToFind(plan: MrpackPlanReady): string[] {
  return [...new Set(plan.modrinthMods.map((entry) => entry.file.sha512))];
}
