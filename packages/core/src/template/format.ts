/**
 * `template.json`, format 1: the manifest of a shareable template (ADR 0161 D3). A template is
 * data only: a manifest, its elements in the project file form with placeholders, the assets
 * they use and a picture. This file holds the manifest, the field reader every template file
 * shares and the error that names the field and the reason.
 *
 * Pure: no file system, no zip. Imported through the subpath `@msm/core/template` only, never
 * through `@msm/core`'s index, so it stays out of the app's first paint.
 *
 * @packageDocumentation
 */

import type { Json } from '@msm/plugin-api';
import { stableStringify } from '../serialise/stable-json';
import { TEMPLATE_LIMITS } from './limits';

/** The version of `template.json` this code reads and writes. */
export const TEMPLATE_FORMAT_VERSION = 1;

/** The manifest's file name inside a package. */
export const TEMPLATE_MANIFEST_FILE = 'template.json';

/** The licences a template may carry (ADR 0161 D7): CC BY 4.0 is the default. */
export const TEMPLATE_LICENCES = ['CC-BY-4.0', 'CC0-1.0', 'MIT'] as const;

/** One of {@link TEMPLATE_LICENCES}. */
export type TemplateLicence = (typeof TEMPLATE_LICENCES)[number];

/** The editions a template works on, in this order (ADR 0160's marks). */
export const TEMPLATE_EDITIONS = ['java', 'bedrock'] as const;

/** One of {@link TEMPLATE_EDITIONS}. */
export type TemplateEdition = (typeof TEMPLATE_EDITIONS)[number];

/**
 * The kinds that make a template "Has scripts" (ADR 0161 D3: a script, a function or a rule).
 * A manifest that says `hasScripts: false` while holding one is refused.
 */
export const TEMPLATE_SCRIPT_KINDS: readonly string[] = /* @__PURE__ */ Object.freeze([
  'minecraft:function',
  'msm:rules',
  'msm:script',
]);

/** The pack metadata kinds a template never holds (ADR 0161 D3 as found): the mod's own. */
export const TEMPLATE_REFUSED_KINDS: readonly string[] = /* @__PURE__ */ Object.freeze([
  'minecraft:pack_mcmeta',
  'msm:mod',
]);

/** `template.json`. Keys are written sorted; lists are written in one order. */
export interface TemplateManifest {
  /** Always {@link TEMPLATE_FORMAT_VERSION}. */
  formatVersion: 1;
  /** `<author>.<name>`, lower case: the catalogue's folder name. */
  id: string;
  /** Its title, shown on the card. */
  title: string;
  /** One plain sentence about it. */
  description: string;
  /** The Add dialog's group, in plain words. */
  category: string;
  /** Its version, semver such as `1.0.0`. */
  version: string;
  /** Who made it, as they want to be named (written into the mod's Credit for CC BY). */
  author: string;
  /** One of {@link TEMPLATE_LICENCES}. */
  licence: TemplateLicence;
  /** The MCSuperMods version it was saved with. */
  madeWith: string;
  /** The target ids it was checked on, sorted. */
  targets: string[];
  /** Where it works, in the order of {@link TEMPLATE_EDITIONS}. */
  editions: TemplateEdition[];
  /** The plugins it needs: plugin id to version range. */
  plugins: Record<string, string>;
  /** Its elements: kind to count, for the card's What it adds. */
  elements: Record<string, number>;
  /** Whether any element is a script, a function or a rule. */
  hasScripts: boolean;
}

/** A template file that is not as its format says: names the file, the field and the reason. */
export class TemplateFormatError extends Error {
  /** The file (or the part of the package) that is wrong. */
  readonly where: string;
  /** The field that is wrong, or `''` when the whole file is. */
  readonly field: string;
  /** Why, in plain words, without a full stop. */
  readonly reason: string;

  /**
   * @param where - The file, for example `template.json`.
   * @param field - The field, for example `versions[0].sha256`, or `''` for the whole file.
   * @param reason - Why, in plain words.
   */
  constructor(where: string, field: string, reason: string) {
    super(field === '' ? `${where} ${reason}.` : `${where}: "${field}" ${reason}.`);
    this.name = 'TemplateFormatError';
    this.where = where;
    this.field = field;
    this.reason = reason;
  }
}

// ---- The field reader --------------------------------------------------------------------------

