/**
 * The Main lobby Studio's live view, **The lobby, played as you edit** (B889; ADR 0119 D1, ADR 0132
 * D10): the main lobby from above (its building's floor, a pad a game with the game's name, the
 * spawn and the other areas near it), four practice players arriving, choosing a game the main
 * lobby's way (walking onto its pad, the menu or a vote, or waiting for its turn), its round shown
 * small beside the lobby while it plays, and everyone back. The steps play back with a slider.
 *
 * While a game's **Choose its pad on the view** is on, a click on an area makes it the game's pad
 * and a click on open floor moves the game's pad there (`onPick`).
 *
 * @packageDocumentation
 */

import type { Element, Project } from '@msm/core';
import type { Target } from '@msm/plugin-api';
import { Pause, Play } from 'lucide-react';
import { useEffect, useId, useMemo, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { LOBBY_PHASE_WORDS, type LobbyFrame } from '../../../gamehub/rounds/main-lobby';
import { LiveViewFrame } from '../../../liveviews/frame/LiveViewFrame';
import { STATE_WORDS } from '../game-sections/round-play';
import { type LobbyScene, lobbySceneOf, SCENE } from './lobby-model';
import { isLobbyPlay, type LobbyPlay } from './lobby-play';
import { useLobbyPlay } from './use-lobby-play';

/** How long each picture shows while the visit plays. */
export const LOBBY_FRAME_MS = 300;

/** The pads' colours, a game each (the twelfth wraps). */
const PAD_COLOURS = [
  '#e74c3c',
  '#3498db',
  '#f1c40f',
  '#9b59b6',
  '#1abc9c',
  '#e67e22',
  '#2ecc71',
  '#ecf0f1',
  '#fd79a8',
  '#00cec9',
  '#a29bfe',
  '#fab1a0',
];

/** A pad's colour. */
export const padColour = (n: number): string => PAD_COLOURS[n % PAD_COLOURS.length] ?? '#ffffff';

const ROUND_STATE_NAMES = ['waiting', 'countdown', 'playing', 'ending'] as const;

function reducedMotion(): boolean {
  return globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
}

/** The picture worth showing first: the one where a game is chosen, else the last. */
function firstShown(frames: readonly LobbyFrame[]): number {
  const chosen = frames.findIndex((one) => one.phase === 'chosen');
  return chosen >= 0 ? chosen : Math.max(0, frames.length - 1);
}

/** The scene from above. */
function Scene(props: {
  scene: LobbyScene;
  names: readonly string[];
  frame: LobbyFrame | undefined;
  picking: boolean;
  onPick?: (x: number, z: number) => void;
}) {
  const { scene, frame } = props;
  const left = scene.corner.x;
  const top = scene.corner.z;
  const inside = (x: number, z: number) =>
    x >= left && x < left + SCENE && z >= top && z < top + SCENE;
  const box = (from: readonly number[], to: readonly number[]) => ({
    x: Math.min(from[0] ?? 0, to[0] ?? 0) - left,
    y: Math.min(from[2] ?? 0, to[2] ?? 0) - top,
    width: Math.abs((to[0] ?? 0) - (from[0] ?? 0)) + 1,
    height: Math.abs((to[2] ?? 0) - (from[2] ?? 0)) + 1,
  });
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: the pad's list beside each game chooses it by keyboard; the click is a shortcut.
    <svg
      viewBox={`0 0 ${SCENE} ${SCENE}`}
      className={`aspect-square w-full max-w-80 rounded bg-[#4a6b3a] ${props.picking ? 'cursor-crosshair' : ''}`}
      role="img"
      aria-label="The main lobby from above"
      data-testid="main-lobby-scene"
      data-picking={props.picking ? 'true' : 'false'}
      onClick={(event) => {
        if (!props.picking || props.onPick === undefined) return;
        const rect = event.currentTarget.getBoundingClientRect();
        const across = rect.width === 0 ? 0 : (event.clientX - rect.left) / rect.width;
        const down = rect.height === 0 ? 0 : (event.clientY - rect.top) / rect.height;
        props.onPick(left + Math.floor(across * SCENE), top + Math.floor(down * SCENE));
      }}
    >
      {scene.building !== undefined && (
        <rect
          {...box(scene.building.from, scene.building.to)}
          fill="#a4a7a8"
          data-testid="main-lobby-scene-building"
        />
      )}
      {scene.areas.map((area) => {
        const at = box(area.box.from, area.box.to);
        const pad = area.padOf >= 0;
        return (
          <g
            key={area.id}
            data-testid={pad ? 'main-lobby-scene-pad' : 'main-lobby-scene-area'}
            data-game={pad ? props.names[area.padOf] : undefined}
            data-x={at.x + left}
            data-z={at.y + top}
          >
            <rect
              {...at}
              fill={pad ? padColour(area.padOf) : 'transparent'}
              opacity={pad ? 0.75 : 1}
              stroke={pad ? '#000' : '#ffffff'}
              strokeWidth={0.15}
              strokeDasharray={pad ? undefined : '0.6 0.4'}
            />
            {pad && (
              <text
                x={at.x}
                y={at.y - 0.4}
                fontSize={1.5}
                fill="#fff"
                stroke="#000"
                strokeWidth={0.25}
                paintOrder="stroke"
              >
                {props.names[area.padOf]}
              </text>
            )}
          </g>
        );
      })}
      {scene.spawn !== undefined && inside(scene.spawn[0], scene.spawn[2]) && (
        <rect
          x={scene.spawn[0] - left}
          y={scene.spawn[2] - top}
          width={1}
          height={1}
          fill="#2c3e50"
          data-testid="main-lobby-scene-spawn"
        />
      )}
      {(frame?.players ?? [])
        .filter((one) => inside(one.x, one.z))
        .map((player, n) => (
          <g key={player.name} data-testid="main-lobby-scene-player" data-name={player.name}>
            <circle
              cx={player.x - left + (n % 2) * 0.6}
              cy={player.z - top + Math.floor(n / 2) * 0.6}
              r={0.8}
              fill="#f1c40f"
              stroke="#000"
              strokeWidth={0.15}
            />
          </g>
        ))}
    </svg>
  );
}

