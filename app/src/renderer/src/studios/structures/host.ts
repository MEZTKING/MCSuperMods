/**
 * What the structure Studios ask of the host beyond `StudioProps`: replacing a template from
 * a file, the two structure export commands and going to another element. `App` provides it
 * around the Form tab; without a provider the buttons that need it are disabled.
 *
 * @packageDocumentation
 */

import type { ResourceLocation } from '@msm/core';
import { createContext, type ReactNode, useContext } from 'react';

/** **Export this building…**'s Bedrock structure: not a plugin exporter, main writes it (B1131). */
export const BUILDING_MCSTRUCTURE_EXPORT = 'building-mcstructure';

/** The host actions of the structure Studios. */
export interface StructureStudioHost {
  /** Picks a `.nbt` or `.schem` file and replaces the element's data with it (one undo step). */
  replaceFromFile(elementId: ResourceLocation): void;
  /** Runs File > Export's structure entries for every structure template: `.nbt` or Sponge `.schem`. */
  exportStructures(format: 'nbt' | 'schem'): void;
  /**
   * Selects another element (go to definition); `kind` when another thing shares its id (ADR
   * 0156 D7).
   */
  openElement(id: ResourceLocation, kind?: string): void;
  /**
   * The Building Studio's **Export this building…** (ADR 0145 D12; B1128, B1131): runs one of the
   * plugin's building exporters (`building-sponge-schematic`, `building-litematic`,
   * `building-pieces-nbt`) into a folder the user chooses, or, for
   * {@link BUILDING_MCSTRUCTURE_EXPORT}, writes `buildingId` as one Bedrock structure through
   * main. Absent: the Studio says where the exports are instead.
   */
  exportBuilding?(exporterId: string, buildingId: string): void;
  /**
   * The Building Studio's **Put it in my world…** (ADR 0145 D11; B1129): the dialog for the
   * building, rendered by `App` with the session and the window's services. Absent: the button
   * is off.
   */
  putInWorld?(buildingId: string, onClose: () => void): ReactNode;
}

/** Provided by `App`; `null` outside it (tests, previews). */
export const StructureStudioHostContext = createContext<StructureStudioHost | null>(null);

/** The structure Studio host, or `null` when none is provided. */
export function useStructureStudioHost(): StructureStudioHost | null {
  return useContext(StructureStudioHostContext);
}
