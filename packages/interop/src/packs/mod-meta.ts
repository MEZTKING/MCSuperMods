/**
 * A mod's own description of itself (ADR 0151 D10): `fabric.mod.json`, `quilt.mod.json`, and
 * the `modId`, `version`, `displayName` and `license` of Forge's `META-INF/mods.toml` and
 * NeoForge's `META-INF/neoforge.mods.toml` through a small TOML reader of those keys alone,
 * and each Mixin configuration's class lists. Class names are read as names; no class is
 * opened, loaded or run.
 *
 * @packageDocumentation
 */

import type { Json } from '@msm/plugin-api';
import { parseLenientJsonBytes } from './pack-meta';

/** The loader a mod is written for. */
export type ModLoader = 'fabric' | 'quilt' | 'forge' | 'neoforge';

/** One mod the mod depends on, recommends, suggests or breaks. */
export interface ModDependency {
  /** The other mod's id (`minecraft`, `fabricloader` and `java` included). */
  id: string;
  /** The versions it names, as written (`*` for any). */
  versions: string[];
}

/** One kind of entry point and the classes named for it. */
export interface ModEntrypoints {
  /** `main`, `client`, `server` or a mod's own kind. */
  kind: string;
  /** The classes (or members) named, as written. */
  classNames: string[];
}

/** One Mixin configuration the mod names. */
export interface ModMixinConfigRef {
  /** Its path in the jar. */
  config: string;
  /** `client`, `server` or `*`, when the mod says. */
  environment: string | null;
}

/** What a mod says about itself. */
export interface ModMeta {
  loader: ModLoader;
  id: string;
  version: string | null;
  name: string | null;
  description: string | null;
  authors: string[];
  /** Contact links by kind (`homepage`, `sources`, `issues`, …). */
  contact: Record<string, string>;
  /** Licences as written (SPDX ids or words). */
  licences: string[];
  /** The icon's path in the jar (the largest when several sizes are named). */
  icon: string | null;
  /** `client`, `server` or `*`, when the mod says. */
  environment: string | null;
  entrypoints: ModEntrypoints[];
  mixins: ModMixinConfigRef[];
  /** The access widener's path in the jar. */
  accessWidener: string | null;
  depends: ModDependency[];
  recommends: ModDependency[];
  suggests: ModDependency[];
  breaks: ModDependency[];
  /** Jars nested in the mod, by path (never opened). */
  jars: string[];
}

/** {@link readFabricModJson}'s and {@link readQuiltModJson}'s answer. */
export type ReadModMetaResult = { ok: true; meta: ModMeta } | { ok: false; reason: string };

type JsonObject = { [key: string]: Json };

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(value: Json | undefined): string | null {
  return typeof value === 'string' ? value : null;
}

function strings(value: Json | undefined): string[] {
  if (typeof value === 'string') return [value];
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string');
}

function contactOf(value: Json | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!isObject(value)) return out;
  for (const [key, link] of Object.entries(value)) if (typeof link === 'string') out[key] = link;
  return out;
}

function iconOf(value: Json | undefined): string | null {
  if (typeof value === 'string') return value;
  if (!isObject(value)) return null;
  let best: { size: number; path: string } | null = null;
  for (const [size, path] of Object.entries(value)) {
    const n = Number(size);
    if (typeof path === 'string' && (best === null || n > best.size)) best = { size: n, path };
  }
  return best?.path ?? null;
}

function entrypointsOf(value: Json | undefined): ModEntrypoints[] {
  if (!isObject(value)) return [];
  const out: ModEntrypoints[] = [];
  for (const [kind, list] of Object.entries(value)) {
    const items = Array.isArray(list) ? list : [list];
    const classNames: string[] = [];
    for (const item of items) {
      if (typeof item === 'string') classNames.push(item);
      else if (isObject(item) && typeof item.value === 'string') classNames.push(item.value);
    }
    out.push({ kind, classNames });
  }
  return out;
}

function fabricDependencies(value: Json | undefined): ModDependency[] {
  if (!isObject(value)) return [];
  return Object.entries(value).map(([id, versions]) => ({ id, versions: strings(versions) }));
}

