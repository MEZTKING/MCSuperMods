/**
 * The catalogue of **Change something in Minecraft** (ADR 0150 D1): every file of the user's own
 * Minecraft that a pack can change, as entries with a group in plain words, the kind or asset
 * role that holds a change, a name and how the game takes a pack's copy (D3). Pure: no DOM, no
 * IPC, so the picker, the Studios, the checks and Node tests share it.
 *
 * A path is placed by host logic over public data only (D1, D13): where each kind's files go is
 * learned from the kind itself (its `lower` run once on a small probe element against the target,
 * so the target's folder records, `dataSince?` included, and the kinds' own folders are read as
 * the exporters read them), pictures and languages from the target's resource folder records, and
 * the sound events from the store's `sounds.json`. A path that maps to no kind or role is on the
 * named list of `not-offered.ts`; a test holds every path of each target's `files.json` to one of
 * them. The listing is the reader's answer (B1221, `minecraft:listFiles`); its files are never
 * cached or written by this module.
 *
 * @packageDocumentation
 */

import { createElement, type Json, type ResourceLocation } from '@msm/core';
import type { ElementKind, OutputFile, TargetFacts } from '@msm/plugin-api';
import type { VanillaNames } from '../../../shared/platform';
import {
  groupOfKind,
  groupOrder,
  type MinecraftGroupId,
  pictureFolderOrder,
  words,
} from './groups';
import { fileName, languageName, pictureName, soundEventName } from './names';
import { type NotOffered, notOfferedRule } from './not-offered';

/** The namespace Minecraft's own files live in. */
export const MINECRAFT_NAMESPACE = 'minecraft';

/** The roots of a pack: resource pack files under `assets/`, data pack files under `data/`. */
export type PackRoot = 'assets' | 'data';

/**
 * The reader's listing of one Minecraft version (B1221's `minecraft:listFiles` answer): the jar's
 * paths below `assets/minecraft/` and `data/minecraft/`, and the asset store's allowed keys
 * (`minecraft/lang/de_de.json`, `minecraft/sounds.json`, …), with their sizes in bytes.
 */
export interface MinecraftListing {
  readonly version: string;
  readonly jar: readonly { readonly path: string; readonly size: number }[];
  readonly store: readonly { readonly key: string; readonly size: number }[];
}

/**
 * How the game takes a pack's file at Minecraft's own path (D3; each measured by the spike
 * B1223): `replaces` the whole file, merges it `by-key` (a language's lines, the sound events), or
 * `adds-to` Minecraft's (a tag without `replace`, a font's providers, an atlas's sources).
 */
export type MinecraftHow = 'replaces' | 'by-key' | 'adds-to';

/**
 * What holds a change of a file that is not an element of its own kind: a picture, a picture's
 * sidecar (`.png.mcmeta`), one sound event of `sounds.json`, a language file (an element of the
 * language kind holding only the changed lines), a file of `texts/` (the splashes, the credits,
 * the end poem) and `source`, a text file a kind's files name by path (a shader's GLSL).
 */
export type MinecraftAssetRole =
  | 'texture'
  | 'texture-meta'
  | 'sound-event'
  | 'language'
  | 'texts'
  | 'source';

/** Where one kind's files go, learned from the kind ({@link minecraftPlaces}). */
export interface KindPlace {
  readonly kindId: string;
  readonly root: PackRoot;
  /** The folder below `<root>/<namespace>/`, `recipe` or `tags/block`; empty for {@link file}. */
  readonly folder: string;
  /** The file extension, with its dot (`.json`, `.nbt`). */
  readonly extension: string;
  /** For a kind with one file a namespace directly below the root (`sounds.json`): its name. */
  readonly file?: string;
  /** How the kind's files merge with others at one path (`OutputFile.merge`), when they do. */
  readonly merge?: string;
  /** Whether the kind's file is bytes (a structure template), not JSON. */
  readonly binary: boolean;
}

/** What {@link placeOf} needs: the places of the kinds and the target's resource folders. */
export interface MinecraftPlaces {
  readonly kinds: readonly KindPlace[];
  /** The target's resource folder names (`textures`, `lang`, `sounds.json`). */
  readonly resource: TargetFacts['folders']['resource'];
}

/** Where a pack path goes. */
export type MinecraftPlace =
  | { readonly kind: KindPlace; readonly role?: 'language' | 'sound-event' | 'source' }
  | { readonly role: 'texture' | 'texture-meta' | 'texts'; readonly kind?: undefined }
  | { readonly notOffered: NotOffered };

