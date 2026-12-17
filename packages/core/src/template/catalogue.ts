/**
 * The template catalogue's files (ADR 0161 D5, D6, D9), format 1, read by main, the renderer
 * and `tools/community-repo/templates/` alike:
 *
 * - `templates/<id>/template-entry.json`: one template and its listed versions
 *   ({@link TemplateCatalogueEntry}), written by the intake or its maker.
 * - `templates/<id>/<version>.msmtemplate`: a version's package; `templates/<id>/<version>.png`:
 *   its card picture, kept by the SHA-256 the version names.
 * - `templates/recalled.json`: the versions turned off ({@link TemplateRecalledFile}).
 * - `templates/index.json`: all of them in one file ({@link TemplateIndex}), built and signed by
 *   the catalogue's workflow only (`index.json.sig`, the plugins' key).
 *
 * Every shape is strict: a field this format does not name is refused, so a new optional field
 * after the catalogue opens needs a new `indexVersion` (ADR 0161 D9 as found). A version's
 * optional `bedrock` count (ADR 0163 D9; B1503) was added while the catalogue was closed, so the
 * index stays version 1. Pure: checks data, never downloads or adds anything.
 *
 * @packageDocumentation
 */

import {
  FieldReader,
  MSM_VERSION_PATTERN,
  readSharedTemplateFields,
  TEMPLATE_ID_PATTERN,
  TEMPLATE_VERSION_PATTERN,
  type TemplateEdition,
  TemplateFormatError,
  type TemplateLicence,
} from './format';
import { TEMPLATE_LIMITS } from './limits';

/** The catalogue's templates folder inside the community repository. */
export const TEMPLATES_DIR = 'templates';
/** A template's entry in its folder. */
export const TEMPLATE_ENTRY_FILE = 'template-entry.json';
/** The index of every template. */
export const TEMPLATE_INDEX_FILE = 'index.json';
/** The index's signature. */
export const TEMPLATE_INDEX_SIGNATURE_FILE = 'index.json.sig';
/** The recalled versions. */
export const TEMPLATE_RECALLED_FILE = 'recalled.json';
/** A template package's file extension on disk and in the catalogue. */
export const TEMPLATE_PACKAGE_EXTENSION = '.msmtemplate';
/** The version of `templates/index.json` this code reads. */
export const TEMPLATE_INDEX_VERSION = 1;

/** A version's package, relative to the templates folder: `<id>/<version>.msmtemplate`. */
export function templatePackageFile(id: string, version: string): string {
  return `${id}/${version}${TEMPLATE_PACKAGE_EXTENSION}`;
}

/** A version's card picture, relative to the templates folder: `<id>/<version>.png`. */
export function templatePictureFile(id: string, version: string): string {
  return `${id}/${version}.png`;
}

/** The re-check's mark on a version (ADR 0161 D9 as found): set when it last ran. */
export interface TemplateCheckedMark {
  /** The MCSuperMods version it was checked against. */
  msm: string;
  /** Whether the template still works with it. */
  works: boolean;
}

/**
 * How many of a version's things Export for Bedrock's plan leaves out (ADR 0163 D9; B1503):
 * written by the community tools' index builder from the plan over the package's things, so a
 * card can say "On Bedrock, <n> of its <m> things are left out." without reading the package.
 */
export interface TemplateBedrockCount {
  /** The things the plan leaves out. */
  leftOut: number;
  /** Every thing the template holds: the sum of its `elements`. */
  total: number;
}

/** One listed version of a template. */
export interface TemplateCatalogueVersion {
  /** The template's version, semver. */
  version: string;
  /** The package, {@link templatePackageFile}. */
  file: string;
  /** The package's SHA-256, 64 lower-case hex characters. */
  sha256: string;
  /** The package's size in bytes. */
  size: number;
  /** When it was listed, `YYYY-MM-DD`. */
  date: string;
  /** The MCSuperMods version it was saved with. */
  madeWith: string;
  /** The target ids it was checked on. */
  targets: string[];
  /** Where it works. */
  editions: TemplateEdition[];
  /** The plugins it needs: id to range. */
  plugins: Record<string, string>;
  /** Its elements: kind to count. */
  elements: Record<string, number>;
  /** Whether it holds a script, a function or a rule. */
  hasScripts: boolean;
  /** Its licence. */
  licence: TemplateLicence;
  /** What changed, in plain words. */
  changelog: string;
  /** The SHA-256 of its card picture ({@link templatePictureFile}). */
  picture: string;
  /** The re-check's mark, when it has run on this version. */
  checked?: TemplateCheckedMark;
  /** How many of its things Bedrock leaves out, when the index builder planned it. */
  bedrock?: TemplateBedrockCount;
}

