/**
 * **From a 3D model**'s settings (ADR 0145 D5; B1125): the voxel settings main's `voxelise`
 * takes, their plain words and their checks. Pure.
 *
 * @packageDocumentation
 */

import type { ModelBlockChoice, ModelUp, VoxelSettings } from '@msm/buildings/models';

/** The settings as the step holds them. */
export interface ModelSettings {
  size: number;
  up: ModelUp;
  fill: 'hollow' | 'solid';
  blocks: ModelBlockChoice | 'mine';
  /** The user's own blocks, one a line (with `blocks: 'mine'`). */
  mine: string;
}

/** ADR 0145's vetoable default 7: hollow, 32 on the longest side, Building blocks. */
export const FIRST_MODEL_SETTINGS: ModelSettings = {
  size: 32,
  up: 'y',
  fill: 'hollow',
  blocks: 'building_blocks',
  mine: '',
};

export const SIZE_RANGE = { min: 8, max: 256 } as const;

export const UP_WORDS: readonly [ModelUp, string][] = [
  ['y', 'Up is up (most models)'],
  ['z', 'Lying on its back (Z is up)'],
  ['-z', 'Lying on its front'],
  ['x', 'On its side (X is up)'],
  ['-x', 'On its other side'],
  ['-y', 'Upside down'],
];

export const BLOCK_WORDS: readonly [ModelSettings['blocks'], string][] = [
  ['building_blocks', 'Building blocks'],
  ['wool_and_concrete', 'Wool and concrete'],
  ['terracotta', 'Terracotta'],
  ['mine', 'Blocks I list'],
];

/** The user's list: block ids, one a line or split by commas, `minecraft:` added when left out. */
export function ownBlocks(text: string): string[] {
  return [
    ...new Set(
      text
        .split(/[\s,]+/)
        .map((word) => word.trim().toLowerCase())
        .filter((word) => /^[a-z0-9_.-]+(?::[a-z0-9_./-]+)?$/.test(word))
        .map((word) => (word.includes(':') ? word : `minecraft:${word}`)),
    ),
  ];
}

/** The settings as main takes them; a size out of range is brought into it. */
export function voxelSettings(settings: ModelSettings): VoxelSettings {
  const size = Math.round(
    Math.min(
      SIZE_RANGE.max,
      Math.max(SIZE_RANGE.min, Number.isFinite(settings.size) ? settings.size : 32),
    ),
  );
  const mine = ownBlocks(settings.mine);
  return {
    size,
    up: settings.up,
    fill: settings.fill,
    blocks: settings.blocks === 'mine' ? mine : settings.blocks,
  };
}

/** Why the settings cannot be used yet, or `null`. */
export function settingsProblem(settings: ModelSettings): string | null {
  if (settings.blocks === 'mine' && ownBlocks(settings.mine).length === 0) {
    return 'List at least one block, such as stone or oak_planks.';
  }
  return null;
}
