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
 * B889: a round of a game that plays a match (Duels's best of three) is watched to the match's
 * end; a main lobby's visit (`main-lobby`) is played by `MainLobbyRun`: practice players arrive,
 * choose a game the main lobby's way, play its round and come back.
 *
 * B911: an example without a game, a Redstone showroom contraption (**Open in Try it**,
 * `buildingSourceOf`), is shown the same way, its one building the ground (the store's `building`
 * ground request, `TryItView.tsx`), so its redstone runs in Try it without changing the mod.
 *
 * @packageDocumentation
 */

import { createEmptyProject } from '@msm/core';
import type { ExampleProject, Project, Target } from '@msm/plugin-api';
import { useEffect, useRef } from 'react';
import { mainLobbyOf, RoundPlayer, roundFactsOf, roundScriptFor } from '../gamehub/rounds';
import { MainLobbyRun } from '../gamehub/rounds/main-lobby';
import { bundlePreviewProject } from '../preview/bundle-source';
import { type ExampleFilesDeps, exampleFiles } from '../showcase/example-files';
import { SHOWCASE_NAMESPACE } from '../showcase/namespace';
import { fitMainLobby, mainLobbyPlace } from './games/main-lobby-visit';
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

/** The banner's sentence while a contraption is shown in the mod's place (B911). */
export const BUILDING_EXAMPLE_WORDS =
  'This is the showroom’s contraption, not part of your mod. Put it in a building to keep it.';

/**
 * An example without a game (a Redstone showroom contraption, B911) as a source Try it plays:
 * built and lowered off the mod as {@link exampleSourceOf} does; its first building becomes the
 * ground. `starterId` is empty: nothing in Try it makes it.
 */
export function buildingSourceOf(
  example: ExampleProject,
  target: Target,
  deps: ExampleFilesDeps,
): ExampleSource {
  return {
    starterId: '',
    exampleId: example.id,
    name: example.title,
    words: BUILDING_EXAMPLE_WORDS,
    load: async (): Promise<LoadedExample> => {
      const lowered = await exampleFiles(example, target, deps);
      const project = bundlePreviewProject(createEmptyProject(SHOWCASE_NAMESPACE), lowered.bundle);
      const games = gamesProjectOf(project);
      const buildingId = [...games.templates.keys()].sort()[0];
      if (buildingId === undefined)
        throw new Error(`The example ${example.title} has no building.`);
      return { files: lowered.files, target, gameId: null, buildingId, games };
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
  const round = useRef<Watched | null>(null);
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
          if (loaded.gameId === null) {
            // B911: a building without a game: it becomes the ground, nothing is watched.
            if (loaded.buildingId !== undefined) {
              useTryItStore.getState().tryBuilding(loaded.buildingId, loaded.games);
            }
          } else {
            round.current = watchRound(area, loaded.games.elements, loaded.gameId);
          }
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
    const elements = gamesProjectOf(project).elements;
    round.current =
      request.kind === 'main-lobby'
        ? watchMainLobby(area, elements, request.lobbyId, request.pick)
        : watchRound(area, elements, request.gameId);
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

/** What is being watched: a round, or (B889) a main lobby's visit. */
interface Watched {
  readonly done: boolean;
  afterTick(): void;
  stop(): void;
}

/**
 * Starts a main lobby's visit (B889) on `area`: the practice players replaced, the `pick`-th
 * game chosen the main lobby's way; the visit, or `null` when the mod has no such main lobby.
 */
function watchMainLobby(
  area: TryItArea,
  elements: Parameters<typeof roundFactsOf>[0],
  lobbyId: string,
  pick: number | undefined,
): MainLobbyRun | null {
  const source = area.source;
  const lobby = mainLobbyOf(elements);
  const element = elements.find((one) => one.id === lobbyId);
  const spawn = (element?.data as { spawn?: unknown } | undefined)?.spawn;
  if (
    lobby === undefined ||
    lobby.id !== lobbyId ||
    !Array.isArray(spawn) ||
    spawn.length !== 3 ||
    !spawn.every((part) => typeof part === 'number')
  ) {
    source.log.info('This main lobby cannot be played here yet.');
    return null;
  }
  source.practice.removeAll();
  // B903: the test area round the main lobby, its building placed there.
  fitMainLobby(source, mainLobbyPlace(lobby, spawn as [number, number, number], element?.data));
  const run = new MainLobbyRun(source, lobby, spawn as [number, number, number], {
    ...(pick === undefined ? {} : { pick }),
  });
  run.begin();
  return run;
}

/**
 * Starts watching the round of the game `gameId` of `elements` on `area` (its type's round
 * script, the practice players replaced; a match to its end, B889), or says there is none; the
 * player, or `null`.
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
  const player = new RoundPlayer(source, script, facts, mainLobbyOf(elements), { match: true });
  player.begin();
  return player;
}
