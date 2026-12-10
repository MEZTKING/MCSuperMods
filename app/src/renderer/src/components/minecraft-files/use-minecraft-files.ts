/**
 * What **Change something in Minecraft** asks of the host, and the two ways in run over it
 * (ADR 0150 D1 to D3, D7): the catalogue of the user's own Minecraft (B1222's
 * `minecraftCatalogue` over B1221's listing), Minecraft's file read when the user picks it, and
 * **Start from this** and **Change this in Minecraft** as one `applyChangeset` step each (a
 * picture opens in the painter, whose Save is that step, as it was for **Change a Minecraft
 * texture**). The bytes go only into the user's project, on the user's pick (D9); nothing here is
 * cached beyond the open dialog but the kinds' places a target and the sound event names a version.
 *
 * @packageDocumentation
 */

import {
  findElement,
  type Json,
  type Project,
  type Reference,
  type ResourceLocation,
} from '@msm/core';
import type { ElementKind, TargetFacts } from '@msm/plugin-api';
import { importStructureFile } from '@msm/plugin-structures';
import { useEffect, useState } from 'react';
import type {
  MinecraftFilesListing,
  MinecraftPathAnswer,
  VanillaNames,
} from '../../../../shared/platform';
import {
  MINECRAFT_NAMESPACE,
  type MinecraftCatalogue,
  type MinecraftEntry,
  type MinecraftPlaces,
  minecraftCatalogue,
  minecraftPlaces,
  soundEventsOf,
} from '../../minecraft-files/catalogue';
import {
  assetPathOf,
  changeOf,
  freePath,
  type ImportStructure,
  idFromName,
  type MinecraftChange,
  MinecraftCopyError,
  selfRewriter,
  startFrom,
} from '../../minecraft-files/copy-model';
import { pickSidecar, pngSize } from '../mc-textures/catalogue';

/** The line shown when the Minecraft folder is not set up (D2). */
export const NOT_SET_UP_WORDS =
  "Minecraft's files come from your own Minecraft: set up the Minecraft folder first.";

/** The line under **Change this in Minecraft** (D3). */
export const CHANGES_MINECRAFT_WORDS =
  'This changes Minecraft itself, in every world that uses your pack or mod.';

/** Why a file has no **Start from this** (the game reads it only at Minecraft's own place). */
export const ONLY_CHANGE_WORDS =
  'Minecraft reads this file only at its own place, so it can only be changed.';

/** A picture for the painter: Minecraft's own, or the user's change of it. */
export interface MinecraftPaintRequest {
  readonly namespace: string;
  readonly path: string;
  /** Minecraft's picture, read now. */
  readonly bytes: Uint8Array;
  /**
   * Minecraft's `.png.mcmeta` beside it, when it has one, handed to the painter as a pick's
   * (`pickSidecar`): its Save keeps Minecraft's own while the picture keeps its size (B1226).
   */
  readonly sidecar: Uint8Array | null;
  /** Whether the project already holds the picture (the painter then opens the user's copy). */
  readonly existing: boolean;
  /** The painter's title. */
  readonly title: string;
}

/** The host side of the picker. `App` provides it; tests give their own. */
export interface MinecraftFilesHost {
  /** The project's Minecraft version, or `null` without a target. */
  readonly mcVersion: string | null;
  /** The project's target, whose folder records place the files. */
  readonly target: TargetFacts | null;
  /** Every registered kind (their places are learned by a probe lowering, B1222). */
  readonly kinds: readonly ElementKind[];
  readonly project: Project | null;
  /** The user's own namespace a **Start from** copy goes to, or `null` with none. */
  readonly namespace: string | null;
  /** The reader's listing (`minecraft:listFiles`), `null` when no launcher holds the version. */
  listFiles(): Promise<MinecraftFilesListing | null>;
  /** Up to 64 of Minecraft's files (`minecraft:readFiles`). */
  readFiles(paths: readonly string[]): Promise<MinecraftPathAnswer[]>;
  /** The user's names (`readNames`), or `null` without them. */
  names(): Promise<VanillaNames | null>;
  /** The F2 rename's references (`session.referencesForRename`): a copy's to itself follow it. */
  readonly referencesForRename?: (project: Project, id: ResourceLocation) => readonly Reference[];
  /**
   * Applies one change as one undo step (nothing when it has no items), then selects what it made
   * and opens its Studio, and says `done` in the status line.
   */
  apply(change: MinecraftChange, done: string): Promise<void>;
  /** Opens the painter on a picture (its Save is the one undo step). */
  paint(request: MinecraftPaintRequest): void;
  /** Opens the Minecraft folder set-up (Settings). */
  openSetUp(): void;
}

