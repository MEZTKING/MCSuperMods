/**
 * The structural checks of `check-bedrock-addon` (ADR 0155 D14): what a Bedrock add-on must hold
 * for Bedrock to take it, checked without Bedrock. Every rule's names come from the paired
 * version's add-on facts; nothing here is a version literal.
 *
 * - **manifest**: both manifests well formed, of the facts' format, with the facts' module types.
 * - **uuid**: four valid UUIDs, all different.
 * - **dependency**: the facts' dependent pack depends on the other by its UUID and version, and
 *   the other does not depend back (never both ways, A7).
 * - **folder**: every file in a folder its pack takes, with an ending that folder takes; the
 *   shared lists at their facts' paths.
 * - **identifier**: every identifier and picture short name within the facts' rules, no reserved
 *   namespace, and every path of lower case-safe characters.
 * - **reference**: every picture, geometry, animation, render controller, loot table, sound,
 *   function, item, block, mob and language key a file names exists in the add-on or is a name
 *   in the facts.
 * - **leftover**: no `$msm` reference left in any text.
 * - **format**: block and item files at least the facts' format version (A2).
 * - **json**: every `.json` file parses.
 * - **structure**: every `.mcstructure` reads with MSM's reader and names only blocks Bedrock or
 *   the add-on has.
 * - **icon**: each `pack_icon.png` a square PNG of at most 256 pixels a side (A7).
 * - **origin**: given an export's list of origins, every file is the project's or MSM's own, and
 *   no file is without one.
 * - **zip**: each zip's entries sorted, with one fixed time.
 *
 * @packageDocumentation
 */

import { readMcstructure } from '@msm/interop';
import type {
  BedrockAddonFacts,
  BedrockBehaviourFileFacts,
  BedrockBehaviourFolder,
  BedrockFileType,
} from '@msm/plugin-api';
import type { Addon, PackFiles } from './addon.ts';
import type { Pack } from './schemas.ts';

/** The checks, by name. */
export type CheckName =
  | 'manifest'
  | 'uuid'
  | 'dependency'
  | 'folder'
  | 'identifier'
  | 'reference'
  | 'leftover'
  | 'format'
  | 'json'
  | 'structure'
  | 'icon'
  | 'origin'
  | 'zip'
  | 'schema'
  | 'determinism';

/** One thing a check found wrong. */
export interface Finding {
  check: CheckName;
  pack?: Pack;
  path?: string;
  message: string;
}

/** Where a file of the add-on came from, as the exporter lists it. */
export interface FileOrigin {
  pack: Pack;
  path: string;
  from: { element: { id: string; kind: string } } | { asset: string } | { msm: string };
}

/** What the structural checks may also be given. */
export interface CheckContext {
  /** The export's list of every file's origin. */
  origins?: readonly FileOrigin[];
  /** The project's elements, by kind and id, for the origin check. */
  elements?: readonly { id: string; kind: string }[];
  /** The project's assets by path, for the origin check. */
  assets?: ReadonlySet<string>;
}

