// @vitest-environment happy-dom
/**
 * Git in the timeline (ADR 0153 D8; B1281) over a stubbed `window.msm.history` with a made-up
 * Git log (no repository is read and no `git` program is run): **From Git** rows interleaved
 * with the points by time, their words, what a commit changed read through `gitRead`, the
 * commit id only under More options, the LFS line, the log's one-line limits and a refusal's
 * line, **Show Git's history**, and the actions reading a commit as a point.
 */

import { ElementKindRegistry, type HistoryPoint, type HistoryPointKind } from '@msm/core';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useEffect } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { HistoryAction } from '../../../src/renderer/src/components/history/actions';
import { action as aboutCommit } from '../../../src/renderer/src/components/history/actions/git.action';
import {
  capWords,
  commitOfPointId,
  gitPointId,
  interleave,
  lfsWords,
  withGitReads,
} from '../../../src/renderer/src/components/history/git/git-rows';
import HistoryView from '../../../src/renderer/src/components/history/HistoryView';
import type { ProjectSession } from '../../../src/renderer/src/session/project-session';
import type {
  HistoryGitCommitView,
  HistoryGitLogAnswer,
  HistoryGitReadRequest,
  HistoryListAnswer,
  HistoryPlatform,
  HistoryPointView,
  HistoryReadAnswer,
} from '../../../src/shared/history';

afterEach(() => {
  cleanup();
  localStorage.clear();
});

const SHA = (n: number): string => n.toString(16).padStart(64, '0');
const COMMIT = (n: number): string => n.toString(16).padStart(40, 'a');

const today = new Date();
const at = (daysAgo: number, hour: number): string => {
  const date = new Date(today);
  date.setDate(today.getDate() - daysAgo);
  date.setHours(hour, 5, 0, 0);
  return date.toISOString();
};

const BLOCK = 'content/ruby/msm/block/ruby_block.json';
const SWORD = 'content/ruby/msm/item/ruby_sword.json';
const PICTURE = 'assets/ruby/textures/block/ruby_block.png';

function made(
  id: string,
  sequence: number,
  createdAt: string,
  kind: HistoryPointKind,
  label: string,
  files: Record<string, number>,
): HistoryPoint {
  return {
    formatVersion: 1,
    id,
    sequence,
    createdAt,
    kind,
    label,
    project: {
      name: 'Ruby Tools',
      targets: ['mc-26.4'],
      namespaces: ['ruby'],
      plugins: [],
      settings: {},
    },
    files: Object.fromEntries(
      Object.entries(files).map(([path, n]) => [path, { sha256: SHA(n), size: 10 }]),
    ),
    counts: { elements: 1, kinds: {}, pictures: 0, sounds: 0, otherAssets: 0 },
  };
}

function view(p: HistoryPoint): HistoryPointView {
  return {
    id: p.id,
    sequence: p.sequence,
    createdAt: p.createdAt,
    kind: p.kind,
    label: p.label,
    project: { name: p.project.name, targets: p.project.targets, namespaces: p.project.namespaces },
    counts: p.counts,
    files: Object.keys(p.files).length,
    bytes: 10 * Object.keys(p.files).length,
  };
}

/** MCSuperMods' points: one three days ago, one today at noon. */
const POINTS = [
  made('p1', 1, at(3, 9), 'save', 'History starts here', { 'msm.project.json': 1, [BLOCK]: 2 }),
  made('p2', 2, at(0, 12), 'save', 'Ruby sword added', {
    'msm.project.json': 1,
    [BLOCK]: 2,
    [SWORD]: 3,
  }),
];

/** Git's commits, newest first: today at 11, two days ago, four days ago. */
const COMMITS: HistoryGitCommitView[] = [
  { commit: COMMIT(3), subject: 'Add the ruby picture', author: 'Ann', createdAt: at(0, 11) },
  { commit: COMMIT(2), subject: 'Change the ruby block', author: 'Bo', createdAt: at(2, 10) },
  { commit: COMMIT(1), subject: 'First commit', author: 'Ann', createdAt: at(4, 8) },
];

/** What each commit's tree holds (as main's `gitRead` would answer). */
const TREES: Record<string, HistoryPoint> = {
  [COMMIT(3)]: made(`git-${COMMIT(3)}`, 0, COMMITS[0]?.createdAt as string, 'git', 'x', {
    'msm.project.json': 1,
    [BLOCK]: 4,
    [PICTURE]: 5,
  }),
  [COMMIT(2)]: made(`git-${COMMIT(2)}`, 0, COMMITS[1]?.createdAt as string, 'git', 'x', {
    'msm.project.json': 1,
    [BLOCK]: 4,
  }),
  [COMMIT(1)]: made(`git-${COMMIT(1)}`, 0, COMMITS[2]?.createdAt as string, 'git', 'x', {
    'msm.project.json': 1,
    [BLOCK]: 2,
  }),
};

