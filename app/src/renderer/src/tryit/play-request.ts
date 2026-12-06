/**
 * What a Studio asks Try it to play (B742; the store's `playRequest`), done once the test area is
 * ready: a story's **Play from here** runs its lines as the player (the story started, the steps
 * before granted, `studios/games/story/play-from-here.ts`); a game's round is played by its round
 * script while you watch from outside (`gamehub/rounds`, as **Watch a round** does; B749 wires the
 * hub's button to the store's `play`). A round stops when Try it closes or another one starts.
 *
 * B890: the catalogue's **Try it** plays a game type's library example without adding it to a mod
 * (`exampleSourceOf`): the example is built and lowered in memory as the showcase does, its files
 * take the area's place while it is shown (the mod's files come back with **Back to my mod**,
 * `TryItView.tsx`), and its round is played by its type's round script.
 *
 * @packageDocumentation
 */

import { createEmptyProject } from '@msm/core';
import type { ExampleProject, Project, Target } from '@msm/plugin-api';
import { useEffect, useRef } from 'react';
import { mainLobbyOf, RoundPlayer, roundFactsOf, roundScriptFor } from '../gamehub/rounds';
import { bundlePreviewProject } from '../preview/bundle-source';
import { type ExampleFilesDeps, exampleFiles } from '../showcase/example-files';
import { SHOWCASE_NAMESPACE } from '../showcase/namespace';
import { gamesProjectOf } from './grounds';
import type { TryItArea } from './session-source';
import { type ExampleSource, type LoadedExample, useTryItStore } from './tryit-store';

/**
 * A game type's library example as a source Try it plays (B890): built and lowered once a
 * session for `target` (`showcase/example-files.ts`), never added to the open mod.
 */
export function exampleSourceOf(
  example: ExampleProject,
  starterId: string,
  target: Target,
  deps: ExampleFilesDeps,
): ExampleSource {
  return {
    starterId,
    exampleId: example.id,
    name: example.title,
    load: async (): Promise<LoadedExample> => {
      const lowered = await exampleFiles(example, target, deps);
      const project = bundlePreviewProject(createEmptyProject(SHOWCASE_NAMESPACE), lowered.bundle);
      const games = gamesProjectOf(project);
      const game = games.elements.find((one) => one.kind === 'msm:game');
      if (game === undefined) throw new Error(`The example ${example.title} has no game.`);
      return { files: lowered.files, target, gameId: game.id, games };
    },
  };
}

/** Plays the store's request on `area`; `onChanged` redraws the view. */
export function usePlayRequest(
  area: TryItArea | null,
  project: Project | null,
  onChanged: () => void,
): void {
  const request = useTryItStore((state) => state.playRequest);
  const example = useTryItStore((state) => state.example);
  const round = useRef<RoundPlayer | null>(null);
  // Whether the round being watched is an example's (B890).
  const exampleRound = useRef(false);
  useEffect(() => {
    if (request === null || area === null) return;
    useTryItStore.getState().clearPlayRequest();
    const source = area.source;
    if (request.kind === 'story') {
      for (const line of request.lines) source.functions.runLine(line, { quiet: true });
      onChanged();
      return;
    }
    round.current?.stop();
    round.current = null;
    if (request.kind === 'example') {
      source.practice.removeAll();
      source.log.info(`Loading the example ${request.source.name}…`);
      onChanged();
      // Still shown once loaded: not left, and no other example asked for meanwhile.
      const stillShown = () =>
        useTryItStore.getState().example?.exampleId === request.source.exampleId;
      request.source.load().then(
        (loaded) => {
          if (!stillShown()) return;
          area.setFiles(loaded.files, loaded.target);
          source.games.setProject(loaded.games);
          round.current = watchRound(area, loaded.games.elements, loaded.gameId);
          exampleRound.current = true;
          onChanged();
        },
        (failure: unknown) => {
          if (!stillShown()) return;
          source.log.info(
            `The example could not be played: ${failure instanceof Error ? failure.message : String(failure)}`,
          );
          useTryItStore.getState().leaveExample();
          onChanged();
        },
      );
      return;
    }
    round.current = watchRound(area, gamesProjectOf(project).elements, request.gameId);
    exampleRound.current = false;
    onChanged();
  }, [request, area]);
  // Back to the mod (B890): the example's round stops; TryItView gives the area the mod's files.
  useEffect(() => {
    if (example !== null || !exampleRound.current) return;
    exampleRound.current = false;
    round.current?.stop();
    round.current = null;
    area?.source.practice.removeAll();
    onChanged();
  }, [example, area]);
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

/**
 * Starts watching the round of the game `gameId` of `elements` on `area` (its type's round
 * script, the practice players replaced), or says there is none; the player, or `null`.
 */
function watchRound(
  area: TryItArea,
  elements: Parameters<typeof roundFactsOf>[0],
  gameId: string,
): RoundPlayer | null {
  const source = area.source;
  const facts = roundFactsOf(elements, gameId);
  const script = facts === undefined ? undefined : roundScriptFor(facts.type);
  if (facts === undefined || script === undefined) {
    source.log.info('This game has no round to watch here yet.');
    return null;
  }
  source.practice.removeAll();
  // B882: a main lobby's pads and menu for the choose_game step, when Try it has one.
  const player = new RoundPlayer(source, script, facts, mainLobbyOf(elements));
  player.begin();
  return player;
}
