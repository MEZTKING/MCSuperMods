/**
 * The assembler's input from a window's request (ADR 0155 D8; B1311): the target's ground, the
 * elements as the window gathered them, the project's pictures and sounds read from the open
 * project's folder (with the `.mcmeta` beside each picture), the pack picture, the record kept in
 * the project's settings and the structure writer. Reading is the only thing here that touches
 * the disk, through the {@link ProjectFiles} it is given. The project's plan for the editor
 * (ADR 0160 D3, D7; B1432) reads the same files through {@link AssetReadCache}, which keeps each
 * file's bytes while its size and modified time stay the same.
 *
 * @packageDocumentation
 */

import type {
  BedrockAddonAsset,
  BedrockAddonInput,
  BedrockAddonRecord,
} from '@msm/exporters/bedrock-addon';
import type { BedrockStructureJob } from '@msm/plugin-api';
import {
  BEDROCK_EXPORT_ASSET_MAX_BYTES,
  BEDROCK_EXPORT_ASSETS_MAX_BYTES,
  type BedrockExportRequest,
} from '../../shared/bedrock-export';
import type { BedrockGround } from './jobs';

/** Reads files of the open project by their project paths. */
export interface ProjectFiles {
  /**
   * A file's bytes, or `null` when it is not there, is not a regular file inside the project,
   * or is larger than `max` (then {@link ProjectFiles.tooLarge} says so).
   */
  read(path: string, max: number): Promise<Uint8Array | null>;
  /** Whether the last `read` of `path` found a file larger than its `max`. */
  tooLarge?(path: string): boolean;
  /**
   * A file's size and modified time without reading it, or `null` where `read` would find
   * nothing (not there, not a regular file inside the project). The cache's key.
   */
  stamp?(path: string): Promise<FileStamp | null>;
}

/** A file's size in bytes and modified time in milliseconds. */
export interface FileStamp {
  size: number;
  modified: number;
}

/** The most bytes the asset reads' cache keeps; files past it are read each time. */
export const ASSET_CACHE_MAX_BYTES = 64 * 1024 * 1024;

/**
 * The project's asset reads kept between plans (ADR 0160 D-e, BPQ2): a file is read again only
 * when its size or modified time changed, the cache is emptied when another project opens, and a
 * file no plan asked for in the last round is let go.
 */
export interface AssetReadCache {
  /**
   * The project's files through the cache, for one round of reads. Starts a round: what the
   * previous round did not read is let go when this one ends ({@link AssetReadCache.end}).
   */
  begin(root: string, files: ProjectFiles): ProjectFiles;
  /** Ends a round: files not read in it are let go. */
  end(): void;
  /** How many bytes the cache keeps. */
  readonly bytes: number;
  /** How many files it keeps. */
  readonly size: number;
}

/** Makes an {@link AssetReadCache} keeping at most `maxBytes`. */
export function createAssetReadCache(maxBytes = ASSET_CACHE_MAX_BYTES): AssetReadCache {
  const known = new Map<string, { stamp: FileStamp; bytes: Uint8Array }>();
  let root: string | null = null;
  let kept = 0;
  let touched = new Set<string>();
  const forget = (path: string): void => {
    const entry = known.get(path);
    if (entry === undefined) return;
    kept -= entry.bytes.byteLength;
    known.delete(path);
  };
  return {
    begin(nextRoot, files) {
      if (nextRoot !== root) {
        known.clear();
        kept = 0;
        root = nextRoot;
      }
      touched = new Set();
      const stampOf = files.stamp;
      if (stampOf === undefined) return files;
      const large = new Set<string>();
      return {
        async read(path, max) {
          touched.add(path);
          const stamp = await stampOf.call(files, path);
          if (stamp === null) {
            forget(path);
            return null;
          }
          if (stamp.size > max) {
            forget(path);
            large.add(path);
            return null;
          }
          large.delete(path);
          const entry = known.get(path);
          if (
            entry !== undefined &&
            entry.stamp.size === stamp.size &&
            entry.stamp.modified === stamp.modified
          ) {
            return entry.bytes;
          }
          forget(path);
          const bytes = await files.read(path, max);
          if (bytes === null) {
            if (files.tooLarge?.(path) === true) large.add(path);
            return null;
          }
          if (kept + bytes.byteLength <= maxBytes) {
            known.set(path, { stamp, bytes });
            kept += bytes.byteLength;
          }
          return bytes;
        },
        tooLarge: (path) => large.has(path),
        stamp: (path) => stampOf.call(files, path),
      };
    },
    end() {
      for (const path of [...known.keys()]) if (!touched.has(path)) forget(path);
    },
    get bytes() {
      return kept;
    },
    get size() {
      return known.size;
    },
  };
}

