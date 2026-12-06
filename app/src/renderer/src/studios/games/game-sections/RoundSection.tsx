/**
 * **Players and rounds** (B732; ADR 0132 D1): the game's name, how many play and how a round is
 * won, in the main area; rounds or one endless game, what starts a round, the countdown, the
 * longest a round lasts, where players are spread, what happens after, the game type and the
 * dimension in More options.
 *
 * B885: a game played as a match (the `series` mechanic) says so beside its rounds ("Played as a
 * match: the first to win 2 of 3 rounds wins it."), and what a round leaves as it is when it ends
 * (`keeps`, ADR 0132 D11) is chosen in More options.
 *
 * B788: the game's three Paper settings (`on_paper`, ADR 0134 D5) are in More options too.
 *
 * @packageDocumentation
 */

import type { Json } from '@msm/core';
import { WIN_LISTED } from '@msm/plugin-games';
import { Plus } from 'lucide-react';
import { buttonClass } from '../../../components/ui/Button';
import { CheckField, TextField } from '../../blocks-items/parts';
import { ChoiceField } from '../../entities/MobKindSection';
import { NumberField } from '../../structures/pickers';
import { Section } from '../../worldgen/parts';
import {
  ADVANCEMENT_KIND,
  AREA_KIND,
  type JsonObject,
  listOf,
  OBJECTIVE_KIND,
  objectOf,
  TIMER_KIND,
  textOf,
} from '../games-model';
import { NamedIdField, ThingField } from '../pickers';
import { At, type GameParts, OwnThingField, pointerOf, RemoveButton, RoleField } from './fields';
import { GAME_TYPES, gameTypeWords } from './game-model';
import { GamePaperSettings } from './PaperSettings';

/** The kinds of win, in words. */
export const WIN_LABELS: Readonly<Record<string, string>> = Object.freeze({
  last_standing: 'The last one still in wins',
  role_dies: 'Every player of a role is out',
  advancement: 'Someone gets an advancement',
  score_target: 'Someone reaches a score',
  timer_ends: 'The time runs out',
  first_to_finish: 'Someone reaches the finish first',
  most_points: 'The time runs out: the most points wins',
});

/**
 * The kinds of win offered for a new choice: batch 1's, and batch 2's once their lowering is
 * listed (`WIN_LISTED`; B747's `first_to_finish`, B748's `most_points`); a game that has one
 * anyway keeps it in the list.
 */
export const winChoices = (current: string): string[] =>
  Object.keys(WIN_LABELS).filter((type) => WIN_LISTED[type] !== false || type === current);

const BY_LABELS = { players: 'Single players', teams: 'Whole teams' };

/**
 * What the game's `behind` says (B889, ADR 0132 D10): the main lobby it is played behind, by its
 * name, or that it plays on its own. The main lobby sets it when it lists the game, so the Studio
 * only shows it.
 */
export function behindWords(parts: GameParts): string {
  const id = textOf(parts.game.behind);
  if (id === '') return 'Played on its own: no main lobby lists it.';
  const lobby = parts.studio.project.namespaces
    .flatMap((one) => one.elements)
    .find((one) => one.id === id);
  const name = textOf(objectOf(lobby?.data).name) || 'the main lobby';
  return `Played behind ${name}: players choose it there and go back there after a round. The main lobby sets this.`;
}

/** What a round can leave as it is when it ends (`keeps`), in the schema's order and in words. */
export const KEEPS_LABELS: Readonly<Record<string, string>> = Object.freeze({
  border: 'The world border',
  display_slots: 'What the scoreboard shows',
  spawn_points: 'Players’ spawn points',
  summoned: 'Things it summoned, such as traders',
});

/**
 * How a game played as a match says it beside its rounds, from its `series` mechanic: "Played as
 * a match: the first to win 2 of 3 rounds wins it, with 5 seconds between rounds."; `null` with no
 * match.
 */
export function matchLine(game: JsonObject): string | null {
  const series = listOf(game.mechanics)
    .map(objectOf)
    .find((one) => one.type === 'series');
  if (series === undefined) return null;
  const bestOf = num(series.best_of, 3);
  const needed = Math.floor(bestOf / 2) + 1;
  const pause = num(series.seconds_between, 5);
  const who = textOf(series.by) === 'teams' ? 'team' : 'player';
  const stays = series.winner_stays === true && who === 'player';
  return `Played as a match: the first ${who} to win ${needed} of ${bestOf} rounds wins it${
    pause > 0 ? `, with ${pause} seconds between rounds` : ''
  }${stays ? '; the winner stays on for the next match' : ''}.`;
}

