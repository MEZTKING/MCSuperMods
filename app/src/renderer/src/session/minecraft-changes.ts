/**
 * The host checks of a project's changes to Minecraft itself (ADR 0150 D8, B1225): which of its
 * files change Minecraft's, and the four notes of Things to fix: a change that is the same as
 * Minecraft's file (`minecraft.change-same`), a file Minecraft does not have on this version
 * (`minecraft.change-not-in-version`), a change to how land is made (`minecraft.change-new-land-only`)
 * and a tag change that takes Minecraft's entries out (`minecraft.tag-takes-out`). Their words are
 * in the lazy `plain-problems-minecraft.ts`.
 *
 * Loaded lazily by `ProjectSession` once a project has something in the `minecraft` namespace, so
 * the catalogue's code stays out of the first paint (ADR 0126 D4). Minecraft's bytes are read
 * through the injected reader when asked, compared in memory and dropped (ADR 0150 D2).
 *
 * @packageDocumentation
 */

import type { Element, Json, Problem, Project, ResourceLocation } from '@msm/core';
import { utf8 } from '@msm/core';
import type { ElementKind, TargetFacts } from '@msm/plugin-api';
import type { PlatformAdapter } from '../../../shared/platform';
import type { ChangeItem } from '../changeset/changeset';
import {
  MINECRAFT_NAMESPACE,
  type MinecraftListing,
  type MinecraftPlaces,
  minecraftPlaces,
  placeOf,
} from '../minecraft-files/catalogue';
import {
  assetPackPath,
  elementPackPath,
  type MinecraftChangeRecord,
  minecraftChangeOf,
  minecraftChangesOf,
} from '../minecraft-files/classify';
import {
  type PutBack,
  type PutBackTarget,
  putBack,
  sameAsMinecraft,
  tagValueId,
} from '../minecraft-files/copy-model';
import { pictureName } from '../minecraft-files/names';
import { displayNameOf } from './plain-problems';
import type { ApplyChangesetOptions } from './project-session';

export type { MinecraftChangeRecord } from '../minecraft-files/classify';
export type { PutBackTarget } from '../minecraft-files/copy-model';

/** The codes of the checks. */
export const MinecraftChangeCodes = {
  same: 'minecraft.change-same',
  notInVersion: 'minecraft.change-not-in-version',
  newLandOnly: 'minecraft.change-new-land-only',
  tagTakesOut: 'minecraft.tag-takes-out',
} as const;

/**
 * What the session publishes of the project's changes to Minecraft (`SessionSnapshot
 * .minecraftChanges`): the changes of the last pass, and what the banner, Compare and the marks
 * need to read and put back.
 */
export interface MinecraftChangesView {
  /** The Minecraft version the changes were classified against. */
  readonly mcVersion: string;
  /** Every change, sorted by pack path. */
  readonly records: readonly MinecraftChangeRecord[];
  /** Whether the user's own Minecraft was read (else the changes are known by namespace and kind). */
  readonly listed: boolean;
  /** Minecraft's own file at a pack path, read when asked; `null` when it cannot be read. */
  readMinecraft(packPath: string): Promise<Uint8Array | null>;
  /** The bytes of the project's own file in the `minecraft` namespace; `null` when missing. */
  readAsset(path: string): Promise<Uint8Array | null>;
  /** **Put Minecraft's back** as one undo step. */
  putBack(target: PutBackTarget, name?: string): Promise<void>;
  /**
   * Applies one change to the project's changes as one undo step (the upgrade report's **Start
   * again from the new one**, ADR 0150 D10, B1230). Optional so views written before it type.
   */
  apply?(items: ChangeItem[], label: string, options: ApplyChangesetOptions): Promise<void>;
}

/** Input of {@link checkMinecraftChanges}. */
export interface MinecraftChangeCheckInput {
  readonly project: Project;
  /** The reader's listing of the target's version; `null` when the user's game was not found. */
  readonly listing: MinecraftListing | null;
  readonly places: MinecraftPlaces;
  /** The target's Minecraft version, for the words. */
  readonly mcVersion: string;
  /** Minecraft's files by the reader's path (a jar path or a store key); a missing one is `null`. */
  readMinecraft(paths: readonly string[]): Promise<ReadonlyMap<string, Uint8Array | null>>;
  /** The project's own bytes at `path` in the `minecraft` namespace, or `null`. */
  readAsset(path: string): Promise<Uint8Array | null>;
}

/** What {@link checkMinecraftChanges} found. */
export interface MinecraftChangeCheck {
  readonly records: MinecraftChangeRecord[];
  readonly problems: Problem[];
}

