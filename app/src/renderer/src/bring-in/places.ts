/**
 * Where each file of a brought-in pack or mod goes (ADR 0151 D4): placed by the kinds' own
 * folders in any namespace, as ADR 0150 places Minecraft's files (B1222's `placeOf` with its
 * namespace option), or as an asset of the folders the exporters write (`EXPORTED_ASSET_FOLDERS`),
 * `pack.mcmeta` as the pack settings element and `pack.png` as the pack picture; anything else is
 * **kept as is** with a reason (`reasons.ts`), or, for a mod's code and the files beside it,
 * left with the mod (the census, C2). No folder name of Minecraft's is written here: the kinds
 * and the target's records say them. Pure.
 *
 * @packageDocumentation
 */

import { createElement, isResourceLocation, type ResourceLocation } from '@msm/core';
import { EXPORTED_ASSET_FOLDERS } from '@msm/exporters';
import type { ElementKind, TargetFacts } from '@msm/plugin-api';
import {
  idPathOf,
  type KindPlace,
  type MinecraftPlaces,
  minecraftPlaces,
  placeOf,
  splitPackPath,
} from '../minecraft-files/catalogue';
import { type BringInGroupId, groupOfAssetFolder, groupOfElement } from './groups';
import {
  isRootNotice,
  type KeptReason,
  keptReason,
  keptReasonOfFolder,
  type LeftOutReason,
  leftOutReason,
} from './reasons';

/** The file at a pack's root that the pack settings element lowers to. */
export const PACK_META_FILE = 'pack.mcmeta';

/** The pack's picture at its root. */
export const PACK_PICTURE_FILE = 'pack.png';

/** What {@link placePackFile} needs, worked out once a target ({@link bringInPlaces}). */
export interface BringInPlaces {
  /** Where each of Minecraft's kinds' files go (B1222's `minecraftPlaces`). */
  readonly minecraft: MinecraftPlaces;
  /** The asset folders below `assets/<namespace>/` the exporters write as they are. */
  readonly assetFolders: readonly string[];
  /** The kind whose element lowers to the pack's `pack.mcmeta`, when one does. */
  readonly packMetaKindId: string | null;
}

/** The kind among `kinds` whose element lowers to a file at the pack's root named `file`. */
async function rootFileKind(
  kinds: readonly ElementKind[],
  target: TargetFacts,
  file: string,
): Promise<string | null> {
  for (const kind of kinds) {
    try {
      const data =
        kind.defaultDataFor !== undefined
          ? structuredClone(await kind.defaultDataFor(target))
          : structuredClone(kind.defaultData ?? {});
      const element = createElement({
        id: 'msm_bring_in_probe:pack' as ResourceLocation,
        kind: kind.id,
        data,
        now: () => '1970-01-01T00:00:00.000Z',
      });
      const files = await kind.lower(element, target);
      if (files.length > 0 && files.every((output) => output.path === file)) return kind.id;
    } catch {
      // A kind that refuses the probe does not write the root file.
    }
  }
  return null;
}

/**
 * The places of `kinds` on `target` for a brought-in pack: Minecraft's kinds' folders (one probe
 * lowering a kind, B1222), the exported asset folders and the kind of `pack.mcmeta` (found the
 * same way, by lowering the kinds no folder places). Run once a target.
 */
export async function bringInPlaces(
  kinds: readonly ElementKind[],
  target: TargetFacts,
): Promise<BringInPlaces> {
  const minecraft = await minecraftPlaces(kinds, target);
  const placed = new Set(minecraft.kinds.map((place) => place.kindId));
  const rest = kinds.filter((kind) => kind.id.startsWith('minecraft:') && !placed.has(kind.id));
  return {
    minecraft,
    assetFolders: EXPORTED_ASSET_FOLDERS,
    packMetaKindId: await rootFileKind(rest, target, PACK_META_FILE),
  };
}

/** The pack layers a kept file is written in (`OutputLayer`'s names). */
export type KeptLayer = 'resourcepack' | 'datapack';

/** Where one file of a pack goes. */
export type Placement =
  /** An element of `kind` at `namespace:idPath`. */
  | {
      readonly place: 'element';
      readonly kind: KindPlace;
      /** A language file, or the sound events (`sounds.json`). */
      readonly role?: 'language' | 'sound-event';
      readonly namespace: string;
      readonly idPath: string;
      readonly group: BringInGroupId;
    }
  /** A project asset at `assets/<namespace>/<assetPath>`. */
  | {
      readonly place: 'asset';
      readonly namespace: string;
      readonly assetPath: string;
      /**
       * A picture, its sidecar, a `texts/` file, a source a kind's files name by path (a
       * shader's), or another file of an exported asset folder (a sound, a font's file).
       */
      readonly role: 'texture' | 'texture-meta' | 'texts' | 'source' | 'file';
      readonly group: BringInGroupId;
    }
  /** `pack.mcmeta`: the pack settings element. */
  | { readonly place: 'pack-meta' }
  /** `pack.png`: the pack picture. */
  | { readonly place: 'pack-picture' }
  /** Kept as is, written back at its own path of `layer`. */
  | { readonly place: 'kept'; readonly layer: KeptLayer; readonly reason: KeptReason }
  | { readonly place: 'left-out'; readonly reason: LeftOutReason };

