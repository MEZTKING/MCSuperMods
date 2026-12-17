/**
 * A template package's entries (ADR 0161 D3): `template.json`, `elements/`, `assets/` and
 * `picture.png`, as paths to bytes. Main zips them with `@msm/exporters`' zip writer and reads
 * them back with `@msm/interop`'s archive reader; this file never sees a zip or a disk.
 *
 * Layout:
 * - `template.json`: the manifest ({@link TemplateManifest}).
 * - `elements/<id namespace>/<kind namespace>/<kind path>/<id path>.json`: one element a file,
 *   `{ data, id, kind, notes?, tags? }` with sorted keys (the project file form's body without
 *   `meta`'s dates). The path follows from the body; a file whose path does not is refused.
 * - `assets/<namespace>/<path>`: a picture, its `.png.mcmeta`, a sound, a model or an animation.
 * - `picture.png`: the card's picture, optional.
 *
 * @packageDocumentation
 */

import type {
  ContentBundle,
  ContentBundleAsset,
  ContentBundleElement,
  Json,
  ResourceLocation,
} from '@msm/plugin-api';
import { stableStringify } from '../serialise/stable-json';
import {
  elementCounts,
  FieldReader,
  holdsScripts,
  isTextAssetPath,
  KIND_ID_PATTERN,
  NAME_PLACEHOLDER,
  NAMESPACE_PLACEHOLDER,
  readTemplateManifest,
  TEMPLATE_ASSET_EXTENSIONS,
  TEMPLATE_MANIFEST_FILE,
  TEMPLATE_REFUSED_KINDS,
  TemplateFormatError,
  type TemplateManifest,
  templateManifestText,
} from './format';
import { TEMPLATE_LIMITS } from './limits';

/** One file of a template package. */
export interface TemplateEntry {
  /** Its path inside the package, `/`-separated. */
  path: string;
  /** Its bytes. */
  bytes: Uint8Array;
}

/** A package read back: the manifest, the elements and assets with placeholders, the picture. */
export interface TemplatePackage {
  manifest: TemplateManifest;
  /** Elements and assets in the order of their entries; placeholders not yet replaced. */
  bundle: ContentBundle;
  /** `picture.png`, or `null` when the package has none. */
  picture: Uint8Array | null;
}

/** The card's picture inside a package. */
export const TEMPLATE_PICTURE_FILE = 'picture.png';
/** The folder of the elements inside a package. */
export const TEMPLATE_ELEMENTS_DIR = 'elements';
/** The folder of the assets inside a package. */
export const TEMPLATE_ASSETS_DIR = 'assets';

const PACKAGE = 'The template';
const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const OGG = [0x4f, 0x67, 0x67, 0x53];
const SEGMENT = /^[a-z0-9_.-]+$/;
const ELEMENT_KEYS = ['data', 'id', 'kind', 'notes', 'tags'] as const;
const MAX_PATH = 512;
const MAX_NOTES = 20_000;
const MAX_TAGS = 64;

const startsWith = (bytes: Uint8Array, magic: readonly number[]): boolean =>
  bytes.byteLength >= magic.length && magic.every((byte, i) => bytes[i] === byte);

const byPath = (a: { path: string }, b: { path: string }): number =>
  a.path < b.path ? -1 : a.path > b.path ? 1 : 0;

/** A path segment, allowing the two placeholders a path may hold. */
function segmentOk(segment: string): boolean {
  if (segment === '' || segment === '.' || segment === '..') return false;
  const plain = segment.split(NAMESPACE_PLACEHOLDER).join('x').split(NAME_PLACEHOLDER).join('x');
  return SEGMENT.test(plain);
}

/** Whether a `/`-separated path is made of allowed segments. */
function pathOk(path: string): boolean {
  return path.length > 0 && path.length <= MAX_PATH && path.split('/').every(segmentOk);
}

/** A namespace as a template writes it: the placeholder or a plain namespace. */
function namespaceOk(namespace: string): boolean {
  return namespace === NAMESPACE_PLACEHOLDER || /^[a-z0-9_.-]+$/.test(namespace);
}

/** Splits an element id that may hold placeholders; `null` when it is not an id. */
function splitId(id: string): { namespace: string; path: string } | null {
  const colon = id.indexOf(':');
  if (colon < 0) return null;
  const namespace = id.slice(0, colon);
  const path = id.slice(colon + 1);
  if (!namespaceOk(namespace) || !pathOk(path)) return null;
  return { namespace, path };
}

/**
 * The entry path of an element in a package.
 *
 * @param element - Its id (placeholders allowed) and kind.
 * @throws {@link TemplateFormatError} when the id or kind is not one.
 */
export function templateElementPath(element: { id: string; kind: string }): string {
  const id = splitId(element.id);
  if (id === null) {
    throw new TemplateFormatError(`The element ${element.id}`, 'id', 'is not a namespace:path id');
  }
  if (!KIND_ID_PATTERN.test(element.kind)) {
    throw new TemplateFormatError(`The element ${element.id}`, 'kind', 'is not a kind id');
  }
  const [kindNamespace, kindPath] = element.kind.split(':') as [string, string];
  return `${TEMPLATE_ELEMENTS_DIR}/${id.namespace}/${kindNamespace}/${kindPath}/${id.path}.json`;
}

