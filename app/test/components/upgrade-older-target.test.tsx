// @vitest-environment happy-dom
/**
 * Moving between an older version and the current ones in the app (ADR 0158 D7, A6; B1396), on
 * made-up targets: **Move to another Minecraft version** offers an older version labelled
 * "(older version)" before it is loaded and asks the host for its dry run; a move down shows
 * **What cannot come** once, out of part 3; a mod on an older version is told about the newest
 * current version, and a mod on a current version never about the older one.
 */
import type { Problem, UpgradeReport } from '@msm/core';
import type { TargetFacts } from '@msm/plugin-api';
import { builtInTargets } from '@msm/targets';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  cannotComeCount,
  cannotComeOf,
  type MoveReport,
  summaryOf,
  type UpgradeTargetChoice,
  UpgradeTargetDialog,
  withoutCannotCome,
} from '../../src/renderer/src/components/UpgradeTargetDialog';
import { newerTargetFor } from '../../src/renderer/src/components/upgrade/notice';

afterEach(cleanup);

const base = builtInTargets[0]?.target as TargetFacts;
/** A made-up loaded target: version `mcVersion`, following `previous`, older when said. */
function facts(id: string, previous?: string, older = false): TargetFacts {
  return {
    ...base,
    id,
    mcVersion: id.slice(3),
    channel: 'release',
    ...(older ? { support: 'older' as const } : { support: undefined }),
    ...(previous === undefined ? {} : { previous }),
  } as TargetFacts;
}

/** The versions as the picker knows them: the older one only by its identity, not loaded. */
const CHOICES: readonly UpgradeTargetChoice[] = [
  { id: 'mc-3.0', mcVersion: '3.0', channel: 'release' },
  { id: 'mc-2.0', mcVersion: '2.0', channel: 'release' },
  { id: 'mc-1.0', mcVersion: '1.0', channel: 'release', support: 'older' },
];

const REFUSED: Problem = {
  severity: 'error',
  code: 'older-target.refused',
  message:
    'A spread of the newer kind "trapezoid" is not on this older version of Minecraft (1.0), so this part cannot come and is left out of the mod.',
  elementId: 'demo:patch',
};
const DROPPED: Problem = {
  severity: 'warning',
  code: 'older-target.dropped',
  message:
    'The look of a baby of this kind is not on this older version of Minecraft (1.0), so it is left out.',
  elementId: 'demo:striped',
};
const OTHER: Problem = {
  severity: 'error',
  code: 'target.removed-id',
  message: 'Removed id',
  elementId: 'demo:other',
};

/** The dry run of the move down: the move's problems, and the same in part 3 (validation). */
function downReport(): UpgradeReport {
  return {
    from: { targetId: 'mc-3.0', mcVersion: '3.0' },
    to: { targetId: 'mc-1.0', mcVersion: '1.0' },
    changed: [],
    done: [],
    todo: [
      { id: 't1', source: 'migration', problem: DROPPED, check: 'manual' },
      { id: 't2', source: 'validation', problem: REFUSED, check: 'manual' },
      { id: 't3', source: 'migration', problem: OTHER, check: 'manual' },
    ],
    players: { rows: [], changes: [], exports: [] },
    added: { total: 0, byKind: {} },
    inGame: { checks: [], standing: [] },
    untouched: { total: 0, byArea: {} },
  };
}
const DOWN: MoveReport = {
  report: downReport(),
  migration: { changes: [], problems: [DROPPED, REFUSED, OTHER] },
  hops: [
    { from: 'mc-3.0', to: 'mc-2.0', direction: 'down' },
    { from: 'mc-2.0', to: 'mc-1.0', direction: 'down' },
  ],
};

