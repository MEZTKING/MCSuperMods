/**
 * The census's reading of one opened pack or mod (B1237): every file placed as the bring-in will
 * place it (B1222's `placeOf` in any namespace, the tool's own copy of the option B1242 adds),
 * JSON parsed strictly and leniently, each placed element validated against the target with
 * `validateJson` and lowered in memory for a dry round trip (ADR 0151 D7), and, for a mod, the
 * names its files give (metadata, Mixin configurations, the `@Mixin` targets of its Mixin
 * classes; never a method body). The answer holds counts only, plus up to a few sampled problem
 * messages kept by the caller outside the repository.
 *
 * Loaded by `index.ts` after the workspace hooks; nothing here touches the network or the disk.
 *
 * @packageDocumentation
 */

import { createElement, createEmptyProject, type Element, type Project } from '@msm/core';
import {
  findPackRoot,
  formatInRange,
  identifyPack,
  type ModMeta,
  mixinClassPath,
  type OpenedPack,
  type PackEntry,
  type PackMeta,
  parseLenientJsonBytes,
  readClassNames,
  readFabricModJson,
  readMixinConfig,
  readModsToml,
  readPackMeta,
  readQuiltModJson,
} from '@msm/interop';
import type { ElementKind, Json, OutputFile, ResourceLocation, TargetFacts } from '@msm/plugin-api';
import { validateJson } from '@msm/schemas';
import {
  type MinecraftPlace,
  type MinecraftPlaces,
  placeOf,
  splitPackPath,
} from '../../app/src/renderer/src/minecraft-files/catalogue.ts';
import type { SchemaContext } from '../../app/src/renderer/src/session/schema-context.ts';

/** The asset folders the exporters write as they are (`EXPORTED_ASSET_FOLDERS`, ADR 0151 P9). */
export const ASSET_FOLDERS: readonly string[] = ['textures', 'sounds', 'font', 'texts', 'shaders'];

/**
 * The plural data pack folders of older Minecraft versions and the singular ones the game reads
 * now (ADR 0151 D5; B1241's pack history will hold the list as a fact).
 */
export const PLURAL_FOLDERS: Readonly<Record<string, string>> = {
  functions: 'function',
  loot_tables: 'loot_table',
  structures: 'structure',
  advancements: 'advancement',
  recipes: 'recipe',
  predicates: 'predicate',
  item_modifiers: 'item_modifier',
  'tags/functions': 'tags/function',
  'tags/items': 'tags/item',
  'tags/blocks': 'tags/block',
  'tags/entity_types': 'tags/entity_type',
  'tags/fluids': 'tags/fluid',
  'tags/game_events': 'tags/game_event',
};

/** Who reads a folder Minecraft does not, by the folder's name below a namespace. */
export const KNOWN_OWNERS: Readonly<Record<string, string>> = {
  optifine: 'OptiFine',
  mcpatcher: 'OptiFine (its older MCPatcher folder)',
  emf: 'Entity Model Features',
  etf: 'Entity Texture Features',
  optigui: 'OptiGUI',
  polytone: 'Polytone',
  celestial: 'Celestial',
  fabricskyboxes: 'FabricSkyboxes',
  citresewn: 'CIT Resewn',
  continuity: 'Continuity',
  animatica: 'Animatica',
  lambdynlights: 'LambDynamicLights',
  iris: 'Iris',
  nyaml: 'a mod (unknown)',
};

/** The licence families of ADR 0151 D13, from a Modrinth or `fabric.mod.json` licence id. */
export type LicenceFamily =
  | 'all-rights-reserved'
  | 'own-terms'
  | 'none'
  | 'permissive'
  | 'gpl-family'
  | 'mpl'
  | 'cc0-or-public-domain'
  | 'cc-by'
  | 'cc-by-sa'
  | 'cc-by-nc'
  | 'cc-by-nd'
  | 'other-open';

/** The family of a licence id (an SPDX id or a `LicenseRef-…`). */
export function licenceFamily(id: string | null | undefined): LicenceFamily {
  if (id === null || id === undefined || id.trim() === '') return 'none';
  const lower = id.trim().toLowerCase();
  if (lower.includes('all-rights-reserved') || lower === 'arr') return 'all-rights-reserved';
  if (lower.startsWith('licenseref-')) return 'own-terms';
  if (lower.startsWith('cc0') || lower === 'unlicense' || lower === '0bsd' || lower === 'wtfpl') {
    return 'cc0-or-public-domain';
  }
  if (lower.startsWith('cc-by-nc')) return 'cc-by-nc';
  if (lower.startsWith('cc-by-nd')) return 'cc-by-nd';
  if (lower.startsWith('cc-by-sa')) return 'cc-by-sa';
  if (lower.startsWith('cc-by')) return 'cc-by';
  if (/^(a?gpl|lgpl)/.test(lower)) return 'gpl-family';
  if (lower.startsWith('mpl')) return 'mpl';
  if (/^(mit|apache|bsd|isc|zlib|bsl|unlicense)/.test(lower)) return 'permissive';
  return 'other-open';
}

/** A count by key. */
export type Counts = Record<string, number>;

