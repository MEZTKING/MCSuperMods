/**
 * A Bedrock pack's `manifest.json` read leniently (ADR 0151 R4): Bedrock allows comments in its
 * JSON, so the reader looks past them, a byte order mark and trailing commas, then reads the
 * header (`name`, `description`, `uuid`, `version`, `min_engine_version`), the modules by type,
 * the dependencies and the metadata (`authors`, `generated_with`) field by field. Unknown fields
 * are skipped; nothing is checked against a version. Pure.
 *
 * @packageDocumentation
 */

import type { BedrockAddonFacts, BedrockModuleRole, Json } from '@msm/plugin-api';
import { parseLenientJson } from '../../packs/pack-meta';

/** One module of a manifest. */
export interface BedrockManifestModule {
  /** Its `type` as written (`resources`, `data`, `script`, …). */
  type: string;
  uuid: string | null;
  /** Its version as `major.minor.patch` (from a list or a string), or `null`. */
  version: string | null;
}

/** One dependency of a manifest: another pack by UUID, or a script module by name. */
export interface BedrockManifestDependency {
  uuid: string | null;
  moduleName: string | null;
  version: string | null;
}

/** What a Bedrock pack's manifest says. */
export interface BedrockPackManifest {
  /** `format_version`, when it is a number. */
  formatVersion: number | null;
  /** The header's name as written (it may be a language key such as `pack.name`). */
  name: string;
  /** The header's description as written, or `''`. */
  description: string;
  uuid: string | null;
  /** The header's version as `major.minor.patch`, or `null`. */
  version: string | null;
  /** The header's `min_engine_version` as `major.minor.patch`, or `null`. */
  minEngineVersion: string | null;
  modules: BedrockManifestModule[];
  dependencies: BedrockManifestDependency[];
  /** `metadata.authors`, the strings only. */
  authors: string[];
  /** The tool names under `metadata.generated_with`, sorted. */
  generatedWith: string[];
  /** What the lenient reader looked past: comments, a byte order mark or trailing commas. */
  lenient: boolean;
}

/** {@link readBedrockManifest}'s answer: the manifest, or one sentence why not. */
export type BedrockManifestRead =
  | { ok: true; manifest: BedrockPackManifest }
  | { ok: false; reason: string };

type JsonObject = { [key: string]: Json };

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(value: Json | undefined): string | null {
  return typeof value === 'string' ? value : null;
}

/** A version written as `[1, 2, 3]` or `"1.2.3"`, as `1.2.3`; anything else `null`. */
export function bedrockVersionText(value: Json | undefined): string | null {
  if (typeof value === 'string') return /^\d+(\.\d+){0,3}([-+].*)?$/.test(value) ? value : null;
  if (!Array.isArray(value) || value.length === 0 || value.length > 5) return null;
  if (!value.every((part) => typeof part === 'number' && Number.isInteger(part) && part >= 0)) {
    return null;
  }
  return value.join('.');
}

/**
 * Reads a manifest's bytes.
 *
 * @returns The manifest, or a refusal in one sentence when it is not JSON or has no header.
 */
export function readBedrockManifest(bytes: Uint8Array): BedrockManifestRead {
  let value: Json;
  let lenient = false;
  try {
    const read = parseLenientJson(new TextDecoder('utf-8').decode(bytes));
    value = read.value;
    lenient = read.byteOrderMark || read.comments || read.trailingCommas;
  } catch {
    return { ok: false, reason: 'Its manifest.json is not JSON MSM can read.' };
  }
  return bedrockManifestOf(value, lenient);
}

/** Reads a manifest already parsed. */
export function bedrockManifestOf(value: Json, lenient = false): BedrockManifestRead {
  if (!isObject(value) || !isObject(value.header)) {
    return { ok: false, reason: 'Its manifest.json has no header, so it is not a Bedrock pack.' };
  }
  const header = value.header;
  const modules: BedrockManifestModule[] = [];
  for (const module of Array.isArray(value.modules) ? value.modules : []) {
    if (!isObject(module)) continue;
    const type = text(module.type);
    if (type === null) continue;
    modules.push({ type, uuid: text(module.uuid), version: bedrockVersionText(module.version) });
  }
  const dependencies: BedrockManifestDependency[] = [];
  for (const dependency of Array.isArray(value.dependencies) ? value.dependencies : []) {
    if (!isObject(dependency)) continue;
    const uuid = text(dependency.uuid);
    const moduleName = text(dependency.module_name);
    if (uuid === null && moduleName === null) continue;
    dependencies.push({ uuid, moduleName, version: bedrockVersionText(dependency.version) });
  }
  const metadata = isObject(value.metadata) ? value.metadata : {};
  const authors = (Array.isArray(metadata.authors) ? metadata.authors : []).filter(
    (author): author is string => typeof author === 'string',
  );
  const generatedWith = isObject(metadata.generated_with)
    ? Object.keys(metadata.generated_with).sort()
    : [];
  return {
    ok: true,
    manifest: {
      formatVersion: typeof value.format_version === 'number' ? value.format_version : null,
      name: text(header.name) ?? '',
      description: text(header.description) ?? '',
      uuid: text(header.uuid),
      version: bedrockVersionText(header.version),
      minEngineVersion: bedrockVersionText(header.min_engine_version),
      modules,
      dependencies,
      authors,
      generatedWith,
      lenient,
    },
  };
}

/** What a pack's modules make it, by the facts' module types. */
export interface BedrockPackRoles {
  /** A resource pack. */
  resources: boolean;
  /** A behaviour pack (its data or its scripts). */
  behaviour: boolean;
  /** The module types that make it neither (a skin pack, a world template), sorted. */
  other: string[];
}

/** The roles of a manifest's modules; a type the facts do not list counts as `other`. */
export function bedrockPackRoles(
  manifest: BedrockPackManifest,
  facts: BedrockAddonFacts,
): BedrockPackRoles {
  const types = facts.reading?.moduleTypes ?? {};
  const roles: BedrockPackRoles = { resources: false, behaviour: false, other: [] };
  for (const module of manifest.modules) {
    const role: BedrockModuleRole = types[module.type] ?? 'other';
    if (role === 'resources') roles.resources = true;
    else if (role === 'behaviour') roles.behaviour = true;
    else if (!roles.other.includes(module.type)) roles.other.push(module.type);
  }
  roles.other.sort();
  return roles;
}

/** Whether MSM's own export wrote the pack (the facts' `generated_with` name is there). */
export function isMadeByMsm(manifest: BedrockPackManifest, facts: BedrockAddonFacts): boolean {
  return manifest.generatedWith.includes(facts.manifest.generatedWith);
}
