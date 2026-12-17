/**
 * The catalogue's index (ADR 0137 D9): every `plugins/<id>/plugin.json` and `plugins/recalled.json`
 * of the community repository gathered into `plugins/index.json`, the one file the app reads
 * (with its signature, `sign.ts`), with the re-check's marks from `plugins/checked.json` folded
 * into the versions they name (ADR 0161 D9). The index is made only from those files and never from the
 * clock or the order a disk lists them in, so the same files always give the same bytes.
 *
 * @packageDocumentation
 */

import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  type CatalogueEntry,
  CatalogueFormatError,
  type CatalogueIndex,
  CHECKED_FILE,
  type CheckedFile,
  canonicalJson,
  compareVersions,
  ENTRY_FILE,
  INDEX_FILE,
  INDEX_VERSION,
  type IndexPlugin,
  type IndexVersion,
  MAINTAINERS_FILE,
  type MaintainersFile,
  normalisePermissions,
  PLUGINS_DIR,
  RECALLED_FILE,
  type RecalledFile,
  readChecked,
  readEntry,
  readMaintainers,
  readRecalled,
} from './format.ts';

/** A repository's files by `/`-separated path. */
export type RepoFiles = ReadonlyMap<string, Uint8Array>;

/**
 * Every file of a repository checkout by its path, hidden folders included (`.github/` matters
 * to the review) but `.git` and `node_modules` left out; with `under`, only that folder's.
 */
