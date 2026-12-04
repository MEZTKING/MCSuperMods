/**
 * **Lobby** (B732; ADR 0132 D1): where players wait before a round (focused by the hub's Areas
 * tab at `/lobby/spawn`) and how they are put into teams; the lobby's area in More options. The
 * hub's Lobby tab shows this section alone.
 *
 * B745 (the lobby 2; ADR 0132 D10, the spike's K23, K26 and K28): a building placed for the lobby;
 * team areas (walking into one puts a player on its team); players saying ready with `/trigger`
 * before a round starts (all of them, or a number); a board on the side of the screen with each
 * player's score or best time (`m:ss.cc`). Its live view draws the lobby from above: the team
 * areas in their colours, the practice players where they stand once they have walked to their
 * teams, the ready count, and the board as the sidebar shows it. The practice players play the
 * lobby on the game's own lowered files, headless in `@msm/sim` after each edit
 * (`round-play.ts` with the rounds' `lobbyScript`).
 *
 * @packageDocumentation
 */

import type { Element, Project } from '@msm/core';
import type { Json, Target } from '@msm/plugin-api';
import { Plus } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { buttonClass } from '../../../components/ui/Button';
import {
  boardTime,
  lobbyScript,
  type RoundFacts,
  roundFactsOf,
  startsFromLobby,
} from '../../../gamehub/rounds';
import { CHAT_COLOURS } from '../../../liveviews/data/lines/text-component';
import { LiveViewFrame } from '../../../liveviews/frame/LiveViewFrame';
import { ChoiceField } from '../../entities/MobKindSection';
import { NumberField } from '../../structures/pickers';
import { Section } from '../../worldgen/parts';
import {
  AREA_KIND,
  elementsOf,
  listOf,
  OBJECTIVE_KIND,
  objectOf,
  STRUCTURE_KIND,
  TEAM_KIND,
  textOf,
} from '../games-model';
import { NamedIdField } from '../pickers';
import { At, type GameParts, OwnThingField, PlaceField, RemoveButton } from './fields';
import { LOBBY_DEFAULT, namesOf } from './game-model';
import {
  isRoundPlay,
  lowerRoundFiles,
  playRound,
  type RoundPlay,
  roundElements,
} from './round-play';

/** How players are put into teams, in words. */
export const LOBBY_TEAMS_LABELS: Readonly<Record<string, string>> = Object.freeze({
  auto: 'Split evenly when the round starts',
  pick: 'Each player picks a team',
  none: 'No teams',
});

/** Who must say they are ready, in words (`none`: the field is left out). */
export const LOBBY_READY_LABELS: Readonly<Record<string, string>> = Object.freeze({
  none: 'Nobody is asked: the round starts as it is set to',
  all: 'Everyone in the lobby says ready',
  count: 'A number of players say ready',
});

/** What a board's numbers mean, in words. */
export const LOBBY_BOARD_SHOWS_LABELS: Readonly<Record<string, string>> = Object.freeze({
  number: 'A number (points, wins)',
  time: 'A time in ticks, shown as minutes, seconds and hundredths',
});

/** The most team areas a lobby has (the schema's). */
const MOST_TEAM_AREAS = 16;

/** The practice players of the lobby's live view. */
export const LOBBY_PLAYERS: readonly string[] = Object.freeze(['Alex', 'Sam', 'Kai', 'Ann']);

/** How long after an edit the lobby is played again. */
const LOBBY_DEBOUNCE_MS = 150;