/** `templates/<id>/template-entry.json`. */
export interface TemplateCatalogueEntry {
  /** Always 1. */
  formatVersion: 1;
  /** `<author>.<name>`, the folder's name. */
  id: string;
  /** Its title. */
  title: string;
  /** One plain sentence. */
  description: string;
  /** Its group, in plain words. */
  category: string;
  /** Who made it, as they want to be named. */
  author: string;
  /** The GitHub account that first shared it; only it (or a maintainer) may add versions. */
  owner: string;
  /** The issue where people talk about it (**Talk about it**), `https:`. */
  talk?: string;
  /** Its versions, in any order. */
  versions: TemplateCatalogueVersion[];
}

/** One recalled version. */
export interface TemplateRecalledVersion {
  /** The template's id. */
  id: string;
  /** The version, or `*` for every version. */
  version: string;
  /** Why, in plain words; the app shows it. */
  reason: string;
  /** When, `YYYY-MM-DD`. */
  date: string;
  /** An `https:` page that says more. */
  note?: string;
}

/** `templates/recalled.json`. */
export interface TemplateRecalledFile {
  formatVersion: 1;
  recalled: TemplateRecalledVersion[];
}

/** One template in the index: its entry without the owner, versions newest first. */
export interface TemplateIndexEntry {
  id: string;
  title: string;
  description: string;
  category: string;
  author: string;
  talk?: string;
  versions: TemplateCatalogueVersion[];
}

/** `templates/index.json`. */
export interface TemplateIndex {
  /** Always {@link TEMPLATE_INDEX_VERSION}. */
  indexVersion: 1;
  /** Every template, by id. */
  templates: TemplateIndexEntry[];
  /** Every recalled version. */
  recalled: TemplateRecalledVersion[];
  /** The newest date in it, `null` when empty. */
  updated: string | null;
}

/** The fields of each file, for the schemas and the tests. */
export const TEMPLATE_CATALOGUE_KEYS = /* @__PURE__ */ Object.freeze({
  version: [
    'bedrock',
    'changelog',
    'checked',
    'date',
    'editions',
    'elements',
    'file',
    'hasScripts',
    'licence',
    'madeWith',
    'picture',
    'plugins',
    'sha256',
    'size',
    'targets',
    'version',
  ] as const,
  checked: ['msm', 'works'] as const,
  bedrock: ['leftOut', 'total'] as const,
  entry: [
    '$schema',
    'author',
    'category',
    'description',
    'formatVersion',
    'id',
    'owner',
    'talk',
    'title',
    'versions',
  ] as const,
  indexEntry: ['author', 'category', 'description', 'id', 'talk', 'title', 'versions'] as const,
  recall: ['date', 'id', 'note', 'reason', 'version'] as const,
  recalledFile: ['formatVersion', 'recalled'] as const,
  index: ['indexVersion', 'recalled', 'templates', 'updated'] as const,
});

const SHA256 = /^[0-9a-f]{64}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const GITHUB_LOGIN = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;

/** Whether a date is a real `YYYY-MM-DD`. */
export function isCatalogueDate(text: string): boolean {
  if (!DATE.test(text)) return false;
  const date = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === text;
}

/** Whether `url` is an `https:` address with a host name (no address literal, no credentials). */
export function isCatalogueUrl(url: string): boolean {
  if (url.length > TEMPLATE_LIMITS.url) return false;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:' || parsed.username !== '' || parsed.password !== '') {
    return false;
  }
  const host = parsed.hostname;
  return host.includes('.') && !/^[\d.]+$/.test(host) && !host.startsWith('[');
}

/**
 * Parses a catalogue file's text, naming it when it is not JSON or too large.
 *
 * @throws {@link TemplateFormatError}
 */
export function parseCatalogueJson(where: string, text: string, maxBytes?: number): unknown {
  if (maxBytes !== undefined && new TextEncoder().encode(text).byteLength > maxBytes) {
    throw new TemplateFormatError(where, '', `is larger than ${maxBytes} bytes`);
  }
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new TemplateFormatError(where, '', `is not JSON (${(error as Error).message})`);
  }
}

function readDate(read: FieldReader, field: string): string {
  const date = read.text(field, 10, DATE, 'must be a date, YYYY-MM-DD');
  if (!isCatalogueDate(date)) throw read.fail(field, 'must be a real date, YYYY-MM-DD');
  return date;
}

function readUrl(read: FieldReader, field: string): string | undefined {
  if (!read.has(field)) return undefined;
  const url = read.text(field, TEMPLATE_LIMITS.url);
  if (!isCatalogueUrl(url)) throw read.fail(field, 'must be an https: address with a host name');
  return url;
}

