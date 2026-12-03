/**
 * What every tab of the Game and map Studio reads (B730): the mod, its game, the thing shown on
 * the right with its Studio, and the app's handlers. `GameHub` provides it from its props; a tab
 * calls {@link useHub}, so the later tabs (the Game and Lobby tabs of B732, the Map and Test and
 * share tabs of B734, the catalogue of B731) need no props of their own from the shell.
 *
 * The Studio on the right is the app's own: `studio` is the editor area's form for the selected
 * thing, which picks the thing's Studio through the Studio registry. The hub never imports a
 * Studio file.
 *
 * @packageDocumentation
 */

import type { Element, Project } from '@msm/core';
import { createContext, type ReactNode, useContext } from 'react';

/**
 * The app's handlers for the Map and Test and share tabs (B734's buttons, wired by B735). Each
 * is optional: a button whose handler is absent is not shown (Play with friends until Plan B's
 * B769, Export as a Paper plugin until Plan C's B788).
 */
export interface HubActions {
  /** Plays the mod in Try it. */
  readonly onTryIt?: () => void;
  /** Plays a round of the game in Try it with practice players (B728's Watch a round). */
  readonly onWatchRound?: () => void;
  /** Opens the game in Minecraft (Play my game, ADR 0116). */
  readonly onPlayMyGame?: () => void;
  /** Opens a server for friends (Plan B, B769). */
  readonly onPlayWithFriends?: () => void;
  /** Exports the mod as a data pack (when the game plays without mods). */
  readonly onExportDataPack?: () => void;
  /** Export as a Map… (ADR 0116). */
  readonly onExportMap?: () => void;
  /** Adds the mod to a modpack (ADR 0046). */
  readonly onAddToModpack?: () => void;
  /** Exports the game as a Paper plugin (Plan C, B788). */
  readonly onExportPaperPlugin?: () => void;
  /** Bring builds from my test worlds (ADR 0116). */
  readonly onBringBuilds?: () => void;
  /** Chests and containers of a building (ADR 0116). */
  readonly onChests?: () => void;
}

/** What the tabs read; see the module comment. */
export interface HubContextValue {
  /** The open mod, or `null` (the hub then shows its empty states). */
  readonly project: Project | null;
  /** The mod's game (`msm:game`, one per mod), or `null`. */
  readonly game: Element | null;
  /** The thing whose Studio {@link studio} shows, or `null`. */
  readonly selectedId: string | null;
  /** The field focused inside it, or `null`. */
  readonly selectedPointer: string | null;
  /** The selected thing's Studio, as the editor area shows it. */
  readonly studio: ReactNode;
  /** Shows a thing's Studio on the right, at a field when given (selects it in the app). */
  readonly onOpen: (elementId: string, pointer: string | null) => void;
  /** Opens the new-thing dialog on a kind (its templates first). */
  readonly onMakeNew: (kind: string) => void;
  /** The Map and Test and share tabs' handlers. */
  readonly actions: HubActions;
}

const NO_HUB: HubContextValue = Object.freeze({
  project: null,
  game: null,
  selectedId: null,
  selectedPointer: null,
  studio: null,
  onOpen: () => {},
  onMakeNew: () => {},
  actions: {},
});

/** The hub's context; {@link GameHub} provides it. */
export const HubContext = createContext<HubContextValue>(NO_HUB);

/** What the tabs read; outside a hub, an empty mod with no handlers. */
export function useHub(): HubContextValue {
  return useContext(HubContext);
}

/** Provides {@link HubContext} (for the hub and for tests of a single tab). */
export function HubProvider(props: { value: HubContextValue; children: ReactNode }) {
  return <HubContext.Provider value={props.value}>{props.children}</HubContext.Provider>;
}