export async function readRepository(root: string, under = ''): Promise<Map<string, Uint8Array>> {
  const out = new Map<string, Uint8Array>();
  const walk = async (prefix: string): Promise<void> => {
    let entries: import('node:fs').Dirent[];
    try {
      entries = await readdir(prefix === '' ? root : join(root, prefix), { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.name === '.git' || entry.name === 'node_modules') continue;
      const path = prefix === '' ? entry.name : `${prefix}/${entry.name}`;
      if (entry.isDirectory()) await walk(path);
      else if (entry.isFile()) out.set(path, new Uint8Array(await readFile(join(root, path))));
    }
  };
  await walk(under);
  return out;
}

const decoder = new TextDecoder('utf-8', { fatal: true });

/** A file's text; a file that is not UTF-8 is refused. */
export function textOf(path: string, bytes: Uint8Array): string {
  try {
    return decoder.decode(bytes);
  } catch {
    throw new CatalogueFormatError(`${path} is not UTF-8 text.`);
  }
}

/** The catalogue as its files hold it. */
export interface Catalogue {
  /** Every plugin's entry, by id. */
  entries: CatalogueEntry[];
  /** The recalled versions (empty when the file is missing). */
  recalled: RecalledFile;
  /** Who approves; `null` when the file is missing. */
  maintainers: MaintainersFile | null;
  /** The re-check's marks (empty when the file is missing). */
  checked: CheckedFile;
}

/** The id of the plugin a path belongs to (`plugins/<id>/...`), or `null`. */
export function pluginOfPath(path: string): string | null {
  const parts = path.split('/');
  return parts[0] === PLUGINS_DIR && parts.length >= 3 ? (parts[1] ?? null) : null;
}

/**
 * Reads the catalogue of a repository's files: each `plugins/<id>/plugin.json` (whose `id` must
 * be its folder's name and whose pictures must be beside it), `recalled.json` and
 * `maintainers.json`.
 *
 * @throws {@link CatalogueFormatError} for the first file that is not as the format says.
 */
export function readCatalogue(files: RepoFiles): Catalogue {
  const entries: CatalogueEntry[] = [];
  for (const [path, bytes] of files) {
    const id = pluginOfPath(path);
    if (id === null || path !== `${PLUGINS_DIR}/${id}/${ENTRY_FILE}`) continue;
    const entry = readEntry(path, textOf(path, bytes));
    if (entry.id !== id) {
      throw new CatalogueFormatError(`${path} says its id is ${entry.id}; its folder is ${id}.`);
    }
    for (const picture of entry.pictures) {
      if (!files.has(`${PLUGINS_DIR}/${id}/${picture}`)) {
        throw new CatalogueFormatError(`${path} names ${picture}, which is not in its folder.`);
      }
    }
    entries.push(entry);
  }
  entries.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const recalledPath = `${PLUGINS_DIR}/${RECALLED_FILE}`;
  const recalledBytes = files.get(recalledPath);
  const maintainersPath = `${PLUGINS_DIR}/${MAINTAINERS_FILE}`;
  const maintainersBytes = files.get(maintainersPath);
  const checkedPath = `${PLUGINS_DIR}/${CHECKED_FILE}`;
  const checkedBytes = files.get(checkedPath);
  return {
    entries,
    recalled:
      recalledBytes === undefined
        ? { formatVersion: 1, recalled: [] }
        : readRecalled(recalledPath, textOf(recalledPath, recalledBytes)),
    maintainers:
      maintainersBytes === undefined
        ? null
        : readMaintainers(maintainersPath, textOf(maintainersPath, maintainersBytes)),
    checked:
      checkedBytes === undefined
        ? { formatVersion: 1, checked: [] }
        : readChecked(checkedPath, textOf(checkedPath, checkedBytes)),
  };
}

const byText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/**
 * The index of a catalogue: plugins by id, versions newest first, recalls by id and version. A
 * mark of `checked.json` goes on the version it names; a mark naming a plugin or version the
 * catalogue no longer lists is left out (the re-check's file catches up at its next run).
 */
export function buildIndex(
  catalogue: Pick<Catalogue, 'entries' | 'recalled'> & { checked?: CheckedFile },
): CatalogueIndex {
  const dates: string[] = [];
  const marks = new Map(
    (catalogue.checked?.checked ?? []).map((line) => [`${line.id}@${line.version}`, line]),
  );
  const plugins: IndexPlugin[] = [...catalogue.entries]
    .sort((a, b) => byText(a.id, b.id))
    .map((entry) => {
      const versions = [...entry.versions]
        .sort((a, b) => compareVersions(b.version, a.version))
        .map((version): IndexVersion => {
          dates.push(version.date);
          const mark = marks.get(`${entry.id}@${version.version}`);
          return {
            ...version,
            permissions: normalisePermissions(version.permissions),
            capabilities: [...version.capabilities].sort(byText),
            experimental: [...version.experimental].sort(byText),
            ...(mark === undefined ? {} : { checked: { msm: mark.msm, works: mark.works } }),
          };
        });
      return {
        id: entry.id,
        name: entry.name,
        sentence: entry.sentence,
        author: entry.author,
        source: entry.source,
        licence: entry.licence,
        pictures: entry.pictures.map((picture) => `${entry.id}/${picture}`),
        versions,
      };
    });
  const recalled = [...catalogue.recalled.recalled].sort(
    (a, b) => byText(a.id, b.id) || byText(a.version, b.version),
  );
  for (const line of recalled) dates.push(line.date);
  dates.sort(byText);
  return {
    indexVersion: INDEX_VERSION,
    plugins,
    recalled,
    updated: dates.at(-1) ?? null,
  };
}

/** The bytes of an index: {@link canonicalJson}, UTF-8. */
export function indexBytes(index: CatalogueIndex): Uint8Array {
  return new TextEncoder().encode(canonicalJson(index));
}

/** The index file's path in the repository. */
export const INDEX_PATH = `${PLUGINS_DIR}/${INDEX_FILE}`;

/**
 * Builds the index of the repository at `root` and writes it to `plugins/index.json`, or with
 * `check` only says whether the file already holds those bytes.
 *
 * @returns Whether the file was (or, with `check`, is) up to date before this call.
 */
export async function writeIndex(
  root: string,
  options: { check?: boolean } = {},
): Promise<{ upToDate: boolean; bytes: Uint8Array; plugins: number }> {
  const files = await readRepository(root, PLUGINS_DIR);
  const catalogue = readCatalogue(files);
  const bytes = indexBytes(buildIndex(catalogue));
  const current = files.get(INDEX_PATH);
  const upToDate =
    current !== undefined && Buffer.compare(Buffer.from(current), Buffer.from(bytes)) === 0;
  if (!upToDate && options.check !== true) await writeFile(join(root, INDEX_PATH), bytes);
  return { upToDate, bytes, plugins: catalogue.entries.length };
}
