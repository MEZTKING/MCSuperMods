/**
 * The lowered-file index of ADR 0137 D12 (spike B840 S13): from a lowered file's side (`data` or
 * `assets`), folder and extension to the built-in kind whose live view can show it, the stand-in
 * element read back from the file, and a reader over the lowered files (pictures included). A
 * plugin kind shown `fromFiles` is lowered and each of its files that the index knows is shown
 * by the host's own view of that kind (`FromFilesLiveView.tsx`).
 *
 * The table names the kinds whose one lowered file reads back to the element's own data (S13:
 * 64 of the registry's kinds), plus models, item looks and block states (the preview panel's 3D
 * preview, outside the registry) and pictures (textures are assets, shown as they are). Folder
 * names are not written here: a kind's lowered folder is its content folder
 * (`ElementKindRegistry.folderFor`, the "start" S13 names) with its first part, or the whole of
 * it for the kinds that name a key, put through the target's folder names (`target.folders`).
 *
 * Pure: no React, no views. {@link FROM_FILES_RULE} is the same table as data, for
 * `msm-plugin check` and the catalogue's CI (B844's follow-up mirrors it into the kit).
 *
 * @packageDocumentation
 */

import { createElement } from '@msm/core';
import type { Element, Json, OutputFile, Project, ResourceLocation } from '@msm/plugin-api';

/** A lowered file's top folder. */
export type FileSide = 'data' | 'assets';

/** One kind the index knows. */
export interface FromFilesEntry {
  /** The built-in kind whose view shows the file. */
  readonly kind: string;
  readonly side: FileSide;
  readonly ext: 'json' | 'mcfunction';
  /**
   * The key of `target.folders.data` or `.resource` that names the whole lowered folder, when
   * the content folder differs from it (`model` → `models`).
   */
  readonly key?: string;
  /** The lowered folder itself, for the few kinds the target does not name (`shaders`). */
  readonly folder?: string;
}

const data = (kind: string, ext: 'json' | 'mcfunction' = 'json'): FromFilesEntry => ({
  kind,
  side: 'data',
  ext,
});
const assets = (kind: string, more: Partial<FromFilesEntry> = {}): FromFilesEntry => ({
  kind,
  side: 'assets',
  ext: 'json',
  ...more,
});

/** The tag registries whose tag files read back (S13). */
const TAG_REGISTRIES = [
  'block',
  'item',
  'entity_type',
  'fluid',
  'game_event',
  'function',
  'damage_type',
  'enchantment',
  'painting_variant',
  'banner_pattern',
  'dialog',
  'instrument',
  'point_of_interest_type',
  'potion',
  'timeline',
  'villager_trade',
  'worldgen/biome',
  'worldgen/feature',
  'worldgen/flat_level_generator_preset',
  'worldgen/structure',
  'worldgen/world_preset',
] as const;

/** The data kinds of one file each that read back (S13), tags apart. */
const DATA_KINDS = [
  'loot_table',
  'enchantment_provider',
  'trial_spawner',
  'predicate',
  'item_modifier',
  'enchantment',
  'advancement',
  'dialog',
  'damage_type',
  'chat_type',
  'block_transformer',
  'trade_set',
  'villager_trade',
  'timeline',
  'world_clock',
  'wolf_variant',
  'cat_variant',
  'pig_variant',
  'cow_variant',
  'chicken_variant',
  'frog_variant',
  'zombie_nautilus_variant',
  'wolf_sound_variant',
  'cat_sound_variant',
  'pig_sound_variant',
  'cow_sound_variant',
  'chicken_sound_variant',
  'sulfur_cube_archetype',
  'painting_variant',
  'banner_pattern',
  'trim_pattern',
  'trim_material',
  'decorated_pot_pattern',
  'jukebox_song',
  'instrument',
  'worldgen/template_pool',
  'worldgen/structure',
  'worldgen/processor_list',
] as const;

