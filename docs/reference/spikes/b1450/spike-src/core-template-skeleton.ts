/**
 * B1450 scratch (KQ13): a skeleton of `@msm/core/template` with the size of what B1454 will
 * write (manifest, entry rules, placeholders by the rule KQ6 found, limits, the catalogue's entry
 * and index shapes checked by hand), bundled with esbuild to measure its minified bytes. Not
 * built, linted or shipped.
 */

export const TEMPLATE_FORMAT_VERSION = 1;
export const TEMPLATE_LIMITS = Object.freeze({
  packageBytes: 5 * 1024 * 1024,
  unpackedBytes: 16 * 1024 * 1024,
  pictureBytes: 512 * 1024,
  entries: 2000,
  elements: 500,
  title: 80,
  description: 200,
  changelog: 4000,
});
export const TEMPLATE_LICENCES = ['CC-BY-4.0', 'CC0-1.0', 'MIT'] as const;
export const TEMPLATE_EDITIONS = ['java', 'bedrock'] as const;
const ID = /^[a-z0-9_-]{1,40}\.[a-z0-9_-]{1,40}$/;
const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?$/;
const ENTRY = /^(template\.json|picture\.png|elements\/[a-z0-9_.\-/{}]+\.json|assets\/[a-z0-9_.\-/{}]+\.(png|png\.mcmeta|ogg|json))$/;
export const NAMESPACE = '{{namespace}}';
export const NAME = '{{name}}';
export const DISPLAY_NAME = '{{Name}}';

export interface TemplateManifest {
  formatVersion: 1;
  id: string;
  title: string;
  description: string;
  category: string;
  version: string;
  author: string;
  licence: (typeof TEMPLATE_LICENCES)[number];
  madeWith: string;
  targets: string[];
  editions: (typeof TEMPLATE_EDITIONS)[number][];
  plugins: Record<string, string>;
  elements: Record<string, number>;
  hasScripts: boolean;
}