/** The chosen game's round, small: its players from above and its state. */
function SmallRound(props: { play: LobbyPlay; frame: LobbyFrame; at: number }) {
  const { play, frame } = props;
  const round = play.round;
  const game = play.lobby.games[frame.chosen - 1];
  if (game === undefined) return null;
  const state = ROUND_STATE_NAMES[frame.state] ?? 'waiting';
  // While the visit is at its round, the small view steps through the round's own pictures.
  const playingFrames = play.frames.filter((one) => one.phase === 'playing');
  const through =
    frame.phase === 'playing' && playingFrames.length > 0
      ? Math.max(0, playingFrames.indexOf(frame)) / playingFrames.length
      : frame.phase === 'played' || frame.phase === 'back'
        ? 1
        : 0;
  const shown =
    round === null
      ? undefined
      : round.frames[Math.min(round.frames.length - 1, Math.floor(through * round.frames.length))];
  return (
    <figure className="flex w-36 flex-col gap-1" data-testid="main-lobby-small-round">
      <svg
        viewBox={`0 0 ${SCENE} ${SCENE}`}
        className="aspect-square w-full rounded bg-[#3d5a30]"
        role="img"
        aria-label={`${game.name}’s round`}
      >
        {(shown?.players ?? []).map((player) => (
          <circle
            key={player.name}
            cx={player.x - (round?.corner.x ?? 0)}
            cy={player.z - (round?.corner.z ?? 0)}
            r={1.4}
            fill={player.out ? '#7f8c8d' : '#f1c40f'}
            stroke="#000"
            strokeWidth={0.2}
          />
        ))}
      </svg>
      <figcaption className="text-xs" data-testid="main-lobby-small-round-words">
        {game.name}: {STATE_WORDS[state]}
      </figcaption>
    </figure>
  );
}