/** At most this many of Minecraft's files are read for one pass (`readFiles` takes 64 a call). */
const MOST_READ = 256;
const BATCH = 64;

/** The jar's paths and the store's keys of a listing, kept per listing. */
const listingSets = new WeakMap<
  MinecraftListing,
  { jar: ReadonlySet<string>; store: ReadonlySet<string> }
>();

/**
 * The reader's path of a pack path: the jar path when the jar has it, else the store key; `null`
 * when the listing has neither (or there is no listing).
 */
export function readerPathOf(packPath: string, listing: MinecraftListing | null): string | null {
  if (listing === null) return null;
  let sets = listingSets.get(listing);
  if (sets === undefined) {
    sets = {
      jar: new Set(listing.jar.map((entry) => entry.path)),
      store: new Set(listing.store.map((entry) => entry.key)),
    };
    listingSets.set(listing, sets);
  }
  if (sets.jar.has(packPath)) return packPath;
  const key = packPath.startsWith('assets/') ? packPath.slice('assets/'.length) : null;
  return key !== null && sets.store.has(key) ? key : null;
}

/** Kinds whose change shapes only land not made yet (D6): world generation, dimensions, buildings. */
export function shapesNewLandOnly(kindId: string): boolean {
  return (
    kindId.startsWith(`${MINECRAFT_NAMESPACE}:worldgen/`) ||
    kindId === `${MINECRAFT_NAMESPACE}:dimension_type` ||
    kindId === `${MINECRAFT_NAMESPACE}:dimension` ||
    kindId === `${MINECRAFT_NAMESPACE}:structure_template`
  );
}

/** A picture's or file's name in words (`textures/block/stone.png` is "Stone"). */
export function assetName(path: string): string {
  const inTextures = path.startsWith('textures/') ? path.slice('textures/'.length) : path;
  const bare = inTextures.replace(/\.png(\.mcmeta)?$/, '').replace(/\.[a-z0-9]+$/, '');
  return pictureName(bare, null);
}

function isObject(value: Json | undefined): value is { [key: string]: Json } {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parsed(bytes: Uint8Array): Json | undefined {
  try {
    return JSON.parse(utf8.decode(bytes)) as Json;
  } catch {
    return undefined;
  }
}

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let index = 0; index < a.length; index += 1) if (a[index] !== b[index]) return false;
  return true;
}

/** The ids of a tag's `values`. */
function tagIds(data: Json | undefined): Set<string> {
  const values = isObject(data) && Array.isArray(data.values) ? data.values : [];
  return new Set(values.map(tagValueId));
}

/**
 * Whether an element's change is the same as Minecraft's file: a whole file equal to it, every
 * line or event of a change by key equal to Minecraft's, a tag that adds nothing Minecraft's
 * list lacks (and, when it replaces the list, holds all of it). `undefined` when it cannot say
 * (a file that is not JSON, a stacked kind).
 */
function elementSame(
  element: Element,
  record: MinecraftChangeRecord,
  places: MinecraftPlaces,
  minecraft: Uint8Array,
): boolean | undefined {
  if (!record.packPath.endsWith('.json')) return undefined;
  const theirs = parsed(minecraft);
  if (theirs === undefined) return undefined;
  const place = placeOf(record.packPath, places);
  const kind = place !== null && 'kind' in place ? place.kind : undefined;
  if (kind?.merge === 'tag') {
    const ours = tagIds(element.data);
    const minecraftIds = tagIds(theirs);
    const addsNothing = [...ours].every((id) => minecraftIds.has(id));
    const replaces = isObject(element.data) && element.data.replace === true;
    return addsNothing && (!replaces || ours.size === minecraftIds.size);
  }
  if (record.how === 'by-key') {
    if (!isObject(element.data) || !isObject(theirs)) return undefined;
    const data = element.data;
    return Object.keys(data).every(
      (key) => theirs[key] !== undefined && sameAsMinecraft(data[key] as Json, theirs[key] as Json),
    );
  }
  if (record.how === 'adds-to') return undefined;
  return sameAsMinecraft(element.data, theirs);
}

/** The element of the `minecraft` namespace with `id`. */
function elementOf(project: Project, id: ResourceLocation): Element | undefined {
  return project.namespaces
    .find((namespace) => namespace.name === MINECRAFT_NAMESPACE)
    ?.elements.find((element) => element.id === id);
}

/**
 * Classifies the project's changes to Minecraft and finds the four notes of D8. Pure but for the
 * injected reads.
 */