function readChecked(where: string, prefix: string, value: unknown): TemplateCheckedMark {
  const read = new FieldReader(where, prefix, value, TEMPLATE_CATALOGUE_KEYS.checked);
  return {
    msm: read.text(
      'msm',
      TEMPLATE_LIMITS.shortText,
      MSM_VERSION_PATTERN,
      'must be an MCSuperMods version such as 1.5.41',
    ),
    works: read.boolean('works'),
  };
}

function readBedrock(
  where: string,
  prefix: string,
  value: unknown,
  version: Pick<TemplateCatalogueVersion, 'elements' | 'editions'>,
): TemplateBedrockCount {
  const read = new FieldReader(where, prefix, value, TEMPLATE_CATALOGUE_KEYS.bedrock);
  const things = Object.values(version.elements).reduce((sum, count) => sum + count, 0);
  const total = read.integer('total', 1, TEMPLATE_LIMITS.entries);
  if (total !== things) {
    throw read.fail('total', `must be ${things}, the things its elements count`);
  }
  const leftOut = read.integer('leftOut', 0, total);
  if (leftOut > 0 && version.editions.includes('bedrock')) {
    throw read.fail('leftOut', 'must be 0 for a template that works on Bedrock');
  }
  return { leftOut, total };
}

function readVersion(where: string, prefix: string, id: string, value: unknown) {
  const read = new FieldReader(where, prefix, value, TEMPLATE_CATALOGUE_KEYS.version);
  const version = read.text(
    'version',
    TEMPLATE_LIMITS.shortText,
    TEMPLATE_VERSION_PATTERN,
    'must be a version such as 1.0.0',
  );
  const file = read.text('file', TEMPLATE_LIMITS.url);
  if (file !== templatePackageFile(id, version)) {
    throw read.fail('file', `must be ${templatePackageFile(id, version)}`);
  }
  const shared = readSharedTemplateFields(read);
  const out: TemplateCatalogueVersion = {
    version,
    file,
    sha256: read.text('sha256', 64, SHA256, 'must be 64 lower-case hex characters'),
    size: read.integer('size', 1, TEMPLATE_LIMITS.packageBytes),
    date: readDate(read, 'date'),
    madeWith: shared.madeWith,
    targets: shared.targets,
    editions: shared.editions,
    plugins: shared.plugins,
    elements: shared.elements,
    hasScripts: shared.hasScripts,
    licence: shared.licence,
    changelog: read.paragraph('changelog', TEMPLATE_LIMITS.changelog),
    picture: read.text('picture', 64, SHA256, 'must be 64 lower-case hex characters'),
  };
  if (read.has('checked'))
    out.checked = readChecked(where, `${prefix}.checked`, read.raw('checked'));
  if (read.has('bedrock'))
    out.bedrock = readBedrock(where, `${prefix}.bedrock`, read.raw('bedrock'), out);
  return out;
}

function readVersions(read: FieldReader, where: string, id: string): TemplateCatalogueVersion[] {
  const versions = read
    .list('versions', TEMPLATE_LIMITS.versions)
    .map((item, i) => readVersion(where, `versions[${i}]`, id, item));
  if (versions.length === 0) throw read.fail('versions', 'must list at least one version');
  const seen = new Set<string>();
  for (const version of versions) {
    if (seen.has(version.version)) throw read.fail('versions', `lists ${version.version} twice`);
    seen.add(version.version);
  }
  return versions;
}

function readHead(read: FieldReader): Omit<TemplateIndexEntry, 'versions' | 'talk'> {
  return {
    id: read.text(
      'id',
      81,
      TEMPLATE_ID_PATTERN,
      'must be <author>.<name> in lower case letters, digits, _ and -',
    ),
    title: read.text('title', TEMPLATE_LIMITS.title),
    description: read.text('description', TEMPLATE_LIMITS.description),
    category: read.text('category', TEMPLATE_LIMITS.category),
    author: read.text('author', TEMPLATE_LIMITS.author),
  };
}

/**
 * Reads and checks one `template-entry.json`.
 *
 * @param value - The parsed file.
 * @param where - Its path, for messages.
 * @throws {@link TemplateFormatError} naming the field and the reason.
 */
