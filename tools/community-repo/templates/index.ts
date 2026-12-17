/**
 * The template catalogue's index (ADR 0161 D6, D9; B1457): every
 * `templates/<id>/template-entry.json`, `templates/recalled.json` and the re-check's marks in
 * `templates/checked.json` gathered into `templates/index.json`, the one file the app reads (with
 * its signature, `sign.ts`). Each listed version's package and picture must be in the repository
 * with the SHA-256 and size the entry names, since the app pins both by them. Each version gets
 * its Bedrock count from Export for Bedrock's plan over its package (`bedrock.ts`; ADR 0163 D9).
 * The index is made only from those files and MCSuperMods' own code, never from the clock or the
 * order a disk lists them in, so the same files always give the same bytes.
 *
 * @packageDocumentation
 */

import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  readTemplateCatalogueEntry,
  readTemplateIndex,
  readTemplateRecalled,
  TEMPLATE_INDEX_VERSION,
  type TemplateBedrockCount,
  type TemplateCatalogueEntry,
  type TemplateCatalogueVersion,
  type TemplateIndex,
  type TemplateIndexEntry,
  type TemplateRecalledFile,
  templatePackageFile,
  templatePictureFile,
} from '@msm/core/template';
import { canonicalJson, compareVersions } from '../plugins/format.ts';
import { type RepoFiles, readRepository, textOf } from '../plugins/index.ts';
import { planBedrockCount, type TemplateBedrockCounter } from './bedrock.ts';
import {
  isPng,
  readTemplateChecked,
  readTemplatePackage,
  sha256Hex,
  TEMPLATE_CHECKED_FILE,
  TEMPLATE_ENTRY_FILE,
  TEMPLATE_INDEX_FILE,
  TEMPLATE_RECALLED_FILE,
  TEMPLATES_DIR,
  type TemplateCheckedFile,
  TemplateFormatError,
} from './format.ts';

export { planBedrockCount, type RepoFiles, readRepository, type TemplateBedrockCounter };

/** The index's path in the repository. */
export const TEMPLATE_INDEX_PATH = `${TEMPLATES_DIR}/${TEMPLATE_INDEX_FILE}`;
/** The recalls' path. */
export const TEMPLATE_RECALLED_PATH = `${TEMPLATES_DIR}/${TEMPLATE_RECALLED_FILE}`;
/** The re-check's marks' path. */
export const TEMPLATE_CHECKED_PATH = `${TEMPLATES_DIR}/${TEMPLATE_CHECKED_FILE}`;

/** The id of the template a path belongs to (`templates/<id>/...`), or `null`. */
export function templateOfPath(path: string): string | null {
  const parts = path.split('/');
  return parts[0] === TEMPLATES_DIR && parts.length >= 3 ? (parts[1] ?? null) : null;
}

/** A template's entry path. */
export const entryPath = (id: string): string => `${TEMPLATES_DIR}/${id}/${TEMPLATE_ENTRY_FILE}`;
/** A version's package path in the repository. */
export const packagePath = (id: string, version: string): string =>
  `${TEMPLATES_DIR}/${templatePackageFile(id, version)}`;
/** A version's picture path in the repository. */
export const picturePath = (id: string, version: string): string =>
  `${TEMPLATES_DIR}/${templatePictureFile(id, version)}`;

/** Parses a catalogue file's JSON, naming it when it is not. */
export function jsonOf(path: string, bytes: Uint8Array): unknown {
  const text = textOf(path, bytes);
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new TemplateFormatError(path, '', `is not JSON (${(error as Error).message})`);
  }
}

/** The template catalogue as its files hold it. */
export interface TemplateCatalogue {
  /** Every template's entry, by id. */
  entries: TemplateCatalogueEntry[];
  /** The recalled versions (empty when the file is missing). */
  recalled: TemplateRecalledFile;
  /** The re-check's marks (empty when the file is missing). */
  checked: TemplateCheckedFile;
}

const byText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Whether a version's package and picture are in the files with the size and SHA-256 its entry
 * names; the reasons in words when not.
 */
