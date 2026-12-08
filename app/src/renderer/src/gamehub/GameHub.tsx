/**
 * The Game and map Studio (ADR 0132; plan `docs/PLAN-game-studio.md` section 12): one place for
 * a whole game, in nine tabs in the mock-up's order (B730's shell). The list tabs show the mod's
 * own things on the left and the chosen thing's Studio on the right; the Studio is the app's
 * own form for the selected thing (the `studio` prop), which picks it through the Studio
 * registry, so the hub never imports a Studio file. The Game tab is the game's Studio (B732),
 * or the catalogue of game types (B731) while the mod has no game; the Map and Test and share
 * tabs are B734's, with the app's handlers in `actions`.
 *
 * The app renders it as a lazy view, as Try it is (B735): `lazy(() => import('./gamehub/GameHub'))`
 * behind `useHubStore`'s `open`. The chosen tab is kept per mod (`hub-store.ts`).
 *
 * B889 (ADR 0132 D10): a mod may hold several games. With two or more, a row of the mod's games
 * by name sits above the tabs (`game-hub-games`, a button a game `game-hub-game-<n>`); the chosen
 * one is kept per mod and every tab that shows a game follows it (the Game tab, Teams and players,
 * Timers and scores, Areas, the Lobby tab's own-lobby part, Map, Test and share and **Watch a
 * round**). The catalogue's **Make this** in a mod with a game asks **Add it to this mod** or
 * **Start a new mod** (E5): adding makes the type's elements beside the others (`add-game.ts`),
 * a main lobby when there is none, and opens the Game tab on the new game, in one undo step
 * through the host's `applyChanges`. A mod with a world setup or a magic block and no game gets
 * **Turn this into a game** on the Game tab (E6).
 *
 * @packageDocumentation
 */