export async function checkMinecraftChanges(
  input: MinecraftChangeCheckInput,
): Promise<MinecraftChangeCheck> {
  const { project, listing, places, mcVersion } = input;
  const records = minecraftChangesOf(project, listing, places);
  const problems: Problem[] = [];
  const nameOf = (record: { element?: ResourceLocation; asset?: string }): string => {
    if (record.element !== undefined) {
      const element = elementOf(project, record.element);
      return element === undefined ? record.element : displayNameOf(element);
    }
    return assetName(record.asset ?? '');
  };
  const about = (record: {
    element?: ResourceLocation;
    asset?: string;
  }): Pick<Problem, 'elementId' | 'file'> =>
    record.element !== undefined
      ? { elementId: record.element }
      : { file: assetPackPath(MINECRAFT_NAMESPACE, record.asset ?? '') };

  // A file at a path Minecraft does not have on this version adds one rather than changing it.
  const own = project.namespaces.find((namespace) => namespace.name === MINECRAFT_NAMESPACE);
  if (listing !== null && own !== undefined) {
    const assets = new Set(own.assets.map((asset) => asset.path));
    const candidates: { packPath: string; element?: ResourceLocation; asset?: string }[] = [
      ...own.elements.flatMap((element) => {
        const packPath = elementPackPath(element, places);
        return packPath === null ? [] : [{ packPath, element: element.id }];
      }),
      ...own.assets
        .filter(
          (asset) =>
            !(
              asset.path.endsWith('.png.mcmeta') &&
              assets.has(asset.path.slice(0, -'.mcmeta'.length))
            ),
        )
        .map((asset) => ({
          packPath: assetPackPath(MINECRAFT_NAMESPACE, asset.path),
          asset: asset.path,
        })),
    ];
    for (const candidate of candidates) {
      if (minecraftChangeOf(project, candidate.packPath, null, places) === null) continue;
      if (minecraftChangeOf(project, candidate.packPath, listing, places) !== null) continue;
      problems.push({
        severity: 'warning',
        code: MinecraftChangeCodes.notInVersion,
        message: `Minecraft ${mcVersion} has no ${nameOf(candidate)} of its own, so this adds a new file rather than changing one of Minecraft's.`,
        ...about(candidate),
      });
    }
  }

  for (const record of records) {
    if (record.element === undefined) continue;
    const element = elementOf(project, record.element);
    if (element === undefined) continue;
    if (shapesNewLandOnly(element.kind)) {
      problems.push({
        severity: 'info',
        code: MinecraftChangeCodes.newLandOnly,
        message: `${nameOf(record)} changes how Minecraft makes the world: only land made from now on follows it, and land already made stays as it is.`,
        ...about(record),
      });
    }
    const place = placeOf(record.packPath, places);
    const merge = place !== null && 'kind' in place ? place.kind?.merge : undefined;
    if (merge === 'tag' && record.how === 'replaces') {
      problems.push({
        severity: 'info',
        code: MinecraftChangeCodes.tagTakesOut,
        message: `${nameOf(record)} takes some of Minecraft's own entries out, so it also leaves out what other mods add to this list.`,
        ...about(record),
      });
    }
  }

  // The same as Minecraft's: read Minecraft's files of the changes, compare, drop the bytes.
  const readable = records
    .map((record) => ({ record, path: readerPathOf(record.packPath, listing) }))
    .filter(
      (entry): entry is { record: MinecraftChangeRecord; path: string } => entry.path !== null,
    )
    .filter((entry) => entry.record.asset !== undefined || entry.record.packPath.endsWith('.json'))
    .slice(0, MOST_READ);
  for (let start = 0; start < readable.length; start += BATCH) {
    const batch = readable.slice(start, start + BATCH);
    const read = await input.readMinecraft(batch.map((entry) => entry.path));
    for (const { record, path } of batch) {
      const minecraft = read.get(path) ?? null;
      if (minecraft === null) continue;
      let same: boolean | undefined;
      if (record.asset !== undefined) {
        const ours = await input.readAsset(record.asset);
        same = ours === null ? undefined : sameBytes(ours, minecraft);
      } else if (record.element !== undefined) {
        const element = elementOf(project, record.element);
        same = element === undefined ? undefined : elementSame(element, record, places, minecraft);
      }
      if (same !== true) continue;
      problems.push({
        severity: 'info',
        code: MinecraftChangeCodes.same,
        message: `${nameOf(record)} is the same as Minecraft's own, so it changes nothing: Put Minecraft's back takes it out.`,
        ...about(record),
      });
    }
  }
  return { records, problems };
}

/** What one changes pass found: the notes of Things to fix, and the view (without changes, none). */
export interface MinecraftChangesFound {
  readonly problems: readonly Problem[];
  readonly view: MinecraftChangesView | undefined;
}