/** Adds to a count. */
export function add(counts: Counts, key: string, by = 1): void {
  counts[key] = (counts[key] ?? 0) + by;
}

/** One sampled validation problem (kept outside the repository: it may name the pack's ids). */
export interface ProblemSample {
  kind: string;
  code: string;
  path: string;
  message: string;
  file: string;
}

/** What a mod's files name. */
export interface ModFacts {
  loader: string | null;
  metaRead: boolean;
  classes: number;
  mixinConfigs: number;
  mixinClassesListed: number;
  mixinClassesRead: number;
  /** Mixin targets: Minecraft's classes by Mojang's names, by `class_NNN`, others, none read. */
  mixinTargets: Counts;
  entrypointKinds: Counts;
  nestedJars: number;
  accessWidener: boolean;
  /** JSON files with `fabric:load_conditions` (and NeoForge's or Forge's own conditions). */
  loadConditions: Counts;
  /** The identity files present at the root. */
  identityFiles: string[];
  /** Licence ids the mod's own metadata names. */
  licences: string[];
  /** C10: what the mod's files name, in its own namespaces. */
  named: Counts;
}

/** The census of one pack or mod on one target. */
export interface PackCensus {
  kind: string;
  /** The pack sat in one folder inside the archive. */
  inFolder: boolean;
  entries: number;
  totalBytes: number;
  largestEntry: number;
  junk: number;
  junkFolders: Counts;
  outsideRoot: number;
  meta: {
    read: boolean;
    packFormat: string | null;
    hasSupportedFormats: boolean;
    hasMinMax: boolean;
    range: string | null;
    coversTarget: boolean | null;
    newerThanTarget: boolean | null;
    overlays: number;
    overlaysForTarget: number;
    filterRules: number;
    features: number;
    byteOrderMark: boolean;
    comments: boolean;
    trailingCommas: boolean;
    problems: number;
  } | null;
  /** Files by their top folder: `assets`, `data`, the root, or another. */
  roots: Counts;
  /** Files by what becomes of them. */
  categories: Counts;
  elementsByKind: Counts;
  assetsByRole: Counts;
  /** Kept files by folder (`assets/minecraft/optifine`, `assets/*\/lostcities`). */
  keptByFolder: Counts;
  keptByOwner: Counts;
  rootFiles: Counts;
  pluralFiles: number;
  overlayFiles: Counts;
  json: {
    files: number;
    strict: number;
    lenientOnly: number;
    notJson: number;
    notStrictByKind: Counts;
    byteOrderMark: number;
    comments: number;
    trailingCommas: number;
    /** Strict JSON files with a key twice in one object (the parse keeps the last). */
    duplicateKeys: number;
    /** Strict JSON files with a number a double cannot hold exactly. */
    unsafeNumbers: number;
  };
  /** Structure templates read by MSM's own reader. */
  structures: { files: number; refused: number };
  validation: {
    checked: number;
    failed: number;
    warningsOnly: number;
    clean: number;
    skippedBinary: number;
    noSchema: number;
    checkedByKind: Counts;
    failedByKind: Counts;
    firstCode: Counts;
    firstCodeByKind: Record<string, Counts>;
  };
  roundTrip: {
    checked: number;
    same: number;
    byReason: Counts;
    byKindReason: Record<string, Counts>;
    /** Milliseconds spent lowering, by kind. */
    msByKind: Counts;
  };
  mod: ModFacts | null;
  times: {
    indexMs: number;
    readAllMs: number;
    validateMs: number;
    lowerMs: number;
    structureMs: number;
  };
}

/** What {@link censusOfPack} needs for a target. */
export interface CensusTarget {
  target: TargetFacts;
  places: MinecraftPlaces;
  kinds: ReadonlyMap<string, ElementKind>;
  schema: SchemaContext;
  /**
   * MSM's own structure template reader (the structures plugin's `.nbt` importer): a file's
   * element data, or `null` when it refuses the file.
   */
  importStructure?: (bytes: Uint8Array) => Promise<Json | null>;
}

/** Where one file goes. */
type Placed =
  | { category: 'root'; name: string }
  | { category: 'junk' }
  | { category: 'meta-inf' }
  | { category: 'class' }
  | { category: 'nested-archive' }
  | { category: 'element'; kindId: string; role?: string; namespace: string; idPath: string }
  | { category: 'asset'; role: string }
  | { category: 'kept'; folder: string; owner: string };

const ROOT_FILE_GROUPS: readonly [RegExp, string][] = [
  [/^pack\.mcmeta$/i, 'pack.mcmeta'],
  [/^pack\.png$/i, 'pack.png'],
  [/^(licen[cs]e|copying)/i, 'licence'],
  [/^readme/i, 'readme'],
  [/^(credits|authors|notice)/i, 'credits'],
  [/^changelog/i, 'changelog'],
  [/^fabric\.mod\.json$/, 'fabric.mod.json'],
  [/^quilt\.mod\.json$/, 'quilt.mod.json'],
  [/\.mixins\.json$|mixin.*\.json$/i, 'mixin configuration'],
  [/\.accesswidener$|\.classtweaker$/i, 'access widener'],
  [/\.refmap\.json$|refmap/i, 'refmap'],
  [/\.png$/i, 'other picture'],
  [/\.json$/i, 'other json'],
];