export class TemplateFormatError extends Error {
  constructor(where: string, what: string) {
    super(`${where} ${what}.`);
    this.name = 'TemplateFormatError';
  }
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
function text(o: Obj, key: string, max: number, where: string): string {
  const v = o[key];
  if (typeof v !== 'string' || v.trim() === '' || v.length > max) {
    throw new TemplateFormatError(`${where}'s ${key}`, `must be text of 1 to ${max} characters`);
  }
  return v;
}
function only(o: Obj, keys: readonly string[], where: string): void {
  for (const k of Object.keys(o)) if (!keys.includes(k)) throw new TemplateFormatError(`${where}'s ${k}`, 'is not a field this format knows');
}
function strings(o: Obj, key: string, where: string, allowed?: readonly string[]): string[] {
  const v = o[key];
  if (!Array.isArray(v) || v.some((x) => typeof x !== 'string' || (allowed !== undefined && !allowed.includes(x)))) {
    throw new TemplateFormatError(`${where}'s ${key}`, 'must be a list of names');
  }
  return [...(v as string[])].sort();
}

const KEYS = ['author', 'category', 'description', 'editions', 'elements', 'formatVersion', 'hasScripts', 'id', 'licence', 'madeWith', 'plugins', 'targets', 'title', 'version'];
export function readManifest(json: unknown): TemplateManifest {
  const where = 'template.json';
  if (!isObj(json)) throw new TemplateFormatError(where, 'must be an object');
  only(json, KEYS, where);
  if (json.formatVersion !== TEMPLATE_FORMAT_VERSION) throw new TemplateFormatError(`${where}'s formatVersion`, 'is not 1');
  const id = text(json, 'id', 81, where);
  if (!ID.test(id)) throw new TemplateFormatError(`${where}'s id`, 'must be <author>.<name> in lower case');
  const version = text(json, 'version', 64, where);
  if (!SEMVER.test(version)) throw new TemplateFormatError(`${where}'s version`, 'must be a version such as 1.0.0');
  const licence = text(json, 'licence', 20, where);
  if (!(TEMPLATE_LICENCES as readonly string[]).includes(licence)) throw new TemplateFormatError(`${where}'s licence`, 'must be CC-BY-4.0, CC0-1.0 or MIT');
  if (typeof json.hasScripts !== 'boolean') throw new TemplateFormatError(`${where}'s hasScripts`, 'must be true or false');
  const counts = json.elements;
  if (!isObj(counts) || Object.values(counts).some((n) => !Number.isInteger(n) || (n as number) < 1)) throw new TemplateFormatError(`${where}'s elements`, 'must count each kind');
  const plugins = json.plugins;
  if (!isObj(plugins) || Object.values(plugins).some((r) => typeof r !== 'string')) throw new TemplateFormatError(`${where}'s plugins`, 'must name each plugin with a range');
  return {
    formatVersion: 1,
    id,
    title: text(json, 'title', TEMPLATE_LIMITS.title, where),
    description: text(json, 'description', TEMPLATE_LIMITS.description, where),
    category: text(json, 'category', 80, where),
    version,
    author: text(json, 'author', 200, where),
    licence: licence as TemplateManifest['licence'],
    madeWith: text(json, 'madeWith', 64, where),
    targets: strings(json, 'targets', where),
    editions: strings(json, 'editions', where, TEMPLATE_EDITIONS) as TemplateManifest['editions'],
    plugins: plugins as Record<string, string>,
    elements: counts as Record<string, number>,
    hasScripts: json.hasScripts,
  };
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** `ns:`, `ns.` and `ns/` after anything but a letter, digit, `_` or `-` (KQ6's rule). */
export function namespacePattern(ns: string): RegExp {
  return new RegExp(`(?<![a-z0-9_\\-])${esc(ns)}(?=[:./])`, 'g');
}
/** The base name as a whole part of an own id or key. */
export function namePattern(name: string): RegExp {
  return new RegExp(`(?<![a-z0-9])${esc(name)}(?![a-z0-9])`, 'g');
}
export function displayName(name: string): string {
  return name.split(/[_\-/]/).filter(Boolean).map((w) => w[0]?.toUpperCase() + w.slice(1)).join(' ');
}
/** Writes the placeholders into one text: the base name inside own ids and keys, then the namespace. */
export function writePlaceholders(source: string, ns: string, name: string | null): string {
  let out = source;
  if (name !== null) {
    const own = new RegExp(`(?<![a-z0-9_\\-])${esc(ns)}[:./][a-z0-9_.\\-/]+`, 'g');
    const rule = namePattern(name);
    out = out.replace(own, (token) => token.replace(rule, NAME));
    out = out.replaceAll(displayName(name), DISPLAY_NAME);
  }
  return out.replace(namespacePattern(ns), NAMESPACE);
}
export function replacePlaceholders(text: string, ns: string, name: string): string {
  return text.replaceAll(NAMESPACE, ns).replaceAll(NAME, name).replaceAll(DISPLAY_NAME, displayName(name));
}
export function placeholdersLeft(text: string): boolean {
  return /\{\{[A-Za-z]+\}\}/.test(text);
}

export interface TemplateEntry {
  path: string;
  bytes: Uint8Array;
}
const enc = new TextEncoder();
const dec = new TextDecoder('utf-8', { fatal: true });
export function sortedJson(value: unknown): string {
  const sort = (v: unknown): unknown =>
    Array.isArray(v) ? v.map(sort) : isObj(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sort(v[k])])) : v;
  return `${JSON.stringify(sort(value), null, 2)}\n`;
}
export function makeEntries(manifest: TemplateManifest, elements: { path: string; body: unknown }[], assets: TemplateEntry[], picture: Uint8Array | null): TemplateEntry[] {
  const out: TemplateEntry[] = [{ path: 'template.json', bytes: enc.encode(sortedJson(manifest)) }];
  for (const e of elements) out.push({ path: `elements/${e.path}`, bytes: enc.encode(sortedJson(e.body)) });
  for (const a of assets) out.push({ path: `assets/${a.path}`, bytes: a.bytes });
  if (picture !== null) out.push({ path: 'picture.png', bytes: picture });
  checkEntries(out);
  return out.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
}
export function checkEntries(entries: readonly TemplateEntry[]): void {
  if (entries.length > TEMPLATE_LIMITS.entries) throw new TemplateFormatError('The template', `has more than ${TEMPLATE_LIMITS.entries} files`);
  let total = 0;
  const seen = new Set<string>();
  for (const e of entries) {
    if (!ENTRY.test(e.path) || e.path.includes('..')) throw new TemplateFormatError(`The file ${e.path}`, 'is not one a template may hold');
    if (seen.has(e.path)) throw new TemplateFormatError(`The file ${e.path}`, 'is there twice');
    seen.add(e.path);
    total += e.bytes.byteLength;
    if (e.path === 'picture.png' && e.bytes.byteLength > TEMPLATE_LIMITS.pictureBytes) throw new TemplateFormatError('The picture', 'is too large');
  }
  if (total > TEMPLATE_LIMITS.unpackedBytes) throw new TemplateFormatError('The template', 'is too large unpacked');
  if (!seen.has('template.json')) throw new TemplateFormatError('The template', 'has no template.json');
}
export function readEntries(entries: readonly TemplateEntry[]): { manifest: TemplateManifest; elements: { path: string; body: unknown }[]; assets: TemplateEntry[]; picture: Uint8Array | null } {
  checkEntries(entries);
  let manifest: TemplateManifest | null = null;
  const elements: { path: string; body: unknown }[] = [];
  const assets: TemplateEntry[] = [];
  let picture: Uint8Array | null = null;
  for (const e of entries) {
    if (e.path === 'template.json') manifest = readManifest(JSON.parse(dec.decode(e.bytes)));
    else if (e.path === 'picture.png') picture = e.bytes;
    else if (e.path.startsWith('elements/')) elements.push({ path: e.path.slice(9), body: JSON.parse(dec.decode(e.bytes)) });
    else assets.push({ path: e.path.slice(7), bytes: e.bytes });
  }
  if (manifest === null) throw new TemplateFormatError('The template', 'has no template.json');
  return { manifest, elements, assets, picture };
}

export interface TemplateCatalogueVersion {
  version: string;
  file: string;
  sha256: string;
  size: number;
  targets: string[];
  editions: string[];
  plugins: Record<string, string>;
  elements: Record<string, number>;
  hasScripts: boolean;
  changelog: string;
  date: string;
  checked?: { msm: string; works: boolean };
}
export interface TemplateCatalogueEntry {
  id: string;
  title: string;
  description: string;
  category: string;
  author: string;
  licence: string;
  picture: string;
  talk: string;
  versions: TemplateCatalogueVersion[];
}
export interface TemplateIndex {
  indexVersion: 1;
  templates: TemplateCatalogueEntry[];
  recalled: { id: string; version: string; reason: string; date: string }[];
  updated: string | null;
}
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const SHA = /^[0-9a-f]{64}$/;
export function readTemplateIndex(json: unknown): TemplateIndex {
  if (!isObj(json) || json.indexVersion !== 1) throw new TemplateFormatError('The index', 'is not version 1');
  only(json, ['indexVersion', 'recalled', 'templates', 'updated'], 'The index');
  const templates = json.templates;
  if (!Array.isArray(templates) || templates.length > 5000) throw new TemplateFormatError('The index', 'has no list of templates');
  for (const t of templates) {
    if (!isObj(t)) throw new TemplateFormatError('A template', 'is not an object');
    only(t, ['author', 'category', 'description', 'id', 'licence', 'picture', 'talk', 'title', 'versions'], `The template ${String(t.id)}`);
    if (!ID.test(text(t, 'id', 81, 'A template'))) throw new TemplateFormatError('A template id', 'is not <author>.<name>');
    const versions = t.versions;
    if (!Array.isArray(versions) || versions.length === 0) throw new TemplateFormatError(`The template ${String(t.id)}`, 'has no versions');
    for (const v of versions) {
      if (!isObj(v) || !SEMVER.test(String(v.version)) || !SHA.test(String(v.sha256)) || !DATE.test(String(v.date))) {
        throw new TemplateFormatError(`A version of ${String(t.id)}`, 'is not one this app reads');
      }
      if (typeof v.size !== 'number' || v.size < 1 || v.size > TEMPLATE_LIMITS.packageBytes) throw new TemplateFormatError(`A version of ${String(t.id)}`, 'has a size out of range');
    }
  }
  const recalled = json.recalled;
  if (!Array.isArray(recalled)) throw new TemplateFormatError('The index', 'has no recall list');
  return json as unknown as TemplateIndex;
}