export function readTemplateCatalogueEntry(
  value: unknown,
  where: string = TEMPLATE_ENTRY_FILE,
): TemplateCatalogueEntry {
  const read = new FieldReader(where, '', value, TEMPLATE_CATALOGUE_KEYS.entry);
  read.version('formatVersion');
  if (read.has('$schema')) read.text('$schema', TEMPLATE_LIMITS.url);
  const head = readHead(read);
  const owner = read.text('owner', 39, GITHUB_LOGIN, 'must be a GitHub account name');
  const talk = readUrl(read, 'talk');
  const out: TemplateCatalogueEntry = {
    formatVersion: 1,
    ...head,
    owner,
    versions: readVersions(read, where, head.id),
  };
  if (talk !== undefined) out.talk = talk;
  return out;
}

function readRecall(where: string, prefix: string, value: unknown): TemplateRecalledVersion {
  const read = new FieldReader(where, prefix, value, TEMPLATE_CATALOGUE_KEYS.recall);
  const version = read.text('version', TEMPLATE_LIMITS.shortText);
  if (version !== '*' && !TEMPLATE_VERSION_PATTERN.test(version)) {
    throw read.fail('version', 'must be a version or * for every version');
  }
  const out: TemplateRecalledVersion = {
    id: read.text('id', 81, TEMPLATE_ID_PATTERN, 'must be <author>.<name>'),
    version,
    reason: read.paragraph('reason', TEMPLATE_LIMITS.reason),
    date: readDate(read, 'date'),
  };
  const note = readUrl(read, 'note');
  if (note !== undefined) out.note = note;
  return out;
}

function readRecalls(read: FieldReader, where: string): TemplateRecalledVersion[] {
  const recalled = read
    .list('recalled', TEMPLATE_LIMITS.recalled)
    .map((item, i) => readRecall(where, `recalled[${i}]`, item));
  const seen = new Set<string>();
  for (const line of recalled) {
    const key = `${line.id}@${line.version}`;
    if (seen.has(key)) throw read.fail('recalled', `recalls ${key} twice`);
    seen.add(key);
  }
  return recalled;
}

/**
 * Reads and checks `templates/recalled.json`.
 *
 * @throws {@link TemplateFormatError} naming the field and the reason.
 */
export function readTemplateRecalled(
  value: unknown,
  where = `${TEMPLATES_DIR}/${TEMPLATE_RECALLED_FILE}`,
): TemplateRecalledFile {
  const read = new FieldReader(where, '', value, TEMPLATE_CATALOGUE_KEYS.recalledFile);
  read.version('formatVersion');
  return { formatVersion: 1, recalled: readRecalls(read, where) };
}

/**
 * Reads and checks `templates/index.json`. Strict at every level: a field this format does not
 * name is refused; the optional `checked` and `bedrock` of a version are read, and an index
 * without them reads as before.
 *
 * @param value - The parsed index (its signature checked by the caller first).
 * @throws {@link TemplateFormatError} naming the field and the reason.
 */
export function readTemplateIndex(
  value: unknown,
  where = `${TEMPLATES_DIR}/${TEMPLATE_INDEX_FILE}`,
): TemplateIndex {
  const read = new FieldReader(where, '', value, TEMPLATE_CATALOGUE_KEYS.index);
  if (read.raw('indexVersion') !== TEMPLATE_INDEX_VERSION) {
    throw read.fail('indexVersion', 'must be 1; this app reads version 1 of the index');
  }
  const templates = read
    .list('templates', TEMPLATE_LIMITS.indexTemplates)
    .map((item, i): TemplateIndexEntry => {
      const prefix = `templates[${i}]`;
      const line = new FieldReader(where, prefix, item, TEMPLATE_CATALOGUE_KEYS.indexEntry);
      const head = readHead(line);
      const talk = readUrl(line, 'talk');
      const out: TemplateIndexEntry = {
        ...head,
        versions: line
          .list('versions', TEMPLATE_LIMITS.versions)
          .map((version, j) => readVersion(where, `${prefix}.versions[${j}]`, head.id, version)),
      };
      if (out.versions.length === 0) throw line.fail('versions', 'must list at least one version');
      if (new Set(out.versions.map((version) => version.version)).size !== out.versions.length) {
        throw line.fail('versions', 'lists a version twice');
      }
      if (talk !== undefined) out.talk = talk;
      return out;
    });
  const ids = new Set<string>();
  for (const template of templates) {
    if (ids.has(template.id)) throw read.fail('templates', `lists ${template.id} twice`);
    ids.add(template.id);
  }
  const updated = read.raw('updated');
  if (updated !== null && (typeof updated !== 'string' || !isCatalogueDate(updated))) {
    throw read.fail('updated', 'must be a date, YYYY-MM-DD, or null');
  }
  return {
    indexVersion: 1,
    templates,
    recalled: readRecalls(read, where),
    updated: updated as string | null,
  };
}