function stubHistory(
  options: {
    log?: HistoryGitLogAnswer | (() => Promise<HistoryGitLogAnswer>);
    lfs?: string[];
  } = {},
) {
  const log =
    options.log ??
    ({ ok: true, repository: true, commits: COMMITS, sentence: null } as HistoryGitLogAnswer);
  const history = {
    list: vi.fn(
      async (): Promise<HistoryListAnswer> => ({
        ok: true as const,
        enabled: true,
        writable: true,
        notice: null,
        points: POINTS.map(view).reverse(),
        damaged: [],
      }),
    ),
    read: vi.fn(async ({ id }: { id: string }): Promise<HistoryReadAnswer> => {
      const found = POINTS.find((p) => p.id === id);
      return found === undefined
        ? { ok: false as const, code: 'not-found' as const, message: 'That point is gone.' }
        : { ok: true as const, point: found, files: [] };
    }),
    gitLog: vi.fn(typeof log === 'function' ? log : async () => log),
    gitRead: vi.fn(async (request: HistoryGitReadRequest): Promise<HistoryReadAnswer> => {
      const tree = TREES[request.commit];
      return tree === undefined
        ? {
            ok: false as const,
            code: 'git-unreadable' as const,
            message: "Git's history ends here: older commits were not downloaded.",
          }
        : { ok: true as const, point: tree, files: [], lfs: options.lfs ?? [] };
    }),
    onChanged: vi.fn(() => () => undefined),
  };
  return history as unknown as HistoryPlatform & typeof history;
}

function session(): ProjectSession {
  return { registry: new ElementKindRegistry() } as unknown as ProjectSession;
}

function renderView(history: HistoryPlatform, actions: HistoryAction[] = []) {
  render(
    <HistoryView
      session={session()}
      history={history}
      modName="Ruby Tools"
      actions={actions}
      onClose={vi.fn()}
    />,
  );
}

const rowIds = (): string[] =>
  screen
    .getAllByTestId(/^history-point-(p\d+|git-[0-9a-f]+)$/)
    .map((row) => (row.dataset.testid as string).replace('history-point-', ''));

describe('Git in the timeline, the parts', () => {
  it('names a commit as a point and reads the commit back from the id', () => {
    expect(gitPointId(COMMIT(1))).toBe(`git-${COMMIT(1)}`);
    expect(commitOfPointId(`git-${COMMIT(1)}`)).toBe(COMMIT(1));
    expect(commitOfPointId('p1-abcd')).toBeNull();
    expect(commitOfPointId('git-')).toBeNull();
  });

  it('interleaves commits with points by time, keeping the points in their own order', () => {
    const point = (id: string, createdAt: string) =>
      ({ id, createdAt, kind: 'save' }) as HistoryPointView;
    const commit = (id: string, createdAt: string) =>
      ({ id, createdAt, kind: 'git' }) as HistoryPointView;
    const out = interleave(
      [point('p3', '2026-12-10T12:00:00Z'), point('p2', '2026-12-09T12:00:00Z')],
      [
        commit('g3', '2026-12-11T09:00:00Z'),
        commit('g2', '2026-12-09T12:00:00Z'),
        commit('g1', '2026-12-01T09:00:00Z'),
      ],
    );
    // A point and a commit made at the same moment: the point first.
    expect(out.map((row) => row.id)).toEqual(['g3', 'p3', 'p2', 'g2', 'g1']);
    expect(interleave([], []).length).toBe(0);
  });

  it('reads a commit through gitRead with the kinds’ folders, and a point through read', async () => {
    const history = stubHistory();
    const registry = new ElementKindRegistry();
    const reads = withGitReads(history, registry);
    await reads.read({ id: `git-${COMMIT(2)}`, paths: [] });
    expect(history.gitRead).toHaveBeenCalledWith({
      commit: COMMIT(2),
      paths: [],
      kindFolders: {},
    });
    await reads.read({ id: 'p1' });
    expect(history.read).toHaveBeenCalledWith({ id: 'p1' });
    expect(history.read).toHaveBeenCalledTimes(1);
    // Every other call is the history's own.
    await reads.list();
    expect(history.list).toHaveBeenCalledTimes(1);
  });

  it('wraps a frozen history, as the preload hands it over, without changing it', async () => {
    const history = Object.freeze(stubHistory());
    const reads = withGitReads(history, new ElementKindRegistry());
    await reads.read({ id: `git-${COMMIT(1)}`, paths: [] });
    expect(history.gitRead).toHaveBeenCalledTimes(1);
    await reads.read({ id: 'p1' });
    expect(history.read).toHaveBeenCalledWith({ id: 'p1' });
  });

  it('says the LFS and cap limits in one line each', () => {
    expect(lfsWords(0)).toBeNull();
    expect(lfsWords(1)).toBe(
      'Git LFS keeps 1 file of this commit outside the repository, so it is not part of it.',
    );
    expect(lfsWords(3)).toContain('3 files');
    expect(capWords(499)).toBeNull();
    expect(capWords(500)).toBe('Only the newest 500 commits that changed this mod are shown.');
  });
});

