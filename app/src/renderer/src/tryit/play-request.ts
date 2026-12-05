/**
 * What a Studio asks Try it to play (B742; the store's `playRequest`), done once the test area is
 * ready: a story's **Play from here** runs its lines as the player (the story started, the steps
 * before granted, `studios/games/story/play-from-here.ts`); a game's round is played by its round
 * script while you watch from outside (`gamehub/rounds`, as **Watch a round** does; B749 wires the
 * hub's button to the store's `play`). A round stops when Try it closes or another one starts.
 *
 * @packageDocumentation
 */

import type { Project } from '@msm/plugin-api';
import { useEffect, useRef } from 'react';
import { mainLobbyOf, RoundPlayer, roundFactsOf, roundScriptFor } from '../gamehub/rounds';
import { gamesProjectOf } from './grounds';
import type { TryItArea } from './session-source';
import { useTryItStore } from './tryit-store';

/** Plays the store's request on `area`; `onChanged` redraws the view. */
export function usePlayRequest(
  area: TryItArea | null,
  project: Project | null,
  onChanged: () => void,
): void {
  const request = useTryItStore((state) => state.playRequest);
  const round = useRef<RoundPlayer | null>(null);
  useEffect(() => {
    if (request === null || area === null) return;
    useTryItStore.getState().clearPlayRequest();
    const source = area.source;
    if (request.kind === 'story') {
      for (const line of request.lines) source.functions.runLine(line, { quiet: true });
      onChanged();
      return;
    }
    const elements = gamesProjectOf(project).elements;
    const facts = roundFactsOf(elements, request.gameId);
    const script = facts === undefined ? undefined : roundScriptFor(facts.type);
    if (facts === undefined || script === undefined) {
      source.log.info('This game has no round to watch here yet.');
      onChanged();
      return;
    }
    round.current?.stop();
    source.practice.removeAll();
    // B882: a main lobby's pads and menu for the choose_game step, when Try it has one.
    const player = new RoundPlayer(source, script, facts, mainLobbyOf(elements));
    player.begin();
    round.current = player;
    onChanged();
  }, [request, area]);
  // The round being watched does its steps after each tick.
  useEffect(() => {
    if (area === null) return;
    return area.source.subscribe((event) => {
      const player = round.current;
      if (event.type === 'entities' && player !== null && !player.done) player.afterTick();
    });
  }, [area]);
  useEffect(() => () => round.current?.stop(), []);
}