/** One file of the user's Minecraft as the picker offers it. */
export interface MinecraftEntry {
  /** What the reader reads: the jar path, or the store key for {@link source} `store`. */
  readonly path: string;
  readonly source: 'jar' | 'store';
  /** The path in a pack (`assets/minecraft/textures/block/stone.png`), the same for both sources. */
  readonly packPath: string;
  readonly group: MinecraftGroupId;
  /** For a picture: its folder below `textures/` (`block`, `environment`). */
  readonly folder?: string;
  /** The kind of the element that holds a change, when one does. */
  readonly kindId?: string;
  /** The asset role, for a file that is not an element of its own kind. */
  readonly role?: MinecraftAssetRole;
  /**
   * The id shown under More options: the element's id (`minecraft:stone_bricks`), a picture's
   * texture id (`minecraft:block/stone`), a language's element (`minecraft:en_us`), a sound
   * event (`minecraft:entity.cow.ambient`) or an asset path (`minecraft:texts/splashes.txt`).
   */
  readonly id: string;
  /** The name in words. */
  readonly name: string;
  readonly how: MinecraftHow;
  /** The file's size in bytes (for a sound event, the size of `sounds.json`). */
  readonly size: number;
  /** For a picture: the reader's path of its `.png.mcmeta`, when Minecraft has one. */
  readonly sidecar?: string;
  /** For a sound event: the event's name in `sounds.json` (`entity.cow.ambient`). */
  readonly key?: string;
}

/** The catalogue: the entries in group order, and the paths left out with their rule. */
export interface MinecraftCatalogue {
  readonly version: string;
  readonly entries: readonly MinecraftEntry[];
  /** The listed paths the picker leaves out on purpose (`not-offered.ts`). */
  readonly notOffered: readonly { readonly path: string; readonly rule: NotOffered }[];
  /** Listed paths no kind, role or rule places (none on a known target; a test holds it). */
  readonly unplaced: readonly string[];
}

/**
 * Kinds whose files the game combines across packs, so a change adds to Minecraft's (D3: fonts'
 * providers and atlases' sources). (verify at implementation): the spike B1223 measures it.
 */
const STACKED_KINDS: ReadonlySet<string> = new Set(['minecraft:font', 'minecraft:atlas']);

/** The `texts/` folder below `assets/minecraft/` (no target record names it; plugin API unchanged, D13). */
const TEXTS_FOLDER = 'texts';

/** The path the probe element lowers to. */
const PROBE_PATH = 'msm_catalogue_probe';

/** `assets/minecraft/<rest>` or `data/minecraft/<rest>` split, or `null`. */
export function splitPackPath(
  packPath: string,
): { root: PackRoot; namespace: string; rest: string } | null {
  const match = /^(assets|data)\/([a-z0-9_.-]+)\/(.+)$/.exec(packPath);
  if (match === null) return null;
  return { root: match[1] as PackRoot, namespace: match[2] as string, rest: match[3] as string };
}

/** The pack path of a store key (`minecraft/lang/de_de.json` is `assets/minecraft/lang/de_de.json`). */
export function storeKeyPackPath(key: string): string {
  return `assets/${key}`;
}

/** The data a new element of `kind` starts with on `target`. */
async function startData(kind: ElementKind, target: TargetFacts): Promise<Json> {
  if (kind.defaultDataFor !== undefined) return structuredClone(await kind.defaultDataFor(target));
  return structuredClone((kind.defaultData ?? {}) as Json);
}

/** The place a probe's output says, or `null` when it is not one file of the probe's own. */
function placeFromOutput(
  kind: ElementKind,
  files: readonly OutputFile[],
  probePath: string,
): KindPlace | null {
  const own = files.flatMap((file) => {
    const split = splitPackPath(file.path);
    return split !== null && split.namespace === MINECRAFT_NAMESPACE ? [{ file, split }] : [];
  });
  if (own.length !== 1) return null;
  const [{ file, split }] = own as [
    { file: OutputFile; split: NonNullable<ReturnType<typeof splitPackPath>> },
  ];
  const slash = split.rest.lastIndexOf('/');
  const folder = slash < 0 ? '' : split.rest.slice(0, slash);
  const name = slash < 0 ? split.rest : split.rest.slice(slash + 1);
  if (!name.startsWith(probePath)) return null;
  const extension = name.slice(probePath.length);
  if (!extension.startsWith('.')) return null;
  return {
    kindId: kind.id,
    root: split.root,
    folder,
    extension,
    ...(folder === '' ? { file: name } : {}),
    ...(file.merge === undefined ? {} : { merge: file.merge }),
    binary: file.contents instanceof Uint8Array && file.language === undefined,
  };
}

