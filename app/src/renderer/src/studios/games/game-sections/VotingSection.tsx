/**
 * **Voting** (ADR 0132 D2; the `voting` mechanic, B748, the spike's K28): once the build time is
 * up (or every builder has said they are done), everyone is taken to each plot in turn and votes
 * on it in a dialog, one vote each, the builder's own vote left out when you like; the votes are
 * the builder's points, and the round's most points win.
 *
 * Its live view shows the vote dialog as a player sees it (it does not pause the game, and its
 * numbers are written in when it opens, GL21), and the votes of a practice round as they came,
 * added up for each plot (`section-round.tsx`).
 *
 * @packageDocumentation
 */

import { useMemo } from 'react';
import { CheckField } from '../../blocks-items/parts';
import { NumberField } from '../../structures/pickers';
import { Section } from '../../worldgen/parts';
import { At, type MechanicProps, mechanicPointer, mechanicSetter, TakeOut } from './fields';
import type { RoundPlay } from './round-play';
import { type SectionRound, useSectionRound } from './section-round';

/** Whether the Game Studio offers the mechanic: `true` since B748. */
export const LISTED = true;

const F = 'mechanics[voting]';

/** One plot judged in a played round: whose it was, the votes, its points and the total so far. */
export interface JudgedPlot {
  readonly builder: string;
  readonly votes: readonly { readonly voter: string; readonly vote: number }[];
  readonly points: number | undefined;
}

/** The plots judged in a played round, in turn, from what it said. */
export function judgedOf(play: RoundPlay): JudgedPlot[] {
  const out: { builder: string; votes: { voter: string; vote: number }[]; points?: number }[] = [];
  for (const line of play.lines) {
    const judging = /^Judging the plot of (.+): vote from 1 to \d+\.$/.exec(line);
    if (judging?.[1] !== undefined) {
      out.push({ builder: judging[1], votes: [] });
      continue;
    }
    const current = out.at(-1);
    if (current === undefined) continue;
    const picked = /^(.+) picked (\d+)\.$/.exec(line);
    if (picked?.[1] !== undefined && picked[2] !== undefined) {
      current.votes.push({ voter: picked[1], vote: Number(picked[2]) });
      continue;
    }
    const got = /^(.+) got (\d+) points? for their plot\.$/.exec(line);
    if (got?.[1] === current.builder && got[2] !== undefined) current.points = Number(got[2]);
  }
  return out.map((one) => ({ builder: one.builder, votes: one.votes, points: one.points }));
}

/** The round's winner line, if a practice round was won. */
const wonLine = (play: RoundPlay): string | undefined =>
  play.lines.find((line) => / won the round of /.test(line));

/** The live view: the dialog, and the votes as they came. */
function VotingView(props: { highest: number; round: SectionRound | null }) {
  const play = props.round?.kind === 'played' ? props.round.play : undefined;
  const judged = useMemo(() => (play === undefined ? [] : judgedOf(play)), [play]);
  const totals = new Map<string, number>();
  return (
    <div className="flex flex-wrap items-start gap-3" data-testid="game-voting-live">
      <div
        className="flex w-56 flex-col gap-2 rounded border border-border bg-[#2b2b2b] p-2 text-center text-white text-xs"
        data-testid="game-voting-dialog"
      >
        <span className="font-medium">Plot 1 of {Math.max(1, judged.length)}</span>
        <span>How good is this build? 1 is the lowest, {props.highest} the highest.</span>
        <span className="flex flex-wrap justify-center gap-1" data-testid="game-voting-options">
          {Array.from({ length: props.highest }, (_unused, i) => (
            <span key={i} className="rounded border border-white/40 px-1.5">
              {i + 1}
            </span>
          ))}
        </span>
        <span className="rounded bg-white/20 py-0.5">Vote</span>
      </div>
      <ol className="flex min-w-48 flex-1 flex-col gap-1 text-sm" data-testid="game-voting-votes">
        {props.round === null && <li className="text-muted">Playing a round…</li>}
        {props.round !== null && judged.length === 0 && (
          <li className="text-muted">No plot was judged in the practice round.</li>
        )}
        {judged.map((plot, n) => {
          const sum = plot.points ?? plot.votes.reduce((all, one) => all + one.vote, 0);
          totals.set(plot.builder, (totals.get(plot.builder) ?? 0) + sum);
          return (
            <li
              key={`${plot.builder}-${n}`}
              data-testid="game-voting-plot"
              data-builder={plot.builder}
            >
              <span className="font-medium">{plot.builder}’s plot:</span>{' '}
              {plot.votes.length === 0
                ? 'no votes'
                : plot.votes.map((one) => `${one.voter} ${one.vote}`).join(', ')}
              {' = '}
              <span data-testid="game-voting-total">{totals.get(plot.builder)}</span> points
            </li>
          );
        })}
        {play !== undefined && wonLine(play) !== undefined && (
          <li className="text-muted text-xs" data-testid="game-voting-won">
            {wonLine(play)}
          </li>
        )}
      </ol>
    </div>
  );
}

/** **Voting**. */
export function VotingSection(props: MechanicProps) {
  const data = props.mechanic.data;
  const set = mechanicSetter(props);
  const { studio } = props.parts;
  const highest =
    typeof data.highest === 'number' ? Math.min(10, Math.max(2, Math.trunc(data.highest))) : 5;
  const round = useSectionRound(studio.project, studio.element, studio.target);
  return (
    <Section
      title="Voting"
      testId="game-voting"
      why="Everyone scores each build, one vote each; the most points win."
      more={<TakeOut {...props} label="Take voting out of this game" />}
    >
      <VotingView highest={highest} round={round} />
      <div className="flex flex-wrap items-end gap-3">
        <At field={`${F}.highest`} pointer={mechanicPointer(props, ['highest'])}>
          <NumberField
            label="Votes go from 1 to"
            value={highest}
            integer
            testId="game-voting-highest"
            onCommit={(value) =>
              value !== undefined &&
              set(['highest'], Math.min(10, Math.max(2, Math.trunc(value))), true)
            }
          />
        </At>
        <At field={`${F}.seconds_per_plot`} pointer={mechanicPointer(props, ['seconds_per_plot'])}>
          <NumberField
            label="Time to judge each plot (seconds)"
            value={typeof data.seconds_per_plot === 'number' ? data.seconds_per_plot : 20}
            integer
            testId="game-voting-seconds"
            onCommit={(value) =>
              value !== undefined &&
              set(['seconds_per_plot'], Math.min(120, Math.max(5, Math.trunc(value))), true)
            }
          />
        </At>
      </div>
      <At field={`${F}.skip_own`} pointer={mechanicPointer(props, ['skip_own'])}>
        <CheckField
          label="Builders do not vote on their own plot"
          checked={data.skip_own !== false}
          testId="game-voting-skip-own"
          onChange={(checked) => set(['skip_own'], checked)}
        />
      </At>
      <p className="text-muted text-xs">
        Judging starts when the round’s time is up, or once every builder types /trigger to say they
        are done. A plot is judged until everyone has voted or its time is up. Votes are added to
        the points the round’s win counts.
      </p>
    </Section>
  );
}