function rootGroup(name: string): string {
  for (const [pattern, group] of ROOT_FILE_GROUPS) if (pattern.test(name)) return group;
  return 'other';
}

/** The folder a kept file is counted under, and who reads it. */
export function keptFolderOf(path: string): { folder: string; owner: string } {
  const split = splitPackPath(path);
  if (split === null) {
    const top = path.slice(0, path.indexOf('/'));
    if (top === 'assets' || top === 'data') {
      return { folder: `${top}/(a namespace MSM does not accept)`, owner: 'unknown' };
    }
    return { folder: '(a folder outside assets and data)', owner: 'outside assets and data' };
  }
  const first = split.rest.includes('/') ? split.rest.slice(0, split.rest.indexOf('/')) : '';
  const ns = split.namespace === 'minecraft' ? 'minecraft' : '*';
  const known = KNOWN_OWNERS[first];
  if (known !== undefined) return { folder: `${split.root}/${ns}/${first}`, owner: known };
  if (first === '') {
    return { folder: `${split.root}/${ns}/(a file directly in the namespace)`, owner: 'unknown' };
  }
  if (split.root === 'data' && split.namespace !== 'minecraft') {
    return { folder: `data/*/(a folder of its own)`, owner: "a mod's own folder" };
  }
  if (split.root === 'assets' && split.namespace !== 'minecraft') {
    return { folder: `assets/*/(a folder of its own)`, owner: 'unknown' };
  }
  return { folder: `${split.root}/minecraft/(another folder)`, owner: 'unknown' };
}

/** A plural folder of an older version renamed, or `null`. */
export function renamePlural(path: string): string | null {
  const split = splitPackPath(path);
  if (split === null || split.root !== 'data') return null;
  for (const [plural, singular] of Object.entries(PLURAL_FOLDERS)) {
    if (split.rest.startsWith(`${plural}/`)) {
      return `data/${split.namespace}/${singular}/${split.rest.slice(plural.length + 1)}`;
    }
  }
  return null;
}

/**
 * Where a pack path goes in any namespace: B1222's `placeOf` asked about the same path in
 * Minecraft's namespace (the tool's own copy of B1242's namespace option). Minecraft's not
 * offered rules do not apply to a pack's own files, so their answer falls to the asset folders.
 */
export function placeAnyNamespace(path: string, places: MinecraftPlaces): MinecraftPlace | null {
  const split = splitPackPath(path);
  if (split === null) return null;
  const place = placeOf(`${split.root}/minecraft/${split.rest}`, places);
  if (place === null || 'notOffered' in place) return null;
  return place;
}

/** Where one file goes. */
export function placeFile(entry: PackEntry, path: string, places: MinecraftPlaces): Placed {
  if (!path.includes('/')) return { category: 'root', name: rootGroup(path) };
  if (path.startsWith('META-INF/')) {
    return entry.nested ? { category: 'nested-archive' } : { category: 'meta-inf' };
  }
  if (entry.nested) return { category: 'nested-archive' };
  if (path.endsWith('.class')) return { category: 'class' };
  const place = placeAnyNamespace(path, places);
  const split = splitPackPath(path);
  if (place !== null && split !== null) {
    if ('kind' in place && place.kind !== undefined && place.role !== 'source') {
      const kind = place.kind;
      const inside = kind.folder === '' ? split.rest : split.rest.slice(kind.folder.length + 1);
      const idPath = inside.endsWith(kind.extension)
        ? inside.slice(0, -kind.extension.length)
        : inside;
      return {
        category: 'element',
        kindId: kind.kindId,
        ...(place.role === undefined ? {} : { role: place.role }),
        namespace: split.namespace,
        idPath,
      };
    }
    return { category: 'asset', role: 'role' in place ? (place.role ?? 'source') : 'source' };
  }
  if (split !== null && split.root === 'assets') {
    const first = split.rest.slice(0, Math.max(0, split.rest.indexOf('/')));
    if (ASSET_FOLDERS.includes(first)) return { category: 'asset', role: `${first} (other)` };
  }
  return { category: 'kept', ...keptFolderOf(path) };
}

function emptyCensus(): PackCensus {
  return {
    kind: 'unknown',
    inFolder: false,
    entries: 0,
    totalBytes: 0,
    largestEntry: 0,
    junk: 0,
    junkFolders: {},
    outsideRoot: 0,
    meta: null,
    roots: {},
    categories: {},
    elementsByKind: {},
    assetsByRole: {},
    keptByFolder: {},
    keptByOwner: {},
    rootFiles: {},
    pluralFiles: 0,
    overlayFiles: {},
    json: {
      files: 0,
      strict: 0,
      lenientOnly: 0,
      notJson: 0,
      notStrictByKind: {},
      byteOrderMark: 0,
      comments: 0,
      trailingCommas: 0,
      duplicateKeys: 0,
      unsafeNumbers: 0,
    },
    structures: { files: 0, refused: 0 },
    validation: {
      checked: 0,
      failed: 0,
      warningsOnly: 0,
      clean: 0,
      skippedBinary: 0,
      noSchema: 0,
      checkedByKind: {},
      failedByKind: {},
      firstCode: {},
      firstCodeByKind: {},
    },
    roundTrip: { checked: 0, same: 0, byReason: {}, byKindReason: {}, msByKind: {} },
    mod: null,
    times: { indexMs: 0, readAllMs: 0, validateMs: 0, lowerMs: 0, structureMs: 0 },
  };
}