/** What the catalogue hook answers. */
export type CatalogueState =
  | { readonly state: 'loading' }
  | { readonly state: 'not-set-up' }
  | { readonly state: 'failed'; readonly message: string }
  | { readonly state: 'ready'; readonly catalogue: MinecraftCatalogue };

/** The kinds' places, worked out once a kind list and target (one probe lowering a kind). */
const placesHeld = new WeakMap<readonly ElementKind[], Map<string, Promise<MinecraftPlaces>>>();

/** The places of `kinds` on `target`, kept for the run. */
export function placesOf(
  kinds: readonly ElementKind[],
  target: TargetFacts,
): Promise<MinecraftPlaces> {
  let byTarget = placesHeld.get(kinds);
  if (byTarget === undefined) {
    byTarget = new Map();
    placesHeld.set(kinds, byTarget);
  }
  let found = byTarget.get(target.id);
  if (found === undefined) {
    found = minecraftPlaces(kinds, target);
    found.catch(() => byTarget?.delete(target.id));
    byTarget.set(target.id, found);
  }
  return found;
}

/** The store key of the sound events. */
const SOUNDS_KEY = 'minecraft/sounds.json';

/** The sound event names of a version's `sounds.json`, kept for the run (names only). */
const soundEventsHeld = new Map<string, Promise<string[]>>();

/** The event names of the store's `sounds.json`, or none when it cannot be read. */
function soundEventsFor(host: MinecraftFilesHost, listing: MinecraftFilesListing) {
  if (!listing.store.some((entry) => entry.key === SOUNDS_KEY)) return Promise.resolve([]);
  const key = listing.version;
  let held = soundEventsHeld.get(key);
  if (held === undefined) {
    held = readOne(host, SOUNDS_KEY).then(
      (bytes) => (bytes === null ? [] : soundEventsOf(parseJson(bytes))),
      () => [],
    );
    void held.then((events) => {
      if (events.length === 0) soundEventsHeld.delete(key);
    });
    soundEventsHeld.set(key, held);
  }
  return held;
}

/** Forgets what is kept for the run (tests; Settings changed the game folder). */
export function forgetMinecraftFiles(): void {
  soundEventsHeld.clear();
}

/** The catalogue of the user's own Minecraft for `host`, or why there is none. */
export async function loadCatalogue(host: MinecraftFilesHost): Promise<CatalogueState> {
  if (host.mcVersion === null || host.target === null) return { state: 'not-set-up' };
  const listing = await host.listFiles();
  if (listing === null) return { state: 'not-set-up' };
  const [places, names, soundEvents] = await Promise.all([
    placesOf(host.kinds, host.target),
    host.names().catch(() => null),
    soundEventsFor(host, listing),
  ]);
  return {
    state: 'ready',
    catalogue: minecraftCatalogue({ listing, places, names, soundEvents }),
  };
}

/** The catalogue, loaded again whenever `retry` changes (the Minecraft folder was set up). */
export function useMinecraftCatalogue(host: MinecraftFilesHost, retry: unknown): CatalogueState {
  const [state, setState] = useState<CatalogueState>({ state: 'loading' });
  useEffect(() => {
    let live = true;
    loadCatalogue(host).then(
      (found) => {
        if (live) setState(found);
      },
      (caught: unknown) => {
        if (live) setState({ state: 'failed', message: messageOf(caught) });
      },
    );
    return () => {
      live = false;
    };
  }, [host.mcVersion, host.target, host.kinds, retry]);
  return state;
}

function messageOf(caught: unknown): string {
  return caught instanceof Error ? caught.message : String(caught);
}

/** One of Minecraft's files, or `null` when the reader has none. */
export async function readOne(host: MinecraftFilesHost, path: string): Promise<Uint8Array | null> {
  const [answer] = await host.readFiles([path]);
  return answer?.ok === true ? answer.bytes : null;
}

/** Minecraft's file of `entry`, or a plain error saying it cannot be read. */
async function needOne(host: MinecraftFilesHost, entry: MinecraftEntry): Promise<Uint8Array> {
  const bytes = await readOne(host, entry.path);
  if (bytes === null) {
    throw new MinecraftCopyError(`${entry.name} is not in your Minecraft's files any more.`);
  }
  return bytes;
}

