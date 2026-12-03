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
 * @packageDocumentation
 */

import type { Project, ResourceLocation } from '@msm/core';
import { LayoutGrid, X } from 'lucide-react';
import { Tabs } from 'radix-ui';
import { type ComponentType, type ReactNode, useEffect, useMemo } from 'react';
import { buttonClass, tabTriggerClass } from '../components/ui/Button';
import { displayNameOf } from '../session/plain-problems';
import { useUiStore } from '../store/ui-store';
import { Catalogue } from './Catalogue';
import { gameOf, HUB_TABS, type HubTabId } from './hub-model';
import { hubProjectKey, useHubStore } from './hub-store';
import { AreasTab } from './tabs/AreasTab';
import { CommandBlocksTab } from './tabs/CommandBlocksTab';
import { GameTab } from './tabs/GameTab';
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

/** The tabs that show the game itself, and select it in the app when opened. */
const GAME_TABS: readonly HubTabId[] = ['game', 'lobby'];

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
  const game = useMemo(() => gameOf(project), [project]);
  const key = hubProjectKey(props.root, project?.name ?? null);
  const onOpen = props.onOpen ?? openInApp;

  // Opened for another mod (or first opened without `show`): its kept tab.
  useEffect(() => {
    if (projectKey !== key) useHubStore.getState().show(key);
  }, [key, projectKey]);

  // The Game and Lobby tabs show the game: select it, and again when the selection is cleared
  // (opening a new mod for a game clears it after the game is first selected).
  const nothingSelected = selectedId === null;
  useEffect(() => {
    if (game !== null && GAME_TABS.includes(tab) && !catalogue && selectedId !== game.id) {
      onOpen(game.id, null);
    }
  }, [tab, game?.id, catalogue, nothingSelected]);

  const value: HubContextValue = {
    project,
    game,
    selectedId,
    selectedPointer,
    studio: props.studio,
    onOpen,
    onMakeNew: props.onMakeNew,
    actions: props.actions ?? {},
    library: props.library ?? null,
  };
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
            <h2 id="game-hub-title" className="font-semibold text-lg">
              Game and map Studio
            </h2>
            <p className="text-muted text-sm" data-testid="game-hub-game-name">
              {game === null ? 'Your mod has no game yet.' : `Your game: ${displayNameOf(game)}`}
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
              className="flex flex-wrap border-border border-b"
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
                className="flex min-h-0 flex-1 flex-col focus-visible:outline-none"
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
    </HubProvider>
  );
}

/** The chosen tab's body: the catalogue on the Game tab of a mod with no game. */
function TabBody(props: { tab: HubTabId; hasGame: boolean; catalogue: boolean }) {
  if (props.tab === 'game' && props.catalogue) return <Catalogue />;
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
