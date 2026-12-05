/**
 * **Flags** (ADR 0132 D2; the `flag` mechanic of batch 3, B884): each team's flag, where its
 * banner stands at home and the team's base; the objective the captures are counted on; how long a
 * dropped flag lies before it goes home. Whether the carrier wears the banner and glows, whether a
 * teammate's touch sends a dropped flag home and whether a capture needs the team's own flag at
 * home are in More options.
 *
 * Its live view draws the bases and the flags from above at a moment of the practice round you
 * pick (the type's round script played on the game's real lowered files, as the Round view plays
 * it): a flag at home on its base, on its carrier as they run, or lying where its carrier fell with
 * the seconds before it goes home; and each capture of the round as a line.
 *
 * @packageDocumentation
 */

import type { Project } from '@msm/core';
import { Plus } from 'lucide-react';
import { useId, useState } from 'react';
import { buttonClass } from '../../../components/ui/Button';
import { CHAT_COLOURS } from '../../../liveviews/data/lines/text-component';
import { CheckField } from '../../blocks-items/parts';
import { NumberField } from '../../structures/pickers';
import { Section } from '../../worldgen/parts';
import {
  AREA_KIND,
  elementsOf,
  listOf,
  OBJECTIVE_KIND,
  objectOf,
  posOf,
  TEAM_KIND,
  textOf,
} from '../games-model';
import {
  At,
  type MechanicProps,
  mechanicPointer,
  mechanicSetter,
  OwnThingField,
  PlaceField,
  RemoveButton,
  TakeOut,
} from './fields';
import { namesOf } from './game-model';
import type { RoundPlay } from './round-play';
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

const F = 'mechanics[flag]';

/** The fewest and most flags a game has (the schema's bounds). */
const FEWEST_FLAGS = 2;
const MOST_FLAGS = 8;

/** A dropped flag's wait when the data has none (the schema's default in the Studio). */
const DEFAULT_HOME_AFTER = 15;

/** One flag of the section. */
interface FlagRow {
  readonly team: string;
  readonly at: readonly [number, number, number];
  readonly base: string;
}

/** A box from above of a project's area, by id. */
export function areaBoxes(project: Project): Map<string, AboveBox> {
  const out = new Map<string, AboveBox>();
  for (const area of elementsOf(project, AREA_KIND)) {
    const data = objectOf(area.data);
    const [x0, , z0] = posOf(data.from);
    const [x1, , z1] = posOf(data.to);
    out.set(area.id as string, {
      x: Math.min(x0, x1),
      z: Math.min(z0, z1),
      w: Math.abs(x1 - x0) + 1,
      d: Math.abs(z1 - z0) + 1,
    });
  }
  return out;
}

/** The chat colours of a project's teams, by id. */
export function teamColours(project: Project): Map<string, string> {
  return new Map(
    elementsOf(project, TEAM_KIND).map((team) => [
      team.id as string,
      textOf(objectOf(team.data).colour) || 'white',
    ]),
  );
}

/** A chat colour as a colour to draw with (white for none). */
export const drawColour = (colour: string | null | undefined): string =>
  (colour != null && CHAT_COLOURS[colour]) || '#f4f4f4';

/** The tick of each line of a round: when the first picture that heard it (or a later line) was taken. */
export function lineTicks(play: RoundPlay): number[] {
  const ticks: number[] = play.lines.map(() => play.ticks);
  let from = 0;
  let last: string | undefined;
  for (const frame of play.frames) {
    // A frame keeps the last line heard until another is said, so only a change is a new line
    // (else a later frame still showing "Alex took the blue flag." would match the next take).
    if (frame.line === undefined || frame.line === last) continue;
    last = frame.line;
    const at = play.lines.indexOf(frame.line, from);
    if (at < 0) continue;
    for (let k = from; k <= at; k += 1) ticks[k] = Math.min(ticks[k] as number, frame.tick);
    from = at + 1;
  }
  return ticks;
}

/** What happened to a flag in a round, in order. */
export type FlagEvent =
  | {
      readonly kind: 'took' | 'dropped' | 'captured';
      readonly flag: number;
      readonly who: string;
      readonly tick: number;
    }
  | { readonly kind: 'home'; readonly flag: number; readonly tick: number };

const TOOK = /^(.+) took the (.+) flag\.$/i;
const DROPPED = /^(.+) dropped the (.+) flag\.$/i;
const CAPTURED = /^(.+) captured the (.+) flag\.$/i;
const HOME = /^The (.+) flag is (?:back at its base|home)\.$/i;

/**
 * The flags' events of a round, read from its lines (the game says each, and Try it says it once
 * more in its own words: the second is left out), `words` the flags' team names in order.
 */