/** Lowers a probe element `minecraft:<path>` of `kind`; `null` when lowering refuses it. */
async function probe(
  kind: ElementKind,
  target: TargetFacts,
  path: string,
): Promise<KindPlace | null> {
  try {
    const element = createElement({
      id: `${MINECRAFT_NAMESPACE}:${path}` as ResourceLocation,
      kind: kind.id,
      data: await startData(kind, target),
      now: () => '1970-01-01T00:00:00.000Z',
    });
    const files = await kind.lower(element, target);
    return placeFromOutput(
      kind,
      files.map((file) => ({ ...file, path: renamedDataPath(file.path, target) })),
      path,
    );
  } catch {
    return null;
  }
}

/**
 * A lowered file's pack path as the target's game reads it: a data path under a key of
 * `folders.dataRenamed` (plugin API 1.54.0, ADR 0158 A4; the longest key, whole segments) moved
 * to its value, as the host moves lowered files, so a kind's folder on an older target is the
 * folder its Minecraft has (the older target's `worldgen/configured_feature`; B1378).
 */
function renamedDataPath(path: string, target: TargetFacts): string {
  const renamed = target.folders.dataRenamed;
  if (renamed === undefined) return path;
  const parts = path.split('/');
  if (parts[0] !== 'data' || parts.length < 3) return path;
  const rest = parts.slice(2).join('/');
  let best: string | undefined;
  for (const key of Object.keys(renamed)) {
    if (rest !== key && !rest.startsWith(`${key}/`)) continue;
    if (best === undefined || key.length > best.length) best = key;
  }
  if (best === undefined) return path;
  return `data/${parts[1]}/${renamed[best]}${rest.slice(best.length)}`;
}

/** The file name of `name` without its extension (`sounds.json` is `sounds`). */
function stem(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot <= 0 ? name : name.slice(0, dot);
}

/**
 * Where the files of each kind named in Minecraft's own namespace go on `target`: the kind's
 * `lower` run on a probe element (`minecraft:msm_catalogue_probe`, the kind's starting data). A
 * kind that keeps one file a namespace (the sound events) is probed by the target's name for that
 * file. A kind whose lowering refuses both is left out (its files then fall to the named list or
 * show as unplaced in the test). Run once a target; cheap (one lowering a kind).
 */
export async function minecraftPlaces(
  kinds: readonly ElementKind[],
  target: TargetFacts,
): Promise<MinecraftPlaces> {
  const vanillaKinds = kinds.filter((kind) => kind.id.startsWith(`${MINECRAFT_NAMESPACE}:`));
  const fileStems = [stem(target.folders.resource.sounds_file)];
  const places = await Promise.all(
    vanillaKinds.map(async (kind) => {
      const first = await probe(kind, target, PROBE_PATH);
      if (first !== null) return first;
      for (const name of fileStems) {
        const found = await probe(kind, target, name);
        if (found?.file !== undefined) return found;
      }
      return null;
    }),
  );
  return {
    kinds: places.filter((place): place is KindPlace => place !== null),
    resource: target.folders.resource,
  };
}

/** The kind whose folder holds `rest` with the longest folder, and whether its extension fits. */
function kindFolderOf(
  places: readonly KindPlace[],
  root: PackRoot,
  rest: string,
): { place: KindPlace; fits: boolean } | null {
  let best: { place: KindPlace; fits: boolean } | null = null;
  for (const place of places) {
    if (place.root !== root || place.file !== undefined) continue;
    if (!rest.startsWith(`${place.folder}/`)) continue;
    const fits = rest.endsWith(place.extension);
    if (
      best === null ||
      place.folder.length > best.place.folder.length ||
      (place.folder.length === best.place.folder.length && fits && !best.fits)
    ) {
      best = { place, fits };
    }
  }
  return best;
}

/** Options of {@link placeOf}. */
export interface PlaceOfOptions {
  /**
   * The namespace a path must be in to be placed: `minecraft` (the default, Change something in
   * Minecraft's own files), another namespace, or `any` (Bring in a pack or mod, ADR 0151 D4:
   * a pack's files are placed by the kinds' folders whatever their namespace).
   */
  readonly namespace?: string;
}

