/**
 * **Hills** (ADR 0132 D2; the `hill` mechanic of batch 3, B884): the hill (an area), the score its
 * points are counted on and the points a second. Up to three hills that take turns, how long each
 * counts, who scores on a hill two stand on, and whether players or teams hold it are in More
 * options.
 *
 * Its live view draws the hills from above at a moment of the practice round you pick (the type's
 * round script played on the game's real lowered files, as the Round view plays it): a hill tinted
 * in its holder's colour, grey while it is contested, with the players on the field; and each
 * side's points rising towards the game's target.
 *
 * @packageDocumentation
 */

import type { JsonObject } from '@msm/plugin-api';
import { Plus } from 'lucide-react';
import { useId, useState } from 'react';
import { buttonClass } from '../../../components/ui/Button';
import { ChoiceField } from '../../entities/MobKindSection';
import { NumberField } from '../../structures/pickers';
import { Section } from '../../worldgen/parts';
import { AREA_KIND, listOf, OBJECTIVE_KIND, objectOf, TEAM_KIND, textOf } from '../games-model';
import { areaBoxes, drawColour } from './FlagSection';
import {
  At,
  type MechanicProps,
  mechanicPointer,
  mechanicSetter,
  OwnThingField,
  RemoveButton,
  TakeOut,
  useAskedFor,
} from './fields';
import { namesOf } from './game-model';
import type { RoundFrame, RoundPlay } from './round-play';
import { ticksWords } from './round-play';
import {
  type AboveBox,
  AboveView,
  aboveBox,
  type SectionRound,
  useSectionRound,
} from './section-round';

/** Whether the Game Studio offers the mechanic: `true` since B884. */
export const LISTED = true;

const F = 'mechanics[hill]';

/** The most hills a game has (the schema's bound). */
const MOST_HILLS = 3;

/** The colour of a contested hill. */
export const CONTESTED_GREY = '#8a8a8a';

/** The target of the game's `score_target` win on `points`, if it has one. */
export function scoreTarget(game: JsonObject, points: string): number | undefined {
  const round = objectOf(game.round);
  for (const one of listOf(round.win)) {
    const win = objectOf(one);
    if (textOf(win.type) === 'score_target' && textOf(win.objective) === points) {
      return typeof win.target === 'number' ? win.target : undefined;
    }
  }
  return undefined;
}

/** Who stands on a hill in a picture of the round: team names (or players), with their colours. */
export function onHill(
  frame: RoundFrame,
  box: AboveBox,
  byPlayers: boolean,
): { readonly who: string; readonly colour: string | null }[] {
  const out = new Map<string, string | null>();
  for (const player of frame.players) {
    if (player.out) continue;
    if (player.x < box.x || player.x >= box.x + box.w) continue;
    if (player.z < box.z || player.z >= box.z + box.d) continue;
    const who = byPlayers || player.team === null ? player.name : player.team;
    out.set(who, player.colour);
  }
  return [...out]
    .map(([who, colour]) => ({ who, colour }))
    .sort((a, b) => a.who.localeCompare(b.who));
}

/** The picture of a round at or just before `tick`. */
export function frameAt(play: RoundPlay, tick: number): RoundFrame | undefined {
  let found: RoundFrame | undefined;
  for (const frame of play.frames) {
    if (frame.tick > tick) break;
    found = frame;
  }
  return found;
}

/** The settings the live view reads. */
export interface HillRules {
  readonly pointsPerSecond: number;
  readonly everyone: boolean;
  readonly byPlayers: boolean;
  /** Seconds each hill counts before the next, when they take turns. */
  readonly moveSeconds: number | undefined;
}

/** The hill that counts `seconds` into the playing part of a round (every hill when none moves). */
export const countingHill = (seconds: number, count: number, move: number | undefined): number =>
  move === undefined || count < 2 ? -1 : Math.floor(seconds / move) % count;

/**
 * Each side's points at `tick` of the practice round, counted a second at a time from its pictures
 * as the game counts them: the only side on a hill scores; on a contested hill nobody does, or
 * everyone on it with **Everyone on it scores**.
 */