/** What {@link placePackFile} knows of the thing brought in. */
export interface PlaceContext {
  /** A mod (its files outside `assets/` and `data/` stay with it). */
  readonly isMod: boolean;
  /** The layer a root file of the pack is kept in: the data pack's when it has data. */
  readonly rootLayer: KeptLayer;
}

/** The first folder of `rest` (`''` for a file with no folder). */
function firstFolder(rest: string): string {
  const slash = rest.indexOf('/');
  return slash < 0 ? '' : rest.slice(0, slash);
}

/** The kept placement of a pack path no kind or asset folder places, with its reason. */
function keptOf(path: string, context: PlaceContext): Placement {
  const split = splitPackPath(path);
  if (split === null) {
    const top = firstFolder(path);
    const layer: KeptLayer =
      top === 'assets' ? 'resourcepack' : top === 'data' ? 'datapack' : context.rootLayer;
    const reason =
      top === 'assets' || top === 'data' ? keptReason('bad-name') : keptReason('not-read');
    return { place: 'kept', layer, reason };
  }
  const name = split.rest.slice(split.rest.lastIndexOf('/') + 1);
  return {
    place: 'kept',
    layer: split.root === 'assets' ? 'resourcepack' : 'datapack',
    reason: keptReasonOfFolder(split.namespace, firstFolder(split.rest), name, context.isMod),
  };
}

/**
 * Where the file at `path` (relative to the pack's root, after its overlay folder and the 1.21
 * renames are taken off) goes.
 */
export function placePackFile(
  path: string,
  places: BringInPlaces,
  context: PlaceContext,
): Placement {
  if (!path.includes('/')) {
    if (path === PACK_META_FILE && places.packMetaKindId !== null) return { place: 'pack-meta' };
    if (path === PACK_PICTURE_FILE) return { place: 'pack-picture' };
    if (isRootNotice(path)) {
      return { place: 'kept', layer: context.rootLayer, reason: keptReason('root-file') };
    }
    if (context.isMod) return { place: 'left-out', reason: leftOutReason('with-the-mod') };
    return { place: 'kept', layer: context.rootLayer, reason: keptReason('not-read') };
  }
  const top = firstFolder(path);
  if (top !== 'assets' && top !== 'data') {
    if (context.isMod) return { place: 'left-out', reason: leftOutReason('with-the-mod') };
    return keptOf(path, context);
  }
  const split = splitPackPath(path);
  if (split === null) return keptOf(path, context);
  const { root, namespace, rest } = split;
  const folder = firstFolder(rest);
  const asAsset = root === 'assets' && places.assetFolders.includes(folder);
  const place = placeOf(path, places.minecraft, { namespace: 'any' });
  if (place !== null && !('notOffered' in place)) {
    if (place.kind !== undefined && place.role !== 'source') {
      const idPath = idPathOf(place.kind, rest);
      if (!isResourceLocation(`${namespace}:${idPath}`)) {
        const layer: KeptLayer = root === 'assets' ? 'resourcepack' : 'datapack';
        return { place: 'kept', layer, reason: keptReason('bad-name') };
      }
      return {
        place: 'element',
        kind: place.kind,
        ...(place.role === undefined ? {} : { role: place.role }),
        namespace,
        idPath,
        group: groupOfElement(place.kind.kindId, place.kind.merge),
      };
    }
    if (asAsset && place.kind === undefined) {
      return {
        place: 'asset',
        namespace,
        assetPath: rest,
        role: place.role,
        group: groupOfAssetFolder(folder),
      };
    }
    if (asAsset && place.kind !== undefined) {
      // A source a kind's files name by path (a shader's), grouped with its kind.
      const group = groupOfElement(place.kind.kindId, place.kind.merge);
      return { place: 'asset', namespace, assetPath: rest, role: 'source', group };
    }
  }
  if (asAsset) {
    return {
      place: 'asset',
      namespace,
      assetPath: rest,
      role: 'file',
      group: groupOfAssetFolder(folder),
    };
  }
  return keptOf(path, context);
}
