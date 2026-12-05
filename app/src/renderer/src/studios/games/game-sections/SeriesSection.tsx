/**
 * **A match of several rounds** (ADR 0132 D12; the `series` mechanic of batch 3, B885, the B880
 * spike's K37): rounds follow each other as one match, each won round counted on the game's own
 * score, until a player (or team) has won more than half of them: best of 3, 5 or 7, and who
 * counts, are in the main area; the pause between rounds and whether the winner stays on for the
 * next match (the next player in line coming in) are in More options.
 *
 * Its live view is the match's strip: a box for each round the match can last, each with the
 * wins going into it as the game said them in a match played by practice players on the game's
 * real lowered files ("Round 2 of 3, Ann 1, Sam 0"), who won it, the kit each player played with,
 * whether the arena is put back before each round, and the match's winner. It follows every edit
 * (`match-play.ts`).
 *
 * @packageDocumentation
 */

import { matchRoundWords } from '../../../gamehub/rounds/duels';
import { CheckField } from '../../blocks-items/parts';
import { ChoiceField } from '../../entities/MobKindSection';
import { NumberField } from '../../structures/pickers';
import { Section } from '../../worldgen/parts';
import { textOf } from '../games-model';
import { At, type MechanicProps, mechanicPointer, mechanicSetter, TakeOut } from './fields';
import { arenaPutBackOf, MATCH_PLAYERS, type SectionMatch, useSectionMatch } from './match-play';

/** Whether the Game Studio offers the mechanic: `true` since B885. */
export const LISTED = true;

const F = 'mechanics[series]';

/** The most rounds a match can last, in words. */
const BEST_OF_LABELS: Readonly<Record<string, string>> = Object.freeze({
  '3': 'Best of 3',
  '5': 'Best of 5',
  '7': 'Best of 7',
});

/** An id's last part in words: `demo:duels/reset` gives "reset". */
const lastWords = (id: string): string => (id.split(/[:/]/).at(-1) ?? id).replaceAll('_', ' ');

/** One box of the strip: a round the match can last, and what happened in it. */
export interface MatchBox {
  readonly round: number;
  /** "Round 2 of 3, Ann 1, Sam 0", or "Round 3 of 3" before a match is played. */
  readonly words: string;
  /** Who won it, when someone did. */
  readonly won: string | undefined;
  /** Whether the match was over before this round. */
  readonly unplayed: boolean;
}

/** The strip's boxes for a match of `bestOf` rounds, filled from `played` when it was played. */
export function matchBoxes(bestOf: number, played: SectionMatch | null): MatchBox[] {
  const match = played?.kind === 'played' ? played.match : undefined;
  return Array.from({ length: bestOf }, (_unused, i): MatchBox => {
    const said = match?.matchRounds.find((one) => one.round === i + 1);
    if (said === undefined) {
      return {
        round: i + 1,
        words: `Round ${i + 1} of ${bestOf}`,
        won: undefined,
        unplayed: match !== undefined,
      };
    }
    const before = new Map(said.before);
    const won = said.after.find(([name, wins]) => wins > (before.get(name) ?? 0))?.[0];
    return {
      round: i + 1,
      words: matchRoundWords(said, MATCH_PLAYERS),
      won,
      unplayed: false,
    };
  });
}