/**
 * The entry path of an asset in a package.
 *
 * @throws {@link TemplateFormatError} when the namespace or path is not one a template holds.
 */
export function templateAssetPath(asset: { namespace: string; path: string }): string {
  const where = `The file ${asset.namespace}/${asset.path}`;
  if (!namespaceOk(asset.namespace)) throw new TemplateFormatError(where, '', 'has no namespace');
  if (!pathOk(asset.path)) throw new TemplateFormatError(where, '', 'is not a path a mod can hold');
  if (!TEMPLATE_ASSET_EXTENSIONS.some((extension) => asset.path.endsWith(extension))) {
    throw new TemplateFormatError(where, '', 'is not a picture, a sound, a model or an animation');
  }
  return `${TEMPLATE_ASSETS_DIR}/${asset.namespace}/${asset.path}`;
}

/** What one entry path is, or `null` when a template may not hold it. */
function classify(path: string): 'manifest' | 'picture' | 'element' | 'asset' | null {
  if (path === TEMPLATE_MANIFEST_FILE) return 'manifest';
  if (path === TEMPLATE_PICTURE_FILE) return 'picture';
  if (!pathOk(path)) return null;
  const parts = path.split('/');
  if (parts[0] === TEMPLATE_ELEMENTS_DIR) {
    return parts.length >= 5 && path.endsWith('.json') ? 'element' : null;
  }
  if (parts[0] === TEMPLATE_ASSETS_DIR) {
    const rest = parts.slice(2).join('/');
    const ok =
      parts.length >= 3 &&
      namespaceOk(parts[1] as string) &&
      TEMPLATE_ASSET_EXTENSIONS.some((extension) => rest.endsWith(extension));
    return ok ? 'asset' : null;
  }
  return null;
}

/**
 * Checks a package's entry list: only `template.json`, `picture.png`, `elements/` and `assets/`
 * of the allowed types; no path twice; the limits of ADR 0161 D3 as found (2,000 entries, 16 MB
 * unzipped, 512 KB the picture); pictures that are PNG, sounds that are Ogg and text that is
 * JSON.
 *
 * @throws {@link TemplateFormatError} naming the file and the reason.
 */
export function checkTemplateEntryList(entries: readonly TemplateEntry[]): void {
  if (entries.length > TEMPLATE_LIMITS.entries) {
    throw new TemplateFormatError(PACKAGE, '', `has more than ${TEMPLATE_LIMITS.entries} files`);
  }
  const seen = new Set<string>();
  let total = 0;
  for (const entry of entries) {
    const where = `The file ${entry.path}`;
    const what = classify(entry.path);
    if (what === null) throw new TemplateFormatError(where, '', 'is not one a template may hold');
    if (seen.has(entry.path)) throw new TemplateFormatError(where, '', 'is in the template twice');
    seen.add(entry.path);
    total += entry.bytes.byteLength;
    if (what === 'picture' && entry.bytes.byteLength > TEMPLATE_LIMITS.pictureBytes) {
      throw new TemplateFormatError(
        where,
        '',
        `is larger than ${TEMPLATE_LIMITS.pictureBytes / 1024} KB`,
      );
    }
    if ((what === 'picture' || entry.path.endsWith('.png')) && !startsWith(entry.bytes, PNG)) {
      throw new TemplateFormatError(where, '', 'is not a PNG picture');
    }
    if (entry.path.endsWith('.ogg') && !startsWith(entry.bytes, OGG)) {
      throw new TemplateFormatError(where, '', 'is not an Ogg sound');
    }
  }
  if (total > TEMPLATE_LIMITS.unpackedBytes) {
    throw new TemplateFormatError(
      PACKAGE,
      '',
      `is larger than ${TEMPLATE_LIMITS.unpackedBytes / (1024 * 1024)} MB unpacked`,
    );
  }
  if (!seen.has(TEMPLATE_MANIFEST_FILE)) {
    throw new TemplateFormatError(PACKAGE, '', `has no ${TEMPLATE_MANIFEST_FILE}`);
  }
}

function jsonOf(where: string, bytes: Uint8Array): unknown {
  let text: string;
  try {
    text = decoder.decode(bytes);
  } catch {
    throw new TemplateFormatError(where, '', 'is not UTF-8 text');
  }
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new TemplateFormatError(where, '', `is not JSON (${(error as Error).message})`);
  }
}

function elementBody(element: ContentBundleElement): Json {
  const body: Record<string, Json> = { data: element.data, id: element.id, kind: element.kind };
  if (element.notes !== undefined) body.notes = element.notes;
  if (element.tags !== undefined) body.tags = [...element.tags];
  return body;
}