/** A new win condition of `type`. */
export function winDefault(type: string, roles: readonly string[]): JsonObject {
  switch (type) {
    case 'role_dies':
      return { type, role: roles[0] ?? '', winner: roles[1] ?? roles[0] ?? '' };
    case 'advancement':
      return { type, advancement: 'minecraft:end/kill_dragon' };
    case 'score_target':
      return { type, objective: '', target: 10, by: 'players' };
    case 'timer_ends':
      return { type, winner: 'still_in' };
    case 'first_to_finish':
      return { type };
    case 'most_points':
      return { type, objective: '', by: 'players' };
    default:
      return { type: 'last_standing', by: 'players' };
  }
}

const num = (value: Json | undefined, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

/** One way a round is won. */
function WinFields(props: { parts: GameParts; win: JsonObject; at: number }) {
  const { parts, win, at } = props;
  const type = textOf(win.type) || 'last_standing';
  const set = (key: string, value: Json | undefined, typing?: boolean) =>
    parts.set(['round', 'win', at, key], value, typing);
  const F = `round.win[${type}]`;
  const id = `game-win-${at}`;
  const by = (
    <At field={`${F}.by`}>
      <ChoiceField
        label="Counted by"
        value={textOf(win.by) || 'players'}
        choices={['players', 'teams']}
        labels={BY_LABELS}
        testId={`${id}-by`}
        onChange={(value) => set('by', value ?? 'players')}
      />
    </At>
  );
  return (
    <li
      className="flex flex-col gap-2 rounded border border-border p-2"
      data-pointer={pointerOf(['round', 'win', at])}
      data-testid="game-win-entry"
    >
      <div className="flex flex-wrap items-end gap-3">
        <At field="round.win[].type">
          <ChoiceField
            label="The round ends when"
            value={type}
            choices={winChoices(type)}
            labels={WIN_LABELS}
            testId={`${id}-type`}
            onChange={(value) =>
              parts.set(
                ['round', 'win', at],
                winDefault(
                  value ?? 'last_standing',
                  parts.roles.map((role) => role.id),
                ),
              )
            }
          />
        </At>
        {type === 'last_standing' && by}
        {type === 'role_dies' && (
          <>
            <At field={`${F}.role`}>
              <RoleField
                label="The role"
                roles={parts.roles}
                value={textOf(win.role)}
                testId={`${id}-role`}
                onChange={(value) => set('role', value ?? '')}
              />
            </At>
            <At field={`${F}.winner`}>
              <RoleField
                label="Then the winners are"
                roles={parts.roles}
                value={textOf(win.winner)}
                testId={`${id}-winner`}
                onChange={(value) => set('winner', value ?? '')}
              />
            </At>
          </>
        )}
        {type === 'advancement' && (
          <>
            <At field={`${F}.advancement`}>
              <NamedIdField
                project={parts.studio.project}
                label="The advancement"
                value={textOf(win.advancement)}
                registry="advancement"
                kinds={[ADVANCEMENT_KIND]}
                testId={`${id}-advancement`}
                emptyLabel="Pick an advancement"
                suggest={parts.studio.suggest}
                vanilla={() => true}
                onChange={(value) => set('advancement', value ?? '')}
              />
            </At>
            <At field={`${F}.role`}>
              <RoleField
                label="Only players who are"
                roles={parts.roles}
                value={textOf(win.role)}
                emptyLabel="Anyone"
                testId={`${id}-role`}
                onChange={(value) => set('role', value)}
              />
            </At>
          </>
        )}
        {type === 'score_target' && (
          <>
            <At field={`${F}.objective`}>
              <OwnThingField
                parts={parts}
                kind={OBJECTIVE_KIND}
                label="The score"
                value={win.objective}
                emptyLabel="Pick a score"
                testId={`${id}-objective`}
                onChange={(value) => set('objective', value ?? '')}
              />
            </At>
            <At field={`${F}.target`}>
              <NumberField
                label="Reaches"
                value={num(win.target, 10)}
                integer
                testId={`${id}-target`}
                onCommit={(value) => value !== undefined && set('target', Math.max(1, value), true)}
              />
            </At>
            {by}
          </>
        )}
        {type === 'most_points' && (
          <>
            <At field={`${F}.objective`}>
              <OwnThingField
                parts={parts}
                kind={OBJECTIVE_KIND}
                label="The score"
                value={win.objective}
                emptyLabel="Pick a score"
                testId={`${id}-objective`}
                onChange={(value) => set('objective', value ?? '')}
              />
            </At>
            {by}
          </>
        )}
        {type === 'first_to_finish' && (
          <At field={F}>
            <p className="text-muted text-xs" data-testid={`${id}-finish-words`}>
              The first player into the finish of the game’s checkpoints wins the round.
            </p>
          </At>
        )}
        {type === 'timer_ends' && (
          <>
            <At field={`${F}.timer`}>
              <OwnThingField
                parts={parts}
                kind={TIMER_KIND}
                label="The timer"
                value={win.timer}
                emptyLabel="The round’s own length"
                testId={`${id}-timer`}
                onChange={(value) => set('timer', value)}
              />
            </At>
            <At field={`${F}.winner`}>
              <ChoiceField
                label="Then the winners are"
                value={textOf(win.winner) || 'still_in'}
                choices={['nobody', 'still_in', 'top_score', 'role']}
                labels={{
                  nobody: 'Nobody: a draw',
                  still_in: 'Everyone still in',
                  top_score: 'The highest score',
                  role: 'The players of a role',
                }}
                testId={`${id}-winner`}
                onChange={(value) => set('winner', value ?? 'still_in')}
              />
            </At>
            {textOf(win.winner) === 'top_score' && (
              <At field={`${F}.objective`}>
                <OwnThingField
                  parts={parts}
                  kind={OBJECTIVE_KIND}
                  label="The score"
                  value={win.objective}
                  emptyLabel="Pick a score"
                  testId={`${id}-objective`}
                  onChange={(value) => set('objective', value)}
                />
              </At>
            )}
            {textOf(win.winner) === 'role' && (
              <At field={`${F}.role`}>
                <RoleField
                  label="The role"
                  roles={parts.roles}
                  value={textOf(win.role)}
                  testId={`${id}-role`}
                  onChange={(value) => set('role', value)}
                />
              </At>
            )}
          </>
        )}
      </div>
      <RemoveButton
        label="Remove this way to win"
        testId={`${id}-remove`}
        onClick={() => parts.set(['round', 'win', at], undefined)}
      />
    </li>
  );
}

/** **Players and rounds**. */
export function RoundSection(props: { parts: GameParts }) {
  const { parts } = props;
  const { game } = parts;
  const round = objectOf(game.round);
  const players = objectOf(game.players);
  const wins = listOf(round.win).map(objectOf);
  const endless = textOf(round.kind) === 'endless';
  const match = endless ? null : matchLine(game);
  const setRound = (key: string, value: Json | undefined, typing?: boolean) =>
    parts.set(['round', key], value, typing);
  const typeLabels = Object.fromEntries(GAME_TYPES.map((type) => [type, gameTypeWords(type).name]));
  return (
    <Section
      title="Players and rounds"
      testId="game-round"
      why={
        endless
          ? 'Your game goes on with no end; this is who plays it.'
          : 'Who plays, and how a round is won.'
      }
      more={
        <>
          <div className="flex flex-wrap items-end gap-3">
            <At field="round.kind">
              <ChoiceField
                label="The game is played"
                value={endless ? 'endless' : 'rounds'}
                choices={['rounds', 'endless']}
                labels={{ rounds: 'In rounds', endless: 'As one game with no end' }}
                testId="game-round-kind"
                onChange={(value) => setRound('kind', value ?? 'rounds')}
              />
            </At>
            <At field="round.start">
              <ChoiceField
                label="A round starts"
                value={textOf(round.start) || 'command'}
                choices={['command', 'enough_players', 'world_start']}
                labels={{
                  command: 'When you start it (a command, a rule or a button)',
                  enough_players: 'When enough players are waiting',
                  world_start: 'When the world starts',
                }}
                testId="game-round-start"
                onChange={(value) => setRound('start', value ?? 'command')}
              />
            </At>
            <At field="round.countdown">
              <NumberField
                label="Countdown (seconds)"
                value={num(round.countdown, 10)}
                integer
                testId="game-round-countdown"
                onCommit={(value) =>
                  value !== undefined &&
                  setRound('countdown', Math.min(600, Math.max(0, value)), true)
                }
              />
            </At>
            <At field="round.length">
              <NumberField
                label="Longest a round lasts (seconds; empty for no limit)"
                value={round.length}
                integer
                allowEmpty
                testId="game-round-length"
                onCommit={(value) =>
                  setRound(
                    'length',
                    value === undefined ? undefined : Math.min(86_400, Math.max(1, value)),
                    true,
                  )
                }
              />
            </At>
            <At field="round.after">
              <ChoiceField
                label="When a round ends"
                value={textOf(round.after) || 'stay'}
                choices={['lobby', 'stay', 'next_round']}
                labels={{
                  lobby: 'Everyone goes back to the lobby',
                  stay: 'Everyone stays and the game stops',
                  next_round: 'The next round starts at once',
                }}
                testId="game-round-after"
                onChange={(value) => setRound('after', value ?? 'stay')}
              />
            </At>
          </div>
          <At field="round.play_area">
            <OwnThingField
              parts={parts}
              kind={AREA_KIND}
              label="Where players are spread when a round starts"
              value={round.play_area}
              emptyLabel="Nowhere: they stay where they are"
              testId="game-round-play-area"
              onChange={(value) => setRound('play_area', value)}
            />
          </At>
          {
            <At field="keeps" pointer="/keeps">
              <fieldset className="flex flex-col gap-1" data-testid="game-round-keeps">
                <legend className="text-sm">
                  {endless
                    ? 'When the game is stopped it puts back what it changed, except'
                    : 'When a round ends it puts back what it changed, except'}
                </legend>
                {Object.entries(KEEPS_LABELS).map(([value, label]) => {
                  const kept = listOf(game.keeps).filter(
                    (one): one is string => typeof one === 'string',
                  );
                  return (
                    <CheckField
                      key={value}
                      label={label}
                      checked={kept.includes(value)}
                      testId={`game-round-keeps-${value}`}
                      onChange={(checked) => {
                        const next = Object.keys(KEEPS_LABELS).filter((one) =>
                          one === value ? checked : kept.includes(one),
                        );
                        parts.set(['keeps'], next.length === 0 ? undefined : next);
                      }}
                    />
                  );
                })}
              </fieldset>
            </At>
          }
          <GamePaperSettings parts={parts} />
          <At field="behind" pointer="/behind">
            <p className="text-muted text-xs" data-testid="game-round-behind">
              {behindWords(parts)}
            </p>
          </At>
          <div className="flex flex-wrap items-end gap-3">
            <At field="type">
              <ChoiceField
                label="Started as"
                value={textOf(game.type) || 'custom'}
                choices={GAME_TYPES}
                labels={typeLabels}
                testId="game-type"
                onChange={(value) => parts.set(['type'], value ?? 'custom')}
              />
            </At>
            <At field="dimension">
              <ThingField
                project={parts.studio.project}
                target={parts.studio.target}
                sort="dimension"
                label="Its places are in"
                value={textOf(game.dimension)}
                emptyLabel="The Overworld"
                testId="game-dimension"
                suggest={parts.studio.suggest}
                onChange={(value) => parts.set(['dimension'], value)}
              />
            </At>
          </div>
        </>
      }
    >
      <div className="flex flex-wrap items-end gap-3">
        <At field="name" pointer="/name">
          <TextField
            label="The game’s name"
            value={game.name}
            testId="game-name"
            onCommit={(value) => parts.set(['name'], value ?? '', true)}
          />
        </At>
        <At field="players.min" pointer="/players/min">
          <NumberField
            label="Fewest players"
            value={num(players.min, 2)}
            integer
            testId="game-players-min"
            onCommit={(value) =>
              value !== undefined &&
              parts.set(['players', 'min'], Math.min(100, Math.max(1, value)), true)
            }
          />
        </At>
        <At field="players.max" pointer="/players/max">
          <NumberField
            label="Most players"
            value={num(players.max, 16)}
            integer
            testId="game-players-max"
            onCommit={(value) =>
              value !== undefined &&
              parts.set(['players', 'max'], Math.min(100, Math.max(1, value)), true)
            }
          />
        </At>
      </div>
      {!endless && (
        <div className="flex flex-col gap-2" data-pointer="/round/win">
          <ol className="flex flex-col gap-2" data-testid="game-win-list">
            {wins.map((win, at) => (
              <WinFields key={at} parts={parts} win={win} at={at} />
            ))}
          </ol>
          {textOf(game.behind) !== '' && (
            <p className="text-muted text-xs" data-testid="game-round-behind-shown">
              {behindWords(parts)}
            </p>
          )}
          {match !== null && (
            <p className="text-muted text-xs" data-testid="game-round-match">
              {match}
            </p>
          )}
          {wins.length === 0 && (
            <p className="text-warning text-xs" data-testid="game-win-none">
              A round needs a way to end: add one.
            </p>
          )}
          {wins.length < 8 && (
            <button
              type="button"
              className={`${buttonClass} self-start`}
              data-testid="game-win-add"
              onClick={() =>
                parts.set(
                  ['round', 'win', wins.length],
                  winDefault(
                    'last_standing',
                    parts.roles.map((role) => role.id),
                  ),
                )
              }
            >
              <Plus size={14} aria-hidden />
              Add a way to win
            </button>
          )}
        </div>
      )}
    </Section>
  );
}