const decoder = new TextDecoder('utf-8', { fatal: true });
const PACKS: readonly Pack[] = ['behaviour', 'resources'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const TEXT_ENDINGS = ['.json', '.lang', '.mcfunction', '.txt'];
/** Picture endings Bedrock reads, `.png` first. */
const PICTURE_ENDINGS = ['.png', '.tga'];
/** Sound endings Bedrock reads. */
const SOUND_ENDINGS = ['.ogg', '.wav', '.fsb'];

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
type JsonObject = { [key: string]: Json };

function isObject(value: unknown): value is JsonObject {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** A version string's numbers (`1.26.0` to `[1, 26, 0]`). */
function versionNumbers(text: string): number[] {
  return text.split('.').map((part) => Number.parseInt(part, 10));
}

/** Compares two dotted versions: negative when `a` is older. */
export function compareVersions(a: string, b: string): number {
  const x = versionNumbers(a);
  const y = versionNumbers(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0);
    if (Number.isNaN(d)) return Number.NaN;
    if (d !== 0) return d;
  }
  return 0;
}

/** The parsed JSON files and texts of one pack. */
interface ReadPack {
  files: PackFiles;
  json: Map<string, Json>;
  text: Map<string, string>;
}

/** Everything the reference check looks up, gathered once. */
interface Index {
  terrain: Set<string>;
  items: Set<string>;
  geometries: Set<string>;
  animations: Set<string>;
  renderControllers: Set<string>;
  sounds: Set<string>;
  behaviourBlocks: Set<string>;
  behaviourItems: Set<string>;
  behaviourEntities: Set<string>;
  clientEntities: Set<string>;
  /** Language keys of each pack's `en_US` file. */
  english: Record<Pack, Set<string>>;
  /** Language keys of each pack's every file. */
  langs: Record<Pack, Map<string, Set<string>>>;
}

/** Runs every structural check over an add-on read for checking. */
export function structuralChecks(
  addon: Addon,
  facts: BedrockAddonFacts,
  context: CheckContext = {},
): Finding[] {
  const out: Finding[] = [];
  const add = (check: CheckName, message: string, pack?: Pack, path?: string): void => {
    out.push({
      check,
      message,
      ...(pack !== undefined ? { pack } : {}),
      ...(path !== undefined ? { path } : {}),
    });
  };
  for (const stray of addon.stray) add('folder', `${stray}: not part of either pack`);
  const read: Partial<Record<Pack, ReadPack>> = {};
  for (const pack of PACKS) {
    const files = addon.packs[pack];
    if (files === undefined) {
      add('manifest', `the add-on has no ${pack} pack`);
      continue;
    }
    read[pack] = readPack(files, pack, add);
  }
  manifests(read, facts, add);
  for (const pack of PACKS) {
    const one = read[pack];
    if (one === undefined) continue;
    folders(one, pack, facts, add);
    leftovers(one, pack, add);
    formats(one, pack, facts, add);
    icon(one, pack, facts, add);
  }
  const index = indexOf(read, facts);
  identifiers(read, facts, add);
  references(read, facts, index, add);
  structures(read, facts, index, add);
  if (context.origins !== undefined) origins(read, context, add);
  for (const zip of addon.zips) zipOrder(zip.name, zip.bytes, add);
  return out;
}

type Add = (check: CheckName, message: string, pack?: Pack, path?: string) => void;

function readPack(files: PackFiles, pack: Pack, add: Add): ReadPack {
  const json = new Map<string, Json>();
  const text = new Map<string, string>();
  for (const [path, bytes] of files) {
    if (!TEXT_ENDINGS.some((ending) => path.endsWith(ending))) continue;
    let words: string;
    try {
      words = decoder.decode(bytes);
    } catch {
      add('json', 'is not UTF-8 text', pack, path);
      continue;
    }
    text.set(path, words);
    if (path.endsWith('.json')) {
      try {
        json.set(path, JSON.parse(words) as Json);
      } catch (error) {
        add('json', `does not parse: ${(error as Error).message}`, pack, path);
      }
    }
  }
  return { files, json, text };
}

interface Manifest {
  header: { uuid: string; version: number[] };
  modules: { uuid: string }[];
  dependencies: { uuid?: string; version?: unknown }[];
}

function manifests(
  read: Partial<Record<Pack, ReadPack>>,
  facts: BedrockAddonFacts,
  add: Add,
): void {
  const found: Partial<Record<Pack, Manifest>> = {};
  const path = facts.paths.manifest;
  const isVersion = (value: unknown): value is number[] =>
    Array.isArray(value) &&
    value.length === 3 &&
    value.every((part) => Number.isInteger(part) && (part as number) >= 0);
  for (const pack of PACKS) {
    const one = read[pack];
    if (one === undefined) continue;
    const json = one.json.get(path);
    if (!isObject(json)) {
      add('manifest', 'has no manifest.json', pack);
      continue;
    }
    if (json.format_version !== facts.manifest.formatVersion) {
      add(
        'manifest',
        `format_version is ${JSON.stringify(json.format_version)}, not ${facts.manifest.formatVersion}`,
        pack,
        path,
      );
    }
    const header = json.header;
    if (!isObject(header)) {
      add('manifest', 'has no header', pack, path);
      continue;
    }
    for (const field of ['name', 'description']) {
      if (typeof header[field] !== 'string' || header[field] === '') {
        add('manifest', `header.${field} is not a non-empty text`, pack, path);
      }
    }
    if (!isVersion(header.version))
      add('manifest', 'header.version is not three numbers', pack, path);
    const engine = header.min_engine_version;
    if (
      !Array.isArray(engine) ||
      engine.length !== facts.minEngineVersion.length ||
      engine.some((part, i) => part !== facts.minEngineVersion[i])
    ) {
      add(
        'manifest',
        `header.min_engine_version is ${JSON.stringify(engine)}, not ${JSON.stringify(facts.minEngineVersion)}`,
        pack,
        path,
      );
    }
    const modules = Array.isArray(json.modules) ? json.modules.filter(isObject) : [];
    if (modules.length === 0) add('manifest', 'has no modules', pack, path);
    for (const module of modules) {
      if (module.type !== facts.manifest.modules[pack]) {
        add(
          'manifest',
          `a module's type is ${JSON.stringify(module.type)}, not ${facts.manifest.modules[pack]}`,
          pack,
          path,
        );
      }
      if (!isVersion(module.version))
        add('manifest', "a module's version is not three numbers", pack, path);
    }
    const dependencies = Array.isArray(json.dependencies) ? json.dependencies.filter(isObject) : [];
    found[pack] = {
      header: {
        uuid: String(header.uuid),
        version: isVersion(header.version) ? header.version : [],
      },
      modules: modules.map((module) => ({ uuid: String(module.uuid) })),
      dependencies: dependencies.map((dependency) => ({
        ...(typeof dependency.uuid === 'string' ? { uuid: dependency.uuid } : {}),
        version: dependency.version,
      })),
    };
  }
  const uuids: { pack: Pack; uuid: string; what: string }[] = [];
  for (const pack of PACKS) {
    const one = found[pack];
    if (one === undefined) continue;
    uuids.push({ pack, uuid: one.header.uuid, what: 'header' });
    for (const module of one.modules) uuids.push({ pack, uuid: module.uuid, what: 'module' });
  }
  const seen = new Map<string, string>();
  for (const { pack, uuid, what } of uuids) {
    if (!UUID.test(uuid))
      add('uuid', `the ${what} UUID ${JSON.stringify(uuid)} is not a UUID`, pack, path);
    const before = seen.get(uuid);
    if (before !== undefined)
      add('uuid', `the ${what} UUID ${uuid} is also the ${before} UUID`, pack, path);
    seen.set(uuid, `${pack} ${what}`);
  }
  const dependent = facts.manifest.dependent;
  const other: Pack = dependent === 'behaviour' ? 'resources' : 'behaviour';
  const a = found[dependent];
  const b = found[other];
  if (a !== undefined && b !== undefined) {
    const on = a.dependencies.find((dependency) => dependency.uuid === b.header.uuid);
    if (on === undefined) {
      add('dependency', `does not depend on the ${other} pack`, dependent, path);
    } else if (JSON.stringify(on.version) !== JSON.stringify(b.header.version)) {
      add(
        'dependency',
        `depends on the ${other} pack's version ${JSON.stringify(on.version)}, not ${JSON.stringify(b.header.version)}`,
        dependent,
        path,
      );
    }
    if (b.dependencies.some((dependency) => dependency.uuid === a.header.uuid)) {
      add(
        'dependency',
        `depends back on the ${dependent} pack: a dependency both ways`,
        other,
        path,
      );
    }
  }
}

/** The folders a pack takes and the endings in each, from the facts' paths. */
function folderRules(pack: Pack, facts: BedrockAddonFacts): Map<string, (path: string) => boolean> {
  const paths = facts.paths;
  const ext = paths.extensions;
  const rules = new Map<string, (path: string) => boolean>();
  const json = (path: string): boolean => path.endsWith('.json');
  const texts = (path: string): boolean =>
    path === paths.languagesList || (path.endsWith(ext.lang) && path.split('/').length === 2);
  rules.set(paths.texts, texts);
  if (pack === 'behaviour') {
    const b = paths.behaviour;
    for (const folder of [b.blocks, b.items, b.entities, b.spawnRules, b.recipes, b.lootTables]) {
      rules.set(folder, json);
    }
    rules.set(b.functions, (path) => path === b.tickList || path.endsWith(ext.function));
    rules.set(b.structures, (path) => path.endsWith(ext.structure));
  } else {
    const r = paths.resources;
    const lists = [r.terrainTextureList, r.itemTextureList, r.flipbookList];
    const pictures = [r.blockTextures, r.itemTextures, r.entityTextures];
    rules.set(
      top(r.blockTextures),
      (path) =>
        lists.includes(path) ||
        (pictures.some((folder) => path.startsWith(`${folder}/`)) &&
          PICTURE_ENDINGS.some((ending) => path.endsWith(ending))),
    );
    rules.set(
      r.sounds,
      (path) =>
        path === r.soundDefinitions || SOUND_ENDINGS.some((ending) => path.endsWith(ending)),
    );
    rules.set(r.clientEntities, (path) => path.endsWith(ext.clientEntity));
    rules.set(
      top(r.blockModels),
      (path) =>
        [r.blockModels, r.entityModels].some((folder) => path.startsWith(`${folder}/`)) &&
        path.endsWith('.geo.json'),
    );
    rules.set(r.animations, json);
    rules.set(r.animationControllers, json);
  }
  return rules;
}

function top(path: string): string {
  return path.split('/')[0] as string;
}

/**
 * The behaviour pack's folder rule from the facts' `behaviourFiles` (plugin API 1.56.0, ADR 0160
 * D4), the one list a project's own Bedrock files are held to as well: the folder whose path the
 * file is under (the longest that matches), then an ending it takes or a file it names, and no
 * folder below a flat one. `undefined` for a file under no folder the pack takes.
 */
function behaviourRule(
  files: BedrockBehaviourFileFacts,
  path: string,
): ((path: string) => boolean) | undefined {
  let found: BedrockBehaviourFolder | undefined;
  for (const folder of files.folders) {
    if (!path.startsWith(`${folder.path}/`)) continue;
    if (found === undefined || folder.path.length > found.path.length) found = folder;
  }
  if (found === undefined) return undefined;
  const folder = found;
  return (one) => {
    const inside = one.slice(folder.path.length + 1);
    if (folder.files?.includes(inside) === true) return true;
    if (folder.flat === true && inside.includes('/')) return false;
    return folder.endings.some((ending) => inside.endsWith(ending));
  };
}

function folders(one: ReadPack, pack: Pack, facts: BedrockAddonFacts, add: Add): void {
  const paths = facts.paths;
  const fromFacts = pack === 'behaviour' ? facts.behaviourFiles : undefined;
  const rootFiles = new Set(fromFacts?.rootFiles ?? [paths.manifest, paths.icon]);
  if (pack === 'resources') {
    rootFiles.add(paths.resources.blocksList);
    rootFiles.add(paths.resources.soundsList);
  }
  const rules = folderRules(pack, facts);
  const ruleOf = (path: string): ((path: string) => boolean) | undefined =>
    fromFacts === undefined ? rules.get(top(path)) : behaviourRule(fromFacts, path);
  for (const path of one.files.keys()) {
    if (
      !path
        .split('/')
        .every((part) => /^[A-Za-z0-9_.-]+$/.test(part) && part !== '.' && part !== '..')
    ) {
      add(
        'folder',
        'has a name Bedrock may not read (only letters, digits, _, - and .)',
        pack,
        path,
      );
      continue;
    }
    if (!path.includes('/')) {
      if (!rootFiles.has(path)) add('folder', 'is not a file a pack keeps at its root', pack, path);
      continue;
    }
    const rule = ruleOf(path);
    if (rule === undefined)
      add('folder', `is in a folder the ${pack} pack does not take`, pack, path);
    else if (!rule(path)) add('folder', 'is not a file its folder takes', pack, path);
  }
}

function leftovers(one: ReadPack, pack: Pack, add: Add): void {
  for (const [path, text] of one.text) {
    if (text.includes('$msm')) add('leftover', 'still holds a `$msm` reference', pack, path);
  }
}

/** The file type of a document, by its top-level key. */
function typeOf(json: Json): BedrockFileType | undefined {
  if (!isObject(json)) return undefined;
  if ('minecraft:block' in json) return 'block';
  if ('minecraft:item' in json) return 'item';
  return undefined;
}

function formats(one: ReadPack, pack: Pack, facts: BedrockAddonFacts, add: Add): void {
  for (const [path, json] of one.json) {
    const type = typeOf(json);
    if (type === undefined || !isObject(json)) continue;
    const least = facts.formatVersions[type];
    const version = json.format_version;
    if (least === null) continue;
    if (typeof version !== 'string') {
      add('format', `has no format_version (at least ${least})`, pack, path);
    } else if (!(compareVersions(version, least) >= 0)) {
      add('format', `is a ${type} file of format ${version}, below ${least}`, pack, path);
    }
  }
}

function icon(one: ReadPack, pack: Pack, facts: BedrockAddonFacts, add: Add): void {
  const bytes = one.files.get(facts.paths.icon);
  if (bytes === undefined) return;
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (bytes.length < 24 || png.some((byte, i) => bytes[i] !== byte)) {
    add('icon', 'is not a PNG', pack, facts.paths.icon);
    return;
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const width = view.getUint32(16);
  const height = view.getUint32(20);
  if (width !== height || width > 256 || width === 0) {
    add(
      'icon',
      `is ${width} by ${height} pixels: it must be square and at most 256 a side`,
      pack,
      facts.paths.icon,
    );
  }
}

/** Every string a value holds at the given keys, anywhere inside it. */
function stringsAt(value: Json, keys: readonly string[], out: string[] = []): string[] {
  if (Array.isArray(value)) {
    for (const item of value) stringsAt(item, keys, out);
  } else if (isObject(value)) {
    for (const [key, item] of Object.entries(value)) {
      if (keys.includes(key) && typeof item === 'string') out.push(item);
      else stringsAt(item, keys, out);
    }
  }
  return out;
}

function langKeys(text: string): Set<string> {
  const keys = new Set<string>();
  for (const line of text.split('\n')) {
    const at = line.indexOf('=');
    if (at > 0 && !line.startsWith('##')) keys.add(line.slice(0, at));
  }
  return keys;
}

function filesUnder(one: ReadPack | undefined, folder: string): [string, Json][] {
  if (one === undefined) return [];
  return [...one.json].filter(([path]) => path.startsWith(`${folder}/`));
}

function description(json: Json, key: string): JsonObject | undefined {
  if (!isObject(json)) return undefined;
  const body = json[key];
  return isObject(body) && isObject(body.description) ? body.description : undefined;
}

function indexOf(read: Partial<Record<Pack, ReadPack>>, facts: BedrockAddonFacts): Index {
  const r = read.resources;
  const b = read.behaviour;
  const paths = facts.paths;
  const keys = (path: string): Set<string> => {
    const json = r?.json.get(path);
    return new Set(
      isObject(json) && isObject(json.texture_data) ? Object.keys(json.texture_data) : [],
    );
  };
  const geometries = new Set<string>([
    facts.blocks.geometries.fullBlock,
    facts.blocks.geometries.cross,
  ]);
  for (const folder of [paths.resources.blockModels, paths.resources.entityModels]) {
    for (const [, json] of filesUnder(r, folder)) {
      if (!isObject(json)) continue;
      const list = json['minecraft:geometry'];
      if (Array.isArray(list)) {
        for (const one of list) {
          const id =
            isObject(one) && isObject(one.description) ? one.description.identifier : undefined;
          if (typeof id === 'string') geometries.add(id);
        }
      }
      for (const key of Object.keys(json))
        if (key.startsWith('geometry.')) geometries.add(key.split(':')[0] as string);
    }
  }
  const animations = new Set<string>();
  for (const [, json] of filesUnder(r, paths.resources.animations)) {
    if (isObject(json) && isObject(json.animations))
      for (const key of Object.keys(json.animations)) animations.add(key);
  }
  for (const [, json] of filesUnder(r, paths.resources.animationControllers)) {
    if (isObject(json) && isObject(json.animation_controllers)) {
      for (const key of Object.keys(json.animation_controllers)) animations.add(key);
    }
  }
  const soundDefinitions = r?.json.get(paths.resources.soundDefinitions);
  const sounds = new Set<string>(
    isObject(soundDefinitions) && isObject(soundDefinitions.sound_definitions)
      ? Object.keys(soundDefinitions.sound_definitions)
      : [],
  );
  const ids = (one: ReadPack | undefined, folder: string, key: string): Set<string> =>
    new Set(
      filesUnder(one, folder)
        .map(([, json]) => description(json, key)?.identifier)
        .filter((id): id is string => typeof id === 'string'),
    );
  const langs = { behaviour: new Map(), resources: new Map() } as Index['langs'];
  for (const pack of PACKS) {
    const one = read[pack];
    if (one === undefined) continue;
    for (const [path, text] of one.text) {
      if (path.startsWith(`${paths.texts}/`) && path.endsWith(paths.extensions.lang)) {
        langs[pack].set(
          path.slice(paths.texts.length + 1, -paths.extensions.lang.length),
          langKeys(text),
        );
      }
    }
  }
  return {
    terrain: keys(paths.resources.terrainTextureList),
    items: keys(paths.resources.itemTextureList),
    geometries,
    animations,
    renderControllers: new Set([facts.entities.renderController]),
    sounds,
    behaviourBlocks: ids(b, paths.behaviour.blocks, 'minecraft:block'),
    behaviourItems: ids(b, paths.behaviour.items, 'minecraft:item'),
    behaviourEntities: ids(b, paths.behaviour.entities, 'minecraft:entity'),
    clientEntities: ids(r, paths.resources.clientEntities, 'minecraft:client_entity'),
    english: {
      behaviour: langs.behaviour.get('en_US') ?? new Set(),
      resources: langs.resources.get('en_US') ?? new Set(),
    },
    langs,
  };
}

function identifiers(
  read: Partial<Record<Pack, ReadPack>>,
  facts: BedrockAddonFacts,
  add: Add,
): void {
  const rules = facts.identifiers;
  const part = new RegExp(rules.pattern);
  const check = (id: string, pack: Pack, path: string, what: string): void => {
    const colon = id.indexOf(':');
    const namespace = id.slice(0, colon);
    const name = id.slice(colon + 1);
    if (colon < 0 || !part.test(namespace) || !part.test(name)) {
      add(
        'identifier',
        `${what} ${JSON.stringify(id)} is not namespace:name within ${rules.pattern}`,
        pack,
        path,
      );
    } else if (rules.reserved.includes(namespace)) {
      add(
        'identifier',
        `${what} ${JSON.stringify(id)} is in the reserved namespace ${namespace}`,
        pack,
        path,
      );
    } else if (rules.maxLength !== null && id.length > rules.maxLength) {
      add(
        'identifier',
        `${what} ${JSON.stringify(id)} is longer than ${rules.maxLength}`,
        pack,
        path,
      );
    }
  };
  const defining: readonly [Pack, string][] = [
    ['behaviour', 'minecraft:block'],
    ['behaviour', 'minecraft:item'],
    ['behaviour', 'minecraft:entity'],
    ['behaviour', 'minecraft:spawn_rules'],
    ['behaviour', 'minecraft:recipe_shaped'],
    ['behaviour', 'minecraft:recipe_shapeless'],
    ['behaviour', 'minecraft:recipe_furnace'],
    ['behaviour', 'minecraft:recipe_smithing_transform'],
    ['behaviour', 'minecraft:recipe_brewing_mix'],
    ['resources', 'minecraft:client_entity'],
  ];
  for (const [pack, key] of defining) {
    for (const [path, json] of read[pack]?.json ?? []) {
      const id = description(json, key)?.identifier;
      if (id === undefined) continue;
      if (typeof id !== 'string')
        add('identifier', 'has an identifier that is not text', pack, path);
      else check(id, pack, path, 'the identifier');
    }
  }
  for (const list of [
    facts.paths.resources.terrainTextureList,
    facts.paths.resources.itemTextureList,
  ]) {
    const json = read.resources?.json.get(list);
    if (!isObject(json) || !isObject(json.texture_data)) continue;
    for (const name of Object.keys(json.texture_data)) {
      const pieces = name.split(':');
      if (pieces.length > 2 || pieces.some((piece) => !part.test(piece))) {
        add(
          'identifier',
          `the picture name ${JSON.stringify(name)} is not within ${rules.pattern}`,
          'resources',
          list,
        );
      }
    }
  }
}

function references(
  read: Partial<Record<Pack, ReadPack>>,
  facts: BedrockAddonFacts,
  index: Index,
  add: Add,
): void {
  const paths = facts.paths;
  const r = read.resources;
  const b = read.behaviour;
  const hasFile = (one: ReadPack | undefined, base: string, endings: readonly string[]): boolean =>
    one !== undefined && endings.some((ending) => one.files.has(`${base}${ending}`));
  const projectItem = (name: string): boolean => {
    const id = name.replace(/:\d+$/, '');
    if (id.startsWith('minecraft:') || !id.includes(':')) return true;
    return index.behaviourItems.has(id) || index.behaviourBlocks.has(id);
  };
  const needKey = (pack: Pack, key: string, path: string): void => {
    if (!index.english[pack].has(key))
      add('reference', `names the words ${key}, which en_US.lang lacks`, pack, path);
  };
  const keyOf = (form: string, id: string): string => form.replace('<identifier>', id);

  // Pictures in the lists, and the flipbook's.
  for (const list of [paths.resources.terrainTextureList, paths.resources.itemTextureList]) {
    const json = r?.json.get(list);
    if (!isObject(json) || !isObject(json.texture_data)) continue;
    for (const [name, entry] of Object.entries(json.texture_data)) {
      const textures = isObject(entry) ? entry.textures : undefined;
      const all =
        typeof textures === 'string' ? [textures] : Array.isArray(textures) ? textures : [];
      if (all.length === 0)
        add('reference', `the picture ${name} names no file`, 'resources', list);
      for (const one of all) {
        const file =
          typeof one === 'string'
            ? one
            : isObject(one) && typeof one.path === 'string'
              ? one.path
              : undefined;
        if (file === undefined || !hasFile(r, file, PICTURE_ENDINGS)) {
          add(
            'reference',
            `the picture ${name} names ${JSON.stringify(file)}, which the pack lacks`,
            'resources',
            list,
          );
        }
      }
    }
  }
  const flipbook = r?.json.get(paths.resources.flipbookList);
  if (Array.isArray(flipbook)) {
    for (const entry of flipbook.filter(isObject)) {
      const file = entry.flipbook_texture;
      if (typeof file !== 'string' || !hasFile(r, file, PICTURE_ENDINGS)) {
        add(
          'reference',
          `a flipbook names ${JSON.stringify(file)}, which the pack lacks`,
          'resources',
          paths.resources.flipbookList,
        );
      }
      if (typeof entry.atlas_tile !== 'string' || !index.terrain.has(entry.atlas_tile)) {
        add(
          'reference',
          `a flipbook's atlas_tile ${JSON.stringify(entry.atlas_tile)} is not in terrain_texture.json`,
          'resources',
          paths.resources.flipbookList,
        );
      }
    }
  }

  // Blocks.
  for (const [path, json] of filesUnder(b, paths.behaviour.blocks)) {
    const body = isObject(json) ? json['minecraft:block'] : undefined;
    if (!isObject(body)) continue;
    const id = description(json, 'minecraft:block')?.identifier;
    const groups = [
      body.components,
      ...(Array.isArray(body.permutations)
        ? body.permutations.map((one) => (isObject(one) ? one.components : null))
        : []),
    ];
    for (const components of groups) {
      if (!isObject(components)) continue;
      const instances = components[facts.blocks.components.materialInstances];
      if (isObject(instances)) {
        for (const [face, instance] of Object.entries(instances)) {
          if (typeof instance === 'string') {
            if (!(instance in instances))
              add(
                'reference',
                `the face ${face} names the instance ${instance}, which the block lacks`,
                'behaviour',
                path,
              );
          } else if (
            isObject(instance) &&
            typeof instance.texture === 'string' &&
            !index.terrain.has(instance.texture)
          ) {
            add(
              'reference',
              `names the picture ${instance.texture}, which terrain_texture.json lacks`,
              'behaviour',
              path,
            );
          }
        }
      }
      const geometry = components[facts.blocks.components.geometry];
      const geometryId =
        typeof geometry === 'string'
          ? geometry
          : isObject(geometry)
            ? geometry.identifier
            : undefined;
      if (typeof geometryId === 'string') {
        if (facts.blocks.geometries.reserved.includes(geometryId)) {
          add('reference', `names the reserved geometry ${geometryId}`, 'behaviour', path);
        } else if (!index.geometries.has(geometryId)) {
          add(
            'reference',
            `names the geometry ${geometryId}, which the resource pack lacks`,
            'behaviour',
            path,
          );
        }
      }
      const loot = components[facts.blocks.components.loot];
      if (typeof loot === 'string' && loot.endsWith('.json') && !b?.files.has(loot)) {
        add('reference', `drops by ${loot}, which the behaviour pack lacks`, 'behaviour', path);
      }
    }
    if (typeof id === 'string') needKey('resources', keyOf(facts.languages.keys.block, id), path);
  }

  // Items.
  for (const [path, json] of filesUnder(b, paths.behaviour.items)) {
    const body = isObject(json) ? json['minecraft:item'] : undefined;
    if (!isObject(body) || !isObject(body.components)) continue;
    const icon = body.components[facts.items.components.icon];
    const names =
      typeof icon === 'string'
        ? [icon]
        : isObject(icon)
          ? stringsAt(icon, ['texture', 'default'])
          : [];
    for (const name of names) {
      if (!index.items.has(name))
        add(
          'reference',
          `names the icon ${name}, which item_texture.json lacks`,
          'behaviour',
          path,
        );
    }
    const id = description(json, 'minecraft:item')?.identifier;
    if (typeof id === 'string') needKey('resources', keyOf(facts.languages.keys.item, id), path);
    const repair = body.components[facts.items.components.repairable];
    for (const name of stringsAt(repair ?? null, ['items', 'item'])) {
      if (!projectItem(name))
        add('reference', `repairs with ${name}, which the add-on lacks`, 'behaviour', path);
    }
  }

  // Mobs.
  for (const [path, json] of filesUnder(b, paths.behaviour.entities)) {
    const desc = description(json, 'minecraft:entity');
    const id = desc?.identifier;
    for (const table of stringsAt(isObject(json) ? (json['minecraft:entity'] ?? null) : null, [
      'table',
    ])) {
      if (!b?.files.has(table))
        add('reference', `drops by ${table}, which the behaviour pack lacks`, 'behaviour', path);
    }
    if (typeof id === 'string') {
      if (!index.clientEntities.has(id))
        add('reference', `${id} has no client entity in the resource pack`, 'behaviour', path);
      needKey('resources', keyOf(facts.languages.keys.entity, id), path);
      if (desc?.is_spawnable === true)
        needKey('resources', keyOf(facts.languages.keys.spawnEgg, id), path);
    }
  }
  for (const [path, json] of filesUnder(b, paths.behaviour.spawnRules)) {
    const id = description(json, 'minecraft:spawn_rules')?.identifier;
    if (typeof id === 'string' && !index.behaviourEntities.has(id)) {
      add(
        'reference',
        `is a spawn rule for ${id}, which the behaviour pack lacks`,
        'behaviour',
        path,
      );
    }
  }
  for (const [path, json] of filesUnder(r, paths.resources.clientEntities)) {
    const desc = description(json, 'minecraft:client_entity');
    if (desc === undefined) continue;
    for (const file of Object.values(isObject(desc.textures) ? desc.textures : {})) {
      if (typeof file !== 'string' || !hasFile(r, file, PICTURE_ENDINGS)) {
        add(
          'reference',
          `names the picture ${JSON.stringify(file)}, which the pack lacks`,
          'resources',
          path,
        );
      }
    }
    for (const geometry of Object.values(isObject(desc.geometry) ? desc.geometry : {})) {
      if (typeof geometry !== 'string' || !index.geometries.has(geometry)) {
        add(
          'reference',
          `names the geometry ${JSON.stringify(geometry)}, which the pack lacks`,
          'resources',
          path,
        );
      }
    }
    const short = isObject(desc.animations) ? desc.animations : {};
    for (const animation of Object.values(short)) {
      if (typeof animation !== 'string' || !index.animations.has(animation)) {
        add(
          'reference',
          `names the animation ${JSON.stringify(animation)}, which the pack lacks`,
          'resources',
          path,
        );
      }
    }
    for (const name of stringsAt(isObject(desc.scripts) ? desc.scripts : null, []).concat(
      isObject(desc.scripts) && Array.isArray(desc.scripts.animate)
        ? desc.scripts.animate.flatMap((one) =>
            typeof one === 'string' ? [one] : isObject(one) ? Object.keys(one) : [],
          )
        : [],
    )) {
      if (!(name in short))
        add('reference', `animates ${name}, which its animations lack`, 'resources', path);
    }
    for (const controller of Array.isArray(desc.render_controllers)
      ? desc.render_controllers
      : []) {
      const name =
        typeof controller === 'string'
          ? controller
          : isObject(controller)
            ? Object.keys(controller)[0]
            : undefined;
      if (name === undefined || !index.renderControllers.has(name)) {
        add(
          'reference',
          `names the render controller ${JSON.stringify(name)}, which neither the pack nor the facts hold`,
          'resources',
          path,
        );
      }
    }
    const egg = isObject(desc.spawn_egg) ? desc.spawn_egg.texture : undefined;
    if (typeof egg === 'string' && !index.items.has(egg)) {
      add(
        'reference',
        `names the spawn egg picture ${egg}, which item_texture.json lacks`,
        'resources',
        path,
      );
    }
  }

  // Recipes and loot tables.
  for (const [path, json] of filesUnder(b, paths.behaviour.recipes)) {
    for (const name of stringsAt(json, ['item'])) {
      if (!projectItem(name))
        add('reference', `names the item ${name}, which the add-on lacks`, 'behaviour', path);
    }
    if (isObject(json)) {
      for (const body of Object.values(json).filter(isObject)) {
        for (const key of ['input', 'output', 'result']) {
          const value = body[key];
          if (typeof value === 'string' && !projectItem(value)) {
            add('reference', `names the item ${value}, which the add-on lacks`, 'behaviour', path);
          }
        }
      }
    }
  }
  for (const [path, json] of filesUnder(b, paths.behaviour.lootTables)) {
    const pools = isObject(json) && Array.isArray(json.pools) ? json.pools : [];
    for (const pool of pools.filter(isObject)) {
      for (const entry of (Array.isArray(pool.entries) ? pool.entries : []).filter(isObject)) {
        if (typeof entry.name !== 'string') continue;
        if (entry.type === 'item' && !projectItem(entry.name)) {
          add('reference', `drops ${entry.name}, which the add-on lacks`, 'behaviour', path);
        } else if (entry.type === 'loot_table' && !b?.files.has(entry.name)) {
          add(
            'reference',
            `names the loot table ${entry.name}, which the behaviour pack lacks`,
            'behaviour',
            path,
          );
        }
      }
    }
  }

  // Sounds.
  const definitions = r?.json.get(paths.resources.soundDefinitions);
  if (isObject(definitions) && isObject(definitions.sound_definitions)) {
    for (const [event, definition] of Object.entries(definitions.sound_definitions)) {
      const sounds =
        isObject(definition) && Array.isArray(definition.sounds) ? definition.sounds : [];
      for (const sound of sounds) {
        const file = typeof sound === 'string' ? sound : isObject(sound) ? sound.name : undefined;
        if (typeof file !== 'string' || !hasFile(r, file, SOUND_ENDINGS)) {
          add(
            'reference',
            `the sound ${event} names ${JSON.stringify(file)}, which the pack lacks`,
            'resources',
            paths.resources.soundDefinitions,
          );
        }
      }
    }
  }
  const soundsList = r?.json.get(paths.resources.soundsList);
  if (isObject(soundsList)) {
    const events: string[] = [];
    const walk = (value: Json): void => {
      if (!isObject(value)) return;
      for (const [key, item] of Object.entries(value)) {
        if (key === 'events' && isObject(item)) {
          for (const event of Object.values(item)) {
            if (typeof event === 'string') events.push(event);
            else if (isObject(event) && typeof event.sound === 'string') events.push(event.sound);
          }
        } else walk(item);
      }
    };
    walk(soundsList);
    for (const event of events) {
      if (event !== '' && !index.sounds.has(event)) {
        add(
          'reference',
          `names the sound ${event}, which sound_definitions.json lacks`,
          'resources',
          paths.resources.soundsList,
        );
      }
    }
  }
  const blocksList = r?.json.get(paths.resources.blocksList);
  if (isObject(blocksList)) {
    for (const [id, entry] of Object.entries(blocksList)) {
      if (id === 'format_version') continue;
      if (!index.behaviourBlocks.has(id))
        add(
          'reference',
          `lists ${id}, which the behaviour pack lacks`,
          'resources',
          paths.resources.blocksList,
        );
      for (const name of stringsAt(isObject(entry) ? (entry.textures ?? null) : null, []).concat(
        isObject(entry) && typeof entry.textures === 'string' ? [entry.textures] : [],
      )) {
        if (!index.terrain.has(name))
          add(
            'reference',
            `names the picture ${name}, which terrain_texture.json lacks`,
            'resources',
            paths.resources.blocksList,
          );
      }
    }
  }

  // Functions.
  const tick = b?.json.get(paths.behaviour.tickList);
  if (tick !== undefined) {
    const values = isObject(tick) && Array.isArray(tick.values) ? tick.values : [];
    for (const value of values) {
      const file = `${paths.behaviour.functions}/${String(value)}${paths.extensions.function}`;
      if (typeof value !== 'string' || !b?.files.has(file)) {
        add(
          'reference',
          `runs ${JSON.stringify(value)} each tick, which the behaviour pack lacks`,
          'behaviour',
          paths.behaviour.tickList,
        );
      }
    }
  }
  for (const [path, text] of b?.text ?? []) {
    if (!path.endsWith(paths.extensions.function)) continue;
    for (const line of text.split('\n')) {
      if (line.trimStart().startsWith('#')) continue;
      const match = /^\s*\/?(?:function|execute\s.*\srun\s+function)\s+(\S+)/.exec(line);
      if (match === null) continue;
      const name = match[1] as string;
      if (!b?.files.has(`${paths.behaviour.functions}/${name}${paths.extensions.function}`)) {
        add(
          'reference',
          `calls the function ${name}, which the behaviour pack lacks`,
          'behaviour',
          path,
        );
      }
    }
  }

  // Words.
  for (const pack of PACKS) {
    const one = read[pack];
    if (one === undefined) continue;
    const list = one.json.get(paths.languagesList);
    const codes = [...index.langs[pack].keys()].sort();
    if (codes.length > 0 || list !== undefined) {
      const listed = Array.isArray(list) ? list.map(String).sort() : [];
      if (JSON.stringify(listed) !== JSON.stringify(codes)) {
        add(
          'reference',
          `lists ${JSON.stringify(listed)} but the pack has ${JSON.stringify(codes)}`,
          pack,
          paths.languagesList,
        );
      }
      if (!codes.includes('en_US')) add('reference', 'has no en_US.lang', pack, paths.texts);
    }
    const manifest = one.json.get(paths.manifest);
    const header = isObject(manifest) && isObject(manifest.header) ? manifest.header : undefined;
    for (const field of ['name', 'description']) {
      const value = header?.[field];
      if (typeof value !== 'string' || !/^[a-z0-9_]+(\.[a-z0-9_]+)+$/.test(value)) continue;
      for (const [code, keys] of index.langs[pack]) {
        if (!keys.has(value))
          add(
            'reference',
            `the manifest's ${field} ${value} is missing from ${code}.lang`,
            pack,
            paths.manifest,
          );
      }
    }
  }
}

function structures(
  read: Partial<Record<Pack, ReadPack>>,
  facts: BedrockAddonFacts,
  index: Index,
  add: Add,
): void {
  const b = read.behaviour;
  if (b === undefined) return;
  for (const [path, bytes] of b.files) {
    if (!path.endsWith(facts.paths.extensions.structure)) continue;
    const result = readMcstructure(bytes);
    if (!result.ok) {
      add('structure', `does not read: ${result.error.message}`, 'behaviour', path);
      continue;
    }
    const { size, palette } = result.value;
    const largest = facts.structures.maxSize;
    if (size.some((side, i) => side <= 0 || side > (largest[i] ?? Number.POSITIVE_INFINITY))) {
      add(
        'structure',
        `is ${size.join(' by ')}, outside 1 to ${largest.join(' by ')}`,
        'behaviour',
        path,
      );
    }
    for (const block of palette) {
      if (!block.name.startsWith('minecraft:') && !index.behaviourBlocks.has(block.name)) {
        add(
          'structure',
          `holds ${block.name}, which neither Bedrock nor the add-on has`,
          'behaviour',
          path,
        );
      }
    }
  }
}

function origins(read: Partial<Record<Pack, ReadPack>>, context: CheckContext, add: Add): void {
  const listed = new Map<string, FileOrigin>();
  for (const origin of context.origins ?? [])
    listed.set(`${origin.pack}\u0000${origin.path}`, origin);
  const elements = new Set(
    (context.elements ?? []).map((element) => `${element.kind}\u0000${element.id}`),
  );
  for (const pack of PACKS) {
    for (const path of read[pack]?.files.keys() ?? []) {
      const origin = listed.get(`${pack}\u0000${path}`);
      if (origin === undefined) {
        add('origin', "has no origin: it is neither the project's nor MSM's own", pack, path);
        continue;
      }
      listed.delete(`${pack}\u0000${path}`);
      const from = origin.from;
      if ('asset' in from) {
        if (from.asset.startsWith('assets/minecraft/'))
          add('origin', `comes from Minecraft's own ${from.asset}`, pack, path);
        else if (context.assets !== undefined && !context.assets.has(from.asset))
          add('origin', `comes from ${from.asset}, which the project lacks`, pack, path);
      } else if ('element' in from) {
        if (
          context.elements !== undefined &&
          !elements.has(`${from.element.kind}\u0000${from.element.id}`)
        ) {
          add(
            'origin',
            `comes from the element ${from.element.id}, which the project lacks`,
            pack,
            path,
          );
        }
      }
    }
  }
  for (const origin of listed.values())
    add('origin', 'is listed as written but is not in the add-on', origin.pack, origin.path);
}

/** A zip's central directory: names and their DOS times, in order. */
function zipDirectory(bytes: Uint8Array): { name: string; time: number }[] | undefined {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65_557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      end = i;
      break;
    }
  }
  if (end < 0) return undefined;
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  const out: { name: string; time: number }[] = [];
  const text = new TextDecoder();
  for (let i = 0; i < count; i++) {
    if (view.getUint32(at, true) !== 0x02014b50) return undefined;
    const time = view.getUint32(at + 12, true);
    const nameLength = view.getUint16(at + 28, true);
    const extra = view.getUint16(at + 30, true);
    const comment = view.getUint16(at + 32, true);
    out.push({ name: text.decode(bytes.subarray(at + 46, at + 46 + nameLength)), time });
    at += 46 + nameLength + extra + comment;
  }
  return out;
}

function zipOrder(name: string, bytes: Uint8Array, add: Add): void {
  const entries = zipDirectory(bytes);
  if (entries === undefined) {
    add('zip', `${name} is not a zip MSM can read`);
    return;
  }
  const names = entries.map((entry) => entry.name);
  const sorted = [...names].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  if (JSON.stringify(names) !== JSON.stringify(sorted))
    add('zip', `${name}'s entries are not in sorted order`);
  if (new Set(entries.map((entry) => entry.time)).size > 1)
    add('zip', `${name}'s entries have more than one time`);
}