export function pointsAt(
  play: RoundPlay,
  hills: readonly (AboveBox | undefined)[],
  rules: HillRules,
  tick: number,
): Map<string, { points: number; colour: string | null }> {
  const out = new Map<string, { points: number; colour: string | null }>();
  const start = play.frames.find((frame) => frame.state === 'playing')?.tick;
  if (start === undefined) return out;
  for (let at = start + 20; at <= tick; at += 20) {
    const frame = frameAt(play, at);
    if (frame === undefined || frame.state !== 'playing') continue;
    const counting = countingHill((at - start) / 20 - 1, hills.length, rules.moveSeconds);
    hills.forEach((box, k) => {
      if (box === undefined || (counting >= 0 && counting !== k)) return;
      const on = onHill(frame, box, rules.byPlayers);
      if (on.length === 0 || (on.length > 1 && !rules.everyone)) return;
      for (const one of on) {
        const was = out.get(one.who);
        out.set(one.who, {
          points: (was?.points ?? 0) + rules.pointsPerSecond,
          colour: one.colour,
        });
      }
    });
  }
  return out;
}

/** A side's name in words: a team's scoreboard name to its last word ("demo.koth.red" to "Red"). */
export function sideWords(who: string, teamNames: ReadonlyMap<string, string>): string {
  for (const [id, name] of teamNames) {
    const path = id.slice(id.indexOf(':') + 1).replaceAll('/', '.');
    if (who === `${id.slice(0, id.indexOf(':'))}.${path}`) return name;
  }
  return who;
}

/** **Hills**. */
export function HillSection(props: MechanicProps) {
  const data = props.mechanic.data;
  const set = mechanicSetter(props);
  const { studio } = props.parts;
  const hills = listOf(data.hills).map(textOf);
  const points = textOf(data.points);
  const pointsPerSecond =
    typeof data.points_per_second === 'number' ? Math.max(1, data.points_per_second) : 1;
  const everyone = textOf(data.contested) === 'everyone';
  const byPlayers = textOf(data.by) === 'players';
  const moveSeconds =
    hills.length > 1 && typeof data.move_seconds === 'number' ? data.move_seconds : undefined;
  const areaNames = namesOf(studio.project, AREA_KIND);
  const teamNames = namesOf(studio.project, TEAM_KIND);
  const boxes = areaBoxes(studio.project);
  const target = scoreTarget(props.parts.game, points);
  const round = useSectionRound(studio.project, studio.element, studio.target);
  const askedForMore = useAskedFor(mechanicPointer(props, ['hills', 1]));
  const hillName = (k: number): string => {
    const id = hills[k] ?? '';
    return id === '' ? `Hill ${k + 1}` : (areaNames.get(id) ?? id.slice(id.indexOf(':') + 1));
  };
  const hillField = (k: number) => (
    <li key={k} className="flex flex-wrap items-end gap-2" data-testid="game-hill-entry">
      <OwnThingField
        parts={props.parts}
        kind={AREA_KIND}
        label={k === 0 ? 'The hill' : `Hill ${k + 1}, after the one before`}
        value={hills[k]}
        emptyLabel="Pick an area"
        testId={`game-hill-${k}`}
        onChange={(value) => set(['hills', k], value ?? '')}
      />
      {k > 0 && (
        <RemoveButton
          label="Remove this hill"
          testId={`game-hill-${k}-remove`}
          onClick={() => {
            set(['hills', k], undefined);
            if (hills.length <= 2) set(['move_seconds'], undefined);
          }}
        />
      )}
    </li>
  );
  const moreHills = (
    <At field={`${F}.hills ${F}.move_seconds`} pointer={mechanicPointer(props, ['hills', 1])}>
      <ol className="flex flex-col gap-2" data-testid="game-hill-more-hills">
        {hills.slice(1).map((_hill, n) => hillField(n + 1))}
      </ol>
      {hills.length < MOST_HILLS && (
        <button
          type="button"
          className={`${buttonClass} self-start`}
          data-testid="game-hill-add"
          onClick={() => {
            set(['hills', hills.length], '');
            if (moveSeconds === undefined) set(['move_seconds'], 60);
          }}
        >
          <Plus size={14} aria-hidden />
          Add a hill that takes its turn
        </button>
      )}
      {hills.length > 1 && (
        <NumberField
          label="Seconds each hill counts before the next one does"
          value={typeof data.move_seconds === 'number' ? data.move_seconds : 60}
          integer
          testId="game-hill-move"
          onCommit={(value) =>
            value !== undefined &&
            set(['move_seconds'], Math.min(600, Math.max(5, Math.round(value))), true)
          }
        />
      )}
    </At>
  );
  return (
    <Section
      title="Hills"
      testId="game-hill"
      why="Stand on the hill with nobody from another team to score; first to the target wins."
      more={
        <>
          {!askedForMore && moreHills}
          <At field={`${F}.contested`} pointer={mechanicPointer(props, ['contested'])}>
            <ChoiceField
              label="When two stand on a hill"
              value={everyone ? 'everyone' : 'nobody'}
              choices={['nobody', 'everyone']}
              labels={{ nobody: 'Nobody scores', everyone: 'Everyone on it scores' }}
              testId="game-hill-contested"
              onChange={(value) => set(['contested'], value ?? 'nobody')}
            />
          </At>
          <At field={`${F}.by`} pointer={mechanicPointer(props, ['by'])}>
            <ChoiceField
              label="A hill is held by"
              value={byPlayers ? 'players' : 'teams'}
              choices={['teams', 'players']}
              labels={{ teams: 'Teams', players: 'Each player alone' }}
              testId="game-hill-by"
              onChange={(value) => set(['by'], value ?? 'teams')}
            />
          </At>
          <TakeOut {...props} label="Take the hills out of this game" />
        </>
      }
    >
      <At field={`${F}.hills`} pointer={mechanicPointer(props, ['hills'])}>
        <ol className="flex flex-col gap-2" data-testid="game-hill-list">
          {hillField(0)}
        </ol>
      </At>
      {askedForMore && moreHills}
      <div className="flex flex-wrap items-end gap-3">
        <At field={`${F}.points`} pointer={mechanicPointer(props, ['points'])}>
          <OwnThingField
            parts={props.parts}
            kind={OBJECTIVE_KIND}
            label="Points are counted on"
            value={data.points}
            emptyLabel="Pick a score"
            testId="game-hill-points"
            onChange={(value) => set(['points'], value ?? '')}
          />
        </At>
        <At
          field={`${F}.points_per_second`}
          pointer={mechanicPointer(props, ['points_per_second'])}
        >
          <NumberField
            label="Points a second for holding it"
            value={pointsPerSecond}
            integer
            testId="game-hill-points-per-second"
            onCommit={(value) =>
              value !== undefined &&
              set(['points_per_second'], Math.min(100, Math.max(1, Math.round(value))), true)
            }
          />
        </At>
      </div>
      <HillLive
        hills={hills.map((id) => boxes.get(id))}
        names={hills.map((_id, k) => hillName(k))}
        rules={{ pointsPerSecond, everyone, byPlayers, moveSeconds }}
        target={target}
        teamNames={teamNames}
        round={round}
      />
    </Section>
  );
}

