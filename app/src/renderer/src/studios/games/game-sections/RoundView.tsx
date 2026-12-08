/**
 * The Game Studio's live view (B732; ADR 0119 D1, ADR 0132 D10): practice players play a round of
 * the game on its own lowered files, headless in `@msm/sim` after each edit, and the round plays
 * back here: the scene from above (the floor, the beds, generators, shops and the lobby, the
 * players where they stand, faded when out), each player's hearts ("Alex 11"), the last line
 * ("Alex took a heart from Sam."), the round strip (the states in order with the time in each)
 * and **What it is made of**. A type with no practice round yet says so and still counts its
 * files.
 *
 * @packageDocumentation
 */

import type { Element, Project } from '@msm/core';
import type { Target } from '@msm/plugin-api';
import { Heart, Pause, Play, RotateCcw } from 'lucide-react';
import { useEffect, useId, useMemo, useState } from 'react';
import { Button } from '../../../components/ui/Button';
import { MoreOptions } from '../../../components/ui/MoreOptions';
import { useHub } from '../../../gamehub/tabs/shared/hub-context';
import { CHAT_COLOURS } from '../../../liveviews/data/lines/text-component';
import { LiveViewFrame } from '../../../liveviews/frame/LiveViewFrame';
import { listOf, objectOf, posOf, textOf } from '../games-model';
import { gameTypeWords, listWords, mechanicsOf } from './game-model';
import { MadeOf } from './MadeOf';
import {
  DOT_RADIUS,
  isRoundPlay,
  LABEL_SIZE,
  type RoundFrame,
  type RoundPlay,
  STATE_WORDS,
  sceneMarks,
  ticksWords,
} from './round-play';
import { useLiveRound } from './use-round';

/** How long each picture of the round shows while it plays. */
export const FRAME_MS = 350;

/** The scene's size in blocks (the test area's). */
const SCENE = 48;
/** About how wide a letter of a name is in the scene (round-play's estimate). */
const NAME_LETTER = 1.25;

function reducedMotion(): boolean {
  return globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
}

/** The places the scene draws: the floor's box and the game's named places. */
interface ScenePlaces {
  readonly floor: { x: number; z: number; w: number; d: number } | null;
  readonly marks: readonly { x: number; z: number; kind: 'bed' | 'generator' | 'shop' | 'lobby' }[];
}

function scenePlaces(game: Element, elements: readonly Element[]): ScenePlaces {
  const data = objectOf(game.data);
  const marks: { x: number; z: number; kind: 'bed' | 'generator' | 'shop' | 'lobby' }[] = [];
  let floor: ScenePlaces['floor'] = null;
  const lobby = objectOf(data.lobby);
  if (Array.isArray(lobby.spawn)) {
    const [x, , z] = posOf(lobby.spawn);
    marks.push({ x, z, kind: 'lobby' });
  }
  for (const mechanic of mechanicsOf(data)) {
    const m = mechanic.data;
    if (mechanic.type === 'floor') {
      const area = elements.find((one) => one.id === textOf(m.area));
      const box = objectOf(area?.data);
      const from = posOf(m.from ?? box.from);
      const to = posOf(m.to ?? box.to);
      floor = {
        x: Math.min(from[0], to[0]),
        z: Math.min(from[2], to[2]),
        w: Math.abs(to[0] - from[0]) + 1,
        d: Math.abs(to[2] - from[2]) + 1,
      };
    }
    for (const [list, key, kind] of [
      ['bases', 'bed', 'bed'],
      ['generators', 'at', 'generator'],
      ['shops', 'at', 'shop'],
    ] as const) {
      for (const one of listOf(m[list]).map(objectOf)) {
        const [x, , z] = posOf(one[key]);
        marks.push({ x, z, kind });
      }
    }
  }
  return { floor, marks };
}

const MARK_COLOURS = {
  bed: '#c0392b',
  generator: '#d4ac0d',
  shop: '#27ae60',
  lobby: '#7f8c8d',
} as const;

