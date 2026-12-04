/**
 * **Disguises** (ADR 0132 D2; the `disguise` mechanic, B748, the spike's K22): who hides, what
 * they look like (a block, or a mob), how a seeker finds them and what happens to a hider who is
 * found. It plays without mods: each hider is made invisible with nothing in their hands or
 * armour, and a block display (or a mob that can be hit) and an interaction follow them; the
 * section says that a true disguise needs MSM's mod.
 *
 * Its live view plays a round of the game (`section-round.ts`): the players from above where they
 * hid, each hider drawn as their block or mob with a ring only the Studio shows (in the game they
 * are invisible), each find as a line from the seeker to the hider, and the round strip with the
 * seekers' hold (the head start) and each find on it.
 *
 * @packageDocumentation
 */

import { useMemo } from 'react';
import { CheckField } from '../../blocks-items/parts';
import { ChoiceField } from '../../entities/MobKindSection';
import { Section } from '../../worldgen/parts';
import { textOf } from '../games-model';
import {
  At,
  ItemField,
  type MechanicProps,
  mechanicPointer,
  mechanicSetter,
  RawField,
  RoleField,
  TakeOut,
} from './fields';
import { mechanicsOf } from './game-model';
import type { RoundFrame, RoundPlay } from './round-play';
import {
  AboveView,
  aboveBox,
  lookColour,
  type SectionRound,
  thingWords,
  useSectionRound,
} from './section-round';

/** Whether the Game Studio offers the mechanic: `true` since B748. */
export const LISTED = true;

const F = 'mechanics[disguise]';

/** The ways a hider is found, with their words. */
export const FOUND_BY_LABELS = Object.freeze({
  hit: 'A seeker hits the disguise',
  use: 'A seeker clicks the disguise',
  arrow: 'A seeker’s arrow hits the hider',
  body_hit: 'A seeker hits the hider',
} as const);

type FoundBy = keyof typeof FOUND_BY_LABELS;

const LOOK_LABELS = { block: 'A block', mob: 'A mob' };
const WHEN_FOUND_LABELS = { seeker: 'Seeks too', out: 'Is out' };

/** One find in a played round: who was found, by whom, when and where. */
export interface Find {
  readonly hider: string;
  readonly seeker: string | undefined;
  readonly tick: number;
  readonly from: readonly [number, number] | undefined;
  readonly to: readonly [number, number];
}

/** The hiders of a played round: the players told they are in disguise. */
export function hidersOf(play: RoundPlay): string[] {
  const out: string[] = [];
  for (const line of play.lines) {
    const found = /^To (.+): You are in disguise/.exec(line);
    if (found?.[1] !== undefined && !out.includes(found[1])) out.push(found[1]);
  }
  return out;
}

/**
 * The finds of a played round: a hider is found when the round's lines say so; the picture
 * where their team first changes after the round started is when. The seeker who found them is
 * the player the round says hit or shot them, or hit, used or shot something just before; else
 * the nearest other player then.
 */
export function findsOf(play: RoundPlay): Find[] {
  const found = play.lines.flatMap((line, n) => {
    const match = /^(.+) was found!$/.exec(line);
    return match?.[1] === undefined ? [] : [{ hider: match[1], n }];
  });
  /** Who the round says found `hider`, whose found line is line `n`. */
  const finder = (hider: string, n: number): string | undefined => {
    for (const line of play.lines) {
      const match = /^(.+) (?:hit|shot) (.+)\.$/.exec(line);
      if (match?.[2] === hider && match[1] !== undefined) return match[1];
    }
    for (let k = n - 1; k >= 0; k -= 1) {
      const line = play.lines[k] ?? '';
      if (/ was found!$/.test(line)) break;
      const match = /^(.+) (?:hit|used|shot) the .+\.$/.exec(line);
      if (match?.[1] !== undefined) return match[1];
    }
    return undefined;
  };
  const start = play.frames.find((frame) => frame.state === 'playing');
  return found.map(({ hider, n }): Find => {
    const team = start?.players.find((one) => one.name === hider)?.team ?? null;
    const at =
      play.frames.find(
        (frame) =>
          frame.state !== 'waiting' &&
          frame.tick >= (start?.tick ?? 0) &&
          frame.players.some((one) => one.name === hider && one.team !== team),
      ) ?? play.frames.at(-1);
    const self = at?.players.find((one) => one.name === hider);
    const to: [number, number] = [self?.x ?? 0, self?.z ?? 0];
    const named = finder(hider, n);
    const nearest = at?.players
      .filter((one) => one.name !== hider && (named === undefined || one.name === named))
      .map((one) => ({ one, d: Math.hypot(one.x - to[0], one.z - to[1]) }))
      .sort((a, b) => a.d - b.d)[0]?.one;
    return {
      hider,
      seeker: named ?? nearest?.name,
      tick: at?.tick ?? 0,
      from: nearest === undefined ? undefined : [nearest.x, nearest.z],
      to,
    };
  });
}

