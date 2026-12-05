/**
 * **Ranks** (ADR 0132 D2; the `ranks` mechanic of batch 3, B888, the spike's K41): the ranks in
 * order, each with what it costs (bought with the selling's money by `/trigger`), the colour of its
 * name under each player's and the kit it gives; and what the last rank does (nothing more, or
 * the player is free and sent to a place). Each rank's id, which the mines name, is in More
 * options.
 *
 * Its live view is the ladder of ranks as it follows the edits, each practice player of Prison's
 * round beside the rank they reached with their money (`prison-round.ts`) and their name with the
 * rank under it as the game shows it, and the round's sales and rank-ups line by line, a refused
 * rank-up among them.
 *
 * @packageDocumentation
 */

import { Plus } from 'lucide-react';
import { buttonClass } from '../../../components/ui/Button';
import { CHAT_COLOURS } from '../../../liveviews/data/lines/text-component';
import { TextField } from '../../blocks-items/parts';
import { ChoiceField } from '../../entities/MobKindSection';
import { NumberField } from '../../structures/pickers';
import { Section } from '../../worldgen/parts';
import {
  type JsonObject,
  listOf,
  objectOf,
  TEAM_COLOUR_LABELS,
  TEAM_COLOURS,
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
import { KIT_KIND } from './game-model';
import { type PrisonRound, usePrisonRound } from './prison-round';

/** Whether the Game Studio offers the mechanic: `true` since B888. */
export const LISTED = true;

const F = 'mechanics[ranks]';

/** The schema's bounds. */
const MOST_RANKS = 12;
const LEAST_RANKS = 2;

/** One rank as the ladder reads it. */
export interface RankRow {
  readonly id: string;
  readonly name: string;
  readonly price: number;
  readonly colour: string;
}

/** The ranks of the mechanic's data, as the lowering reads them (the first costs nothing). */
export function rankRowsOf(data: JsonObject): RankRow[] {
  return listOf(data.ranks)
    .map(objectOf)
    .map((one, at) => ({
      id: textOf(one.id),
      name: textOf(one.name) || textOf(one.id),
      price: at === 0 ? 0 : typeof one.price === 'number' ? Math.max(0, Math.trunc(one.price)) : 0,
      colour: textOf(one.colour) || 'white',
    }));
}

/** What a rank-up costs in words: "Rank B costs 250." and, for the first, where everyone starts. */
export function rankWords(rows: readonly RankRow[], at: number, last: string): string {
  const row = rows[at];
  if (row === undefined) return '';
  if (at === 0) return `Everyone starts at rank ${row.name}.`;
  const end = at === rows.length - 1;
  const free = end && last === 'free' ? ' Reaching it sets the player free.' : '';
  return `Rank ${row.name} costs ${row.price}.${free}`;
}

/** An id from a name: lower case letters, digits and `_`. */
const idFrom = (name: string): string =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32) || 'rank';

/** A chat colour's look, white for none. */
const colourOf = (colour: string): string => CHAT_COLOURS[colour] ?? '#ffffff';

/** The live view: the ladder with the practice players on it, and the round's lines. */
function RanksView(props: { rows: readonly RankRow[]; last: string; round: PrisonRound | null }) {
  const play = props.round?.kind === 'played' ? props.round.play : undefined;
  const players = play?.moments.at(-1)?.players ?? [];
  const events = play?.events ?? [];
  return (
    <div className="flex flex-wrap items-start gap-4" data-testid="game-ranks-live">
      <ol className="flex min-w-56 flex-col-reverse gap-1 text-xs" data-testid="game-ranks-ladder">
        {props.rows.map((row, at) => {
          const here = players.filter((player) => player.rank === at);
          return (
            <li
              key={`${row.id}-${at}`}
              className="flex items-center gap-2 rounded border border-border px-2 py-1"
              data-testid="game-ranks-step"
            >
              <span className="w-14 font-mono font-bold" style={{ color: colourOf(row.colour) }}>
                {row.name}
              </span>
              <span className="flex-1 text-muted">{at === 0 ? 'Start' : `${row.price}`}</span>
              {here.map((player) => (
                <span
                  key={player.name}
                  className="flex flex-col items-center rounded bg-[#000]/60 px-1 font-mono text-[#e8e8e8]"
                  data-testid="game-ranks-player"
                  data-rank={row.id}
                >
                  <span>{player.name}</span>
                  <span style={{ color: colourOf(row.colour) }}>{row.name}</span>
                  <span
                    className="text-[10px]"
                    data-testid="game-ranks-money"
                  >{`Money ${player.money}`}</span>
                </span>
              ))}
            </li>
          );
        })}
      </ol>
      <div className="flex min-w-56 flex-1 flex-col gap-1 text-xs">
        <p data-testid="game-ranks-words">
          {props.rows.map((_, at) => rankWords(props.rows, at, props.last)).join(' ')}
        </p>
        {play === undefined ? (
          <p className="text-muted" data-testid="game-ranks-waiting">
            {props.round === null
              ? 'Playing a round…'
              : props.round.kind === 'none'
                ? `No practice round: ${props.round.message}`
                : ''}
          </p>
        ) : (
          <>
            <ol
              className="flex max-h-48 flex-col gap-0.5 overflow-y-auto"
              data-testid="game-ranks-lines"
            >
              {events.map((event, n) => (
                <li
                  key={`${event.line}-${n}`}
                  data-testid="game-ranks-line"
                  data-kind={event.kind}
                  className={event.kind === 'refused' ? 'text-muted' : ''}
                >
                  {event.line}
                </li>
              ))}
            </ol>
            <p data-testid="game-ranks-end">
              {play.atLastRank.length === 0
                ? 'Nobody reached the last rank in the practice round.'
                : `${play.atLastRank.join(' and ')} reached the last rank in the practice round.`}
            </p>
          </>
        )}
      </div>
    </div>
  );
}