import type { Element, Project, ResourceLocation } from '@msm/core';
import type { ContentBundle } from '@msm/plugin-api';
import { LayoutGrid, X } from 'lucide-react';
import { Tabs } from 'radix-ui';
import {
  type ComponentType,
  lazy,
  type ReactNode,
  Suspense,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { buttonClass, tabTriggerClass } from '../components/ui/Button';
import { displayNameOf } from '../session/plain-problems';
import type { PaperPluginPreview } from '../session/project-session';
import { useUiStore } from '../store/ui-store';
import { useBlocksItemsStudioHost } from '../studios/blocks-items/host';
import { useTryItStore } from '../tryit/tryit-store';
import { AddGameError, addGamePlan, starterValues } from './add-game';
import { Catalogue } from './Catalogue';
import { chosenGameOf, gamesOf, HUB_TABS, type HubTabId } from './hub-model';
import { hubProjectKey, useHubStore } from './hub-store';
import { AreasTab } from './tabs/AreasTab';
import { CommandBlocksTab } from './tabs/CommandBlocksTab';
import { GameTab, TurnIntoGame } from './tabs/GameTab';
import { LobbyTab } from './tabs/LobbyTab';
import { MapTab } from './tabs/MapTab';
import { StoryTab } from './tabs/StoryTab';
import {
  type HubActions,
  type HubContextValue,
  type HubLibrary,
  HubProvider,
} from './tabs/shared/hub-context';
import { TabIntro } from './tabs/shared/TabIntro';
import { TeamsTab } from './tabs/TeamsTab';
import { TestShareTab } from './tabs/TestShareTab';
import { TimersTab } from './tabs/TimersTab';

/** Each tab's component. */
const TAB_VIEWS: Readonly<Record<HubTabId, ComponentType>> = {
  game: GameTab,
  teams: TeamsTab,
  timers: TimersTab,
  areas: AreasTab,
  'command-blocks': CommandBlocksTab,
  map: MapTab,
  story: StoryTab,
  lobby: LobbyTab,
  'test-share': TestShareTab,
};

/**
 * The tabs that show the game itself, and select it in the app when opened (the Lobby tab only
 * while the mod has one game: with several, it shows the main lobby first and selects for itself).
 */
const GAME_TABS: readonly HubTabId[] = ['game', 'lobby'];

/** The name dialog of the catalogue's **Make this** in a mod that has a game (a chunk of its own). */
const GameNameDialog = lazy(() => import('./GameNameDialog'));

/** The namespace of an id. */
const namespaceOf = (id: string): string => id.slice(0, id.indexOf(':'));

/** Props of {@link GameHub}; B735 passes them from `App.tsx`. */
export interface GameHubProps {
  /** The open mod, or `null`. */
  readonly project: Project | null;
  /** The mod's root folder, or `null` while it is not saved: the key of its kept tab. */
  readonly root: string | null;
  /**
   * The selected thing's Studio, as the editor area shows it (`ElementForm`, which picks the
   * Studio through the Studio registry); the hub shows it beside a tab's list.
   */
  readonly studio: ReactNode;
  /** Opens the new-thing dialog on a kind. */
  readonly onMakeNew: (kind: string) => void;
  /**
   * Shows a thing's Studio at a field; defaults to selecting it in the app's store (the hub
   * stays open, as the element list does).
   */
  readonly onOpen?: (elementId: string, pointer: string | null) => void;
  /** Closes the hub; defaults to hiding it in its store. */
  readonly onClose?: () => void;
  /** The Map and Test and share tabs' handlers (B734). */
  readonly actions?: HubActions;
  /** The session's library, for the catalogue of game types (B731). */
  readonly library?: HubLibrary | null;
  /**
   * The Paper check of the mod (B788): Export as a Paper plugin's row says "Works on Paper
   * servers" or the first reason it does not. Absent without that export.
   */
  readonly paperCheck?: () => Promise<PaperPluginPreview>;
}

function openInApp(elementId: string, pointer: string | null): void {
  useUiStore.getState().navigateTo(elementId as ResourceLocation, pointer);
}

/** The hub: its heading, the tab row and the chosen tab (or the catalogue). */
export default function GameHub(props: GameHubProps) {
  const { project } = props;
  const tab = useHubStore((state) => state.tab);
  const catalogue = useHubStore((state) => state.catalogue);
  const projectKey = useHubStore((state) => state.projectKey);
  const selectedId = useUiStore((state) => state.selectedId);
  const selectedPointer = useUiStore((state) => state.selectedPointer);
  const chosenId = useHubStore((state) => state.game);
  const games = useMemo(() => gamesOf(project), [project]);
  const game = useMemo(() => chosenGameOf(project, chosenId), [project, chosenId]);
  const key = hubProjectKey(props.root, project?.name ?? null);
  const onOpen = props.onOpen ?? openInApp;
  const host = useBlocksItemsStudioHost();
  const [adding, setAdding] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  // Opened for another mod (or first opened without `show`): its kept tab.
  useEffect(() => {
    if (projectKey !== key) useHubStore.getState().show(key);
  }, [key, projectKey]);

  // The Game and Lobby tabs show the game: select it, and again when the selection is cleared
  // (opening a new mod for a game clears it after the game is first selected).
  const nothingSelected = selectedId === null;
  const several = games.length >= 2;
  useEffect(() => {
    if (game === null || catalogue || selectedId === game.id) return;
    if (tab === 'game' || (tab === 'lobby' && !several && GAME_TABS.includes(tab))) {
      onOpen(game.id, null);
    }
  }, [tab, game?.id, catalogue, nothingSelected, several]);

  const library = props.library ?? null;
  const given = props.actions ?? {};
  /** **Add it to this mod** (E5): the type beside the mod's games, as one undo step. */
  const addGameType = async (
    starterId: string,
    name: string,
    answers: Readonly<Record<string, boolean>> = {},
  ): Promise<void> => {
    const starter = library?.starters.find((entry) => entry.id === starterId);
    const first = games[0];
    if (
      project === null ||
      starter === undefined ||
      first === undefined ||
      library?.target === null ||
      library?.target === undefined ||
      host?.applyChanges === undefined
    ) {
      return;
    }
    const namespace = namespaceOf(first.id);
    const values = starterValues(starter, name, answers);
    try {
      const bundle = (await starter.build({
        namespace,
        projectName: project.name,
        target: library.target,
        values,
      })) as ContentBundle;
      const plan = addGamePlan(project, bundle, namespace);
      await host.applyChanges(plan.items, `Make ${starter.title}`, []);
      setMessage(
        plan.madeMainLobby
          ? `Made ${name} beside your other game, and a main lobby where players choose one. Undo takes it all back.`
          : `Made ${name} and added it to your main lobby. Undo takes it back.`,
      );
      useHubStore.getState().chooseGame(plan.gameId);
      useHubStore.getState().setTab('game');
      onOpen(plan.gameId, null);
    } catch (error) {
      setMessage(
        error instanceof AddGameError || error instanceof Error
          ? `${starter.title} was not made: ${error.message}`
          : `${starter.title} was not made.`,
      );
    }
  };
  const canAdd =
    game !== null &&
    host?.applyChanges !== undefined &&
    library?.target !== null &&
    library?.target !== undefined;
  const actions = {
    ...given,
    // E5: with a game in the mod, Make this asks where the new game goes.
    ...(given.onMakeGameType !== undefined && canAdd
      ? { onMakeGameType: (starterId: string) => setAdding(starterId) }
      : {}),
    // Watch a round plays the chosen game's round, and a main lobby's whole visit.
    ...(given.onWatchRound !== undefined && game !== null
      ? {
          // The mod's first game is the host's own (App's handler plays it); another chosen game
          // is played here, the same way.
          onWatchRound: () => {
            if (gamesOf(project)[0]?.id === game.id) given.onWatchRound?.();
            else useTryItStore.getState().play({ kind: 'round', gameId: game.id });
          },
          onWatchMainLobby: (lobbyId: string) =>
            useTryItStore.getState().play({ kind: 'main-lobby', lobbyId }),
        }
      : {}),
  };

  const value: HubContextValue = {
    project,
    game,
    selectedId,
    selectedPointer,
    studio: props.studio,
    onOpen,
    onMakeNew: props.onMakeNew,
    actions,
    library,
    ...(props.paperCheck === undefined ? {} : { paperCheck: props.paperCheck }),
  };
  const addingStarter =
    adding === null ? undefined : library?.starters.find((entry) => entry.id === adding);
  const close = props.onClose ?? (() => useHubStore.getState().hide());
  const showCatalogue = catalogue || (game === null && tab === 'game');

  return (
    <HubProvider value={value}>
      <section
        aria-labelledby="game-hub-title"
        className="flex size-full min-h-0 flex-col gap-3 overflow-auto p-4"
        data-testid="game-hub"
      >
        <header className="flex flex-wrap items-center gap-2">
          <div className="flex min-w-0 flex-1 flex-col">
            <h2 id="game-hub-title" className="font-semibold text-2xl">
              Game and map Studio
            </h2>
            <p className="text-muted text-sm" data-testid="game-hub-game-name">
              {game === null
                ? 'Your mod has no game yet.'
                : several
                  ? `${games.length} games in this mod. Showing: ${displayNameOf(game)}`
                  : `Your game: ${displayNameOf(game)}`}
            </p>
          </div>
          {game !== null && (
            <button
              type="button"
              className={buttonClass}
              aria-pressed={catalogue}
              data-testid="game-hub-catalogue-toggle"
              onClick={() => useHubStore.getState().setCatalogue(!catalogue)}
            >
              <LayoutGrid size={14} aria-hidden />
              {catalogue ? 'Back to my game' : 'All game types'}
            </button>
          )}
          <button
            type="button"
            className={buttonClass}
            data-testid="game-hub-close"
            onClick={close}
          >
            <X size={14} aria-hidden />
            Close
          </button>
        </header>
        {message !== null && (
          <p className="text-sm" role="status" data-testid="game-hub-message">
            {message}
          </p>
        )}
        {several && !catalogue && game !== null && <GamesRow games={games} shown={game} />}
        {catalogue && game !== null ? (
          <Catalogue />
        ) : (
          <Tabs.Root
            value={tab}
            onValueChange={(next) => useHubStore.getState().setTab(next as HubTabId)}
            className="flex min-h-0 flex-1 flex-col gap-3"
          >
            <Tabs.List
              aria-label="Game and map Studio"
              className="flex flex-wrap border-border border-b focus-visible:ring-2 focus-visible:ring-accent"
              data-testid="game-hub-tabs"
            >
              {HUB_TABS.map((entry) => (
                <Tabs.Trigger
                  key={entry.id}
                  value={entry.id}
                  className={tabTriggerClass}
                  data-testid={`game-hub-tab-${entry.id}`}
                >
                  {entry.label}
                </Tabs.Trigger>
              ))}
            </Tabs.List>
            {HUB_TABS.map((entry) => (
              <Tabs.Content
                key={entry.id}
                value={entry.id}
                className="flex min-h-0 flex-1 flex-col"
                data-testid={`game-hub-panel-${entry.id}`}
              >
                {entry.id === tab && (
                  <TabBody tab={entry.id} hasGame={game !== null} catalogue={showCatalogue} />
                )}
              </Tabs.Content>
            ))}
          </Tabs.Root>
        )}
      </section>
      {addingStarter !== undefined && (
        <Suspense fallback={null}>
          <GameNameDialog
            typeTitle={addingStarter.title}
            parameter={addingStarter.parameters?.find((parameter) => parameter.id === 'game_name')}
            takenNames={games.map((one) => displayNameOf(one))}
            starter={addingStarter}
            onCancel={() => setAdding(null)}
            onStartNewMod={() => {
              setAdding(null);
              given.onMakeGameType?.(addingStarter.id);
            }}
            onSubmit={(name, answers) => {
              setAdding(null);
              void addGameType(addingStarter.id, name, answers);
            }}
          />
        </Suspense>
      )}
    </HubProvider>
  );
}

/**
 * The row of the mod's games (B889), shown with two or more: one button a game, the shown one
 * pressed; choosing one shows it in every tab and is kept for the mod.
 */
function GamesRow(props: { games: readonly Element[]; shown: Element }) {
  return (
    <nav
      aria-label="Games in this mod"
      className="flex flex-wrap items-center gap-1.5"
      data-testid="game-hub-games"
    >
      <span className="text-muted text-sm">Games:</span>
      {props.games.map((one, n) => (
        <button
          key={one.id}
          type="button"
          className={buttonClass}
          aria-pressed={one.id === props.shown.id}
          data-testid={`game-hub-game-${n + 1}`}
          data-game-id={one.id}
          onClick={() => useHubStore.getState().chooseGame(one.id)}
        >
          {displayNameOf(one)}
        </button>
      ))}
    </nav>
  );
}

/** The chosen tab's body: the catalogue on the Game tab of a mod with no game. */
function TabBody(props: { tab: HubTabId; hasGame: boolean; catalogue: boolean }) {
  if (props.tab === 'game' && props.catalogue) {
    return (
      <div className="flex flex-col gap-4">
        <TurnIntoGame />
        <Catalogue />
      </div>
    );
  }
  if (props.tab === 'lobby' && !props.hasGame) {
    return (
      <div className="flex flex-col gap-3">
        <TabIntro tab="lobby" />
        <p className="text-muted text-sm" data-testid="game-hub-lobby-no-game">
          A lobby belongs to a game. Pick a game type on the Game tab first.
        </p>
      </div>
    );
  }
  const View = TAB_VIEWS[props.tab];
  return <View />;
}