function bad(reason: string): ReadModMetaResult {
  return { ok: false, reason };
}

function parse(bytes: Uint8Array): Json | undefined {
  try {
    return parseLenientJsonBytes(bytes).value;
  } catch {
    return undefined;
  }
}

/** Reads `fabric.mod.json`. */
export function readFabricModJson(bytes: Uint8Array): ReadModMetaResult {
  const json = parse(bytes);
  if (!isObject(json)) return bad('The mod’s fabric.mod.json file is not readable JSON.');
  const id = text(json.id);
  if (id === null) return bad('The mod’s fabric.mod.json file does not name the mod.');
  const authors: string[] = [];
  if (Array.isArray(json.authors)) {
    for (const author of json.authors) {
      if (typeof author === 'string') authors.push(author);
      else if (isObject(author) && typeof author.name === 'string') authors.push(author.name);
    }
  }
  const mixins: ModMixinConfigRef[] = [];
  if (Array.isArray(json.mixins)) {
    for (const mixin of json.mixins) {
      if (typeof mixin === 'string') mixins.push({ config: mixin, environment: null });
      else if (isObject(mixin) && typeof mixin.config === 'string') {
        mixins.push({ config: mixin.config, environment: text(mixin.environment) });
      }
    }
  }
  const jars: string[] = [];
  if (Array.isArray(json.jars)) {
    for (const jar of json.jars)
      if (isObject(jar) && typeof jar.file === 'string') jars.push(jar.file);
  }
  return {
    ok: true,
    meta: {
      loader: 'fabric',
      id,
      version: text(json.version),
      name: text(json.name),
      description: text(json.description),
      authors,
      contact: contactOf(json.contact),
      licences: strings(json.license),
      icon: iconOf(json.icon),
      environment: text(json.environment),
      entrypoints: entrypointsOf(json.entrypoints),
      mixins,
      accessWidener: text(json.accessWidener),
      depends: fabricDependencies(json.depends),
      recommends: fabricDependencies(json.recommends),
      suggests: fabricDependencies(json.suggests),
      breaks: fabricDependencies(json.breaks),
      jars,
    },
  };
}

function quiltDependencies(value: Json | undefined): {
  required: ModDependency[];
  optional: ModDependency[];
} {
  const required: ModDependency[] = [];
  const optional: ModDependency[] = [];
  for (const item of Array.isArray(value) ? value : []) {
    if (typeof item === 'string') required.push({ id: item, versions: ['*'] });
    else if (isObject(item) && typeof item.id === 'string') {
      const versions = isObject(item.versions) ? [] : strings(item.versions);
      (item.optional === true ? optional : required).push({
        id: item.id,
        versions: versions.length === 0 ? ['*'] : versions,
      });
    }
  }
  return { required, optional };
}

/** Reads `quilt.mod.json`. */
export function readQuiltModJson(bytes: Uint8Array): ReadModMetaResult {
  const json = parse(bytes);
  if (!isObject(json) || !isObject(json.quilt_loader)) {
    return bad('The mod’s quilt.mod.json file is not readable.');
  }
  const loader = json.quilt_loader;
  const id = text(loader.id);
  if (id === null) return bad('The mod’s quilt.mod.json file does not name the mod.');
  const metadata = isObject(loader.metadata) ? loader.metadata : {};
  const authors = isObject(metadata.contributors) ? Object.keys(metadata.contributors) : [];
  const licences: string[] = [];
  for (const licence of Array.isArray(metadata.license) ? metadata.license : [metadata.license]) {
    if (typeof licence === 'string') licences.push(licence);
    else if (isObject(licence) && typeof licence.id === 'string') licences.push(licence.id);
  }
  const depends = quiltDependencies(loader.depends);
  const minecraft = isObject(json.minecraft) ? json.minecraft : {};
  const jars: string[] = [];
  for (const jar of Array.isArray(loader.jars) ? loader.jars : []) {
    if (typeof jar === 'string') jars.push(jar);
  }
  const accessWideners = strings(json.access_widener);
  return {
    ok: true,
    meta: {
      loader: 'quilt',
      id,
      version: text(loader.version),
      name: text(metadata.name),
      description: text(metadata.description),
      authors,
      contact: contactOf(metadata.contact),
      licences,
      icon: iconOf(metadata.icon),
      environment: text(minecraft.environment),
      entrypoints: entrypointsOf(loader.entrypoints),
      mixins: strings(json.mixin).map((config) => ({ config, environment: null })),
      accessWidener: accessWideners[0] ?? null,
      depends: depends.required,
      recommends: [],
      suggests: depends.optional,
      breaks: quiltDependencies(loader.breaks).required,
      jars,
    },
  };
}

