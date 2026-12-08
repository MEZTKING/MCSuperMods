// @vitest-environment happy-dom
/**
 * One count of things to fix (ADR 0143 D20, B1066): `fixCounts` counts errors and warnings as
 * things to fix and the rest as tips, each problem once; the status bar, the Things to fix band
 * and the dock's Problems tab show the same number for one set of problems; with nothing to fix
 * the band is not drawn and the status bar says so.
 */
import type { Problem, Project } from '@msm/core';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fixCounts, isToFix, uniqueProblems } from '../../src/renderer/src/components/fix-count';
import { RightDock } from '../../src/renderer/src/components/RightDock';
import { StatusBar } from '../../src/renderer/src/components/StatusBar';
import { ThingsToFix } from '../../src/renderer/src/components/ThingsToFix';
import type { SessionSnapshot } from '../../src/renderer/src/session/project-session';

afterEach(cleanup);

const problem = (
  severity: Problem['severity'],
  message: string,
  more: Partial<Problem> = {},
): Problem => ({ severity, code: 'test.code', message, ...more });

const PROJECT = {
  formatVersion: 1,
  name: 'Ruby Tools',
  targets: ['mc-26.3'],
  plugins: [],
  settings: {},
  namespaces: [{ name: 'ruby', elements: [], assets: [] }],
} as unknown as Project;

const snapshot = (problems: readonly Problem[]): SessionSnapshot =>
  ({
    root: '/projects/ruby',
    project: PROJECT,
    dirty: false,
    canUndo: false,
    canRedo: false,
    problems,
  }) as unknown as SessionSnapshot;

/** One fixture: two errors, two warnings (one listed twice), two tips, and the last export's. */
const LIVE: Problem[] = [
  problem('error', 'Broken.', { elementId: 'ruby:lamp' }),
  problem('warning', 'Odd.', { elementId: 'ruby:lamp' }),
  problem('warning', 'Odd.', { elementId: 'ruby:lamp' }),
  problem('info', 'A hint.', { elementId: 'ruby:lamp' }),
  problem('info', 'Another hint.'),
];
const EXPORTED: Problem[] = [
  problem('error', 'Cannot nest.', { file: 'mods/x.jar' }),
  problem('warning', 'Old pack format.', { file: 'pack.mcmeta' }),
];

describe('fixCounts', () => {
  it('counts errors and warnings to fix and the rest as tips, each once', () => {
    expect(fixCounts(LIVE)).toEqual({ toFix: 2, tips: 2 });
    expect(fixCounts(LIVE, EXPORTED)).toEqual({ toFix: 4, tips: 2 });
    expect(fixCounts([], [])).toEqual({ toFix: 0, tips: 0 });
    expect(uniqueProblems(LIVE)).toHaveLength(4);
    expect(LIVE.map(isToFix)).toEqual([true, true, true, false, false]);
  });
});

describe('one count on one screen', () => {
  it('shows the same number in the status bar, Things to fix and the Problems tab', () => {
    render(
      <>
        <RightDock problems={LIVE} exportProblems={EXPORTED} />
        <ThingsToFix project={PROJECT} problems={[...LIVE, ...EXPORTED]} onShow={vi.fn()} />
        <StatusBar snapshot={snapshot(LIVE)} exportProblems={EXPORTED} />
      </>,
    );
    expect(screen.getByTestId('status-things-to-fix').textContent).toBe('4 things to fix');
    expect(screen.getByTestId('things-to-fix').querySelector('h2')?.textContent).toBe(
      'Things to fix (4)',
    );
    expect(screen.getByTestId('dock-tab-problems').textContent).toBe('Problems (4)Tips (2)');
    // Warnings are rows to fix, not tips.
    expect(screen.getAllByTestId(/^things-to-fix-\d+$/)).toHaveLength(4);
    expect(screen.getByTestId('things-to-fix-tips').textContent).toContain('Tips (2)');
  });

  it('draws no band with nothing to fix, and the status bar says "Nothing to fix"', () => {
    const tips = [problem('info', 'A hint.')];
    render(
      <>
        <ThingsToFix project={PROJECT} problems={tips} onShow={vi.fn()} />
        <StatusBar snapshot={snapshot(tips)} />
      </>,
    );
    const band = screen.getByTestId('things-to-fix');
    // Only a line for screen readers stays.
    expect(band.className).toBe('sr-only');
    expect(band.textContent).toBe('Nothing to fixEverything is ready to play.');
    expect(screen.queryByTestId('things-to-fix-tips')).toBeNull();
    expect(screen.queryByTestId('status-things-to-fix')).toBeNull();
    expect(screen.getByTestId('status-nothing-to-fix').textContent).toBe('Nothing to fix');
  });
});