/** Why the input could not be made. */
export class BedrockInputRefused extends Error {
  readonly code: 'too-large';
  constructor(message: string) {
    super(message);
    this.name = 'BedrockInputRefused';
    this.code = 'too-large';
  }
}

/** How many project files are read at once. */
const READ_BATCH = 32;

/** The picture paths of a request whose animation file is read beside them. */
const PICTURE = /\.png$/;

/**
 * Reads the project files a request names: each path once, the `.mcmeta` beside each picture
 * when the project has one, sorted by path. A path the project lacks is not read (the parts name
 * what is missing). Refuses a file or a total over the limits.
 */
export async function readAssets(
  paths: readonly string[],
  files: ProjectFiles,
): Promise<BedrockAddonAsset[]> {
  const wanted = new Set<string>();
  for (const path of paths) {
    wanted.add(path);
    if (PICTURE.test(path)) wanted.add(`${path}.mcmeta`);
  }
  const assets: BedrockAddonAsset[] = [];
  let total = 0;
  const sorted = [...wanted].sort();
  const read: (Uint8Array | null)[] = [];
  for (let at = 0; at < sorted.length; at++) {
    const path = sorted[at] as string;
    if (at % READ_BATCH === 0) {
      // A batch at once: the reads (or the cache's checks) wait on the disk, not on each other.
      const batch = sorted.slice(at, at + READ_BATCH);
      read.push(
        ...(await Promise.all(batch.map((one) => files.read(one, BEDROCK_EXPORT_ASSET_MAX_BYTES)))),
      );
    }
    const bytes = read[at] ?? null;
    if (bytes === null) {
      if (files.tooLarge?.(path) === true) {
        throw new BedrockInputRefused(
          `A picture or sound of this project is larger than MCSuperMods puts in an add-on (${BEDROCK_EXPORT_ASSET_MAX_BYTES / (1024 * 1024)} MB).`,
        );
      }
      continue;
    }
    total += bytes.byteLength;
    if (total > BEDROCK_EXPORT_ASSETS_MAX_BYTES) {
      throw new BedrockInputRefused(
        `This project's pictures and sounds come to more than MCSuperMods puts in an add-on (${BEDROCK_EXPORT_ASSETS_MAX_BYTES / (1024 * 1024)} MB).`,
      );
    }
    assets.push({ path, bytes });
  }
  return assets;
}

/** What {@link inputOf} is given beside the request. */
export interface InputParts {
  ground: BedrockGround;
  assets: readonly BedrockAddonAsset[];
  packPicture?: Uint8Array;
  /** The record read from the request's settings value (the exporter's `readRecord`). */
  record?: BedrockAddonRecord;
  msmVersion: string;
  writeMcstructure: (job: BedrockStructureJob) => Uint8Array;
}

/** The assembler's input for a request. */
export function inputOf(request: BedrockExportRequest, parts: InputParts): BedrockAddonInput {
  const { ground } = parts;
  return {
    facts: ground.facts,
    target: ground.target,
    blockTables: ground.blockTables,
    itemTables: ground.itemTables,
    projectName: request.projectName,
    description: request.description,
    msmVersion: parts.msmVersion,
    elements: request.elements,
    assets: parts.assets,
    output: request.output,
    writeMcstructure: parts.writeMcstructure,
    ...(parts.record === undefined ? {} : { record: parts.record }),
    ...(parts.packPicture === undefined ? {} : { packPicture: parts.packPicture }),
    ...(request.authors === undefined || request.authors.length === 0
      ? {}
      : { authors: request.authors }),
    ...(request.newUuids === true ? { newUuids: true } : {}),
    ...(request.uuids === undefined ? {} : { uuids: request.uuids }),
    ...(request.version === undefined ? {} : { version: request.version }),
  };
}