/**
 * Where a file at `packPath` goes: a kind (and, for a language file, the sound events or a
 * kind's source file, the role it plays), a picture's role, a `texts/` file, a named reason it is
 * not offered, or `null` when nothing places it (a file of another namespace than
 * `options.namespace`, or one no kind, role or rule knows: a gap the `files.json` test reports).
 */
export function placeOf(
  packPath: string,
  places: MinecraftPlaces,
  options: PlaceOfOptions = {},
): MinecraftPlace | null {
  const rule = notOfferedRule(packPath);
  if (rule !== undefined) return { notOffered: rule };
  const split = splitPackPath(packPath);
  const wanted = options.namespace ?? MINECRAFT_NAMESPACE;
  if (split === null || (wanted !== 'any' && split.namespace !== wanted)) return null;
  const { root, rest } = split;
  if (root === 'assets') {
    const top = places.kinds.find((place) => place.root === root && place.file === rest);
    if (top !== undefined) {
      return rest === places.resource.sounds_file
        ? { kind: top, role: 'sound-event' }
        : { kind: top };
    }
    const textures = `${places.resource.textures}/`;
    if (rest.startsWith(textures) && rest.slice(textures.length).includes('/')) {
      if (rest.endsWith('.png')) return { role: 'texture' };
      if (rest.endsWith('.png.mcmeta')) return { role: 'texture-meta' };
    }
    if (rest.startsWith(`${TEXTS_FOLDER}/`)) return { role: 'texts' };
  }
  const found = kindFolderOf(places.kinds, root, rest);
  if (found === null) return null;
  if (!found.fits) return found.place.binary ? null : { kind: found.place, role: 'source' };
  if (root === 'assets' && found.place.folder === places.resource.lang) {
    return { kind: found.place, role: 'language' };
  }
  return { kind: found.place };
}

/** How the game takes a change of a kind's file (D3). */
export function howOfKind(place: KindPlace): MinecraftHow {
  if (place.merge === 'tag' || STACKED_KINDS.has(place.kindId)) return 'adds-to';
  if (place.merge === 'object') return 'by-key';
  return 'replaces';
}

/** The path of a kind's file below its folder, without the extension (`block/stone`). */
export function idPathOf(place: KindPlace, rest: string): string {
  const inside = place.folder === '' ? rest : rest.slice(place.folder.length + 1);
  return inside.endsWith(place.extension) ? inside.slice(0, -place.extension.length) : inside;
}

/** The group of a kind's files: tags by how they merge, language files by theirs, the rest by kind. */
function groupOfPlace(place: KindPlace): MinecraftGroupId {
  if (place.merge === 'tag') return 'tags';
  if (place.merge === 'object') return 'words';
  return groupOfKind(place.kindId);
}

/** The event names of a `sounds.json` (an object of events), or none when it is not one. */
export function soundEventsOf(sounds: unknown): string[] {
  if (typeof sounds !== 'object' || sounds === null || Array.isArray(sounds)) return [];
  return Object.keys(sounds).sort();
}

/** Input of {@link minecraftCatalogue}. */
export interface MinecraftCatalogueInput {
  readonly listing: MinecraftListing;
  readonly places: MinecraftPlaces;
  /** The user's names (`readLangNames`), or `null` without them: names come from file names. */
  readonly names: VanillaNames | null;
  /**
   * The event names of the store's `sounds.json` (read lazily by the picker, {@link
   * soundEventsOf}); without them the sound events are not listed yet. For a base of several
   * namespaces (ADR 0151 D11), the events of each namespace's `sounds.json` by namespace.
   */
  readonly soundEvents?: readonly string[] | Readonly<Record<string, readonly string[]>>;
  /**
   * The namespaces whose files are offered (ADR 0151 D11, B1252: a mod or pack the user changes
   * through an add-on, its listing read from the mod's own file). Without it, `minecraft` only.
   */
  readonly namespaces?: readonly string[];
}

/**
 * Every offered file of `listing` as an entry, sorted by group, picture folder and name; a
 * picture carries its sidecar rather than listing it apart. The jar wins over the store for a path
 * both hold.
 */