/** What the session hands {@link sessionMinecraftChanges}. */
export interface SessionMinecraftChangesInput {
  readonly project: Project;
  readonly target: TargetFacts;
  readonly kinds: Iterable<ElementKind>;
  readonly minecraft: Pick<PlatformAdapter['minecraft'], 'listFiles' | 'readFiles'>;
  readonly fs: {
    exists(path: string): Promise<boolean>;
    readFile(path: string): Promise<Uint8Array>;
  };
  /** An object the session keeps for the pass's memory (the places, the listing). */
  readonly memo: object;
  /** The project as it is now (Put back acts on it, not on the pass's). */
  current(): Project;
  /** The session's `applyChangeset`, for **Put Minecraft's back** as one undo step. */
  apply(items: ChangeItem[], label: string, options: ApplyChangesetOptions): Promise<unknown>;
}

/** What one pass keeps for the next. */
interface Memo {
  places?: { targetId: string; places: Promise<MinecraftPlaces> };
  listing?: { mcVersion: string; at: number; listing: Promise<MinecraftListing | null> };
}

const memos = new WeakMap<object, Memo>();

/** A missing game is asked for again after this long. */
const ASK_AGAIN_MS = 60_000;

function listingOf(
  memo: Memo,
  minecraft: SessionMinecraftChangesInput['minecraft'],
  mcVersion: string,
): Promise<MinecraftListing | null> {
  const held = memo.listing;
  const now = Date.now();
  const ask = (): Promise<MinecraftListing | null> => {
    const listing = (minecraft.listFiles?.(mcVersion) ?? Promise.resolve(null)).catch(() => null);
    memo.listing = { mcVersion, at: now, listing };
    return listing;
  };
  if (held === undefined || held.mcVersion !== mcVersion) return ask();
  return held.listing.then((listing) =>
    listing === null && now - held.at > ASK_AGAIN_MS ? ask() : listing,
  );
}

/**
 * The session's changes pass: the kinds' places (once a target), the reader's listing (kept once
 * found), the checks, and the view the snapshot publishes (`undefined` without changes).
 */
export async function sessionMinecraftChanges(
  input: SessionMinecraftChangesInput,
): Promise<MinecraftChangesFound | null> {
  const { target, minecraft, fs } = input;
  const own = input.project.namespaces.find((namespace) => namespace.name === MINECRAFT_NAMESPACE);
  if (own === undefined || (own.elements.length === 0 && own.assets.length === 0)) return null;
  let memo = memos.get(input.memo);
  if (memo === undefined) {
    memo = {};
    memos.set(input.memo, memo);
  }
  if (memo.places?.targetId !== target.id) {
    memo.places = { targetId: target.id, places: minecraftPlaces([...input.kinds], target) };
  }
  const places = await memo.places.places;
  const mcVersion = target.mcVersion;
  const listing = await listingOf(memo, minecraft, mcVersion);
  const readMinecraft = async (paths: readonly string[]) => {
    const out = new Map<string, Uint8Array | null>();
    const answers = (await minecraft.readFiles?.(mcVersion, paths)) ?? [];
    for (const answer of answers) out.set(answer.path, answer.ok ? answer.bytes : null);
    return out;
  };
  const readAsset = async (path: string): Promise<Uint8Array | null> => {
    const file = `assets/${MINECRAFT_NAMESPACE}/${path}`;
    return (await fs.exists(file)) ? fs.readFile(file) : null;
  };
  const found = await checkMinecraftChanges({
    project: input.project,
    listing,
    places,
    mcVersion,
    readMinecraft,
    readAsset,
  });
  const view: MinecraftChangesView | undefined =
    found.records.length === 0
      ? undefined
      : {
          mcVersion,
          records: found.records,
          listed: listing !== null,
          readMinecraft: async (packPath) => {
            const path = readerPathOf(packPath, listing);
            return path === null ? null : ((await readMinecraft([path])).get(path) ?? null);
          },
          readAsset,
          apply: async (items, label, options) => {
            await input.apply(items, label, options);
          },
          putBack: async (what, name) => {
            const back = putBackOf(input.current(), what, name);
            if (back !== null) {
              await input.apply(back.items, back.label, {
                writes: back.writes,
                removes: back.removeAssets,
              });
            }
          },
        };
  return { problems: found.problems, view };
}

/** **Put Minecraft's back**'s changeset, or `null` when the project does not have the change. */
export function putBackOf(project: Project, target: PutBackTarget, name?: string): PutBack | null {
  const back = putBack(project, target, name);
  return back.items.length === 0 && back.writes.length === 0 && back.removeAssets.length === 0
    ? null
    : back;
}