export function flagEvents(play: RoundPlay, words: readonly string[]): FlagEvent[] {
  const ticks = lineTicks(play);
  const index = (name: string): number =>
    words.findIndex((one) => one.toLowerCase() === name.toLowerCase());
  const out: FlagEvent[] = [];
  play.lines.forEach((line, n) => {
    const tick = ticks[n] as number;
    let event: FlagEvent | undefined;
    const home = HOME.exec(line);
    if (home !== null) event = { kind: 'home', flag: index(home[1] as string), tick };
    for (const [kind, pattern] of [
      ['took', TOOK],
      ['dropped', DROPPED],
      ['captured', CAPTURED],
    ] as const) {
      const found = pattern.exec(line);
      if (found !== null && event === undefined) {
        event = { kind, flag: index(found[2] as string), who: found[1] as string, tick };
      }
    }
    if (event === undefined || event.flag < 0) return;
    const last = out.at(-1);
    const same =
      last !== undefined &&
      last.kind === event.kind &&
      last.flag === event.flag &&
      ('who' in last ? last.who : '') === ('who' in event ? event.who : '');
    if (!same) out.push(event);
  });
  return out;
}

/** Where a flag is at a tick of the round. */
export type FlagState =
  | { readonly kind: 'home' }
  | { readonly kind: 'carried'; readonly who: string; readonly x: number; readonly z: number }
  | {
      readonly kind: 'dropped';
      readonly x: number;
      readonly z: number;
      /** Seconds before it goes home by itself. */
      readonly left: number;
    };

/** Each flag's state at `tick` of a played round. */
export function flagStates(
  play: RoundPlay,
  events: readonly FlagEvent[],
  count: number,
  tick: number,
  homeAfter: number,
): FlagState[] {
  const at = (who: string, when: number): { x: number; z: number } | undefined => {
    let found: { x: number; z: number } | undefined;
    for (const frame of play.frames) {
      if (frame.tick > when) break;
      const player = frame.players.find((one) => one.name === who);
      if (player !== undefined) found = { x: player.x, z: player.z };
    }
    return found;
  };
  return Array.from({ length: count }, (_, flag): FlagState => {
    let state: FlagState = { kind: 'home' };
    let carrier = '';
    for (const event of events) {
      if (event.flag !== flag || event.tick > tick) continue;
      if (event.kind === 'took') carrier = event.who;
      else if (event.kind === 'dropped') {
        const where = at(event.who, event.tick);
        const left = Math.max(0, Math.ceil(homeAfter - (tick - event.tick) / 20));
        state = where === undefined ? { kind: 'home' } : { kind: 'dropped', ...where, left };
        carrier = '';
        continue;
      } else carrier = '';
      state = { kind: 'home' };
    }
    if (carrier !== '') {
      const where = at(carrier, tick);
      if (where !== undefined) return { kind: 'carried', who: carrier, ...where };
    }
    return state;
  });
}