/** The scene from above at one picture. */
function Scene(props: { play: RoundPlay; frame: RoundFrame; places: ScenePlaces }) {
  const { corner } = props.play;
  const at = (x: number, z: number) => ({ x: x - corner.x, y: z - corner.z });
  const floor = props.places.floor;
  // B890: players standing together are spread so no dot or name covers another.
  const marks = sceneMarks(
    props.frame.players.map((player) => ({ name: player.name, ...at(player.x, player.z) })),
  );
  return (
    <svg
      viewBox={`0 0 ${SCENE} ${SCENE}`}
      // Sized to its panel (ADR 0143 D19): at least 19rem, so a name (LABEL_SIZE of 48) is drawn
      // at 12 pixels or more, and up to 26rem beside the round's words.
      className="aspect-square min-w-[19rem] max-w-[26rem] flex-[1_1_19rem] rounded bg-[#4a6b3a]"
      role="img"
      aria-label="The round from above"
      data-testid="game-round-scene"
    >
      {floor !== null && (
        <rect
          x={floor.x - corner.x}
          y={floor.z - corner.z}
          width={floor.w}
          height={floor.d}
          fill="#f4f6f7"
          opacity={0.85}
        />
      )}
      {props.places.marks.map((mark, n) => {
        const p = at(mark.x, mark.z);
        return (
          <rect key={n} x={p.x} y={p.y} width={1.4} height={1.4} fill={MARK_COLOURS[mark.kind]} />
        );
      })}
      {/* Right to left (B1056): a name, drawn right of its dot, paints over the dot beside it. */}
      {props.frame.players
        .map((player, n) => ({ player, mark: marks[n] }))
        .sort((a, b) => (b.mark?.x ?? 0) - (a.mark?.x ?? 0))
        .map(({ player, mark }) => {
          if (mark === undefined) return null;
          const colour = (player.colour !== null && CHAT_COLOURS[player.colour]) || '#f1c40f';
          // A name that would run past the scene's right edge goes on the dot's left (B1056).
          const flip = mark.labelX + player.name.length * NAME_LETTER > SCENE;
          return (
            <g
              key={player.name}
              opacity={player.out ? 0.35 : 1}
              data-testid="game-round-player-dot"
            >
              <circle
                cx={mark.x}
                cy={mark.y}
                r={DOT_RADIUS}
                fill={colour}
                stroke="#000"
                strokeWidth={0.2}
              />
              <text
                x={flip ? mark.x - DOT_RADIUS - 0.4 : mark.labelX}
                y={mark.labelY}
                textAnchor={flip ? 'end' : 'start'}
                fontSize={LABEL_SIZE}
                fill="#fff"
                stroke="#000"
                strokeWidth={0.35}
                paintOrder="stroke"
              >
                {player.name}
              </text>
            </g>
          );
        })}
    </svg>
  );
}