/** **Lobby**. */
export function LobbySection(props: { parts: GameParts }) {
  const { parts } = props;
  const lobby = parts.game.lobby === undefined ? undefined : objectOf(parts.game.lobby);
  if (lobby === undefined) {
    return (
      <Section
        title="Lobby"
        testId="game-lobby"
        why="Where players wait before a round, and how they are put into teams."
      >
        <p className="text-sm" data-testid="game-lobby-none">
          Your game has no lobby: a round starts where players stand.
        </p>
        <button
          type="button"
          className={`${buttonClass} self-start`}
          data-testid="game-lobby-add"
          onClick={() => parts.set(['lobby'], { ...LOBBY_DEFAULT })}
        >
          <Plus size={14} aria-hidden />
          Add a lobby
        </button>
      </Section>
    );
  }
  const building = lobby.building === undefined ? undefined : objectOf(lobby.building);
  const spawn: Json[] = Array.isArray(lobby.spawn) ? [...lobby.spawn] : [0, 100, 0];
  return (
    <Section
      title="Lobby"
      testId="game-lobby"
      why="Where players wait before a round, and how they are put into teams."
      more={
        <>
          <At field="lobby.area">
            <OwnThingField
              parts={parts}
              kind={AREA_KIND}
              label="The lobby’s area (players who walk out are put back)"
              value={lobby.area}
              emptyLabel="None"
              testId="game-lobby-area"
              onChange={(value) => parts.set(['lobby', 'area'], value)}
            />
          </At>
          {building !== undefined && (
            <PlaceField
              parts={parts}
              label="Where the building’s corner goes"
              path={['lobby', 'building', 'at']}
              field="lobby.building.at"
              testId="game-lobby-building-at"
            />
          )}
          <RemoveButton
            label="Take the lobby out of this game"
            testId="game-lobby-remove"
            onClick={() => parts.set(['lobby'], undefined)}
          />
        </>
      }
    >
      <LobbyView
        project={parts.studio.project}
        game={parts.studio.element}
        target={parts.studio.target}
      />
      <PlaceField
        parts={parts}
        label="Where players wait"
        path={['lobby', 'spawn']}
        field="lobby.spawn"
        testId="game-lobby-spawn"
      />
      <At field="lobby.building.structure">
        <NamedIdField
          project={parts.studio.project}
          label="A building placed for the lobby"
          value={textOf(building?.structure)}
          registry="structure"
          kinds={[STRUCTURE_KIND]}
          testId="game-lobby-building"
          emptyLabel="None"
          suggest={parts.studio.suggest}
          onChange={(value) =>
            parts.set(
              ['lobby', 'building'],
              value === undefined ? undefined : { at: spawn, ...building, structure: value },
            )
          }
        />
      </At>
      <At field="lobby.teams" pointer="/lobby/teams">
        <ChoiceField
          label="Teams"
          value={textOf(lobby.teams) || 'auto'}
          choices={Object.keys(LOBBY_TEAMS_LABELS)}
          labels={LOBBY_TEAMS_LABELS}
          testId="game-lobby-teams"
          onChange={(value) => parts.set(['lobby', 'teams'], value ?? 'auto')}
        />
      </At>
      <TeamAreas parts={parts} lobby={lobby} />
      <ReadyFields parts={parts} lobby={lobby} />
      <BoardFields parts={parts} lobby={lobby} />
    </Section>
  );
}

/** The team areas: a team and its place each. */
function TeamAreas(props: { parts: GameParts; lobby: { readonly [key: string]: Json } }) {
  const { parts, lobby } = props;
  const areas = listOf(lobby.team_areas).map(objectOf);
  const teamNames = namesOf(parts.studio.project, TEAM_KIND);
  return (
    <div
      className="flex flex-col gap-2"
      data-testid="game-lobby-team-areas"
      data-field="lobby.team_areas"
      data-pointer="/lobby/team_areas"
    >
      <p className="text-sm">Places that put a player who walks in on a team</p>
      <ol className="flex flex-col gap-2">
        {areas.map((one, n) => {
          const team = textOf(one.team);
          return (
            <li
              key={n}
              className="flex flex-col gap-2 rounded border border-border p-2"
              data-pointer={`/lobby/team_areas/${n}`}
              data-testid="game-lobby-team-area"
            >
              <At field="lobby.team_areas[].team">
                <OwnThingField
                  parts={parts}
                  kind={TEAM_KIND}
                  label="Team"
                  value={one.team}
                  emptyLabel="Pick a team"
                  testId={`game-lobby-team-area-${n}-team`}
                  onChange={(value) => parts.set(['lobby', 'team_areas', n, 'team'], value ?? '')}
                />
              </At>
              <At field="lobby.team_areas[].area">
                <OwnThingField
                  parts={parts}
                  kind={AREA_KIND}
                  label={`Where players walk to join ${team === '' ? 'it' : (teamNames.get(team) ?? 'it')}`}
                  value={one.area}
                  emptyLabel="Pick an area"
                  testId={`game-lobby-team-area-${n}-area`}
                  onChange={(value) => parts.set(['lobby', 'team_areas', n, 'area'], value ?? '')}
                />
              </At>
              <RemoveButton
                label="Remove this team area"
                testId={`game-lobby-team-area-${n}-remove`}
                onClick={() =>
                  parts.set(
                    ['lobby', 'team_areas'],
                    areas.length === 1 ? undefined : areas.filter((_, at) => at !== n),
                  )
                }
              />
            </li>
          );
        })}
      </ol>
      {areas.length < MOST_TEAM_AREAS && (
        <button
          type="button"
          className={`${buttonClass} self-start`}
          data-testid="game-lobby-team-area-add"
          onClick={() => parts.set(['lobby', 'team_areas', areas.length], { team: '', area: '' })}
        >
          <Plus size={14} aria-hidden />
          Add a team area
        </button>
      )}
    </div>
  );
}