/** **Flags**. */
export function FlagSection(props: MechanicProps) {
  const data = props.mechanic.data;
  const set = mechanicSetter(props);
  const { studio } = props.parts;
  const flags = listOf(data.flags).map((one): FlagRow => {
    const flag = objectOf(one);
    return { team: textOf(flag.team), at: posOf(flag.at), base: textOf(flag.base) };
  });
  const teamNames = namesOf(studio.project, TEAM_KIND);
  const colours = teamColours(studio.project);
  const boxes = areaBoxes(studio.project);
  const homeAfter =
    typeof data.home_after_seconds === 'number' ? data.home_after_seconds : DEFAULT_HOME_AFTER;
  const worn = data.worn !== false;
  const glows = data.glows !== false;
  const teammateReturns = data.teammate_returns !== false;
  const needsHome = data.needs_own_flag_home !== false;
  const whose = (team: string): string =>
    team === '' ? 'A team' : (teamNames.get(team) ?? team.slice(team.lastIndexOf('/') + 1));
  const at = ['mechanics', props.mechanic.index, 'flags'] as const;
  const round = useSectionRound(studio.project, studio.element, studio.target);
  return (
    <Section
      title="Flags"
      testId="game-flag"
      why="Each team guards its flag; walk into another team’s base to take theirs, then carry it to your own."
      more={
        <>
          <At field={`${F}.worn`}>
            <CheckField
              label="The carrier wears the flag’s banner on their head"
              checked={worn}
              testId="game-flag-worn"
              onChange={(checked) => set(['worn'], checked)}
            />
          </At>
          <At field={`${F}.glows`}>
            <CheckField
              label="The carrier glows, so everyone sees them through walls"
              checked={glows}
              testId="game-flag-glows"
              onChange={(checked) => set(['glows'], checked)}
            />
          </At>
          <At field={`${F}.teammate_returns`}>
            <CheckField
              label="A teammate who touches a dropped flag sends it home at once"
              checked={teammateReturns}
              testId="game-flag-teammate-returns"
              onChange={(checked) => set(['teammate_returns'], checked)}
            />
          </At>
          <At field={`${F}.needs_own_flag_home`}>
            <CheckField
              label="A capture counts only while the team’s own flag is at home"
              checked={needsHome}
              testId="game-flag-needs-home"
              onChange={(checked) => set(['needs_own_flag_home'], checked)}
            />
          </At>
          <TakeOut {...props} label="Take the flags out of this game" />
        </>
      }
    >
      <ol className="flex flex-col gap-3" data-testid="game-flag-list">
        {flags.map((flag, k) => {
          const name = whose(flag.team);
          return (
            <li
              key={k}
              className="flex flex-col gap-2 rounded border border-border p-2"
              data-pointer={mechanicPointer(props, ['flags', k])}
              data-testid="game-flag-entry"
            >
              <At field={`${F}.flags[].team`}>
                <OwnThingField
                  parts={props.parts}
                  kind={TEAM_KIND}
                  label="Team"
                  value={flag.team}
                  emptyLabel="Pick a team"
                  testId={`game-flag-${k}-team`}
                  onChange={(value) => set(['flags', k, 'team'], value ?? '')}
                />
              </At>
              <PlaceField
                parts={props.parts}
                label={`Where ${name === 'A team' ? 'its' : `${name}’s`} flag stands`}
                path={[...at, k, 'at']}
                field={`${F}.flags[].at`}
                testId={`game-flag-${k}-at`}
              />
              <At field={`${F}.flags[].base`}>
                <OwnThingField
                  parts={props.parts}
                  kind={AREA_KIND}
                  label={`${name === 'A team' ? 'Its' : `${name}’s`} base: walk in to take the flag, or carry one here to capture it`}
                  value={flag.base}
                  emptyLabel="Pick an area"
                  testId={`game-flag-${k}-base`}
                  onChange={(value) => set(['flags', k, 'base'], value ?? '')}
                />
              </At>
              {flags.length > FEWEST_FLAGS && (
                <RemoveButton
                  label="Remove this flag"
                  testId={`game-flag-${k}-remove`}
                  onClick={() => set(['flags', k], undefined)}
                />
              )}
            </li>
          );
        })}
      </ol>
      {flags.length < MOST_FLAGS && (
        <button
          type="button"
          className={`${buttonClass} self-start`}
          data-testid="game-flag-add"
          onClick={() =>
            set(['flags', flags.length], {
              team: '',
              at: [flags.length * 20, 64, 0],
              base: '',
            })
          }
        >
          <Plus size={14} aria-hidden />
          Add a flag
        </button>
      )}
      <div className="flex flex-wrap items-end gap-3">
        <At field={`${F}.captures`} pointer={mechanicPointer(props, ['captures'])}>
          <OwnThingField
            parts={props.parts}
            kind={OBJECTIVE_KIND}
            label="Captures are counted on"
            value={data.captures}
            emptyLabel="Pick a score"
            testId="game-flag-captures"
            onChange={(value) => set(['captures'], value ?? '')}
          />
        </At>
        <At
          field={`${F}.home_after_seconds`}
          pointer={mechanicPointer(props, ['home_after_seconds'])}
        >
          <NumberField
            label="Seconds a dropped flag lies before it goes home"
            value={homeAfter}
            integer
            testId="game-flag-home-after"
            onCommit={(value) =>
              value !== undefined &&
              set(['home_after_seconds'], Math.min(300, Math.max(1, Math.round(value))), true)
            }
          />
        </At>
      </div>
      <FlagLive
        flags={flags}
        names={flags.map((flag) => whose(flag.team))}
        colours={flags.map((flag) => colours.get(flag.team))}
        boxes={flags.map((flag) => boxes.get(flag.base))}
        homeAfter={homeAfter}
        round={round}
        rules={{ worn, glows, teammateReturns, needsHome }}
      />
    </Section>
  );
}