describe('Git in the timeline, the view', () => {
  it('shows From Git rows among the points, newest first, with the message and author', async () => {
    const history = stubHistory();
    renderView(history);
    await screen.findByTestId(`history-point-git-${COMMIT(3)}`);
    expect(rowIds()).toEqual([
      'p2',
      `git-${COMMIT(3)}`,
      `git-${COMMIT(2)}`,
      'p1',
      `git-${COMMIT(1)}`,
    ]);
    const row = screen.getByTestId(`history-point-git-${COMMIT(3)}`);
    expect(row.dataset.kind).toBe('git');
    expect(row.textContent).toContain('Add the ruby picture');
    expect(within(row).getByTestId('history-git-author').textContent).toBe('Ann');
    expect(within(row).getByTestId('history-mark').textContent).toBe('From Git');
    // No commit ids in the default view.
    expect(screen.getByTestId('history-view').textContent).not.toMatch(/[0-9a-f]{16}/);
    expect(history.gitLog).toHaveBeenCalledWith({ limit: 500 });
  });

  it('says what a commit changed since the commit before, read through gitRead', async () => {
    const history = stubHistory();
    renderView(history);
    fireEvent.click(await screen.findByTestId(`history-point-git-${COMMIT(3)}`));
    const change = await screen.findByTestId('history-git-change');
    expect(change.textContent).toContain('Since the commit before');
    expect(change.textContent).toContain('Pictures and sounds added (1): Ruby block picture');
    expect(history.gitRead).toHaveBeenCalledWith(
      expect.objectContaining({ commit: COMMIT(3), paths: [] }),
    );
    expect(history.gitRead).toHaveBeenCalledWith(
      expect.objectContaining({ commit: COMMIT(2), paths: [] }),
    );
    expect(history.read).not.toHaveBeenCalledWith(
      expect.objectContaining({ id: expect.stringMatching(/^git-/) }),
    );
    // The commit's id only under More options, and no Name it or Delete for a commit.
    const details = screen.getByTestId(`history-point-git-${COMMIT(3)}-details`);
    expect(within(details).queryByTestId('history-git-id')).toBeNull();
    expect(within(details).queryByTestId('history-name-it')).toBeNull();
    expect(within(details).queryByTestId('history-delete')).toBeNull();
    fireEvent.click(within(details).getByText('More options'));
    expect(within(details).getByTestId('history-git-id').textContent).toBe(COMMIT(3));
  });

  it('says what the oldest commit held, and the files Git LFS keeps elsewhere', async () => {
    const history = stubHistory({ lfs: [PICTURE] });
    renderView(history);
    fireEvent.click(await screen.findByTestId(`history-point-git-${COMMIT(1)}`));
    const change = await screen.findByTestId('history-git-change');
    expect(change.textContent).toContain('What the mod held at this commit');
    expect(change.textContent).toContain('Added (1): Ruby block');
    expect(screen.getByTestId('history-git-lfs').textContent).toBe(
      'Git LFS keeps 1 file of this commit outside the repository, so it is not part of it.',
    );
  });

  it('says why a commit cannot be read, in one line', async () => {
    const history = stubHistory();
    history.gitRead.mockResolvedValueOnce({
      ok: false,
      code: 'git-unreadable',
      message: 'Part of this Git repository cannot be read.',
    });
    renderView(history);
    fireEvent.click(await screen.findByTestId(`history-point-git-${COMMIT(1)}`));
    expect((await screen.findByTestId('history-git-change-failed')).textContent).toBe(
      'Part of this Git repository cannot be read.',
    );
  });

  it('says where Git’s history ends, and the cap, in one line each', async () => {
    const sentence = "Git's history ends here: older commits were not downloaded.";
    renderView(stubHistory({ log: { ok: true, repository: true, commits: COMMITS, sentence } }));
    expect((await screen.findByTestId('history-git-line')).textContent).toBe(sentence);
    expect(screen.queryByTestId('history-git-cap')).toBeNull();

    cleanup();
    const many = Array.from({ length: 500 }, (_, n) => ({
      commit: COMMIT(n + 10),
      subject: `Commit ${n}`,
      author: 'Ann',
      createdAt: at(5, 9),
    }));
    renderView(stubHistory({ log: { ok: true, repository: true, commits: many, sentence: null } }));
    expect((await screen.findByTestId('history-git-cap')).textContent).toBe(
      'Only the newest 500 commits that changed this mod are shown.',
    );
  });

  it('says a refusal in one line and still lists the points', async () => {
    const history = stubHistory({
      log: {
        ok: false,
        code: 'git-unreadable',
        message: 'This repository uses SHA-256, which MCSuperMods cannot read yet.',
      },
    });
    renderView(history);
    expect((await screen.findByTestId('history-git-line')).textContent).toBe(
      'This repository uses SHA-256, which MCSuperMods cannot read yet.',
    );
    await screen.findByTestId('history-point-p2');
    expect(rowIds()).toEqual(['p2', 'p1']);
    expect(screen.queryByTestId('history-show-git')).toBeNull();
  });

  it('says a failed call in one line', async () => {
    renderView(stubHistory({ log: () => Promise.reject(new Error('gone')) }));
    expect((await screen.findByTestId('history-git-line')).textContent).toBe(
      "Git's history could not be read.",
    );
  });

  it('offers nothing of Git when the mod is in no repository', async () => {
    renderView(stubHistory({ log: { ok: true, repository: false, commits: [], sentence: null } }));
    await screen.findByTestId('history-point-p2');
    expect(rowIds()).toEqual(['p2', 'p1']);
    expect(screen.queryByTestId('history-show-git')).toBeNull();
    expect(screen.queryByTestId('history-git-line')).toBeNull();
  });

  it('hides and shows Git’s rows with Show Git’s history, remembered, reading again when on', async () => {
    const history = stubHistory();
    renderView(history);
    await screen.findByTestId(`history-point-git-${COMMIT(3)}`);
    const show = screen.getByTestId('history-show-git') as HTMLInputElement;
    expect(show.checked).toBe(true);
    fireEvent.click(show);
    expect(rowIds()).toEqual(['p2', 'p1']);
    expect(history.gitLog).toHaveBeenCalledTimes(1);

    cleanup();
    // Remembered as off: nothing read until it is turned on again.
    const again = stubHistory();
    renderView(again);
    await screen.findByTestId('history-point-p2');
    expect(again.gitLog).not.toHaveBeenCalled();
    expect(rowIds()).toEqual(['p2', 'p1']);
    expect(screen.queryByTestId('history-show-git')).toBeNull();
  });

  it('turns Git’s rows back on and reads the log again', async () => {
    const history = stubHistory();
    renderView(history);
    const show = (await screen.findByTestId('history-show-git')) as HTMLInputElement;
    fireEvent.click(show);
    fireEvent.click(show);
    await waitFor(() => expect(history.gitLog).toHaveBeenCalledTimes(2));
    await screen.findByTestId(`history-point-git-${COMMIT(1)}`);
  });

  it('hides Git’s rows under Only named points', async () => {
    renderView(stubHistory());
    await screen.findByTestId(`history-point-git-${COMMIT(3)}`);
    fireEvent.click(screen.getByTestId('history-only-named'));
    expect(screen.queryByTestId(`history-point-git-${COMMIT(3)}`)).toBeNull();
    expect(screen.getByTestId('history-empty')).toBeTruthy();
  });

  it('gives the actions a commit as a point whose reads go through gitRead', async () => {
    const history = stubHistory();
    const seen: string[] = [];
    const reader: HistoryAction = {
      id: 'reader',
      order: 10,
      title: 'Read it',
      shows: () => true,
      Panel: ({ point, host }) => {
        useEffect(() => {
          void host.history.read({ id: point.id, paths: [] }).then((answer) => {
            if (answer.ok) seen.push(`${point.kind}:${answer.point.id}`);
          });
        }, [point, host]);
        return <p>reading</p>;
      },
    };
    renderView(history, [reader, aboutCommit]);
    fireEvent.click(await screen.findByTestId(`history-point-git-${COMMIT(2)}`));
    const details = screen.getByTestId(`history-point-git-${COMMIT(2)}-details`);
    fireEvent.click(within(details).getByTestId('history-action-reader'));
    await waitFor(() => expect(seen).toEqual([`git:git-${COMMIT(2)}`]));
    fireEvent.click(within(details).getByTestId('history-action-git-about'));
    expect(screen.getByTestId('history-git-about').textContent).toContain(
      'MCSuperMods reads the repository and never changes it',
    );

    // MCSuperMods' own points do not offer About this commit.
    fireEvent.click(screen.getByTestId('history-point-p2'));
    const own = screen.getByTestId('history-point-p2-details');
    expect(within(own).queryByTestId('history-action-git-about')).toBeNull();
    expect(within(own).getByTestId('history-action-reader')).toBeTruthy();
  });
});
