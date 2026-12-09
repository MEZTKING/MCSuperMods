/**
 * Copy a building's dialog, its pure part (ADR 0145 D1, D7; B1125): the building's id, the review
 * settings as main takes them, the words of **Blocks that change**, and the one undo step's items.
 * No DOM, no platform, so it runs in Node tests.
 *
 * @packageDocumentation
 */

import type { BuildingSource, Replaced } from '@msm/buildings';
import type { CopyBuildingReview, CopyBuildingVec3 } from '../../../shared/copy-building';
import type { ChangeItem } from '../changeset/changeset';
import type { MadeElements } from './client';

/** The side of a piece (ADR 0145 A2). */
export const PIECE_SIDE = 32;

/** A name as an id's path: lower case, `_` between words; `building` when nothing is left. */
export function buildingPath(name: string): string {
  const base = name.replace(/\.[a-z0-9]+$/i, '');
  const path = base
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  return path === '' ? 'building' : /^[0-9]/.test(path) ? `b_${path}` : path;
}

/** Whether `id` names a building no element of `ids` is or holds as a piece. */
export function idFree(id: string, ids: readonly string[]): boolean {
  return !ids.some((other) => other === id || other.startsWith(`${id}/`));
}

/** `<namespace>:<path>` (with `_2`, `_3` … when taken) for a copy named `name`. */
export function freeBuildingId(namespace: string, name: string, ids: readonly string[]): string {
  const path = buildingPath(name);
  for (let n = 1; ; n += 1) {
    const id = `${namespace}:${n === 1 ? path : `${path}_${n}`}`;
    if (idFree(id, ids)) return id;
  }
}

/** Whether `id` is a building id MSM can give: `<namespace>:<path>`, lower case. */
export function validBuildingId(id: string): boolean {
  return /^[a-z0-9_.-]+:[a-z0-9_.-]+(?:\/[a-z0-9_.-]+)*$/.test(id);
}

/** The review step's settings. */
export interface ReviewSettings {
  turns: 0 | 1 | 2 | 3;
  mirror: 'none' | 'left_right' | 'front_back';
  trim: boolean;
  /** **Use instead…**: the key of a line ({@link choiceKey}) to the block to use. */
  choices: Record<string, string>;
}

export const FIRST_REVIEW: ReviewSettings = { turns: 0, mirror: 'none', trim: false, choices: {} };

/** The settings as main's `review` (nothing left at its default). */
export function reviewOf(settings: ReviewSettings): CopyBuildingReview {
  return {
    ...(Object.keys(settings.choices).length > 0 ? { choices: settings.choices } : {}),
    ...(settings.turns === 0 ? {} : { turns: settings.turns }),
    ...(settings.mirror === 'none' ? {} : { mirror: settings.mirror }),
    ...(settings.trim ? { trim: true } : {}),
  };
}

/** The key main reads a line's choice by: the source block's name (a state's name for `bad_state`). */
export function choiceKey(line: Replaced): string {
  const bracket = line.from.indexOf('[');
  return bracket < 0 ? line.from : line.from.slice(0, bracket);
}

/** Why a block changes, in plain words. */
export const WHY_WORDS: Readonly<Record<Replaced['why'], string>> = {
  renamed: 'Has a new name in this Minecraft',
  legacy: 'An old number the game no longer knows',
  not_in_target: 'Not in this Minecraft',
  other_mod: 'From another mod',
  bad_state: 'A setting this block does not have',
  chosen: 'Your choice',
};

/** A block name or state without `minecraft:`, for the plain view. */
export function blockWords(state: string): string {
  return state.replace(/^minecraft:/, '').replaceAll('_', ' ');
}

/** Whether a box is larger than one piece on any side. */
export function overOnePiece(size: readonly number[]): boolean {
  return size.some((side) => side > PIECE_SIDE);
}

/** The spot within `size`, each axis kept inside the box. */
export function clampSpot(spot: CopyBuildingVec3, size: CopyBuildingVec3): CopyBuildingVec3 {
  return spot.map((v, axis) =>
    Math.max(0, Math.min((size[axis] as number) - 1, Math.round(v))),
  ) as CopyBuildingVec3;
}

/** A model file's name as a kept asset's path, `buildings/<name>.<ext>` (ADR 0145 D5). */
export function modelAssetPath(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  const ext =
    dot < 0
      ? 'bin'
      : fileName
          .slice(dot + 1)
          .toLowerCase()
          .replace(/[^a-z0-9]/g, '');
  return `buildings/${buildingPath(fileName)}.${ext === '' ? 'bin' : ext}`;
}

/** A model kept as an asset of the building's namespace. */
export interface KeptAsset {
  path: string;
  bytes: Uint8Array;
}

/**
 * The one undo step's items: the building, its pieces and the kept model (ADR 0145 D1).
 *
 * @throws Error When main gave no building element.
 */
export function changeItems(made: MadeElements, asset?: KeptAsset): ChangeItem[] {
  if (made.building === null) throw new Error('No building came back.');
  const items: ChangeItem[] = [made.building, ...made.pieces].map((element, n) => ({
    itemId: `copy-${n}`,
    op: 'create',
    elementId: element.id as `${string}:${string}`,
    kind: element.kind,
    after: element.data as NonNullable<ChangeItem['after']>,
    accepted: true,
    problems: [],
  }));
  if (asset !== undefined) {
    const namespace = made.building.id.slice(0, made.building.id.indexOf(':'));
    items.push({
      itemId: 'copy-model',
      op: 'asset',
      asset: { namespace, path: asset.path, bytes: asset.bytes },
      accepted: true,
      problems: [],
    });
  }
  return items;
}

/** What the source keeps when a model is kept as an asset (ADR 0145 D2). */
export function modelSource(assetPath: string, settings: object): BuildingSource {
  return { type: 'model', asset: assetPath, settings: { ...settings } };
}
