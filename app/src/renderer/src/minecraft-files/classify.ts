/**
 * Which of a project's files change Minecraft itself, and how (ADR 0150 D8): against the listing
 * of the user's own jar and store when the reader has given one, else by namespace and kind. A
 * change is known by its path (D13: nothing is stored about where a copy came from). The element
 * list's **Changes to Minecraft**, the asset list, My things, the exports' counts and the checks
 * of Things to fix read it (B1225). Pure.
 *
 * @packageDocumentation
 */

import { type Element, findElement, type Project, type ResourceLocation } from '@msm/core';
import {
  howOfKind,
  idPathOf,
  MINECRAFT_NAMESPACE,
  type MinecraftHow,
  type MinecraftListing,
  type MinecraftPlaces,
  placeOf,
  splitPackPath,
  storeKeyPackPath,
} from './catalogue';

const listed = new WeakMap<MinecraftListing, ReadonlySet<string>>();

/** Every pack path of a listing (the jar's paths and the store's keys as pack paths), kept per listing. */
export function listedPackPaths(listing: MinecraftListing): ReadonlySet<string> {
  const held = listed.get(listing);
  if (held !== undefined) return held;
  const paths = new Set<string>([
    ...listing.jar.map((entry) => entry.path),
    ...listing.store.map((entry) => storeKeyPackPath(entry.key)),
  ]);
  listed.set(listing, paths);
  return paths;
}

/**
 * How the project's file at `packPath` changes Minecraft's (`replaces`, `by-key`, `adds-to`), or
 * `null` when it does not change one of Minecraft's files: it is not in the `minecraft` namespace,
 * or (with a listing) Minecraft has no file at that path on this version (it adds a file rather
 * than changing one), or (without a listing) no kind or role of Minecraft's places it. A tag change
 * that says `replace: true` replaces Minecraft's list; one that only adds, adds to it.
 */
export function minecraftChangeOf(
  project: Project,
  packPath: string,
  listing: MinecraftListing | null,
  places: MinecraftPlaces,
): MinecraftHow | null {
  return baseChangeOf(
    project,
    packPath,
    MINECRAFT_NAMESPACE,
    listing === null ? null : listedPackPaths(listing),
    places,
  );
}

/**
 * {@link minecraftChangeOf} for any base (ADR 0151 D11, B1252): how the project's file at
 * `packPath` changes the base's file in `namespace` (Minecraft's, or a mod's an add-on changes),
 * against `listed`, the base's own pack paths (`null`: by namespace and kind alone).
 */
export function baseChangeOf(
  project: Project,
  packPath: string,
  namespace: string,
  listed: ReadonlySet<string> | null,
  places: MinecraftPlaces,
): MinecraftHow | null {
  const split = splitPackPath(packPath);
  if (split === null || split.namespace !== namespace) return null;
  const inListing = listed === null ? undefined : listed.has(packPath);
  if (inListing === false) return null;
  const place = placeOf(packPath, places, { namespace });
  if (place === null || 'notOffered' in place) return inListing === true ? 'replaces' : null;
  if (place.kind === undefined) return 'replaces';
  if (place.role === 'language' || place.role === 'sound-event') return 'by-key';
  if (place.role === 'source') return 'replaces';
  const how = howOfKind(place.kind);
  if (place.kind.merge === 'tag') {
    const id = `${namespace}:${idPathOf(place.kind, split.rest)}` as ResourceLocation;
    // The tag change of this place's own kind (ADR 0156: a block tag and an item tag may share
    // a name).
    const data = findElement(project, id, place.kind.kindId)?.data;
    const replace =
      typeof data === 'object' && data !== null && !Array.isArray(data) && data.replace === true;
    return replace ? 'replaces' : how;
  }
  return how;
}

/**
 * The pack path an element's file has (`data/minecraft/recipe/stone_bricks.json`), from where its
 * kind's files go; `null` for a kind with no one file of its own (an MSM kind, the Rules).
 */