/** The live view; see the module comment. */
export function RoundView(props: { project: Project; game: Element; target: Target }) {
  const live = useLiveRound(props.project, props.game, props.target);
  const hub = useHub();
  const play = live.play !== null && isRoundPlay(live.play) ? live.play : null;
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const sliderId = useId();
  const places = useMemo(() => scenePlaces(props.game, live.elements), [props.game, live.elements]);
  const hasHearts = mechanicsOf(props.game.data).some((one) => one.type === 'hearts');

  // A new round plays from the start (the last picture with reduced motion).
  useEffect(() => {
    if (play === null) return;
    if (reducedMotion()) {
      setIndex(play.frames.length - 1);
      setPlaying(false);
    } else {
      setIndex(0);
      setPlaying(true);
    }
  }, [play]);

  useEffect(() => {
    if (!playing || play === null) return;
    const timer = setInterval(() => {
      setIndex((at) => {
        if (at + 1 >= play.frames.length) {
          setPlaying(false);
          return at;
        }
        return at + 1;
      });
    }, FRAME_MS);
    return () => clearInterval(timer);
  }, [playing, play]);

  const frame = play === null ? undefined : play.frames[Math.min(index, play.frames.length - 1)];
  const type = textOf(objectOf(props.game.data).type);
  return (
    <LiveViewFrame
      title="A round, played as you edit"
      fidelity="about_right"
      notes={[
        'Practice players play a short round on your game’s own files. Beds stand in for Minecraft’s own here; Try it reads them from your Minecraft folder.',
      ]}
      controls={
        play !== null && (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <Button
              data-testid="game-round-play"
              aria-pressed={playing}
              onClick={() => {
                if (!playing && index >= play.frames.length - 1) setIndex(0);
                setPlaying(!playing);
              }}
            >
              {playing ? <Pause size={14} aria-hidden /> : <Play size={14} aria-hidden />}
              {playing ? 'Pause' : 'Play'}
            </Button>
            <Button
              data-testid="game-round-again"
              onClick={() => {
                setIndex(0);
                setPlaying(true);
              }}
            >
              <RotateCcw size={14} aria-hidden />
              Play again
            </Button>
            <label htmlFor={sliderId} className="text-muted text-xs">
              Moment
            </label>
            <input
              id={sliderId}
              type="range"
              min={0}
              max={Math.max(0, play.frames.length - 1)}
              step={1}
              value={Math.min(index, play.frames.length - 1)}
              data-testid="game-round-slider"
              onChange={(event) => {
                setPlaying(false);
                setIndex(Number(event.target.value));
              }}
            />
            {hub.actions.onWatchRound !== undefined && (
              <Button data-testid="game-round-watch" onClick={hub.actions.onWatchRound}>
                Watch it in Try it
              </Button>
            )}
          </div>
        )
      }
    >
      <div className="flex flex-col gap-3" data-testid="game-round-view">
        {live.error !== null && (
          <div className="flex flex-col gap-1 text-sm" data-testid="game-round-failed">
            <p>The live view cannot play this game yet: fix the problems shown above.</p>
            <MoreOptions storageKey="game-round-failed">
              <p className="font-mono text-xs">{live.error}</p>
            </MoreOptions>
          </div>
        )}
        {live.play !== null && !isRoundPlay(live.play) && live.play.reason === 'no-script' && (
          <p className="text-sm" data-testid="game-round-no-script">
            Practice players do not play {gameTypeWords(type).name.toLowerCase()} rounds yet. Try it
            plays your game with you in it.
          </p>
        )}
        {live.play !== null && !isRoundPlay(live.play) && live.play.reason === 'failed' && (
          <div className="flex flex-col gap-1 text-sm" data-testid="game-round-failed">
            <p>The practice round stopped before it ended.</p>
            <MoreOptions storageKey="game-round-failed">
              <p className="font-mono text-xs">{live.play.message}</p>
            </MoreOptions>
          </div>
        )}
        {live.play === null && live.error === null && (
          <p className="text-muted text-sm" data-testid="game-round-waiting">
            Playing a round…
          </p>
        )}
        {play !== null && frame !== undefined && (
          <div className="flex flex-wrap gap-3">
            <Scene play={play} frame={frame} places={places} />
            <div className="flex min-w-48 flex-1 flex-col gap-2">
              <ol className="flex flex-wrap gap-1 text-xs" data-testid="game-round-strip">
                {play.strip.map((part, n) => (
                  <li
                    key={n}
                    className={`rounded px-1.5 py-0.5 ${
                      part.state === frame.state ? 'bg-accent/20' : 'bg-bg'
                    }`}
                    data-state={part.state}
                  >
                    {STATE_WORDS[part.state]} {ticksWords(part.ticks)}
                  </li>
                ))}
              </ol>
              <ul className="flex flex-col gap-0.5 text-sm" data-testid="game-round-players">
                {frame.players.map((player) => (
                  <li
                    key={player.name}
                    className={`flex items-center gap-1.5 ${player.out ? 'text-muted line-through' : ''}`}
                    data-testid="game-round-player"
                    data-name={player.name}
                  >
                    <Heart size={12} aria-hidden className="text-error" />
                    <span>
                      {player.name} {hasHearts ? player.hearts : player.health}
                    </span>
                    {player.out && <span className="text-xs no-underline">out</span>}
                  </li>
                ))}
              </ul>
              <p className="text-sm" data-testid="game-round-line">
                {frame.line ?? frame.caption ?? 'The players join.'}
              </p>
              {index >= play.frames.length - 1 && (
                <p className="text-muted text-xs" data-testid="game-round-result">
                  {play.won
                    ? play.winners.length === 0
                      ? 'The round ended.'
                      : `Won by ${listWords(play.winners)}.`
                    : 'The practice ran out before anyone won.'}
                </p>
              )}
              {index >= play.frames.length - 1 && play.leftChanged !== null && (
                <p className="text-muted text-xs" data-testid="game-round-handed-back">
                  {play.leftChanged.length === 0
                    ? 'Afterwards the world is handed back as it was.'
                    : `Left as the round made it: ${play.leftChanged.join(' and ')}.`}
                </p>
              )}
              <MoreOptions storageKey="game-round-lines">
                <ol className="flex flex-col gap-0.5 text-xs" data-testid="game-round-lines">
                  {play.lines.map((line, n) => (
                    <li key={n}>{line}</li>
                  ))}
                </ol>
              </MoreOptions>
            </div>
          </div>
        )}
        {live.files !== null && (
          <MadeOf
            files={live.files}
            elements={live.elements}
            projectElements={props.project.namespaces.flatMap((one) => one.elements)}
          />
        )}
      </div>
    </LiveViewFrame>
  );
}