export function minecraftCatalogue(input: MinecraftCatalogueInput): MinecraftCatalogue {
  const { listing, places, names } = input;
  const wanted = input.namespaces ?? [MINECRAFT_NAMESPACE];
  const eventsOf = (namespace: string): readonly string[] => {
    const events = input.soundEvents;
    if (events === undefined) return [];
    return Array.isArray(events)
      ? events
      : ((events as Readonly<Record<string, readonly string[]>>)[namespace] ?? []);
  };
  const files = new Map<string, { path: string; source: 'jar' | 'store'; size: number }>();
  for (const entry of listing.store) {
    files.set(storeKeyPackPath(entry.key), { path: entry.key, source: 'store', size: entry.size });
  }
  for (const entry of listing.jar) {
    files.set(entry.path, { path: entry.path, source: 'jar', size: entry.size });
  }
  const entries: MinecraftEntry[] = [];
  const notOffered: { path: string; rule: NotOffered }[] = [];
  const unplaced: string[] = [];
  for (const [packPath, file] of files) {
    const split = splitPackPath(packPath);
    const namespace = split?.namespace ?? MINECRAFT_NAMESPACE;
    // A path of another namespace is placed as before (null, or its not-offered rule).
    const place = placeOf(packPath, places, {
      namespace: wanted.includes(namespace) ? namespace : (wanted[0] ?? MINECRAFT_NAMESPACE),
    });
    if (place === null) {
      unplaced.push(file.path);
      continue;
    }
    if ('notOffered' in place) {
      notOffered.push({ path: file.path, rule: place.notOffered });
      continue;
    }
    const base = { path: file.path, source: file.source, packPath, size: file.size };
    const rest = (split as { rest: string }).rest;
    if (place.role === 'texture-meta') continue;
    if (place.role === 'texture') {
      const inTextures = rest.slice(places.resource.textures.length + 1, -'.png'.length);
      const sidecar = files.get(`${packPath}.mcmeta`);
      entries.push({
        ...base,
        group: 'pictures',
        folder: inTextures.slice(0, inTextures.indexOf('/')),
        role: 'texture',
        id: `${namespace}:${inTextures}`,
        name: pictureName(inTextures, names),
        how: 'replaces',
        ...(sidecar === undefined ? {} : { sidecar: sidecar.path }),
      });
      continue;
    }
    if (place.role === 'texts') {
      entries.push({
        ...base,
        group: 'words',
        role: 'texts',
        id: `${namespace}:${rest}`,
        name: words(stem(rest.slice(TEXTS_FOLDER.length + 1))),
        how: 'replaces',
      });
      continue;
    }
    const kind = place.kind;
    if (kind === undefined) continue;
    if (place.role === 'sound-event') {
      for (const event of eventsOf(namespace)) {
        entries.push({
          ...base,
          group: 'sounds',
          kindId: kind.kindId,
          role: 'sound-event',
          id: `${namespace}:${event}`,
          name: soundEventName(event, names),
          how: 'by-key',
          key: event,
        });
      }
      continue;
    }
    const idPath = idPathOf(kind, rest);
    if (place.role === 'language') {
      entries.push({
        ...base,
        group: 'words',
        kindId: kind.kindId,
        role: 'language',
        id: `${namespace}:${idPath}`,
        name: languageName(idPath),
        how: 'by-key',
      });
      continue;
    }
    if (place.role === 'source') {
      const file = rest.slice(rest.lastIndexOf('/') + 1);
      const dot = file.lastIndexOf('.');
      entries.push({
        ...base,
        group: groupOfPlace(kind),
        kindId: kind.kindId,
        role: 'source',
        id: `${namespace}:${rest}`,
        name: dot <= 0 ? words(file) : `${words(file.slice(0, dot))} (${file.slice(dot + 1)})`,
        how: 'replaces',
      });
      continue;
    }
    entries.push({
      ...base,
      group: groupOfPlace(kind),
      kindId: kind.kindId,
      id: `${namespace}:${idPath}`,
      name: fileName(idPath, kind.kindId, names),
      how: howOfKind(kind),
    });
  }
  entries.sort(
    (a, b) =>
      groupOrder(a.group) - groupOrder(b.group) ||
      pictureFolderOrder(a.folder ?? '') - pictureFolderOrder(b.folder ?? '') ||
      (a.folder ?? '').localeCompare(b.folder ?? '') ||
      a.name.localeCompare(b.name) ||
      a.id.localeCompare(b.id) ||
      a.path.localeCompare(b.path),
  );
  return { version: listing.version, entries, notOffered, unplaced };
}
