/**
 * The win condition `first_to_finish` (ADR 0132 D2; B747, the B740 spike's K26): the first player
 * to reach the finish of the game's `checkpoints` mechanic wins the round (a race). The mechanic
 * tags the first runner to finish `checkpoints.first` (`../mechanics/checkpoints.ts`); this
 * condition takes the tag off every player when a round starts and, each tick, ends the round
 * with that runner the winner. A game without a `checkpoints` mechanic gives nothing (the check
 * reports it).
 */
import { FIRST_TAG } from '../mechanics/checkpoints';
import type { WinConditionLowering } from './index';
import { NO_WIN, tagWinners } from './shared';

/** Whether the Game Studio offers `first_to_finish` and its lowering is real (B747). */
export const FIRST_TO_FINISH_LISTED = true;

/** Lowers a `first_to_finish` win. */
export const lowerFirstToFinishWin: WinConditionLowering = (build, _win, index) => {
  const { game, names } = build;
  if (!game.mechanics.some((mechanic) => mechanic.type === 'checkpoints')) return NO_WIN;
  const first = `@a[tag=${names.tag(FIRST_TAG)},tag=${names.tag('player')}]`;
  return {
    check: [
      build.form('if_entity_run', { entities: first, command: build.run(`win/${index}/won`) }),
    ],
    files: [build.file(`win/${index}/won`, [tagWinners(build, first), build.run('end')])],
    begin: [build.form('tag_remove', { entities: '@a', tag: names.tag(FIRST_TAG) })],
    end: [],
  };
};
