/**
 * The assembler's input from a window's request (ADR 0155 D8; B1311): the target's ground, the
 * elements as the window gathered them, the project's pictures and sounds read from the open
 * project's folder (with the `.mcmeta` beside each picture), the pack picture, the record kept in
 * the project's settings and the structure writer. Reading is the only thing here that touches
 * the disk, through the {@link ProjectFiles} it is given.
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
  for (const path of [...wanted].sort()) {
    const bytes = await files.read(path, BEDROCK_EXPORT_ASSET_MAX_BYTES);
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