const formatText = (format: { major: number; minor: number } | null): string | null =>
  format === null
    ? null
    : format.minor === 0
      ? String(format.major)
      : `${format.major}.${format.minor}`;

function isObject(value: unknown): value is Record<string, Json> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The first way two parsed JSON values differ, or `null` when they are equal. */
export function firstDifference(
  original: Json,
  lowered: Json,
): 'adds' | 'drops' | 'changes' | null {
  if (isObject(original) && isObject(lowered)) {
    for (const key of Object.keys(original)) {
      if (!(key in lowered)) return 'drops';
    }
    for (const key of Object.keys(lowered)) {
      if (!(key in original)) return 'adds';
    }
    for (const key of Object.keys(original)) {
      const found = firstDifference(original[key] as Json, lowered[key] as Json);
      if (found !== null) return found;
    }
    return null;
  }
  if (Array.isArray(original) && Array.isArray(lowered)) {
    if (original.length < lowered.length) return 'adds';
    if (original.length > lowered.length) return 'drops';
    for (let i = 0; i < original.length; i++) {
      const found = firstDifference(original[i] as Json, lowered[i] as Json);
      if (found !== null) return found;
    }
    return null;
  }
  return original === lowered ? null : 'changes';
}

const utf8 = new TextDecoder('utf-8', { fatal: true });

function textOf(file: OutputFile): string {
  if (file.contents instanceof Uint8Array) return new TextDecoder().decode(file.contents);
  return typeof file.contents === 'string' ? file.contents : JSON.stringify(file.contents);
}

