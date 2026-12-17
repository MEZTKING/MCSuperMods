/**
 * The template catalogue's files as the community repository holds them (ADR 0161 D5, D6, D9;
 * B1457). The shapes themselves (`template.json`, `template-entry.json`, `recalled.json` and
 * `index.json`) live in `@msm/core/template` (B1454), read by the app's main, its renderer and
 * these tools alike; this file adds what only the repository needs:
 *
 * - the paths of `templates/`, and `templates/checked.json` (the re-check's marks, written by the
 *   re-check workflow only, as `plugins/checked.json` is for plugins);
 * - a package read from its zip under the template's limits (5 MB zipped, 16 MB unzipped, 2,000
 *   entries), so a damaged or oversized file is refused before anything else reads it;
 * - the licences in words, and a form's licence text read as one of them.
 *
 * Everything here reads and checks data; nothing runs what a template holds.
 *
 * @packageDocumentation
 */

import { createHash } from 'node:crypto';
import {
  FieldReader,
  MSM_VERSION_PATTERN,
  readTemplateEntries,
  TEMPLATE_ID_PATTERN,
  TEMPLATE_LICENCES,
  TEMPLATE_LIMITS,
  TEMPLATE_VERSION_PATTERN,
  TEMPLATES_DIR,
  type TemplateEntry,
  TemplateFormatError,
  type TemplateLicence,
  type TemplatePackage,
} from '@msm/core/template';
import { unzipSync } from 'fflate';

export {
  TEMPLATE_ENTRY_FILE,
  TEMPLATE_INDEX_FILE,
  TEMPLATE_INDEX_SIGNATURE_FILE,
  TEMPLATE_RECALLED_FILE,
  TEMPLATES_DIR,
} from '@msm/core/template';

/** The re-check's marks: one line a template, written by the re-check only (ADR 0161 D9). */
export const TEMPLATE_CHECKED_FILE = 'checked.json';

/** The JSON schemas the community repository keeps beside the files, for editors. */
export const TEMPLATE_SCHEMA_FILES: readonly string[] = Object.freeze([
  'index.schema.json',
  'template-entry.schema.json',
]);

/** The label the issue form **Share a template** puts on its issues; the intake reads only them. */
export const SHARE_LABEL = 'share-a-template';

/** The label a pull request that waits for a maintainer gets (the plugins' too). */
export const MAINTAINER_LABEL = 'needs-maintainer';

/** A file of the catalogue that is not as its format says (for files this tool adds). */
export { TemplateFormatError };