/** The model kinds the preview panel's 3D preview draws (outside the live view registry). */
export const MODEL_FILE_KINDS: ReadonlySet<string> = new Set([
  'minecraft:model',
  'minecraft:item_definition',
  'minecraft:block_definition',
]);

/** Every kind the index knows, in the order a file is matched. */
export const FROM_FILES_KINDS: readonly FromFilesEntry[] = Object.freeze([
  ...DATA_KINDS.map((kind) => data(`minecraft:${kind}`)),
  ...TAG_REGISTRIES.map((registry) => data(`minecraft:tag/${registry}`)),
  data('minecraft:function', 'mcfunction'),
  assets('minecraft:font'),
  assets('minecraft:particle'),
  assets('minecraft:waypoint_style'),
  assets('minecraft:shader', { folder: 'shaders' }),
  assets('minecraft:post_effect'),
  assets('minecraft:model', { key: 'model' }),
  assets('minecraft:item_definition', { key: 'item_definition' }),
  assets('minecraft:block_definition', { key: 'block_definition' }),
]);

/** The pseudo kind of a picture (`assets/<ns>/textures/**.png`): shown as it is. */
export const PICTURE_KIND = 'picture';

/** The target's folder names, as `target.folders`. */
export interface TargetFolderNames {
  readonly data: Readonly<Record<string, string>>;
  readonly resource: Readonly<Record<string, string>>;
}

/** What the index is built from. */
export interface FromFilesIndexInput {
  /** A registered kind's content folder (`ElementKindRegistry.folderFor`). */
  folderFor(kind: string): string | undefined;
  /** The target's folder names, or `null` (the content folders are then the lowered ones). */
  readonly folders: TargetFolderNames | null;
}

/** Where a lowered file's view comes from. */
export interface IndexedFile {
  /** The built-in kind, or {@link PICTURE_KIND}. */
  readonly kind: string;
  /** The id the file stands for (`<namespace>:<path below the folder>`). */
  readonly id: string;
}

/** The lowered folder of one entry. */
function loweredFolder(entry: FromFilesEntry, input: FromFilesIndexInput): string | undefined {
  if (entry.folder !== undefined) return entry.folder;
  const names =
    input.folders === null ? undefined : input.folders[entry.side === 'data' ? 'data' : 'resource'];
  if (entry.key !== undefined) return names?.[entry.key];
  const content = input.folderFor(entry.kind);
  if (content === undefined || content === '') return undefined;
  const [first = '', ...rest] = content.split('/');
  const named = names !== undefined && Object.hasOwn(names, first) ? names[first] : undefined;
  return [named ?? first, ...rest].join('/');
}

/** The lowered-file index: {@link FromFilesIndex.lookUp} a lowered path. */
export interface FromFilesIndex {
  /** The view a lowered file gets, or `null` when the host has none for it. */
  lookUp(path: string): IndexedFile | null;
  /** Every `<side>/<ns>/<folder>/**.<ext>` the index knows, with its kind (for the rule's data). */
  readonly patterns: readonly { readonly pattern: string; readonly kind: string }[];
}

/** Builds the index for the open mod's kinds and target. */
export function createFromFilesIndex(input: FromFilesIndexInput): FromFilesIndex {
  const byFolder = new Map<string, string>();
  const patterns: { pattern: string; kind: string }[] = [];
  for (const entry of FROM_FILES_KINDS) {
    const folder = loweredFolder(entry, input);
    if (folder === undefined) continue;
    const key = `${entry.side}|${folder}|${entry.ext}`;
    if (byFolder.has(key)) continue;
    byFolder.set(key, entry.kind);
    patterns.push({
      pattern: `${entry.side}/<namespace>/${folder}/**.${entry.ext}`,
      kind: entry.kind,
    });
  }
  const textures = input.folders?.resource.textures ?? 'textures';
  patterns.push({ pattern: `assets/<namespace>/${textures}/**.png`, kind: PICTURE_KIND });
  return {
    patterns,
    lookUp(path) {
      const match = /^(data|assets)\/([a-z0-9_.-]+)\/(.+)\.(json|mcfunction|png)$/.exec(path);
      if (match === null) return null;
      const side = match[1] as FileSide;
      const namespace = match[2] as string;
      const parts = (match[3] as string).split('/');
      const ext = match[4] as string;
      if (ext === 'png') {
        if (side !== 'assets' || parts[0] !== textures || parts.length < 2) return null;
        return { kind: PICTURE_KIND, id: `${namespace}:${parts.slice(1).join('/')}` };
      }
      // The longest folder that names a kind: `tags/function` before `tags`.
      for (let length = parts.length - 1; length >= 1; length -= 1) {
        const kind = byFolder.get(`${side}|${parts.slice(0, length).join('/')}|${ext}`);
        if (kind !== undefined) {
          return { kind, id: `${namespace}:${parts.slice(length).join('/')}` };
        }
      }
      return null;
    },
  };
}