/** The JSON of `bytes`, or `null`. */
export function parseJson(bytes: Uint8Array): Json | null {
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) as Json;
  } catch {
    return null;
  }
}

/** The importer of a structure template's `.nbt` on `target` (its data version). */
export function structureImporter(target: TargetFacts | null): ImportStructure {
  return (bytes) => {
    const result = importStructureFile({ name: 'copy.nbt', bytes }, MINECRAFT_NAMESPACE, 'nbt', {
      ...(target === null ? {} : { targetDataVersion: target.dataVersion }),
    });
    return result.elements[0]?.data ?? null;
  };
}

/** The element id of the sound events file an entry's event lives in (`minecraft:sounds`). */
function soundsElementOf(entry: MinecraftEntry, namespace: string): ResourceLocation {
  const name = entry.packPath.slice(entry.packPath.lastIndexOf('/') + 1);
  const dot = name.lastIndexOf('.');
  return `${namespace}:${dot <= 0 ? name : name.slice(0, dot)}` as ResourceLocation;
}

function isObject(value: unknown): value is { [key: string]: Json } {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Minecraft's sidecar as the painter takes it with Minecraft's picture (`pickSidecar`). */
function paintSidecar(bytes: Uint8Array, sidecar: Uint8Array | null): Uint8Array | null {
  const size = pngSize(bytes);
  return sidecar === null || size === null ? null : pickSidecar(sidecar, size.width, size.height);
}

/** Whether the project already changes `entry` (the second button then reads **Open my change**). */
export function projectChanges(entry: MinecraftEntry, project: Project | null): boolean {
  if (project === null) return false;
  if (entry.role === 'texture' || entry.role === 'texts' || entry.role === 'source') {
    const path = assetPathOf(entry);
    return (
      project.namespaces
        .find((each) => each.name === MINECRAFT_NAMESPACE)
        ?.assets.some((asset) => asset.path === path) ?? false
    );
  }
  if (entry.role === 'sound-event') {
    const data = findElement(project, soundsElementOf(entry, MINECRAFT_NAMESPACE))?.data;
    return entry.key !== undefined && isObject(data) && entry.key in data;
  }
  return findElement(project, entry.id as ResourceLocation) !== undefined;
}

/** Whether **Start from this** can copy `entry` (not a language, `texts/` file or shader source). */
export function canStartFrom(entry: MinecraftEntry): boolean {
  if (entry.role === 'language' || entry.role === 'texts' || entry.role === 'source') return false;
  return entry.role === 'texture' || entry.kindId !== undefined;
}

/** The parent folders of an id path, with a trailing slash. */
function folderOf(path: string): string {
  const slash = path.lastIndexOf('/');
  return slash < 0 ? '' : path.slice(0, slash + 1);
}

/** The project's element ids and asset paths in `namespace`. */
function takenIn(project: Project | null, namespace: string) {
  const entry = project?.namespaces.find((each) => each.name === namespace);
  return {
    ids: new Set((project?.namespaces ?? []).flatMap((each) => each.elements.map((e) => e.id))),
    assets: new Set(entry?.assets.map((asset) => asset.path) ?? []),
  };
}

/**
 * The id a **Start from** copy named `name` gets in `namespace` (as `startFrom` makes it), shown
 * under More options; `null` when the name makes no id yet.
 */
export function startedId(
  entry: MinecraftEntry,
  name: string,
  project: Project | null,
  namespace: string,
): string | null {
  const made = idFromName(name);
  if (made === '' || made.replaceAll('/', '') === '') return null;
  const taken = takenIn(project, namespace);
  if (entry.role === 'texture') {
    const prefix = folderOf(assetPathOf(entry));
    const free = freePath(made, (candidate) => taken.assets.has(`${prefix}${candidate}.png`));
    const inTextures = `${prefix}${free}`.replace(/^textures\//, '');
    return `${namespace}:${inTextures}`;
  }
  if (entry.role === 'sound-event') {
    const data =
      project === null ? undefined : findElement(project, soundsElementOf(entry, namespace))?.data;
    const key = freePath(made.replaceAll('/', '.'), (candidate) =>
      isObject(data) ? candidate in data : false,
    );
    return `${namespace}:${key}`;
  }
  const prefix = folderOf(entry.id.slice(entry.id.indexOf(':') + 1));
  const free = freePath(made, (candidate) => taken.ids.has(`${namespace}:${prefix}${candidate}`));
  return `${namespace}:${prefix}${free}`;
}

/** The name a **Start from** suggests: the thing's name with "My" before it. */
export function suggestedName(entry: MinecraftEntry): string {
  return `My ${entry.name.charAt(0).toLowerCase()}${entry.name.slice(1)}`;
}

/**
 * **Change this in Minecraft** (D3): a picture opens in the painter (on the user's change when
 * there is one); anything else is one `applyChangeset` step written at Minecraft's own path in the
 * `minecraft` namespace (nothing when the project already changes it), then its Studio opens.
 */
export async function changeEntry(host: MinecraftFilesHost, entry: MinecraftEntry): Promise<void> {
  const existing = projectChanges(entry, host.project);
  if (entry.role === 'texture') {
    const [bytes, sidecar] = await Promise.all([
      needOne(host, entry),
      entry.sidecar === undefined ? Promise.resolve(null) : readOne(host, entry.sidecar),
    ]);
    host.paint({
      namespace: MINECRAFT_NAMESPACE,
      path: assetPathOf(entry),
      bytes,
      sidecar: paintSidecar(bytes, sidecar),
      existing,
      title: `Change how ${entry.name} looks in Minecraft`,
    });
    return;
  }
  const needsBytes =
    !existing &&
    entry.role !== 'language' &&
    entry.role !== 'sound-event' &&
    entry.how !== 'by-key';
  const bytes = needsBytes ? await needOne(host, entry) : null;
  const change = changeOf(entry, bytes, host.project, {
    importStructure: structureImporter(host.target),
  });
  await host.apply(
    change,
    change.items.length === 0
      ? ''
      : `Minecraft's ${entry.name} is in your mod to change: the game uses your version. Undo takes it back.`,
  );
}

/**
 * **Start from this** (D3): a copy of `entry` in the user's own namespace under `name`, as one
 * `applyChangeset` step (a picture: the painter on the copy, saved as one step), then its Studio.
 *
 * @throws MinecraftCopyError When there is no namespace of the user's, the name makes no id, the
 *   file cannot be read or it can only be changed.
 */
export async function startEntry(
  host: MinecraftFilesHost,
  entry: MinecraftEntry,
  name: string,
): Promise<void> {
  const namespace = host.namespace;
  if (namespace === null) throw new MinecraftCopyError('Open or make a mod first.');
  if (!canStartFrom(entry)) throw new MinecraftCopyError(ONLY_CHANGE_WORDS);
  const [bytes, sidecar] = await Promise.all([
    needOne(host, entry),
    entry.role === 'texture' && entry.sidecar !== undefined
      ? readOne(host, entry.sidecar)
      : Promise.resolve(null),
  ]);
  const change = startFrom(entry, bytes, {
    namespace,
    name,
    project: host.project,
    sidecar,
    importStructure: structureImporter(host.target),
    ...(host.referencesForRename === undefined
      ? {}
      : { rewriteSelf: selfRewriter(host.referencesForRename) }),
  });
  if (change === null) throw new MinecraftCopyError(ONLY_CHANGE_WORDS);
  if ('asset' in change.opens) {
    host.paint({
      namespace,
      path: change.opens.asset.path,
      bytes,
      sidecar: paintSidecar(bytes, sidecar),
      existing: false,
      title: `${name}: started from Minecraft's ${entry.name}`,
    });
    return;
  }
  await host.apply(change, `${name} started from Minecraft's ${entry.name}. Undo takes it back.`);
}

/** The most paths one read asks for (the reader's limit). */
const READ_BATCH = 64;

/**
 * A reader of Minecraft's pictures for the list's small pictures: the paths asked for within one
 * turn of the event loop go to the reader together, at most {@link READ_BATCH} a call. Kept by
 * the open dialog only.
 */
export function batchedReader(
  host: Pick<MinecraftFilesHost, 'readFiles'>,
): (path: string) => Promise<Uint8Array | null> {
  let waiting: { path: string; done(bytes: Uint8Array | null): void }[] = [];
  const flush = (): void => {
    const now = waiting;
    waiting = [];
    for (let start = 0; start < now.length; start += READ_BATCH) {
      const part = now.slice(start, start + READ_BATCH);
      host.readFiles(part.map((each) => each.path)).then(
        (answers) => {
          for (const each of part) {
            const answer = answers.find((found) => found.path === each.path);
            each.done(answer?.ok === true ? answer.bytes : null);
          }
        },
        () => {
          for (const each of part) each.done(null);
        },
      );
    }
  };
  return (path) =>
    new Promise((resolve) => {
      if (waiting.length === 0) setTimeout(flush, 0);
      waiting.push({ path, done: resolve });
    });
}