export function elementPackPath(
  element: Pick<Element, 'id' | 'kind'>,
  places: MinecraftPlaces,
): string | null {
  const place = places.kinds.find((entry) => entry.kindId === element.kind);
  if (place === undefined) return null;
  const colon = element.id.indexOf(':');
  const namespace = element.id.slice(0, colon);
  const path = element.id.slice(colon + 1);
  if (place.file !== undefined) return `${place.root}/${namespace}/${place.file}`;
  return `${place.root}/${namespace}/${place.folder}/${path}${place.extension}`;
}

/** The pack path of a project asset (`assets/<namespace>/<path>`). */
export function assetPackPath(namespace: string, path: string): string {
  return `assets/${namespace}/${path}`;
}

/** One of a project's changes to Minecraft. */
export interface MinecraftChangeRecord {
  readonly packPath: string;
  readonly how: MinecraftHow;
  /** The element holding the change, for an element. */
  readonly element?: ResourceLocation;
  /**
   * That element's kind, when another thing in the `minecraft` namespace shares its name (ADR
   * 0156 D7): Put back and the banner then name it.
   */
  readonly kind?: string;
  /** The asset path in the `minecraft` namespace, for a picture or other file. */
  readonly asset?: string;
  /**
   * The namespace of the change when it is not `minecraft` (a mod an add-on changes, ADR 0151
   * D11): the asset is at this namespace's path.
   */
  readonly namespace?: string;
}

/**
 * Every change to Minecraft in the project: its elements and assets in the `minecraft` namespace
 * that {@link minecraftChangeOf} classifies (a picture's sidecar is counted with its picture).
 */
export function minecraftChangesOf(
  project: Project,
  listing: MinecraftListing | null,
  places: MinecraftPlaces,
): MinecraftChangeRecord[] {
  return baseChangesOf(
    project,
    [MINECRAFT_NAMESPACE],
    listing === null ? null : listedPackPaths(listing),
    places,
  );
}

/**
 * {@link minecraftChangesOf} for any base (ADR 0151 D11, B1252): every change the project makes
 * to the base's files in `namespaces`, against `listed`, the base's own pack paths. A record of
 * another namespace than `minecraft` names it.
 */
export function baseChangesOf(
  project: Project,
  namespaces: readonly string[],
  listed: ReadonlySet<string> | null,
  places: MinecraftPlaces,
): MinecraftChangeRecord[] {
  const out: MinecraftChangeRecord[] = [];
  for (const name of namespaces) {
    const namespace = project.namespaces.find((entry) => entry.name === name);
    if (namespace === undefined) continue;
    const other = name === MINECRAFT_NAMESPACE ? {} : { namespace: name };
    const counts = new Map<string, number>();
    for (const element of namespace.elements) {
      counts.set(element.id, (counts.get(element.id) ?? 0) + 1);
    }
    for (const element of namespace.elements) {
      const packPath = elementPackPath(element, places);
      if (packPath === null) continue;
      const how = baseChangeOf(project, packPath, name, listed, places);
      if (how === null) continue;
      const shared = (counts.get(element.id) ?? 0) > 1;
      out.push({
        packPath,
        how,
        element: element.id,
        ...(shared ? { kind: element.kind } : {}),
        ...other,
      });
    }
    const assets = new Set(namespace.assets.map((asset) => asset.path));
    for (const asset of namespace.assets) {
      if (
        asset.path.endsWith('.png.mcmeta') &&
        assets.has(asset.path.slice(0, -'.mcmeta'.length))
      ) {
        continue;
      }
      const packPath = assetPackPath(name, asset.path);
      const how = baseChangeOf(project, packPath, name, listed, places);
      if (how !== null) out.push({ packPath, how, asset: asset.path, ...other });
    }
  }
  return out.sort((a, b) => a.packPath.localeCompare(b.packPath));
}