/** The picture the view draws: the last one before the first find (everyone hidden). */
function hidingFrame(play: RoundPlay, finds: readonly Find[]): RoundFrame | undefined {
  const first = finds[0]?.tick ?? Number.POSITIVE_INFINITY;
  const before = play.frames.filter((frame) => frame.state === 'playing' && frame.tick < first);
  return before.at(-1) ?? play.frames.at(-1);
}

/** The round strip of the view: the countdown, the seekers' hold, the seeking, and the finds. */
function HoldStrip(props: { play: RoundPlay; hold: number; finds: readonly Find[] }) {
  const { play, hold, finds } = props;
  const countdown = play.strip.find((part) => part.state === 'countdown')?.ticks ?? 0;
  const playing = play.strip.find((part) => part.state === 'playing')?.ticks ?? 0;
  const start = play.frames.find((frame) => frame.state === 'playing')?.tick ?? 0;
  const held = Math.min(playing, hold * 20);
  const total = Math.max(1, countdown + playing);
  const width = (ticks: number) => `${(100 * ticks) / total}%`;
  return (
    <div className="flex flex-col gap-1" data-testid="game-disguise-strip">
      <div className="relative flex h-5 w-full overflow-hidden rounded border border-border text-[10px]">
        {countdown > 0 && (
          <div className="bg-bg px-1" style={{ width: width(countdown) }} data-part="countdown">
            Countdown
          </div>
        )}
        {held > 0 && (
          <div
            className="bg-warning/30 px-1"
            style={{ width: width(held) }}
            data-testid="game-disguise-hold"
            data-part="hold"
          >
            Seekers wait
          </div>
        )}
        <div className="flex-1 bg-accent/20 px-1" data-part="seeking">
          Seeking
        </div>
        {finds.map((find) => (
          <span
            key={find.hider}
            className="absolute top-0 h-full w-0.5 bg-error"
            style={{ left: width(countdown + Math.max(0, find.tick - start)) }}
            title={`${find.hider} found`}
            data-testid="game-disguise-strip-find"
          />
        ))}
      </div>
      <p className="text-muted text-xs">
        {held > 0
          ? `The seekers wait ${Math.round(held / 20)} s while the hiders get away.`
          : 'The seekers can move as soon as the round starts.'}
      </p>
    </div>
  );
}