describe('what cannot come to an older version', () => {
  it('is said once, refused parts first, and taken out of part 3', () => {
    expect(cannotComeOf(DOWN)).toEqual([REFUSED, DROPPED]);
    expect(withoutCannotCome(DOWN.report).todo.map((item) => item.id)).toEqual(['t3']);
    expect(cannotComeCount(1, '1.0')).toBe('1 part of your mod cannot come to Minecraft 1.0.');
    expect(cannotComeCount(2, '1.0')).toBe('2 parts of your mod cannot come to Minecraft 1.0.');
    // Nothing else in the report: the count alone.
    const bare = withoutCannotCome({ ...DOWN.report, todo: DOWN.report.todo.slice(0, 2) });
    expect(summaryOf(bare, true, 2, '1.0')).toBe(
      '2 parts of your mod cannot come to Minecraft 1.0.',
    );
  });
});

describe('Move to another Minecraft version with an older version', () => {
  it('offers the older version before it is loaded and shows what cannot come', async () => {
    const ask = vi.fn(async (id: string): Promise<MoveReport> => {
      if (id !== 'mc-1.0') throw new Error(`not asked for ${id}`);
      return DOWN;
    });
    const onShow = vi.fn();
    render(
      <UpgradeTargetDialog
        currentTargetId="mc-3.0"
        targets={CHOICES}
        report={ask}
        onMove={() => {}}
        onCancel={() => {}}
        onShow={onShow}
        initialTargetId="mc-1.0"
      />,
    );
    const dialog = screen.getByTestId('upgrade-target-dialog');
    expect(within(dialog).getByTestId('upgrade-target-mc-1.0').textContent).toContain(
      'Minecraft 1.0 (older version)',
    );
    const part = await within(dialog).findByTestId('upgrade-cannot-come');
    expect(ask).toHaveBeenCalledWith('mc-1.0', expect.any(AbortSignal));
    expect(within(part).getByRole('heading').textContent).toBe(
      'What cannot come to Minecraft 1.0 (2)',
    );
    expect(within(part).getByTestId('upgrade-cannot-come-0').textContent).toContain(
      'left out of the mod',
    );
    expect(within(part).getByTestId('upgrade-cannot-come-1').textContent).toContain(
      'The look of a baby of this kind',
    );
    expect(within(dialog).getByTestId('upgrade-report-summary').textContent).toContain(
      '2 parts of your mod cannot come to Minecraft 1.0.',
    );
    // Part 3 keeps only what is not a part that cannot come.
    expect(within(dialog).queryByTestId('upgrade-todo-1-text')).toBeNull();
    await userEvent.click(within(part).getByTestId('upgrade-cannot-come-0-show'));
    expect(onShow).toHaveBeenCalledWith('demo:patch');
    expect(
      (within(dialog).getByTestId('upgrade-target-dialog-submit') as HTMLButtonElement).textContent,
    ).toBe('Move my mod to Minecraft 1.0');
  });

  it('shows no such part for a move between current versions', async () => {
    const plain: MoveReport = {
      report: { ...downReport(), todo: [] },
      migration: { changes: [], problems: [] },
    };
    render(
      <UpgradeTargetDialog
        currentTargetId="mc-3.0"
        targets={CHOICES}
        report={async () => plain}
        onMove={() => {}}
        onCancel={() => {}}
        initialTargetId="mc-2.0"
      />,
    );
    expect(await screen.findByTestId('upgrade-target-preview')).toBeTruthy();
    expect(screen.queryByTestId('upgrade-cannot-come')).toBeNull();
  });
});

describe('the newer-version notice and an older version', () => {
  const loaded = [
    facts('mc-3.0', 'mc-2.0'),
    facts('mc-2.0', 'mc-1.0'),
    facts('mc-1.0', undefined, true),
  ];

  it('tells a mod on the older version about the newest current version', () => {
    expect(newerTargetFor('mc-1.0', loaded, false)?.id).toBe('mc-3.0');
  });

  it('never tells a mod on a current version about the older one', () => {
    expect(newerTargetFor('mc-3.0', loaded, false)).toBeNull();
    expect(newerTargetFor('mc-2.0', loaded, true)?.id).toBe('mc-3.0');
  });
});