/** The live view: the match's strip, the kits played with, the arena and the winner. */
function MatchView(props: MechanicProps & { bestOf: number; needed: number }) {
  const { studio } = props.parts;
  const played = useSectionMatch(studio.project, studio.element, studio.target);
  const boxes = matchBoxes(props.bestOf, played);
  const match = played?.kind === 'played' ? played.match : undefined;
  const arena = arenaPutBackOf(studio.project, studio.element);
  const final = match?.matchRounds.at(-1);
  const score = final === undefined ? undefined : new Map(final.after);
  const kits =
    match === undefined
      ? []
      : [...match.kits].map(
          ([who, kit]) =>
            `${who} played with the ${kit} kit${match.defaulted.includes(who) ? ' (chose none)' : ''}`,
        );
  return (
    <div className="flex flex-col gap-2" data-testid="game-series-live">
      <ol
        className="flex w-full max-w-xl flex-wrap gap-1"
        aria-label="The rounds of the match"
        data-testid="game-series-strip"
      >
        {boxes.map((box) => (
          <li
            key={box.round}
            className={`flex min-w-32 flex-1 flex-col rounded border border-border px-2 py-1 text-xs ${
              box.unplayed ? 'opacity-50' : ''
            }`}
            data-testid="game-series-round"
            data-round={box.round}
            data-won={box.won ?? ''}
          >
            <span>{box.words}</span>
            <span className="text-muted">
              {box.won !== undefined
                ? `Won by ${box.won}`
                : box.unplayed
                  ? 'Not needed'
                  : 'Not played yet'}
            </span>
          </li>
        ))}
      </ol>
      <p className="text-xs" data-testid="game-series-words">
        The first to win {props.needed} of {props.bestOf} rounds wins the match.
        {match?.winner !== undefined && score !== undefined
          ? ` In a practice match ${match.winner} won it ${score.get(match.winner) ?? 0} to ${Math.max(
              0,
              ...[...score].filter(([name]) => name !== match.winner).map(([, wins]) => wins),
            )}.`
          : ''}
      </p>
      {kits.length > 0 && (
        <p className="text-muted text-xs" data-testid="game-series-kits">
          {kits.join('; ')}.
        </p>
      )}
      <p className="text-muted text-xs" data-testid="game-series-arena">
        {arena.length > 0
          ? `Before each round the arena is put back: ${arena
              .map((one) => `${lastWords(one.by)} places ${lastWords(one.building)} again`)
              .join(', ')}.`
          : 'Nothing puts the arena back between rounds: what players build or break stays. Hang a function that places it again on the game’s starting hook.'}
      </p>
      {played?.kind === 'none' && (
        <p className="text-muted text-xs" data-testid="game-series-none">
          {played.message}
        </p>
      )}
    </div>
  );
}

/** **A match of several rounds**. */
export function SeriesSection(props: MechanicProps) {
  const data = props.mechanic.data;
  const set = mechanicSetter(props);
  const bestOf = [3, 5, 7].includes(data.best_of as number) ? (data.best_of as number) : 3;
  const needed = Math.floor(bestOf / 2) + 1;
  const by = textOf(data.by) === 'teams' ? 'teams' : 'players';
  const pause = typeof data.seconds_between === 'number' ? data.seconds_between : 5;
  return (
    <Section
      title="A match of several rounds"
      testId="game-series"
      why="Rounds follow each other until someone has won most of them."
      more={
        <>
          <div className="flex flex-wrap items-end gap-3">
            <At
              field={`${F}.seconds_between`}
              pointer={mechanicPointer(props, ['seconds_between'])}
            >
              <NumberField
                label="Seconds between rounds"
                value={pause}
                integer
                testId="game-series-between"
                onCommit={(value) =>
                  value !== undefined &&
                  set(['seconds_between'], Math.min(60, Math.max(0, Math.trunc(value))), true)
                }
              />
            </At>
          </div>
          <At field={`${F}.winner_stays`} pointer={mechanicPointer(props, ['winner_stays'])}>
            <CheckField
              label="The winner stays on and the next player in line comes in"
              checked={data.winner_stays === true}
              testId="game-series-stays"
              onChange={(checked) => set(['winner_stays'], checked)}
            />
          </At>
          <TakeOut {...props} label="Take the match out of this game" />
        </>
      }
    >
      <div className="flex flex-wrap items-end gap-3">
        <At field={`${F}.best_of`} pointer={mechanicPointer(props, ['best_of'])}>
          <ChoiceField
            label="A match is"
            value={String(bestOf)}
            choices={['3', '5', '7']}
            labels={BEST_OF_LABELS}
            testId="game-series-best-of"
            onChange={(value) => set(['best_of'], Number(value ?? '3'))}
          />
        </At>
        <At field={`${F}.by`} pointer={mechanicPointer(props, ['by'])}>
          <ChoiceField
            label="Rounds are won by"
            value={by}
            choices={['players', 'teams']}
            labels={{ players: 'Single players', teams: 'Whole teams' }}
            testId="game-series-by"
            onChange={(value) => set(['by'], value ?? 'players')}
          />
        </At>
      </div>
      <MatchView {...props} bestOf={bestOf} needed={needed} />
      <p className="text-muted text-xs" data-testid="game-series-limit">
        Plays without mods. Each round is a round of the game: when the match is won, or after its
        last round, everyone goes back to the lobby.
      </p>
    </Section>
  );
}