/** A value of the small TOML reader: strings, numbers and booleans; anything else is skipped. */
type TomlValue = string | number | boolean;

/** One table of a TOML file: its header's name (`''` for the top) and its simple keys. */
export interface TomlTable {
  /** The header as written without brackets (`mods`, `dependencies.example`), `''` at the top. */
  name: string;
  /** Whether the header was an array of tables (`[[mods]]`). */
  array: boolean;
  /** Keys whose value is a string, number or boolean; other values are left out. */
  values: Record<string, TomlValue>;
}

function unescapeBasic(body: string): string {
  return body.replace(/\\(u[0-9a-fA-F]{4}|U[0-9a-fA-F]{8}|.)/g, (_, code: string) => {
    if (code[0] === 'u' || code[0] === 'U') {
      const point = Number.parseInt(code.slice(1), 16);
      return point <= 0x10ffff ? String.fromCodePoint(point) : '';
    }
    return { n: '\n', t: '\t', r: '\r', b: '\b', f: '\f', '"': '"', '\\': '\\' }[code] ?? code;
  });
}

/**
 * Reads a TOML file's tables and their simple keys: enough for `mods.toml`. Multi-line strings
 * are read; inline tables and lists are skipped whole. Never throws: a line it cannot read is
 * left out.
 */