function linesOf(text: string): string[] {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  while (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();
  return lines;
}

/** One placed element waiting to be validated and lowered. */
interface Pending {
  kindId: string;
  role?: string;
  path: string;
  element: Element;
  /** The file's own JSON, its lines for a function, or a structure's data as first read. */
  original: Json;
  isFunction: boolean;
  isStructure: boolean;
}

/** Options of {@link censusOfPack}. */
export interface CensusOptions {
  /** How many problem samples to keep. */
  sampleLimit?: number;
  /** Validate and round trip (off for a timing-only read). */
  deep?: boolean;
  /** Place the files by their paths only, reading nothing but the metadata. */
  listingOnly?: boolean;
}

/**
 * Reads every file of an opened pack or mod and counts what becomes of it on `on`.
 *
 * @param samples Receives up to `sampleLimit` validation problems, for the README's causes.
 */
export async function censusOfPack(
  pack: OpenedPack,
  on: CensusTarget,
  samples: ProblemSample[],
  options: CensusOptions = {},
): Promise<PackCensus> {
  const census = emptyCensus();
  const sampleLimit = options.sampleLimit ?? 0;
  const deep = options.deep ?? true;
  const started = performance.now();
  const { listing } = pack;
  census.entries = listing.entries.length;
  census.totalBytes = listing.totalBytes;
  for (const entry of listing.entries)
    census.largestEntry = Math.max(census.largestEntry, entry.size);

  const root = findPackRoot(listing.entries);
  census.inFolder = root.prefix !== '';
  census.junk = root.junk.length;
  for (const entry of root.junk) {
    add(census.junkFolders, entry.path.includes('__MACOSX/') ? '__MACOSX' : 'junk files');
  }
  census.outsideRoot = root.outside.length;
  const read = (path: string): Promise<Uint8Array> => pack.read(`${root.prefix}${path}`);

  // pack.mcmeta and a Bedrock manifest first, for the identity and the overlays.
  let meta: PackMeta | null = null;
  const paths = root.entries.map((entry) => entry.path);
  if (paths.includes('pack.mcmeta')) {
    const answer = readPackMeta(await read('pack.mcmeta'));
    if (answer.ok) meta = answer.meta;
    census.meta = {
      read: answer.ok,
      packFormat: meta === null ? null : formatText(meta.packFormat),
      hasSupportedFormats: meta?.supportedFormats != null,
      hasMinMax: meta !== null && (meta.minFormat !== null || meta.maxFormat !== null),
      range:
        meta?.range == null ? null : `${formatText(meta.range.min)}-${formatText(meta.range.max)}`,
      coversTarget: null,
      newerThanTarget: null,
      overlays: meta?.overlays.length ?? 0,
      overlaysForTarget: 0,
      filterRules: meta?.filter.length ?? 0,
      features: meta?.features.length ?? 0,
      byteOrderMark: meta?.lenient.byteOrderMark ?? false,
      comments: meta?.lenient.comments ?? false,
      trailingCommas: meta?.lenient.trailingCommas ?? false,
      problems: meta?.problems.length ?? 0,
    };
  }
  let manifest: Json | undefined;
  if (paths.includes('manifest.json')) {
    try {
      manifest = parseLenientJsonBytes(await read('manifest.json')).value;
    } catch {
      manifest = undefined;
    }
  }
  const identity = identifyPack(paths, manifest === undefined ? {} : { manifest });
  census.kind = identity.kind;
  const isMod = identity.kind.endsWith('-mod');
  const layerFormat =
    identity.hasAssets && !identity.hasData
      ? on.target.packFormats.resource
      : on.target.packFormats.data;
  if (census.meta !== null && meta?.range != null) {
    census.meta.coversTarget = formatInRange(layerFormat, meta.range);
    census.meta.newerThanTarget =
      meta.range.min.major > layerFormat.major ||
      (meta.range.min.major === layerFormat.major && meta.range.min.minor > layerFormat.minor);
  }
  const overlayDirs = new Map<string, boolean>();
  for (const overlay of meta?.overlays ?? []) {
    const forTarget = overlay.formats !== null && formatInRange(layerFormat, overlay.formats);
    overlayDirs.set(overlay.directory, forTarget);
    if (forTarget && census.meta !== null) census.meta.overlaysForTarget += 1;
  }

  const pending: Pending[] = [];
  const project: Project = createEmptyProject('census');
  const structureProject: Project = createEmptyProject('census structures');
  const namespaces = new Map<string, Element[]>();
  const loadConditions: Counts = {};
  const langFiles: string[] = [];
  const modNamed: Counts = {};

  for (const entry of root.entries) {
    let path = entry.path;
    let overlay: string | null = null;
    const top = path.slice(0, Math.max(0, path.indexOf('/')));
    if (overlayDirs.has(top)) {
      overlay = overlayDirs.get(top) === true ? 'for this target' : 'for another version';
      add(census.overlayFiles, overlay);
      path = path.slice(top.length + 1);
    }
    const renamed = renamePlural(path);
    if (renamed !== null) {
      census.pluralFiles += 1;
      path = renamed;
    }
    const placed = placeFile(entry, path, on.places);
    add(census.categories, placed.category);
    const first = path.includes('/') ? path.slice(0, path.indexOf('/')) : '(root)';
    add(
      census.roots,
      first === 'assets' || first === 'data' || first === '(root)' ? first : 'other',
    );
    switch (placed.category) {
      case 'root':
        add(census.rootFiles, placed.name);
        break;
      case 'asset':
        add(census.assetsByRole, placed.role);
        break;
      case 'kept':
        add(census.keptByFolder, placed.folder);
        add(census.keptByOwner, placed.owner);
        break;
      case 'element':
        add(census.elementsByKind, placed.kindId);
        break;
      default:
        break;
    }
    if (isMod && placed.category !== 'kept') countModNames(path, modNamed, langFiles);
    if (options.listingOnly === true) continue;

    const isJson = path.endsWith('.json') || path.endsWith('.mcmeta');
    const wantsJson = isJson && (placed.category === 'element' || isMod) && !entry.tooLarge;
    const isStructure =
      placed.category === 'element' &&
      path.endsWith('.nbt') &&
      deep &&
      on.importStructure !== undefined;
    if (
      !wantsJson &&
      !isStructure &&
      !(placed.category === 'element' && path.endsWith('.mcfunction'))
    ) {
      if (placed.category === 'element') census.validation.skippedBinary += 1;
      continue;
    }
    if (entry.tooLarge) continue;
    let bytes: Uint8Array;
    try {
      bytes = await read(entry.path);
    } catch {
      add(census.categories, 'unreadable');
      continue;
    }
    if (placed.category !== 'element') {
      // A mod's JSON outside the places (a Mixin configuration, a refmap): conditions only.
      if (isJson) countLoadConditions(bytes, loadConditions);
      continue;
    }
    let original: Json;
    let isFunction = false;
    if (isStructure) {
      let imported: Json | null = null;
      const importStarted = performance.now();
      try {
        imported = (await on.importStructure?.(bytes)) ?? null;
      } catch {
        imported = null;
      }
      census.times.structureMs += performance.now() - importStarted;
      census.structures.files += 1;
      if (imported === null) {
        census.structures.refused += 1;
        continue;
      }
      original = imported;
    } else if (path.endsWith('.mcfunction')) {
      let text: string;
      try {
        text = utf8.decode(bytes);
      } catch {
        text = new TextDecoder().decode(bytes);
      }
      original = linesOf(text);
      isFunction = true;
    } else {
      census.json.files += 1;
      let strict = true;
      let parsed: Json | undefined;
      try {
        parsed = JSON.parse(utf8.decode(bytes)) as Json;
      } catch {
        strict = false;
      }
      if (!strict) {
        try {
          const lenient = parseLenientJsonBytes(bytes);
          parsed = lenient.value;
          census.json.lenientOnly += 1;
          add(census.json.notStrictByKind, placed.kindId);
          if (lenient.byteOrderMark) census.json.byteOrderMark += 1;
          if (lenient.comments) census.json.comments += 1;
          if (lenient.trailingCommas) census.json.trailingCommas += 1;
        } catch {
          census.json.notJson += 1;
          add(census.json.notStrictByKind, `${placed.kindId} (not JSON at all)`);
          continue;
        }
      } else {
        census.json.strict += 1;
        const losses = jsonLosses(utf8.decode(bytes));
        if (losses.duplicateKeys > 0) census.json.duplicateKeys += 1;
        if (losses.unsafeNumbers > 0) census.json.unsafeNumbers += 1;
      }
      original = parsed as Json;
      countLoadConditionsOf(original, loadConditions);
    }
    if (!deep || overlay === 'for another version') continue;
    const kind = on.kinds.get(placed.kindId);
    if (kind === undefined) continue;
    const data: Json = isFunction ? { lines: original } : original;
    let element: Element;
    try {
      element = createElement({
        id: `${placed.namespace}:${placed.idPath}` as ResourceLocation,
        kind: placed.kindId,
        data,
        now: () => '1970-01-01T00:00:00.000Z',
      });
    } catch {
      add(census.categories, 'id MSM does not accept');
      continue;
    }
    const list = namespaces.get(placed.namespace) ?? [];
    if (isStructure) {
      // Structures are checked at once against Minecraft's own ids, so the pack's largest data
      // never waits in memory; the project keeps only the template's id.
      await checkElement(
        { kindId: placed.kindId, path, element, original, isFunction, isStructure },
        on,
        structureProject,
        census,
        samples,
        sampleLimit,
      );
      list.push({ ...element, data: {} });
      namespaces.set(placed.namespace, list);
      continue;
    }
    list.push(element);
    namespaces.set(placed.namespace, list);
    pending.push({
      kindId: placed.kindId,
      ...(placed.role === undefined ? {} : { role: placed.role }),
      path,
      element,
      original,
      isFunction,
      isStructure,
    });
  }
  project.namespaces = [...namespaces].map(([name, elements]) => ({ name, elements, assets: [] }));

  for (const item of pending) {
    await checkElement(item, on, project, census, samples, sampleLimit);
  }
  if (isMod) census.mod = await modFacts(pack, root.prefix, paths, identity.kind, loadConditions);
  if (census.mod !== null) {
    if (options.listingOnly !== true) {
      for (const lang of langFiles) await countLangKeys(await read(lang), modNamed);
    }
    census.mod.named = modNamed;
  }
  census.times.readAllMs = Math.round(performance.now() - started);
  census.times.validateMs = Math.round(census.times.validateMs);
  census.times.lowerMs = Math.round(census.times.lowerMs);
  census.times.structureMs = Math.round(census.times.structureMs);
  for (const key of Object.keys(census.roundTrip.msByKind)) {
    census.roundTrip.msByKind[key] = Math.round(census.roundTrip.msByKind[key] as number);
  }
  return census;
}

async function checkElement(
  item: Pending,
  on: CensusTarget,
  project: Project,
  census: PackCensus,
  samples: ProblemSample[],
  sampleLimit: number,
): Promise<void> {
  const kind = on.kinds.get(item.kindId) as ElementKind;
  const v = census.validation;
  let node: ReturnType<SchemaContext['schemaIndex']['resolveSchemaRef']> | null = null;
  try {
    node = on.schema.schemaIndex.resolveSchemaRef(kind.schema);
  } catch {
    v.noSchema += 1;
  }
  const validateStarted = performance.now();
  if (node !== null) {
    v.checked += 1;
    add(v.checkedByKind, item.kindId);
    const hidden = kind.hiddenPaths ?? [];
    const problems = validateJson(item.element.data, node, {
      registries: on.schema.registries(project, kind.id),
    }).filter(
      (problem) => !hidden.some((h) => problem.path === h || problem.path.startsWith(`${h}/`)),
    );
    const errors = problems.filter((problem) => problem.severity === 'error');
    if (errors.length > 0) {
      v.failed += 1;
      add(v.failedByKind, item.kindId);
      const first = errors[0] as (typeof errors)[number];
      add(v.firstCode, first.code);
      v.firstCodeByKind[item.kindId] ??= {};
      add(v.firstCodeByKind[item.kindId] as Counts, first.code);
      if (samples.length < sampleLimit) {
        samples.push({
          kind: item.kindId,
          code: first.code,
          path: first.path,
          message: first.message,
          file: item.path,
        });
      }
    } else if (problems.length > 0) v.warningsOnly += 1;
    else v.clean += 1;
  }
  census.times.validateMs += performance.now() - validateStarted;
  // The dry round trip (ADR 0151 D7): lowered in memory and compared with the file.
  const rt = census.roundTrip;
  rt.checked += 1;
  const lowerStarted = performance.now();
  const reason = await roundTripReason(item, kind, on.target, on.importStructure);
  census.times.lowerMs += performance.now() - lowerStarted;
  add(rt.msByKind, item.kindId, performance.now() - lowerStarted);
  if (reason === 'same') rt.same += 1;
  add(rt.byReason, reason);
  rt.byKindReason[item.kindId] ??= {};
  add(rt.byKindReason[item.kindId] as Counts, reason);
}

async function roundTripReason(
  item: Pending,
  kind: ElementKind,
  target: TargetFacts,
  importStructure: CensusTarget['importStructure'],
): Promise<string> {
  let files: OutputFile[];
  try {
    files = await kind.lower(item.element, target);
  } catch {
    return 'lowering refused it';
  }
  const own = files.find((file) => file.path === item.path);
  if (own === undefined) return 'written at another path';
  if (item.isStructure) {
    if (!(own.contents instanceof Uint8Array) || importStructure === undefined) {
      return 'not a structure once written';
    }
    const again = await importStructure(own.contents).catch(() => null);
    if (again === null) return 'not a structure once written';
    const difference = firstDifference(item.original, again);
    return difference === null ? 'same' : 'structure read back differs';
  }
  if (item.isFunction) {
    const same = JSON.stringify(linesOf(textOf(own))) === JSON.stringify(item.original);
    return same ? 'same' : 'function text differs';
  }
  let lowered: Json;
  if (own.contents instanceof Uint8Array) {
    try {
      lowered = JSON.parse(textOf(own).replace(/^\uFEFF/, '')) as Json;
    } catch {
      return 'not JSON once written';
    }
  } else {
    // The exporters serialise a JSON value as it is; a copy stands for that here.
    lowered = JSON.parse(JSON.stringify(own.contents)) as Json;
  }
  const difference = firstDifference(item.original, lowered);
  if (difference === null) return 'same';
  return { adds: 'MSM adds a field', drops: 'MSM drops a field', changes: 'MSM changes a value' }[
    difference
  ];
}

/**
 * What `JSON.parse` loses from strict JSON text: a key written twice in one object (the last
 * wins) and whole numbers past 2^53, which a double does not hold exactly.
 */
export function jsonLosses(text: string): { duplicateKeys: number; unsafeNumbers: number } {
  const stack: (Set<string> | null)[] = [];
  let expectKey = false;
  let duplicateKeys = 0;
  let unsafeNumbers = 0;
  const n = text.length;
  let at = 0;
  const numberPattern = /-?(\d+)(\.(\d+))?([eE][+-]?\d+)?/y;
  while (at < n) {
    const c = text[at] as string;
    if (c === '"') {
      let end = at + 1;
      while (end < n && text[end] !== '"') end += text[end] === '\\' ? 2 : 1;
      const top = stack[stack.length - 1];
      if (expectKey && top instanceof Set) {
        let key: string;
        try {
          key = JSON.parse(text.slice(at, end + 1)) as string;
        } catch {
          key = text.slice(at, end + 1);
        }
        if (top.has(key)) duplicateKeys += 1;
        else top.add(key);
      }
      expectKey = false;
      at = end + 1;
      continue;
    }
    if (c === '{') {
      stack.push(new Set());
      expectKey = true;
    } else if (c === '[') {
      stack.push(null);
      expectKey = false;
    } else if (c === '}' || c === ']') {
      stack.pop();
      expectKey = false;
    } else if (c === ',') {
      expectKey = stack[stack.length - 1] instanceof Set;
    } else if (c === '-' || (c >= '0' && c <= '9')) {
      numberPattern.lastIndex = at;
      const match = numberPattern.exec(text);
      if (match !== null) {
        // A whole number past 2^53 (a seed, a long): Java reads it exactly, a double does not.
        if (match[2] === undefined && match[4] === undefined) {
          if (!Number.isSafeInteger(Number(match[0]))) unsafeNumbers += 1;
        }
        at += Math.max(1, match[0].length);
        continue;
      }
    }
    at += 1;
  }
  return { duplicateKeys, unsafeNumbers };
}

const CONDITION_KEYS = ['fabric:load_conditions', 'neoforge:conditions', 'forge:conditions'];

function countLoadConditionsOf(json: Json, counts: Counts): void {
  if (!isObject(json)) return;
  for (const key of CONDITION_KEYS) if (key in json) add(counts, key);
}

function countLoadConditions(bytes: Uint8Array, counts: Counts): void {
  try {
    countLoadConditionsOf(parseLenientJsonBytes(bytes).value, counts);
  } catch {
    // Not JSON: nothing to count.
  }
}

/** C10's counts from one path of a mod (its own namespaces only). */
function countModNames(path: string, named: Counts, langFiles: string[]): void {
  const split = splitPackPath(path);
  if (split === null || split.namespace === 'minecraft') return;
  const { root, rest } = split;
  if (root === 'assets') {
    if (rest.startsWith('blockstates/') && rest.endsWith('.json')) add(named, 'block states');
    else if (rest.startsWith('items/') && rest.endsWith('.json')) add(named, 'item definitions');
    else if (rest.startsWith('models/item/')) add(named, 'item models');
    else if (rest.startsWith('textures/entity/') && rest.endsWith('.png')) {
      add(named, 'entity pictures');
    } else if (rest === 'lang/en_us.json') langFiles.push(path);
  } else if (rest.startsWith('loot_table/entities/') || rest.startsWith('loot_table/entity/')) {
    add(named, 'entity loot tables');
  } else if (rest.startsWith('loot_table/blocks/') || rest.startsWith('loot_table/block/')) {
    add(named, 'block loot tables');
  }
}

async function countLangKeys(bytes: Uint8Array, named: Counts): Promise<void> {
  let json: Json;
  try {
    json = parseLenientJsonBytes(bytes).value;
  } catch {
    return;
  }
  if (!isObject(json)) return;
  for (const key of Object.keys(json)) {
    const parts = key.split('.');
    if (parts.length !== 3 || parts[1] === 'minecraft') continue;
    if (parts[0] === 'block') add(named, 'language: blocks');
    else if (parts[0] === 'item') add(named, 'language: items');
    else if (parts[0] === 'entity') add(named, 'language: mobs and things');
  }
}

const IDENTITY_FILES = [
  'fabric.mod.json',
  'quilt.mod.json',
  'META-INF/mods.toml',
  'META-INF/neoforge.mods.toml',
  'mcmod.info',
  'pack.mcmeta',
];

/** Whether a dotted class name is one of Minecraft's by Mojang's names, by `class_NNN`, or other. */
export function mixinTargetFamily(name: string): string {
  if (/(^|\.)class_\d+(\$|$)/.test(name)) return "Minecraft's class by number (class_NNN)";
  if (name.startsWith('net.minecraft.') || name.startsWith('com.mojang.')) {
    return "Minecraft's class by Mojang's name";
  }
  return 'another class (a library or mod)';
}

async function modFacts(
  pack: OpenedPack,
  prefix: string,
  paths: readonly string[],
  kind: string,
  loadConditions: Counts,
): Promise<ModFacts> {
  const read = (path: string): Promise<Uint8Array> => pack.read(`${prefix}${path}`);
  const present = new Set(paths);
  const facts: ModFacts = {
    loader: kind.replace(/-mod$/, ''),
    metaRead: false,
    classes: paths.filter((path) => path.endsWith('.class')).length,
    mixinConfigs: 0,
    mixinClassesListed: 0,
    mixinClassesRead: 0,
    mixinTargets: {},
    entrypointKinds: {},
    nestedJars: paths.filter((path) => path.startsWith('META-INF/jars/')).length,
    accessWidener: false,
    loadConditions,
    identityFiles: IDENTITY_FILES.filter((file) => present.has(file)),
    licences: [],
    named: {},
  };
  let metas: ModMeta[] = [];
  try {
    if (kind === 'fabric-mod') {
      const answer = readFabricModJson(await read('fabric.mod.json'));
      if (answer.ok) metas = [answer.meta];
    } else if (kind === 'quilt-mod') {
      const answer = readQuiltModJson(await read('quilt.mod.json'));
      if (answer.ok) metas = [answer.meta];
    } else if (kind === 'neoforge-mod') {
      metas = readModsToml(await read('META-INF/neoforge.mods.toml'), 'neoforge');
    } else if (kind === 'forge-mod') {
      metas = readModsToml(await read('META-INF/mods.toml'), 'forge');
    }
  } catch {
    metas = [];
  }
  facts.metaRead = metas.length > 0;
  const configs = new Set<string>();
  for (const meta of metas) {
    for (const licence of meta.licences) facts.licences.push(licence);
    for (const entry of meta.entrypoints)
      add(facts.entrypointKinds, entry.kind, entry.classNames.length);
    for (const mixin of meta.mixins) configs.add(mixin.config);
    if (meta.accessWidener !== null) facts.accessWidener = true;
    facts.nestedJars = Math.max(facts.nestedJars, meta.jars.length);
  }
  // Forge and NeoForge name their Mixin configurations in the manifest or the TOML; count files.
  if (kind !== 'fabric-mod' && kind !== 'quilt-mod') {
    for (const path of paths) if (/^[^/]*mixins?[^/]*\.json$/i.test(path)) configs.add(path);
  }
  facts.mixinConfigs = configs.size;
  for (const config of configs) {
    if (!present.has(config)) continue;
    let parsed: ReturnType<typeof readMixinConfig>;
    try {
      parsed = readMixinConfig(await read(config));
    } catch {
      parsed = null;
    }
    if (parsed === null) continue;
    for (const name of [...parsed.mixins, ...parsed.client, ...parsed.server]) {
      facts.mixinClassesListed += 1;
      const classPath = mixinClassPath(parsed, name);
      if (!present.has(classPath)) {
        add(facts.mixinTargets, 'class file not found');
        continue;
      }
      let names: ReturnType<typeof readClassNames>;
      try {
        names = readClassNames(await read(classPath));
      } catch {
        names = null;
      }
      if (names === null) {
        add(facts.mixinTargets, 'class file not read');
        continue;
      }
      facts.mixinClassesRead += 1;
      if (names.mixinTargets.length === 0) add(facts.mixinTargets, 'no @Mixin target named');
      for (const target of names.mixinTargets) add(facts.mixinTargets, mixinTargetFamily(target));
    }
  }
  return facts;
}