/** The live view: the bases and flags from above at a moment of the practice round. */
function FlagLive(props: {
  flags: readonly FlagRow[];
  names: readonly string[];
  colours: readonly (string | undefined)[];
  boxes: readonly (AboveBox | undefined)[];
  homeAfter: number;
  round: SectionRound | null;
  rules: { worn: boolean; glows: boolean; teammateReturns: boolean; needsHome: boolean };
}) {
  const timeId = useId();
  const [moment, setMoment] = useState<number | null>(null);
  const play = props.round?.kind === 'played' ? props.round.play : undefined;
  const events = play === undefined ? [] : flagEvents(play, props.names);
  const end = play?.ticks ?? 0;
  // The picture starts at the round's first drop, if any, else its first take: the moments to see.
  const first =
    events.find((one) => one.kind === 'dropped') ?? events.find((one) => one.kind === 'took');
  const tick = Math.min(end, moment ?? (first === undefined ? end : first.tick + 10));
  const states =
    play === undefined
      ? props.flags.map((): FlagState => ({ kind: 'home' }))
      : flagStates(play, events, props.flags.length, tick, props.homeAfter);
  const view = aboveBox(
    props.flags.map((flag) => [flag.at[0], flag.at[2]] as const),
    props.boxes.filter((box): box is AboveBox => box !== undefined),
  );
  const captures = events.filter((one) => one.kind === 'captured');
  const { worn, glows } = props.rules;
  const shows =
    worn && glows
      ? ' (you wear its banner and glow)'
      : worn
        ? ' (you wear its banner)'
        : glows
          ? ' (you glow)'
          : '';
  const said = (state: FlagState, k: number): string => {
    const flag = `${props.names[k]}’s flag`;
    if (state.kind === 'carried') return `${state.who} carries ${flag}`;
    if (state.kind === 'dropped') {
      return `${flag} lies where its carrier fell; it goes home in ${state.left} s${props.rules.teammateReturns ? ' or when one of its team touches it' : ''}`;
    }
    return `${flag} is at home`;
  };
  return (
    <div className="flex flex-col gap-1" data-testid="game-flag-live">
      <AboveView
        view={view}
        label="The bases and flags from above at the moment picked: each flag at home, on its carrier or lying where its carrier fell."
        testId="game-flag-map"
      >
        {(dot) => (
          <>
            {props.boxes.map((box, k) =>
              box === undefined ? null : (
                <rect
                  key={`base-${k}`}
                  x={box.x}
                  y={box.z}
                  width={box.w}
                  height={box.d}
                  fill={drawColour(props.colours[k])}
                  opacity={0.45}
                  data-testid="game-flag-base"
                />
              ),
            )}
            {props.flags.map((flag, k) => {
              const state = states[k] ?? { kind: 'home' };
              const x = state.kind === 'home' ? flag.at[0] + 0.5 : state.x;
              const z = state.kind === 'home' ? flag.at[2] + 0.5 : state.z;
              const colour = drawColour(props.colours[k]);
              return (
                <g key={`flag-${k}`} data-testid="game-flag-flag" data-state={state.kind}>
                  <line
                    x1={x}
                    y1={z + dot}
                    x2={x}
                    y2={z - dot * 2}
                    stroke="#3b2a1a"
                    strokeWidth={dot / 3}
                  />
                  <rect
                    x={x}
                    y={z - dot * 2}
                    width={dot * 1.6}
                    height={dot * 1.2}
                    fill={colour}
                    stroke="#000"
                    strokeWidth={dot / 6}
                  />
                  {state.kind === 'carried' && (
                    <circle
                      cx={x}
                      cy={z + dot}
                      r={dot * 0.8}
                      fill={props.rules.glows ? '#fff7c2' : '#f1c40f'}
                      stroke="#000"
                      strokeWidth={dot / 6}
                      data-testid="game-flag-carrier"
                    />
                  )}
                  {state.kind === 'dropped' && (
                    <text
                      x={x + dot * 2}
                      y={z}
                      fontSize={dot * 2}
                      fill="#fff"
                      data-testid="game-flag-seconds"
                    >
                      {state.left}
                    </text>
                  )}
                </g>
              );
            })}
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
            data-testid="game-flag-moment"
            onChange={(event) => setMoment(Number(event.target.value))}
          />
        </div>
      )}
      <ul className="text-xs" data-testid="game-flag-states">
        {states.map((state, k) => (
          <li key={k} data-testid="game-flag-state">
            {said(state, k)}.
          </li>
        ))}
      </ul>
      <p className="text-xs" data-testid="game-flag-words">
        {`Walk into another team’s base to take its flag${shows}, and carry it to your own base to capture it${props.rules.needsHome ? ' while your own flag is at home' : ''}. A carrier who dies drops it where they fell.`}
      </p>
      <ol className="text-xs" data-testid="game-flag-captures-lines">
        {props.round === null && <li className="text-muted">Playing a round…</li>}
        {props.round?.kind === 'none' && <li className="text-muted">{props.round.message}</li>}
        {play !== undefined && captures.length === 0 && (
          <li className="text-muted">No flag was captured in the practice round.</li>
        )}
        {captures.map((one, n) => (
          <li key={n} data-testid="game-flag-capture">
            {`${ticksWords(one.tick)}: ${'who' in one ? one.who : ''} captured ${props.names[one.flag]}’s flag.`}
          </li>
        ))}
      </ol>
    </div>
  );
}