/** Who must say ready, and how many. */
function ReadyFields(props: { parts: GameParts; lobby: { readonly [key: string]: Json } }) {
  const { parts, lobby } = props;
  const ready = lobby.ready === undefined ? undefined : objectOf(lobby.ready);
  const needed = ready === undefined ? 'none' : textOf(ready.needed) || 'all';
  return (
    <>
      <At field="lobby.ready lobby.ready.by lobby.ready.needed" pointer="/lobby/ready">
        <ChoiceField
          label="Saying ready (players type /trigger with the game’s ready word)"
          value={needed}
          choices={Object.keys(LOBBY_READY_LABELS)}
          labels={LOBBY_READY_LABELS}
          testId="game-lobby-ready"
          onChange={(value) =>
            parts.set(
              ['lobby', 'ready'],
              value === undefined || value === 'none'
                ? undefined
                : value === 'count'
                  ? { by: 'trigger', needed: 'count', count: 2 }
                  : { by: 'trigger', needed: 'all' },
            )
          }
        />
      </At>
      {needed === 'count' && (
        <At field="lobby.ready.count" pointer="/lobby/ready/count">
          <NumberField
            label="How many must be ready"
            value={typeof ready?.count === 'number' ? ready.count : 2}
            integer
            testId="game-lobby-ready-count"
            onCommit={(value) =>
              value !== undefined &&
              parts.set(['lobby', 'ready', 'count'], Math.min(100, Math.max(1, value)), true)
            }
          />
        </At>
      )}
    </>
  );
}

/** The board: which score, and what its numbers mean. */
function BoardFields(props: { parts: GameParts; lobby: { readonly [key: string]: Json } }) {
  const { parts, lobby } = props;
  const board = lobby.board === undefined ? undefined : objectOf(lobby.board);
  return (
    <>
      <At field="lobby.board lobby.board.objective lobby.board.slot" pointer="/lobby/board">
        <OwnThingField
          parts={parts}
          kind={OBJECTIVE_KIND}
          label="A board on the side of the screen, with each player’s"
          value={board?.objective}
          emptyLabel="No board"
          testId="game-lobby-board"
          onChange={(value) =>
            parts.set(
              ['lobby', 'board'],
              value === undefined
                ? undefined
                : { shows: 'number', slot: 'sidebar', ...board, objective: value },
            )
          }
        />
      </At>
      {board !== undefined && (
        <At field="lobby.board.shows" pointer="/lobby/board/shows">
          <ChoiceField
            label="Its numbers are"
            value={textOf(board.shows) || 'number'}
            choices={Object.keys(LOBBY_BOARD_SHOWS_LABELS)}
            labels={LOBBY_BOARD_SHOWS_LABELS}
            testId="game-lobby-board-shows"
            onChange={(value) => parts.set(['lobby', 'board', 'shows'], value ?? 'number')}
          />
        </At>
      )}
    </>
  );
}

// The live view -------------------------------------------------------------------------------

/** The lobby played by the practice players, or why not. */
type LobbyPlay =
  | { readonly kind: 'played'; readonly play: RoundPlay; readonly facts: RoundFacts }
  | { readonly kind: 'still'; readonly facts: RoundFacts }
  | { readonly kind: 'failed'; readonly message: string };