/** The live view: the hills from above at a moment of the practice round, and the points. */
function HillLive(props: {
  hills: readonly (AboveBox | undefined)[];
  names: readonly string[];
  rules: HillRules;
  target: number | undefined;
  teamNames: ReadonlyMap<string, string>;
  round: SectionRound | null;
}) {
  const timeId = useId();
  const [moment, setMoment] = useState<number | null>(null);
  const play = props.round?.kind === 'played' ? props.round.play : undefined;
  const end = play?.ticks ?? 0;
  const tick = Math.min(end, moment ?? end);
  const frame = play === undefined ? undefined : frameAt(play, tick);
  const start = play?.frames.find((one) => one.state === 'playing')?.tick;
  const counting =
    start === undefined || tick < start
      ? -1
      : countingHill(Math.floor((tick - start) / 20), props.hills.length, props.rules.moveSeconds);
  const scores = play === undefined ? new Map() : pointsAt(play, props.hills, props.rules, tick);
  const sides = [...scores].sort((a, b) => b[1].points - a[1].points);
  const most = Math.max(props.target ?? 0, ...sides.map(([, one]) => one.points), 1);
  const boxes = props.hills.filter((box): box is AboveBox => box !== undefined);
  const view = aboveBox(
    (frame?.players ?? []).map((one) => [one.x, one.z] as const),
    boxes,
  );
  const states = props.hills.map((box) => {
    if (box === undefined || frame === undefined) return { kind: 'empty' as const, on: [] };
    const on = onHill(frame, box, props.rules.byPlayers);
    if (on.length === 0) return { kind: 'empty' as const, on };
    if (on.length > 1) return { kind: 'contested' as const, on };
    return { kind: 'held' as const, on };
  });
  const said = (k: number): string => {
    const state = states[k];
    const name = props.names[k] ?? 'The hill';
    if (props.hills[k] === undefined) return `${name}: pick an area for it.`;
    if (counting >= 0 && counting !== k) return `${name} does not count now.`;
    if (state === undefined || state.kind === 'empty') return `${name}: nobody on it.`;
    const who = state.on.map((one) => sideWords(one.who, props.teamNames));
    if (state.kind === 'contested') {
      return `${name} is contested by ${who.join(' and ')}: ${props.rules.everyone ? 'everyone on it scores' : 'nobody scores'}.`;
    }
    return `${who[0]} holds ${name} and scores ${props.rules.pointsPerSecond} a second.`;
  };
  return (
    <div className="flex flex-col gap-1" data-testid="game-hill-live">
      <AboveView
        view={view}
        label="The hills from above at the moment picked: each tinted in its holder’s colour, grey while contested, with the players on the field."
        testId="game-hill-map"
      >
        {(dot) => (
          <>
            {props.hills.map((box, k) => {
              if (box === undefined) return null;
              const state = states[k] ?? { kind: 'empty', on: [] };
              const fill =
                state.kind === 'held'
                  ? drawColour(state.on[0]?.colour)
                  : state.kind === 'contested'
                    ? CONTESTED_GREY
                    : '#c8c2b0';
              return (
                <rect
                  key={k}
                  x={box.x}
                  y={box.z}
                  width={box.w}
                  height={box.d}
                  fill={fill}
                  stroke="#2c2c2c"
                  strokeWidth={dot / 4}
                  strokeDasharray={counting >= 0 && counting !== k ? `${dot} ${dot}` : undefined}
                  opacity={0.85}
                  data-testid="game-hill-tile"
                  data-state={state.kind}
                  data-fill={fill}
                />
              );
            })}
            {(frame?.players ?? [])
              .filter((one) => !one.out)
              .map((one) => (
                <circle
                  key={one.name}
                  cx={one.x}
                  cy={one.z}
                  r={dot}
                  fill={drawColour(one.colour)}
                  stroke="#000"
                  strokeWidth={dot / 5}
                  data-testid="game-hill-player"
                />
              ))}
          </>
        )}
      </AboveView>
      {play !== undefined && (
        <div className="flex flex-col gap-0.5 text-xs">
          <label htmlFor={timeId} className="text-muted">
            The practice round at {ticksWords(tick)}
          </label>
          <input
            id={timeId}
            type="range"
            min={0}
            max={end}
            step={10}
            value={tick}
            className="w-full max-w-64"
            data-testid="game-hill-moment"
            onChange={(event) => setMoment(Number(event.target.value))}
          />
        </div>
      )}
      <ul className="text-xs" data-testid="game-hill-states">
        {props.hills.map((_box, k) => (
          <li key={k} data-testid="game-hill-state">
            {said(k)}
          </li>
        ))}
      </ul>
      <ul className="flex flex-col gap-1 text-xs" data-testid="game-hill-scores">
        {props.round === null && <li className="text-muted">Playing a round…</li>}
        {props.round?.kind === 'none' && <li className="text-muted">{props.round.message}</li>}
        {play !== undefined && sides.length === 0 && (
          <li className="text-muted">Nobody has scored yet at this moment.</li>
        )}
        {sides.map(([who, one]) => (
          <li key={who} className="flex items-center gap-2" data-testid="game-hill-score">
            <span className="w-16 truncate">{sideWords(who, props.teamNames)}</span>
            <svg viewBox="0 0 100 6" className="h-2 w-40" aria-hidden>
              <rect x={0} y={0} width={100} height={6} fill="#2c3440" />
              <rect
                x={0}
                y={0}
                width={(Math.min(one.points, most) / most) * 100}
                height={6}
                fill={drawColour(one.colour)}
              />
            </svg>
            <span data-testid="game-hill-score-points">
              {props.target === undefined ? one.points : Math.min(one.points, props.target)}
              {props.target === undefined ? '' : ` of ${props.target}`}
            </span>
          </li>
        ))}
      </ul>
      <p className="text-xs" data-testid="game-hill-words">
        {hillWords(props.rules, props.hills.length, props.target)}
      </p>
    </div>
  );
}

/** The section's sentence: how a hill scores, in plain words. */
export function hillWords(rules: HillRules, count: number, target: number | undefined): string {
  const side = rules.byPlayers ? 'player' : 'team';
  const points = `${rules.pointsPerSecond} ${rules.pointsPerSecond === 1 ? 'point' : 'points'}`;
  const parts = [
    `Each second the only ${side} on ${count > 1 ? 'the hill that counts' : 'the hill'} scores ${points}`,
    rules.everyone
      ? `; when more than one ${side} stands on it, each of them scores.`
      : `; while two ${side}s stand on it, nobody scores.`,
  ];
  if (count > 1 && rules.moveSeconds !== undefined) {
    parts.push(` The ${count} hills take turns, ${rules.moveSeconds} seconds each.`);
  }
  if (target !== undefined) parts.push(` The first ${side} to ${target} wins.`);
  return parts.join('');
}