/** Whether a value is a plain JSON object. */
export const isJsonObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Whether text holds a control character; `allowLines` lets tabs and line breaks through. */
function hasControl(text: string, allowLines: boolean): boolean {
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (allowLines && (code === 9 || code === 10 || code === 13)) continue;
    if (code < 32 || code === 127) return true;
  }
  return false;
}

/** Semver without build metadata, as a template's and a catalogue version's `version`. */
export const TEMPLATE_VERSION_PATTERN =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?$/;
/** An MCSuperMods version (semver, build metadata allowed). */
export const MSM_VERSION_PATTERN =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
/** `<author>.<name>`, lower case. */
export const TEMPLATE_ID_PATTERN = /^[a-z0-9][a-z0-9_-]{0,39}\.[a-z0-9][a-z0-9_-]{0,39}$/;
/** A target id as a project names it. */
const TARGET_ID = /^[a-z0-9][a-z0-9._-]*$/;
/** A plugin id, as the plugin catalogue reads it. */
const PLUGIN_ID = /^[a-z][a-z0-9.-]*[a-z0-9]$/;
/** A plugin version range, as a plugin's `apiVersion`. */
const PLUGIN_RANGE = /^[0-9A-Za-z.*^~<>=|+ -]+$/;
/** An element kind id. */
export const KIND_ID_PATTERN = /^[a-z0-9_.-]+:[a-z0-9_./-]+$/;

/**
 * Reads the fields of one object, refusing any it does not know (every template shape is
 * strict: a field this format does not name is refused, never ignored).
 */
export class FieldReader {
  private readonly where: string;
  private readonly prefix: string;
  private readonly object: Record<string, unknown>;

  /**
   * @param where - The file, for messages.
   * @param prefix - The object's own path in the file (`versions[0]`), or `''`.
   * @param value - The object.
   * @param keys - The fields it may hold.
   */
  constructor(where: string, prefix: string, value: unknown, keys: readonly string[]) {
    this.where = where;
    this.prefix = prefix;
    if (!isJsonObject(value)) {
      throw new TemplateFormatError(where, prefix, 'must be an object');
    }
    this.object = value;
    for (const key of Object.keys(value)) {
      if (!keys.includes(key)) throw this.fail(key, 'is not a field this format knows');
    }
  }

  /** The error for one of this object's fields. */
  fail(field: string, reason: string): TemplateFormatError {
    return new TemplateFormatError(
      this.where,
      this.prefix === '' ? field : `${this.prefix}.${field}`,
      reason,
    );
  }

  /** Whether the object holds the field. */
  has(field: string): boolean {
    return this.object[field] !== undefined;
  }

  /** The raw value of a field. */
  raw(field: string): unknown {
    return this.object[field];
  }

  /** One line of text: trimmed, not empty, no control characters, at most `max` characters. */
  text(field: string, max: number, pattern?: RegExp, patternReason?: string): string {
    const value = this.object[field];
    if (typeof value !== 'string') throw this.fail(field, 'must be text');
    if (value === '') throw this.fail(field, 'must not be empty');
    if (value.trim() !== value) throw this.fail(field, 'must not start or end with spaces');
    if (hasControl(value, false))
      throw this.fail(field, 'must be one line without control characters');
    if (value.length > max) throw this.fail(field, `must be at most ${max} characters`);
    if (pattern !== undefined && !pattern.test(value)) {
      throw this.fail(field, patternReason ?? `does not match ${String(pattern)}`);
    }
    return value;
  }

  /** Text that may run over several lines (a changelog). */
  paragraph(field: string, max: number): string {
    const value = this.object[field];
    if (typeof value !== 'string') throw this.fail(field, 'must be text');
    if (value.trim() === '') throw this.fail(field, 'must not be empty');
    if (value.length > max) throw this.fail(field, `must be at most ${max} characters`);
    if (hasControl(value, true)) {
      throw this.fail(field, 'must not hold control characters');
    }
    return value;
  }

