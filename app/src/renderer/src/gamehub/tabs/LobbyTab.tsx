/**
 * The hub's tab "Lobby" (ADR 0132; B732): where players wait before a round and how teams are
 * made: the game's Studio showing its lobby section alone (the hub's context says `part:
 * 'lobby'` to the Game Studio, so the hub imports no Studio file). A mod without a game is
 * handled by the shell.
 *
 * B889 (ADR 0132 D10, E2): once a mod has two or more games, the tab has two parts, the main lobby
 * first: **The main lobby** shows the Main lobby Studio (the mod's `msm:main_lobby`; with none yet,
 * **Make a main lobby** makes one listing every game, its platform and a pad a game, in one undo
 * step), and **<game>'s own lobby** the chosen game's lobby as before. Each part selects its thing
 * when it is opened; another thing opened from it brings a **Back to** button.
 *
 * Test ids: `game-hub-tab-lobby-view`, `game-hub-lobby-parts`, `game-hub-lobby-part-main`,
 * `game-hub-lobby-part-game`, `game-hub-make-main-lobby`, `game-hub-no-main-lobby`,
 * `game-hub-main-lobby-studio`, `game-hub-back-to-main-lobby`, `game-hub-lobby-studio`,
 * `game-hub-back-to-lobby`.
 *
 * @packageDocumentation
 */

import { ArrowLeft, Plus } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { buttonClass, tabTriggerClass } from '../../components/ui/Button';
import { displayNameOf } from '../../session/plain-problems';
import { useBlocksItemsStudioHost } from '../../studios/blocks-items/host';
import { mainLobbyPlan } from '../add-game';
import { gamesOf, mainLobbyOf } from '../hub-model';
import { HubProvider, useHub } from './shared/hub-context';
import { TabIntro } from './shared/TabIntro';

/** The "Lobby" tab. */
export function LobbyTab() {
  const hub = useHub();
  const games = useMemo(() => gamesOf(hub.project), [hub.project]);
  const [part, setPart] = useState<'main' | 'game'>('main');
  const several = games.length >= 2;
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3" data-testid="game-hub-tab-lobby-view">
      <TabIntro tab="lobby" />
      {several && (
        <div
          role="tablist"
          aria-label="Lobbies"
          className="flex flex-wrap border-border border-b"
          data-testid="game-hub-lobby-parts"
        >
          <button
            type="button"
            role="tab"
            aria-selected={part === 'main'}
            data-state={part === 'main' ? 'active' : 'inactive'}
            className={tabTriggerClass}
            data-testid="game-hub-lobby-part-main"
            onClick={() => setPart('main')}
          >
            The main lobby
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={part === 'game'}
            data-state={part === 'game' ? 'active' : 'inactive'}
            className={tabTriggerClass}
            data-testid="game-hub-lobby-part-game"
            onClick={() => setPart('game')}
          >
            {hub.game === null ? 'A game’s own lobby' : `${displayNameOf(hub.game)}’s own lobby`}
          </button>
        </div>
      )}
      {several && part === 'main' ? <MainLobbyPart /> : <OwnLobbyPart several={several} />}
    </div>
  );
}

/** The chosen game's own lobby: its Studio's lobby section. */
function OwnLobbyPart(props: { several: boolean }) {
  const hub = useHub();
  const { game } = hub;
  const showing = game !== null && hub.selectedId === game.id;
  // With several games the part selects its game itself (the shell selects it otherwise).
  useEffect(() => {
    if (props.several && game !== null && hub.selectedId !== game.id) hub.onOpen(game.id, '/lobby');
  }, [props.several, game?.id]);
  return game !== null && !showing ? (
    <button
      type="button"
      className={`${buttonClass} self-start`}
      data-testid="game-hub-back-to-lobby"
      onClick={() => hub.onOpen(game.id, '/lobby')}
    >
      <ArrowLeft size={14} aria-hidden />
      Back to the lobby
    </button>
  ) : (
    <div className="min-w-0 flex-1" data-testid="game-hub-lobby-studio">
      <HubProvider value={{ ...hub, part: 'lobby' }}>{hub.studio}</HubProvider>
    </div>
  );
}

/** The main lobby: its Studio, or **Make a main lobby** while the mod has none. */
function MainLobbyPart() {
  const hub = useHub();
  const host = useBlocksItemsStudioHost();
  const lobby = useMemo(() => mainLobbyOf(hub.project), [hub.project]);
  const [failed, setFailed] = useState<string | null>(null);
  useEffect(() => {
    if (lobby !== null && hub.selectedId !== lobby.id) hub.onOpen(lobby.id, null);
  }, [lobby?.id]);
  if (lobby === null) {
    const first = gamesOf(hub.project)[0];
    const plan =
      hub.project === null || first === undefined
        ? null
        : mainLobbyPlan(hub.project, first.id.slice(0, first.id.indexOf(':')));
    return (
      <div className="flex max-w-3xl flex-col gap-2" data-testid="game-hub-no-main-lobby">
        <p className="text-sm">
          Your mod has {gamesOf(hub.project).length} games. A main lobby is where players arrive and
          choose which one to play next; one game plays at a time.
        </p>
        {plan !== null && host?.applyChanges !== undefined && (
          <button
            type="button"
            className={`${buttonClass} self-start`}
            data-testid="game-hub-make-main-lobby"
            onClick={() => {
              host.applyChanges?.(plan.items, 'Make a main lobby', []).then(
                () => hub.onOpen(plan.mainLobbyId, null),
                (error: unknown) =>
                  setFailed(error instanceof Error ? error.message : String(error)),
              );
            }}
          >
            <Plus size={14} aria-hidden />
            Make a main lobby
          </button>
        )}
        {failed !== null && (
          <p className="text-error text-sm" role="alert">
            The main lobby was not made: {failed}
          </p>
        )}
      </div>
    );
  }
  return hub.selectedId !== lobby.id ? (
    <button
      type="button"
      className={`${buttonClass} self-start`}
      data-testid="game-hub-back-to-main-lobby"
      onClick={() => hub.onOpen(lobby.id, null)}
    >
      <ArrowLeft size={14} aria-hidden />
      Back to the main lobby
    </button>
  ) : (
    <div className="min-w-0 flex-1" data-testid="game-hub-main-lobby-studio">
      {hub.studio}
    </div>
  );
}