function readElement(path: string, bytes: Uint8Array): ContentBundleElement {
  const where = `The file ${path}`;
  const read = new FieldReader(where, '', jsonOf(where, bytes), ELEMENT_KEYS);
  const id = read.raw('id');
  if (typeof id !== 'string' || splitId(id) === null) {
    throw read.fail('id', 'must be a namespace:path id');
  }
  const kind = read.text('kind', 128, KIND_ID_PATTERN, 'must be a kind id');
  if (!read.has('data')) throw read.fail('data', 'is missing');
  const element: ContentBundleElement = {
    id: id as ResourceLocation,
    kind,
    data: read.raw('data') as Json,
  };
  if (read.has('notes')) {
    const notes = read.raw('notes');
    if (typeof notes !== 'string' || notes.length > MAX_NOTES) {
      throw read.fail('notes', `must be text of at most ${MAX_NOTES} characters`);
    }
    element.notes = notes;
  }
  if (read.has('tags')) {
    const tags = read.list('tags', MAX_TAGS);
    if (tags.some((tag) => typeof tag !== 'string')) throw read.fail('tags', 'must be texts');
    element.tags = tags as string[];
  }
  if (templateElementPath(element) !== path) {
    throw new TemplateFormatError(where, '', 'is not where its id and kind put it');
  }
  return element;
}

function checkKinds(elements: readonly ContentBundleElement[], manifest: TemplateManifest): void {
  for (const element of elements) {
    if (TEMPLATE_REFUSED_KINDS.includes(element.kind)) {
      throw new TemplateFormatError(
        `The element ${element.id}`,
        '',
        "is the mod's own settings, which a template never holds",
      );
    }
  }
  if (elements.length === 0) {
    throw new TemplateFormatError(PACKAGE, '', 'has no elements');
  }
  const counts = elementCounts(elements);
  if (stableStringify(counts) !== stableStringify(manifest.elements)) {
    throw new TemplateFormatError(
      TEMPLATE_MANIFEST_FILE,
      'elements',
      'does not count the elements the template holds',
    );
  }
  if (holdsScripts(elements) && !manifest.hasScripts) {
    throw new TemplateFormatError(
      TEMPLATE_MANIFEST_FILE,
      'hasScripts',
      'must be true: the template holds a script, a function or a rule',
    );
  }
}

/**
 * Reads a package's entries: the entry list's rule and limits, the manifest, each element (its
 * path following from its id and kind), the assets and the picture.
 *
 * @param entries - The package's files, in any order.
 * @returns The package, elements and assets in the order of their paths; placeholders kept.
 * @throws {@link TemplateFormatError} naming the file, the field and the reason.
 */
export function readTemplateEntries(entries: readonly TemplateEntry[]): TemplatePackage {
  checkTemplateEntryList(entries);
  const sorted = [...entries].sort(byPath);
  let manifest: TemplateManifest | null = null;
  let picture: Uint8Array | null = null;
  const elements: ContentBundleElement[] = [];
  const assets: ContentBundleAsset[] = [];
  for (const entry of sorted) {
    const what = classify(entry.path);
    if (what === 'manifest') {
      manifest = readTemplateManifest(jsonOf(TEMPLATE_MANIFEST_FILE, entry.bytes));
    } else if (what === 'picture') {
      picture = entry.bytes;
    } else if (what === 'element') {
      elements.push(readElement(entry.path, entry.bytes));
    } else {
      const parts = entry.path.split('/');
      const path = parts.slice(2).join('/');
      if (isTextAssetPath(path)) jsonOf(`The file ${entry.path}`, entry.bytes);
      assets.push({ namespace: parts[1] as string, path, bytes: entry.bytes });
    }
  }
  if (manifest === null) {
    throw new TemplateFormatError(PACKAGE, '', `has no ${TEMPLATE_MANIFEST_FILE}`);
  }
  checkKinds(elements, manifest);
  return { manifest, bundle: { elements, assets }, picture };
}

/**
 * The entries of a template package, sorted by path: the same bundle, manifest and picture
 * always give the same entries, byte for byte, whatever order the bundle lists them in.
 *
 * @param bundle - The elements and assets, placeholders already written (`toPlaceholders`).
 * @param manifest - The manifest; its `elements` must count the bundle's elements.
 * @param picture - The card's picture as PNG bytes, or `null`.
 * @throws {@link TemplateFormatError} when anything breaks the format or its limits.
 */
export function templateEntries(
  bundle: ContentBundle,
  manifest: TemplateManifest,
  picture: Uint8Array | null,
): TemplateEntry[] {
  const out: TemplateEntry[] = [
    { path: TEMPLATE_MANIFEST_FILE, bytes: encoder.encode(templateManifestText(manifest)) },
  ];
  for (const element of bundle.elements) {
    out.push({
      path: templateElementPath(element),
      bytes: encoder.encode(stableStringify(elementBody(element))),
    });
  }
  for (const asset of bundle.assets) {
    out.push({ path: templateAssetPath(asset), bytes: asset.bytes });
  }
  if (picture !== null) out.push({ path: TEMPLATE_PICTURE_FILE, bytes: picture });
  out.sort(byPath);
  readTemplateEntries(out);
  return out;
}