export function versionFileProblems(
  files: RepoFiles,
  id: string,
  version: TemplateCatalogueVersion,
): string[] {
  const problems: string[] = [];
  const pkg = files.get(packagePath(id, version.version));
  if (pkg === undefined) {
    problems.push(`${packagePath(id, version.version)} is missing.`);
  } else {
    if (pkg.byteLength !== version.size) {
      problems.push(
        `${packagePath(id, version.version)} is ${pkg.byteLength} bytes; its entry says ${version.size}.`,
      );
    }
    const hash = sha256Hex(pkg);
    if (hash !== version.sha256) {
      problems.push(
        `${packagePath(id, version.version)} has the SHA-256 ${hash}; its entry says ${version.sha256}.`,
      );
    }
  }
  const picture = files.get(picturePath(id, version.version));
  if (picture === undefined) {
    problems.push(`${picturePath(id, version.version)} is missing.`);
  } else {
    if (!isPng(picture)) problems.push(`${picturePath(id, version.version)} is not a PNG picture.`);
    const hash = sha256Hex(picture);
    if (hash !== version.picture) {
      problems.push(
        `${picturePath(id, version.version)} has the SHA-256 ${hash}; its entry says ${version.picture}.`,
      );
    }
  }
  return problems;
}

/**
 * Reads the template catalogue of a repository's files: each `templates/<id>/template-entry.json`
 * (whose `id` must be its folder's name, and whose versions' packages and pictures must be
 * beside it as named), `recalled.json` and `checked.json`.
 *
 * @throws {@link TemplateFormatError} for the first file that is not as the format says.
 */
export function readTemplateCatalogue(files: RepoFiles): TemplateCatalogue {
  const entries: TemplateCatalogueEntry[] = [];
  for (const [path, bytes] of files) {
    const id = templateOfPath(path);
    if (id === null || path !== entryPath(id)) continue;
    const entry = readTemplateCatalogueEntry(jsonOf(path, bytes), path);
    if (entry.id !== id) {
      throw new TemplateFormatError(path, 'id', `is ${entry.id}; its folder is ${id}`);
    }
    for (const version of entry.versions) {
      const problems = versionFileProblems(files, id, version);
      if (problems.length > 0) {
        throw new TemplateFormatError(path, `versions ${version.version}`, problems.join(' '));
      }
    }
    entries.push(entry);
  }
  entries.sort((a, b) => byText(a.id, b.id));
  const recalledBytes = files.get(TEMPLATE_RECALLED_PATH);
  const checkedBytes = files.get(TEMPLATE_CHECKED_PATH);
  return {
    entries,
    recalled:
      recalledBytes === undefined
        ? { formatVersion: 1, recalled: [] }
        : readTemplateRecalled(jsonOf(TEMPLATE_RECALLED_PATH, recalledBytes)),
    checked:
      checkedBytes === undefined
        ? { formatVersion: 1, checked: [] }
        : readTemplateChecked(jsonOf(TEMPLATE_CHECKED_PATH, checkedBytes)),
  };
}

/** A template's versions newest first. */
export function newestFirst(
  versions: readonly TemplateCatalogueVersion[],
): TemplateCatalogueVersion[] {
  return [...versions].sort((a, b) => compareVersions(b.version, a.version));
}

/** A version's key in {@link buildTemplateIndex}'s `bedrock` counts: `<id>@<version>`. */
export const versionKey = (id: string, version: string): string => `${id}@${version}`;

/**
 * Each listed version's Bedrock count (ADR 0163 D9), by {@link versionKey}: its package (already
 * checked against its entry by {@link readTemplateCatalogue}) read and counted. A version that
 * cannot be planned (no target with Bedrock facts, or the plan fails) has no count.
 */
export async function templateBedrockCounts(
  files: RepoFiles,
  catalogue: Pick<TemplateCatalogue, 'entries'>,
  count: TemplateBedrockCounter = planBedrockCount,
): Promise<Map<string, TemplateBedrockCount>> {
  const counts = new Map<string, TemplateBedrockCount>();
  for (const entry of catalogue.entries) {
    for (const version of entry.versions) {
      const bytes = files.get(packagePath(entry.id, version.version));
      if (bytes === undefined) continue;
      let counted: TemplateBedrockCount | null = null;
      try {
        counted = await count(readTemplatePackage(bytes));
      } catch {
        counted = null;
      }
      if (counted !== null) counts.set(versionKey(entry.id, version.version), counted);
    }
  }
  return counts;
}