/** The lobby, played again after each edit (a short pause, so typing never waits on it). */
function useLobbyPlay(project: Project, game: Element, target: Target): LobbyPlay | null {
  const [state, setState] = useState<LobbyPlay | null>(null);
  useEffect(() => {
    let live = true;
    const timer = setTimeout(() => {
      const elements = roundElements(project, game);
      const facts = roundFactsOf(elements, game.id);
      if (facts === undefined) {
        setState({ kind: 'failed', message: 'The game could not be read.' });
        return;
      }
      if (!startsFromLobby(facts)) {
        setState({ kind: 'still', facts });
        return;
      }
      lowerRoundFiles(elements, target).then(
        (files) => {
          if (!live) return;
          const play = playRound({
            files,
            elements,
            gameId: game.id,
            target,
            script: lobbyScript(facts.type, LOBBY_PLAYERS),
          });
          setState(
            isRoundPlay(play)
              ? { kind: 'played', play, facts }
              : {
                  kind: 'failed',
                  message: play.reason === 'failed' ? play.message : 'No practice players.',
                },
          );
        },
        (error: unknown) => {
          if (live) {
            setState({
              kind: 'failed',
              message: error instanceof Error ? error.message : String(error),
            });
          }
        },
      );
    }, LOBBY_DEBOUNCE_MS);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [project, game, target]);
  return state;
}

/** How many said ready, from what was said (a player may take it back). */
export function readyCountOf(lines: readonly string[], players: readonly string[]): number {
  const ready = new Set<string>();
  for (const line of lines) {
    for (const name of players) {
      if (line === `${name} is ready.`) ready.add(name);
      if (line === `${name} is not ready any more.`) ready.delete(name);
    }
  }
  return ready.size;
}

/** An example number for the board, one per player, so its look shows before anyone plays. */
const exampleScore = (n: number, shows: 'time' | 'number'): string =>
  shows === 'time' ? boardTime(1234 + n * 317) : String(12 - n * 3);

/**
 * A board number as the sidebar writes it. A time's hundredths are a part of their own, so the
 * minutes and seconds read as a clock time (`1:01`, then `.70`).
 */
function BoardNumber(props: { text: string }) {
  const dot = props.text.indexOf('.');
  if (dot < 0) return <>{props.text}</>;
  return (
    <>
      {props.text.slice(0, dot)}
      <span>{props.text.slice(dot)}</span>
    </>
  );
}

/** The lobby from above, the ready count and the board. */
function LobbyView(props: { project: Project; game: Element; target: Target }) {
  const lobbyPlay = useLobbyPlay(props.project, props.game, props.target);
  const facts = lobbyPlay !== null && lobbyPlay.kind !== 'failed' ? lobbyPlay.facts : undefined;
  const play = lobbyPlay?.kind === 'played' ? lobbyPlay.play : undefined;
  // The last picture before the round starts: everyone where they stood.
  const frame = useMemo(() => {
    if (play === undefined) return undefined;
    const before = play.frames.filter(
      (one) => one.state === 'waiting' || one.state === 'countdown',
    );
    return before.at(-1) ?? play.frames.at(-1);
  }, [play]);
  const teams = useMemo(() => {
    const out = new Map<string, { name: string; colour: string | undefined }>();
    for (const one of elementsOf(props.project, TEAM_KIND)) {
      const data = objectOf(one.data);
      out.set(one.id, {
        name: textOf(data.name) || one.id.slice(one.id.indexOf(':') + 1),
        colour: CHAT_COLOURS[textOf(data.colour)],
      });
    }
    return out;
  }, [props.project]);
  const boardTitle = useMemo(() => {
    const id = facts?.lobby?.board?.objectiveId;
    const element = elementsOf(props.project, OBJECTIVE_KIND).find((one) => one.id === id);
    return textOf(objectOf(element?.data).name) || 'Board';
  }, [facts, props.project]);
  const lobby = facts?.lobby;
  const spawn = lobby?.spawn ?? facts?.lobbySpawn;
  const boxes = (lobby?.teamAreas ?? []).flatMap((one) => (one.box === undefined ? [] : [one]));
  const xs = [
    spawn?.[0] ?? 0,
    ...boxes.flatMap((one) => [one.box?.from[0] ?? 0, one.box?.to[0] ?? 0]),
  ];
  const zs = [
    spawn?.[2] ?? 0,
    ...boxes.flatMap((one) => [one.box?.from[2] ?? 0, one.box?.to[2] ?? 0]),
  ];
  for (const one of frame?.players ?? []) {
    xs.push(one.x);
    zs.push(one.z);
  }
  const left = Math.floor(Math.min(...xs)) - 3;
  const top = Math.floor(Math.min(...zs)) - 3;
  const size = Math.max(
    12,
    Math.ceil(Math.max(...xs)) + 4 - left,
    Math.ceil(Math.max(...zs)) + 4 - top,
  );
  const ready = play === undefined ? 0 : readyCountOf(play.lines, LOBBY_PLAYERS);
  const needed =
    lobby?.ready === undefined
      ? undefined
      : lobby.ready.needed === 'count'
        ? lobby.ready.count
        : LOBBY_PLAYERS.length;
  const started = play?.frames.some((one) => one.state === 'countdown' || one.state === 'playing');
  return (
    <LiveViewFrame
      title="The lobby from above"
      fidelity="about_right"
      notes={[
        'Four practice players play your lobby on your game’s own files: they walk into their teams’ areas and say ready. The board shows example numbers until someone scores.',
      ]}
    >
      <div className="flex flex-wrap gap-3" data-testid="game-lobby-view">
        {lobbyPlay === null && (
          <p className="text-muted text-sm" data-testid="game-lobby-view-waiting">
            Playing the lobby…
          </p>
        )}
        {lobbyPlay?.kind === 'failed' && (
          <p className="text-sm" data-testid="game-lobby-view-failed">
            The live view cannot play this lobby yet: fix the problems shown above.
          </p>
        )}
        {facts !== undefined && (
          <svg
            viewBox={`0 0 ${size} ${size}`}
            className="aspect-square w-full max-w-64 rounded bg-[#4a6b3a]"
            role="img"
            aria-label="The lobby from above"
            data-testid="game-lobby-scene"
          >
            {boxes.map((one) => {
              const box = one.box as NonNullable<typeof one.box>;
              const x = Math.min(box.from[0], box.to[0]) - left;
              const y = Math.min(box.from[2], box.to[2]) - top;
              return (
                <rect
                  key={`${one.teamId}-${one.areaId}`}
                  x={x}
                  y={y}
                  width={Math.abs(box.to[0] - box.from[0]) + 1}
                  height={Math.abs(box.to[2] - box.from[2]) + 1}
                  fill={teams.get(one.teamId)?.colour ?? '#bdc3c7'}
                  opacity={0.55}
                  data-testid="game-lobby-scene-area"
                  data-team={teams.get(one.teamId)?.name}
                />
              );
            })}
            {spawn !== undefined && (
              <rect
                x={spawn[0] - left}
                y={spawn[2] - top}
                width={1}
                height={1}
                fill="#7f8c8d"
                data-testid="game-lobby-scene-spawn"
              />
            )}
            {(frame?.players ?? []).map((player) => {
              const colour = (player.colour !== null && CHAT_COLOURS[player.colour]) || '#f1c40f';
              return (
                <g
                  key={player.name}
                  data-testid="game-lobby-scene-player"
                  data-team={player.team ?? ''}
                >
                  <circle
                    cx={player.x - left}
                    cy={player.z - top}
                    r={0.8}
                    fill={colour}
                    stroke="#000"
                    strokeWidth={0.15}
                  />
                  <text
                    x={player.x - left + 1}
                    y={player.z - top + 0.5}
                    fontSize={1.6}
                    fill="#fff"
                    stroke="#000"
                    strokeWidth={0.25}
                    paintOrder="stroke"
                  >
                    {player.name}
                  </text>
                </g>
              );
            })}
          </svg>
        )}
        {facts !== undefined && (
          <div className="flex min-w-40 flex-1 flex-col gap-2 text-sm">
            {needed !== undefined && (
              <p data-testid="game-lobby-ready-count">
                Ready: {ready} of {needed}
                {started === true ? ', and the countdown runs.' : '.'}
              </p>
            )}
            {lobby?.ready === undefined && (
              <p className="text-muted" data-testid="game-lobby-ready-none">
                Nobody is asked to say ready.
              </p>
            )}
            {frame !== undefined && (
              <ul className="flex flex-col gap-0.5" data-testid="game-lobby-teams-now">
                {frame.players.map((player) => (
                  <li key={player.name} data-testid="game-lobby-player">
                    {player.name}: {player.team ?? 'no team yet'}
                  </li>
                ))}
              </ul>
            )}
            {lobby?.board !== undefined && (
              <div
                className="w-40 bg-black/60 px-1 text-xs text-white"
                data-testid="game-lobby-board-view"
              >
                <p className="text-center">{boardTitle}</p>
                {LOBBY_PLAYERS.map((name, n) => (
                  <p key={name} className="flex justify-between gap-3">
                    <span>{name}</span>
                    <span className="text-[#ff5555]" data-testid="game-lobby-board-number">
                      <BoardNumber text={exampleScore(n, lobby.board?.shows ?? 'number')} />
                    </span>
                  </p>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </LiveViewFrame>
  );
}
