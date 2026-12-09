/**
 * Copy a building's four sources (ADR 0145 D1; B1125): the cards of the dialog's first step and
 * what a source step hands to the review step. From a file and From a 3D model are in the
 * dialog's chunk; From one of my worlds (B1126) and From photos (B1127) are lazy slots: a source
 * whose `load` is `null` shows "Coming in this version" and cannot be chosen.
 *
 * A source step gets {@link SourceStepProps} and calls `onCopy` once main holds a copy; the
 * review step takes it from there. To fill a slot, set its `load` to
 * `() => import('./world/FromWorld')` (a default export taking {@link SourceStepProps}).
 *
 * @packageDocumentation
 */

import type { BuildingSource } from '@msm/buildings';
import type { ComponentType, ReactNode } from 'react';
import type { CopyBuildingCopyInfo } from '../../../shared/copy-building';
import type { CopyClient } from './client';
import type { KeptAsset } from './dialog-model';
import * as fromFile from './file/FromFile';
import * as fromModel from './model/FromModel';

/** The words of the dialog the AI helper names (`COPY_A_BUILDING_LABELS`, B1124). */
export const COPY_A_BUILDING = 'Copy a building';
/** The photo route's button (B1127). */
export const READ_MY_PHOTOS = 'Read my photos';
/** The review step's last button: the building and its pieces as one undo step. */
export const ADD_TO_PROJECT = 'Add to project';

export type SourceId = 'file' | 'world' | 'model' | 'photos';

/** What a source step hands to the review step. */
export interface SourceResult {
  copy: CopyBuildingCopyInfo;
  /** What the building keeps as its source in place of the copy's own (a kept model). */
  source?: BuildingSource;
  /** A file to keep as an asset of the building's namespace (the model, D5). */
  asset?: KeptAsset;
  /**
   * Settings the review step shows above its own (a model's size and blocks): they make a new
   * copy, which the review step then draws.
   */
  panel?: (onCopy: (result: SourceResult) => void) => ReactNode;
}

/** What every source step is given. */
export interface SourceStepProps {
  client: CopyClient;
  onCopy(result: SourceResult): void;
  /** A file the dialog was opened with (Import Structure…, a large `.nbt`). */
  file?: { name: string; data: Uint8Array };
  /** A sentence to show first. */
  notice?: string;
}

/** One card of the first step. */
export interface SourceCard {
  id: SourceId;
  title: string;
  sentence: string;
  /** The step's lazy chunk; `null` while it is not in this version. */
  load: (() => Promise<{ default: ComponentType<SourceStepProps> }>) | null;
}

/** The cards, in the order of ADR 0145 D1. */
export const SOURCES: readonly SourceCard[] = [
  {
    id: 'file',
    title: 'From a file',
    sentence:
      'A schematic or structure file from another tool: .litematic, .schem, .schematic, .nbt or Bedrock’s .mcstructure.',
    load: async () => fromFile,
  },
  {
    id: 'world',
    title: 'From one of my worlds',
    sentence: 'A box of blocks out of a world you played, a server’s world too.',
    load: () => import('./world/FromWorld'),
  },
  {
    id: 'model',
    title: 'From a 3D model',
    sentence:
      'A .glb, .gltf, .obj, .stl or Blockbench model, made of blocks at the size you choose.',
    load: async () => fromModel,
  },
  {
    id: 'photos',
    title: 'From photos',
    sentence: `Photos of a real building. ${READ_MY_PHOTOS} asks the AI helper for a rough plan you fix by hand.`,
    load: () => import('./photos/FromPhotos'),
  },
];
