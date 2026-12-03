/**
 * The hub's tab "Lobby" (ADR 0132; B732): where players wait before a round and how teams are
 * made: the game's Studio showing its lobby section alone (the hub's context says `part:
 * 'lobby'` to the Game Studio, so the hub imports no Studio file). A mod without a game is
 * handled by the shell.
 *
 * @packageDocumentation
 */

import { ArrowLeft } from 'lucide-react';
import { buttonClass } from '../../components/ui/Button';
import { HubProvider, useHub } from './shared/hub-context';
import { TabIntro } from './shared/TabIntro';

/** The "Lobby" tab. */
export function LobbyTab() {
  const hub = useHub();
  const { game } = hub;
  const showing = game !== null && hub.selectedId === game.id;
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3" data-testid="game-hub-tab-lobby-view">
      <TabIntro tab="lobby" />
      {game !== null && !showing ? (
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
      )}
    </div>
  );
}