/** The live view; see the module comment. */
export function LobbyView(props: {
  project: Project;
  lobby: Element;
  target: Target;
  /** The game the practice players choose (from 1). */
  pick: number;
  /** The listed games' names, in order. */
  names: readonly string[];
  picking: boolean;
  onPick?: (x: number, z: number) => void;
}) {
  const live = useLobbyPlay(props.project, props.lobby, props.target, props.pick);
  const scene = useMemo(
    () => lobbySceneOf(props.project, props.lobby),
    [props.project, props.lobby],
  );
  const play = isLobbyPlay(live) ? live : null;
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const sliderId = useId();
  const frames = play?.frames ?? [];
  useEffect(() => {
    setIndex(firstShown(play?.frames ?? []));
    setPlaying(false);
  }, [play]);
  useEffect(() => {
    if (!playing || frames.length === 0) return undefined;
    const timer = setInterval(() => {
      setIndex((at) => {
        if (at + 1 >= frames.length) {
          setPlaying(false);
          return at;
        }
        return at + 1;
      });
    }, LOBBY_FRAME_MS);
    return () => clearInterval(timer);
  }, [playing, frames.length]);
  const frame = frames[Math.min(index, frames.length - 1)];
  const away =
    frame === undefined
      ? []
      : frame.players.filter(
          (one) =>
            one.x < scene.corner.x ||
            one.x >= scene.corner.x + SCENE ||
            one.z < scene.corner.z ||
            one.z >= scene.corner.z + SCENE,
        );
  const chosenName = play?.lobby.games[(frame?.chosen ?? 0) - 1]?.name;
  return (
    <LiveViewFrame
      title="The lobby, played as you edit"
      fidelity="about_right"
      notes={[
        'Four practice players visit your main lobby on its own files: they arrive, choose a game your way, play a little of its round and come back. Its arena is drawn small beside the lobby.',
      ]}
    >
      <div className="flex flex-col gap-2" data-testid="main-lobby-view">
        <div className="flex flex-wrap items-start gap-3">
          <Scene
            scene={scene}
            names={props.names}
            frame={frame}
            picking={props.picking}
            {...(props.onPick === undefined ? {} : { onPick: props.onPick })}
          />
          {play !== null && frame !== undefined && frame.chosen > 0 && (
            <SmallRound play={play} frame={frame} at={index} />
          )}
        </div>
        {live === null && (
          <p className="text-muted text-sm" data-testid="main-lobby-view-waiting">
            Playing the main lobby…
          </p>
        )}
        {live !== null && !isLobbyPlay(live) && (
          <p className="text-sm" data-testid="main-lobby-view-none">
            {live.reason === 'failed'
              ? 'The live view cannot play this main lobby yet: fix the problems shown above.'
              : live.message}
          </p>
        )}
        {play !== null && frame !== undefined && (
          <>
            <ol className="flex flex-wrap gap-1 text-xs" data-testid="main-lobby-steps">
              {(Object.keys(LOBBY_PHASE_WORDS) as (keyof typeof LOBBY_PHASE_WORDS)[]).map(
                (phase) => {
                  const reached = frames.some((one) => one.phase === phase);
                  return (
                    <li
                      key={phase}
                      data-testid={`main-lobby-step-${phase}`}
                      data-reached={reached ? 'true' : 'false'}
                      className={`rounded px-1.5 py-0.5 ${
                        frame.phase === phase
                          ? 'bg-accent text-bg'
                          : reached
                            ? 'bg-bg'
                            : 'bg-bg text-muted line-through'
                      }`}
                    >
                      {LOBBY_PHASE_WORDS[phase]}
                    </li>
                  );
                },
              )}
            </ol>
            <p className="text-sm" data-testid="main-lobby-view-now">
              {frame.chosen > 0 && chosenName !== undefined
                ? `${chosenName} was chosen.`
                : 'No game is chosen yet.'}
              {away.length > 0 && chosenName !== undefined
                ? ` ${away.map((one) => one.name).join(', ')} ${away.length === 1 ? 'is' : 'are'} in ${chosenName}.`
                : ''}
            </p>
            {frame.line !== undefined && (
              <p className="font-mono text-muted text-xs" data-testid="main-lobby-view-line">
                {frame.line}
              </p>
            )}
            {!play.back && (
              <p className="text-warning text-xs" data-testid="main-lobby-view-stuck">
                The practice players did not get back to the main lobby. A game whose round ends
                with “The next round starts at once” keeps them: in its Players and rounds, choose
                “Everyone goes back to the lobby”.
              </p>
            )}
            <div className="flex items-center gap-2">
              <Button
                aria-pressed={playing}
                data-testid="main-lobby-view-play"
                disabled={reducedMotion()}
                onClick={() => {
                  if (!playing && index + 1 >= frames.length) setIndex(0);
                  setPlaying(!playing);
                }}
              >
                {playing ? <Pause size={14} aria-hidden /> : <Play size={14} aria-hidden />}
                {playing ? 'Pause' : 'Play the visit'}
              </Button>
              <label htmlFor={sliderId} className="sr-only">
                Step of the visit
              </label>
              <input
                id={sliderId}
                type="range"
                min={0}
                max={Math.max(0, frames.length - 1)}
                value={Math.min(index, frames.length - 1)}
                className="flex-1"
                data-testid="main-lobby-view-slider"
                onChange={(event) => {
                  setPlaying(false);
                  setIndex(Number(event.target.value));
                }}
              />
            </div>
          </>
        )}
      </div>
    </LiveViewFrame>
  );
}