/** The live view: the hiders from above, the finds, and the strip. */
function DisguiseView(props: {
  round: SectionRound | null;
  look: string;
  mob: boolean;
  hold: number;
}) {
  const { round } = props;
  const play = round?.kind === 'played' ? round.play : undefined;
  const drawn = useMemo(() => {
    if (play === undefined) return undefined;
    const hiders = hidersOf(play);
    const finds = findsOf(play);
    const frame = hidingFrame(play, finds);
    const points = [
      ...(frame?.players.map((one) => [one.x, one.z] as const) ?? []),
      ...finds.flatMap((find) => [find.to, ...(find.from === undefined ? [] : [find.from])]),
    ];
    return { hiders, finds, frame, view: aboveBox(points) };
  }, [play]);
  const colour = lookColour(props.look);
  return (
    <div className="flex flex-col gap-2" data-testid="game-disguise-live">
      {round === null && (
        <p className="text-muted text-sm" data-testid="game-disguise-waiting">
          Playing a round…
        </p>
      )}
      {round?.kind === 'none' && (
        <p className="text-muted text-sm" data-testid="game-disguise-no-round">
          No practice round to show: {round.message}
        </p>
      )}
      {play !== undefined && drawn !== undefined && (
        <>
          <div className="flex flex-wrap items-start gap-3">
            <AboveView
              view={drawn.view}
              label="The hiders from above, and who found them"
              testId="game-disguise-map"
            >
              {(dot) => (
                <>
                  {drawn.frame?.players.map((player) => {
                    const hider = drawn.hiders.includes(player.name);
                    const cx = player.x;
                    const cy = player.z;
                    return hider ? (
                      <g
                        key={player.name}
                        data-testid="game-disguise-hider"
                        data-name={player.name}
                      >
                        {props.mob ? (
                          <circle cx={cx} cy={cy} r={dot * 0.9} fill={colour} stroke="#1c1c1c" />
                        ) : (
                          <rect
                            x={cx - dot * 0.8}
                            y={cy - dot * 0.8}
                            width={dot * 1.6}
                            height={dot * 1.6}
                            fill={colour}
                            stroke="#1c1c1c"
                            strokeWidth={dot / 6}
                          />
                        )}
                        <circle
                          cx={cx}
                          cy={cy}
                          r={dot * 1.6}
                          fill="none"
                          stroke="#f4d03f"
                          strokeWidth={dot / 4}
                          strokeDasharray={`${dot / 2} ${dot / 3}`}
                          data-testid="game-disguise-ring"
                        />
                      </g>
                    ) : (
                      <circle
                        key={player.name}
                        cx={cx}
                        cy={cy}
                        r={dot * 0.7}
                        fill={player.colour === 'red' ? '#c0392b' : '#2c3e50'}
                        stroke="#f8f8f8"
                        strokeWidth={dot / 6}
                        data-testid="game-disguise-seeker"
                        data-name={player.name}
                      />
                    );
                  })}
                  {drawn.finds.map((find) =>
                    find.from === undefined ? null : (
                      <line
                        key={find.hider}
                        x1={find.from[0]}
                        y1={find.from[1]}
                        x2={find.to[0]}
                        y2={find.to[1]}
                        stroke="#c0392b"
                        strokeWidth={dot / 3}
                        data-testid="game-disguise-find"
                      />
                    ),
                  )}
                </>
              )}
            </AboveView>
            <ul
              className="flex min-w-40 flex-1 flex-col gap-0.5 text-sm"
              data-testid="game-disguise-finds"
            >
              {drawn.hiders.length === 0 && <li>No one hid in this round.</li>}
              {drawn.hiders.map((name) => {
                const find = drawn.finds.find((one) => one.hider === name);
                return (
                  <li key={name} data-testid="game-disguise-find-words">
                    {find === undefined
                      ? `${name} hid as ${thingWords(props.look)} and was not found.`
                      : `${name} hid as ${thingWords(props.look)}; ${find.seeker ?? 'a seeker'} found them.`}
                  </li>
                );
              })}
            </ul>
          </div>
          <HoldStrip play={play} hold={props.hold} finds={drawn.finds} />
          <p className="text-muted text-xs">
            The yellow ring is only drawn here: in the game the hider is invisible and only the
            disguise is seen.
          </p>
        </>
      )}
    </div>
  );
}

