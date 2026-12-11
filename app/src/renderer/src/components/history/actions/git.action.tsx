/**
 * **About this commit** on a **From Git** row (ADR 0153 D8; B1281): when the commit was made,
 * in the user's locale, and that MCSuperMods only reads the repository. Shown only on Git's rows (`git/GitRow.tsx`); MCSuperMods' own points never offer it.
 *
 * Test ids: `history-git-about`.
 *
 * @packageDocumentation
 */

import { compactButtonClass } from '../../ui/Button';
import { commitOfPointId } from '../git/git-rows';
import { timeWords } from '../history-words';
import type { HistoryAction, HistoryActionProps } from './index';

function AboutCommit({ point, onDone }: HistoryActionProps) {
  const date = new Date(point.createdAt);
  return (
    <div className="flex flex-col gap-1.5 text-sm" data-testid="history-git-about">
      <p>
        This commit is from the Git repository your mod's folder is in, made on{' '}
        {date.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })} at{' '}
        {timeWords(date)}.
      </p>
      <p>
        MCSuperMods reads the repository and never changes it: no commit, branch or file of Git's is
        written.
      </p>
      <div>
        <button type="button" className={compactButtonClass} onClick={onDone}>
          Close
        </button>
      </div>
    </div>
  );
}

/** The action. */
export const action: HistoryAction = {
  id: 'git-about',
  order: 40,
  title: 'About this commit',
  shows: (point) => point.kind === 'git' && commitOfPointId(point.id) !== null,
  Panel: AboutCommit,
};