/** A lowered file's contents as bytes (JSON values as the exporter writes them, near enough). */
export function fileBytes(contents: OutputFile['contents']): Uint8Array {
  return contents instanceof Uint8Array
    ? contents
    : new TextEncoder().encode(`${JSON.stringify(contents, null, 2)}\n`);
}

/** A lowered file's contents as a JSON value, or `undefined` when it is not JSON. */
function fileJson(contents: OutputFile['contents']): Json | undefined {
  if (!(contents instanceof Uint8Array)) return contents;
  try {
    return JSON.parse(new TextDecoder().decode(contents)) as Json;
  } catch {
    return undefined;
  }
}

/** A function file's lines, as `minecraft:function` holds them (`{ lines }`). */
export function functionData(contents: OutputFile['contents']): Json {
  const text =
    contents instanceof Uint8Array
      ? new TextDecoder().decode(contents)
      : typeof contents === 'string'
        ? contents
        : '';
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  // The file ends with a line break (`lowerFunction`): no empty last line.
  if (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();
  return { lines };
}

/** One lowered file the host can show. */
export interface StandIn {
  /** The file it was read from. */
  readonly path: string;
  /** For a picture: the file's bytes. */
  readonly bytes?: Uint8Array;
  /** The stand-in element (for a picture, an element of {@link PICTURE_KIND} with no data). */
  readonly element: Element;
  /** Whether the file merges into other elements' (`merge: 'tag'`). */
  readonly mergesTags: boolean;
}

/** What a set of lowered files gives. */
export interface StandIns {
  /** The files the host shows, in the lowered order. */
  readonly shown: readonly StandIn[];
  /** The other files of the data and resource packs (no view the host knows, or unreadable). */
  readonly unknown: readonly string[];
}

const EPOCH = () => '1970-01-01T00:00:00.000Z';

/** Turns the lowered files back into stand-in elements, by the index. */
export function standInsOf(files: readonly OutputFile[], index: FromFilesIndex): StandIns {
  const shown: StandIn[] = [];
  const unknown: string[] = [];
  const seen = new Set<string>();
  for (const file of files) {
    // MSM's own layer (`msm/...`) reaches the game through the jar: nothing the packs show.
    if (!file.path.startsWith('data/') && !file.path.startsWith('assets/')) continue;
    const found = index.lookUp(file.path);
    if (found === null) {
      unknown.push(file.path);
      continue;
    }
    const key = `${found.kind} ${found.id}`;
    if (seen.has(key)) continue;
    let element: Element;
    try {
      if (found.kind === PICTURE_KIND) {
        if (!(file.contents instanceof Uint8Array)) {
          unknown.push(file.path);
          continue;
        }
        element = createElement({
          id: found.id as ResourceLocation,
          kind: PICTURE_KIND,
          data: null,
          now: EPOCH,
        });
        seen.add(key);
        shown.push({ path: file.path, bytes: file.contents, element, mergesTags: false });
        continue;
      }
      const value =
        found.kind === 'minecraft:function' ? functionData(file.contents) : fileJson(file.contents);
      if (value === undefined) {
        unknown.push(file.path);
        continue;
      }
      element = createElement({
        id: found.id as ResourceLocation,
        kind: found.kind,
        data: value,
        now: EPOCH,
      });
    } catch {
      // An id the core refuses (a path with odd characters): not shown.
      unknown.push(file.path);
      continue;
    }
    seen.add(key);
    shown.push({ path: file.path, element, mergesTags: file.merge === 'tag' });
  }
  return { shown, unknown };
}

/** A tag file's `values`, or `[]`. */
function tagValues(value: Json): Json[] {
  return typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    Array.isArray(value.values)
    ? value.values
    : [];
}

/** The id a tag value names (a string or `{ id }`). */
function tagValueId(value: Json): string | undefined {
  if (typeof value === 'string') return value;
  return typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    typeof value.id === 'string'
    ? value.id
    : undefined;
}

/**
 * The project with the stand-ins laid over it (as `bundlePreviewProject` lays a bundle): an
 * element of the same id and kind is replaced, but a tag file that merges (`merge: 'tag'`) joins
 * the project's own tag's values, as the export does. Pictures are left out (they are files).
 */
export function projectWithStandIns(project: Project, standIns: readonly StandIn[]): Project {
  const laid = standIns.filter((entry) => entry.element.kind !== PICTURE_KIND);
  if (laid.length === 0) return project;
  const namespaces = project.namespaces.map((namespace) => ({
    ...namespace,
    elements: [...namespace.elements],
  }));
  for (const { element, mergesTags } of laid) {
    // The project's own element of that id and kind, wherever the project keeps it.
    let namespace = namespaces.find((entry) =>
      entry.elements.some((own) => own.id === element.id && own.kind === element.kind),
    );
    if (namespace === undefined) {
      const name = element.id.slice(0, element.id.indexOf(':'));
      namespace = namespaces.find((entry) => entry.name === name);
      if (namespace === undefined) {
        namespace = { name, elements: [], assets: [] };
        namespaces.push(namespace);
      }
      namespace.elements.push(element);
      continue;
    }
    const at = namespace.elements.findIndex(
      (entry) => entry.id === element.id && entry.kind === element.kind,
    );
    const own = namespace.elements[at] as Element;
    if (!mergesTags) {
      namespace.elements[at] = element;
      continue;
    }
    const values = [...tagValues(own.data)];
    const ids = new Set(values.map(tagValueId));
    for (const value of tagValues(element.data)) {
      if (ids.has(tagValueId(value))) continue;
      ids.add(tagValueId(value));
      values.push(value);
    }
    const ownData =
      typeof own.data === 'object' && own.data !== null && !Array.isArray(own.data) ? own.data : {};
    namespace.elements[at] = { ...own, data: { ...ownData, values } };
  }
  return { ...project, namespaces };
}

/**
 * A `readProject` over the lowered files first (pictures included), then `fallback` (the
 * project's own files), so a stand-in's pictures and models draw.
 */
export function loweredFileReader(
  files: readonly OutputFile[],
  fallback: ((path: string) => Promise<Uint8Array | null>) | undefined,
): (path: string) => Promise<Uint8Array | null> {
  const byPath = new Map<string, OutputFile['contents']>();
  for (const file of files) {
    if (!byPath.has(file.path)) byPath.set(file.path, file.contents);
  }
  return async (path) => {
    const contents = byPath.get(path);
    if (contents !== undefined) return fileBytes(contents);
    return fallback === undefined ? null : await fallback(path).catch(() => null);
  };
}

/**
 * The rule's data for `msm-plugin check` and the catalogue (ADR 0137 D12): the lowered files the
 * host can show live, on a target's folder names. A `fromFiles` kind none of whose lowered files
 * match one of these shows "No live preview".
 */
export function fromFilesRule(input: FromFilesIndexInput): readonly {
  readonly pattern: string;
  readonly kind: string;
}[] {
  return createFromFilesIndex(input).patterns;
}

/** The table as data (kinds, sides, extensions, keys), for mirroring into the kit. */
export const FROM_FILES_RULE: readonly FromFilesEntry[] = FROM_FILES_KINDS;