/** **Disguises**. */
export function DisguiseSection(props: MechanicProps) {
  const data = props.mechanic.data;
  const set = mechanicSetter(props);
  const { studio } = props.parts;
  const as = textOf(data.as) === 'mob' ? 'mob' : 'block';
  const foundBy = (Array.isArray(data.found_by) ? data.found_by : []).filter(
    (one): one is FoundBy => typeof one === 'string' && one in FOUND_BY_LABELS,
  );
  const look = as === 'mob' ? textOf(data.mob) : textOf(data.block);
  const role = textOf(data.role);
  const seekerRole = textOf(data.seeker_role);
  const headStart = mechanicsOf(props.parts.game).find((one) => one.type === 'head_start');
  const hold =
    headStart !== undefined &&
    textOf(headStart.data.held) === seekerRole &&
    typeof headStart.data.seconds === 'number'
      ? headStart.data.seconds
      : 0;
  const round = useSectionRound(studio.project, studio.element, studio.target);
  const toggle = (one: FoundBy, on: boolean) => {
    const next = (Object.keys(FOUND_BY_LABELS) as FoundBy[]).filter((key) =>
      key === one ? on : foundBy.includes(key),
    );
    set(['found_by'], next);
  };
  const otherLook =
    as === 'block' ? (
      <At field={`${F}.mob`}>
        <ItemField
          parts={props.parts}
          sort="mob"
          label="The mob, if they look like a mob"
          value={data.mob}
          emptyLabel="None"
          testId="game-disguise-mob"
          onChange={(value) => set(['mob'], value)}
        />
      </At>
    ) : (
      <At field={`${F}.block`}>
        <ItemField
          parts={props.parts}
          sort="block"
          label="The block, if they look like a block"
          value={data.block}
          emptyLabel="None"
          testId="game-disguise-block"
          onChange={(value) => set(['block'], value)}
        />
      </At>
    );
  return (
    <Section
      title="Disguises"
      testId="game-disguise"
      why="Hiders look like a block or a mob until a seeker finds them."
      more={
        <>
          {otherLook}
          <At field={`${F}.block_state`}>
            <RawField
              label="The block’s state (for example {&quot;persistent&quot;: &quot;true&quot;})"
              value={data.block_state}
              testId="game-disguise-block-state"
              onCommit={(value) => set(['block_state'], value)}
            />
          </At>
          <TakeOut {...props} label="Take disguises out of this game" />
        </>
      }
    >
      <DisguiseView round={round} look={look} mob={as === 'mob'} hold={hold} />
      <div className="flex flex-wrap items-end gap-3">
        <At field={`${F}.role`} pointer={mechanicPointer(props, ['role'])}>
          <RoleField
            label="Who hides"
            roles={props.parts.roles}
            value={role}
            testId="game-disguise-role"
            onChange={(value) => set(['role'], value ?? '')}
          />
        </At>
        <At field={`${F}.as`} pointer={mechanicPointer(props, ['as'])}>
          <ChoiceField
            label="They look like"
            value={as}
            choices={['block', 'mob']}
            labels={LOOK_LABELS}
            testId="game-disguise-as"
            onChange={(value) => set(['as'], value ?? 'block')}
          />
        </At>
        {as === 'block' ? (
          <At field={`${F}.block`} pointer={mechanicPointer(props, ['block'])}>
            <ItemField
              parts={props.parts}
              sort="block"
              label="The block"
              value={data.block}
              testId="game-disguise-block"
              onChange={(value) => set(['block'], value ?? 'minecraft:oak_leaves')}
            />
          </At>
        ) : (
          <At field={`${F}.mob`} pointer={mechanicPointer(props, ['mob'])}>
            <ItemField
              parts={props.parts}
              sort="mob"
              label="The mob"
              value={data.mob}
              testId="game-disguise-mob"
              onChange={(value) => set(['mob'], value ?? 'minecraft:pig')}
            />
          </At>
        )}
      </div>
      <At field={`${F}.found_by`} pointer={mechanicPointer(props, ['found_by'])}>
        <fieldset className="flex flex-col gap-1" data-testid="game-disguise-found-by">
          <legend className="text-muted text-xs">A hider is found when</legend>
          {(Object.keys(FOUND_BY_LABELS) as FoundBy[]).map((one) => (
            <CheckField
              key={one}
              label={FOUND_BY_LABELS[one]}
              checked={foundBy.includes(one)}
              testId={`game-disguise-found-by-${one}`}
              onChange={(checked) => toggle(one, checked)}
            />
          ))}
        </fieldset>
      </At>
      <div className="flex flex-wrap items-end gap-3">
        <At field={`${F}.when_found`} pointer={mechanicPointer(props, ['when_found'])}>
          <ChoiceField
            label="A hider who is found"
            value={textOf(data.when_found) === 'out' ? 'out' : 'seeker'}
            choices={['seeker', 'out']}
            labels={WHEN_FOUND_LABELS}
            testId="game-disguise-when-found"
            onChange={(value) => set(['when_found'], value ?? 'seeker')}
          />
        </At>
        <At field={`${F}.seeker_role`} pointer={mechanicPointer(props, ['seeker_role'])}>
          <RoleField
            label="Who seeks"
            roles={props.parts.roles}
            value={seekerRole}
            emptyLabel="Nobody"
            testId="game-disguise-seeker-role"
            onChange={(value) => set(['seeker_role'], value)}
          />
        </At>
      </div>
      <p className="text-muted text-xs" data-testid="game-disguise-mod-note">
        Plays without mods: each hider is made invisible, with nothing in their hands or armour, and{' '}
        {as === 'mob' ? 'a mob that can be hit' : 'the block'} follows them every tick. A true
        disguise needs MSM’s mod: the player drawn as the {as === 'mob' ? 'mob' : 'block'} itself.
      </p>
    </Section>
  );
}
