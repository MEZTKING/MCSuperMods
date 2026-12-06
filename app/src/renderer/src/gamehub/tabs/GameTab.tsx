/**
 * The hub's tab "Game" (ADR 0132; B732): the game's Studio (the app's own form for the game,
 * which picks the Game Studio through the Studio registry, so the hub imports no Studio file):
 * how a round starts and is won, its mechanics and the live view that plays a round. The tab's
 * why line is shown; its **New here?** is the Game Studio's own, written for the game's type.
 * When another thing is shown (a kit opened from the game), **Back to my game** returns.
 *
 * B889: with several games the tab shows the one chosen in the hub's row of games. A mod with a
 * world setup or a magic block and no game gets **Turn this into a game** above the catalogue
 * (E6; {@link TurnIntoGame}): it adds the endless game Skyblock's and One block's flows add.
 *
 * @packageDocumentation
 */

import type { ResourceLocation } from '@msm/core';
import { ArrowLeft, Wand2 } from 'lucide-react';
import { useMemo } from 'react';
import { buttonClass } from '../../components/ui/Button';
import { useBlocksItemsStudioHost } from '../../studios/blocks-items/host';
import { turnIntoGame } from '../add-game';
import { hubTab } from '../hub-model';
import { useHub } from './shared/hub-context';

/**
 * **Turn this into a game** (E6): shown on the Game tab of a mod with a world setup or a magic
 * block and no game, where the host can add a thing; adds one endless game in one undo step and
 * shows it.
 */
export function TurnIntoGame() {
  const hub = useHub();
  const host = useBlocksItemsStudioHost();
  const turned = useMemo(() => turnIntoGame(hub.project), [hub.project]);
  if (turned === null || host?.addElement === undefined) return null;
  return (
    <aside
      className="flex flex-wrap items-center gap-3 rounded border border-accent/40 bg-accent/10 p-3"
      data-testid="game-hub-turn-into-game"
    >
      <p className="min-w-0 flex-1 text-sm">
        Your mod already makes a world to play in. Turn it into a game to see it here: it runs from
        the moment the world starts, with no lobby and no winner, and you can add teams, timers and
        more to it. Nothing you made is changed.
      </p>
      <button
        type="button"
        className={buttonClass}
        data-testid="game-hub-turn-into-game-button"
        onClick={() => {
          host.addElement?.({
            id: turned.id as ResourceLocation,
            kind: turned.kind,
            data: turned.data,
          });
          hub.onOpen(turned.id, null);
        }}
      >
        <Wand2 size={14} aria-hidden />
        Turn this into a game
      </button>
    </aside>
  );
}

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
