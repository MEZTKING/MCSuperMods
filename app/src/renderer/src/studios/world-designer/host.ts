/**
 * What the World designer's Hand off asks of the host beyond `StudioProps` (ADR 0139 D9; B925):
 * replacing the design with ordinary elements as one undo step (the session's
 * `expandWorldDesign`). `App` provides it around the Form tab; without a provider (tests,
 * previews) **Make them my own files** says it cannot be done here. Kept tiny: `App` imports it
 * in the first paint.
 *
 * @packageDocumentation
 */

import type { Json, ResourceLocation } from '@msm/core';
import { createContext, useContext } from 'react';
import type { WorldgenSession } from '../../terrain/files';

/** One element that takes the design's place. */
export interface HandOffElement {
  readonly id: ResourceLocation;
  readonly kind: string;
  readonly data: Json;
  readonly notes?: string;
}

/**
 * **Open in the World designer** (B925 part 2): one design in place of a world an old Make a
 * world flow wrote (`flow-world.ts` plans and checks it).
 */
export interface FlowWorldChange {
  /** The design; its id is the World Type's. */
  readonly design: HandOffElement;
  /** The elements it replaces (and shared ones left empty). */
  readonly removes: readonly { readonly id: ResourceLocation; readonly kind: string }[];
  /** Shared elements that keep other entries (the World Type list, the language file). */
  readonly updates: readonly {
    readonly id: ResourceLocation;
    readonly kind: string;
    readonly data: Json;
  }[];
  /**
   * True for **Open in the World designer (nearest)** (B1038, ADR 0139 D22): a World Type the
   * flows did not write, opened at the nearest preset with the user's consent; the design does
   * not write the same files.
   */
  readonly nearest?: boolean;
}

/** The host actions of the World designer. */
export interface WorldDesignerHost {
  /**
   * Replaces the design with `elements` as one undo step.
   *
   * @throws Error If the session refuses (nothing changes then).
   */
  makeOwnFiles(designId: ResourceLocation, elements: readonly HandOffElement[]): void;
  /**
   * Replaces an old flow world's elements with one design as one undo step (B925 part 2); absent,
   * **Open in the World designer** says it cannot be done here.
   *
   * @throws Error If the session refuses (nothing changes then).
   */
  openFlowWorld?(change: FlowWorldChange): void;
  /**
   * The project session (B1048): the designer's map reads the project's own biome, carver and
   * carver tag files the design reaches from it (`terrain/WorldMap.tsx` `terrainSessionFor`, the
   * preview panel's files), so they are drawn as the game would use them.
   */
  readonly worldgenSession?: WorldgenSession;
}

/** Provided by `App`; `null` outside it. */
export const WorldDesignerHostContext = createContext<WorldDesignerHost | null>(null);

/** The World designer host, or `null` when none is provided. */
export function useWorldDesignerHost(): WorldDesignerHost | null {
  return useContext(WorldDesignerHostContext);
}
