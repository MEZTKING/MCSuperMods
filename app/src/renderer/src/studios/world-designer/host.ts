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

/** One element that takes the design's place. */
export interface HandOffElement {
  readonly id: ResourceLocation;
  readonly kind: string;
  readonly data: Json;
  readonly notes?: string;
}

/** The host actions of the World designer. */
export interface WorldDesignerHost {
  /**
   * Replaces the design with `elements` as one undo step.
   *
   * @throws Error If the session refuses (nothing changes then).
   */
  makeOwnFiles(designId: ResourceLocation, elements: readonly HandOffElement[]): void;
}

/** Provided by `App`; `null` outside it. */
export const WorldDesignerHostContext = createContext<WorldDesignerHost | null>(null);

/** The World designer host, or `null` when none is provided. */
export function useWorldDesignerHost(): WorldDesignerHost | null {
  return useContext(WorldDesignerHostContext);
}
