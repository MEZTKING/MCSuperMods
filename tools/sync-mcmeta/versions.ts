/**
 * The pack history of one target (ADR 0151 D5 and D15, brief B1241): mcmeta's version list
 * (`versions/data.json` of the `<version>-summary` tag) compacted to releases, each with its
 * data and resource pack formats and its release day, cut at the target's own version.
 * `packages/targets/<target>/src/pack-history.ts` reads the written `versions.json`.
 *
 * Everything read is untrusted data: each entry is checked and nothing is executed.
 *
 * @packageDocumentation
 */

import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { FetchedFile, GitHubRepository } from '../shared/download.ts';
import { nowIso, parseJsonStrict, stringifySorted, writeFileAtomic } from '../shared/download.ts';

/** The file the history is written to, beside the summary files. */
export const PACK_HISTORY_NAME = 'versions.json';

/** The path of mcmeta's version list inside the summary tag. */
export const PACK_HISTORY_PATH = 'versions/data.json';

/** At least this many releases, or the list is not what it should be. */
export const MIN_RELEASES = 20;

/**
 * One release in `versions.json`, a row of {@link RELEASE_COLUMNS}: the name, the data pack
 * format's major and minor, the resource pack format's major and minor, and the release day as
 * `YYYY-MM-DD` (UTC). Rows rather than objects keep the file and the hook's chunk small.
 */
export type VendoredRelease = [string, number, number, number, number, string];

/** The names of a {@link VendoredRelease}'s columns, written into the file. */
export const RELEASE_COLUMNS = Object.freeze([
  'name',
  'dataMajor',
  'dataMinor',
  'resourceMajor',
  'resourceMinor',
  'released',
] as const);

/** The written history (`versions.json`). */
export interface VendoredPackHistory {
  /** The target's version, where the list is cut. */
  version: string;
  /** {@link RELEASE_COLUMNS}. */
  columns: readonly string[];
  /** Releases newest first, from the target's own to the oldest with a data pack format. */
  releases: VendoredRelease[];
}

/** What `SOURCE.json` records of the history. */
export interface PackHistorySource {
  /** The tag the list was read from. */
  ref: string;
  /** The path inside the tag. */
  path: string;
  fetchedAt: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFormatNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

/**
 * Compacts mcmeta's version list to the releases up to and including `version` (newest first),
 * or throws with every problem found. The target's own entry is kept even when it is not a
 * release (a development target); entries without a data pack format are left out.
 */
export function compactVersions(value: unknown, version: string): VendoredPackHistory {
  if (!Array.isArray(value)) throw new Error(`${PACK_HISTORY_NAME}: expected a JSON array`);
  const start = value.findIndex((entry) => isRecord(entry) && entry.id === version);
  if (start < 0) throw new Error(`${PACK_HISTORY_NAME}: no entry for ${JSON.stringify(version)}`);
  const problems: string[] = [];
  const releases: VendoredRelease[] = [];
  let previous = Number.POSITIVE_INFINITY;
  for (const [index, entry] of value.slice(start).entries()) {
    if (!isRecord(entry)) {
      problems.push(`entry ${start + index}: expected an object`);
      continue;
    }
    if (index > 0 && entry.type !== 'release') continue;
    if (entry.data_pack_version === undefined) continue;
    const id = entry.id;
    const label = `entry ${JSON.stringify(id)}`;
    if (typeof id !== 'string' || !/^[0-9][0-9a-z.-]*$/.test(id)) {
      problems.push(`${label}: id is not a version name`);
      continue;
    }
    const numbers = [
      entry.data_pack_version,
      entry.data_pack_version_minor ?? 0,
      entry.resource_pack_version,
      entry.resource_pack_version_minor ?? 0,
    ];
    if (!numbers.every(isFormatNumber)) {
      problems.push(`${label}: a pack format is not a whole number`);
      continue;
    }
    const time = typeof entry.release_time === 'string' ? Date.parse(entry.release_time) : NaN;
    if (Number.isNaN(time)) {
      problems.push(`${label}: release_time is not a date`);
      continue;
    }
    if (time > previous) problems.push(`${label}: released after the entry above it`);
    previous = time;
    const [dataMajor, dataMinor, resourceMajor, resourceMinor] = numbers as number[];
    releases.push([
      id,
      dataMajor ?? 0,
      dataMinor ?? 0,
      resourceMajor ?? 0,
      resourceMinor ?? 0,
      new Date(time).toISOString().slice(0, 10),
    ]);
  }
  if (releases[0]?.[0] !== version) {
    problems.push(`${JSON.stringify(version)} has no data pack format`);
  }
  if (releases.length < MIN_RELEASES) {
    problems.push(`${releases.length} releases, expected at least ${MIN_RELEASES}`);
  }
  if (problems.length > 0) {
    throw new Error(`invalid mcmeta version list:\n  ${problems.join('\n  ')}`);
  }
  return { version, columns: [...RELEASE_COLUMNS], releases };
}

/** Downloads one file of a GitHub repository at a ref; the same shape as `FetchFile`. */
type Fetch = (
  repository: GitHubRepository,
  ref: string,
  path: string,
  log: (message: string) => void,
) => Promise<FetchedFile>;

/**
 * Writes `versions.json` into `out` and records where it came from in `SOURCE.json`'s
 * `versions`, leaving every other file and field as it is.
 */
export async function writePackHistory(options: {
  repository: GitHubRepository;
  ref: string;
  version: string;
  out: string;
  fetchFile: Fetch;
  log: (message: string) => void;
}): Promise<VendoredPackHistory> {
  options.log(`downloading ${PACK_HISTORY_PATH} from ${options.ref}`);
  const text = (
    await options.fetchFile(options.repository, options.ref, PACK_HISTORY_PATH, options.log)
  ).text;
  const history = compactVersions(parseJsonStrict(text, PACK_HISTORY_NAME), options.version);
  const sourcePath = resolve(options.out, 'SOURCE.json');
  let source: Record<string, unknown> = {};
  try {
    const existing = parseJsonStrict(await readFile(sourcePath, 'utf8'), 'SOURCE.json');
    if (isRecord(existing)) source = existing;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  const record: PackHistorySource = {
    ref: options.ref,
    path: PACK_HISTORY_PATH,
    fetchedAt: nowIso(),
  };
  await writeFileAtomic(resolve(options.out, PACK_HISTORY_NAME), stringifySorted(history));
  await writeFileAtomic(sourcePath, stringifySorted({ ...source, versions: record }));
  return history;
}