export function readTomlTables(source: string): TomlTable[] {
  const tables: TomlTable[] = [{ name: '', array: false, values: {} }];
  let current = tables[0] as TomlTable;
  const n = source.length;
  let at = 0;
  const skipSpace = (): void => {
    while (at < n && (source[at] === ' ' || source[at] === '\t')) at += 1;
  };
  const skipLine = (): void => {
    const newline = source.indexOf('\n', at);
    at = newline === -1 ? n : newline + 1;
  };
  /** Skips a list or inline table, strings inside included. */
  const skipNested = (): void => {
    let depth = 0;
    while (at < n) {
      const c = source[at] as string;
      if (c === '"' || c === "'") {
        readString();
        continue;
      }
      if (c === '#') {
        skipLine();
        continue;
      }
      if (c === '[' || c === '{') depth += 1;
      else if (c === ']' || c === '}') {
        depth -= 1;
        if (depth === 0) {
          at += 1;
          return;
        }
      }
      at += 1;
    }
  };
  const readString = (): string | null => {
    const quote = source[at] as string;
    const triple = source.startsWith(quote.repeat(3), at);
    if (triple) {
      const close = source.indexOf(quote.repeat(3), at + 3);
      if (close === -1) {
        at = n;
        return null;
      }
      let body = source.slice(at + 3, close);
      at = close + 3;
      while (source[at] === quote) {
        body += quote; // Up to two quotes may end the body.
        at += 1;
      }
      if (body.startsWith('\r\n')) body = body.slice(2);
      else if (body.startsWith('\n')) body = body.slice(1);
      if (quote === '"') body = unescapeBasic(body.replace(/\\\r?\n[\s]*/g, ''));
      return body;
    }
    let end = at + 1;
    while (end < n && source[end] !== quote && source[end] !== '\n') {
      end += quote === '"' && source[end] === '\\' ? 2 : 1;
    }
    if (source[end] !== quote) {
      at = end;
      return null;
    }
    const body = source.slice(at + 1, end);
    at = end + 1;
    return quote === '"' ? unescapeBasic(body) : body;
  };
  const readKey = (): string | null => {
    const parts: string[] = [];
    for (;;) {
      skipSpace();
      const c = source[at];
      if (c === '"' || c === "'") {
        const part = readString();
        if (part === null) return null;
        parts.push(part);
      } else {
        const match = /^[A-Za-z0-9_-]+/.exec(source.slice(at, at + 256));
        if (match === null) return null;
        parts.push(match[0]);
        at += match[0].length;
      }
      skipSpace();
      if (source[at] !== '.') return parts.join('.');
      at += 1;
    }
  };
  while (at < n) {
    while (at < n && /\s/.test(source[at] as string)) at += 1;
    if (at >= n) break;
    const c = source[at];
    if (c === '#') {
      skipLine();
      continue;
    }
    if (c === '[') {
      const array = source[at + 1] === '[';
      at += array ? 2 : 1;
      const name = readKey();
      skipSpace();
      if (name !== null && source.startsWith(array ? ']]' : ']', at)) {
        current = { name, array, values: {} };
        tables.push(current);
      }
      skipLine();
      continue;
    }
    const key = readKey();
    skipSpace();
    if (key === null || source[at] !== '=') {
      skipLine();
      continue;
    }
    at += 1;
    skipSpace();
    const v = source[at];
    if (v === '"' || v === "'") {
      const value = readString();
      if (value !== null) current.values[key] = value;
    } else if (v === '[' || v === '{') {
      skipNested();
    } else {
      const match = /^[^\s#,]+/.exec(source.slice(at, at + 128));
      const word = match?.[0] ?? '';
      at += word.length;
      if (word === 'true' || word === 'false') current.values[key] = word === 'true';
      else if (/^[+-]?\d[\d_]*(\.\d+)?$/.test(word))
        current.values[key] = Number(word.replace(/_/g, ''));
    }
    skipLine();
  }
  return tables;
}

/**
 * Reads Forge's `mods.toml` or NeoForge's `neoforge.mods.toml`: one {@link ModMeta} for each
 * `[[mods]]` table, with the file's `license` and each mod's `modId`, `version`, `displayName`
 * and `description`; every other field is left empty. A file with no mod answers an empty list.
 */
export function readModsToml(bytes: Uint8Array, loader: 'forge' | 'neoforge'): ModMeta[] {
  let source = new TextDecoder('utf-8').decode(bytes);
  if (source.charCodeAt(0) === 0xfeff) source = source.slice(1);
  const tables = readTomlTables(source);
  const top = tables[0]?.values ?? {};
  const licence = typeof top.license === 'string' ? [top.license] : [];
  const out: ModMeta[] = [];
  for (const table of tables) {
    if (table.name !== 'mods' || !table.array) continue;
    const id = table.values.modId;
    if (typeof id !== 'string') continue;
    const string = (key: string): string | null => {
      const value = table.values[key];
      return typeof value === 'string' ? value : null;
    };
    out.push({
      loader,
      id,
      version: string('version'),
      name: string('displayName'),
      description: string('description'),
      authors: string('authors') === null ? [] : [string('authors') as string],
      contact: {},
      licences: licence,
      icon: string('logoFile'),
      environment: null,
      entrypoints: [],
      mixins: [],
      accessWidener: null,
      depends: [],
      recommends: [],
      suggests: [],
      breaks: [],
      jars: [],
    });
  }
  return out;
}

/** A Mixin configuration's class lists. */
export interface MixinConfig {
  /** The package every listed class is in. */
  package: string | null;
  /** Mixins on both sides. */
  mixins: string[];
  /** Mixins on the client only. */
  client: string[];
  /** Mixins on the server only. */
  server: string[];
}

/** Reads a Mixin configuration (`<mod>.mixins.json`); `null` when it is not one. */
export function readMixinConfig(bytes: Uint8Array): MixinConfig | null {
  const json = parse(bytes);
  if (!isObject(json)) return null;
  return {
    package: text(json.package),
    mixins: strings(json.mixins),
    client: strings(json.client),
    server: strings(json.server),
  };
}

/** The class file path of a Mixin class named in a configuration. */
export function mixinClassPath(config: MixinConfig, className: string): string {
  const full =
    config.package === null || config.package === '' ? className : `${config.package}.${className}`;
  return `${full.replace(/\./g, '/')}.class`;
}
