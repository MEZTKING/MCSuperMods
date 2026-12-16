/**
 * The Modrinth modpack (`.mrpack`) writer for MSM modpacks (ADR 0046 D4). Pure: the host
 * builds each member project's content jar first and passes the bytes; nothing is
 * downloaded here.
 *
 * @packageDocumentation
 */

import type { ModrinthFileFacts } from '@msm/plugin-api';
import { createZipBytes } from '../zip';

/** The index file inside a `.mrpack`. */
export const MRPACK_INDEX_FILE = 'modrinth.index.json';

/** How a file is needed on one side, in the format's words. */
export type MrpackSideSupport = 'required' | 'optional' | 'unsupported' | 'unknown';

/** A file's `env`: what the client and the server need. */
export interface MrpackEnv {
  client: MrpackSideSupport;
  server: MrpackSideSupport;
}

/** A file listed as a download in the index (Fabric API, extra mods). */
export interface MrpackDownload extends Omit<ModrinthFileFacts, 'versionId'> {
  /** Written as given (ADR 0151 R3); both `required` when left out. */
  env?: MrpackEnv;
}

/** Which overrides folder a kept file goes to. */
export type MrpackKeptSide = 'both' | 'client' | 'server';

/** The overrides folder of each side. */
export const MRPACK_OVERRIDES_FOLDERS: Readonly<Record<MrpackKeptSide, string>> = Object.freeze({
  both: 'overrides',
  client: 'client-overrides',
  server: 'server-overrides',
});

/** A file kept as it is with the modpack (ADR 0151 R3), written to its side's overrides folder. */
export interface MrpackKeptFile {
  /** Where it goes in the game folder: relative and `/`-separated. */
  path: string;
  side: MrpackKeptSide;
  data: Uint8Array;
}

/**
 * What {@link createMrpack} packages: one loader, Fabric Loader or NeoForge (ADR 0159 D6), held by
 * the type alone, so the writer in the window's first paint stays as small as it was.
 */
export type MrpackInput = MrpackCommonInput &
  ({ fabricLoader: string; neoforge?: never } | { neoforge: string; fabricLoader?: never });

/** What every {@link MrpackInput} has. */
export interface MrpackCommonInput {
  name: string;
  /** The modpack version, written as `versionId`. */
  version: string;
  summary?: string;
  /** `minecraft` dependency: the target's game version. */
  minecraft: string;
  /** Listed downloads, installed as `mods/<fileName>`. */
  downloads: readonly MrpackDownload[];
  /** The member projects' jars, written to `overrides/mods/<fileName>`. */
  jars: readonly { fileName: string; data: Uint8Array }[];
  /** Files kept as they are, written to `overrides/`, `client-overrides/` or `server-overrides/`. */
  kept?: readonly MrpackKeptFile[];
}

const JAR_NAME = /^[A-Za-z0-9][A-Za-z0-9._+-]*\.jar$/;
/** Windows' device names, with or without an extension. */
const DEVICE_NAME = /^(con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³]|conin\$|conout\$)(\..*)?$/i;
// biome-ignore lint/suspicious/noControlCharactersInRegex: control characters are refused.
const BAD_CHARACTERS = /[\u0000-\u001f:\\]/;

/** Whether `path` is a relative game-folder path a `.mrpack` may name. */
function isSafeInstancePath(path: string): boolean {
  if (path === '' || path.length > 1024 || path.startsWith('/') || BAD_CHARACTERS.test(path)) {
    return false;
  }
  return path
    .split('/')
    .every((part) => part !== '' && part !== '.' && part !== '..' && !DEVICE_NAME.test(part));
}

const SIDE_ORDER: Readonly<Record<MrpackKeptSide, number>> = { both: 0, client: 1, server: 2 };

/**
 * The `modrinth.index.json` value: format version 1, game `minecraft`, the downloads as
 * `files` (each required on client and server) sorted by path, and the loader dependencies.
 */
export function mrpackIndex(input: MrpackInput): Record<string, unknown> {
  const files = [...input.downloads]
    .map((file) => ({
      downloads: [file.url],
      env:
        file.env === undefined
          ? { client: 'required', server: 'required' }
          : { client: file.env.client, server: file.env.server },
      fileSize: file.size,
      hashes: { sha1: file.sha1, sha512: file.sha512 },
      path: `mods/${file.fileName}`,
    }))
    .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  return {
    // One loader is given; JSON leaves the other out, so a Fabric pack's index is as before.
    dependencies: {
      'fabric-loader': input.fabricLoader,
      minecraft: input.minecraft,
      neoforge: input.neoforge,
    },
    files,
    formatVersion: 1,
    game: 'minecraft',
    name: input.name,
    ...(input.summary === undefined ? {} : { summary: input.summary }),
    versionId: input.version,
  };
}

/**
 * Writes the `.mrpack` bytes: the index, `overrides/mods/<jar>` for every member jar and every
 * kept file at `<side's overrides folder>/<path>`. Deterministic (sorted entries, fixed
 * timestamps); a modpack without kept files is written byte for byte as before they existed.
 *
 * @throws Error When a jar name or kept path is unsafe, or two files would land at the same
 *   game-folder path.
 */
export function createMrpack(input: MrpackInput): Uint8Array {
  const names = new Set<string>();
  for (const name of [
    ...input.downloads.map((file) => file.fileName),
    ...input.jars.map((jar) => jar.fileName),
  ]) {
    if (!JAR_NAME.test(name)) throw new Error(`${JSON.stringify(name)} is not a jar file name.`);
    const key = `mods/${name}`.toLowerCase();
    if (names.has(key)) throw new Error(`Two files would be installed as mods/${name}.`);
    names.add(key);
  }
  const kept = [...(input.kept ?? [])].sort((a, b) =>
    a.path !== b.path ? (a.path < b.path ? -1 : 1) : SIDE_ORDER[a.side] - SIDE_ORDER[b.side],
  );
  const keptAt = new Set<string>();
  for (const file of kept) {
    if (!isSafeInstancePath(file.path)) {
      throw new Error(`${JSON.stringify(file.path)} is not a path in the game folder.`);
    }
    if (SIDE_ORDER[file.side] === undefined) {
      throw new Error(`${JSON.stringify(file.side)} is not both, client or server.`);
    }
    const key = file.path.toLowerCase();
    if (names.has(key) || keptAt.has(`${file.side}:${key}`)) {
      throw new Error(`Two files would be installed as ${file.path}.`);
    }
    keptAt.add(`${file.side}:${key}`);
  }
  const index = `${JSON.stringify(mrpackIndex(input), null, 2)}\n`;
  return createZipBytes([
    { path: MRPACK_INDEX_FILE, data: new TextEncoder().encode(index) },
    ...input.jars.map((jar) => ({ path: `overrides/mods/${jar.fileName}`, data: jar.data })),
    ...kept.map((file) => ({
      path: `${MRPACK_OVERRIDES_FOLDERS[file.side]}/${file.path}`,
      data: file.data,
    })),
  ]);
}

/** The `.mrpack` file name: `<name>-<version>.mrpack` with unsafe characters replaced. */
export function mrpackFileName(name: string, version: string): string {
  const clean = (text: string) =>
    text
      .trim()
      .replace(/[^A-Za-z0-9._ -]+/g, '_')
      .replace(/\s+/g, ' ') || 'modpack';
  return `${clean(name)}-${clean(version)}.mrpack`;
}