/** The SHA-256 of some bytes, 64 lower-case hex characters. */
export function sha256Hex(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** Whether bytes start as a PNG picture does. */
export function isPng(bytes: Uint8Array): boolean {
  return bytes.byteLength >= PNG.length && PNG.every((byte, i) => bytes[i] === byte);
}

/** A size in bytes in words, for messages: `1.2 MB`, `640 KB`. */
export function sizeWords(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${Math.round((bytes / (1024 * 1024)) * 10) / 10} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

// ---- A package ---------------------------------------------------------------------------------

/**
 * The entries of a package's zip, refused before they are inflated when the zip holds more
 * than 2,000 files or says it unpacks to more than 16 MB, and after when it does so anyway.
 * Folder entries are skipped; anything else the format does not allow is refused by
 * {@link readTemplateEntries}.
 *
 * @throws {@link TemplateFormatError} naming what is wrong.
 */
export function templateZipEntries(bytes: Uint8Array): TemplateEntry[] {
  const where = 'The template file';
  if (bytes.byteLength > TEMPLATE_LIMITS.packageBytes) {
    throw new TemplateFormatError(
      where,
      '',
      `is ${sizeWords(bytes.byteLength)}; a template may be at most ${sizeWords(TEMPLATE_LIMITS.packageBytes)}`,
    );
  }
  let count = 0;
  let declared = 0;
  let unzipped: Record<string, Uint8Array>;
  try {
    unzipped = unzipSync(bytes, {
      filter: (file) => {
        if (file.name.endsWith('/')) return false;
        count += 1;
        declared += file.originalSize;
        if (count > TEMPLATE_LIMITS.entries) {
          throw new TemplateFormatError(
            where,
            '',
            `has more than ${TEMPLATE_LIMITS.entries} files`,
          );
        }
        if (declared > TEMPLATE_LIMITS.unpackedBytes) {
          throw new TemplateFormatError(
            where,
            '',
            `is larger than ${sizeWords(TEMPLATE_LIMITS.unpackedBytes)} unpacked`,
          );
        }
        return true;
      },
    });
  } catch (error) {
    if (error instanceof TemplateFormatError) throw error;
    throw new TemplateFormatError(
      where,
      '',
      `is not a zip that can be read (${(error as Error).message})`,
    );
  }
  const entries: TemplateEntry[] = [];
  for (const [path, data] of Object.entries(unzipped)) entries.push({ path, bytes: data });
  return entries;
}

/**
 * Reads a package's bytes: the zip under the limits, then the format (`readTemplateEntries`).
 *
 * @throws {@link TemplateFormatError} naming the file, the field and the reason.
 */
export function readTemplatePackage(bytes: Uint8Array): TemplatePackage {
  return readTemplateEntries(templateZipEntries(bytes));
}

// ---- The re-check's marks ----------------------------------------------------------------------

/** One line of `templates/checked.json`: the mark of one template's newest version. */
export interface TemplateCheckedLine {
  /** The template's id. */
  id: string;
  /** The version that was checked. */
  version: string;
  /** The MCSuperMods version the re-check used. */
  msm: string;
  /** Whether it still worked there. */
  works: boolean;
}

/** `templates/checked.json`. */
export interface TemplateCheckedFile {
  formatVersion: 1;
  /** By id; one line a template. */
  checked: TemplateCheckedLine[];
}

const CHECKED_LINE_KEYS = ['id', 'msm', 'version', 'works'] as const;

/**
 * Reads and checks `templates/checked.json`.
 *
 * @throws {@link TemplateFormatError} naming the field and the reason.
 */
export function readTemplateChecked(
  value: unknown,
  where = `${TEMPLATES_DIR}/${TEMPLATE_CHECKED_FILE}`,
): TemplateCheckedFile {
  const read = new FieldReader(where, '', value, ['checked', 'formatVersion']);
  read.version('formatVersion');
  const checked = read.list('checked', TEMPLATE_LIMITS.indexTemplates).map((item, i) => {
    const line = new FieldReader(where, `checked[${i}]`, item, CHECKED_LINE_KEYS);
    return {
      id: line.text('id', 81, TEMPLATE_ID_PATTERN, 'must be <author>.<name>'),
      msm: line.text(
        'msm',
        TEMPLATE_LIMITS.shortText,
        MSM_VERSION_PATTERN,
        'must be an MCSuperMods version such as 1.5.41',
      ),
      version: line.text(
        'version',
        TEMPLATE_LIMITS.shortText,
        TEMPLATE_VERSION_PATTERN,
        'must be a version such as 1.0.0',
      ),
      works: line.boolean('works'),
    };
  });
  const seen = new Set<string>();
  for (const line of checked) {
    if (seen.has(line.id)) throw read.fail('checked', `marks ${line.id} twice`);
    seen.add(line.id);
  }
  return { formatVersion: 1, checked };
}

// ---- Licences ----------------------------------------------------------------------------------

/** Each licence in words, as the card and the issue's comment say it (ADR 0161 D7). */
export const LICENCE_WORDS: Readonly<Record<TemplateLicence, string>> = Object.freeze({
  'CC-BY-4.0': 'CC BY 4.0: anyone may use it in their mods, crediting the maker',
  'CC0-1.0': 'CC0: anyone may use it, no credit needed',
  MIT: 'MIT: anyone may use it, keeping the maker’s notice',
});

/**
 * A licence as a form's text field holds it: the id (`CC-BY-4.0`) or its short name (`CC BY
 * 4.0`, `CC0`, `MIT`), in any case, with spaces or hyphens.
 *
 * @returns The licence, or `null` when the text names none of {@link TEMPLATE_LICENCES}.
 */
export function licenceOf(text: string): TemplateLicence | null {
  const key = text
    .trim()
    .toUpperCase()
    .replace(/[\s_]+/g, '-');
  const names: Record<string, TemplateLicence> = {
    'CC-BY-4.0': 'CC-BY-4.0',
    'CC-BY': 'CC-BY-4.0',
    'CC-BY4.0': 'CC-BY-4.0',
    'CC0-1.0': 'CC0-1.0',
    CC0: 'CC0-1.0',
    MIT: 'MIT',
  };
  const licence = names[key];
  return licence !== undefined && (TEMPLATE_LICENCES as readonly string[]).includes(licence)
    ? licence
    : null;
}
