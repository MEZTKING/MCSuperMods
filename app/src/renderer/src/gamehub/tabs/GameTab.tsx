/**
 * The hub's tab "Game" (ADR 0132; B732): the game's Studio (the app's own form for the game,
 * which picks the Game Studio through the Studio registry, so the hub imports no Studio file):
 * how a round starts and is won, its mechanics and the live view that plays a round. The tab's
 * why line is shown; its **New here?** is the Game Studio's own, written for the game's type.
 * When another thing is shown (a kit opened from the game), **Back to my game** returns.
 *
 * @packageDocumentation
 */

import { ArrowLeft } from 'lucide-react';
import { buttonClass } from '../../components/ui/Button';
import { hubTab } from '../hub-model';
import { useHub } from './shared/hub-context';

/** The "Game" tab. */
export function GameTab() {
  const hub = useHub();
  const { game } = hub;
  const showing = game !== null && hub.selectedId === game.id;
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3" data-testid="game-hub-tab-game-view">
      <p className="text-muted text-sm" data-testid="game-hub-why-game">
        {hubTab('game').why}
      </p>
      {game !== null && !showing && (
        <button
          type="button"
          className={`${buttonClass} self-start`}
          data-testid="game-hub-back-to-game"
          onClick={() => hub.onOpen(game.id, null)}
        >
          <ArrowLeft size={14} aria-hidden />
          Back to my game
        </button>
      )}
      <div className="min-w-0 flex-1" data-testid="game-hub-game-studio">
        {hub.studio}
      </div>
    </div>
  );
}
