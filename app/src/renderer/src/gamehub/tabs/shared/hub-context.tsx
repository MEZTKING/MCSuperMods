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
import type { ExampleProject, ProjectStarter, TargetFacts } from '@msm/plugin-api';
import { createContext, type ReactNode, useContext } from 'react';
import type { PaperPluginPreview } from '../../../session/project-session';

/**
 * The app's handlers for the Map and Test and share tabs (B734's buttons, wired by B735). Each
 * is optional: a button whose handler is absent is not shown (Play with friends until Plan B's
 * B769; Export as a Paper plugin where the host has the Paper runtime, B788).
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
  /**
   * B908: the Map tab's **Add a contraption** opens the Redstone showroom (wired by B911); the
   * button is hidden without it.
   */
  readonly onOpenShowroom?: () => void;
  /**
   * The catalogue's **Make this** (B731; ADR 0132 D7): makes a game type from its library starter
   * (asks for a name only; with a game already in the mod, offers to start a new mod).
   */
  readonly onMakeGameType?: (starterId: string) => void;
  /**
   * The catalogue's **Try it** (B731): plays a game type's library example without adding it to
   * the mod; shown on the cards whose type has an example.
   */
  readonly onTryGameType?: (starterId: string, exampleId: string) => void;
  /**
   * B889: plays a main lobby's visit in Try it with practice players (they choose a game, play
   * its round and come back); the hub provides it beside **Watch a round**.
   */
  readonly onWatchMainLobby?: (lobbyId: string) => void;
}

/**
 * What the catalogue of game types is made from (B731): the session library's starters and
 * examples, the target, and the pill of each starter worked out by the host from its default
 * bundle (ADR 0132 D5), when it has worked it out.
 */
export interface HubLibrary {
  readonly starters: readonly ProjectStarter[];
  readonly examples: readonly ExampleProject[];
  /** The open mod's target, for each starter's `supports`; `null` keeps every starter. */
  readonly target: TargetFacts | null;
  /** Whether each starter needs MSM's mod, by starter id (the host's computed marks). */
  readonly needsMod?: ReadonlyMap<string, boolean>;
}

/** What the tabs read; see the module comment. */
export interface HubContextValue {
  /** The open mod, or `null` (the hub then shows its empty states). */
  readonly project: Project | null;
  /**
   * The game the tabs show (`msm:game`): the mod's only game, or (B889) the one chosen in the
   * row of games of a mod with several; `null` when the mod has none.
   */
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
  /** The session's library, for the catalogue of game types (B731); absent outside the app. */
  readonly library?: HubLibrary | null;
  /**
   * The part of the game's Studio a tab shows (B732): `lobby` on the Lobby tab, which shows the
   * game's lobby section alone; absent for the whole Studio.
   */
  readonly part?: 'lobby';
  /**
   * The Paper check of the mod (B788, ADR 0134 D4): the exporter's own check, read by the Test
   * and share tab for Export as a Paper plugin's state line. Absent without that export.
   */
  readonly paperCheck?: () => Promise<PaperPluginPreview>;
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