  /** A whole number from `min` to `max`. */
  integer(field: string, min: number, max: number): number {
    const value = this.object[field];
    if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
      throw this.fail(field, `must be a whole number from ${min} to ${max}`);
    }
    return value;
  }

  /** `true` or `false`. */
  boolean(field: string): boolean {
    const value = this.object[field];
    if (typeof value !== 'boolean') throw this.fail(field, 'must be true or false');
    return value;
  }

  /** A list of at most `max` items. */
  list(field: string, max: number): unknown[] {
    const value = this.object[field];
    if (!Array.isArray(value)) throw this.fail(field, 'must be a list');
    if (value.length > max) throw this.fail(field, `must hold at most ${max} items`);
    return value;
  }

  /** A list of distinct texts, each matching `pattern`. */
  texts(field: string, max: number, pattern: RegExp, min = 0): string[] {
    const list = this.list(field, max);
    if (list.length < min) throw this.fail(field, `must hold at least ${min} item`);
    const out: string[] = [];
    for (const item of list) {
      if (typeof item !== 'string' || !pattern.test(item)) {
        throw this.fail(field, `holds ${JSON.stringify(item)}, which is not allowed`);
      }
      if (out.includes(item)) throw this.fail(field, `holds ${item} twice`);
      out.push(item);
    }
    return out;
  }

  /** Must be exactly `1`. */
  version(field: string): 1 {
    if (this.object[field] !== 1) throw this.fail(field, 'must be 1; this is format 1');
    return 1;
  }
}

// ---- The manifest's parts ----------------------------------------------------------------------

function readLicence(read: FieldReader, field: string): TemplateLicence {
  const licence = read.text(field, 20);
  if (!(TEMPLATE_LICENCES as readonly string[]).includes(licence)) {
    throw read.fail(field, `must be one of ${TEMPLATE_LICENCES.join(', ')}`);
  }
  return licence as TemplateLicence;
}

function readTargets(read: FieldReader, field: string): string[] {
  return read
    .texts(field, TEMPLATE_LIMITS.targets, TARGET_ID, 1)
    .map((id) => {
      if (id.length > TEMPLATE_LIMITS.shortText) throw read.fail(field, `holds ${id}, too long`);
      return id;
    })
    .sort();
}

function readEditions(read: FieldReader, field: string): TemplateEdition[] {
  const editions = read.texts(field, TEMPLATE_EDITIONS.length, /^(java|bedrock)$/, 1);
  return TEMPLATE_EDITIONS.filter((edition) => editions.includes(edition));
}

function readPlugins(read: FieldReader, field: string): Record<string, string> {
  const value = read.raw(field);
  if (!isJsonObject(value)) throw read.fail(field, 'must name each plugin with a version range');
  const ids = Object.keys(value).sort();
  if (ids.length > TEMPLATE_LIMITS.plugins) {
    throw read.fail(field, `must name at most ${TEMPLATE_LIMITS.plugins} plugins`);
  }
  const out: Record<string, string> = {};
  for (const id of ids) {
    if (!PLUGIN_ID.test(id) || id.length > TEMPLATE_LIMITS.shortText) {
      throw read.fail(`${field}.${id}`, 'is not a plugin id');
    }
    const range = value[id];
    if (
      typeof range !== 'string' ||
      range.trim() !== range ||
      range === '' ||
      range.length > TEMPLATE_LIMITS.shortText ||
      !PLUGIN_RANGE.test(range)
    ) {
      throw read.fail(`${field}.${id}`, 'must be a version range such as ^1.0.0');
    }
    out[id] = range;
  }
  return out;
}

function readCounts(read: FieldReader, field: string): Record<string, number> {
  const value = read.raw(field);
  if (!isJsonObject(value)) throw read.fail(field, 'must count the elements of each kind');
  const kinds = Object.keys(value).sort();
  if (kinds.length === 0) throw read.fail(field, 'must count at least one element');
  const out: Record<string, number> = {};
  for (const kind of kinds) {
    if (!KIND_ID_PATTERN.test(kind)) throw read.fail(`${field}.${kind}`, 'is not a kind id');
    if (TEMPLATE_REFUSED_KINDS.includes(kind)) {
      throw read.fail(
        `${field}.${kind}`,
        "is the mod's own settings, which a template never holds",
      );
    }
    const count = value[kind];
    if (
      typeof count !== 'number' ||
      !Number.isInteger(count) ||
      count < 1 ||
      count > TEMPLATE_LIMITS.entries
    ) {
      throw read.fail(
        `${field}.${kind}`,
        `must be a whole number from 1 to ${TEMPLATE_LIMITS.entries}`,
      );
    }
    out[kind] = count;
  }
  return out;
}

/** The fields of the manifest, for the schemas and the tests. */
export const TEMPLATE_MANIFEST_KEYS = /* @__PURE__ */ Object.freeze([
  'author',
  'category',
  'description',
  'editions',
  'elements',
  'formatVersion',
  'hasScripts',
  'id',
  'licence',
  'madeWith',
  'plugins',
  'targets',
  'title',
  'version',
] as const);