/**
 * The index of a catalogue: templates by id without their owner, versions newest first, recalls
 * by id then version. A mark of `checked.json` goes on the version it names; a mark naming a
 * template or version the catalogue no longer lists is left out. A version's Bedrock count is
 * the one `bedrock` gives ({@link templateBedrockCounts}), never one its entry carries; a version
 * without one has none.
 */
export function buildTemplateIndex(
  catalogue: Pick<TemplateCatalogue, 'entries' | 'recalled'> & {
    checked?: TemplateCheckedFile;
    bedrock?: ReadonlyMap<string, TemplateBedrockCount>;
  },
): TemplateIndex {
  const dates: string[] = [];
  const marks = new Map(
    (catalogue.checked?.checked ?? []).map((line) => [`${line.id}@${line.version}`, line]),
  );
  const templates = [...catalogue.entries]
    .sort((a, b) => byText(a.id, b.id))
    .map((entry): TemplateIndexEntry => {
      const versions = newestFirst(entry.versions).map((version): TemplateCatalogueVersion => {
        dates.push(version.date);
        const { checked: _old, bedrock: _entryCount, ...fields } = version;
        const out: TemplateCatalogueVersion = fields;
        const mark = marks.get(versionKey(entry.id, version.version));
        if (mark !== undefined) out.checked = { msm: mark.msm, works: mark.works };
        const count = catalogue.bedrock?.get(versionKey(entry.id, version.version));
        if (count !== undefined) out.bedrock = { leftOut: count.leftOut, total: count.total };
        return out;
      });
      const out: TemplateIndexEntry = {
        id: entry.id,
        title: entry.title,
        description: entry.description,
        category: entry.category,
        author: entry.author,
        versions,
      };
      if (entry.talk !== undefined) out.talk = entry.talk;
      return out;
    });
  const recalled = [...catalogue.recalled.recalled].sort(
    (a, b) => byText(a.id, b.id) || byText(a.version, b.version),
  );
  for (const line of recalled) dates.push(line.date);
  dates.sort(byText);
  return {
    indexVersion: TEMPLATE_INDEX_VERSION,
    templates,
    recalled,
    updated: dates.at(-1) ?? null,
  };
}

/**
 * The bytes of an index: canonical JSON (keys sorted, two spaces, a final newline), checked by
 * the app's own reader first, so the catalogue can never sign an index the app would refuse.
 */
export function templateIndexBytes(index: TemplateIndex): Uint8Array {
  readTemplateIndex(JSON.parse(JSON.stringify(index)));
  return new TextEncoder().encode(canonicalJson(index));
}

/** Options of the index's commands: how a version's Bedrock count is made (tests pass one). */
export interface TemplateIndexOptions {
  bedrock?: TemplateBedrockCounter;
}

/**
 * The index a repository's files give: its catalogue read and checked, each version counted on
 * Bedrock, built ({@link buildTemplateIndex}).
 *
 * @throws {@link TemplateFormatError} for the first file that is not as the format says.
 */
export async function templateIndexOf(
  files: RepoFiles,
  options: TemplateIndexOptions = {},
): Promise<{ catalogue: TemplateCatalogue; index: TemplateIndex }> {
  const catalogue = readTemplateCatalogue(files);
  const bedrock = await templateBedrockCounts(files, catalogue, options.bedrock);
  return { catalogue, index: buildTemplateIndex({ ...catalogue, bedrock }) };
}

/**
 * Builds the index of the repository at `root` and writes it to `templates/index.json`, or with
 * `check` only says whether the file already holds those bytes.
 */
export async function writeTemplateIndex(
  root: string,
  options: { check?: boolean } & TemplateIndexOptions = {},
): Promise<{ upToDate: boolean; bytes: Uint8Array; templates: number }> {
  const files = await readRepository(root, TEMPLATES_DIR);
  const { catalogue, index } = await templateIndexOf(files, options);
  const bytes = templateIndexBytes(index);
  const current = files.get(TEMPLATE_INDEX_PATH);
  const upToDate =
    current !== undefined && Buffer.compare(Buffer.from(current), Buffer.from(bytes)) === 0;
  if (!upToDate && options.check !== true) await writeFile(join(root, TEMPLATE_INDEX_PATH), bytes);
  return { upToDate, bytes, templates: catalogue.entries.length };
}