/** **Ranks**. */
export function RanksSection(props: MechanicProps) {
  const data = props.mechanic.data;
  const set = mechanicSetter(props);
  const { studio } = props.parts;
  const ranks = listOf(data.ranks).map(objectOf);
  const last = textOf(data.last) || 'nothing';
  const round = usePrisonRound(studio.project, studio.element, studio.target);
  const base = ['mechanics', props.mechanic.index] as const;
  return (
    <Section
      title="Ranks"
      testId="game-ranks"
      why="Players buy each rank in turn with their money; a rank opens its mines and may give a kit."
      more={
        <>
          {ranks.map((rank, at) => (
            <At
              key={at}
              field={`${F}.ranks[].id`}
              pointer={mechanicPointer(props, ['ranks', at, 'id'])}
            >
              <TextField
                label={`Rank ${textOf(rank.name) || at + 1}: its id, which the mines name`}
                value={rank.id}
                testId={`game-ranks-${at}-id`}
                onCommit={(value) => set(['ranks', at, 'id'], idFrom(value ?? ''), true)}
              />
            </At>
          ))}
          {last !== 'free' && (
            <PlaceField
              parts={props.parts}
              label="Where a free player is sent"
              path={[...base, 'free_at']}
              field={`${F}.free_at`}
              testId="game-ranks-free-at"
            />
          )}
          <TakeOut {...props} label="Take the ranks out of this game" />
        </>
      }
    >
      <ol className="flex flex-col gap-2" data-testid="game-ranks-list">
        {ranks.map((rank, at) => (
          <li key={at} className="flex flex-wrap items-end gap-2" data-testid="game-ranks-item">
            <At field={`${F}.ranks[].name`} pointer={mechanicPointer(props, ['ranks', at, 'name'])}>
              <TextField
                label={at === 0 ? 'First rank (everyone starts here)' : `Rank ${at + 1}`}
                value={rank.name}
                testId={`game-ranks-${at}-name`}
                onCommit={(value) => set(['ranks', at, 'name'], value ?? '', true)}
              />
            </At>
            <At
              field={`${F}.ranks[].price`}
              pointer={mechanicPointer(props, ['ranks', at, 'price'])}
            >
              {at === 0 ? (
                <span className="text-muted text-xs">Costs nothing</span>
              ) : (
                <NumberField
                  label="Costs"
                  value={typeof rank.price === 'number' ? rank.price : 0}
                  integer
                  testId={`game-ranks-${at}-price`}
                  onCommit={(value) =>
                    value !== undefined &&
                    set(['ranks', at, 'price'], Math.max(0, Math.round(value)), true)
                  }
                />
              )}
            </At>
            <At
              field={`${F}.ranks[].colour`}
              pointer={mechanicPointer(props, ['ranks', at, 'colour'])}
            >
              <ChoiceField
                label="Colour of its name"
                value={textOf(rank.colour) || 'white'}
                choices={TEAM_COLOURS}
                labels={TEAM_COLOUR_LABELS}
                testId={`game-ranks-${at}-colour`}
                onChange={(value) => set(['ranks', at, 'colour'], value ?? 'white')}
              />
            </At>
            <At field={`${F}.ranks[].kit`} pointer={mechanicPointer(props, ['ranks', at, 'kit'])}>
              <OwnThingField
                parts={props.parts}
                kind={KIT_KIND}
                label="Gives the kit"
                value={rank.kit}
                emptyLabel="No kit"
                testId={`game-ranks-${at}-kit`}
                onChange={(value) => set(['ranks', at, 'kit'], value)}
              />
            </At>
            {ranks.length > LEAST_RANKS && (
              <RemoveButton
                label="Remove this rank"
                testId={`game-ranks-${at}-remove`}
                onClick={() => set(['ranks', at], undefined)}
              />
            )}
          </li>
        ))}
      </ol>
      {ranks.length < MOST_RANKS && (
        <button
          type="button"
          className={`${buttonClass} self-start`}
          data-testid="game-ranks-add"
          onClick={() => {
            const letter = String.fromCharCode(65 + ranks.length);
            const top = ranks.at(-1);
            const price = typeof top?.price === 'number' ? Math.max(100, top.price * 4) : 100;
            set(['ranks', ranks.length], {
              id: idFrom(`${letter}_${ranks.length}`),
              name: letter,
              price,
              colour: 'white',
            });
          }}
        >
          <Plus size={14} aria-hidden />
          Add a rank
        </button>
      )}
      <div className="flex flex-wrap items-end gap-3">
        <At field={`${F}.last`} pointer={mechanicPointer(props, ['last'])}>
          <ChoiceField
            label="Reaching the last rank"
            value={last}
            choices={['nothing', 'free']}
            labels={{ nothing: 'Does nothing more', free: 'Sets the player free' }}
            testId="game-ranks-last"
            onChange={(value) => set(['last'], value ?? 'nothing')}
          />
        </At>
        {last === 'free' && (
          <PlaceField
            parts={props.parts}
            label="Where a free player is sent"
            path={[...base, 'free_at']}
            field={`${F}.free_at`}
            testId="game-ranks-free-at"
          />
        )}
      </div>
      <RanksView rows={rankRowsOf(data)} last={last} round={round} />
    </Section>
  );
}