/** Reads the fields a template's manifest and its catalogue entry's version share. */
export function readSharedTemplateFields(read: FieldReader): {
  madeWith: string;
  targets: string[];
  editions: TemplateEdition[];
  plugins: Record<string, string>;
  elements: Record<string, number>;
  hasScripts: boolean;
  licence: TemplateLicence;
} {
  return {
    madeWith: read.text(
      'madeWith',
      TEMPLATE_LIMITS.shortText,
      MSM_VERSION_PATTERN,
      'must be an MCSuperMods version such as 1.5.41',
    ),
    targets: readTargets(read, 'targets'),
    editions: readEditions(read, 'editions'),
    plugins: readPlugins(read, 'plugins'),
    elements: readCounts(read, 'elements'),
    hasScripts: read.boolean('hasScripts'),
    licence: readLicence(read, 'licence'),
  };
}

/**
 * Reads and checks a manifest.
 *
 * @param value - The parsed `template.json`.
 * @param where - The file's name, for messages.
 * @returns The manifest with its lists in one order.
 * @throws {@link TemplateFormatError} naming the field and the reason.
 */
export function readTemplateManifest(
  value: unknown,
  where: string = TEMPLATE_MANIFEST_FILE,
): TemplateManifest {
  const read = new FieldReader(where, '', value, TEMPLATE_MANIFEST_KEYS);
  read.version('formatVersion');
  const shared = readSharedTemplateFields(read);
  return {
    formatVersion: 1,
    id: read.text(
      'id',
      81,
      TEMPLATE_ID_PATTERN,
      'must be <author>.<name> in lower case letters, digits, _ and -',
    ),
    title: read.text('title', TEMPLATE_LIMITS.title),
    description: read.text('description', TEMPLATE_LIMITS.description),
    category: read.text('category', TEMPLATE_LIMITS.category),
    version: read.text(
      'version',
      TEMPLATE_LIMITS.shortText,
      TEMPLATE_VERSION_PATTERN,
      'must be a version such as 1.0.0',
    ),
    author: read.text('author', TEMPLATE_LIMITS.author),
    licence: shared.licence,
    madeWith: shared.madeWith,
    targets: shared.targets,
    editions: shared.editions,
    plugins: shared.plugins,
    elements: shared.elements,
    hasScripts: shared.hasScripts,
  };
}

/**
 * The text of `template.json`: the manifest checked, keys sorted, two spaces, a final newline.
 *
 * @throws {@link TemplateFormatError} when the manifest is not valid.
 */
export function templateManifestText(manifest: TemplateManifest): string {
  return stableStringify(readTemplateManifest(manifest) as unknown as Json);
}

/** The kinds and counts of some elements, sorted by kind (a manifest's `elements`). */
export function elementCounts(elements: readonly { kind: string }[]): Record<string, number> {
  const counts = new Map<string, number>();
  for (const element of elements) counts.set(element.kind, (counts.get(element.kind) ?? 0) + 1);
  const out: Record<string, number> = {};
  for (const kind of [...counts.keys()].sort()) out[kind] = counts.get(kind) as number;
  return out;
}

/** Whether any element is a script, a function or a rule ({@link TEMPLATE_SCRIPT_KINDS}). */
export function holdsScripts(elements: readonly { kind: string }[]): boolean {
  return elements.some((element) => TEMPLATE_SCRIPT_KINDS.includes(element.kind));
}

// ---- Placeholders and asset types --------------------------------------------------------------

/** The mod's namespace in a template (ADR 0161 D3). */
export const NAMESPACE_PLACEHOLDER = '{{namespace}}';
/** The template's base name inside the mod's own ids, keys and asset paths. */
export const NAME_PLACEHOLDER = '{{name}}';
/** The base name in title case, for the display name ("Ruby Ore"). */
export const DISPLAY_NAME_PLACEHOLDER = '{{Name}}';

/** Any of the three placeholders. */
export const PLACEHOLDER_PATTERN = /\{\{(?:namespace|name|Name)\}\}/;

/** The asset files a template may hold: pictures, their sidecars, sounds, models, animations. */
export const TEMPLATE_ASSET_EXTENSIONS = /* @__PURE__ */ Object.freeze([
  '.png',
  '.png.mcmeta',
  '.ogg',
  '.json',
]);

/** Whether an asset is text that takes placeholders (`.mcmeta`, model and animation `.json`). */
export function isTextAssetPath(path: string): boolean {
  return path.endsWith('.json') || path.endsWith('.mcmeta');
}
